// Supabase Edge Function: rex-telemetry
// Phase 1 Telemetry Stack:
// - POST: Device-key authenticated heartbeat, single telemetry, or batched outage replay.
//         Supports per-board SHA-256 key hashes (with rotation overlap) + legacy shared REX_EYES_DEVICE_KEY.
// - GET:  Owner-only (Flip JWT) Command Center snapshot: boards, recent telemetry, alerts, eye status.
//         Also triggers offline-board alert evaluation on load.
// - PATCH: Owner-only (Flip JWT) alert acknowledge / resolve.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-rex-device-key, x-rex-board-id, x-rex-firmware',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
};

const FLIP_USER_ID = '94bf1d74-5259-4080-b764-524b28a53f10';
const DEFAULT_BOARD_ID = 'rex-eyes-1';
const MAX_BATCH_SIZE = 128;
const NOTIFY_COOLDOWN_MS = 30 * 60 * 1000; // 30 minutes per (board_id, rule)

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ba = enc.encode(a);
  const bb = enc.encode(b);
  const len = Math.max(ba.length, bb.length);
  let diff = ba.length ^ bb.length;
  for (let i = 0; i < len; i++) {
    diff |= (ba[i] ?? 0) ^ (bb[i] ?? 0);
  }
  return diff === 0;
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function sanitizeBoardId(raw: unknown): string {
  if (typeof raw !== 'string') return DEFAULT_BOARD_ID;
  const trimmed = raw.trim().slice(0, 64);
  return /^[A-Za-z0-9._-]+$/.test(trimmed) ? trimmed : DEFAULT_BOARD_ID;
}

function optInt(val: unknown, min: number, max: number): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = typeof val === 'number' ? Math.trunc(val) : Number.parseInt(String(val), 10);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return n;
}

function optNum(val: unknown, min: number, max: number): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = typeof val === 'number' ? val : Number.parseFloat(String(val));
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return n;
}

function optStr(val: unknown, maxLen: number): string | null {
  if (typeof val !== 'string') return null;
  const s = val.trim().slice(0, maxLen);
  return s.length > 0 ? s : null;
}

interface BoardRow {
  board_id: string;
  name: string;
  role: string;
  hardware: string | null;
  firmware_version: string | null;
  last_seen: string | null;
  online: boolean;
  key_hash: string | null;
  prev_key_hash: string | null;
  key_rotated_at: string | null;
  meta: Record<string, unknown>;
}

interface TelemetryRow {
  id?: number;
  board_id: string;
  ts: string;
  device_ts_ms: number | null;
  source: string;
  rssi: number | null;
  uptime_s: number | null;
  free_heap: number | null;
  temp_c: number | null;
  fps: number | null;
  upload_ok: number | null;
  upload_fail: number | null;
  voltage_v: number | null;
  current_ma: number | null;
  extra: Record<string, unknown>;
}

interface AlertRow {
  id: number;
  board_id: string;
  rule: string;
  severity: 'info' | 'warning' | 'critical';
  message: string;
  value: number | null;
  threshold: number | null;
  status: 'open' | 'acknowledged' | 'resolved';
  created_at: string;
  updated_at: string;
  acknowledged_at: string | null;
  resolved_at: string | null;
  notified_at: string | null;
}

async function verifyFlipJwt(
  req: Request,
  supabaseUrl: string,
  publishableKey: string,
  serviceKey: string,
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const authHeader = req.headers.get('authorization') ?? '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return { ok: false, status: 401, error: 'missing_authorization' };

  try {
    const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: {
        apikey: publishableKey || serviceKey,
        Authorization: `Bearer ${token}`,
      },
      signal: AbortSignal.timeout(4_000),
    });
    if (!userRes.ok) return { ok: false, status: 401, error: 'invalid_token' };
    const user = (await userRes.json()) as { id?: string };
    if (user.id !== FLIP_USER_ID) return { ok: false, status: 403, error: 'forbidden' };
    return { ok: true };
  } catch {
    return { ok: false, status: 401, error: 'auth_check_failed' };
  }
}

async function verifyDeviceKey(
  providedKey: string,
  board: BoardRow | null,
): Promise<{ ok: boolean; authMode: 'board_key' | 'board_prev_key' | 'shared_key' | 'none' }> {
  if (!providedKey) return { ok: false, authMode: 'none' };
  const providedHash = await sha256Hex(providedKey);

  if (board?.key_hash && timingSafeEqualStr(providedHash, board.key_hash.toLowerCase())) {
    return { ok: true, authMode: 'board_key' };
  }
  if (board?.prev_key_hash && timingSafeEqualStr(providedHash, board.prev_key_hash.toLowerCase())) {
    return { ok: true, authMode: 'board_prev_key' };
  }

  const sharedKey = (Deno.env.get('REX_EYES_DEVICE_KEY') ?? '').trim();
  if (sharedKey && timingSafeEqualStr(providedKey, sharedKey)) {
    return { ok: true, authMode: 'shared_key' };
  }
  return { ok: false, authMode: 'none' };
}

async function maybeNotifyCritical(
  supabaseUrl: string,
  serviceHeaders: Record<string, string>,
  serviceKey: string,
  alert: { id: number; board_id: string; rule: string; message: string },
): Promise<void> {
  try {
    // Rate-limit: skip if any alert for (board_id, rule) was notified in the last 30 minutes.
    const sinceIso = new Date(Date.now() - NOTIFY_COOLDOWN_MS).toISOString();
    const recentRes = await fetch(
      `${supabaseUrl}/rest/v1/rex_alerts?board_id=eq.${encodeURIComponent(alert.board_id)}&rule=eq.${encodeURIComponent(alert.rule)}&notified_at=gte.${encodeURIComponent(sinceIso)}&select=id&limit=1`,
      { headers: serviceHeaders, signal: AbortSignal.timeout(3_000) },
    );
    if (recentRes.ok) {
      const rows = (await recentRes.json()) as { id: number }[];
      if (rows.length > 0) return;
    }

    const pushRes = await fetch(`${supabaseUrl}/functions/v1/rex-notify`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${notifyKey}`,
        apikey: notifyKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        alert_title: `Rex Alert: ${alert.board_id}`,
        alert_body: alert.message,
        alert_url: '/?action=open-hub',
      }),
      signal: AbortSignal.timeout(5_000),
    });

    if (pushRes.ok) {
      await fetch(`${supabaseUrl}/rest/v1/rex_alerts?id=eq.${alert.id}`, {
        method: 'PATCH',
        headers: { ...serviceHeaders, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({ notified_at: new Date().toISOString() }),
        signal: AbortSignal.timeout(3_000),
      });
    }
  } catch {
    // Best-effort notification only; never break telemetry ingest.
  }
}

async function openOrUpdateAlert(
  supabaseUrl: string,
  serviceHeaders: Record<string, string>,
  serviceKey: string,
  params: {
    board_id: string;
    rule: string;
    severity: 'info' | 'warning' | 'critical';
    message: string;
    value: number | null;
    threshold: number | null;
  },
): Promise<void> {
  const existingRes = await fetch(
    `${supabaseUrl}/rest/v1/rex_alerts?board_id=eq.${encodeURIComponent(params.board_id)}&rule=eq.${encodeURIComponent(params.rule)}&status=in.(open,acknowledged)&select=id,status,severity&limit=1`,
    { headers: serviceHeaders, signal: AbortSignal.timeout(3_000) },
  );
  if (existingRes.ok) {
    const rows = (await existingRes.json()) as { id: number; status: string; severity: string }[];
    if (rows.length > 0) {
      // Update latest value/message without re-opening an acknowledged alert.
      await fetch(`${supabaseUrl}/rest/v1/rex_alerts?id=eq.${rows[0].id}`, {
        method: 'PATCH',
        headers: { ...serviceHeaders, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({
          value: params.value,
          message: params.message,
          severity: params.severity,
          updated_at: new Date().toISOString(),
        }),
        signal: AbortSignal.timeout(3_000),
      });
      return;
    }
  }

  const insRes = await fetch(`${supabaseUrl}/rest/v1/rex_alerts`, {
    method: 'POST',
    headers: {
      ...serviceHeaders,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: JSON.stringify({
      board_id: params.board_id,
      rule: params.rule,
      severity: params.severity,
      message: params.message,
      value: params.value,
      threshold: params.threshold,
      status: 'open',
    }),
    signal: AbortSignal.timeout(4_000),
  });

  if (insRes.ok && params.severity === 'critical') {
    const created = (await insRes.json()) as { id: number }[];
    if (created.length > 0) {
      await maybeNotifyCritical(supabaseUrl, serviceHeaders, serviceKey, {
        id: created[0].id,
        board_id: params.board_id,
        rule: params.rule,
        message: params.message,
      });
    }
  }
}

async function resolveAlert(
  supabaseUrl: string,
  serviceHeaders: Record<string, string>,
  boardId: string,
  rule: string,
): Promise<void> {
  const nowIso = new Date().toISOString();
  await fetch(
    `${supabaseUrl}/rest/v1/rex_alerts?board_id=eq.${encodeURIComponent(boardId)}&rule=eq.${encodeURIComponent(rule)}&status=in.(open,acknowledged)`,
    {
      method: 'PATCH',
      headers: { ...serviceHeaders, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ status: 'resolved', resolved_at: nowIso, updated_at: nowIso }),
      signal: AbortSignal.timeout(3_000),
    },
  ).catch(() => {});
}

async function evaluateTelemetryRules(
  supabaseUrl: string,
  serviceHeaders: Record<string, string>,
  serviceKey: string,
  boardId: string,
  latest: TelemetryRow,
  prev: TelemetryRow | null,
): Promise<void> {
  // Board is alive -> auto-resolve any open offline alert.
  await resolveAlert(supabaseUrl, serviceHeaders, boardId, 'board_offline');

  // 1) RSSI below -80 dBm
  if (latest.rssi !== null) {
    if (latest.rssi < -80) {
      const sev = latest.rssi < -90 ? 'critical' : 'warning';
      await openOrUpdateAlert(supabaseUrl, serviceHeaders, serviceKey, {
        board_id: boardId,
        rule: 'low_rssi',
        severity: sev,
        message: `${boardId} Wi-Fi signal weak (${latest.rssi} dBm).`,
        value: latest.rssi,
        threshold: -80,
      });
    } else if (latest.rssi >= -77) {
      await resolveAlert(supabaseUrl, serviceHeaders, boardId, 'low_rssi');
    }
  }

  // 2) Upload failures climbing
  if (latest.upload_fail !== null && prev?.upload_fail !== null && prev?.upload_fail !== undefined) {
    const delta = latest.upload_fail - prev.upload_fail;
    if (delta > 0) {
      await openOrUpdateAlert(supabaseUrl, serviceHeaders, serviceKey, {
        board_id: boardId,
        rule: 'upload_fail_climbing',
        severity: delta >= 5 ? 'critical' : 'warning',
        message: `${boardId} upload failures climbed by ${delta} (total ${latest.upload_fail}).`,
        value: latest.upload_fail,
        threshold: prev.upload_fail,
      });
    } else if (
      delta === 0 &&
      latest.upload_ok !== null &&
      prev.upload_ok !== null &&
      latest.upload_ok > prev.upload_ok
    ) {
      await resolveAlert(supabaseUrl, serviceHeaders, boardId, 'upload_fail_climbing');
    }
  }

  // 3) Free heap dropping
  if (latest.free_heap !== null) {
    const lowAbsolute = latest.free_heap < 40_000;
    const sharpDrop =
      prev?.free_heap !== null &&
      prev?.free_heap !== undefined &&
      prev.free_heap > 0 &&
      (prev.free_heap - latest.free_heap) / prev.free_heap >= 0.25 &&
      latest.free_heap < 120_000;

    if (lowAbsolute || sharpDrop) {
      const sev = latest.free_heap < 20_000 ? 'critical' : 'warning';
      await openOrUpdateAlert(supabaseUrl, serviceHeaders, serviceKey, {
        board_id: boardId,
        rule: 'heap_dropping',
        severity: sev,
        message: `${boardId} free heap low (${Math.round(latest.free_heap / 1024)} KB).`,
        value: latest.free_heap,
        threshold: 40_000,
      });
    } else if (latest.free_heap >= 50_000) {
      await resolveAlert(supabaseUrl, serviceHeaders, boardId, 'heap_dropping');
    }
  }

  // 4) Voltage out of range (once INA219/battery data exists; 2S LiPo safe window 6.4–8.6 V)
  if (latest.voltage_v !== null) {
    if (latest.voltage_v < 6.4 || latest.voltage_v > 8.6) {
      const sev = latest.voltage_v < 6.0 || latest.voltage_v > 8.8 ? 'critical' : 'warning';
      const bound = latest.voltage_v < 6.4 ? 6.4 : 8.6;
      await openOrUpdateAlert(supabaseUrl, serviceHeaders, serviceKey, {
        board_id: boardId,
        rule: 'voltage_out_of_range',
        severity: sev,
        message: `${boardId} voltage out of range (${latest.voltage_v.toFixed(2)} V).`,
        value: latest.voltage_v,
        threshold: bound,
      });
    } else if (latest.voltage_v >= 6.6 && latest.voltage_v <= 8.5) {
      await resolveAlert(supabaseUrl, serviceHeaders, boardId, 'voltage_out_of_range');
    }
  }

  // 5) Phase 3 (step 29): configurable 2S rail + overcurrent rules from rex_alert_thresholds.
  //    Additive: the older voltage_out_of_range rule above is unchanged.
  await evaluateConfigurableRailRules(supabaseUrl, serviceHeaders, serviceKey, boardId, latest);
}

interface ThresholdRow {
  rule: string;
  warn_value: number | null;
  critical_value: number | null;
  enabled: boolean;
}

async function evaluateConfigurableRailRules(
  supabaseUrl: string,
  serviceHeaders: Record<string, string>,
  serviceKey: string,
  boardId: string,
  latest: TelemetryRow,
): Promise<void> {
  let rows: ThresholdRow[] = [];
  try {
    const res = await fetch(
      `${supabaseUrl}/rest/v1/rex_alert_thresholds?select=rule,warn_value,critical_value,enabled`,
      { headers: serviceHeaders, signal: AbortSignal.timeout(3_000) },
    );
    if (res.ok) rows = (await res.json()) as ThresholdRow[];
  } catch {
    return;
  }
  const byRule = new Map(rows.map((r) => [r.rule, r]));

  const v = latest.voltage_v;
  const low = byRule.get('rail_2s_low');
  if (v !== null && low?.enabled) {
    const warn = low.warn_value ?? 7.0;
    const crit = low.critical_value ?? 6.6;
    if (v < warn) {
      await openOrUpdateAlert(supabaseUrl, serviceHeaders, serviceKey, {
        board_id: boardId,
        rule: 'rail_2s_low',
        severity: v < crit ? 'critical' : 'warning',
        message: `${boardId} 2S rail low (${v.toFixed(2)} V; warn < ${warn} V, critical < ${crit} V).`,
        value: v,
        threshold: v < crit ? crit : warn,
      });
    } else if (v >= warn + 0.1) {
      await resolveAlert(supabaseUrl, serviceHeaders, boardId, 'rail_2s_low');
    }
  }

  const over = byRule.get('rail_2s_overvoltage');
  if (v !== null && over?.enabled) {
    const limit = over.critical_value ?? 8.6;
    if (v > limit) {
      await openOrUpdateAlert(supabaseUrl, serviceHeaders, serviceKey, {
        board_id: boardId,
        rule: 'rail_2s_overvoltage',
        severity: 'critical',
        message: `${boardId} 2S rail overvoltage (${v.toFixed(2)} V > ${limit} V).`,
        value: v,
        threshold: limit,
      });
    } else if (v <= limit - 0.05) {
      await resolveAlert(supabaseUrl, serviceHeaders, boardId, 'rail_2s_overvoltage');
    }
  }

  const oc = byRule.get('rail_overcurrent');
  const ma = latest.current_ma;
  if (ma !== null && oc?.enabled) {
    const a = Math.abs(ma);
    const warn = oc.warn_value ?? 2800;
    const crit = oc.critical_value ?? 3100;
    if (a >= warn) {
      await openOrUpdateAlert(supabaseUrl, serviceHeaders, serviceKey, {
        board_id: boardId,
        rule: 'rail_overcurrent',
        severity: a >= crit ? 'critical' : 'warning',
        message: `${boardId} servo rail current high (${Math.round(a)} mA; warn ${warn} mA, critical ${crit} mA; INA219 range ~3.2 A).`,
        value: a,
        threshold: a >= crit ? crit : warn,
      });
    } else if (a < warn * 0.9) {
      await resolveAlert(supabaseUrl, serviceHeaders, boardId, 'rail_overcurrent');
    }
  }

  // Phase 4/5 (items 48, 49, 50): thermal + household electrical (isolated AC sensor) rules
  const extraObj = (latest.extra && typeof latest.extra === 'object') ? (latest.extra as Record<string, unknown>) : null;
  const envObj = extraObj && typeof extraObj.env === 'object' && extraObj.env ? (extraObj.env as Record<string, unknown>) : null;
  const envTemp = typeof envObj?.temp_c === 'number' ? envObj.temp_c : latest.temp_c;
  const envRule = byRule.get('env_temp_high');
  if (envTemp !== null && envTemp !== undefined && Number.isFinite(envTemp) && envRule?.enabled) {
    const warn = envRule.warn_value ?? 45.0;
    const crit = envRule.critical_value ?? 55.0;
    if (envTemp >= warn) {
      await openOrUpdateAlert(supabaseUrl, serviceHeaders, serviceKey, {
        board_id: boardId,
        rule: 'env_temp_high',
        severity: envTemp >= crit ? 'critical' : 'warning',
        message: `${boardId} temperature high (${envTemp.toFixed(1)} C; warn ${warn} C, critical ${crit} C).`,
        value: envTemp,
        threshold: envTemp >= crit ? crit : warn,
      });
    } else if (envTemp <= warn - 2.0) {
      await resolveAlert(supabaseUrl, serviceHeaders, boardId, 'env_temp_high');
    }
  }

  const gridObj = extraObj && typeof extraObj.grid === 'object' && extraObj.grid ? (extraObj.grid as Record<string, unknown>) : null;
  if (gridObj) {
    const acV = typeof gridObj.ac_voltage_v === 'number' ? gridObj.ac_voltage_v : null;
    const freqHz = typeof gridObj.frequency_hz === 'number' ? gridObj.frequency_hz : null;
    const phaseDeg = typeof gridObj.phase_deg === 'number' ? gridObj.phase_deg : null;
    const currA = typeof gridObj.current_a === 'number' ? gridObj.current_a : null;
    const powerW = typeof gridObj.power_w === 'number' ? gridObj.power_w : null;

    // Persist household electrical reading to rex_grid_readings
    try {
      await fetch(`${supabaseUrl}/rest/v1/rex_grid_readings`, {
        method: 'POST',
        headers: { ...serviceHeaders, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({
          board_id: boardId,
          ac_voltage_v: acV,
          frequency_hz: freqHz,
          phase_deg: phaseDeg,
          current_a: currA,
          power_w: powerW,
          source: typeof gridObj.source === 'string' ? gridObj.source.slice(0, 64) : 'isolated_ac_sensor',
          extra: gridObj,
        }),
        signal: AbortSignal.timeout(3_000),
      });
    } catch { /* non-fatal */ }

    const vLow = byRule.get('grid_ac_voltage_low');
    if (acV !== null && vLow?.enabled) {
      const warn = vLow.warn_value ?? 110;
      const crit = vLow.critical_value ?? 105;
      if (acV < warn) {
        await openOrUpdateAlert(supabaseUrl, serviceHeaders, serviceKey, {
          board_id: boardId,
          rule: 'grid_ac_voltage_low',
          severity: acV < crit ? 'critical' : 'warning',
          message: `Household AC voltage low (${acV.toFixed(1)} V; warn < ${warn} V, critical < ${crit} V).`,
          value: acV,
          threshold: acV < crit ? crit : warn,
        });
      } else if (acV >= warn + 1.0) {
        await resolveAlert(supabaseUrl, serviceHeaders, boardId, 'grid_ac_voltage_low');
      }
    }

    const vHigh = byRule.get('grid_ac_voltage_high');
    if (acV !== null && vHigh?.enabled) {
      const warn = vHigh.warn_value ?? 126;
      const crit = vHigh.critical_value ?? 130;
      if (acV > warn) {
        await openOrUpdateAlert(supabaseUrl, serviceHeaders, serviceKey, {
          board_id: boardId,
          rule: 'grid_ac_voltage_high',
          severity: acV > crit ? 'critical' : 'warning',
          message: `Household AC voltage high (${acV.toFixed(1)} V; warn > ${warn} V, critical > ${crit} V).`,
          value: acV,
          threshold: acV > crit ? crit : warn,
        });
      } else if (acV <= warn - 1.0) {
        await resolveAlert(supabaseUrl, serviceHeaders, boardId, 'grid_ac_voltage_high');
      }
    }

    const fLow = byRule.get('grid_freq_low');
    if (freqHz !== null && fLow?.enabled) {
      const warn = fLow.warn_value ?? 59.8;
      const crit = fLow.critical_value ?? 59.5;
      if (freqHz < warn) {
        await openOrUpdateAlert(supabaseUrl, serviceHeaders, serviceKey, {
          board_id: boardId,
          rule: 'grid_freq_low',
          severity: freqHz < crit ? 'critical' : 'warning',
          message: `Household AC frequency low (${freqHz.toFixed(2)} Hz; warn < ${warn} Hz).`,
          value: freqHz,
          threshold: freqHz < crit ? crit : warn,
        });
      } else if (freqHz >= warn + 0.05) {
        await resolveAlert(supabaseUrl, serviceHeaders, boardId, 'grid_freq_low');
      }
    }

    const fHigh = byRule.get('grid_freq_high');
    if (freqHz !== null && fHigh?.enabled) {
      const warn = fHigh.warn_value ?? 60.2;
      const crit = fHigh.critical_value ?? 60.5;
      if (freqHz > warn) {
        await openOrUpdateAlert(supabaseUrl, serviceHeaders, serviceKey, {
          board_id: boardId,
          rule: 'grid_freq_high',
          severity: freqHz > crit ? 'critical' : 'warning',
          message: `Household AC frequency high (${freqHz.toFixed(2)} Hz; warn > ${warn} Hz).`,
          value: freqHz,
          threshold: freqHz > crit ? crit : warn,
        });
      } else if (freqHz <= warn - 0.05) {
        await resolveAlert(supabaseUrl, serviceHeaders, boardId, 'grid_freq_high');
      }
    }
  }
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  const supabaseUrl = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/+$/, '');
  const serviceKey =
    Deno.env.get('REX_BACKEND_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ??
    Deno.env.get('REX_SERVICE_ROLE_KEY') ??
    '';
  const publishableKey =
    Deno.env.get('SUPABASE_ANON_KEY') ??
    Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ??
    '';

  if (!supabaseUrl || !serviceKey) {
    return jsonResponse({ ok: false, error: 'server_misconfigured' }, 500);
  }

  const notifyKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? serviceKey;
  const serviceHeaders: Record<string, string> = {
    apikey: serviceKey,
    ...(serviceKey.startsWith('sb_') ? {} : { Authorization: `Bearer ${serviceKey}` }),
  };

  // ── POST: Device heartbeat / telemetry / outage batch ──────────────
  if (req.method === 'POST') {
    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return jsonResponse({ ok: false, error: 'invalid_json' }, 400);
    }

    const boardId = sanitizeBoardId(req.headers.get('x-rex-board-id') ?? body.board_id);
    const providedKey = (req.headers.get('x-rex-device-key') ?? '').trim();

    // Load board row if registered
    let board: BoardRow | null = null;
    const bRes = await fetch(
      `${supabaseUrl}/rest/v1/rex_boards?board_id=eq.${encodeURIComponent(boardId)}&select=*`,
      { headers: serviceHeaders, signal: AbortSignal.timeout(4_000) },
    );
    if (bRes.ok) {
      const bRows = (await bRes.json()) as BoardRow[];
      if (bRows.length > 0) board = bRows[0];
    }

    const authCheck = await verifyDeviceKey(providedKey, board);
    if (!authCheck.ok) {
      return jsonResponse({ ok: false, error: 'unauthorized' }, 401);
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const firmwareVersion =
      optStr(req.headers.get('x-rex-firmware'), 48) ??
      optStr(body.firmware_version ?? body.firmware, 48);

    // Upsert board presence
    const boardPatch: Record<string, unknown> = {
      board_id: boardId,
      name: board?.name ?? optStr(body.name, 64) ?? boardId,
      role: board?.role ?? optStr(body.role, 48) ?? 'esp32',
      hardware: board?.hardware ?? optStr(body.hardware, 64),
      firmware_version: firmwareVersion ?? board?.firmware_version ?? null,
      last_seen: nowIso,
      online: true,
      updated_at: nowIso,
    };
    const upBoardRes = await fetch(`${supabaseUrl}/rest/v1/rex_boards?on_conflict=board_id`, {
      method: 'POST',
      headers: {
        ...serviceHeaders,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify(boardPatch),
      signal: AbortSignal.timeout(4_000),
    });
    if (!upBoardRes.ok) {
      return jsonResponse({ ok: false, error: 'board_update_failed', status: upBoardRes.status }, 502);
    }

    // Read previous latest telemetry row for rule comparisons
    let prevRow: TelemetryRow | null = null;
    try {
      const prevRes = await fetch(
        `${supabaseUrl}/rest/v1/rex_telemetry?board_id=eq.${encodeURIComponent(boardId)}&order=ts.desc,id.desc&limit=1`,
        { headers: serviceHeaders, signal: AbortSignal.timeout(3_000) },
      );
      if (prevRes.ok) {
        const rows = (await prevRes.json()) as TelemetryRow[];
        if (rows.length > 0) prevRow = rows[0];
      }
    } catch {
      prevRow = null;
    }

    const rawBatch = Array.isArray(body.batch)
      ? body.batch
      : Array.isArray(body.readings)
        ? body.readings
        : [body];

    const sliced = rawBatch.slice(0, MAX_BATCH_SIZE);
    const isBatch = Array.isArray(body.batch) || Array.isArray(body.readings);
    const rowsToInsert: TelemetryRow[] = [];

    for (const entry of sliced) {
      if (!entry || typeof entry !== 'object') continue;
      const e = entry as Record<string, unknown>;
      let tsIso = nowIso;
      if (typeof e.ts === 'string') {
        const parsed = Date.parse(e.ts);
        if (Number.isFinite(parsed)) tsIso = new Date(parsed).toISOString();
      } else if (typeof e.age_ms === 'number' && Number.isFinite(e.age_ms) && e.age_ms >= 0 && e.age_ms < 86_400_000) {
        tsIso = new Date(nowMs - Math.trunc(e.age_ms)).toISOString();
      }

      const extra: Record<string, unknown> =
        e.extra && typeof e.extra === 'object' && !Array.isArray(e.extra)
          ? { ...(e.extra as Record<string, unknown>) }
          : {};
      if (typeof e.outage_s === 'number' && Number.isFinite(e.outage_s)) extra.outage_s = e.outage_s;
      if (typeof e.buffered === 'boolean') extra.buffered = e.buffered;
      if (typeof e.camera_sensor === 'string') extra.camera_sensor = e.camera_sensor.slice(0, 32);
      if (typeof e.ip === 'string') extra.ip = e.ip.slice(0, 48);
      // Item 39: harvested edge, bump and load-cell readings. Additive; other extra fields are unchanged.
      const sweeper = e.sweeper_scale !== undefined ? e.sweeper_scale : extra.sweeper_scale;
      if (sweeper !== undefined) {
        if (sweeper && typeof sweeper === 'object' && !Array.isArray(sweeper)) {
          const s = sweeper as Record<string, unknown>;
          const obj = (v: unknown): Record<string, unknown> =>
            v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {};
          const num = (v: unknown): number | null => typeof v === 'number' && Number.isFinite(v) ? v : null;
          const load = obj(s.load);
          extra.sweeper_scale = {
            ...s,
            edge: Array.isArray(s.edge) ? s.edge.slice(0, 4).map((v: unknown) => {
              const x = obj(v);
              return { ...x, pin: num(x.pin), mv: num(x.mv), cliff: x.cliff === true, seen: x.seen === true };
            }) : [],
            bump: Array.isArray(s.bump) ? s.bump.slice(0, 4).map((v: unknown) => {
              const x = obj(v);
              return { ...x, pin: num(x.pin), pressed: x.pressed === true, seen: x.seen === true, count: num(x.count) };
            }) : [],
            load: { ...load, ok: load.ok === true, calibrated: load.calibrated === true, raw: num(load.raw), grams: num(load.grams) },
          };
        } else {
          delete extra.sweeper_scale;
        }
      }

      rowsToInsert.push({
        board_id: boardId,
        ts: tsIso,
        device_ts_ms: optInt(e.device_ts_ms, 0, 9_000_000_000_000),
        source: optStr(e.source, 24) ?? (isBatch ? 'batch' : 'heartbeat'),
        rssi: optInt(e.rssi, -130, 0),
        uptime_s: optInt(e.uptime_s ?? e.uptime, 0, 10_000_000_000),
        free_heap: optInt(e.free_heap ?? e.heap_free, 0, 64_000_000),
        temp_c: optNum(e.temp_c ?? e.temp, -40, 150),
        fps: optNum(e.fps, 0, 240),
        upload_ok: optInt(e.upload_ok ?? e.cloud_ok_count, 0, 2_000_000_000),
        upload_fail: optInt(e.upload_fail ?? e.cloud_fail_count, 0, 2_000_000_000),
        voltage_v: optNum(e.voltage_v ?? e.voltage, 0, 100),
        current_ma: optNum(e.current_ma ?? e.current, -50_000, 50_000),
        extra,
      });
    }

    if (rowsToInsert.length === 0) {
      return jsonResponse({ ok: false, error: 'empty_payload' }, 400);
    }

    const insRes = await fetch(`${supabaseUrl}/rest/v1/rex_telemetry?on_conflict=board_id,uptime_s,device_ts_ms`, {
      method: 'POST',
      headers: {
        ...serviceHeaders,
        'Content-Type': 'application/json',
        Prefer: 'resolution=ignore-duplicates,return=representation',
      },
      body: JSON.stringify(rowsToInsert),
      signal: AbortSignal.timeout(6_000),
    });

    if (!insRes.ok) {
      return jsonResponse({ ok: false, error: 'telemetry_insert_failed', status: insRes.status }, 502);
    }
    const inserted = (await insRes.json()) as TelemetryRow[];
    const latest = rowsToInsert[rowsToInsert.length - 1];

    // Evaluate server-side alert rules on the latest reading
    await evaluateTelemetryRules(supabaseUrl, serviceHeaders, serviceKey, boardId, latest, prevRow);

    // Opportunistic retention cleanup (~2% of writes; pg_cron also runs daily)
    if (Math.random() < 0.02) {
      fetch(`${supabaseUrl}/rest/v1/rpc/prune_rex_telemetry`, {
        method: 'POST',
        headers: { ...serviceHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({ max_age_days: 30, max_rows_per_board: 5000 }),
        signal: AbortSignal.timeout(4_000),
      }).catch(() => {});
    }

    return jsonResponse({
      ok: true,
      board_id: boardId,
      received: rowsToInsert.length,
      inserted: inserted.length,
      deduplicated: rowsToInsert.length - inserted.length,
      auth_mode: authCheck.authMode,
      last_seen: nowIso,
    });
  }

  // ── GET: Owner Command Center snapshot ─────────────────────────────
  if (req.method === 'GET') {
    const auth = await verifyFlipJwt(req, supabaseUrl, publishableKey, serviceKey);
    if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status);

    // Always evaluate offline alerts on dashboard load (in addition to pg_cron)
    await fetch(`${supabaseUrl}/rest/v1/rpc/evaluate_rex_offline_alerts`, {
      method: 'POST',
      headers: { ...serviceHeaders, 'Content-Type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(4_000),
    }).catch(() => {});

    const [boardsRes, telRes, alertsRes, eyesRes] = await Promise.all([
      fetch(
        `${supabaseUrl}/rest/v1/rex_boards?select=board_id,name,role,hardware,firmware_version,last_seen,online,key_hash,key_rotated_at,meta&order=board_id.asc`,
        { headers: serviceHeaders, signal: AbortSignal.timeout(4_000) },
      ),
      fetch(
        `${supabaseUrl}/rest/v1/rex_telemetry?select=id,board_id,ts,source,rssi,uptime_s,free_heap,temp_c,fps,upload_ok,upload_fail,voltage_v,current_ma,extra&order=ts.desc,id.desc&limit=180`,
        { headers: serviceHeaders, signal: AbortSignal.timeout(4_000) },
      ),
      fetch(
        `${supabaseUrl}/rest/v1/rex_alerts?select=id,board_id,rule,severity,message,value,threshold,status,created_at,updated_at,acknowledged_at,resolved_at&order=created_at.desc&limit=50`,
        { headers: serviceHeaders, signal: AbortSignal.timeout(4_000) },
      ),
      fetch(
        `${supabaseUrl}/rest/v1/rex_eyes_state?device_id=eq.${DEFAULT_BOARD_ID}&select=device_id,updated_at,size_bytes,rssi,uptime_s,camera_sensor,frame_count&limit=1`,
        { headers: serviceHeaders, signal: AbortSignal.timeout(4_000) },
      ),
    ]);

    const rawBoards = boardsRes.ok ? ((await boardsRes.json()) as BoardRow[]) : [];
    const boards = rawBoards.map((b) => ({
      board_id: b.board_id,
      name: b.name,
      role: b.role,
      hardware: b.hardware,
      firmware_version: b.firmware_version,
      last_seen: b.last_seen,
      online: b.online,
      has_own_key: Boolean(b.key_hash),
      key_rotated_at: b.key_rotated_at,
      meta: b.meta ?? {},
    }));

    const allTel = telRes.ok ? ((await telRes.json()) as TelemetryRow[]) : [];
    const telemetryByBoard: Record<string, TelemetryRow[]> = {};
    for (const row of allTel) {
      const list = telemetryByBoard[row.board_id] ?? (telemetryByBoard[row.board_id] = []);
      if (list.length < 30) list.push(row);
    }
    for (const k of Object.keys(telemetryByBoard)) {
      telemetryByBoard[k].reverse(); // oldest -> newest for sparklines
    }

    const alerts = alertsRes.ok ? ((await alertsRes.json()) as AlertRow[]) : [];
    const eyesRows = eyesRes.ok ? ((await eyesRes.json()) as Record<string, unknown>[]) : [];
    const eyesRow = eyesRows[0] ?? null;
    let eyesOnline = false;
    let eyesAgeS: number | null = null;
    if (eyesRow && typeof eyesRow.updated_at === 'string') {
      const ms = Date.parse(eyesRow.updated_at);
      if (Number.isFinite(ms)) {
        eyesAgeS = Math.max(0, Math.round((Date.now() - ms) / 1000));
        eyesOnline = eyesAgeS <= 30;
      }
    }

    return jsonResponse({
      ok: true,
      generated_at: new Date().toISOString(),
      boards,
      telemetry_by_board: telemetryByBoard,
      alerts,
      eyes: eyesRow
        ? { ...eyesRow, online: eyesOnline, age_s: eyesAgeS }
        : { device_id: DEFAULT_BOARD_ID, online: false, age_s: null, frame_count: 0 },
    });
  }

  // ── PATCH: Owner alert acknowledge / resolve ───────────────────────
  if (req.method === 'PATCH') {
    const auth = await verifyFlipJwt(req, supabaseUrl, publishableKey, serviceKey);
    if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status);

    let body: { alert_id?: number; action?: string };
    try {
      body = (await req.json()) as { alert_id?: number; action?: string };
    } catch {
      return jsonResponse({ ok: false, error: 'invalid_json' }, 400);
    }

    const alertId = typeof body.alert_id === 'number' && Number.isInteger(body.alert_id) ? body.alert_id : null;
    const action = body.action === 'acknowledge' || body.action === 'resolve' ? body.action : null;
    if (!alertId || !action) {
      return jsonResponse({ ok: false, error: 'invalid_alert_action' }, 400);
    }

    const nowIso = new Date().toISOString();
    const patch =
      action === 'acknowledge'
        ? { status: 'acknowledged', acknowledged_at: nowIso, updated_at: nowIso }
        : { status: 'resolved', resolved_at: nowIso, updated_at: nowIso };

    const patchRes = await fetch(`${supabaseUrl}/rest/v1/rex_alerts?id=eq.${alertId}`, {
      method: 'PATCH',
      headers: {
        ...serviceHeaders,
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
      },
      body: JSON.stringify(patch),
      signal: AbortSignal.timeout(4_000),
    });

    if (!patchRes.ok) {
      return jsonResponse({ ok: false, error: 'alert_update_failed', status: patchRes.status }, 502);
    }
    const updated = (await patchRes.json()) as AlertRow[];
    return jsonResponse({ ok: true, alert: updated[0] ?? null });
  }

  return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405);
});

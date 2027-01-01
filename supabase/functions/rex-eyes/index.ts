// Supabase Edge Function: rex-eyes
// Receives JPEG frames from Rex's ESP32-S3-CAM over HTTPS (device key auth)
// and serves short-lived signed URLs + status to Flip's signed-in Rex web app.
//
// Backward-compatible with v2.2/v2.3 cams using the shared REX_EYES_DEVICE_KEY
// and no x-rex-board-id header (defaults to rex-eyes-1).
// Phase 1 additions: optional x-rex-board-id, per-board SHA-256 key hash auth
// (with rotation overlap), rex_boards presence update, and rex_telemetry logging.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-rex-device-key, x-rex-board-id, x-rex-firmware, x-rex-rssi, x-rex-uptime, x-rex-sensor, x-rex-heap, x-rex-temp, x-rex-ok, x-rex-fail',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

function jsonResponse(body: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      ...(extraHeaders ?? {}),
    },
  });
}

const FLIP_USER_ID = '94bf1d74-5259-4080-b764-524b28a53f10';
const BUCKET = 'rex-eyes';
const DEFAULT_DEVICE_ID = 'rex-eyes-1';
const LATEST_PATH = 'latest.jpg';
const MAX_FRAME_BYTES = 200 * 1024; // 200 KB cap
const MIN_UPLOAD_INTERVAL_MS = 900; // ~1 fps rate limit
const ONLINE_WINDOW_S = 30;
const SIGNED_URL_TTL_S = 60;
const HISTORY_MAX_FRAMES = 50;
const HISTORY_MAX_AGE_MS = 24 * 60 * 60 * 1000;

const lastUploadByBoard = new Map<string, number>();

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
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function sanitizeBoardId(raw: string | null): string {
  if (!raw) return DEFAULT_DEVICE_ID;
  const trimmed = raw.trim().slice(0, 64);
  return /^[A-Za-z0-9._-]+$/.test(trimmed) ? trimmed : DEFAULT_DEVICE_ID;
}

function parseOptionalInt(val: string | null, min: number, max: number): number | null {
  if (!val) return null;
  const n = Number.parseInt(val.trim(), 10);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return n;
}

function parseOptionalFloat(val: string | null, min: number, max: number): number | null {
  if (!val) return null;
  const n = Number.parseFloat(val.trim());
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return n;
}

interface StateRow {
  device_id: string;
  latest_path: string;
  updated_at: string;
  size_bytes: number;
  rssi: number | null;
  uptime_s: number | null;
  camera_sensor: string | null;
  frame_count: number;
}

interface BoardAuthRow {
  board_id: string;
  name: string;
  role: string;
  firmware_version: string | null;
  key_hash: string | null;
  prev_key_hash: string | null;
}

async function pruneHistory(
  supabaseUrl: string,
  storageHeaders: Record<string, string>,
  prefix: string,
): Promise<void> {
  try {
    const listRes = await fetch(`${supabaseUrl}/storage/v1/object/list/${BUCKET}`, {
      method: 'POST',
      headers: { ...storageHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prefix,
        limit: 200,
        offset: 0,
        sortBy: { column: 'name', order: 'desc' },
      }),
      signal: AbortSignal.timeout(4_000),
    });
    if (!listRes.ok) return;
    const entries = (await listRes.json()) as { name?: string }[];
    const now = Date.now();
    const toDelete: string[] = [];
    const jpgs = entries
      .map((e) => e.name ?? '')
      .filter((name) => /^\d+\.jpg$/.test(name))
      .sort((a, b) => b.localeCompare(a));

    for (let i = 0; i < jpgs.length; i++) {
      const name = jpgs[i];
      const ts = Number.parseInt(name.slice(0, -4), 10);
      const tooOld = Number.isFinite(ts) && now - ts > HISTORY_MAX_AGE_MS;
      if (i >= HISTORY_MAX_FRAMES || tooOld) {
        toDelete.push(`${prefix}/${name}`);
      }
    }
    if (toDelete.length === 0) return;
    await fetch(`${supabaseUrl}/storage/v1/object/${BUCKET}`, {
      method: 'DELETE',
      headers: { ...storageHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefixes: toDelete }),
      signal: AbortSignal.timeout(4_000),
    });
  } catch {
    // Best-effort cleanup only.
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

  const serviceHeaders: Record<string, string> = {
    apikey: serviceKey,
    ...(serviceKey.startsWith('sb_') ? {} : { Authorization: `Bearer ${serviceKey}` }),
  };

  // ── POST: ESP32-S3-CAM frame upload ────────────────────────────────
  if (req.method === 'POST') {
    const boardId = sanitizeBoardId(req.headers.get('x-rex-board-id'));
    const providedKey = (req.headers.get('x-rex-device-key') ?? '').trim();
    if (!providedKey) {
      return jsonResponse({ ok: false, error: 'unauthorized' }, 401);
    }

    // Load board row to support per-board keys (with overlap) alongside legacy shared key
    let boardRow: BoardAuthRow | null = null;
    try {
      const bRes = await fetch(
        `${supabaseUrl}/rest/v1/rex_boards?board_id=eq.${encodeURIComponent(boardId)}&select=board_id,name,role,firmware_version,key_hash,prev_key_hash`,
        { headers: serviceHeaders, signal: AbortSignal.timeout(3_000) },
      );
      if (bRes.ok) {
        const rows = (await bRes.json()) as BoardAuthRow[];
        if (rows.length > 0) boardRow = rows[0];
      }
    } catch {
      boardRow = null;
    }

    const expectedSharedKey = (Deno.env.get('REX_EYES_DEVICE_KEY') ?? '').trim();
    const providedHash = await sha256Hex(providedKey);
    const authed =
      (boardRow?.key_hash && timingSafeEqualStr(providedHash, boardRow.key_hash.toLowerCase())) ||
      (boardRow?.prev_key_hash && timingSafeEqualStr(providedHash, boardRow.prev_key_hash.toLowerCase())) ||
      (expectedSharedKey && timingSafeEqualStr(providedKey, expectedSharedKey));

    if (!authed) {
      return jsonResponse({ ok: false, error: 'unauthorized' }, 401);
    }

    const contentType = (req.headers.get('content-type') ?? '').toLowerCase();
    if (!contentType.includes('image/jpeg')) {
      return jsonResponse({ ok: false, error: 'unsupported_media_type' }, 415);
    }

    const nowMs = Date.now();
    const lastMs = lastUploadByBoard.get(boardId) ?? 0;
    if (nowMs - lastMs < MIN_UPLOAD_INTERVAL_MS) {
      return jsonResponse({ ok: false, error: 'rate_limited' }, 429, { 'Retry-After': '1' });
    }

    const clHeader = req.headers.get('content-length');
    if (clHeader) {
      const cl = Number.parseInt(clHeader, 10);
      if (Number.isFinite(cl) && cl > MAX_FRAME_BYTES) {
        return jsonResponse({ ok: false, error: 'payload_too_large', max_bytes: MAX_FRAME_BYTES }, 413);
      }
    }

    let bytes: Uint8Array;
    try {
      bytes = new Uint8Array(await req.arrayBuffer());
    } catch {
      return jsonResponse({ ok: false, error: 'read_failed' }, 400);
    }

    if (bytes.length < 16) {
      return jsonResponse({ ok: false, error: 'empty_frame' }, 400);
    }
    if (bytes.length > MAX_FRAME_BYTES) {
      return jsonResponse({ ok: false, error: 'payload_too_large', max_bytes: MAX_FRAME_BYTES }, 413);
    }
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8) {
      return jsonResponse({ ok: false, error: 'invalid_jpeg' }, 400);
    }

    // Check DB rate limit + existing frame_count.
    let prevCount = 0;
    try {
      const stateRes = await fetch(
        `${supabaseUrl}/rest/v1/rex_eyes_state?device_id=eq.${encodeURIComponent(boardId)}&select=updated_at,frame_count`,
        { headers: serviceHeaders, signal: AbortSignal.timeout(3_000) },
      );
      if (stateRes.ok) {
        const rows = (await stateRes.json()) as { updated_at?: string; frame_count?: number }[];
        if (rows.length > 0) {
          prevCount = Number(rows[0].frame_count ?? 0) || 0;
          const prevMs = rows[0].updated_at ? Date.parse(rows[0].updated_at) : 0;
          if (Number.isFinite(prevMs) && nowMs - prevMs < MIN_UPLOAD_INTERVAL_MS) {
            lastUploadByBoard.set(boardId, prevMs);
            return jsonResponse({ ok: false, error: 'rate_limited' }, 429, { 'Retry-After': '1' });
          }
        }
      }
    } catch {
      // Proceed if state read momentarily fails.
    }

    lastUploadByBoard.set(boardId, nowMs);

    const latestPath = boardId === DEFAULT_DEVICE_ID ? LATEST_PATH : `${boardId}/latest.jpg`;
    const histPrefix = boardId === DEFAULT_DEVICE_ID ? 'history' : `${boardId}/history`;

    // 1) Upsert latest frame into private bucket rex-eyes.
    const upRes = await fetch(`${supabaseUrl}/storage/v1/object/${BUCKET}/${latestPath}`, {
      method: 'POST',
      headers: {
        ...serviceHeaders,
        'Content-Type': 'image/jpeg',
        'x-upsert': 'true',
        'Cache-Control': 'no-store',
      },
      body: bytes,
      signal: AbortSignal.timeout(8_000),
    });
    if (!upRes.ok) {
      return jsonResponse({ ok: false, error: 'storage_upload_failed', status: upRes.status }, 502);
    }

    // 2) Best-effort rolling history frame.
    const nextCount = prevCount + 1;
    const histPath = `${histPrefix}/${nowMs}.jpg`;
    fetch(`${supabaseUrl}/storage/v1/object/${BUCKET}/${histPath}`, {
      method: 'POST',
      headers: {
        ...serviceHeaders,
        'Content-Type': 'image/jpeg',
        'x-upsert': 'true',
      },
      body: bytes,
      signal: AbortSignal.timeout(5_000),
    }).catch(() => {});

    if (nextCount % 10 === 0) {
      pruneHistory(supabaseUrl, serviceHeaders, histPrefix).catch(() => {});
    }

    // 3) Upsert rex_eyes_state row.
    const rssi = parseOptionalInt(req.headers.get('x-rex-rssi'), -130, 0);
    const uptimeS = parseOptionalInt(req.headers.get('x-rex-uptime'), 0, 10_000_000_000);
    const freeHeap = parseOptionalInt(req.headers.get('x-rex-heap'), 0, 64_000_000);
    const tempC = parseOptionalFloat(req.headers.get('x-rex-temp'), -40, 150);
    const uploadOk = parseOptionalInt(req.headers.get('x-rex-ok'), 0, 2_000_000_000);
    const uploadFail = parseOptionalInt(req.headers.get('x-rex-fail'), 0, 2_000_000_000);
    const rawSensor = (req.headers.get('x-rex-sensor') ?? '').trim().slice(0, 32);
    const cameraSensor = rawSensor && /^[A-Za-z0-9._ -]+$/.test(rawSensor) ? rawSensor : null;
    const rawFw = (req.headers.get('x-rex-firmware') ?? '').trim().slice(0, 48);
    const firmwareVersion = rawFw && /^[A-Za-z0-9._ -]+$/.test(rawFw) ? rawFw : null;
    const updatedAt = new Date(nowMs).toISOString();

    const dbRes = await fetch(`${supabaseUrl}/rest/v1/rex_eyes_state?on_conflict=device_id`, {
      method: 'POST',
      headers: {
        ...serviceHeaders,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify({
        device_id: boardId,
        latest_path: latestPath,
        updated_at: updatedAt,
        size_bytes: bytes.length,
        rssi,
        uptime_s: uptimeS,
        camera_sensor: cameraSensor,
        frame_count: nextCount,
      }),
      signal: AbortSignal.timeout(4_000),
    });

    if (!dbRes.ok) {
      return jsonResponse({ ok: false, error: 'state_update_failed', status: dbRes.status }, 502);
    }

    // 4) Phase 1 additive: update rex_boards presence + record rex_telemetry row (best-effort so uploads never break).
    try {
      await fetch(`${supabaseUrl}/rest/v1/rex_boards?on_conflict=board_id`, {
        method: 'POST',
        headers: {
          ...serviceHeaders,
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates,return=minimal',
        },
        body: JSON.stringify({
          board_id: boardId,
          name: boardRow?.name ?? boardId,
          role: boardRow?.role ?? 'eye-cam',
          firmware_version: firmwareVersion ?? boardRow?.firmware_version ?? null,
          last_seen: updatedAt,
          online: true,
          updated_at: updatedAt,
        }),
        signal: AbortSignal.timeout(3_000),
      });

      await fetch(`${supabaseUrl}/rest/v1/rex_telemetry`, {
        method: 'POST',
        headers: {
          ...serviceHeaders,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal',
        },
        body: JSON.stringify({
          board_id: boardId,
          ts: updatedAt,
          source: 'eye-upload',
          rssi,
          uptime_s: uptimeS,
          free_heap: freeHeap,
          temp_c: tempC,
          upload_ok: uploadOk ?? nextCount,
          upload_fail: uploadFail,
          extra: { size_bytes: bytes.length, camera_sensor: cameraSensor, frame_count: nextCount },
        }),
        signal: AbortSignal.timeout(3_000),
      });

      // Auto-resolve any open offline alert for this board
      fetch(
        `${supabaseUrl}/rest/v1/rex_alerts?board_id=eq.${encodeURIComponent(boardId)}&rule=eq.board_offline&status=in.(open,acknowledged)`,
        {
          method: 'PATCH',
          headers: { ...serviceHeaders, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
          body: JSON.stringify({ status: 'resolved', resolved_at: updatedAt, updated_at: updatedAt }),
          signal: AbortSignal.timeout(2_500),
        },
      ).catch(() => {});
    } catch {
      // Never fail a valid camera frame upload if telemetry logging momentarily hiccups.
    }

    return jsonResponse({
      ok: true,
      board_id: boardId,
      size_bytes: bytes.length,
      updated_at: updatedAt,
      frame_count: nextCount,
    });
  }

  // ── GET: Signed-in Flip viewer ─────────────────────────────────────
  if (req.method === 'GET') {
    const authHeader = req.headers.get('authorization') ?? '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return jsonResponse({ ok: false, error: 'missing_authorization' }, 401);
    }

    let userId = '';
    try {
      const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
        headers: {
          apikey: publishableKey || serviceKey,
          Authorization: `Bearer ${token}`,
        },
        signal: AbortSignal.timeout(4_000),
      });
      if (!userRes.ok) {
        return jsonResponse({ ok: false, error: 'invalid_token' }, 401);
      }
      const user = (await userRes.json()) as { id?: string };
      userId = typeof user.id === 'string' ? user.id : '';
    } catch {
      return jsonResponse({ ok: false, error: 'auth_check_failed' }, 401);
    }

    if (userId !== FLIP_USER_ID) {
      return jsonResponse({ ok: false, error: 'forbidden' }, 403);
    }

    const reqUrl = new URL(req.url);
    const boardId = sanitizeBoardId(reqUrl.searchParams.get('board_id'));

    const stateRes = await fetch(
      `${supabaseUrl}/rest/v1/rex_eyes_state?device_id=eq.${encodeURIComponent(boardId)}&select=*`,
      { headers: serviceHeaders, signal: AbortSignal.timeout(4_000) },
    );
    if (!stateRes.ok) {
      return jsonResponse({ ok: false, error: 'state_read_failed' }, 502);
    }
    const rows = (await stateRes.json()) as StateRow[];
    if (rows.length === 0) {
      return jsonResponse({
        ok: true,
        board_id: boardId,
        online: false,
        has_frame: false,
        url: null,
        updated_at: null,
        last_seen: null,
        age_s: null,
        size_bytes: 0,
        rssi: null,
        uptime_s: null,
        camera_sensor: null,
        frame_count: 0,
      });
    }

    const row = rows[0];
    const updatedMs = Date.parse(row.updated_at);
    const ageS = Number.isFinite(updatedMs)
      ? Math.max(0, Math.round((Date.now() - updatedMs) / 1000))
      : 999999;
    const online = ageS <= ONLINE_WINDOW_S;

    let signedUrl: string | null = null;
    try {
      const signRes = await fetch(
        `${supabaseUrl}/storage/v1/object/sign/${BUCKET}/${row.latest_path || LATEST_PATH}`,
        {
          method: 'POST',
          headers: { ...serviceHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({ expiresIn: SIGNED_URL_TTL_S }),
          signal: AbortSignal.timeout(4_000),
        },
      );
      if (signRes.ok) {
        const payload = (await signRes.json()) as { signedURL?: string; signedUrl?: string };
        const raw = payload.signedURL ?? payload.signedUrl ?? '';
        if (raw) {
          if (raw.startsWith('http://') || raw.startsWith('https://')) {
            signedUrl = raw;
          } else if (raw.startsWith('/storage/v1/')) {
            signedUrl = `${supabaseUrl}${raw}`;
          } else if (raw.startsWith('/')) {
            signedUrl = `${supabaseUrl}/storage/v1${raw}`;
          } else {
            signedUrl = `${supabaseUrl}/storage/v1/${raw}`;
          }
        }
      }
    } catch {
      signedUrl = null;
    }

    return jsonResponse({
      ok: true,
      board_id: boardId,
      online,
      has_frame: Boolean(signedUrl),
      url: signedUrl,
      updated_at: row.updated_at,
      last_seen: row.updated_at,
      age_s: ageS,
      size_bytes: row.size_bytes,
      rssi: row.rssi,
      uptime_s: row.uptime_s,
      camera_sensor: row.camera_sensor,
      frame_count: row.frame_count,
    });
  }

  return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405);
});

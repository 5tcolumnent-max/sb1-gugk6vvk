// Supabase Edge Function: rex-eyes
// Receives JPEG frames from Rex's ESP32-S3-CAM over HTTPS (device key auth)
// and serves short-lived signed URLs + status to Flip's signed-in Rex web app.
//
// Deployed with verify_jwt = false so the ESP32 can POST with x-rex-device-key;
// GET verifies Flip's Supabase user JWT explicitly against /auth/v1/user.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-rex-device-key, x-rex-rssi, x-rex-uptime, x-rex-sensor',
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
const DEVICE_ID = 'rex-eyes-1';
const LATEST_PATH = 'latest.jpg';
const MAX_FRAME_BYTES = 200 * 1024; // 200 KB cap
const MIN_UPLOAD_INTERVAL_MS = 900; // ~1 fps rate limit
const ONLINE_WINDOW_S = 30;
const SIGNED_URL_TTL_S = 60;
const HISTORY_MAX_FRAMES = 50;
const HISTORY_MAX_AGE_MS = 24 * 60 * 60 * 1000;

let lastUploadMs = 0;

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

function parseOptionalInt(val: string | null, min: number, max: number): number | null {
  if (!val) return null;
  const n = Number.parseInt(val.trim(), 10);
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

async function pruneHistory(
  supabaseUrl: string,
  storageHeaders: Record<string, string>,
): Promise<void> {
  try {
    const listRes = await fetch(`${supabaseUrl}/storage/v1/object/list/${BUCKET}`, {
      method: 'POST',
      headers: { ...storageHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prefix: 'history',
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
        toDelete.push(`history/${name}`);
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
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ??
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
    const expectedKey = (Deno.env.get('REX_EYES_DEVICE_KEY') ?? '').trim();
    if (!expectedKey) {
      return jsonResponse({ ok: false, error: 'device_key_not_configured' }, 500);
    }
    const providedKey = (req.headers.get('x-rex-device-key') ?? '').trim();
    if (!providedKey || !timingSafeEqualStr(providedKey, expectedKey)) {
      return jsonResponse({ ok: false, error: 'unauthorized' }, 401);
    }

    const contentType = (req.headers.get('content-type') ?? '').toLowerCase();
    if (!contentType.includes('image/jpeg')) {
      return jsonResponse({ ok: false, error: 'unsupported_media_type' }, 415);
    }

    const nowMs = Date.now();
    if (nowMs - lastUploadMs < MIN_UPLOAD_INTERVAL_MS) {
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
        `${supabaseUrl}/rest/v1/rex_eyes_state?device_id=eq.${DEVICE_ID}&select=updated_at,frame_count`,
        { headers: serviceHeaders, signal: AbortSignal.timeout(3_000) },
      );
      if (stateRes.ok) {
        const rows = (await stateRes.json()) as { updated_at?: string; frame_count?: number }[];
        if (rows.length > 0) {
          prevCount = Number(rows[0].frame_count ?? 0) || 0;
          const prevMs = rows[0].updated_at ? Date.parse(rows[0].updated_at) : 0;
          if (Number.isFinite(prevMs) && nowMs - prevMs < MIN_UPLOAD_INTERVAL_MS) {
            lastUploadMs = prevMs;
            return jsonResponse({ ok: false, error: 'rate_limited' }, 429, { 'Retry-After': '1' });
          }
        }
      }
    } catch {
      // Proceed if state read momentarily fails.
    }

    lastUploadMs = nowMs;

    // 1) Upsert latest.jpg into private bucket rex-eyes.
    const upRes = await fetch(`${supabaseUrl}/storage/v1/object/${BUCKET}/${LATEST_PATH}`, {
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
    const histPath = `history/${nowMs}.jpg`;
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
      // Fire-and-forget prune so upload stays fast.
      pruneHistory(supabaseUrl, serviceHeaders).catch(() => {});
    }

    // 3) Upsert rex_eyes_state row.
    const rssi = parseOptionalInt(req.headers.get('x-rex-rssi'), -130, 0);
    const uptimeS = parseOptionalInt(req.headers.get('x-rex-uptime'), 0, 10_000_000_000);
    const rawSensor = (req.headers.get('x-rex-sensor') ?? '').trim().slice(0, 32);
    const cameraSensor = rawSensor && /^[A-Za-z0-9._ -]+$/.test(rawSensor) ? rawSensor : null;
    const updatedAt = new Date(nowMs).toISOString();

    const dbRes = await fetch(`${supabaseUrl}/rest/v1/rex_eyes_state?on_conflict=device_id`, {
      method: 'POST',
      headers: {
        ...serviceHeaders,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify({
        device_id: DEVICE_ID,
        latest_path: LATEST_PATH,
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

    return jsonResponse({
      ok: true,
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

    const stateRes = await fetch(
      `${supabaseUrl}/rest/v1/rex_eyes_state?device_id=eq.${DEVICE_ID}&select=*`,
      { headers: serviceHeaders, signal: AbortSignal.timeout(4_000) },
    );
    if (!stateRes.ok) {
      return jsonResponse({ ok: false, error: 'state_read_failed' }, 502);
    }
    const rows = (await stateRes.json()) as StateRow[];
    if (rows.length === 0) {
      return jsonResponse({
        ok: true,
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

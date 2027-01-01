// rex-body — cloud e-stop flag for the body controller (Phase 2, step 23).
// GET  + device key  -> { estop: boolean }   (board rex-body-1 polls every 5 s)
// GET  + Flip JWT    -> current flag
// POST + Flip JWT    -> { estop: boolean } sets/clears the flag
// The cloud flag can only STOP motion. Clearing it never arms servos; arming is
// a manual serial "reset" then "arm" at the bench. The hardware e-stop works
// with or without the cloud.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-rex-device-key, x-rex-board-id, x-rex-firmware',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const FLIP_USER_ID = '94bf1d74-5259-4080-b764-524b28a53f10';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}

async function sha256Hex(s: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, '0')).join('');
}
function safeEq(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
const serviceKey = Deno.env.get('REX_BACKEND_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('REX_SERVICE_ROLE_KEY') ?? '';
const serviceHeaders: Record<string, string> = {
  apikey: serviceKey,
  ...(serviceKey.startsWith('sb_') ? {} : { Authorization: `Bearer ${serviceKey}` }),
};

// Same device-key rules as rex-telemetry: per-board key hash (with rotation overlap) or legacy shared key.
async function deviceOk(req: Request, boardId: string): Promise<boolean> {
  const provided = (req.headers.get('x-rex-device-key') ?? '').trim();
  if (!provided) return false;
  const res = await fetch(`${supabaseUrl}/rest/v1/rex_boards?board_id=eq.${encodeURIComponent(boardId)}&select=key_hash,prev_key_hash`, { headers: serviceHeaders });
  const rows = res.ok ? ((await res.json()) as { key_hash: string | null; prev_key_hash: string | null }[]) : [];
  const b = rows[0];
  const h = await sha256Hex(provided);
  if (b?.key_hash && safeEq(h, b.key_hash.toLowerCase())) return true;
  if (b?.prev_key_hash && safeEq(h, b.prev_key_hash.toLowerCase())) return true;
  const shared = (Deno.env.get('REX_EYES_DEVICE_KEY') ?? '').trim();
  return !!shared && safeEq(provided, shared);
}

async function ownerOk(req: Request): Promise<boolean> {
  const auth = req.headers.get('Authorization') ?? '';
  if (!auth.startsWith('Bearer ')) return false;
  const anon = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const res = await fetch(`${supabaseUrl}/auth/v1/user`, { headers: { Authorization: auth, apikey: anon || serviceKey } });
  if (!res.ok) return false;
  const user = (await res.json()) as { id?: string };
  return user.id === FLIP_USER_ID;
}


Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (!supabaseUrl || !serviceKey) return json({ ok: false, error: 'server_misconfigured' }, 500);
  const url = new URL(req.url);
  const boardId = (req.headers.get('x-rex-board-id') ?? url.searchParams.get('board_id') ?? 'rex-body-1').trim();
  if (!/^[A-Za-z0-9._-]{1,64}$/.test(boardId)) return json({ ok: false, error: 'bad_board_id' }, 400);

  const readFlag = async () => {
    const res = await fetch(`${supabaseUrl}/rest/v1/rex_body_control?board_id=eq.${encodeURIComponent(boardId)}&select=board_id,estop,estop_set_at,estop_cleared_at,updated_at`, { headers: serviceHeaders });
    const rows = res.ok ? ((await res.json()) as Record<string, unknown>[]) : [];
    return rows[0] ?? null;
  };

  if (req.method === 'GET') {
    const isDevice = !!(req.headers.get('x-rex-device-key') ?? '').trim();
    if (isDevice) {
      if (!(await deviceOk(req, boardId))) return json({ ok: false, error: 'unauthorized' }, 401);
    } else if (!(await ownerOk(req))) {
      return json({ ok: false, error: 'forbidden' }, 403);
    }
    const row = await readFlag();
    // Unknown board: fail safe by reporting estop true to a device.
    if (!row) return json({ ok: true, board_id: boardId, estop: isDevice ? true : false, known: false });
    return json({ ok: true, known: true, ...row });
  }

  if (req.method === 'POST') {
    if (!(await ownerOk(req))) return json({ ok: false, error: 'forbidden' }, 403);
    let body: Record<string, unknown>;
    try { body = await req.json(); } catch { return json({ ok: false, error: 'invalid_json' }, 400); }
    if (typeof body.estop !== 'boolean') return json({ ok: false, error: 'estop_boolean_required' }, 400);
    const now = new Date().toISOString();
    const patch: Record<string, unknown> = { board_id: boardId, estop: body.estop, updated_at: now };
    if (body.estop) patch.estop_set_at = now; else patch.estop_cleared_at = now;
    if (typeof body.note === 'string') patch.note = body.note.slice(0, 200);
    const res = await fetch(`${supabaseUrl}/rest/v1/rex_body_control?on_conflict=board_id`, {
      method: 'POST',
      headers: { ...serviceHeaders, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=representation' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) return json({ ok: false, error: 'write_failed', status: res.status }, 502);
    const rows = (await res.json()) as Record<string, unknown>[];
    return json({ ok: true, ...(rows[0] ?? {}) });
  }
  return json({ ok: false, error: 'method_not_allowed' }, 405);
});

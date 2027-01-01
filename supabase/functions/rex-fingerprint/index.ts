// rex-fingerprint — R307 match events (Phase 2, step 24).
// POST + device key -> stores { event: verify|enroll|delete, matched, slot, confidence }.
//                      Never accepts or stores fingerprint images or templates.
// GET  + Flip JWT   -> recent events (owner only).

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
  const boardId = (req.headers.get('x-rex-board-id') ?? 'rex-finger-1').trim().slice(0, 64);

  if (req.method === 'POST') {
    if (!(await deviceOk(req, boardId))) return json({ ok: false, error: 'unauthorized' }, 401);
    let body: Record<string, unknown>;
    try { body = await req.json(); } catch { return json({ ok: false, error: 'invalid_json' }, 400); }
    const allowed = ['verify', 'enroll', 'delete'];
    const event = typeof body.event === 'string' && allowed.includes(body.event) ? body.event : null;
    if (!event) return json({ ok: false, error: 'bad_event' }, 400);
    // Reject anything that looks like image/template data.
    for (const k of Object.keys(body)) {
      if (/image|template|raw|data/i.test(k)) return json({ ok: false, error: 'biometric_data_not_accepted' }, 400);
    }
    const intOrNull = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.trunc(v))) : null);
    const row = {
      board_id: boardId,
      event,
      matched: body.matched === true,
      slot: intOrNull(body.slot, 1000),
      confidence: intOrNull(body.confidence, 100000),
      firmware_version: (req.headers.get('x-rex-firmware') ?? '').slice(0, 48) || null,
    };
    const res = await fetch(`${supabaseUrl}/rest/v1/rex_fingerprint_events`, {
      method: 'POST',
      headers: { ...serviceHeaders, 'Content-Type': 'application/json', Prefer: 'return=representation' },
      body: JSON.stringify(row),
    });
    if (!res.ok) return json({ ok: false, error: 'write_failed', status: res.status }, 502);
    const rows = (await res.json()) as { id: number }[];
    return json({ ok: true, id: rows[0]?.id ?? null });
  }

  if (req.method === 'GET') {
    if (!(await ownerOk(req))) return json({ ok: false, error: 'forbidden' }, 403);
    const res = await fetch(`${supabaseUrl}/rest/v1/rex_fingerprint_events?select=id,board_id,event,matched,slot,confidence,firmware_version,created_at&order=created_at.desc&limit=50`, { headers: serviceHeaders });
    if (!res.ok) return json({ ok: false, error: 'read_failed' }, 502);
    return json({ ok: true, events: await res.json() });
  }
  return json({ ok: false, error: 'method_not_allowed' }, 405);
});

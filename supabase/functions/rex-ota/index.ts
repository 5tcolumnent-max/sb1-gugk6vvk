// rex-ota — owner-approved, signed firmware updates (Phase 3, step 36).
// Device (x-rex-device-key):
//   GET  -> { update: false } or { update: true, release_id, version, sha256, signature, size, download_url }
//           Only a release Flip APPROVED for this board id is returned. download_url is a
//           signed URL (10 min) into the PRIVATE bucket rex-firmware.
//   POST -> { release_id, status: verified|installed|rejected|failed, detail } device progress report.
// Owner (Flip JWT):
//   GET  ?owner=1 -> list releases
//   POST { action: 'create', board_id, version, storage_path, sha256, signature, size_bytes }
//   POST { action: 'approve' | 'cancel', release_id }

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-rex-device-key, x-rex-board-id, x-rex-firmware',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const FLIP_USER_ID = '94bf1d74-5259-4080-b764-524b28a53f10';
const BUCKET = 'rex-firmware';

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

interface Release {
  id: string;
  board_id: string;
  version: string;
  storage_path: string;
  sha256: string;
  signature: string;
  size_bytes: number | null;
  status: string;
}

async function signedUrl(path: string): Promise<string | null> {
  const res = await fetch(`${supabaseUrl}/storage/v1/object/sign/${BUCKET}/${path.split('/').map(encodeURIComponent).join('/')}`, {
    method: 'POST',
    headers: { ...serviceHeaders, 'Content-Type': 'application/json' },
    body: JSON.stringify({ expiresIn: 600 }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { signedURL?: string };
  return data.signedURL ?? null;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (!supabaseUrl || !serviceKey) return json({ ok: false, error: 'server_misconfigured' }, 500);
  const url = new URL(req.url);
  const isDevice = !!(req.headers.get('x-rex-device-key') ?? '').trim();
  const boardId = (req.headers.get('x-rex-board-id') ?? '').trim();

  if (req.method === 'GET' && isDevice) {
    if (!/^[A-Za-z0-9._-]{1,64}$/.test(boardId)) return json({ ok: false, error: 'bad_board_id' }, 400);
    if (!(await deviceOk(req, boardId))) return json({ ok: false, error: 'unauthorized' }, 401);
    const res = await fetch(
      `${supabaseUrl}/rest/v1/rex_ota_releases?board_id=eq.${encodeURIComponent(boardId)}&status=eq.approved&select=id,board_id,version,storage_path,sha256,signature,size_bytes,status&order=approved_at.desc&limit=1`,
      { headers: serviceHeaders },
    );
    const rows = res.ok ? ((await res.json()) as Release[]) : [];
    const rel = rows[0];
    if (!rel) return json({ ok: true, update: false });
    const dl = await signedUrl(rel.storage_path);
    if (!dl) return json({ ok: true, update: false, error: 'image_unavailable' });
    return json({
      ok: true,
      update: true,
      release_id: rel.id,
      version: rel.version,
      sha256: rel.sha256,
      signature: rel.signature,
      size: rel.size_bytes,
      download_url: dl,
    });
  }

  if (req.method === 'POST' && isDevice) {
    if (!(await deviceOk(req, boardId))) return json({ ok: false, error: 'unauthorized' }, 401);
    let body: Record<string, unknown>;
    try { body = await req.json(); } catch { return json({ ok: false, error: 'invalid_json' }, 400); }
    const id = typeof body.release_id === 'string' ? body.release_id : '';
    const status = typeof body.status === 'string' ? body.status : '';
    if (!/^[0-9a-f-]{36}$/.test(id) || !['verified', 'installed', 'rejected', 'failed'].includes(status)) {
      return json({ ok: false, error: 'bad_report' }, 400);
    }
    const detail = typeof body.detail === 'string' ? body.detail.slice(0, 200) : null;
    const res = await fetch(
      `${supabaseUrl}/rest/v1/rex_ota_releases?id=eq.${id}&board_id=eq.${encodeURIComponent(boardId)}&status=in.(approved,verified)`,
      {
        method: 'PATCH',
        headers: { ...serviceHeaders, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({ status, device_detail: detail, updated_at: new Date().toISOString() }),
      },
    );
    return json({ ok: res.ok });
  }

  if (!(await ownerOk(req))) return json({ ok: false, error: 'forbidden' }, 403);

  if (req.method === 'GET') {
    const res = await fetch(
      `${supabaseUrl}/rest/v1/rex_ota_releases?select=id,board_id,version,storage_path,sha256,size_bytes,status,approved_at,device_detail,created_at,updated_at&order=created_at.desc&limit=50`,
      { headers: serviceHeaders },
    );
    if (!res.ok) return json({ ok: false, error: 'read_failed' }, 502);
    return json({ ok: true, releases: await res.json() });
  }

  if (req.method === 'POST') {
    let body: Record<string, unknown>;
    try { body = await req.json(); } catch { return json({ ok: false, error: 'invalid_json' }, 400); }
    const action = typeof body.action === 'string' ? body.action : '';
    const now = new Date().toISOString();
    if (action === 'create') {
      const b = typeof body.board_id === 'string' ? body.board_id : '';
      const version = typeof body.version === 'string' ? body.version.slice(0, 64) : '';
      const path = typeof body.storage_path === 'string' ? body.storage_path : '';
      const sha = typeof body.sha256 === 'string' ? body.sha256.toLowerCase() : '';
      const sig = typeof body.signature === 'string' ? body.signature.trim() : '';
      if (!/^[A-Za-z0-9._-]{1,64}$/.test(b) || !version || !/^[A-Za-z0-9._\/-]{1,200}$/.test(path) || path.includes('..')) {
        return json({ ok: false, error: 'bad_release' }, 400);
      }
      if (!/^[0-9a-f]{64}$/.test(sha) || !/^[A-Za-z0-9+/=]{40,200}$/.test(sig)) return json({ ok: false, error: 'bad_hash_or_signature' }, 400);
      const size = typeof body.size_bytes === 'number' ? Math.trunc(body.size_bytes) : null;
      const res = await fetch(`${supabaseUrl}/rest/v1/rex_ota_releases`, {
        method: 'POST',
        headers: { ...serviceHeaders, 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify({ board_id: b, version, storage_path: path, sha256: sha, signature: sig, size_bytes: size, status: 'pending' }),
      });
      if (!res.ok) return json({ ok: false, error: 'write_failed', status: res.status }, 502);
      return json({ ok: true, release: ((await res.json()) as unknown[])[0] ?? null });
    }
    if (action === 'approve' || action === 'cancel') {
      const id = typeof body.release_id === 'string' ? body.release_id : '';
      if (!/^[0-9a-f-]{36}$/.test(id)) return json({ ok: false, error: 'bad_release_id' }, 400);
      const patch = action === 'approve'
        ? { status: 'approved', approved_at: now, updated_at: now }
        : { status: 'cancelled', updated_at: now };
      const filter = action === 'approve' ? '&status=eq.pending' : '&status=in.(pending,approved)';
      const res = await fetch(`${supabaseUrl}/rest/v1/rex_ota_releases?id=eq.${id}${filter}`, {
        method: 'PATCH',
        headers: { ...serviceHeaders, 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify(patch),
      });
      if (!res.ok) return json({ ok: false, error: 'write_failed' }, 502);
      const rows = (await res.json()) as unknown[];
      if (!rows.length) return json({ ok: false, error: 'release_not_in_expected_state' }, 409);
      return json({ ok: true, release: rows[0] });
    }
    return json({ ok: false, error: 'bad_action' }, 400);
  }
  return json({ ok: false, error: 'method_not_allowed' }, 405);
});

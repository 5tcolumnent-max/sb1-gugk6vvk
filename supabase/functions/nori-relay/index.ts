/*
 * nori-relay — Supabase Edge Function (Dec 31, 2026).
 *
 * Direct Nori lane in the Luna Hub. When Flip sends a line to Nori, the Hub
 * calls this function with { text } instead of inserting the row itself.
 * This function:
 *   1. requires a signed-in user AND that the user is Flip (owner);
 *   2. saves the line to bridge_notes as author 'flip', title 'hub:Nori',
 *      note_key 'hub:<uuid>' — the same shape every Hub line uses;
 *   3. POSTs a JSON payload to NORI_WEBHOOK_URL, signed Stripe-style:
 *        X-Nori-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256(secret, "<t>.<raw body>")>
 *      using NORI_WEBHOOK_SECRET;
 *   4. answers { ok, id, delivered }. The message stays saved even when the
 *      webhook is not delivered.
 *
 * Nori answers by inserting a bridge_notes row with author 'nori',
 * title 'hub:Nori', note_key 'hub:nori-reply:<message_id>'. The Hub's normal
 * poll shows it as Nori and speaks it.
 *
 * Secrets NORI_WEBHOOK_URL and NORI_WEBHOOK_SECRET live only here on the
 * server; they are never returned or logged.
 */

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

const FLIP_USER_ID = '94bf1d74-5259-4080-b764-524b28a53f10';
const MAX_TEXT_CHARS = 4000;
const WEBHOOK_TIMEOUT_MS = 8000;

async function hmacHex(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data)));
  return [...sig].map((b) => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405);

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey =
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('REX_SERVICE_ROLE_KEY') ?? '';
  if (!supabaseUrl || !serviceKey) return jsonResponse({ ok: false, error: 'server_not_configured' }, 503);
  const publishableKey = Deno.env.get('SUPABASE_ANON_KEY') ?? req.headers.get('apikey') ?? serviceKey;

  // ── 1. Signed-in user check, Flip only ─────────────────────────
  const auth = req.headers.get('Authorization') ?? '';
  if (!auth.startsWith('Bearer ')) return jsonResponse({ ok: false, error: 'not_signed_in' }, 401);
  const token = auth.slice('Bearer '.length).trim();
  if (!token) return jsonResponse({ ok: false, error: 'not_signed_in' }, 401);
  let userId = '';
  try {
    const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: { apikey: publishableKey, Authorization: `Bearer ${token}` },
    });
    if (!userRes.ok) return jsonResponse({ ok: false, error: 'not_signed_in' }, 401);
    const user = (await userRes.json()) as { id?: string; role?: string; is_anonymous?: boolean };
    if (!user?.id || user.role === 'anon' || user.is_anonymous) {
      return jsonResponse({ ok: false, error: 'not_signed_in' }, 401);
    }
    userId = user.id;
  } catch {
    return jsonResponse({ ok: false, error: 'auth_check_failed' }, 502);
  }
  if (userId !== FLIP_USER_ID) return jsonResponse({ ok: false, error: 'not_allowed' }, 403);

  // ── 2. Validate the message ────────────────────────────────────
  let body: Record<string, unknown> = {};
  try {
    const parsed = await req.json();
    if (parsed && typeof parsed === 'object') body = parsed as Record<string, unknown>;
  } catch {
    return jsonResponse({ ok: false, error: 'bad_json' }, 400);
  }
  const text = typeof body.text === 'string' ? body.text.trim() : '';
  if (!text) return jsonResponse({ ok: false, error: 'missing_text' }, 400);
  if (text.length > MAX_TEXT_CHARS) return jsonResponse({ ok: false, error: 'text_too_long' }, 400);

  // ── 3. Save Flip's line to the bridge ──────────────────────────
  const dbHeaders: Record<string, string> = {
    apikey: serviceKey,
    ...(serviceKey.startsWith('sb_') ? {} : { Authorization: `Bearer ${serviceKey}` }),
    'Content-Type': 'application/json',
  };
  const noteKey = `hub:${crypto.randomUUID()}`;
  let saved: { id: string; note_key: string; created_at: string } | null = null;
  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/bridge_notes?select=id,note_key,created_at`, {
      method: 'POST',
      headers: { ...dbHeaders, Prefer: 'return=representation' },
      body: JSON.stringify({
        source_chat: 'main',
        author: 'flip',
        kind: 'note',
        note_key: noteKey,
        title: 'hub:Nori',
        body: text,
      }),
    });
    if (res.ok) {
      const rows = (await res.json()) as { id?: string; note_key?: string; created_at?: string }[];
      if (Array.isArray(rows) && rows[0]?.id) {
        saved = {
          id: String(rows[0].id),
          note_key: String(rows[0].note_key ?? noteKey),
          created_at: String(rows[0].created_at ?? new Date().toISOString()),
        };
      }
    } else {
      console.error('nori-relay insert failed', res.status);
    }
  } catch (err) {
    console.error('nori-relay insert error', err instanceof Error ? err.message : err);
  }
  if (!saved) return jsonResponse({ ok: false, error: 'save_failed' }, 502);

  // ── 4. Forward to Nori's webhook, signed ───────────────────────
  const webhookUrl = Deno.env.get('NORI_WEBHOOK_URL') ?? '';
  const webhookSecret = Deno.env.get('NORI_WEBHOOK_SECRET') ?? '';
  if (!webhookUrl || !webhookSecret) {
    return jsonResponse({ ok: true, id: saved.id, delivered: false, reason: 'not_configured' });
  }
  const payload = {
    type: 'rex_hub.nori_message',
    version: 1,
    source: 'rex-hub',
    lane: 'Nori',
    message_id: saved.id,
    note_key: saved.note_key,
    author: 'flip',
    user_id: userId,
    text,
    created_at: saved.created_at,
    reply: {
      table: 'bridge_notes',
      title: 'hub:Nori',
      author: 'nori',
      note_key: `hub:nori-reply:${saved.id}`,
    },
  };
  const rawBody = JSON.stringify(payload);
  const t = Math.floor(Date.now() / 1000);
  let delivered = false;
  let reason: string | undefined;
  try {
    const v1 = await hmacHex(webhookSecret, `${t}.${rawBody}`);
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Nori-Signature': `t=${t},v1=${v1}`,
      },
      body: rawBody,
      signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
    });
    delivered = res.ok;
    if (!res.ok) {
      reason = `webhook_status_${res.status}`;
      console.error('nori-relay webhook failed', res.status);
    }
    await res.body?.cancel().catch(() => {});
  } catch (err) {
    reason = 'webhook_unreachable';
    console.error('nori-relay webhook error', err instanceof Error ? err.name : 'error');
  }
  return jsonResponse({ ok: true, id: saved.id, delivered, ...(reason ? { reason } : {}) });
});

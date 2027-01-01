/**
 * rex-data — Supabase Edge Function (read-only data snapshot for Rex).
 *
 * Added Dec 31, 2026 ("wire Rex to all databases"), for the upcoming ESP32
 * robot brain and for any app that wants Rex's view of Flip's data tables.
 * It returns the same whitelisted snapshot that rex-gemini puts in Rex's
 * context, plus the "Needs Flip's attention" flags, as JSON.
 *
 * How the ESP32 (or any device/app) calls it, with Flip's session token:
 *
 *   POST https://dmaydoibljhexcuimvzp.supabase.co/functions/v1/rex-data
 *   Headers:
 *     apikey: <the project's publishable/anon key>   (public client key)
 *     Authorization: Bearer <Flip's signed-in access token>
 *     Content-Type: application/json
 *   Body (optional):
 *     { "question": "any updates on the sensors?",  // focuses matching tables
 *       "format": "json" | "text" | "both" }          // default "both"
 *   GET works too: /functions/v1/rex-data?question=sensors&format=text
 *
 *   Flip's access token comes from his normal Supabase sign-in
 *   (POST /auth/v1/token?grant_type=password or a refresh with
 *   grant_type=refresh_token). Access tokens expire (about an hour), so the
 *   device refreshes with the refresh token it was given. No device secret
 *   is added here: only a valid signed-in session belonging to Flip is
 *   accepted. Anyone else gets 401/403.
 *
 * Response (format "both"):
 *   { ok, generated_at, attention: [{level, table, text}],
 *     tables: [{table, label, ok, rows, newest, relevant, latest: [...]}],
 *     text: "<the same snapshot text Rex sees>" }
 *
 * Safety: verify_jwt is on (deploy with the default, NOT --no-verify-jwt).
 * The function also checks the user with /auth/v1/user and requires Flip's
 * user id. It only sends HTTP GET selects to whitelisted tables, never
 * writes, and never reads passkey_*, biometric_credentials,
 * push_subscriptions, user_preferences, or sensitive columns.
 *
 * Secrets: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (fallback
 * REX_SERVICE_ROLE_KEY), SUPABASE_ANON_KEY — provided by Supabase, read
 * from the environment only.
 */

import {
  buildSnapshot,
  FLIP_USER_ID,
  loadRexData,
  REX_DATA_EXCLUDED,
} from '../_shared/rex-data-snapshot.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'GET' && req.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey =
    Deno.env.get('REX_BACKEND_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('REX_SERVICE_ROLE_KEY') ?? '';
  if (!supabaseUrl || !serviceKey) return jsonResponse({ ok: false, error: 'server_not_configured' }, 503);
  const dbHeaders: Record<string, string> = {
    apikey: serviceKey,
    ...(serviceKey.startsWith('sb_') ? {} : { Authorization: `Bearer ${serviceKey}` }),
    'Content-Type': 'application/json',
  };
  const publishableKey =
    Deno.env.get('SUPABASE_ANON_KEY') ?? req.headers.get('apikey') ?? serviceKey;

  // Signed-in user check, then Flip only.
  const auth = req.headers.get('Authorization') ?? '';
  if (!auth.startsWith('Bearer ')) return jsonResponse({ ok: false, error: 'not_signed_in' }, 401);
  const token = auth.slice('Bearer '.length).trim();
  let userId = '';
  try {
    const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: { apikey: publishableKey, Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(5_000),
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
  if (userId !== FLIP_USER_ID) return jsonResponse({ ok: false, error: 'forbidden' }, 403);

  // Optional question and format, from the query string or a JSON body.
  const url = new URL(req.url);
  let question = url.searchParams.get('question') ?? '';
  let format = (url.searchParams.get('format') ?? 'both').toLowerCase();
  if (req.method === 'POST') {
    try {
      const raw = await req.text();
      if (raw.trim()) {
        const body = JSON.parse(raw) as Record<string, unknown>;
        if (typeof body.question === 'string') question = body.question;
        if (typeof body.format === 'string') format = body.format.toLowerCase();
      }
    } catch {
      return jsonResponse({ ok: false, error: 'bad_json' }, 400);
    }
  }
  question = question.slice(0, 2_000);
  if (!['json', 'text', 'both'].includes(format)) format = 'both';

  const data = await loadRexData({ supabaseUrl, dbHeaders, userId, timeoutMs: 6_000 });
  if (!data.some((d) => d.ok)) return jsonResponse({ ok: false, error: 'data_unavailable' }, 502);
  const snap = buildSnapshot(data, question, { maxChars: format === 'json' ? 3_000 : 6_000 });

  if (format === 'text') {
    return new Response(snap.text, { status: 200, headers: { ...corsHeaders, 'Content-Type': 'text/plain; charset=utf-8' } });
  }
  const payload: Record<string, unknown> = {
    ok: true,
    generated_at: snap.generated_at,
    attention: snap.attention,
    tables: snap.tables,
    excluded: Object.keys(REX_DATA_EXCLUDED),
  };
  if (format === 'both') payload.text = snap.text;
  return jsonResponse(payload);
});

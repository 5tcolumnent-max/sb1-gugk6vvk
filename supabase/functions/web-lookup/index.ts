import { createClient } from 'npm:@supabase/supabase-js@2.57.4';

/**
 * web-lookup — Supabase Edge Function skeleton (Lane 4: web lookup —
 * Rex looking things up himself).
 *
 * STAGED Dec 28, 2026, in
 * `rex-app-wiring-staging/2026-12-28-web-lookup-lane/` — NOT DEPLOYED,
 * NOT LIVE, NOT MERGED. Repo path at merge time (Flip's word only):
 * `supabase/functions/web-lookup/index.ts` in
 * `5tcolumnent-max/sb1-gugk6vvk`, against the app exactly as merged
 * through PR #15 and Supabase project `dmaydoibljhexcuimvzp`.
 *
 * What this function is: the back-end half of the web-lookup lane
 * from the Dec 28, 2026 lanes prep sheet (Lane 4). The front-end
 * panel (src/components/WebLookupPanel.tsx) sends it a query; it
 * calls a search provider with the lane's API key and returns a
 * normalized result list. The key lives ONLY here, as a Supabase
 * secret — never in the front end, never in code.
 *
 * Provider status (updated Dec 28, 2026):
 * - Provider CHOSEN by Flip Dec 28, 2026: Tavily. The PROVIDER
 *   SLOT below is filled with Tavily's real request/response
 *   shapes, verified live from Luna's side the same day (the key
 *   Flip entered through secure entry returned real results).
 * - The key exists in Flip's secure vault. This function reads
 *   ONLY the WEB_LOOKUP_API_KEY Supabase secret, which is set as
 *   a separate step (Flip's paste into the Supabase dashboard —
 *   the vault never hands the raw key to anyone, Luna included).
 *   Until that secret is set, every request still fails honestly
 *   with `lane_not_configured` — this function never fabricates
 *   results.
 * - Tavily's free tier (1,000 credits/month) is what Flip signed
 *   up for; no paid plan was taken and no price is promised here.
 */

// ── Normalized shapes (the contract with the front-end panel) ───

interface WebLookupResult {
  title: string;
  url: string;
  snippet: string;
}

interface WebLookupSuccess {
  configured: true;
  query: string;
  results: WebLookupResult[];
}

type LaneErrorCode =
  | 'lane_not_configured'
  | 'provider_not_selected'
  | 'bad_request'
  | 'method_not_allowed'
  | 'provider_error'
  | 'not_signed_in';

interface WebLookupFailure {
  configured: false;
  error: LaneErrorCode;
  message: string;
}

// ── Configuration ────────────────────────────────────────────────

// The API key is read ONLY from the WEB_LOOKUP_API_KEY Supabase
// secret (stored via secure entry / `supabase secrets set`, never
// hardcoded, never committed). Absent secret ⇒ not configured.
const API_KEY_ENV = 'WEB_LOOKUP_API_KEY';

const MAX_QUERY_CHARS = 500;
const DEFAULT_RESULT_COUNT = 5;
const MAX_RESULT_COUNT = 10;

// ── PROVIDER SLOT — FILLED: Tavily (Flip's choice, Dec 28, 2026) ──
//
// Tavily's search endpoint, request shape and response shape were
// verified against Tavily's own docs and by a live call from
// Luna's side on Dec 28, 2026:
//   - POST https://api.tavily.com/search
//   - Key travels as an Authorization: Bearer header.
//   - Body: { query, max_results }.
//   - Response: { results: [{ title, url, content, ... }] },
//     where `content` is the result text the panel shows as the
//     snippet.
//
// The `provider_not_selected` gate below stays in the code as a
// guard, but with the endpoint set it no longer triggers.

const PROVIDER_ENDPOINT: string | null = 'https://api.tavily.com/search';

function buildProviderRequest(
  query: string,
  count: number,
  apiKey: string,
): { url: string; init: RequestInit } {
  // Tavily request shape: JSON POST, key in the Authorization
  // header, result count carried as `max_results`.
  return {
    url: PROVIDER_ENDPOINT as string,
    init: {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ query, max_results: count }),
    },
  };
}

function mapProviderResponse(payload: unknown): WebLookupResult[] {
  // Tavily response mapping: reads the `results` array; each item's
  // `content` field is the snippet. The alias keys stay as a
  // defensive fallback; anything unrecognized maps to an empty
  // list rather than invented results.
  const items =
    payload !== null &&
    typeof payload === 'object' &&
    Array.isArray((payload as { results?: unknown }).results)
      ? ((payload as { results: unknown[] }).results as unknown[])
      : [];
  const out: WebLookupResult[] = [];
  for (const item of items) {
    if (item === null || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const pick = (...keys: string[]): string => {
      for (const k of keys) {
        if (typeof rec[k] === 'string' && (rec[k] as string).length > 0) {
          return rec[k] as string;
        }
      }
      return '';
    };
    const title = pick('title', 'name');
    const url = pick('url', 'link', 'href');
    const snippet = pick('content', 'snippet', 'text', 'description');
    if (url.length === 0) continue;
    out.push({ title, url, snippet });
  }
  return out;
}

// ── HTTP plumbing ────────────────────────────────────────────────

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(
  body: WebLookupSuccess | WebLookupFailure,
  status: number,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function fail(
  error: LaneErrorCode,
  message: string,
  status: number,
): Response {
  return jsonResponse({ configured: false, error, message }, status);
}

// ── Handler ──────────────────────────────────────────────────────

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return fail(
      'method_not_allowed',
      'web-lookup accepts POST only.',
      405,
    );
  }

  // Only signed-in users may use web lookup. The anon/publishable key
  // alone is not a user session.
  const unauthorized = () =>
    jsonResponse(
      {
        configured: false,
        error: 'not_signed_in',
        message: 'Please sign in to use web lookup.',
      },
      401,
    );
  const auth = req.headers.get('Authorization') ?? '';
  if (!auth.startsWith('Bearer ')) return unauthorized();
  const token = auth.slice('Bearer '.length).trim();
  if (!token) return unauthorized();
  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const supabaseKey =
    Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('REX_SERVICE_ROLE_KEY') ?? '';
  if (!supabaseUrl || !supabaseKey) {
    return fail('lane_not_configured', 'Web lookup could not verify the sign-in session.', 503);
  }
  try {
    const supabase = createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data.user || data.user.role === 'anon' || data.user.is_anonymous) {
      return unauthorized();
    }
  } catch {
    return unauthorized();
  }

  // Gate 1 — the key. Absent secret ⇒ the lane is not configured,
  // and that is the whole answer. No call is attempted.
  const apiKey = Deno.env.get(API_KEY_ENV);
  if (!apiKey) {
    return fail(
      'lane_not_configured',
      'Web lookup lane is not configured: the provider (Tavily) ' +
        'is chosen and the key is in Flip\'s vault, but the ' +
        'WEB_LOOKUP_API_KEY back-end secret has not been set yet. ' +
        'That is one paste in the Supabase dashboard (Flip step).',
      503,
    );
  }

  // Gate 2 — the provider slot. A key without a chosen provider
  // still cannot call anything, and says so.
  if (PROVIDER_ENDPOINT === null) {
    return fail(
      'provider_not_selected',
      'Web lookup lane has a key stored but no search provider ' +
        'has been selected yet, so there is nothing to call.',
      501,
    );
  }

  // Request shape: { query: string, count?: number }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return fail('bad_request', 'Request body must be JSON.', 400);
  }
  const queryRaw =
    body !== null && typeof body === 'object'
      ? (body as { query?: unknown }).query
      : undefined;
  if (typeof queryRaw !== 'string' || queryRaw.trim().length === 0) {
    return fail(
      'bad_request',
      'Request body must carry a non-empty string "query".',
      400,
    );
  }
  const query = queryRaw.trim().slice(0, MAX_QUERY_CHARS);
  const countRaw =
    body !== null && typeof body === 'object'
      ? (body as { count?: unknown }).count
      : undefined;
  const count =
    typeof countRaw === 'number' && Number.isFinite(countRaw)
      ? Math.min(MAX_RESULT_COUNT, Math.max(1, Math.floor(countRaw)))
      : DEFAULT_RESULT_COUNT;

  // The one real call this lane exists to make — provider-agnostic
  // fetch through the PROVIDER SLOT above.
  let payload: unknown;
  try {
    const { url, init } = buildProviderRequest(query, count, apiKey);
    const res = await fetch(url, init);
    if (!res.ok) {
      return fail(
        'provider_error',
        `Search provider answered HTTP ${res.status}.`,
        502,
      );
    }
    payload = await res.json();
  } catch {
    return fail(
      'provider_error',
      'Search provider could not be reached.',
      502,
    );
  }

  const results = mapProviderResponse(payload).slice(0, count);
  return jsonResponse({ configured: true, query, results }, 200);
});

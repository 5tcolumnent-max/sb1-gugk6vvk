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
 * What it honestly is NOT, yet:
 * - No search provider has been chosen (Flip's decision). The
 *   provider call sits behind the PROVIDER SLOT below.
 * - No API key exists yet. With the WEB_LOOKUP_API_KEY secret
 *   absent, every request fails honestly with `lane_not_configured`
 *   — this function never fabricates results.
 * - Pricing for any provider is UNKNOWN and is stated nowhere here.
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
  | 'provider_error';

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

// ── PROVIDER SLOT ────────────────────────────────────────────────
//
// TODO(provider): Flip has not chosen a search provider yet
// (Dec 28, 2026). When he does, the provider-specific pieces land
// in exactly three places, all marked in this file:
//
//   1. PROVIDER_ENDPOINT below — the provider's search endpoint.
//   2. buildProviderRequest() — the provider's request shape
//      (endpoint URL/params, where the key travels, body shape).
//   3. mapProviderResponse() — the provider's response shape,
//      mapped onto WebLookupResult[].
//
// Until PROVIDER_ENDPOINT is set, the handler answers
// `provider_not_selected` (after the key check) instead of calling
// anything. No provider is assumed, no endpoint is guessed, and no
// price is stated anywhere in this lane.

const PROVIDER_ENDPOINT: string | null = null;

function buildProviderRequest(
  query: string,
  count: number,
  apiKey: string,
): { url: string; init: RequestInit } {
  // PLACEHOLDER SHAPE — replace with the chosen provider's real
  // request format when the provider is picked. Generic JSON POST
  // carrying the query, key in the Authorization header.
  return {
    url: PROVIDER_ENDPOINT as string,
    init: {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ query, count }),
    },
  };
}

function mapProviderResponse(payload: unknown): WebLookupResult[] {
  // PLACEHOLDER MAPPING — replace with the chosen provider's real
  // response shape. Defensively reads a `results` array whose items
  // carry title/url/snippet under their common alias keys; anything
  // unrecognized maps to an empty list rather than invented results.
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
    const snippet = pick('snippet', 'text', 'description');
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

  // Gate 1 — the key. Absent secret ⇒ the lane is not configured,
  // and that is the whole answer. No call is attempted.
  const apiKey = Deno.env.get(API_KEY_ENV);
  if (!apiKey) {
    return fail(
      'lane_not_configured',
      'Web lookup lane is not configured: no search provider has ' +
        'been chosen and no API key is stored yet. This is a Flip ' +
        'step (provider choice, then key via secure entry).',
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

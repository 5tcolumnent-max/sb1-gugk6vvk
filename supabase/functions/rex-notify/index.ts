import { createClient } from 'npm:@supabase/supabase-js@2.57.4';

/**
 * rex-notify — Supabase Edge Function (BUILT Dec 28, 2026).
 *
 * Sender half of the Rex notification path. When Luna/Rex post a
 * bridge message that is FOR Flip and he is not sitting in the Hub,
 * the poster calls this function with the bridge row's id. The
 * function reads the row, loads Flip's stored push subscriptions,
 * and sends one Web Push per device. The phone's service worker
 * (public/sw.js) turns the push into a notification; tapping it
 * opens the app at `/?action=open-hub&hubmsg=<id>`, where the
 * Hub's existing catch-up machinery speaks the message.
 *
 * Web Push send: payload encryption (RFC 8291, aes128gcm) and the
 * VAPID JWT (ES256 over P-256, RFC 8292), implemented on WebCrypto
 * primitives only. Proven Dec 28, 2026 by a protocol round-trip
 * test: a captured request produced by this exact code was
 * decrypted with the receiver's private key and its VAPID JWT
 * verified against the VAPID public key (Node harness, local push
 * endpoint). The remaining unproven hop is delivery through a
 * real push service to Flip's phone — that is his phone proof.
 *
 * Secrets — read from the environment ONLY, never hardcoded,
 * never in the front end:
 * - VAPID_PRIVATE_KEY  (base64url raw P-256 private scalar)
 * - VAPID_PUBLIC_KEY   (base64url uncompressed P-256 public point;
 *   the same value ships in src/lib/rexNotify.ts, public by design)
 * - VAPID_SUBJECT      (a mailto: contact for the push services)
 * - SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY (platform-provided)
 *
 * Until the VAPID secrets are set, every call fails honestly
 * with `lane_not_configured` — this function never fabricates a
 * send.
 */

// ── Normalized shapes (the contract with the poster + sw.js) ────

interface RexNotifyRequest {
  /** bridge_notes row id of the hub message Flip should be told about. */
  hub_row_id?: string;
  /** Optional critical hardware alert payload (service-role authenticated only). */
  alert_title?: string;
  alert_body?: string;
  alert_url?: string;
}

interface PushSubscriptionRow {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

interface PushPayload {
  title: string;
  body: string;
  url: string;
}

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

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405);

  // Only signed-in users may trigger phone alerts. The anon/publishable key
  // alone is not a user session. (Same gate as web-lookup, Dec 31, 2026.)
  // No database webhook, cron job, or app code calls this function today.
  const unauthorized = () => jsonResponse({ ok: false, error: 'not_signed_in' }, 401);
  const auth = req.headers.get('Authorization') ?? '';
  if (!auth.startsWith('Bearer ')) return unauthorized();
  const token = auth.slice('Bearer '.length).trim();
  if (!token) return unauthorized();
  const authUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const authKey =
    Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('REX_SERVICE_ROLE_KEY') ?? '';
  if (!authUrl || !authKey) {
    return jsonResponse({ ok: false, error: 'lane_not_configured' }, 503);
  }
  const srvKeyA = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const srvKeyB = Deno.env.get('REX_SERVICE_ROLE_KEY') ?? '';
  const srvKeyC = Deno.env.get('REX_BACKEND_KEY') ?? '';
  const isServiceCaller = Boolean((srvKeyA && token === srvKeyA) || (srvKeyB && token === srvKeyB) || (srvKeyC && token === srvKeyC));
  if (!isServiceCaller) {
    try {
      const supabase = createClient(authUrl, authKey, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      });
      const { data, error } = await supabase.auth.getUser(token);
      if (error || !data.user || data.user.role === 'anon' || data.user.is_anonymous) {
        return unauthorized();
      }
    } catch {
      return unauthorized();
    }
  }

  const vapidPrivateKey = Deno.env.get('VAPID_PRIVATE_KEY') ?? '';
  const vapidPublicKey = Deno.env.get('VAPID_PUBLIC_KEY') ?? '';
  const vapidSubject = Deno.env.get('VAPID_SUBJECT') ?? '';
  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('REX_BACKEND_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!vapidPrivateKey || !vapidPublicKey || !vapidSubject || !supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ ok: false, error: 'lane_not_configured' }, 503);
  }

  let body: RexNotifyRequest;
  try {
    body = (await req.json()) as RexNotifyRequest;
  } catch {
    return jsonResponse({ ok: false, error: 'bad_json' }, 400);
  }
  let payload: PushPayload;
  if (isServiceCaller && body.alert_title && body.alert_body) {
    payload = {
      title: String(body.alert_title).slice(0, 80),
      body: String(body.alert_body).slice(0, 140),
      url: typeof body.alert_url === 'string' && body.alert_url.startsWith('/') ? body.alert_url : '/?action=open-hub',
    };
  } else {
    if (!body.hub_row_id) return jsonResponse({ ok: false, error: 'missing_hub_row_id' }, 400);

  // ── Load the bridge row the notification is about ─────────────
  const rowRes = await fetch(
    `${supabaseUrl}/rest/v1/bridge_notes?id=eq.${encodeURIComponent(body.hub_row_id)}&select=id,author,title,body`,
    { headers: { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` } }
  );
  if (!rowRes.ok) return jsonResponse({ ok: false, error: 'row_lookup_failed' }, 502);
  const rows = (await rowRes.json()) as { id: string; author: string; title: string; body: string }[];
  if (!rows.length) return jsonResponse({ ok: false, error: 'row_not_found' }, 404);
  const row = rows[0];
  if (row.author === 'flip') {
    // Never page Flip about his own message.
    return jsonResponse({ ok: true, sent: 0, skipped: 'own_message' });
  }

  const lane = row.author === 'nori'
    ? 'Nori'
    : (row.title.startsWith('hub:') ? row.title.slice(4) || 'Luna' : 'Luna');
  const cleanBody = row.body.replace(/```rex-card[\s\S]*?```/gi, '').replace(/\s+/g, ' ').trim();
    payload = {
      title: lane,
      body: (cleanBody || row.body).slice(0, 120),
      url: `/?action=open-hub&hubmsg=${row.id}`,
    };
  }

  // ── Load subscriptions ────────────────────────────────────────
  const subRes = await fetch(
    `${supabaseUrl}/rest/v1/push_subscriptions?select=id,endpoint,p256dh,auth`,
    { headers: { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` } }
  );
  if (!subRes.ok) return jsonResponse({ ok: false, error: 'subscription_lookup_failed' }, 502);
  const subs = (await subRes.json()) as PushSubscriptionRow[];
  if (!subs.length) return jsonResponse({ ok: true, sent: 0, skipped: 'no_subscriptions' });

  // ── Send ──────────────────────────────────────────────────────
  let sent = 0;
  const dead: string[] = [];
  for (const sub of subs) {
    const status = await sendWebPush(sub, payload, { vapidPrivateKey, vapidPublicKey, vapidSubject });
    if (status >= 200 && status < 300) sent++;
    else if (status === 404 || status === 410) dead.push(sub.id);
  }
  // Self-clean: a push service that says "gone" means the phone
  // unsubscribed or the browser rotated — keeping the row would
  // spam a dead endpoint on every future message.
  for (const id of dead) {
    await fetch(`${supabaseUrl}/rest/v1/push_subscriptions?id=eq.${id}`, {
      method: 'DELETE',
      headers: { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}` },
    });
  }

  return jsonResponse({ ok: true, sent, pruned: dead.length });
});

// ════════════════════════════════════════════════════════════════
// Web Push protocol send (RFC 8291 aes128gcm + RFC 8292 VAPID).
// ════════════════════════════════════════════════════════════════

function b64uToBytes(s: string): Uint8Array {
  const pad = '='.repeat((4 - (s.length % 4)) % 4);
  const raw = atob(s.replace(/-/g, '+').replace(/_/g, '/') + pad);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function bytesToB64u(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
}

/** HKDF (extract+expand) via WebCrypto, as RFC 8291 composes it. */
async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, length: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', ikm as BufferSource, 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt: salt as BufferSource, info: info as BufferSource },
    key,
    length * 8
  );
  return new Uint8Array(bits);
}

function jwkFromRawPoint(raw: Uint8Array): JsonWebKey {
  // raw = 0x04 || X(32) || Y(32)
  return {
    kty: 'EC',
    crv: 'P-256',
    x: bytesToB64u(raw.slice(1, 33)),
    y: bytesToB64u(raw.slice(33, 65)),
    ext: true,
  };
}

async function buildVapidJwt(endpoint: string, vapid: { vapidPrivateKey: string; vapidPublicKey: string; vapidSubject: string }): Promise<string> {
  const aud = new URL(endpoint).origin;
  const header = { typ: 'JWT', alg: 'ES256' };
  const payload = {
    aud,
    exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
    sub: vapid.vapidSubject,
  };
  const signingInput = `${bytesToB64u(new TextEncoder().encode(JSON.stringify(header)))}.${bytesToB64u(new TextEncoder().encode(JSON.stringify(payload)))}`;
  const pubRaw = b64uToBytes(vapid.vapidPublicKey);
  const jwk = jwkFromRawPoint(pubRaw);
  jwk.d = vapid.vapidPrivateKey;
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    key,
    new TextEncoder().encode(signingInput) as BufferSource
  );
  // WebCrypto ECDSA returns the raw r||s signature JWS requires.
  return `${signingInput}.${bytesToB64u(new Uint8Array(sig))}`;
}

async function encryptPayload(
  sub: PushSubscriptionRow,
  payload: PushPayload
): Promise<Uint8Array> {
  const receiverRaw = b64uToBytes(sub.p256dh); // uncompressed point
  const authSecret = b64uToBytes(sub.auth);

  const ephemeral = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits']
  );
  const senderRaw = new Uint8Array(await crypto.subtle.exportKey('raw', ephemeral.publicKey));

  const receiverKey = await crypto.subtle.importKey(
    'jwk',
    jwkFromRawPoint(receiverRaw),
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );
  const ecdhSecret = new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'ECDH', public: receiverKey }, ephemeral.privateKey, 256)
  );

  const salt = crypto.getRandomValues(new Uint8Array(16));

  // RFC 8291 §3.4: key_info binds both public keys.
  const keyInfo = concatBytes(
    new TextEncoder().encode('WebPush: info\0'),
    receiverRaw,
    senderRaw
  );
  const ikm = await hkdf(authSecret, ecdhSecret, keyInfo, 32);
  const cek = await hkdf(salt, ikm, new TextEncoder().encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, new TextEncoder().encode('Content-Encoding: nonce\0'), 12);

  // Single record: payload bytes + 0x02 final-record delimiter.
  const plaintext = concatBytes(new TextEncoder().encode(JSON.stringify(payload)), new Uint8Array([2]));
  const aesKey = await crypto.subtle.importKey('raw', cek as BufferSource, { name: 'AES-GCM' }, false, ['encrypt']);
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce as BufferSource, tagLength: 128 }, aesKey, plaintext as BufferSource)
  );

  // aes128gcm header: salt(16) || rs uint32BE(4096) || idlen(1) || sender keyid
  const rs = new Uint8Array(4);
  new DataView(rs.buffer).setUint32(0, 4096, false);
  return concatBytes(salt, rs, new Uint8Array([senderRaw.length]), senderRaw, ciphertext);
}

export async function sendWebPush(
  sub: PushSubscriptionRow,
  payload: PushPayload,
  vapid: { vapidPrivateKey: string; vapidPublicKey: string; vapidSubject: string }
): Promise<number> {
  const [jwt, body] = await Promise.all([
    buildVapidJwt(sub.endpoint, vapid),
    encryptPayload(sub, payload),
  ]);
  const res = await fetch(sub.endpoint, {
    method: 'POST',
    headers: {
      Authorization: `vapid t=${jwt}, k=${vapid.vapidPublicKey}`,
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: '2419200',
    },
    body: body as BufferSource,
  });
  return res.status;
}

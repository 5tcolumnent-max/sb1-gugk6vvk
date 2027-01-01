import { createClient } from 'npm:@supabase/supabase-js@2.57.4';
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from 'npm:@simplewebauthn/server@11.0.0';
import type {
  AuthenticationResponseJSON,
  RegistrationResponseJSON,
} from 'npm:@simplewebauthn/server@11.0.0';

const RP_ID = '5tcolumnent-max.github.io';
const RP_NAME = 'Kingdom Guardian';
const ORIGIN = 'https://5tcolumnent-max.github.io';
const CHALLENGE_TTL_MS = 5 * 60 * 1000;
const VERIFICATION_TTL_MS = 15 * 60 * 1000;

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const supabase = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('REX_BACKEND_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('REX_SERVICE_ROLE_KEY') ?? '',
  );

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...corsHeaders },
  });
}

function base64urlEncode(bytes: Uint8Array): string {
  let binary = '';
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64urlDecode(value: string): Uint8Array {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) { bytes[i] = binary.charCodeAt(i); }
  return bytes;
}

interface AuthedUser { id: string; email: string | undefined; }

async function getAuthedUser(req: Request): Promise<AuthedUser | null> {
  const auth = req.headers.get('Authorization');
  if (!auth || !auth.startsWith('Bearer ')) return null;
  const { data, error } = await supabase.auth.getUser(auth.slice('Bearer '.length));
  if (error || !data.user) return null;
  return { id: data.user.id, email: data.user.email };
}

async function storeChallenge(userId: string, type: 'registration' | 'authentication', challenge: string): Promise<void> {
  const expiresAt = new Date(Date.now() + CHALLENGE_TTL_MS).toISOString();
  await supabase.from('passkey_challenges').delete().eq('user_id', userId).eq('type', type);const { error } = await supabase.from('passkey_challenges').insert({ user_id: userId, challenge, type, expires_at: expiresAt, 
                                                                                                                                                                });
  if (error) throw new Error('Could not store the passkey challenge.');
}
async function takeChallenge(userId: string, type: 'registration' | 'authentication'): Promise<string | null> {
  const { data, error } = await supabase
  .from('passkey_challenges')
  .select('id, challenge')
  .eq('user_id', userId)
  .eq('type', type)
  .gt('expires_at', new Date().toISOString())
  .order('created_at', { ascending: false })
  .limit(1)
  .maybeSingle();
  if (error || !data) return null;
  await supabase.from('passkey_challenges').delete().eq('id', data.id);
  return data.challenge;
}

async function handleStatus(userId: string): Promise<Response> {
  const { data, error } = await supabase
  .from('passkey_credentials')
  .select('credential_id, created_at, transports')
  .eq('user_id', userId)
  .order('created_at', { ascending: true });
  if (error) return json({ error: 'Could not list passkeys.' }, 500);
  const credentials = (data ?? []).map((row) => ({ id: row.credential_id, created_at: row.created_at, transports: row.transports }));
  return json({ enrolled: credentials.length > 0, count: credentials.length, credentials });
}

async function handleRegisterOptions(user: AuthedUser): Promise<Response> {
  const { data: existing } = await supabase.from('passkey_credentials').select('credential_id').eq('user_id', user.id);
  const options = await generateRegistrationOptions({
    rpName: RP_NAME,
    rpID: RP_ID,
    userID: new TextEncoder().encode(user.id),
    userName: user.email ?? user.id,
    userDisplayName: user.email ?? user.id,
    attestationType: 'none',
    authenticatorSelection: { residentKey: 'preferred', userVerification: 'required', authenticatorAttachment: 'platform' },
    excludeCredentials: (existing ?? []).map((row) => ({ id: row.credential_id, type: 'public-key' as const })),
  });
  await storeChallenge(user.id, 'registration', options.challenge);
  return json(options);
}

async function handleRegisterVerify(userId: string, body: Record<string, unknown>): Promise<Response> {
  const response = body as unknown as RegistrationResponseJSON;
  const challenge = await takeChallenge(userId, 'registration');
  if (!challenge) return json({ error: 'The passkey challenge expired. Please try again.' }, 400);
  let verification;
  try {
    verification = await verifyRegistrationResponse({ response, expectedChallenge: challenge, expectedOrigin: ORIGIN, expectedRPID: RP_ID, requireUserVerification: true });
  } catch {
    return json({ error: 'Fingerprint registration failed.' }, 400);
  }
  if (!verification.verified || !verification.registrationInfo) return json({ error: 'Fingerprint registration failed.' }, 400);
  const credential = verification.registrationInfo.credential;
  const { error } = await supabase.from('passkey_credentials').upsert(
    { user_id: userId, credential_id: credential.id, public_key: base64urlEncode(credential.publicKey), counter: credential.counter, transports: credential.transports ?? null },
    { onConflict: 'credential_id' },
    );
  if (error) return json({ error: 'Could not save the passkey.' }, 500);
  return json({ verified: true });
}

async function handleAuthOptions(userId: string): Promise<Response> {
  const { data: existing } = await supabase.from('passkey_credentials').select('credential_id').eq('user_id', userId);
  const options = await generateAuthenticationOptions({
    rpID: RP_ID,
    allowCredentials: (existing ?? []).map((row) => ({ id: row.credential_id, type: 'public-key' as const })),
    userVerification: 'required',
  });
  await storeChallenge(userId, 'authentication', options.challenge);
  return json(options);
      }

async function handleAuthVerify(userId: string, body: Record<string, unknown>): Promise<Response> {
  const response = body as unknown as AuthenticationResponseJSON;
  const challenge = await takeChallenge(userId, 'authentication');
  if (!challenge) return json({ error: 'The passkey challenge expired. Please try again.' }, 400);
  const { data: cred } = await supabase.from('passkey_credentials').select('credential_id, public_key, counter, transports').eq('user_id', userId).eq('credential_id', response.id).maybeSingle();
  if (!cred) return json({ error: 'Unknown passkey.' }, 400);
  let verification;
  try {
    verification = await verifyAuthenticationResponse({
      response,
      expectedChallenge: challenge,
      expectedOrigin: ORIGIN,
      expectedRPID: RP_ID,
      credential: { id: cred.credential_id, publicKey: base64urlDecode(cred.public_key), counter: Number(cred.counter) },
      requireUserVerification: true,
    });
  } catch {
    return json({ error: 'Fingerprint verification failed.' }, 400);
  }
  if (!verification.verified) return json({ error: 'Fingerprint verification failed.' }, 400);
  await supabase.from('passkey_credentials').update({ counter: verification.authenticationInfo.newCounter }).eq('credential_id', cred.credential_id);
  const expiresAt = new Date(Date.now() + VERIFICATION_TTL_MS).toISOString();
  await supabase.from('passkey_verifications').insert({ user_id: userId, expires_at: expiresAt });
  return json({ verified: true });
}

async function handleRemove(userId: string, body: Record<string, unknown>): Promise<Response> {
  const credentialId = typeof body.credentialId === 'string' ? body.credentialId : '';
  if (!credentialId) return json({ error: 'Missing credentialId.' }, 400);
  const { error } = await supabase.from('passkey_credentials').delete().eq('user_id', userId).eq('credential_id', credentialId);
  if (error) return json({ error: 'Could not remove the passkey.' }, 500);
  return json({ removed: true });
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Invalid request body.' }, 400);
  }
  const user = await getAuthedUser(req);
  if (!user) return json({ error: 'Not signed in.' }, 401);
  const action = typeof body.action === 'string' ? body.action : '';
  try {
    switch (action) {
      case 'status': return await handleStatus(user.id);
      case 'register-options': return await handleRegisterOptions(user);
      case 'register-verify': return await handleRegisterVerify(user.id, body);
      case 'auth-options': return await handleAuthOptions(user.id);
      case 'auth-verify': return await handleAuthVerify(user.id, body);
      case 'remove': return await handleRemove(user.id, body);
      default: return json({ error: 'Unknown action.' }, 400);
    }
  } catch (err) {
    console.error('passkey error', err);
    return json({ error: 'Passkey request failed.' }, 500);
  }
});

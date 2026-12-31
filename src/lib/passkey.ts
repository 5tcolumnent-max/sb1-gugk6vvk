import { supabase } from './supabase';

// Passkey (fingerprint) second step — server-verified (Dec 31, 2026 sweep fix).
//
// Before: the browser made its own random challenge and kept the credential
// id in localStorage, and nothing was ever checked on the server.
// Now: the 'passkey' Supabase Edge Function issues the challenge, stores it
// in passkey_challenges, and verifies the authenticator's answer against the
// saved public key in passkey_credentials (recording passkey_verifications).
//
// Lock-out safety: the passkey step always happens AFTER email or Google
// sign-in, and the gate always offers "Continue without fingerprint", so a
// passkey problem can never keep Flip out of the app.

const LEGACY_STORAGE_KEY = 'rex.passkey.credentialId.v1';

export interface ServerPasskeyStatus {
    supported: boolean;
    enrolled: boolean;
    count: number;
    /** False when the server could not be asked (offline / function error). */
    serverReachable: boolean;
    /** True when this browser still holds the old local-only enrollment. */
    legacyLocalEnrollment: boolean;
}

function bufferToBase64Url(buffer: ArrayBuffer | Uint8Array): string {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBuffer(value: string): Uint8Array {
    const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
}

export function isPasskeySupported(): boolean {
    return typeof window !== 'undefined' && !!window.PublicKeyCredential;
}

function hasLegacyLocalEnrollment(): boolean {
    try {
        return !!localStorage.getItem(LEGACY_STORAGE_KEY);
    } catch {
        return false;
    }
}

async function callPasskey(body: Record<string, unknown>): Promise<{ ok: boolean; status: number; data: any }> {
    try {
        const { data, error } = await supabase.functions.invoke('passkey', { body });
        if (error) {
            let status = 0;
            let payload: any = null;
            const ctx = (error as { context?: Response }).context;
            if (ctx && typeof ctx.status === 'number') {
                status = ctx.status;
                try { payload = await ctx.json(); } catch { payload = null; }
            }
            return { ok: false, status, data: payload };
        }
        return { ok: true, status: 200, data };
    } catch {
        return { ok: false, status: 0, data: null };
    }
}

export async function getPasskeyStatus(): Promise<ServerPasskeyStatus> {
    const supported = isPasskeySupported();
    const legacyLocalEnrollment = hasLegacyLocalEnrollment();
    const res = await callPasskey({ action: 'status' });
    if (!res.ok || !res.data || typeof res.data.enrolled !== 'boolean') {
        return { supported, enrolled: false, count: 0, serverReachable: false, legacyLocalEnrollment };
    }
    return {
        supported,
        enrolled: res.data.enrolled,
        count: Number(res.data.count) || 0,
        serverReachable: true,
        legacyLocalEnrollment,
    };
}

function describeError(error: unknown, fallback: string): string {
    if (error instanceof Error) {
        if (error.name === 'NotAllowedError') return 'Fingerprint was cancelled or timed out.';
        if (error.name === 'InvalidStateError') return 'This fingerprint is already set up for your account.';
        return error.message || fallback;
    }
    return fallback;
}

export async function registerPasskey(): Promise<{ ok: boolean; error?: string }> {
    if (!isPasskeySupported()) {
        return { ok: false, error: 'Passkeys are not supported in this browser.' };
    }
    const opts = await callPasskey({ action: 'register-options' });
    if (!opts.ok || !opts.data?.challenge) {
        return { ok: false, error: opts.data?.error || 'The server could not start fingerprint setup. You can skip this and continue.' };
    }
    const o = opts.data;
    try {
        const credential = (await navigator.credentials.create({
            publicKey: {
                challenge: base64UrlToBuffer(o.challenge),
                rp: o.rp,
                user: {
                    id: base64UrlToBuffer(o.user.id),
                    name: o.user.name,
                    displayName: o.user.displayName,
                },
                pubKeyCredParams: o.pubKeyCredParams,
                authenticatorSelection: o.authenticatorSelection,
                timeout: o.timeout ?? 60000,
                attestation: o.attestation ?? 'none',
                excludeCredentials: (o.excludeCredentials ?? []).map((c: { id: string; type: string; transports?: string[] }) => ({
                    type: 'public-key' as const,
                    id: base64UrlToBuffer(c.id),
                    transports: c.transports as AuthenticatorTransport[] | undefined,
                })),
            },
        })) as PublicKeyCredential | null;
        if (!credential) {
            return { ok: false, error: 'No credential was created.' };
        }
        const response = credential.response as AuthenticatorAttestationResponse;
        const body = {
            action: 'register-verify',
            id: credential.id,
            rawId: bufferToBase64Url(credential.rawId),
            type: credential.type,
            response: {
                clientDataJSON: bufferToBase64Url(response.clientDataJSON),
                attestationObject: bufferToBase64Url(response.attestationObject),
                transports: typeof response.getTransports === 'function' ? response.getTransports() : [],
            },
            clientExtensionResults: credential.getClientExtensionResults(),
            authenticatorAttachment: (credential as PublicKeyCredential & { authenticatorAttachment?: string | null }).authenticatorAttachment ?? undefined,
        };
        const verify = await callPasskey(body);
        if (!verify.ok || verify.data?.verified !== true) {
            return { ok: false, error: verify.data?.error || 'The server could not verify fingerprint setup.' };
        }
        return { ok: true };
    } catch (error) {
        return { ok: false, error: describeError(error, 'Fingerprint setup was cancelled or failed.') };
    }
}

function getLegacyLocalCredentialId(): string | null {
    try {
        return localStorage.getItem(LEGACY_STORAGE_KEY);
    } catch {
        return null;
    }
}

// Older fingerprint setups (before Dec 31, 2026) were saved only on the
// phone, so the server has no public key for them and cannot check them.
// Check those on the phone, the same way the earlier live build did.
async function authenticateLegacyLocalPasskey(credentialId: string): Promise<{ ok: boolean; error?: string }> {
    try {
        const challenge = new Uint8Array(32);
        crypto.getRandomValues(challenge);
        const assertion = (await navigator.credentials.get({
            publicKey: {
                challenge,
                allowCredentials: [{ type: 'public-key', id: base64UrlToBuffer(credentialId) }],
                userVerification: 'required',
                timeout: 60000,
            },
        })) as PublicKeyCredential | null;
        if (!assertion) {
            return { ok: false, error: 'Fingerprint sign-in was cancelled.' };
        }
        return { ok: true };
    } catch (error) {
        return { ok: false, error: describeError(error, 'Fingerprint sign-in failed.') };
    }
}

export async function authenticateWithPasskey(): Promise<{ ok: boolean; error?: string }> {
    if (!isPasskeySupported()) {
        return { ok: false, error: 'Passkeys are not supported in this browser.' };
    }
    const legacyId = getLegacyLocalCredentialId();
    if (legacyId) {
        const status = await callPasskey({ action: 'status' });
        const serverEnrolled = status.ok && status.data?.enrolled === true;
        if (!serverEnrolled) {
            return authenticateLegacyLocalPasskey(legacyId);
        }
    }
    const opts = await callPasskey({ action: 'auth-options' });
    if (!opts.ok || !opts.data?.challenge) {
        return { ok: false, error: opts.data?.error || 'The server could not start fingerprint sign-in. Use "Continue without fingerprint" to go on.' };
    }
    const o = opts.data;
    try {
        const assertion = (await navigator.credentials.get({
            publicKey: {
                challenge: base64UrlToBuffer(o.challenge),
                rpId: o.rpId,
                allowCredentials: (o.allowCredentials ?? []).map((c: { id: string; transports?: string[] }) => ({
                    type: 'public-key' as const,
                    id: base64UrlToBuffer(c.id),
                    transports: c.transports as AuthenticatorTransport[] | undefined,
                })),
                userVerification: o.userVerification ?? 'required',
                timeout: o.timeout ?? 60000,
            },
        })) as PublicKeyCredential | null;
        if (!assertion) {
            return { ok: false, error: 'Fingerprint sign-in was cancelled.' };
        }
        const response = assertion.response as AuthenticatorAssertionResponse;
        const verify = await callPasskey({
            action: 'auth-verify',
            id: assertion.id,
            rawId: bufferToBase64Url(assertion.rawId),
            type: assertion.type,
            response: {
                clientDataJSON: bufferToBase64Url(response.clientDataJSON),
                authenticatorData: bufferToBase64Url(response.authenticatorData),
                signature: bufferToBase64Url(response.signature),
                userHandle: response.userHandle ? bufferToBase64Url(response.userHandle) : undefined,
            },
            clientExtensionResults: assertion.getClientExtensionResults(),
            authenticatorAttachment: (assertion as PublicKeyCredential & { authenticatorAttachment?: string | null }).authenticatorAttachment ?? undefined,
        });
        if (!verify.ok || verify.data?.verified !== true) {
            return { ok: false, error: verify.data?.error || 'The server could not verify your fingerprint.' };
        }
        return { ok: true };
    } catch (error) {
        return { ok: false, error: describeError(error, 'Fingerprint sign-in failed.') };
    }
}

export async function removePasskey(): Promise<void> {
    // Remove every server-saved passkey for this user, then the old local marker.
    const res = await callPasskey({ action: 'status' });
    const creds: { id?: string }[] = Array.isArray(res.data?.credentials) ? res.data.credentials : [];
    for (const c of creds) {
        if (c?.id) await callPasskey({ action: 'remove', credentialId: c.id });
    }
    try {
        localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch {
        // Ignore storage errors when removing the old local enrollment.
    }
}

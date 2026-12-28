const STORAGE_KEY = 'rex.passkey.credentialId.v1';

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

export function getPasskeyStatus(): { supported: boolean; enrolled: boolean; count: number } {
    const supported = isPasskeySupported();
    let enrolled = false;
    try {
        enrolled = supported && !!localStorage.getItem(STORAGE_KEY);
    } catch {
        enrolled = false;
    }
    return { supported, enrolled, count: enrolled ? 1 : 0 };
}

export async function registerPasskey(): Promise<{ ok: boolean; error?: string }> {
    if (!isPasskeySupported()) {
        return { ok: false, error: 'Passkeys are not supported in this browser.' };
    }
    try {
        const challenge = new Uint8Array(32);
        crypto.getRandomValues(challenge);
        const credential = (await navigator.credentials.create({
            publicKey: {
                challenge,
                rp: { name: 'Rex' },
                user: {
                    id: crypto.getRandomValues(new Uint8Array(16)),
                    name: 'rex-user',
                    displayName: 'Rex user',
                },
                pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
                authenticatorSelection: {
                    authenticatorAttachment: 'platform',
                    userVerification: 'required',
                    residentKey: 'preferred',
                },
                timeout: 60000,
                attestation: 'none',
            },
        })) as PublicKeyCredential | null;
        if (!credential) {
            return { ok: false, error: 'No credential was created.' };
        }
        localStorage.setItem(STORAGE_KEY, bufferToBase64Url(credential.rawId));
        return { ok: true };
    } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : 'Fingerprint setup was cancelled or failed.' };
    }
}

export async function authenticateWithPasskey(): Promise<{ ok: boolean; error?: string }> {
    if (!isPasskeySupported()) {
        return { ok: false, error: 'Passkeys are not supported in this browser.' };
    }
    let credentialId: string | null = null;
    try {
        credentialId = localStorage.getItem(STORAGE_KEY);
    } catch {
        credentialId = null;
    }
    if (!credentialId) {
        return { ok: false, error: 'No fingerprint is enrolled on this device yet.' };
    }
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
        return { ok: false, error: error instanceof Error ? error.message : 'Fingerprint sign-in failed.' };
    }
}

export function removePasskey(): void {
    try {
        localStorage.removeItem(STORAGE_KEY);
    } catch {
        // Ignore storage errors when removing the enrolled passkey.
    }
}

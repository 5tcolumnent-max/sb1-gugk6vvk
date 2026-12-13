import { supabase } from './supabase';

// ---------- base64url helpers ----------

export function bufferToBase64url(buffer: ArrayBuffer | Uint8Array): string {
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    let binary = '';
    bytes.forEach((byte) => {
          binary += String.fromCharCode(byte);
    });
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function base64urlToBuffer(value: string): ArrayBuffer {
    const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
}

export function isWebAuthnSupported(): boolean {
    return (
          typeof window !== 'undefined' &&
          typeof window.PublicKeyCredential !== 'undefined' &&
          typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function'
        );
}

// ---------- Edge Function client ----------

export interface PasskeyCredentialInfo {
    id: string;
    created_at: string;
    transports: string[] | null;
}

export interface PasskeyStatus {
    enrolled: boolean;
    count: number;
    credentials: PasskeyCredentialInfo[];
}

async function callPasskey<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
    const { data, error } = await supabase.functions.invoke('passkey', {
          body: { action, ...payload },
    });
    if (error) {
          throw new Error(error.message);
    }
    const body = data as { error?: string } | null;
    if (body && typeof body.error === 'string' && body.error.length > 0) {
          throw new Error(body.error);
    }
    return data as T;
}

export async function getPasskeyStatus(): Promise<PasskeyStatus> {
    return callPasskey<PasskeyStatus>('status');
}

export async function registerPasskey(): Promise<void> {
    const options = await callPasskey<PublicKeyCredentialCreationOptionsJSON>('register-options');
    const credential = (await navigator.credentials.create({
          publicKey: {
                  rp: options.rp,
                  user: {
                            id: base64urlToBuffer(options.user.id),
                            name: options.user.name,
                            displayName: options.user.displayName,
                  },
                  challenge: base64urlToBuffer(options.challenge),
                  pubKeyCredParams: options.pubKeyCredParams,
                  timeout: options.timeout,
                  excludeCredentials: (options.excludeCredentials ?? []).map((descriptor) => ({
                            id: base64urlToBuffer(descriptor.id),
                            type: descriptor.type,
                            transports: descriptor.transports,
                  })),
                  authenticatorSelection: options.authenticatorSelection,
                  attestation: options.attestation,
          },
    })) as PublicKeyCredential | null;
    if (!credential) {
          throw new Error('Passkey registration was cancelled.');
    }
    const response = credential.response as AuthenticatorAttestationResponse;
    await callPasskey('register-verify', {
          id: credential.id,
          rawId: bufferToBase64url(credential.rawId),
          type: credential.type,
          response: {
                  attestationObject: bufferToBase64url(response.attestationObject),
                  clientDataJSON: bufferToBase64url(response.clientDataJSON),
                  transports: response.getTransports(),
          },
    });
}

export async function verifyPasskey(): Promise<void> {
    const options = await callPasskey<PublicKeyCredentialRequestOptionsJSON>('auth-options');
    const credential = (await navigator.credentials.get({
          publicKey: {
                  challenge: base64urlToBuffer(options.challenge),
                  timeout: options.timeout,
                  rpId: options.rpId,
                  allowCredentials: (options.allowCredentials ?? []).map((descriptor) => ({
                            id: base64urlToBuffer(descriptor.id),
                            type: descriptor.type,
                            transports: descriptor.transports,
                  })),
                  userVerification: options.userVerification,
          },
    })) as PublicKeyCredential | null;
    if (!credential) {
          throw new Error('Passkey verification was cancelled.');
    }
    const response = credential.response as AuthenticatorAssertionResponse;
    await callPasskey('auth-verify', {
          id: credential.id,
          rawId: bufferToBase64url(credential.rawId),
          type: credential.type,
          response: {
                  authenticatorData: bufferToBase64url(response.authenticatorData),
                  clientDataJSON: bufferToBase64url(response.clientDataJSON),
                  signature: bufferToBase64url(response.signature),
                  userHandle: response.userHandle ? bufferToBase64url(response.userHandle) : null,
          },
    });
}

export async function removePasskey(credentialId: string): Promise<void> {
    await callPasskey('remove', { credentialId });
}

import { useState } from 'react';
import { AlertCircle, Fingerprint, LogOut, Shield } from 'lucide-react';
import { useAuth } from '../lib/authContext';
import { isWebAuthnSupported, registerPasskey, verifyPasskey } from '../lib/passkey';

interface PasskeyGateProps {
    mode: 'verify' | 'setup';
    onVerified: () => void;
    onSkip?: () => void;
}

export function PasskeyGate({ mode, onVerified, onSkip }: PasskeyGateProps) {
    const { signOut } = useAuth();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const supported = isWebAuthnSupported();

  async function handleVerify() {
        setError(null);
        setBusy(true);
        try {
                await verifyPasskey();
                onVerified();
        } catch (err) {
                setError(err instanceof Error ? err.message : 'Fingerprint verification failed. Please try again.');
        } finally {
                setBusy(false);
        }
  }

  async function handleSetup() {
        setError(null);
        setBusy(true);
        try {
                await registerPasskey();
                onVerified();
        } catch (err) {
                setError(err instanceof Error ? err.message : 'Fingerprint setup failed. Please try again.');
        } finally {
                setBusy(false);
        }
  }

  const title = mode === 'verify' ? 'Verify your fingerprint' : 'Set up fingerprint sign-in';
    const body =
          mode === 'verify'
        ? 'This account uses a fingerprint as its second step. Touch your fingerprint sensor or use face recognition to continue.'
            : 'Add your fingerprint as a second step after sign-in. Your device will ask for your fingerprint or face recognition to create the passkey.';
    const actionLabel = mode === 'verify' ? 'Verify fingerprint' : 'Set up fingerprint';
    const handleAction = mode === 'verify' ? handleVerify : handleSetup;

  return (
        <div className="min-h-screen bg-gradient-to-br from-blue-50 via-indigo-50 to-purple-50 flex items-center justify-center p-4">
                <div className="bg-white rounded-2xl shadow-2xl p-8 w-full max-w-md">
                                  <div className="flex items-center justify-center mb-6"><div className="bg-gradient-to-r from-blue-600 to-purple-600 p-4 rounded-full"><Shield className="h-10 w-10 text-white" /></div></div>
                                                                                                                                                                                                                                   <h1 className="text-2xl font-bold text-center text-gray-900 mb-2">{title}</h1>
            <p className="text-center text-gray-600 text-sm mb-6">{body}</p>
            {!supported && (<div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-lg flex items-start gap-3"><AlertCircle className="h-5 w-5 text-amber-600 flex-shrink-0 mt-0.5" /><p className="text-amber-700 text-sm">This browser or device does not support passkeys, so fingerprint verification is not available here. Try a device with a fingerprint sensor or face recognition.</p></div>)}
                      {error && (<div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3"><AlertCircle className="h-5 w-5 text-red-500 flex-shrink-0 mt-0.5" /><p className="text-red-700 text-sm">{error}</p></div>)}
          <button type="button" onClick={handleAction} disabled={busy || !supported} className="w-full flex items-center justify-center gap-3 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 disabled:opacity-60 text-white font-semibold py-3 px-4 rounded-lg transition-colors mb-3"><Fingerprint className="h-5 w-5" />{busy ? 'Waiting for your fingerprint...' : actionLabel}</button>
                    {mode === 'setup' && onSkip && (<button type="button" onClick={onSkip} disabled={busy} className="w-full text-gray-600 hover:text-gray-900 font-medium py-2 px-4 rounded-lg transition-colors mb-3">Not now</button>)}
                    <button type="button" onClick={() => void signOut()} className="w-full flex items-center justify-center gap-2 text-gray-500 hover:text-gray-700 font-medium py-2 px-4 rounded-lg transition-colors"><LogOut className="h-4 w-4" />Sign out</button>
                                                                                                                                                                                                                                                                      </div>
                                                                                                                                                                                                                                                                            </div>
  );
}

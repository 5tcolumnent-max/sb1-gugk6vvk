import { useEffect, useState } from 'react';
import { isPasskeySupported, registerPasskey, authenticateWithPasskey, getPasskeyStatus as getServerPasskeyStatus } from '../lib/passkey';
import { Fingerprint, ShieldCheck, Loader2, KeyRound, AlertTriangle, CheckCircle2 } from 'lucide-react';

type GateState = 'checking' | 'ready' | 'verifying' | 'error';

export default function PasskeyGate({ children, mode, onVerified, onSkip }: { children?: React.ReactNode; mode?: 'verify' | 'setup'; onVerified?: () => void; onSkip?: () => void; }) {
  const [gateState, setGateState] = useState<GateState>('checking');
  const [errorMessage, setErrorMessage] = useState('');
  const [hasPasskey, setHasPasskey] = useState(false);
  const [isSettingUp, setIsSettingUp] = useState(false);

  const [legacyLocal, setLegacyLocal] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!isPasskeySupported()) {
      setGateState('error');
      setErrorMessage('This device or browser does not support passkeys. Continue without fingerprint to use your email or Google sign-in.');
      return;
    }
    // Enrollment now comes from the server (passkey edge function), not
    // from localStorage.
    void getServerPasskeyStatus().then((status) => {
      if (cancelled) return;
      setHasPasskey(status.enrolled);
      setLegacyLocal(status.legacyLocalEnrollment && !status.enrolled);
      setGateState('ready');
    }).catch(() => {
      if (cancelled) return;
      setHasPasskey(false);
      setGateState('ready');
    });
    return () => { cancelled = true; };
  }, []);

  const handleVerify = async () => {
    setGateState('verifying');
    setErrorMessage('');
    const result = await authenticateWithPasskey();
    if (result.ok) {
      setGateState('ready');
      onVerified?.();
    } else {
      setGateState('error');
      setErrorMessage(result.error || 'Fingerprint verification failed. Please try again or use another sign-in method.');
    }
  };

  const handleSetup = async () => {
    setIsSettingUp(true);
    setErrorMessage('');
    const result = await registerPasskey();
    setIsSettingUp(false);
    if (result.ok) {
      setHasPasskey(true);
      setGateState('ready');
      onVerified?.();
    } else {
      setErrorMessage(result.error || 'Could not set up fingerprint sign-in.');
    }
  };

  if (gateState === 'checking') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950">
        <div className="flex items-center gap-3 text-slate-300">
          <Loader2 className="h-5 w-5 animate-spin" />
          Checking device security...
        </div>
      </div>
    );
  }

  if (gateState === 'verifying') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 px-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center shadow-2xl">
          <Fingerprint className="mx-auto h-12 w-12 text-cyan-400" />
          <h1 className="mt-4 text-xl font-semibold text-white">Verify it's you</h1>
          <p className="mt-2 text-sm text-slate-400">Use your fingerprint or device PIN to continue to Rex.</p>
          <div className="mt-6 flex items-center justify-center gap-2 text-sm text-slate-300">
            <Loader2 className="h-4 w-4 animate-spin" />
            Waiting for fingerprint...
          </div>
        </div>
      </div>
    );
  }

  if (gateState === 'error') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 px-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center shadow-2xl">
          <AlertTriangle className="mx-auto h-12 w-12 text-amber-400" />
          <h1 className="mt-4 text-xl font-semibold text-white">Sign-in blocked</h1>
          <p className="mt-2 text-sm text-slate-400">{errorMessage}</p>
          <button
            onClick={() => { setGateState('ready'); (onSkip ?? onVerified)?.(); }}
            className="mt-6 w-full rounded-lg bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400"
          >
            Continue without fingerprint
          </button>
        </div>
      </div>
    );
  }

  const showVerifyScreen = mode ? mode === 'verify' : hasPasskey; if (showVerifyScreen) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 px-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center shadow-2xl">
          <ShieldCheck className="mx-auto h-12 w-12 text-emerald-400" />
          <h1 className="mt-4 text-xl font-semibold text-white">Welcome back</h1>
          <p className="mt-2 text-sm text-slate-400">Sign in with your fingerprint to continue to Rex.</p>
          <button
            onClick={handleVerify}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400"
          >
            <Fingerprint className="h-4 w-4" />
            Sign in with fingerprint
          </button>
          <button
            onClick={() => { setGateState('ready'); (onSkip ?? onVerified)?.(); }}
            className="mt-3 w-full rounded-lg border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-800"
          >
            Continue without fingerprint
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-950 px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center shadow-2xl">
        <KeyRound className="mx-auto h-12 w-12 text-cyan-400" />
        <h1 className="mt-4 text-xl font-semibold text-white">Set up fingerprint sign-in</h1>
        <p className="mt-2 text-sm text-slate-400">
          Add a fingerprint to this device for faster, more secure sign-in. You can skip this and use Google or email instead.
        </p>
        {legacyLocal && (
          <p className="mt-4 text-sm text-amber-300">
            This device had an older fingerprint setup that was only saved on the phone. Set it up once more so the server can verify it.
          </p>
        )}
        {errorMessage && <p className="mt-4 text-sm text-red-400">{errorMessage}</p>}
        <button
          onClick={handleSetup}
          disabled={isSettingUp}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
        >
          {isSettingUp ? <Loader2 className="h-4 w-4 animate-spin" /> : <Fingerprint className="h-4 w-4" />}
          {isSettingUp ? 'Setting up...' : 'Set up fingerprint'}
        </button>
        <button
          onClick={() => { setGateState('ready'); onSkip?.(); }}
          className="mt-3 w-full rounded-lg border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-800"
        >
          Skip for now
        </button>
      </div>
      <div className="hidden">{children}</div>
    </div>
  );
}

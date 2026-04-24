import { useState, useEffect } from 'react';
import { Shield, Mail, Lock, AlertCircle, Fingerprint, CheckCircle, ArrowLeft, KeyRound } from 'lucide-react';
import { useAuth } from '../lib/authContext';
import { supabase } from '../lib/supabase';
import {
  registerCredential,
  authenticate,
  checkBiometricSupport,
  hasSavedCredential,
  BiometricAuthError,
  PRIVILEGED_EMAIL,
  isPrivilegedUser,
  storePrivilegedSession,
  retrievePrivilegedSession,
  clearPrivilegedSession,   getStoredCredential   } from '../lib/BiometricAuth';
     
  type AuthView = 'login' | 'signup';   
  export function AuthPage()  const { signIn, signUp, ... } // (the rest of your code)

type AuthView = 'login' | 'signup' | 'forgotPassword' | 'resetPassword';

export function AuthPage() {
  const { signIn, signUp, resetPassword, updatePassword, signInWithRefreshToken, isPasswordRecovery, clearPasswordRecovery } = useAuth();
  const [view, setView] = useState<AuthView>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [biometricLoading, setBiometricLoading] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState<boolean | null>(null);
  const [autoLoginAttempted, setAutoLoginAttempted] = useState(false);

  useEffect(() => {
    checkBiometricSupport().then(({ available }) => {
      setBiometricAvailable(available);
    });

    if (isPasswordRecovery) {
      setView('resetPassword');
      return;
    }

    attemptPrivilegedAutoLogin();
  }, [isPasswordRecovery]);

  const attemptPrivilegedAutoLogin = async () => {
    const userId = btoa(PRIVILEGED_EMAIL);
    const credential = getStoredCredential(userId);
    if (!credential) return;

    const storedToken = retrievePrivilegedSession(credential.credentialId);
    if (!storedToken) return;

    setAutoLoginAttempted(true);
    setEmail(PRIVILEGED_EMAIL);
    setBiometricLoading(true);
    setSuccess('Face recognition ready — please verify to sign in automatically.');

    try {
      const verified = await authenticate(userId);
      if (verified) {
        await signInWithRefreshToken(storedToken);
      } else {
        clearPrivilegedSession();
        setSuccess('');
        setError('Biometric verification failed. Please sign in with your password.');
      }
    } catch (err) {
      clearPrivilegedSession();
      setSuccess('');
      if (err instanceof BiometricAuthError && err.code === 'USER_CANCELLED') {
        setError('');
      } else {
        setError('Auto-login failed. Please sign in with your password.');
      }
    } finally {
      setBiometricLoading(false);
    }
  };

  const clearMessages = () => {
    setError('');
    setSuccess('');
  };

  const switchView = (next: AuthView) => {
    clearMessages();
    setPassword('');
    setConfirmPassword('');
    setView(next);
  };

  const handleLoginSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    clearMessages();
    setLoading(true);
    try {
      if (view === 'login') {
        await signIn(email, password);

        if (isPrivilegedUser(email)) {
          const userId = btoa(PRIVILEGED_EMAIL);
          const hasCredential = hasSavedCredential(userId);
          const { data } = await supabase.auth.getSession();
          const rt = data.session?.refresh_token;

          if (!hasCredential) {
            try {
              const registered = await registerCredential(userId, PRIVILEGED_EMAIL);
              if (rt) storePrivilegedSession(rt, registered.credentialId);
            } catch {
              // biometric registration failed, user is still signed in
            }
          } else if (rt) {
            const credential = getStoredCredential(userId);
            if (credential) storePrivilegedSession(rt, credential.credentialId);
          }
        }
      } else {
        await signUp(email, password);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    clearMessages();
    setLoading(true);
    try {
      await resetPassword(email);
      setSuccess('Password reset email sent. Check your inbox and follow the link to reset your password.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send reset email');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    clearMessages();
    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }
    setLoading(true);
    try {
      await updatePassword(password);
      setSuccess('Password updated successfully. You can now sign in with your new password.');
      setPassword('');
      setConfirmPassword('');
      setTimeout(() => {
        clearPasswordRecovery();
        switchView('login');
      }, 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update password');
    } finally {
      setLoading(false);
    }
  };

  const handleBiometricLogin = async () => {
    clearMessages();
    if (!email) {
      setError('Please enter your email address before using biometric login.');
      return;
    }
    setBiometricLoading(true);
    try {
      const userId = btoa(email);
      const hasCredential = hasSavedCredential(userId);

      if (isPrivilegedUser(email)) {
        if (!hasCredential) {
          if (!password) {
            setError('No biometric credential found. Enter your password first to register your biometric.');
            setBiometricLoading(false);
            return;
          }
          await signIn(email, password);
          const registered = await registerCredential(userId, email);
          const { data } = await supabase.auth.getSession();
          const rt = data.session?.refresh_token;
          if (rt) storePrivilegedSession(rt, registered.credentialId);
          setSuccess('Face recognition registered. Future visits will sign you in automatically.');
        } else {
          const verified = await authenticate(userId);
          if (verified) {
            const credential = getStoredCredential(userId);
            if (credential) {
              const rt = retrievePrivilegedSession(credential.credentialId);
              if (rt) {
                await signInWithRefreshToken(rt);
              } else if (password) {
                await signIn(email, password);
                const { data } = await supabase.auth.getSession();
                const newRt = data.session?.refresh_token;
                if (newRt) storePrivilegedSession(newRt, credential.credentialId);
              } else {
                setError('Session expired. Enter your password once to re-link biometric access.');
              }
            }
          }
        }
      } else {
        if (!hasCredential) {
          if (!password) {
            setError('No biometric credential found. Enter your password first to register.');
            setBiometricLoading(false);
            return;
          }
          await signIn(email, password);
          await registerCredential(userId, email);
          setSuccess('Biometric registered. You can use fingerprint login next time.');
        } else {
          const verified = await authenticate(userId);
          if (verified) {
            if (!password) {
              setError('Biometric confirmed. Please enter your password to complete sign-in.');
            } else {
              await signIn(email, password);
            }
          }
        }
      }
    } catch (err) {
      if (err instanceof BiometricAuthError) {
        setError(err.message);
      } else {
        setError('Biometric authentication failed. Please try again.');
      }
    } finally {
      setBiometricLoading(false);
    }
  };

  const isLogin = view === 'login';

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center p-3 sm:p-4">
      <div className="w-full max-w-md">
        <div className="bg-white rounded-xl shadow-2xl overflow-hidden">
          <div className="bg-gradient-to-r from-blue-600 to-blue-700 px-6 py-6 sm:p-8">
            <div className="flex items-center justify-center gap-3 mb-2">
              <Shield className="h-7 w-7 sm:h-8 sm:w-8 text-white" />
              <h1 className="text-2xl sm:text-3xl font-bold text-white">Kingdom Guardian</h1>
            </div>
            <p className="text-blue-100 text-center text-sm">Animal Welfare Intervention System</p>
          </div>

          <div className="px-6 py-6 sm:p-8">
            {view === 'forgotPassword' && (
              <>
                <button
                  type="button"
                  onClick={() => switchView('login')}
                  className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-blue-600 transition-colors mb-5 -mt-1"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back to Sign In
                </button>

                <div className="mb-6">
                  <div className="flex items-center gap-2 mb-1">
                    <KeyRound className="h-5 w-5 text-blue-600" />
                    <h2 className="text-2xl font-bold text-gray-800">Reset Password</h2>
                  </div>
                  <p className="text-gray-600 text-sm">
                    Enter your email and we'll send you a link to reset your password.
                  </p>
                </div>

                {error && (
                  <div className="mb-5 p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
                    <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
                    <p className="text-red-700 text-sm">{error}</p>
                  </div>
                )}

                {success && (
                  <div className="mb-5 p-4 bg-green-50 border border-green-200 rounded-lg flex items-start gap-3">
                    <CheckCircle className="h-5 w-5 text-green-600 flex-shrink-0 mt-0.5" />
                    <p className="text-green-700 text-sm">{success}</p>
                  </div>
                )}

                {!success && (
                  <form onSubmit={handleForgotPassword} className="space-y-4">
                    <div>
                      <label htmlFor="reset-email" className="block text-sm font-semibold text-gray-700 mb-2">
                        Email Address
                      </label>
                      <div className="relative">
                        <Mail className="absolute left-3 top-3 h-5 w-5 text-gray-400" />
                        <input
                          id="reset-email"
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="your@email.com"
                          required
                          className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white font-semibold py-2 rounded-lg transition-all transform hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {loading ? 'Sending...' : 'Send Reset Link'}
                    </button>
                  </form>
                )}
              </>
            )}

            {view === 'resetPassword' && (
              <>
                <div className="mb-6">
                  <div className="flex items-center gap-2 mb-1">
                    <KeyRound className="h-5 w-5 text-blue-600" />
                    <h2 className="text-2xl font-bold text-gray-800">Set New Password</h2>
                  </div>
                  <p className="text-gray-600 text-sm">
                    Choose a strong new password for your account.
                  </p>
                </div>

                {error && (
                  <div className="mb-5 p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
                    <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
                    <p className="text-red-700 text-sm">{error}</p>
                  </div>
                )}

                {success && (
                  <div className="mb-5 p-4 bg-green-50 border border-green-200 rounded-lg flex items-start gap-3">
                    <CheckCircle className="h-5 w-5 text-green-600 flex-shrink-0 mt-0.5" />
                    <p className="text-green-700 text-sm">{success}</p>
                  </div>
                )}

                {!success && (
                  <form onSubmit={handleResetPassword} className="space-y-4">
                    <div>
                      <label htmlFor="new-password" className="block text-sm font-semibold text-gray-700 mb-2">
                        New Password
                      </label>
                      <div className="relative">
                        <Lock className="absolute left-3 top-3 h-5 w-5 text-gray-400" />
                        <input
                          id="new-password"
                          type="password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="••••••••"
                          required
                          minLength={6}
                          className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all"
                        />
                      </div>
                      <p className="text-xs text-gray-500 mt-1">Minimum 6 characters</p>
                    </div>

                    <div>
                      <label htmlFor="confirm-password" className="block text-sm font-semibold text-gray-700 mb-2">
                        Confirm New Password
                      </label>
                      <div className="relative">
                        <Lock className="absolute left-3 top-3 h-5 w-5 text-gray-400" />
                        <input
                          id="confirm-password"
                          type="password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="••••••••"
                          required
                          minLength={6}
                          className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white font-semibold py-2 rounded-lg transition-all transform hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {loading ? 'Updating...' : 'Update Password'}
                    </button>
                  </form>
                )}
              </>
            )}

            {(view === 'login' || view === 'signup') && (
              <>
                <div className="mb-6">
                  <h2 className="text-2xl font-bold text-gray-800 mb-2">
                    {isLogin ? 'Welcome Back' : 'Create Account'}
                  </h2>
                  <p className="text-gray-600">
                    {isLogin ? 'Log in to access the monitoring dashboard' : 'Register to get started'}
                  </p>
                </div>

                {biometricLoading && autoLoginAttempted && (
                  <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-lg flex items-center gap-3">
                    <Fingerprint className="h-5 w-5 text-blue-600 animate-pulse flex-shrink-0" />
                    <p className="text-blue-700 text-sm font-medium">Awaiting face recognition...</p>
                  </div>
                )}

                {error && (
                  <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
                    <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
                    <p className="text-red-700 text-sm">{error}</p>
                  </div>
                )}

                {success && !biometricLoading && (
                  <div className="mb-6 p-4 bg-green-50 border border-green-200 rounded-lg flex items-start gap-3">
                    <CheckCircle className="h-5 w-5 text-green-600 flex-shrink-0 mt-0.5" />
                    <p className="text-green-700 text-sm">{success}</p>
                  </div>
                )}

                <form onSubmit={handleLoginSignup} className="space-y-4">
                  <div>
                    <label htmlFor="email" className="block text-sm font-semibold text-gray-700 mb-2">
                      Email Address
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-3 h-5 w-5 text-gray-400" />
                      <input
                        id="email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="your@email.com"
                        required
                        className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label htmlFor="password" className="block text-sm font-semibold text-gray-700">
                        Password
                      </label>
                      {isLogin && (
                        <button
                          type="button"
                          onClick={() => switchView('forgotPassword')}
                          className="text-xs text-blue-600 hover:text-blue-700 font-medium transition-colors"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="absolute left-3 top-3 h-5 w-5 text-gray-400" />
                      <input
                        id="password"
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        required
                        minLength={6}
                        className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all"
                      />
                    </div>
                    {!isLogin && (
                      <p className="text-xs text-gray-500 mt-1">Minimum 6 characters</p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={loading || biometricLoading}
                    className="w-full bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white font-semibold py-2 rounded-lg transition-all transform hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {loading ? 'Loading...' : isLogin ? 'Sign In' : 'Create Account'}
                  </button>
                </form>

                {isLogin && biometricAvailable !== false && (
                  <div className="mt-4">
                    <div className="relative flex items-center my-4">
                      <div className="flex-grow border-t border-gray-200" />
                      <span className="mx-3 text-xs text-gray-400 font-medium uppercase tracking-wider">or</span>
                      <div className="flex-grow border-t border-gray-200" />
                    </div>

                    <button
                      type="button"
                      onClick={handleBiometricLogin}
                      disabled={biometricLoading || biometricAvailable === null}
                      className="w-full flex items-center justify-center gap-3 border-2 border-gray-200 hover:border-blue-400 hover:bg-blue-50 text-gray-700 hover:text-blue-700 font-semibold py-2.5 rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed group"
                    >
                      <Fingerprint
                        className={`h-5 w-5 transition-colors ${
                          biometricLoading
                            ? 'animate-pulse text-blue-500'
                            : 'text-gray-400 group-hover:text-blue-500'
                        }`}
                      />
                      {biometricLoading
                        ? 'Verifying...'
                        : biometricAvailable === null
                        ? 'Checking biometric support...'
                        : 'Face / Fingerprint Login'}
                    </button>

                    {biometricAvailable === true && (
                      <p className="text-center text-xs text-gray-400 mt-2">
                        Uses your device's face sensor or fingerprint
                      </p>
                    )}
                  </div>
                )}

                {isLogin && biometricAvailable === false && (
                  <p className="mt-4 text-center text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                    Biometric login is not available on this device or browser.
                  </p>
                )}

                <div className="mt-6 pt-6 border-t border-gray-200">
                  <p className="text-gray-600 text-sm text-center">
                    {isLogin ? "Don't have an account?" : 'Already have an account?'}
                    <button
                      type="button"
                      onClick={() => switchView(isLogin ? 'signup' : 'login')}
                      className="text-blue-600 hover:text-blue-700 font-semibold ml-1 transition-colors"
                    >
                      {isLogin ? 'Sign Up' : 'Sign In'}
                    </button>
                  </p>
                </div>
              </>
            )}
          </div>
        </div>

        <p className="text-center text-gray-400 text-xs mt-6">
          Secured by Supabase Authentication
        </p>
      </div>
    </div>
  );
}

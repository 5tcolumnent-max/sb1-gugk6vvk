import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from 'react';
import { supabase } from './supabase';
import type { Session } from '@supabase/supabase-js';
import { getPasskeyStatus } from './passkey';

export type PasskeyStatusState = 'idle' | 'checking' | 'not-enrolled' | 'required' | 'verified';

interface AuthContextType {
    session: Session | null;
    loading: boolean;
    isPasswordRecovery: boolean;
    passkeyStatus: PasskeyStatusState;
    passkeyCount: number;
    setupDismissed: boolean;
    signUp: (email: string, password: string) => Promise<void>;
    signIn: (email: string, password: string) => Promise<void>;
    signInWithRefreshToken: (refreshToken: string) => Promise<void>;
    signOut: () => Promise<void>;
    resetPassword: (email: string) => Promise<void>;
    updatePassword: (newPassword: string) => Promise<void>;
    clearPasswordRecovery: () => void;
    refreshPasskeyStatus: () => Promise<void>;
    markPasskeyVerified: () => void;
    skipPasskeySetup: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
    const [session, setSession] = useState<Session | null>(null);
    const [loading, setLoading] = useState(true);
    const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);
    const [passkeyStatus, setPasskeyStatus] = useState<PasskeyStatusState>('idle');
    const [passkeyCount, setPasskeyCount] = useState(0);
    const [setupDismissed, setSetupDismissed] = useState(false);

  const refreshPasskeyStatus = useCallback(async () => {
        const {
                data: { session: currentSession },
        } = await supabase.auth.getSession();
        if (!currentSession) {
                setPasskeyStatus('idle');
                setPasskeyCount(0);
                return;
        }
        setPasskeyStatus('checking');
        try {
                const status = await getPasskeyStatus();
                setPasskeyCount(status.count);
                // Server-verified enrollment (Dec 31, 2026). If the passkey
                // server cannot be reached, never block: fall through as
                // not enrolled, and setup can be skipped.
                // Dec 31, 2026 passkey fix: a fingerprint saved only on this phone
                // (older local setup) still counts, so the fingerprint prompt shows.
                setPasskeyStatus(status.enrolled || status.legacyLocalEnrollment ? 'required' : 'not-enrolled');
        } catch {
                setPasskeyCount(0);
                setPasskeyStatus('not-enrolled');
        }
  }, []);

  const markPasskeyVerified = useCallback(() => {
        setPasskeyStatus('verified');
  }, []);

  const skipPasskeySetup = useCallback(() => {
        setSetupDismissed(true);
  }, []);

  useEffect(() => {
        // Every app launch must start signed out. Discard any session saved
                // by an earlier build (in browser storage) before reading the
                // current session, so a restored session can never skip the login
                // screen. Skipped only for a password-recovery link, which needs
                // its one-time session to reach the reset form, and for a Supabase
                // auth callback (an OAuth return carrying an access token in the URL
                // hash or a PKCE code in the query string), so a just-completed
                // sign-in is not discarded.
                const voidRestoredSession = async () => {
                        if (window.location.hash.includes('type=recovery')) return;
                        if (window.location.hash.includes('access_token=') || window.location.search.includes('code=')) return;
                        try {
                                  for (const store of [window.localStorage, window.sessionStorage]) {
                                              const keys: string[] = [];
                                              for (let i = 0; i < store.length; i++) {
                                                            const key = store.key(i);
                                                            if (key && key.includes('auth-token')) keys.push(key);
                                              }
                                              keys.forEach((key) => store.removeItem(key));
                                  }
                                  await supabase.auth.signOut();
                        } catch {
                                  // No usable session to discard; continue to the login screen.
                        }
                };

                voidRestoredSession().then(() => {
                        supabase.auth.getSession().then(({ data: { session } }) => {
                                  setSession(session);
                                  setLoading(false);
                        });
                });

                const {
                        data: { subscription },
                } = supabase.auth.onAuthStateChange((event, session) => {
                        if (event === 'PASSWORD_RECOVERY') {
                                  setIsPasswordRecovery(true);
                                  setSession(session);
                        } else {
                                  setSession(session);
                                  if (event === 'SIGNED_IN' && isPasswordRecovery) {
                                              setIsPasswordRecovery(false);
                                  }
                        }
                        setLoading(false);
                });

                return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
        if (!session) {
                setPasskeyStatus('idle');
                setPasskeyCount(0);
                setSetupDismissed(false);
                return;
        }
        if (isPasswordRecovery) return;
        void refreshPasskeyStatus();
  }, [session, isPasswordRecovery, refreshPasskeyStatus]);

  const signUp = async (email: string, password: string) => {
        const { error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
  };

  const signIn = async (email: string, password: string) => {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
  };

  const signInWithRefreshToken = async (refreshToken: string) => {
        const { error } = await supabase.auth.refreshSession({ refresh_token: refreshToken });
        if (error) throw error;
  };

  const signOut = async () => {
        const { error } = await supabase.auth.signOut();
        if (error) throw error;
  };

  const resetPassword = async (email: string) => {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
                redirectTo: window.location.origin + import.meta.env.BASE_URL,
        });
        if (error) throw error;
  };

  const updatePassword = async (newPassword: string) => {
        const { error } = await supabase.auth.updateUser({ password: newPassword });
        if (error) throw error;
  };

  const clearPasswordRecovery = () => {
        setIsPasswordRecovery(false);
  };

  return (
        <AuthContext.Provider
                value={{
                          session,
                          loading,
                          isPasswordRecovery,
                          passkeyStatus,
                          passkeyCount,
                          setupDismissed,
                          signUp,
                          signIn,
                          signInWithRefreshToken,
                          signOut,
                          resetPassword,
                          updatePassword,
                          clearPasswordRecovery,
                          refreshPasskeyStatus,
                          markPasskeyVerified,
                          skipPasskeySetup,
                }}
              >
          {children}
    </AuthContext.Provider>
    );
}

export function useAuth() {
    const context = useContext(AuthContext);
    if (context === undefined) {
          throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
}

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AuthProvider } from './lib/authContext';
import './index.css';
import { setupRexInstall } from './lib/rexInstall';

setupRexInstall();

// Rex notification path: preserve the notification deep link across the
// sign-in screen. Sessions are memory-only and the sign-in flow can drop
// the query string, so stash the tapped message id before anything else
// runs; SovereignShell reads the stash as a fallback when it mounts.
try {
  const params = new URLSearchParams(window.location.search);
  if (params.get('action') === 'open-hub') {
    window.sessionStorage.setItem('rex-open-hub-msg', params.get('hubmsg') ?? '');
  }
} catch { /* storage unavailable — the URL params remain the primary path */ }

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <App />
    </AuthProvider>
  </StrictMode>,
);

// Offer Chrome's native install prompt, including before sign-in.
// Register the worker without asking for notification permission.
type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

export function setupRexInstall() {
  const base = import.meta.env.BASE_URL;
  const register = () => {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker
      .register(`${base}sw.js`, { scope: base, updateViaCache: 'none' })
      .then((reg) => reg.update())
      .catch((error) => console.warn('Rex service worker registration failed:', error));
  };
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });

  let deferred: InstallEvent | null = null;
  let dismissed = false;
  const standalone = () =>
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
     Boolean((navigator as Navigator & { standalone?: boolean }).standalone);

  const remove = () => document.getElementById('rex-install-banner')?.remove();

  const show = () => {
    if (standalone() || dismissed || !deferred || document.getElementById('rex-install-banner')) return;
    const bar = document.createElement('div');
    bar.id = 'rex-install-banner';
    Object.assign(bar.style, {
      position: 'fixed', left: '12px', right: '12px',
      bottom: 'calc(12px + env(safe-area-inset-bottom, 0px))',
      maxWidth: '420px', margin: '0 auto', zIndex: '2147483000',
      display: 'flex', alignItems: 'center', gap: '8px', padding: '8px',
      background: '#0f172a', color: '#f8fafc', border: '1px solid #475569',
      borderRadius: '14px', boxShadow: '0 8px 24px rgba(0,0,0,.4)',
      fontFamily: 'system-ui, sans-serif', fontSize: '14px',
    });
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Install Rex app';
    Object.assign(button.style, {
      flex: '1', minHeight: '44px', border: '0', borderRadius: '10px',
      background: '#0284c7', color: '#fff', fontWeight: '700', fontSize: '15px', cursor: 'pointer',
    });
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = 'Not now';
    Object.assign(close.style, {
      minHeight: '44px', padding: '0 12px', border: '0', background: 'transparent',
      color: '#cbd5e1', fontSize: '14px', cursor: 'pointer',
    });
    close.onclick = () => {
      dismissed = true;
      try { sessionStorage.setItem('rex-install-dismissed', '1'); } catch { /* ignore */ }
      remove();
    };
    button.onclick = async () => {
      const event = deferred;
      if (!event) return;
      deferred = null;
      remove();
      try {
        await event.prompt();
        await event.userChoice;
      } catch (error) {
        console.warn('Rex install prompt failed:', error);
      }
    };
    bar.append(button, close);
    document.body.appendChild(bar);
  };

  try { dismissed = sessionStorage.getItem('rex-install-dismissed') === '1'; } catch { /* ignore */ }
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferred = event as InstallEvent;
    if (document.body) show();
    else document.addEventListener('DOMContentLoaded', show, { once: true });
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    remove();
  });
}

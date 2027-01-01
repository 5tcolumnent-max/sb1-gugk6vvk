// Visible microphone feedback. All microphone APIs are origin-based;
// none of them depends on the GitHub Pages subpath.
let timer: number | undefined;
let lastError = '';
let lastShown = 0;

export function clearMicNotice() {
  lastError = '';
  window.clearTimeout(timer);
  document.getElementById('rex-mic-notice')?.remove();
}

export function showMicNotice(error: string) {
  if (!error || error === 'aborted') return;
  const now = Date.now();
  if (error === lastError && now - lastShown < 15000) return;
  lastError = error;
  lastShown = now;
  let message: string;
  switch (error) {
    case 'not-allowed':
    case 'NotAllowedError':
    case 'SecurityError':
    case 'service-not-allowed':
      message = 'Rex cannot use the microphone. In Chrome, tap the icon beside the Rex address → Permissions or Site settings → Microphone → Allow. Also check that Android allows Chrome to use the microphone, then reload Rex and try again.';
      break;
    case 'audio-capture':
    case 'NotReadableError':
    case 'TrackStartError':
      message = 'Rex could not open the microphone. It may be busy with a call or another app. End the call or close the other app, then tap the microphone again.';
      break;
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      message = 'No microphone was found. Check your phone or headset connection, then try again.';
      break;
    case 'disabled':
      message = 'Rex’s microphone is switched off. Open the Microphone button in the header and turn Rex’s microphone switch back on.';
      break;
    case 'unsupported':
      message = 'Voice recognition is not available in this browser. Open Rex in Chrome, or type your message.';
      break;
    case 'no-speech':
      message = 'Rex didn’t hear any speech. Tap the microphone and try speaking again.';
      break;
    case 'network':
      message = 'The voice recognition service could not connect. Check your internet connection and try the microphone again.';
      break;
    case 'language-not-supported':
      message = 'This phone’s speech recognition service does not support English (US). Check Android’s speech recognition settings, or type your message.';
      break;
    default:
      message = 'Rex could not start listening. End any call, check microphone permissions, and tap the microphone again.';
  }

  clearMicNotice();
  const note = document.createElement('div');
  note.id = 'rex-mic-notice';
  note.setAttribute('role', 'alert');
  note.setAttribute('aria-live', 'assertive');
  Object.assign(note.style, {
    position: 'fixed', top: 'calc(12px + env(safe-area-inset-top, 0px))',
    left: '12px', right: '12px', maxWidth: '460px', margin: '0 auto',
    zIndex: '2147483647', display: 'flex', alignItems: 'flex-start', gap: '8px',
    padding: '12px', background: '#1e293b', color: '#fff',
    border: '1px solid #fb923c', borderRadius: '12px',
    boxShadow: '0 8px 24px rgba(0,0,0,.5)', fontFamily: 'system-ui, sans-serif',
    fontSize: '14px', lineHeight: '1.45',
  });
  const text = document.createElement('div');
  text.style.flex = '1';
  text.textContent = message;
  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = '×';
  close.setAttribute('aria-label', 'Dismiss microphone message');
  Object.assign(close.style, {
    background: 'transparent', color: '#fff', border: '0', fontSize: '22px',
    minWidth: '36px', minHeight: '36px', cursor: 'pointer',
  });
  close.onclick = clearMicNotice;
  note.append(text, close);
  (document.fullscreenElement || document.body).appendChild(note);
  timer = window.setTimeout(clearMicNotice, 15000);
}

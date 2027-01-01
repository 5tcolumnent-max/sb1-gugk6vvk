import type { VoiceSnapshot } from '../lib/rexVoice';

export default function RexVoiceStatus({ state, onStopSpeaking }: { state: VoiceSnapshot; onStopSpeaking: () => void }) {
  if (state.phase === 'idle' && !state.heard && !state.detail) return null;
  const label = {
    idle: 'Microphone off',
    starting: 'Starting microphone…',
    listening: 'Listening…',
    restarting: 'Reconnecting microphone…',
    paused: 'Paused while Rex or another crew member is speaking.',
    busy: 'Mic busy',
    finishing: 'Finishing transcription…',
  }[state.phase];
  return (
    <div data-voice-status={state.phase} role="status" aria-live="polite" className="flex-none px-4 py-2 bg-slate-900 border-b border-slate-700 text-sm text-slate-100 break-words">
      <span className={state.listening ? 'font-semibold text-green-300' : 'font-semibold'}>{label}</span>
      {state.heard && <span> — Heard: “{state.heard}”</span>}
      {state.detail && <span className="block text-xs text-amber-200 mt-0.5">{state.detail}</span>}
      {state.paused && (
        <button type="button" onClick={onStopSpeaking} className="ml-2 rounded-lg border border-slate-500 px-2 py-1 text-xs font-semibold">Stop speaking</button>
      )}
    </div>
  );
}

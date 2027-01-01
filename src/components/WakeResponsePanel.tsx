import { useState } from 'react';
import {
  CREW_CONVERSATION_RULES,
  WAKE_BEHAVIOR_STATUS_NOTE,
  WAKE_CONSULT_BOARD,
  WAKE_RESPONSE,
  WAKE_RESPONSE_SEQUENCE,
  WAKE_WORD,
  resolveSpeakerPrompt,
} from '../lib/wakeResponse';

export default function WakeResponsePanel() {
  const [speakerName, setSpeakerName] = useState('');
  const check = resolveSpeakerPrompt(speakerName);

  return (
    <div className="rounded-xl border border-slate-700/60 bg-slate-900/60 p-4 space-y-4">
      <div>
        <div className="flex items-start gap-3 flex-wrap">
          <div>
            <h3 className="text-base font-semibold text-slate-100">
              Wake Word — “{WAKE_WORD}” &amp; Crew Conversation Rules
            </h3>
            <p className="text-xs text-slate-400">
              How Rex answers when he is spoken to (Flip’s ruling, Dec 26, 2026). Say “{WAKE_WORD}”
              and he always answers: <span className="text-slate-200">“{WAKE_RESPONSE}”</span>
            </p>
          </div>
          <span className="ml-auto text-[11px] font-semibold uppercase tracking-wide text-amber-300 bg-amber-400/10 border border-amber-400/30 rounded-full px-2.5 py-1">
            Software rules live · voice mic gated
          </span>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-amber-200/80">
          {WAKE_BEHAVIOR_STATUS_NOTE}
        </p>

        <ol className="mt-3 space-y-1.5">
          {WAKE_RESPONSE_SEQUENCE.map((entry) => (
            <li key={entry.step} className="flex gap-2 text-xs">
              <span className="text-slate-500 shrink-0">{entry.step}.</span>
              <span className="text-slate-300">{entry.rule}</span>
            </li>
          ))}
        </ol>

        <p className="mt-3 text-xs text-slate-400">
          The board he consults before answering:{' '}
          <span className="text-slate-200">{WAKE_CONSULT_BOARD.join(' · ')}</span>.
        </p>
      </div>

      {/* Step 14: Crew conversation & software speaker-ID rules */}
      <div className="border-t border-slate-800 pt-3 space-y-2.5">
        <p className="text-xs font-bold text-sky-200">Crew Conversation &amp; Speaker-ID Rules</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {CREW_CONVERSATION_RULES.map((r) => (
            <div key={r.id} className="rounded-lg bg-slate-950/60 border border-slate-800 p-2.5">
              <p className="text-[11px] font-bold text-sky-300">{r.trigger}</p>
              <p className="text-[11px] text-slate-300 mt-0.5">{r.rule}</p>
            </div>
          ))}
        </div>
        <div className="rounded-lg bg-slate-950/60 border border-slate-800 p-2.5 flex flex-wrap items-center gap-2">
          <input
            value={speakerName}
            onChange={(e) => setSpeakerName(e.target.value)}
            placeholder="Speaker name (leave blank to test unknown speaker)…"
            className="flex-1 min-w-[200px] rounded-md bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500"
          />
          <span
            className={`text-xs font-medium px-2.5 py-1 rounded-md border ${
              check.identified
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
            }`}
          >
            Rex: “{check.greeting}”
          </span>
        </div>
      </div>
    </div>
  );
}

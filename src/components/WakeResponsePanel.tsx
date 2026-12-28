import {
  WAKE_BEHAVIOR_STATUS_NOTE,
  WAKE_CONSULT_BOARD,
  WAKE_RESPONSE,
  WAKE_RESPONSE_SEQUENCE,
  WAKE_WORD,
} from '../lib/wakeResponse';

/**
 * Wake word + response behavior (Flip's ruling, Dec 26, 2026) —
 * display-only knowledge panel, staged Dec 27, 2026 with the
 * app-conformance package. Before this package the rule existed in
 * NO app file: the wake word, the fixed response line, the by-name
 * addressing, and the consult-the-board attribution sequence were
 * specified in the record but missing from the app entirely.
 *
 * The panel claims nothing live: the behavior is SPECIFIED, NOT
 * ALIVE — the Hub two-way voice gate has not passed. This panel is
 * the front-end half of the wiring; src/lib/wakeResponse.ts is the
 * model underneath. No controls, no listening, no speech.
 */
export default function WakeResponsePanel() {
  return (
    <div className="rounded-xl border border-slate-700/60 bg-slate-900/60 p-4">
      <div className="flex items-start gap-3 flex-wrap">
        <div>
          <h3 className="text-base font-semibold text-slate-100">
            Wake Word — “{WAKE_WORD}”
          </h3>
          <p className="text-xs text-slate-400">
            How Rex answers when he is spoken to (Flip’s ruling,
            Dec 26, 2026). Say “{WAKE_WORD}” and he always answers:{' '}
            <span className="text-slate-200">“{WAKE_RESPONSE}”</span>
          </p>
        </div>
        <span className="ml-auto text-[11px] font-semibold uppercase tracking-wide text-amber-300 bg-amber-400/10 border border-amber-400/30 rounded-full px-2.5 py-1">
          Specified — not alive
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
        <span className="text-slate-200">
          {WAKE_CONSULT_BOARD.join(' · ')}
        </span>{' '}
        — plus his own capability. Identified people are saved in the
        Registry; an unknown person is asked their name, never guessed.
      </p>
    </div>
  );
}

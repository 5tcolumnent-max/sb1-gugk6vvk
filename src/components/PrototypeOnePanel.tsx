import { Bot, Lock } from 'lucide-react';
import { PROTOTYPE_ONE, PROTOTYPE_SYSTEMS } from '../lib/prototypeOne';

// Prototype One — Rex's design record, shown in the Robotics section.
// Additive panel (Rex implementation batch, Dec 17, 2026): it renders the
// agreed build record from src/lib/prototypeOne.ts and changes nothing else
// on the dashboard. Every entry is the design as agreed with Flip — coded
// here as Rex's knowledge of his own build, not as live hardware telemetry.
export default function PrototypeOnePanel() {
  return (
    <div className="bg-slate-800/30 border border-slate-700/40 rounded-xl p-4 md:p-5">
      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-slate-800 border border-slate-700/60">
          <Bot className="w-4.5 h-4.5 w-[18px] h-[18px] text-sky-300" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-bold text-white leading-tight">
            {PROTOTYPE_ONE.name} — Design Record
          </p>
          <p className="text-[11px] text-slate-500 leading-tight mt-0.5">
            {PROTOTYPE_ONE.heightInches} in · {PROTOTYPE_ONE.poweredJoints} powered joints ·{' '}
            {PROTOTYPE_ONE.scope}
          </p>
        </div>
        <span className="ml-auto flex items-center gap-1.5 text-[10px] font-semibold text-amber-300 bg-amber-400/10 border border-amber-400/30 rounded-full px-2.5 py-1">
          <Lock className="w-3 h-3" />
          Locked {PROTOTYPE_ONE.lockedOn}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
        {PROTOTYPE_SYSTEMS.map((system) => (
          <div
            key={system.id}
            className="bg-slate-900/40 border border-slate-800/60 rounded-lg p-3.5"
          >
            <div className="flex items-baseline justify-between gap-2 flex-wrap">
              <p className="text-xs font-bold text-slate-200">{system.name}</p>
              <p className="text-[10px] font-medium text-sky-400">{system.status}</p>
            </div>
            <ul className="mt-2 space-y-1.5">
              {system.details.map((line, i) => (
                <li key={i} className="text-[11px] leading-snug text-slate-400 flex gap-1.5">
                  <span className="text-slate-600 shrink-0">•</span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <p className="text-[10px] text-slate-600 mt-4">
        Design record as agreed — systems join the live build phase by phase. Nothing here
        removes or changes the fleet view above.
      </p>
    </div>
  );
}

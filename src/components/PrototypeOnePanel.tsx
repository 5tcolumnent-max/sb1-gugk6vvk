import { Bot, Lock, Calendar, Receipt, ShieldAlert, ArrowRight } from 'lucide-react';
import {
  PROTOTYPE_ONE,
  PROTOTYPE_SYSTEMS,
  PROTOTYPE_ONE_RULINGS_2027_01,
  PROTOTYPE_BUILD_SCHEDULE,
} from '../lib/prototypeOne';
import {
  REX_EXPENSE_LEDGER,
  REX_PARTS_CENSUS,
  REX_REMAINING_BUY_ESTIMATE,
  recordedSpendTotal,
} from '../lib/rexExpenseLedger';
import { REX_EMERGENCY_PROCEDURES } from '../lib/emergencyProcedures';

// Prototype One — Rex's design record, shown in the Robotics section.
// Additive panel (Dec 17, 2026 baseline preserved verbatim; Jan 1, 2027
// supplement adds later design rulings, build schedule, grounded expense
// ledger & parts census, and safe emergency procedures).
export default function PrototypeOnePanel() {
  const spendTotal = recordedSpendTotal();

  return (
    <div className="space-y-4">
      <div className="bg-slate-800/30 border border-slate-700/40 rounded-xl p-4 md:p-5">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-slate-800 border border-slate-700/60">
            <Bot className="w-4.5 h-4.5 w-[18px] h-[18px] text-sky-300" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-white leading-tight">
              {PROTOTYPE_ONE.name} — Design Record (Dec 17 History + Current Rulings)
            </p>
            <p className="text-[11px] text-slate-500 leading-tight mt-0.5">
              History: {PROTOTYPE_ONE.heightInches} in · Updated: 5&prime;6&Prime; (66 in) / 50–58 lb ·{' '}
              {PROTOTYPE_ONE.poweredJoints} powered joints · {PROTOTYPE_ONE.scope}
            </p>
          </div>
          <span className="ml-auto flex items-center gap-1.5 text-[10px] font-semibold text-amber-300 bg-amber-400/10 border border-amber-400/30 rounded-full px-2.5 py-1">
            <Lock className="w-3 h-3" />
            Baseline {PROTOTYPE_ONE.lockedOn}
          </span>
        </div>

        {/* Step 8: Latest Design Rulings (keeping Dec 17 as history) */}
        <div className="mt-4 rounded-lg border border-sky-500/30 bg-sky-950/20 p-3.5">
          <div className="flex items-center justify-between gap-2 flex-wrap mb-2.5">
            <p className="text-xs font-bold text-sky-200">
              Current Design Rulings (Dec 2026 – Jan 1, 2027)
            </p>
            <span className="text-[10px] font-semibold text-sky-300 bg-sky-500/10 border border-sky-500/30 rounded-full px-2 py-0.5">
              Dec 17 values kept below as history
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {PROTOTYPE_ONE_RULINGS_2027_01.map((r) => (
              <div
                key={r.id}
                className="rounded-lg bg-slate-900/60 border border-slate-800/80 p-3 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-100">{r.area}</span>
                  <span className="text-[10px] text-slate-500">{r.effective}</span>
                </div>
                <p className="text-[11px] text-slate-500 line-through decoration-slate-600">
                  Dec 17: {r.dec17History}
                </p>
                <p className="text-[11px] text-sky-100 flex items-start gap-1">
                  <ArrowRight className="w-3 h-3 text-sky-400 shrink-0 mt-0.5" />
                  <span>{r.currentRuling}</span>
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Original Dec 17 Baseline Record (preserved intact) */}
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
          Design record as agreed — Dec 17 baseline preserved alongside later rulings. Nothing here
          removes or changes the fleet view above.
        </p>
      </div>

      {/* Step 9: Build Schedule */}
      <div className="bg-slate-800/30 border border-slate-700/40 rounded-xl p-4 md:p-5">
        <div className="flex items-center gap-2.5 mb-3">
          <Calendar className="w-4 h-4 text-emerald-400" />
          <p className="text-sm font-bold text-white">Prototype One — Build Schedule</p>
          <span className="ml-auto text-[10px] font-semibold text-emerald-300 bg-emerald-400/10 border border-emerald-400/30 rounded-full px-2.5 py-0.5">
            Golden Goal: April 2027
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {PROTOTYPE_BUILD_SCHEDULE.map((m) => (
            <div
              key={m.id}
              className="rounded-lg bg-slate-900/50 border border-slate-800/70 p-3 space-y-1"
            >
              <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-300">
                {m.window}
              </p>
              <p className="text-xs font-bold text-slate-100">{m.phase}</p>
              <p className="text-[11px] text-slate-400 leading-snug">{m.detail}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Step 10: Expense Ledger & Parts Census */}
      <div className="bg-slate-800/30 border border-slate-700/40 rounded-xl p-4 md:p-5">
        <div className="flex items-center gap-2.5 flex-wrap mb-3">
          <Receipt className="w-4 h-4 text-amber-400" />
          <p className="text-sm font-bold text-white">Expense Ledger &amp; Parts Census</p>
          <span className="ml-auto text-[11px] font-semibold text-amber-200 bg-amber-400/10 border border-amber-400/30 rounded-full px-2.5 py-0.5">
            Recorded spend: ${spendTotal.toFixed(2)}
          </span>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold text-slate-300 mb-1">
              Recorded Orders (source-verified only — no invented prices)
            </p>
            {REX_EXPENSE_LEDGER.map((e) => (
              <div
                key={e.id}
                className={`rounded-lg border p-2.5 flex items-start justify-between gap-2 ${
                  e.status === 'declined_excluded'
                    ? 'bg-red-950/20 border-red-500/30'
                    : 'bg-slate-900/50 border-slate-800/70'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-200">
                    {e.vendor} <span className="text-[10px] font-normal text-slate-500">({e.date})</span>
                  </p>
                  <p className="text-[11px] text-slate-400">{e.description}</p>
                  <p className="text-[10px] text-slate-600">Source: {e.source}</p>
                </div>
                <span
                  className={`text-xs font-mono font-bold shrink-0 ${
                    e.status === 'declined_excluded' ? 'text-red-300 line-through' : 'text-amber-200'
                  }`}
                >
                  ${e.amountUsd.toFixed(2)}
                </span>
              </div>
            ))}
            <div className="rounded-lg bg-slate-900/40 border border-slate-800/60 p-2.5 text-[11px] text-slate-300">
              <span className="font-semibold text-sky-300">Remaining buy list estimate:</span>{' '}
              ~${REX_REMAINING_BUY_ESTIMATE.lowUsd.toLocaleString()}–${REX_REMAINING_BUY_ESTIMATE.highUsd.toLocaleString()}{' '}
              <span className="text-slate-400">{REX_REMAINING_BUY_ESTIMATE.note}</span>
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold text-slate-300 mb-1">
              Parts &amp; 38-Joint Census
            </p>
            <div className="rounded-lg bg-slate-900/50 border border-slate-800/70 divide-y divide-slate-800/70">
              {REX_PARTS_CENSUS.map((row) => (
                <div key={row.category} className="px-3 py-2 flex items-baseline justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-slate-200">{row.category}</p>
                    <p className="text-[10px] text-slate-500">{row.notes}</p>
                  </div>
                  <span className="text-xs font-mono font-bold text-sky-300 shrink-0">{row.count}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Step 13: Emergency Procedures */}
      <div className="bg-slate-800/30 border border-red-500/30 rounded-xl p-4 md:p-5">
        <div className="flex items-center gap-2.5 mb-3">
          <ShieldAlert className="w-4 h-4 text-red-400" />
          <p className="text-sm font-bold text-white">Emergency Procedures — Fire, First-Aid &amp; Threats</p>
          <span className="ml-auto text-[10px] font-semibold text-red-200 bg-red-500/15 border border-red-500/30 rounded-full px-2.5 py-0.5">
            Call 911 First
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {REX_EMERGENCY_PROCEDURES.map((proc) => (
            <div
              key={proc.id}
              className="rounded-lg bg-slate-900/60 border border-slate-800/80 p-3 space-y-2"
            >
              <p className="text-xs font-bold text-red-200">{proc.title}</p>
              <p className="text-[11px] font-semibold text-slate-100">{proc.firstAction}</p>
              <ul className="space-y-1">
                {proc.steps.map((s, idx) => (
                  <li key={idx} className="text-[11px] text-slate-400 flex gap-1.5">
                    <span className="text-slate-600 shrink-0">•</span>
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
              <p className="text-[10px] text-amber-300/90 pt-1 border-t border-slate-800">
                Limit: {proc.hardLimits}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

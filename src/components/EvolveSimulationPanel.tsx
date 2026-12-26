import { useState } from 'react';
import {
  Play,
  StepForward,
  StepBack,
  RotateCcw,
  Lock,
  ClipboardCheck,
  FlaskConical,
  Gauge,
} from 'lucide-react';
import {
  LOCK_GROUPS,
  TRANSFORMATION_SEQUENCE,
} from '../lib/stageTwo';
import {
  COLOR_CODE_NOTE,
  SIMULATION_DISCLAIMER,
  SIMULATION_LABEL,
  buildSystemsBoard,
  createSimulation,
  simLockEngagementOrder,
  simLockStatuses,
  simReset,
  simRunAll,
  simRunBack,
  simStepBack,
  simStepForward,
  simulationReport,
  type EvolveSimulationState,
  type SimForm,
  type SimStatStatus,
  type SimSystemCheck,
} from '../lib/evolveSimulation';

// Prototype One — Stage Two EVOLVE SIMULATION screen (Rex app side).
// Flip's spec, Dec 26, 2026, 12:33 PM ET: a simulation screen for the
// Evolve sequence that tracks all his systems operating as a bike — the
// way the mechanical page (Power State + Feed & Voice) tracks his
// physical body — shows his stats for every mechanism and system, and
// verifies both configurations (Prototype One biped + Stage Two bike)
// against the design record.
//
// HONESTY FRAME — read before touching the controls: this panel is a
// SIMULATION OF A DESIGN. The controls below run the paper sequence in
// this panel only; they are simulation controls, framed and labeled as
// such. Nothing here moves a body, reads a sensor, or flips the real
// capability: stageTwo.ts still says design_only, its transition
// function still refuses the real Evolve, and the refusal is quoted in
// the banner below. Every value on the systems board is a design-record
// value; where the record has no value, the board says UNKNOWN or
// SET AT BUILD and flags the system — it never invents telemetry.

const STAT_STATUS_CHIP: Record<
  SimStatStatus,
  { label: string; classes: string } | null
> = {
  design: null,
  unknown: {
    label: 'UNKNOWN',
    classes:
      'text-red-300 bg-red-400/10 border-red-400/30',
  },
  set_at_build: {
    label: 'SET AT BUILD',
    classes:
      'text-amber-300 bg-amber-400/10 border-amber-400/30',
  },
  fault: {
    label: 'KNOWN FAULT / UNPROVEN',
    classes:
      'text-red-300 bg-red-400/10 border-red-400/30',
  },
};

function SystemCheckBlock({ check }: { check: SimSystemCheck }) {
  return (
    <li className="rounded-lg border border-slate-700/40 bg-slate-800/40 p-2.5">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-xs font-medium text-slate-200">
          {check.systemName}
        </span>
        {check.verdict === 'pass' ? (
          <span className="text-[10px] font-semibold uppercase tracking-wide text-emerald-300 bg-emerald-400/10 border border-emerald-400/30 rounded px-1.5 py-0.5">
            Sim check: pass
          </span>
        ) : (
          <span className="text-[10px] font-semibold uppercase tracking-wide text-amber-300 bg-amber-400/10 border border-amber-400/30 rounded px-1.5 py-0.5">
            Flagged
          </span>
        )}
      </div>
      <ul className="mt-1.5 space-y-1.5">
        {check.stats.map((stat) => {
          const chip = STAT_STATUS_CHIP[stat.status];
          return (
            <li key={stat.label} className="text-xs leading-relaxed">
              <span className="text-slate-300">{stat.label}:</span>{' '}
              <span className="text-slate-400">{stat.value}</span>
              {chip && (
                <span
                  className={
                    'ml-2 text-[9px] font-semibold uppercase tracking-wide border rounded px-1 py-px ' +
                    chip.classes
                  }
                >
                  {chip.label}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {check.verdict === 'flagged' && (
        <p className="mt-1.5 text-[11px] text-amber-200/80 leading-relaxed">
          Flagged — not passed over: {check.flaggedStats.join(' · ')}
        </p>
      )}
    </li>
  );
}

function FormBoard({ form, title }: { form: SimForm; title: string }) {
  const checks = buildSystemsBoard()[form];
  return (
    <div>
      <h5 className="text-xs font-semibold uppercase tracking-wide text-slate-400">
        {title}
      </h5>
      <ul className="mt-2 space-y-2">
        {checks.map((check) => (
          <SystemCheckBlock key={check.systemId} check={check} />
        ))}
      </ul>
    </div>
  );
}

export default function EvolveSimulationPanel() {
  const [sim, setSim] = useState<EvolveSimulationState>(() =>
    createSimulation(),
  );
  const lockStatuses = simLockStatuses(sim);
  const engagedOrder = simLockEngagementOrder(sim);
  const report = simulationReport(sim);
  const nextStep =
    sim.appliedSteps.length < TRANSFORMATION_SEQUENCE.length
      ? TRANSFORMATION_SEQUENCE[sim.appliedSteps.length]
      : null;
  const currentStep =
    sim.appliedSteps.length > 0
      ? TRANSFORMATION_SEQUENCE[sim.appliedSteps[sim.appliedSteps.length - 1]]
      : null;

  const phaseLabel =
    sim.phase === 'biped'
      ? 'Biped (at rest)'
      : sim.phase === 'moto'
        ? 'E-moto (simulation complete)'
        : sim.direction === 'de-evolve'
          ? 'De-evolving (simulation)'
          : 'Evolving (simulation)';

  return (
    <div className="bg-slate-800/30 border border-amber-400/30 rounded-xl p-4 md:p-5">
      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-slate-800 border border-amber-400/30">
          <FlaskConical className="w-5 h-5 text-amber-300" />
        </div>
        <div>
          <h3 className="text-base font-semibold text-slate-100">
            Evolve — Simulation
          </h3>
          <p className="text-xs text-slate-400">
            The Stage Two evolution walked on paper, with every system
            tracked in both forms — Prototype One (biped) and Stage Two
            (bike). Flip’s spec, Dec 26, 2026.
          </p>
        </div>
        <span className="ml-auto text-[11px] font-bold uppercase tracking-widest text-amber-300 bg-amber-400/10 border border-amber-400/40 rounded-full px-2.5 py-1">
          {SIMULATION_LABEL}
        </span>
      </div>

      <div className="mt-4 rounded-lg border border-amber-400/25 bg-amber-400/5 p-3">
        <p className="text-xs text-amber-200/90 leading-relaxed">
          {SIMULATION_DISCLAIMER}
        </p>
      </div>

      {/* Simulation controls — simulation only, inside the frame. */}
      <div className="mt-4 rounded-lg border border-slate-700/50 bg-slate-800/40 p-3">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
          Simulation controls — these run the paper sequence in this panel
          only
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSim((s) => simStepForward(s))}
            disabled={nextStep === null}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-100 bg-slate-700/60 hover:bg-slate-700 border border-slate-600/60 rounded-lg px-3 py-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <StepForward className="w-3.5 h-3.5" />
            {nextStep
              ? 'Simulate Step ' + nextStep.step + ' — ' + nextStep.title
              : 'Sequence complete'}
          </button>
          <button
            type="button"
            onClick={() => setSim((s) => simRunAll(s))}
            disabled={nextStep === null}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-100 bg-slate-700/60 hover:bg-slate-700 border border-slate-600/60 rounded-lg px-3 py-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Play className="w-3.5 h-3.5" />
            Run full Evolve (simulation)
          </button>
          <button
            type="button"
            onClick={() => setSim((s) => simStepBack(s))}
            disabled={sim.appliedSteps.length === 0}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-100 bg-slate-700/60 hover:bg-slate-700 border border-slate-600/60 rounded-lg px-3 py-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <StepBack className="w-3.5 h-3.5" />
            Step back (de-evolve)
          </button>
          <button
            type="button"
            onClick={() => setSim((s) => simRunBack(s))}
            disabled={sim.appliedSteps.length === 0}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-100 bg-slate-700/60 hover:bg-slate-700 border border-slate-600/60 rounded-lg px-3 py-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <StepBack className="w-3.5 h-3.5" />
            De-evolve fully (simulation)
          </button>
          <button
            type="button"
            onClick={() => setSim(simReset())}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 bg-transparent hover:bg-slate-700/40 border border-slate-600/60 rounded-lg px-3 py-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset simulation
          </button>
        </div>
        <p className="mt-2 text-xs text-slate-400 leading-relaxed">
          Position (simulation):{' '}
          <span className="font-semibold text-slate-200">{phaseLabel}</span>
          {currentStep && (
            <>
              {' '}
              · last step applied: Step {currentStep.step} —{' '}
              {currentStep.title}. Gate (simulated): {currentStep.gate}
            </>
          )}
          {nextStep && (
            <>
              {' '}
              · next: Step {nextStep.step} — {nextStep.title}.
            </>
          )}
        </p>
      </div>

      {/* Locks — live in the simulation, straight from the model. */}
      <div className="flex items-center gap-2 mt-5">
        <span className="text-slate-400">
          <Lock className="w-4 h-4" />
        </span>
        <h4 className="text-sm font-semibold text-slate-200">
          Locks — simulation state
        </h4>
      </div>
      <ul className="mt-2 flex flex-wrap gap-1.5">
        {LOCK_GROUPS.map((group) => {
          const status = lockStatuses[group.id];
          const classes =
            status === 'engaged'
              ? 'text-emerald-300 bg-emerald-400/10 border-emerald-400/30'
              : status === 'stowed-locked'
                ? 'text-sky-300 bg-sky-400/10 border-sky-400/30'
                : 'text-slate-400 bg-slate-700/30 border-slate-600/40';
          return (
            <li
              key={group.id}
              className={
                'text-[11px] font-mono font-semibold border rounded px-2 py-1 ' +
                classes
              }
              title={group.label}
            >
              {group.id}
              {' · '}
              {status === 'engaged'
                ? 'engaged'
                : status === 'stowed-locked'
                  ? 'stow-locked'
                  : 'clear'}
            </li>
          );
        })}
      </ul>
      <p className="mt-1.5 text-[11px] text-slate-500 leading-relaxed">
        Engagement order (simulation):{' '}
        {engagedOrder.length > 0 ? engagedOrder.join(' → ') : 'none yet'}.
        Steering is never locked — there is no steering lock to engage.
      </p>

      {sim.loadCheck && (
        <div className="mt-4 rounded-lg border border-slate-700/40 bg-slate-800/40 p-3">
          <p className="text-xs text-slate-300 leading-relaxed">
            <Gauge className="inline w-3.5 h-3.5 mr-1.5 text-slate-400" />
            Load check (simulation, consulted at Step 8): rider{' '}
            {sim.loadCheck.riderLb} lb + cargo/gear {sim.loadCheck.cargoLb}{' '}
            lb = {sim.loadCheck.totalLb} lb against the{' '}
            {sim.loadCheck.limitLb} lb cap —{' '}
            <span
              className={
                sim.loadCheck.passes
                  ? 'font-semibold text-emerald-300'
                  : 'font-semibold text-red-300'
              }
            >
              {sim.loadCheck.passes
                ? 'PASSES, margin ' + sim.loadCheck.marginLb + ' lb'
                : 'FAILS by ' + Math.abs(sim.loadCheck.marginLb) + ' lb'}
            </span>
            . Rex’s own weight inside that case is the computed estimate,
            pending Flip’s ruling — see the Load board below.
          </p>
        </div>
      )}

      {/* Systems boards — both forms, checked against the record. */}
      <div className="flex items-center gap-2 mt-5">
        <span className="text-slate-400">
          <ClipboardCheck className="w-4 h-4" />
        </span>
        <h4 className="text-sm font-semibold text-slate-200">
          Systems board — both forms, design record only
        </h4>
      </div>
      <p className="mt-1 text-xs text-slate-500 leading-relaxed">
        {COLOR_CODE_NOTE} A “pass” means: consistent with the design
        record, in simulation. Any stat the record leaves UNKNOWN, SET AT
        BUILD, or carrying a known fault flags its system — named, never
        passed over.
      </p>
      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        <FormBoard form="biped" title="Prototype One — biped form" />
        <FormBoard form="moto" title="Stage Two Evolve — bike form" />
      </div>

      {/* End-state report. */}
      {sim.phase === 'moto' && (
        <div className="mt-5 rounded-lg border border-slate-700/40 bg-slate-800/40 p-3">
          <p className="text-xs font-semibold text-slate-200">
            Simulation end state — both forms checked
          </p>
          <p className="mt-1 text-xs text-slate-400 leading-relaxed">
            Biped form — passed: {report.passedByForm.biped.join(', ') ||
              'none'}. Flagged:{' '}
            {report.flaggedByForm.biped
              .map((f) => f.system)
              .join(', ') || 'none'}
            .
          </p>
          <p className="mt-1 text-xs text-slate-400 leading-relaxed">
            Bike form — passed: {report.passedByForm.moto.join(', ') ||
              'none'}. Flagged:{' '}
            {report.flaggedByForm.moto.map((f) => f.system).join(', ') ||
              'none'}
            . Flagged systems are listed with their reasons on the board
            above — a flag is a design gap on record, not a simulation
            failure.
          </p>
          <p className="mt-1 text-xs text-slate-400 leading-relaxed">
            Real state after this simulation: capability{' '}
            {report.realCapabilityAfterSim}, body mode{' '}
            {report.realBodyModeAfterSim}, and the real Evolve transition{' '}
            {report.realTransitionStillRefused
              ? 'is still refused by the model'
              : '— WARNING: not refused'}{' '}
            — exactly as before the simulation ran. The body did not move.
          </p>
        </div>
      )}

      {/* Simulation log. */}
      <div className="mt-5">
        <h4 className="text-sm font-semibold text-slate-200">
          Simulation log
        </h4>
        <ol className="mt-2 space-y-1">
          {sim.log.map((line, i) => (
            <li
              key={i}
              className="text-[11px] text-slate-500 leading-relaxed"
            >
              {line}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

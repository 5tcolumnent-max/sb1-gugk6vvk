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
  simResetToBeforeStep,
  simRunAll,
  simRunBack,
  simStepBack,
  simStepForward,
  simVisualState,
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

// ---------------------------------------------------------------------------
// Telemetry visual (Flip, Dec 26, 2026) — a side-view schematic of the
// design record that folds as the simulation steps apply, with the
// telemetry strip under it. Driven ENTIRELY by simVisualState: every
// pose, lock, and figure comes from the model's own state — nothing is
// invented and nothing here is live telemetry. Labeled SIMULATION.
// ---------------------------------------------------------------------------

function EvolveVisual({
  sim,
  onResetStep,
}: {
  sim: EvolveSimulationState;
  onResetStep: (stepNo: number) => void;
}) {
  const v = simVisualState(sim);
  const fade = (on: boolean) => ({
    opacity: on ? 1 : 0,
    transition: 'opacity 500ms ease',
  });
  const phaseText =
    v.phase === 'biped'
      ? 'Biped — at rest'
      : v.phase === 'moto'
        ? 'E-moto — simulation complete'
        : 'Transforming (simulation)';

  return (
    <div className="mt-4 rounded-lg border border-slate-700/50 bg-slate-800/40 p-3">
      <div className="flex items-center gap-2 flex-wrap">
        <h4 className="text-sm font-semibold text-slate-200">
          Telemetry — visual
        </h4>
        <span className="text-[10px] font-bold uppercase tracking-widest text-amber-300 bg-amber-400/10 border border-amber-400/40 rounded-full px-2 py-0.5">
          {SIMULATION_LABEL}
        </span>
      </div>
      <p className="mt-1 text-[11px] text-slate-500 leading-relaxed">
        Side-view schematic of the design record — the blueprint taking
        place as the steps apply. It renders the simulation state only:
        not the body, not live telemetry.
      </p>

      <svg
        viewBox="0 0 340 210"
        className="mt-2 w-full"
        role="img"
        aria-label="Evolve simulation schematic — side view"
      >
        {/* ground */}
        <line x1="16" y1="186" x2="324" y2="186" stroke="#475569" strokeWidth="2" />

        {/* pillars — down between Step 0 and Step 9, stowed otherwise */}
        <g style={fade(v.pillarsDown)}>
          <line x1="156" y1="122" x2="140" y2="184" stroke="#94a3b8" strokeWidth="4" strokeLinecap="round" />
          <line x1="180" y1="122" x2="196" y2="184" stroke="#94a3b8" strokeWidth="4" strokeLinecap="round" />
          <line x1="131" y1="184" x2="149" y2="184" stroke="#94a3b8" strokeWidth="3" strokeLinecap="round" />
          <line x1="187" y1="184" x2="205" y2="184" stroke="#94a3b8" strokeWidth="3" strokeLinecap="round" />
        </g>
        <g style={fade(!v.pillarsDown)}>
          <rect x="148" y="128" width="40" height="4" rx="2" fill="#475569" />
        </g>

        {/* rear mount + 12 in rear wheel (Step 6) */}
        <g style={fade(v.rearMounted)}>
          <line x1="156" y1="121" x2="88" y2="162" stroke="#94a3b8" strokeWidth="4" strokeLinecap="round" />
          <circle cx="88" cy="162" r="24" fill="none" stroke="#e2e8f0" strokeWidth="5" />
          <circle cx="88" cy="162" r="5" fill="#94a3b8" />
          <text x="88" y="205" textAnchor="middle" fontSize="9" fill="#94a3b8">
            12 in — rear
          </text>
        </g>

        {/* drive check ring (Step 9) */}
        <g style={fade(v.driveChecked)}>
          <circle cx="88" cy="162" r="32" fill="none" stroke="#34d399" strokeWidth="2" strokeDasharray="4 5" />
          <polyline points="72,118 82,128 98,110" fill="none" stroke="#34d399" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </g>

        {/* legs — standing, then folded to the peg line (Step 3) */}
        <g style={fade(!v.legsFolded)}>
          <polyline points="170,124 172,150 172,178 184,178" fill="none" stroke="#e2e8f0" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
        </g>
        <g style={fade(v.legsFolded)}>
          <polyline points="164,124 142,131 163,140" fill="none" stroke="#e2e8f0" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
        </g>

        {/* pelvis — the fixed pivot block */}
        <rect x="154" y="107" width="28" height="17" rx="2" fill="#334155" stroke="#94a3b8" strokeWidth="1.5" />

        {/* chain line (Step 7) */}
        <g style={fade(v.chainFitted)}>
          <line x1="168" y1="117" x2="88" y2="156" stroke="#94a3b8" strokeWidth="2.5" />
          <line x1="168" y1="131" x2="88" y2="168" stroke="#94a3b8" strokeWidth="2.5" />
          <circle cx="168" cy="124" r="8" fill="none" stroke="#e2e8f0" strokeWidth="2.5" />
          <circle cx="88" cy="162" r="6" fill="none" stroke="#e2e8f0" strokeWidth="2.5" />
        </g>

        {/* seat (Step 8) */}
        <g style={fade(v.seatUp)}>
          <polygon points="116,99 168,99 171,110 120,110" fill="#334155" stroke="#e2e8f0" strokeWidth="1.5" />
        </g>

        {/* tipping group — torso, head, arm; tips forward at Step 4 */}
        <g transform={v.torsoTipped ? 'rotate(90 168 116)' : undefined}>
          <rect x="155" y="58" width="26" height="52" rx="3" fill="#1e293b" stroke="#e2e8f0" strokeWidth="2" />
          <line x1="155" y1="84" x2="181" y2="84" stroke="#475569" strokeWidth="1.5" />
          <g style={fade(!v.headTucked)}>
            <rect x="157" y="27" width="22" height="27" rx="4" fill="#0f172a" stroke="#e2e8f0" strokeWidth="2" />
            <line x1="163" y1="42" x2="173" y2="42" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" />
          </g>
          <g style={fade(v.headTucked)}>
            <rect x="152" y="41" width="30" height="15" rx="4" fill="#0f172a" stroke="#e2e8f0" strokeWidth="2" />
          </g>
          <g style={fade(!v.armsFolded)}>
            <polyline points="180,66 187,88 185,107" fill="none" stroke="#e2e8f0" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
          </g>
          <g style={fade(v.armsFolded)}>
            <polyline points="180,66 167,84 171,103" fill="none" stroke="#e2e8f0" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </g>

        {/* front end — fork + 14 in front wheel (Step 5) */}
        <g style={fade(v.frontDeployed)}>
          <line x1="178" y1="121" x2="266" y2="158" stroke="#94a3b8" strokeWidth="3" />
          <line x1="234" y1="106" x2="266" y2="158" stroke="#e2e8f0" strokeWidth="4" strokeLinecap="round" />
          <line x1="243" y1="115" x2="266" y2="158" stroke="#e2e8f0" strokeWidth="4" strokeLinecap="round" />
          <circle cx="266" cy="158" r="28" fill="none" stroke="#e2e8f0" strokeWidth="5" />
          <circle cx="266" cy="158" r="5" fill="#94a3b8" />
          <text x="266" y="205" textAnchor="middle" fontSize="9" fill="#94a3b8">
            14 in — front
          </text>
        </g>
      </svg>

      {/* Telemetry strip — every value from the model state. */}
      <dl className="mt-3 space-y-1.5 text-xs leading-relaxed">
        <div className="flex gap-2 flex-wrap">
          <dt className="text-slate-500 w-24 shrink-0">Phase</dt>
          <dd className="text-slate-200 font-medium">{phaseText}</dd>
        </div>
        <div className="flex gap-2 flex-wrap">
          <dt className="text-slate-500 w-24 shrink-0">Step</dt>
          <dd className="text-slate-300">
            {v.currentStep
              ? 'Step ' +
                v.currentStep.step +
                ' of 9 — ' +
                v.currentStep.title +
                ' (applied)'
              : 'No steps applied yet'}
            {v.nextStep
              ? ' · next: Step ' +
                v.nextStep.step +
                ' — ' +
                v.nextStep.title
              : ' · sequence complete'}
          </dd>
        </div>
        <div className="flex gap-2 flex-wrap">
          <dt className="text-slate-500 w-24 shrink-0">Gate</dt>
          <dd className="text-slate-300">
            {v.currentStep
              ? v.currentStep.gate
              : 'No gate verified yet — the sequence starts at Step 0.'}
          </dd>
        </div>
        <div className="flex gap-2 flex-wrap">
          <dt className="text-slate-500 w-24 shrink-0">Locks engaged</dt>
          <dd className="text-slate-300">
            {v.engagedLocks.length > 0
              ? v.engagedLocks.join(' → ') +
                ' (' +
                v.engagedLocks.length +
                ' of ' +
                LOCK_GROUPS.length +
                ' groups)'
              : 'None yet'}
          </dd>
        </div>
        <div className="flex gap-2 flex-wrap">
          <dt className="text-slate-500 w-24 shrink-0">Load check</dt>
          <dd className="text-slate-300">
            {v.loadCheck
              ? v.loadCheck.totalLb +
                ' lb against the ' +
                v.loadCheck.limitLb +
                ' lb cap — ' +
                (v.loadCheck.passes
                  ? 'PASSES, margin ' + v.loadCheck.marginLb + ' lb'
                  : 'FAILS by ' +
                    Math.abs(v.loadCheck.marginLb) +
                    ' lb') +
                ' (consulted at Step 8)'
              : 'Not consulted yet — the model consults it at Step 8 (Seat up).'}
          </dd>
        </div>
        <div className="flex gap-2 flex-wrap">
          <dt className="text-slate-500 w-24 shrink-0">Wheels</dt>
          <dd className="text-slate-300">
            Design record: 14 in front / 12 in rear — big wheel front,
            small wheel back; the rear lower leg runs ~1 in longer (the
            compensation) so the chassis sits level.
          </dd>
        </div>
      </dl>

      {/* Per-step reset — icon only; resets that step and everything
          stacked on it, gates re-verified in reverse (the model's
          de-evolve). Disabled where the step is not applied. */}
      <p className="mt-4 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
        Steps — reset one step (and everything stacked on it) with its
        icon
      </p>
      <ul className="mt-2 space-y-1">
        {TRANSFORMATION_SEQUENCE.map((step) => {
          const applied = sim.appliedSteps.includes(step.step);
          return (
            <li
              key={step.step}
              className="flex items-center gap-2 text-xs"
            >
              <span
                className={
                  applied
                    ? 'text-slate-200 font-medium'
                    : 'text-slate-500'
                }
              >
                Step {step.step} — {step.title}
              </span>
              <span
                className={
                  'text-[10px] font-semibold uppercase tracking-wide ' +
                  (applied ? 'text-emerald-300' : 'text-slate-600')
                }
              >
                {applied ? 'applied' : 'not applied'}
              </span>
              <button
                type="button"
                aria-label={
                  'Reset from step ' + step.step + ' — ' + step.title
                }
                onClick={() => onResetStep(step.step)}
                disabled={!applied}
                className="ml-auto inline-flex items-center justify-center w-6 h-6 rounded-md text-slate-300 bg-slate-700/50 hover:bg-slate-700 border border-slate-600/60 disabled:opacity-30 disabled:cursor-not-allowed"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </li>
          );
        })}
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
            aria-label="Evolve — run full simulation"
            onClick={() => setSim((s) => simRunAll(s))}
            disabled={nextStep === null}
            className="inline-flex items-center gap-2 text-sm font-bold tracking-wide text-amber-200 bg-amber-400/10 hover:bg-amber-400/20 border border-amber-400/40 rounded-lg px-3 py-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <span className="flex items-center justify-center w-6 h-6 rounded-md bg-amber-400/20 border border-amber-400/50 text-base font-black leading-none">
              E
            </span>
            EVOLVE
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

      {/* Telemetry visual — directly under the simulation controls. */}
      <EvolveVisual
        sim={sim}
        onResetStep={(stepNo) =>
          setSim((s) => simResetToBeforeStep(s, stepNo))
        }
      />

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

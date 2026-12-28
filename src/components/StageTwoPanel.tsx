import {
  Bike,
  Lock,
  ListChecks,
  Cable,
  Shield,
  Info,
  Ruler,
} from 'lucide-react';
import {
  CURRENT_BODY_MODE,
  EVOLVE_COMMAND_LABEL,
  HARNESS_FUSION_RULE,
  HARNESS_STOCK_DISTINCTION,
  JOINT_FOLD_MAP,
  JOINT_RANGES_STATUS,
  LOAD_FIGURES,
  LOAD_RATING_SOURCE,
  LOCK_DOCTRINE,
  LOCK_GROUPS,
  MAX_LOAD_LB,
  REX_BODY_MODES,
  RIDER_LOAD_PATH,
  SKERI_HARNESS_RULES,
  SKERI_HARNESS_STATE,
  STAGE_TWO_STANDING_NOTES,
  STEERING_LOCK,
  STREET_KIT,
  STREET_KIT_NOTE,
  TOTAL_POWERED_JOINTS,
  TRANSFORMATION_CAPABILITY,
  TRANSFORMATION_PRECONDITIONS,
  TRANSFORMATION_REFUSAL_REASON,
  TRANSFORMATION_SEQUENCE,
  VOLTAGE_DOMAINS,
  WHEEL_RULES,
  FORK_FACTS,
  CHAIN_LINE,
  type LockGroup,
} from '../lib/stageTwo';

// Prototype One — Stage Two Knowledge (Rex app side).
// Luna's Stage Two Transformation Design Draft + Harness Fusion
// Cross-Reference (both Dec 26, 2026), staged Dec 26, 2026 under Flip's
// order to start wiring Rex so everything agreed is in his brain by the
// time he is physically standing. Additive panel: it renders the Stage Two
// DESIGN KNOWLEDGE and changes nothing else on the dashboard.
//
// HONEST DEFAULT — the same discipline as the Power State (Off), Feed &
// Voice (No Feed / Unverified), and Registry (No entries) panels, taken
// one step further: this panel has NO controls at all. There is no button
// that runs, starts, or simulates a transformation, because the
// transformation does not exist yet — capability is DESIGN ONLY, the
// model refuses every moto-mode transition, and the refusal text is shown
// on the panel rather than hidden. What Rex "knows" here is the paper
// design: modes, locks, sequence, load rule, street kit, harness rules,
// fork and wheel facts — each labeled with its source status, unknowns
// included.

function SectionTitle({
  icon,
  children,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-2 mt-5 first:mt-0">
      <span className="text-slate-400">{icon}</span>
      <h4 className="text-sm font-semibold text-slate-200">{children}</h4>
    </div>
  );
}

function LockRow({ group }: { group: LockGroup }) {
  return (
    <li className="flex gap-2">
      <span className="shrink-0 font-mono text-[11px] font-semibold text-slate-300 bg-slate-800 border border-slate-700/60 rounded px-1.5 py-0.5 h-fit">
        {group.id}
      </span>
      <div className="min-w-0">
        <span className="text-xs font-medium text-slate-200">
          {group.label}
          {group.roadLoadPrimary && (
            <span className="ml-2 text-[10px] font-semibold uppercase tracking-wide text-red-300 bg-red-400/10 border border-red-400/30 rounded px-1.5 py-0.5">
              Road-load primary
            </span>
          )}
        </span>
        <p className="text-xs text-slate-400 leading-relaxed">
          {group.locksWhat}
        </p>
      </div>
    </li>
  );
}

export default function StageTwoPanel() {
  const mode = REX_BODY_MODES[CURRENT_BODY_MODE];

  return (
    <div className="bg-slate-800/30 border border-slate-700/40 rounded-xl p-4 md:p-5">
      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-slate-800 border border-slate-700/60">
          <Bike className="w-5 h-5 text-slate-300" />
        </div>
        <div>
          <h3 className="text-base font-semibold text-slate-100">
            Stage Two — E-Moto Evolution
          </h3>
          <p className="text-xs text-slate-400">
            What Rex knows about his Stage Two design. Stage Two command:{' '}
            {EVOLVE_COMMAND_LABEL} — we ask Rex to evolve, and once he
            evolves he turns into the e-dirt bike. Design paper, Dec 26,
            2026 — Luna’s draft half, reconciled with Moon’s structural
            packet Dec 26, 2026; conformed to Flip’s Dec 27, 2026
            adoptions A1–A8.
          </p>
        </div>
        <span className="ml-auto text-[11px] font-semibold uppercase tracking-wide text-amber-300 bg-amber-400/10 border border-amber-400/30 rounded-full px-2.5 py-1">
          Design stage only
        </span>
      </div>

      <div className="mt-4 rounded-lg border border-amber-400/20 bg-amber-400/5 p-3">
        <p className="text-xs text-amber-200/90 leading-relaxed">
          <span className="font-semibold">
            Stage Two command: {EVOLVE_COMMAND_LABEL}. Capability:
            design_only.
          </span>{' '}
          {TRANSFORMATION_REFUSAL_REASON} Current mode:{' '}
          <span className="font-semibold">{mode.label}</span> — the only form
          that exists. Stage One builds first and is confirmed working before
          Stage Two begins.
        </p>
      </div>

      <SectionTitle icon={<Info className="w-4 h-4" />}>
        Body modes
      </SectionTitle>
      <ul className="mt-2 space-y-2">
        {Object.values(REX_BODY_MODES).map((info) => (
          <li key={info.mode} className="text-xs leading-relaxed">
            <span className="font-medium text-slate-200">{info.label}</span>
            <span
              className={
                info.reachableAtDesignStage
                  ? 'ml-2 text-[10px] font-semibold uppercase tracking-wide text-emerald-300 bg-emerald-400/10 border border-emerald-400/30 rounded px-1.5 py-0.5'
                  : 'ml-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400 bg-slate-700/30 border border-slate-600/40 rounded px-1.5 py-0.5'
              }
            >
              {info.reachableAtDesignStage ? 'Current' : 'Design only'}
            </span>
            <p className="text-slate-400">{info.description}</p>
          </li>
        ))}
      </ul>

      <SectionTitle icon={<Ruler className="w-4 h-4" />}>
        The fold — {TOTAL_POWERED_JOINTS} powered joints
      </SectionTitle>
      <p className="mt-1 text-xs text-slate-400 leading-relaxed">
        Joint ranges in degrees: {JOINT_RANGES_STATUS} — no file records one
        for any joint; nothing here assumes one.
      </p>
      <ul className="mt-2 space-y-2">
        {JOINT_FOLD_MAP.map((group) => (
          <li key={group.id} className="text-xs leading-relaxed">
            <span className="font-medium text-slate-200">
              {group.label} ×{group.jointCount}
            </span>
            <span className="text-slate-500"> — {group.servoSummary}</span>
            <p className="text-slate-400">{group.motoFormPosition}</p>
          </li>
        ))}
      </ul>

      <SectionTitle icon={<Lock className="w-4 h-4" />}>
        Lock groups — {LOCK_GROUPS.length}
      </SectionTitle>
      <p className="mt-1 text-xs text-slate-400 leading-relaxed">
        {LOCK_DOCTRINE}
      </p>
      <ul className="mt-2 space-y-2.5">
        {LOCK_GROUPS.map((group) => (
          <LockRow key={group.id} group={group} />
        ))}
      </ul>
      <p className="mt-2 text-xs text-red-300/90 leading-relaxed">
        {STEERING_LOCK.note}
      </p>

      <SectionTitle icon={<ListChecks className="w-4 h-4" />}>
        Evolution sequence — the fold, {TRANSFORMATION_SEQUENCE.length}{' '}
        steps, gated
      </SectionTitle>
      <ul className="mt-2 space-y-1">
        {TRANSFORMATION_PRECONDITIONS.map((line) => (
          <li key={line} className="text-xs text-slate-400 leading-relaxed">
            • {line}
          </li>
        ))}
      </ul>
      <ol className="mt-2 space-y-2.5">
        {TRANSFORMATION_SEQUENCE.map((step) => (
          <li key={step.step} className="flex gap-2">
            <span className="shrink-0 font-mono text-[11px] font-semibold text-slate-300 bg-slate-800 border border-slate-700/60 rounded px-1.5 py-0.5 h-fit">
              {step.step}
            </span>
            <div className="min-w-0">
              <span className="text-xs font-medium text-slate-200">
                {step.title}
              </span>
              <p className="text-xs text-slate-400 leading-relaxed">
                {step.action}
              </p>
              <p className="text-xs text-slate-500 leading-relaxed">
                {step.gate}
              </p>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-xs text-slate-500 leading-relaxed">
        Reference only — this panel runs no step. Chain line: {CHAIN_LINE.layout}{' '}
        Chain side: {CHAIN_LINE.chainSide.replace('_', ' ')}. {CHAIN_LINE.formula}
      </p>

      <SectionTitle icon={<Shield className="w-4 h-4" />}>
        Load rule — {MAX_LOAD_LB} lb maximum
      </SectionTitle>
      <p className="mt-2 text-xs text-slate-400 leading-relaxed">
        {LOAD_RATING_SOURCE} Rider design top {LOAD_FIGURES.riderTopLb} lb ·
        Rex ≈{LOAD_FIGURES.rexEstimateLb.low}–{LOAD_FIGURES.rexEstimateLb.high}{' '}
        lb ({LOAD_FIGURES.rexEstimateLb.status}) · combined worst case ~
        {LOAD_FIGURES.combinedWorstCaseLb.low}–
        {LOAD_FIGURES.combinedWorstCaseLb.high} lb · margin ~
        {LOAD_FIGURES.marginLb} lb. {LOAD_FIGURES.note}
      </p>
      <p className="mt-1 text-xs text-slate-500 leading-relaxed">
        Load path: {RIDER_LOAD_PATH}
      </p>

      <SectionTitle icon={<Bike className="w-4 h-4" />}>
        Street kit — already in inventory
      </SectionTitle>
      <ul className="mt-2 space-y-2">
        {STREET_KIT.map((item) => (
          <li key={item.id} className="text-xs leading-relaxed">
            <span className="font-medium text-slate-200">{item.label}</span>
            <span className="text-slate-500"> — {item.registerRef}</span>
            <p className="text-slate-400">{item.role}</p>
            <p className="text-slate-500">{item.status}</p>
          </li>
        ))}
      </ul>
      <p className="mt-1 text-xs text-slate-500 leading-relaxed">
        {STREET_KIT_NOTE}
      </p>

      <SectionTitle icon={<Cable className="w-4 h-4" />}>
        Harnesses — keep intact, never power-merged
      </SectionTitle>
      <p className="mt-2 text-xs text-slate-400 leading-relaxed">
        {SKERI_HARNESS_STATE}
      </p>
      <ol className="mt-2 space-y-1">
        {SKERI_HARNESS_RULES.map((rule, i) => (
          <li key={rule} className="text-xs text-slate-400 leading-relaxed">
            {i + 1}. {rule}
          </li>
        ))}
      </ol>
      <ul className="mt-2 space-y-2">
        {VOLTAGE_DOMAINS.map((domain) => (
          <li key={domain.id} className="text-xs leading-relaxed">
            <span className="font-medium text-slate-200">{domain.label}</span>
            <p className="text-slate-400">{domain.members}</p>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-slate-400 leading-relaxed">
        {HARNESS_FUSION_RULE.rule}
      </p>
      <ul className="mt-1 space-y-1">
        {HARNESS_FUSION_RULE.bridges.map((bridge) => (
          <li key={bridge} className="text-xs text-slate-400 leading-relaxed">
            • {bridge}
          </li>
        ))}
      </ul>
      <p className="mt-1 text-xs text-slate-500 leading-relaxed">
        {HARNESS_STOCK_DISTINCTION}
      </p>

      <SectionTitle icon={<Ruler className="w-4 h-4" />}>
        Forks and wheels
      </SectionTitle>
      <div className="mt-2 space-y-2 text-xs leading-relaxed">
        <p className="text-slate-400">
          <span className="font-medium text-slate-200">
            {FORK_FACTS.neckFork.label}.
          </span>{' '}
          {FORK_FACTS.neckFork.facts} Head tube (bare) ≈
          {FORK_FACTS.neckFork.measurements.headTubeBareIn.split(' ')[0]} in;
          total fork ≈23 in; steerer diameter and blade length still owed at
          the bench.
        </p>
        <p className="text-slate-400">
          <span className="font-medium text-slate-200">
            {FORK_FACTS.roadFork.label}.
          </span>{' '}
          {FORK_FACTS.roadFork.facts}
        </p>
        <p className="text-slate-400">
          <span className="font-medium text-slate-200">
            {FORK_FACTS.mx49.label}.
          </span>{' '}
          {FORK_FACTS.mx49.facts}
        </p>
        <p className="text-slate-400">
          Wheels: {WHEEL_RULES.frontWheelIn} in front / {WHEEL_RULES.rearWheelIn}{' '}
          in rear. {WHEEL_RULES.legRule} Compensation{' '}
          {WHEEL_RULES.compensationIn}. {WHEEL_RULES.compensationLocation}
        </p>
      </div>

      <div className="mt-5 rounded-lg border border-slate-700/40 bg-slate-800/40 p-3">
        <ul className="space-y-1">
          {STAGE_TWO_STANDING_NOTES.map((note) => (
            <li key={note} className="text-[11px] text-slate-500 leading-relaxed">
              • {note}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[11px] text-slate-500 leading-relaxed">
          Capability on record: {TRANSFORMATION_CAPABILITY}. Simulation —
          design knowledge only; no hardware link, no execution path.
        </p>
      </div>
    </div>
  );
}

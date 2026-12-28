import { useEffect, useRef, useState } from 'react';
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
  SIM_ANIM_STEP_MS,
  simAnimAdvance,
  simAnimDisplayState,
  simAnimPose,
  simReset,
  simResetPlayback,
  simResetToBeforeStep,
  simRunAllPlayback,
  simSmoothFrameAt,
  simSmoothPose,
  simSmoothRun,
  simSpinAvailable,
  simSpinNext,
  simTurntableAvailable,
  SIM_SPIN_LABELS,
  simStepBack,
  simStepForward,
  simVisualState,
  simulationReport,
  type EvolveSimulationState,
  type SimAnimPose,
  type SimSmoothRun,
  type SimSpinView,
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
// Telemetry visual (Flip, Dec 26, 2026; animated + turntable, Dec 26) —
// a side-view schematic of the design record that folds as the
// simulation steps apply, with the telemetry strip under it. The figure
// ANIMATES between the model's poses: progress comes from
// simAnimAdvance (one step at a time, in sequence order), the pose from
// simAnimPose, and the telemetry strip renders simAnimDisplayState —
// the step the figure is currently showing. The simulation state stays
// the source of truth; the animation only interpolates the display and
// always settles exactly on the true state. A turntable offers drawn
// front / back / other-side views of the CURRENT state at every step,
// rendered from the same pose — schematics, not a 3D model — and the
// chosen view is kept while the steps change. Labeled SIMULATION;
// nothing here is live telemetry.
// ---------------------------------------------------------------------------

function SideFigure({
  pose,
  mirror,
}: {
  pose: SimAnimPose;
  mirror?: boolean;
}) {
  const op = (v: number) => ({
    opacity: Math.min(1, Math.max(0, v)),
  });
  const shapes = (
    <>
      {/* ground */}
      <line x1="16" y1="186" x2="324" y2="186" stroke="#475569" strokeWidth="2" />

      {/* pillars — down between Step 0 and Step 9, stowed otherwise */}
      <g style={op(pose.pillarsDown)}>
        <line x1="156" y1="122" x2="140" y2="184" stroke="#94a3b8" strokeWidth="4" strokeLinecap="round" />
        <line x1="180" y1="122" x2="196" y2="184" stroke="#94a3b8" strokeWidth="4" strokeLinecap="round" />
        <line x1="131" y1="184" x2="149" y2="184" stroke="#94a3b8" strokeWidth="3" strokeLinecap="round" />
        <line x1="187" y1="184" x2="205" y2="184" stroke="#94a3b8" strokeWidth="3" strokeLinecap="round" />
      </g>
      <g style={op(1 - pose.pillarsDown)}>
        <rect x="148" y="128" width="40" height="4" rx="2" fill="#475569" />
      </g>

      {/* rear mount + 12 in rear wheel (Step 6) */}
      <g style={op(pose.rear)}>
        <line x1="156" y1="121" x2="88" y2="162" stroke="#94a3b8" strokeWidth="4" strokeLinecap="round" />
        <circle cx="88" cy="162" r="24" fill="none" stroke="#e2e8f0" strokeWidth="5" />
        <circle cx="88" cy="162" r="5" fill="#94a3b8" />
        {!mirror && (
          <text x="88" y="205" textAnchor="middle" fontSize="9" fill="#94a3b8">
            12 in — rear
          </text>
        )}
      </g>

      {/* drive check ring (Step 9) */}
      <g style={op(pose.drive)}>
        <circle cx="88" cy="162" r="32" fill="none" stroke="#34d399" strokeWidth="2" strokeDasharray="4 5" />
        <polyline points="72,118 82,128 98,110" fill="none" stroke="#34d399" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </g>

      {/* legs — standing, then folded to the peg line (Step 3) */}
      <g style={op(1 - pose.legsFold)}>
        <polyline points="170,124 172,150 172,178 184,178" fill="none" stroke="#e2e8f0" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <g style={op(pose.legsFold)}>
        <polyline points="164,124 142,131 163,140" fill="none" stroke="#e2e8f0" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      </g>

      {/* pelvis — the fixed pivot block */}
      <rect x="154" y="107" width="28" height="17" rx="2" fill="#334155" stroke="#94a3b8" strokeWidth="1.5" />

      {/* chain line (Step 7) */}
      <g style={op(pose.chain)}>
        <line x1="168" y1="117" x2="88" y2="156" stroke="#94a3b8" strokeWidth="2.5" />
        <line x1="168" y1="131" x2="88" y2="168" stroke="#94a3b8" strokeWidth="2.5" />
        <circle cx="168" cy="124" r="8" fill="none" stroke="#e2e8f0" strokeWidth="2.5" />
        <circle cx="88" cy="162" r="6" fill="none" stroke="#e2e8f0" strokeWidth="2.5" />
      </g>

      {/* pedals — item 86 crank set, forward of the seat and low
          (Step 5, with the front end; Flip's feet-forward ruling).
          Linked into the front-leg strut line so it reads as part of
          the structure. Stowed with the front-end assembly in biped
          form — nothing extra shows on the standing figure. */}
      <g style={op(pose.pedals)}>
        <line x1="196" y1="132" x2="207" y2="143" stroke="#94a3b8" strokeWidth="3" strokeLinecap="round" />
        <circle cx="207" cy="143" r="9" fill="none" stroke="#e2e8f0" strokeWidth="2.5" />
        <line x1="195" y1="135" x2="219" y2="151" stroke="#e2e8f0" strokeWidth="3" strokeLinecap="round" />
        <line x1="188" y1="135" x2="201" y2="135" stroke="#e2e8f0" strokeWidth="3.5" strokeLinecap="round" />
        <line x1="213" y1="151" x2="226" y2="151" stroke="#e2e8f0" strokeWidth="3.5" strokeLinecap="round" />
        {!mirror && (
          <text x="207" y="170" textAnchor="middle" fontSize="8.5" fill="#94a3b8">
            pedals — item 86
          </text>
        )}
      </g>

      {/* seat (Step 8) — the SKERI seat, Flip's riding seat. Under
          A8 (Dec 27, 2026) it is BUILT INTO HIS BACK: in biped form it
          rides flat against his back (drawn on the back inside the
          tipping group below); at Step 8 the integrated seat/torso
          lock is verified and the seat reads on the top line. Its
          lock engagement carries the clearance gate (no rubbing, no
          tearing). */}
      <g style={op(pose.seat)}>
        <polygon points="116,99 168,99 171,110 120,110" fill="#334155" stroke="#e2e8f0" strokeWidth="1.5" />
        {!mirror && (
          <text x="142" y="93" textAnchor="middle" fontSize="8.5" fill="#94a3b8">
            seat — SKERI
          </text>
        )}
      </g>

      {/* fairings — the SKERI fairings go back onto the unit for
          Stage Two (Flip, Dec 26, 2026): the completed moto form
          wears them — the dressed bike look, and body protection in
          this form. In biped form they are carried shell parts and
          the standing figure wears none of them, so they render only
          as the run completes (pose.fairings, Step 9). */}
      <g style={op(pose.fairings)}>
        <polygon points="226,98 258,112 274,152 254,162 240,128 228,116" fill="#1e293b" stroke="#94a3b8" strokeWidth="1.5" />
        <polygon points="56,148 88,134 130,138 126,152 64,158" fill="#1e293b" stroke="#94a3b8" strokeWidth="1.5" />
        {!mirror && (
          <text x="238" y="88" fontSize="8.5" fill="#94a3b8">
            fairings — SKERI
          </text>
        )}
      </g>

      {/* tipping group — torso, head, arm; tips forward at Step 4.
          The tip is a CSS transform driven by the animation progress
          (transform-box: view-box pins the origin to the pelvis pivot
          in viewBox units), so the fold is a visible swing, not a
          discrete swap. */}
      <g
        style={{
          transform:
            'rotate(' + pose.torsoTipDeg.toFixed(2) + 'deg)',
          transformOrigin: '168px 116px',
          transformBox: 'view-box',
        }}
      >
        <rect x="155" y="58" width="26" height="52" rx="3" fill="#1e293b" stroke="#e2e8f0" strokeWidth="2" />
        <line x1="155" y1="84" x2="181" y2="84" stroke="#475569" strokeWidth="1.5" />
        {/* seat carried on his back (A8) — flat against the back,
            parallel, attached at the top only; it is his protective
            back pad in this form. It tips WITH the torso (it is built
            into his back) and cross-fades out as Step 8 verifies the
            integrated lock and the top-line seat reads in. */}
        <g style={op(1 - pose.seat)}>
          <rect x="147" y="60" width="6" height="48" rx="2" fill="#334155" stroke="#e2e8f0" strokeWidth="1.5" />
          {!mirror && (
            <text x="143" y="56" textAnchor="end" fontSize="8.5" fill="#94a3b8">
              seat — on his back
            </text>
          )}
        </g>
        <g style={op(1 - pose.headTuck)}>
          <rect x="157" y="27" width="22" height="27" rx="4" fill="#0f172a" stroke="#e2e8f0" strokeWidth="2" />
          <line x1="163" y1="42" x2="173" y2="42" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" />
        </g>
        <g style={op(pose.headTuck)}>
          <rect x="152" y="41" width="30" height="15" rx="4" fill="#0f172a" stroke="#e2e8f0" strokeWidth="2" />
        </g>
        <g style={op(pose.armsHang)}>
          <polyline points="180,66 187,88 185,107" fill="none" stroke="#e2e8f0" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
        </g>
        <g style={op(pose.armsFold)}>
          <polyline points="180,66 167,84 171,103" fill="none" stroke="#e2e8f0" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      </g>

      {/* front end — fork + 14 in front wheel (Step 5) */}
      <g style={op(pose.front)}>
        <line x1="178" y1="121" x2="266" y2="158" stroke="#94a3b8" strokeWidth="3" />
        <line x1="234" y1="106" x2="266" y2="158" stroke="#e2e8f0" strokeWidth="4" strokeLinecap="round" />
        <line x1="243" y1="115" x2="266" y2="158" stroke="#e2e8f0" strokeWidth="4" strokeLinecap="round" />
        <circle cx="266" cy="158" r="28" fill="none" stroke="#e2e8f0" strokeWidth="5" />
        <circle cx="266" cy="158" r="5" fill="#94a3b8" />
        {!mirror && (
          <text x="266" y="205" textAnchor="middle" fontSize="9" fill="#94a3b8">
            14 in — front
          </text>
        )}
      </g>

      {/* the bars — the forearms themselves, forward on the one
          steering line (arms, fork, front leg) once the front end
          deploys (Step 5). There is no separate handlebar. The item 95
          mirror rides on the arm. */}
      <g style={op(pose.armsBar)}>
        <polyline points="218,128 233,122 247,117" fill="none" stroke="#e2e8f0" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="247" cy="117" r="3.5" fill="#e2e8f0" />
        <line x1="234" y1="121" x2="237" y2="104" stroke="#94a3b8" strokeWidth="2.5" strokeLinecap="round" />
        <ellipse cx="238" cy="99" rx="5" ry="7" fill="#991b1b" stroke="#fca5a5" strokeWidth="1.5" />
        {!mirror && (
          <text x="254" y="96" fontSize="8.5" fill="#94a3b8">
            mirror — item 95
          </text>
        )}
        {!mirror && (
          <text x="254" y="124" fontSize="8.5" fill="#94a3b8">
            arms = the bars
          </text>
        )}
      </g>
    </>
  );
  return (
    <svg
      viewBox="0 0 340 210"
      className="mt-2 w-full"
      role="img"
      aria-label={
        mirror
          ? 'Evolve simulation schematic — side view, other side'
          : 'Evolve simulation schematic — side view'
      }
    >
      {mirror ? (
        <g transform="translate(340 0) scale(-1 1)">{shapes}</g>
      ) : (
        shapes
      )}
    </svg>
  );
}

// Turntable front view — drawn from the design record (blueprint
// package, Dec 26, 2026), rendered for the CURRENT state from the
// same pose the side view uses, so it can be watched at every step
// (Flip's turntable-at-every-state ruling, Dec 26, 2026). At rest it
// is the biped's front: the red front plate with the phone dock
// window centered and the fingerprint in the middle, the head above
// it, arms at the sides, legs standing. Each step's change shows as
// far as the pose carries it — arms fold (Step 1), head tucks
// (Step 2), legs fold (Step 3), the torso tips toward the viewer
// (Step 4, drawn as a foreshortening squash), the fork and 14 in
// front wheel deploy (Step 5) with the forearms out as the bars, an
// item 95 mirror on each arm, and the item 86 pedals low at the
// center, forward of the seat. At the finished form this is the moto
// front the record draws. Schematic only — not a 3D model.
function MotoFrontView({ pose }: { pose: SimAnimPose }) {
  const op = (v: number) => ({
    opacity: Math.min(1, Math.max(0, v)),
  });
  const tip = pose.torsoTipDeg / 90;
  return (
    <svg
      viewBox="0 0 340 210"
      className="mt-2 w-full"
      role="img"
      aria-label="Evolve turntable — front view of the current state, schematic"
    >
      <line x1="16" y1="186" x2="324" y2="186" stroke="#475569" strokeWidth="2" />

      {/* seat — from the front it peeks behind the steering head (Step 8) */}
      <g style={op(pose.seat)}>
        <rect x="144" y="48" width="52" height="6" rx="2" fill="#334155" stroke="#94a3b8" strokeWidth="1" />
      </g>

      {/* fairings — worn on the completed form (Step 9): front
          fairing panels flanking the wheel, the dressed Stage Two
          look from the front, and body protection in this form. */}
      <g style={op(pose.fairings)}>
        <polygon points="118,108 148,118 146,176 122,178" fill="#1e293b" stroke="#94a3b8" strokeWidth="1.5" />
        <polygon points="222,108 192,118 194,176 218,178" fill="#1e293b" stroke="#94a3b8" strokeWidth="1.5" />
        <text x="170" y="34" textAnchor="middle" fontSize="8.5" fill="#94a3b8">
          fairings — SKERI
        </text>
      </g>

      {/* legs — standing, then folded up (Step 3) */}
      <g style={op(1 - pose.legsFold)}>
        <polyline points="156,122 154,182" fill="none" stroke="#e2e8f0" strokeWidth="7" strokeLinecap="round" />
        <polyline points="184,122 186,182" fill="none" stroke="#e2e8f0" strokeWidth="7" strokeLinecap="round" />
        <line x1="145" y1="184" x2="163" y2="184" stroke="#e2e8f0" strokeWidth="3.5" strokeLinecap="round" />
        <line x1="177" y1="184" x2="195" y2="184" stroke="#e2e8f0" strokeWidth="3.5" strokeLinecap="round" />
      </g>
      <g style={op(pose.legsFold)}>
        <polyline points="156,122 140,140 158,148" fill="none" stroke="#e2e8f0" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
        <polyline points="184,122 200,140 182,148" fill="none" stroke="#e2e8f0" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      </g>

      {/* pillars — down between Step 0 and Step 9 */}
      <g style={op(pose.pillarsDown)}>
        <line x1="148" y1="120" x2="128" y2="184" stroke="#94a3b8" strokeWidth="4" strokeLinecap="round" />
        <line x1="192" y1="120" x2="212" y2="184" stroke="#94a3b8" strokeWidth="4" strokeLinecap="round" />
      </g>

      {/* front wheel + fork (Step 5) */}
      <g style={op(pose.front)}>
        <circle cx="170" cy="158" r="28" fill="none" stroke="#e2e8f0" strokeWidth="5" />
        <circle cx="170" cy="158" r="5" fill="#94a3b8" />
        <line x1="163" y1="134" x2="156" y2="94" stroke="#e2e8f0" strokeWidth="4" strokeLinecap="round" />
        <line x1="177" y1="134" x2="184" y2="94" stroke="#e2e8f0" strokeWidth="4" strokeLinecap="round" />
        <text x="170" y="205" textAnchor="middle" fontSize="9" fill="#94a3b8">
          14 in — front
        </text>
      </g>

      {/* pedals — item 86 crank set, low at center behind the wheel */}
      <g style={op(pose.pedals)}>
        <line x1="170" y1="150" x2="157" y2="159" stroke="#94a3b8" strokeWidth="3" strokeLinecap="round" />
        <line x1="170" y1="150" x2="183" y2="141" stroke="#94a3b8" strokeWidth="3" strokeLinecap="round" />
        <line x1="150" y1="159" x2="163" y2="159" stroke="#94a3b8" strokeWidth="3.5" strokeLinecap="round" />
        <line x1="177" y1="141" x2="190" y2="141" stroke="#94a3b8" strokeWidth="3.5" strokeLinecap="round" />
        <circle cx="170" cy="150" r="8" fill="none" stroke="#94a3b8" strokeWidth="2.5" />
        <text x="200" y="170" fontSize="8.5" fill="#94a3b8">
          pedals — item 86
        </text>
      </g>

      {/* torso group — red front plate, head, hanging/folded arms.
          The Step 4 tip pitches the torso toward the front viewer;
          in a flat front elevation that reads as foreshortening, so
          the group squashes vertically toward the pelvis pivot as
          the tip angle grows. */}
      <g
        style={{
          transform:
            'scale(1, ' + (1 - 0.42 * tip).toFixed(3) + ')',
          transformOrigin: '170px 124px',
          transformBox: 'view-box',
        }}
      >
        {/* head — up, then tucked (Step 2) */}
        <g style={op(1 - pose.headTuck)}>
          <rect x="157" y="29" width="26" height="27" rx="4" fill="#0f172a" stroke="#e2e8f0" strokeWidth="2" />
          <line x1="163" y1="43" x2="177" y2="43" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" />
        </g>
        <g style={op(pose.headTuck)}>
          <rect x="151" y="42" width="38" height="15" rx="4" fill="#0f172a" stroke="#e2e8f0" strokeWidth="2" />
        </g>
        {/* arms hanging at the sides (rest) */}
        <g style={op(pose.armsHang)}>
          <polyline points="134,68 129,106" fill="none" stroke="#e2e8f0" strokeWidth="6" strokeLinecap="round" />
          <polyline points="206,68 211,106" fill="none" stroke="#e2e8f0" strokeWidth="6" strokeLinecap="round" />
        </g>
        {/* the red front plate — phone dock window centered,
            fingerprint in the middle (blueprint record) */}
        <rect x="136" y="60" width="68" height="62" rx="4" fill="#991b1b" stroke="#e2e8f0" strokeWidth="2" />
        <rect x="155" y="68" width="30" height="34" rx="3" fill="#0f172a" stroke="#94a3b8" strokeWidth="1.5" />
        <line x1="163" y1="86" x2="177" y2="86" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" />
        <circle cx="170" cy="112" r="5.5" fill="none" stroke="#fecaca" strokeWidth="1.5" />
        <circle cx="170" cy="112" r="2.5" fill="none" stroke="#fecaca" strokeWidth="1" />
        {/* arms folded across the plate (Step 1) */}
        <g style={op(pose.armsFold)}>
          <polyline points="140,74 198,102" fill="none" stroke="#e2e8f0" strokeWidth="5" strokeLinecap="round" />
          <polyline points="200,74 142,102" fill="none" stroke="#e2e8f0" strokeWidth="5" strokeLinecap="round" />
        </g>
      </g>
      <g style={op(1 - tip)}>
        <text x="170" y="18" textAnchor="middle" fontSize="8.5" fill="#94a3b8">
          front plate — phone dock + fingerprint
        </text>
      </g>

      {/* the bars — forearms out to the grips, mirrors on the arms (Step 5) */}
      <g style={op(pose.armsBar)}>
        <polyline points="158,97 126,104 102,110" fill="none" stroke="#e2e8f0" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
        <polyline points="182,97 214,104 238,110" fill="none" stroke="#e2e8f0" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
        <line x1="100" y1="103" x2="100" y2="117" stroke="#e2e8f0" strokeWidth="4" strokeLinecap="round" />
        <line x1="240" y1="103" x2="240" y2="117" stroke="#e2e8f0" strokeWidth="4" strokeLinecap="round" />
        <line x1="114" y1="105" x2="108" y2="87" stroke="#94a3b8" strokeWidth="2.5" strokeLinecap="round" />
        <ellipse cx="106" cy="82" rx="6" ry="8" fill="#991b1b" stroke="#fca5a5" strokeWidth="1.5" />
        <line x1="226" y1="105" x2="232" y2="87" stroke="#94a3b8" strokeWidth="2.5" strokeLinecap="round" />
        <ellipse cx="234" cy="82" rx="6" ry="8" fill="#991b1b" stroke="#fca5a5" strokeWidth="1.5" />
        <text x="36" y="78" fontSize="8.5" fill="#94a3b8">
          mirror — item 95
        </text>
        <text x="30" y="134" fontSize="8.5" fill="#94a3b8">
          forearms = the bars
        </text>
      </g>
    </svg>
  );
}

// Turntable back view — drawn from the design record, rendered for
// the CURRENT state from the same pose the side view uses (Flip's
// turntable-at-every-state ruling, Dec 26, 2026). At every state the
// back is dominated by the black back structure — 21 in wide, the
// widest surface on the unit. What changes with the steps, as far as
// the pose carries it: pillars (Steps 0/9), the head above the panel
// until it tucks (Step 2), legs standing then folded (Step 3), the
// torso tip as the same foreshortening squash the front view uses
// (Step 4), the SKERI taillight with the street kit (Step 5), the
// 12 in rear wheel (Step 6), the chain run (Step 7), the seat
// (Step 8). The folded arms and the bars are on the chest/front —
// from directly behind they are behind the back structure, so this
// view honestly does not draw them. Schematic only.
function MotoBackView({ pose }: { pose: SimAnimPose }) {
  const op = (v: number) => ({
    opacity: Math.min(1, Math.max(0, v)),
  });
  const tip = pose.torsoTipDeg / 90;
  return (
    <svg
      viewBox="0 0 340 210"
      className="mt-2 w-full"
      role="img"
      aria-label="Evolve turntable — back view of the current state, schematic"
    >
      <line x1="16" y1="186" x2="324" y2="186" stroke="#475569" strokeWidth="2" />
      <text x="170" y="14" textAnchor="middle" fontSize="9" fill="#94a3b8">
        black back structure — 21 in
      </text>

      {/* legs — standing, then folded up (Step 3) */}
      <g style={op(1 - pose.legsFold)}>
        <polyline points="156,122 154,182" fill="none" stroke="#e2e8f0" strokeWidth="7" strokeLinecap="round" />
        <polyline points="184,122 186,182" fill="none" stroke="#e2e8f0" strokeWidth="7" strokeLinecap="round" />
        <line x1="145" y1="184" x2="163" y2="184" stroke="#e2e8f0" strokeWidth="3.5" strokeLinecap="round" />
        <line x1="177" y1="184" x2="195" y2="184" stroke="#e2e8f0" strokeWidth="3.5" strokeLinecap="round" />
      </g>
      <g style={op(pose.legsFold)}>
        <polyline points="156,122 140,140 158,148" fill="none" stroke="#e2e8f0" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
        <polyline points="184,122 200,140 182,148" fill="none" stroke="#e2e8f0" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      </g>

      {/* pillars — down between Step 0 and Step 9 */}
      <g style={op(pose.pillarsDown)}>
        <line x1="148" y1="120" x2="128" y2="184" stroke="#94a3b8" strokeWidth="4" strokeLinecap="round" />
        <line x1="192" y1="120" x2="212" y2="184" stroke="#94a3b8" strokeWidth="4" strokeLinecap="round" />
      </g>

      {/* rear wheel — 12 in (Step 6) */}
      <g style={op(pose.rear)}>
        <circle cx="170" cy="162" r="24" fill="none" stroke="#e2e8f0" strokeWidth="5" />
        <circle cx="170" cy="162" r="5" fill="#94a3b8" />
        <text x="170" y="205" textAnchor="middle" fontSize="9" fill="#94a3b8">
          12 in — rear
        </text>
      </g>

      {/* chain run to the rear hub (Step 7) */}
      <g style={op(pose.chain)}>
        <line x1="188" y1="116" x2="188" y2="154" stroke="#94a3b8" strokeWidth="2.5" />
        <circle cx="188" cy="162" r="6" fill="none" stroke="#e2e8f0" strokeWidth="2.5" />
      </g>

      {/* seat carried flat on his back (A8) — from behind, the seat
          IS the back panel in biped form: flat, parallel, attached
          at the top only, his protective back pad. It cross-fades
          out as Step 8 verifies the integrated lock. */}
      <g style={op(1 - pose.seat)}>
        <polygon points="142,62 198,62 200,100 140,100" fill="#334155" stroke="#e2e8f0" strokeWidth="1.5" />
        <text x="170" y="56" textAnchor="middle" fontSize="8.5" fill="#94a3b8">
          seat — flat on his back
        </text>
      </g>

      {/* seat (Step 8) */}
      <g style={op(pose.seat)}>
        <polygon points="138,102 202,102 206,114 134,114" fill="#334155" stroke="#e2e8f0" strokeWidth="1.5" />
      </g>

      {/* fairings — worn on the completed form (Step 9): rear
          fairing panels flanking the rear wheel, protection for the
          unit in Stage Two form, seen from behind. */}
      <g style={op(pose.fairings)}>
        <polygon points="98,118 142,128 140,180 104,180" fill="#1e293b" stroke="#94a3b8" strokeWidth="1.5" />
        <polygon points="242,118 198,128 200,180 236,180" fill="#1e293b" stroke="#94a3b8" strokeWidth="1.5" />
        <text x="170" y="200" textAnchor="middle" fontSize="8.5" fill="#94a3b8">
          fairings — SKERI
        </text>
      </g>

      {/* SKERI taillight — rides again in the street kit (Step 5) */}
      <g style={op(pose.front)}>
        <rect x="160" y="118" width="20" height="5" rx="2" fill="#ef4444" />
        <text x="188" y="124" fontSize="8.5" fill="#94a3b8">
          taillight — SKERI
        </text>
      </g>

      {/* torso group — the back structure, the head above it, the
          arms at its sides; squashes with the Step 4 tip exactly as
          the front view does (one pose, every view). */}
      <g
        style={{
          transform:
            'scale(1, ' + (1 - 0.42 * tip).toFixed(3) + ')',
          transformOrigin: '170px 124px',
          transformBox: 'view-box',
        }}
      >
        {/* head from behind — up, then tucked (Step 2) */}
        <g style={op(1 - pose.headTuck)}>
          <rect x="157" y="16" width="26" height="24" rx="4" fill="#0f172a" stroke="#e2e8f0" strokeWidth="2" />
        </g>
        <g style={op(pose.headTuck)}>
          <rect x="151" y="30" width="38" height="13" rx="4" fill="#0f172a" stroke="#e2e8f0" strokeWidth="2" />
        </g>
        {/* black back structure — 21 in wide (shell stock) */}
        <rect x="78" y="44" width="184" height="60" rx="4" fill="#111827" stroke="#94a3b8" strokeWidth="2" />
        <line x1="178" y1="54" x2="208" y2="94" stroke="#334155" strokeWidth="3" />
        <line x1="200" y1="54" x2="230" y2="94" stroke="#334155" strokeWidth="3" />
        <line x1="222" y1="54" x2="252" y2="94" stroke="#334155" strokeWidth="3" />
        {/* arms hanging at the structure's sides (rest) — at Step 1
            they fold onto the chest, out of this view's sight */}
        <g style={op(pose.armsHang)}>
          <polyline points="74,54 68,94" fill="none" stroke="#e2e8f0" strokeWidth="6" strokeLinecap="round" />
          <polyline points="266,54 272,94" fill="none" stroke="#e2e8f0" strokeWidth="6" strokeLinecap="round" />
        </g>
      </g>
    </svg>
  );
}

function EvolveVisual({
  sim,
  smoothProgress,
  onResetStep,
}: {
  sim: EvolveSimulationState;
  smoothProgress: number[] | null;
  onResetStep: (stepNo: number) => void;
}) {
  // Animation — display progress between the model's poses. The true
  // state (sim) is the target; the rAF loop below advances the display
  // toward it one step at a time and settles exactly on it. Any new
  // true state (a step, a reset, an interruption mid-flight) simply
  // retargets the advance — the model is never overridden.
  const [progress, setProgress] = useState<number[]>(() =>
    TRANSFORMATION_SEQUENCE.map((step) =>
      sim.appliedSteps.includes(step.step) ? 1 : 0,
    ),
  );
  const progressRef = useRef(progress);
  const targetRef = useRef<readonly number[]>(sim.appliedSteps);
  targetRef.current = sim.appliedSteps;

  // Smooth full-sequence play (Flip, Dec 26, 2026): while the parent
  // panel's smooth player is running, it hands down a frame of
  // display progress per animation frame — one continuous sweep
  // through the whole sequence instead of the stepped chase below.
  // The mirror keeps this component's own progress on the same
  // frames, so when the sweep ends (or is interrupted and the
  // override lifts) the display is already sitting on the pose the
  // sweep last showed, and the stepped chase resumes from there.
  useEffect(() => {
    if (smoothProgress === null) return;
    progressRef.current = smoothProgress;
    setProgress(smoothProgress);
  }, [smoothProgress]);

  useEffect(() => {
    if (smoothProgress !== null) return;
    const target = targetRef.current;
    const settledNow = progressRef.current.every(
      (v, i) => v === (i < target.length ? 1 : 0),
    );
    if (settledNow) return;
    let raf = 0;
    let last: number | null = null;
    const tick = (ts: number) => {
      if (last === null) last = ts;
      const dt = Math.min(100, ts - last);
      last = ts;
      const adv = simAnimAdvance(
        progressRef.current,
        targetRef.current,
        dt,
      );
      if (
        adv.progress.some((v, i) => v !== progressRef.current[i])
      ) {
        progressRef.current = adv.progress;
        setProgress(adv.progress);
      }
      if (!adv.done) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [sim, smoothProgress]);

  // While a smooth sweep is playing, the pose comes from the sweep's
  // own frames (simSmoothPose — the run's single easing lives in the
  // sweep, not inside each step); otherwise the stepped pose, exactly
  // as before. Telemetry follows whichever progress is on screen,
  // through the same display-state derivation.
  const pose =
    smoothProgress !== null
      ? simSmoothPose(smoothProgress)
      : simAnimPose(progress);
  const v = simVisualState(
    simAnimDisplayState(
      sim,
      smoothProgress !== null ? smoothProgress : progress,
    ),
  );

  // Turntable — drawn views of the CURRENT state, at every state
  // (Flip's ruling, Dec 26, 2026). Availability is the model's own
  // answer — simTurntableAvailable, true at every applied-steps
  // state — and never the animation's private progress: the first
  // build also required the figure to have "settled," a
  // display-internal flag that left the Spin buttons locked at the
  // completed form after an instant full run. The chosen view is
  // kept while the steps change: stepping forward, back, or
  // resetting re-renders the new state in the view Flip picked, and
  // a full run can be watched from a turned view. simSpinAvailable
  // still names the completed form, for the caption below.
  const [spinView, setSpinView] = useState<SimSpinView>('side');
  const [spinning, setSpinning] = useState(false);
  const spinOk = simSpinAvailable(sim);
  const canSpin = simTurntableAvailable(sim);
  useEffect(() => {
    if (!spinning || !canSpin) return;
    const id = setInterval(
      () => setSpinView((view) => simSpinNext(view)),
      1600,
    );
    return () => clearInterval(id);
  }, [spinning, canSpin]);
  const view: SimSpinView = spinView;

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
        place as the steps apply, animated: the figure moves through
        each step, one piece at a time, and the telemetry below follows
        the step being shown. At any point — standing, mid-fold, or
        finished — the turntable turns it through drawn front, back
        and other-side views of that same state, and the view you pick
        stays picked while the steps change. Play full sequence runs
        the whole thing the other way: one smooth sweep, like a video,
        the figure flowing through every step at once — and the same
        sweep in reverse unwinds it. It renders the simulation
        state only: not the body, not live telemetry, not a 3D model.
      </p>

      {view === 'front' ? (
        <MotoFrontView pose={pose} />
      ) : view === 'back' ? (
        <MotoBackView pose={pose} />
      ) : (
        <SideFigure pose={pose} mirror={view === 'other-side'} />
      )}

      {/* Turntable controls — drawn views of the current state, at every state. */}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
          Turntable — drawn views, not a 3D model
        </span>
        <button
          type="button"
          onClick={() => setSpinning((s) => !s)}
          disabled={!canSpin}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-100 bg-slate-700/60 hover:bg-slate-700 border border-slate-600/60 rounded-lg px-3 py-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Play className="w-3.5 h-3.5" />
          {spinning ? 'Stop spin' : 'Spin'}
        </button>
        <button
          type="button"
          onClick={() => {
            setSpinning(false);
            setSpinView((viewNow) => simSpinNext(viewNow));
          }}
          disabled={!canSpin}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-100 bg-slate-700/60 hover:bg-slate-700 border border-slate-600/60 rounded-lg px-3 py-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <StepForward className="w-3.5 h-3.5" />
          Next view
        </button>
        <span className="text-xs text-slate-400">
          View: {SIM_SPIN_LABELS[view]}
          {spinOk
            ? ' — the finished moto form'
            : ' — the form as it stands at this step'}
        </span>
      </div>

      {/* Telemetry strip — every value from the model state, following
          the step the figure is showing while it moves. */}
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
          <dt className="text-slate-500 w-24 shrink-0">Clearance</dt>
          <dd className="text-slate-300">
            {v.currentStep
              ? v.currentStep.clearance
              : 'Every step carries a clearance check — the whole transformation, not one part (Flip, Dec 26, 2026).'}
          </dd>
        </div>
        <div className="flex gap-2 flex-wrap">
          <dt className="text-slate-500 w-24 shrink-0">Steering</dt>
          <dd className="text-slate-300">
            {v.frontDeployed
              ? 'The forearms are the bars — one steering line: arms, fork, front leg. Mirrors (item 95) ride on the arms; there is no separate handlebar.'
              : 'Arms at his sides — at Step 5 (Deploy the front end) the forearms become the bars Flip holds.'}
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
            small wheel back; the rear wheel mounts on the rear axle
            between BOTH folded legs (two-sided mount, A1) — no length
            compensation; the mount sits the chassis level by itself.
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
            <li key={step.step} className="text-xs">
              <div className="flex items-center gap-2">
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
              </div>
              <p className="mt-0.5 text-[11px] text-slate-500 leading-relaxed">
                Clearance: {step.clearance}
              </p>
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

  // Smooth full-sequence play (Flip, Dec 26, 2026) — the second run
  // mode, beside the stepped playback below. One continuous sweep
  // through the whole sequence, like a video: the model deals the
  // run's true states (simSmoothRun — the same playback sequences
  // the stepped mode deals), a rAF driver applies each one as the
  // sweep passes its step boundary, and the visual renders the
  // sweep's interpolated frames (simSmoothFrameAt) in whichever
  // turntable view is picked. The model only ever holds a true step
  // state — the last boundary the sweep fully passed — and the sweep
  // ends exactly on the run's end state. Cancelling leaves the model
  // on that settled state, and any other control acts on it from
  // there. The stepped playback is untouched and stays the mode the
  // step controls and the banner EVOLVE use.
  const [smooth, setSmooth] = useState<SimSmoothRun | null>(null);
  const smoothRef = useRef<SimSmoothRun | null>(null);
  const smoothStartRef = useRef(0);
  const smoothAppliedRef = useRef(0);
  const [smoothProgress, setSmoothProgress] = useState<number[] | null>(
    null,
  );
  const cancelSmooth = () => {
    smoothRef.current = null;
    setSmooth(null);
    setSmoothProgress(null);
  };

  // Run playback (Flip's phone-test fix, Dec 26, 2026). A full run
  // and a full unwind no longer replace the state in one jump: the
  // model's playback helpers (simRunAllPlayback / simResetPlayback)
  // deal the run out as the sequence of true states on the way, and
  // this panel applies the first at once and one more per
  // SIM_ANIM_STEP_MS — so position, locks, log, telemetry and figure
  // all walk through the run in sequence and land exactly on the end
  // state (simRunAll's for a run; the zero state for a reset). Any
  // other control press cancels the playback and acts on the state
  // currently shown, which is always a true model state.
  const [playback, setPlayback] = useState<EvolveSimulationState[]>([]);
  const playbackRef = useRef<EvolveSimulationState[]>([]);
  const startPlayback = (states: EvolveSimulationState[]) => {
    cancelSmooth();
    if (states.length === 0) return;
    const [first, ...rest] = states;
    setSim(first);
    playbackRef.current = rest;
    setPlayback(rest);
  };
  const cancelPlayback = () => {
    playbackRef.current = [];
    setPlayback([]);
  };
  const applyNow = (
    fn: (s: EvolveSimulationState) => EvolveSimulationState,
  ) => {
    cancelPlayback();
    cancelSmooth();
    setSim(fn);
  };
  const startSmooth = (direction: 'forward' | 'back') => {
    cancelPlayback();
    cancelSmooth();
    const run = simSmoothRun(sim, direction);
    if (!run) return;
    smoothRef.current = run;
    smoothAppliedRef.current = 0;
    smoothStartRef.current = performance.now();
    setSmooth(run);
    setSmoothProgress(simSmoothFrameAt(run, 0).progress);
  };
  useEffect(() => {
    if (!smooth) return;
    let raf = 0;
    const tick = () => {
      const run = smoothRef.current;
      if (!run) return;
      const frame = simSmoothFrameAt(
        run,
        performance.now() - smoothStartRef.current,
      );
      // The model walks the run's true states as the sweep passes
      // each step boundary — never ahead of the last boundary fully
      // passed (frame.settledCount), never anything but the
      // sequence's own states.
      const target = Math.abs(frame.settledCount - run.fromCount);
      while (smoothAppliedRef.current < target) {
        const next = run.states[smoothAppliedRef.current];
        smoothAppliedRef.current += 1;
        if (next) setSim(next);
      }
      setSmoothProgress(frame.progress);
      if (frame.done) {
        // Land exactly: the run's last state IS the end state
        // (simRunAll's going forward, the zero state coming back),
        // and the final frame's progress is its binary pose. The
        // override stays on that pose until the next control press
        // lifts it — the visual is already settled there.
        setSim(run.states[run.states.length - 1]);
        smoothRef.current = null;
        setSmooth(null);
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [smooth]);
  const smoothDirection: 'forward' | 'back' | null =
    smooth === null
      ? null
      : smooth.toCount > smooth.fromCount
        ? 'forward'
        : 'back';
  const playing = playback.length > 0;
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      const [next, ...rest] = playbackRef.current;
      if (next === undefined) {
        cancelPlayback();
        return;
      }
      playbackRef.current = rest;
      setPlayback(rest);
      setSim(next);
    }, SIM_ANIM_STEP_MS);
    return () => clearInterval(id);
  }, [playing]);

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
            onClick={() => applyNow((s) => simStepForward(s))}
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
            onClick={() => startPlayback(simRunAllPlayback(sim))}
            disabled={nextStep === null}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-100 bg-slate-700/60 hover:bg-slate-700 border border-slate-600/60 rounded-lg px-3 py-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Play className="w-3.5 h-3.5" />
            Run full Evolve (simulation)
          </button>
          <button
            type="button"
            onClick={() => applyNow((s) => simStepBack(s))}
            disabled={sim.appliedSteps.length === 0}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-100 bg-slate-700/60 hover:bg-slate-700 border border-slate-600/60 rounded-lg px-3 py-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <StepBack className="w-3.5 h-3.5" />
            Step back (de-evolve)
          </button>
          <button
            type="button"
            onClick={() => startPlayback(simResetPlayback(sim))}
            disabled={sim.appliedSteps.length === 0}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-100 bg-slate-700/60 hover:bg-slate-700 border border-slate-600/60 rounded-lg px-3 py-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <StepBack className="w-3.5 h-3.5" />
            De-evolve fully (simulation)
          </button>
          <button
            type="button"
            aria-label="Evolve — run full simulation"
            onClick={() => startPlayback(simRunAllPlayback(sim))}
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
            onClick={() => {
              const queue = simResetPlayback(sim);
              if (queue.length > 0) startPlayback(queue);
              else {
                cancelPlayback();
                cancelSmooth();
                setSim(simReset());
              }
            }}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 bg-transparent hover:bg-slate-700/40 border border-slate-600/60 rounded-lg px-3 py-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset simulation
          </button>
          <button
            type="button"
            onClick={() =>
              smoothDirection === 'forward'
                ? cancelSmooth()
                : startSmooth('forward')
            }
            disabled={nextStep === null && smoothDirection === null}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-100 bg-slate-700/60 hover:bg-slate-700 border border-slate-600/60 rounded-lg px-3 py-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Play className="w-3.5 h-3.5" />
            {smoothDirection === 'forward'
              ? 'Stop smooth play'
              : 'Play full sequence'}
          </button>
          <button
            type="button"
            onClick={() =>
              smoothDirection === 'back'
                ? cancelSmooth()
                : startSmooth('back')
            }
            disabled={
              sim.appliedSteps.length === 0 && smoothDirection === null
            }
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-100 bg-slate-700/60 hover:bg-slate-700 border border-slate-600/60 rounded-lg px-3 py-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Play className="w-3.5 h-3.5" />
            {smoothDirection === 'back'
              ? 'Stop smooth play'
              : 'Play full sequence in reverse'}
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
        smoothProgress={smoothProgress}
        onResetStep={(stepNo) =>
          applyNow((s) => simResetToBeforeStep(s, stepNo))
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

// Prototype One — Stage Two EVOLVE SIMULATION model.
// Flip's spec, Dec 26, 2026, 12:33 PM ET: a simulation screen for the
// Evolve sequence that (1) runs the fold as a step-through simulation,
// (2) keeps track of ALL his systems operating as a bike while it runs,
// the way the mechanical page (Power State + Feed & Voice) tracks his
// physical body, (3) shows his stats for every mechanism and system, and
// (4) verifies everything against the design record on BOTH
// configurations — Prototype One (biped) and Stage Two Evolve (bike).
//
// WHAT THIS IS: a simulation of a design, driven entirely by the merged
// Stage Two knowledge model (src/lib/stageTwo.ts) — its 10-step gated
// sequence, its 13 lock groups, its checkLoad rule, its street kit and
// harness data. Every value on the systems board is a DESIGN RECORD
// value, labeled SIMULATION. There is no telemetry here: nothing reads a
// sensor, a body, or a network feed, and no number is invented — where
// the design record has no number, the board says UNKNOWN or
// SET AT BUILD and the system is FLAGGED, never passed over silently.
//
// WHAT THIS IS NOT: an execution path. The real capability constant in
// stageTwo.ts stays 'design_only'; this module never calls, wraps, or
// alters requestBodyModeTransition, and running a simulation to its end
// leaves TRANSFORMATION_CAPABILITY and CURRENT_BODY_MODE exactly as they
// were. The simulation walks the paper sequence; Rex's body does not
// move. Coding the real Evolve command comes last, after the sequence is
// proven by hand, lock by lock, and Flip rules (design draft §5).
//
// SOURCES (every stat below traces to the design record):
//   - src/lib/stageTwo.ts (the merged model; itself sourced from Luna's
//     Stage Two Transformation Design Draft + the Harness Fusion
//     Cross-Reference, both Dec 26, 2026).
//   - brain-start-integration-spec.md (power states, rails, voice chain,
//     feed model — the biped-side systems the mechanical page tracks).
//   - printer-casing-patterns-2026-12-26.md (Color Code Conduct: the six
//     systems; final color-to-system mapping is Flip's ruling, pending).
//   - Conformed Dec 27, 2026 with stageTwo.ts to Flip's adoptions
//     A1–A8 and the SKERI drivetrain correction: deployment agent
//     adopted (A2/A3/A4), head/camera arrangement specified (A7R), seat
//     carried on his back (A8), center-motor chain facts corrected,
//     weight estimate ruled (Dec 27, 2026).

import {
  CHAIN_LINE,
  CURRENT_BODY_MODE,
  EVOLVE_COMMAND,
  LOAD_FIGURES,
  LOCK_GROUPS,
  MAX_LOAD_LB,
  SKERI_FAIRINGS,
  SKERI_SEAT,
  STREET_KIT,
  TRANSFORMATION_CLEARANCE_RULE,
  TRANSFORMATION_CAPABILITY,
  TRANSFORMATION_REFUSAL_REASON,
  TRANSFORMATION_SEQUENCE,
  VOLTAGE_DOMAINS,
  checkLoad,
  requestBodyModeTransition,
  type LoadCheckResult,
  type RexBodyMode,
} from './stageTwo';

// ---------------------------------------------------------------------------
// Simulation labeling — every surface of this module carries it
// ---------------------------------------------------------------------------

/** The one-word label every simulated value carries. */
export const SIMULATION_LABEL = 'SIMULATION';

/** The plain statement the panel shows: what this screen is and is not. */
export const SIMULATION_DISCLAIMER =
  'SIMULATION — this screen runs the Stage Two design on paper, step by ' +
  'step, against the design record. It is not Rex’s body moving, and it ' +
  'is not live telemetry: no sensor, body, or network feed reaches this ' +
  'module. The real Evolve capability stays design_only — the model’s ' +
  'own transition function still refuses the real thing: “' +
  TRANSFORMATION_REFUSAL_REASON +
  '”';

// ---------------------------------------------------------------------------
// The stepper — walks TRANSFORMATION_SEQUENCE, and back down it
// ---------------------------------------------------------------------------

export type SimPhase = 'biped' | 'in-progress' | 'moto';
export type SimDirection = 'evolve' | 'de-evolve' | null;

/** Sim lock states. L12 (pillars) is stow-locked at rest in both forms. */
export type SimLockStatus = 'clear' | 'engaged' | 'stowed-locked';

export interface EvolveSimulationState {
  /** Evolve steps applied so far, ascending (a prefix of 0..9). */
  appliedSteps: number[];
  phase: SimPhase;
  /** Direction of the last step taken; null at rest. */
  direction: SimDirection;
  /** The design load case, consulted when Step 8 (Seat up) is applied. */
  loadCheck: LoadCheckResult | null;
  /** Narration lines, each already labeled SIMULATION. */
  log: string[];
}

export function createSimulation(): EvolveSimulationState {
  return {
    appliedSteps: [],
    phase: 'biped',
    direction: null,
    loadCheck: null,
    log: [
      SIMULATION_LABEL +
        ' — at rest in the biped form. The Evolve sequence (steps 0–9) ' +
        'can be walked on paper from here; the body does not move.',
    ],
  };
}

function phaseFor(appliedSteps: number[]): SimPhase {
  if (appliedSteps.length === 0) return 'biped';
  if (appliedSteps.length === TRANSFORMATION_SEQUENCE.length) return 'moto';
  return 'in-progress';
}

/**
 * Lock statuses derived purely from the applied steps — the same table
 * the gates name. L12 deploys at Step 0 and stows (locked) at Step 9;
 * at rest it reads stowed-locked, its riding/biped state.
 */
export function simLockStatuses(
  state: EvolveSimulationState,
): Record<string, SimLockStatus> {
  const statuses: Record<string, SimLockStatus> = {};
  for (const group of LOCK_GROUPS) statuses[group.id] = 'clear';
  statuses['L12'] = 'stowed-locked';
  for (const stepNo of state.appliedSteps) {
    const step = TRANSFORMATION_SEQUENCE[stepNo];
    for (const id of step.gateLockIds) {
      if (id === 'L12' && stepNo === 9) {
        statuses[id] = 'stowed-locked';
      } else {
        statuses[id] = 'engaged';
      }
    }
  }
  return statuses;
}

/** Lock ids in the order the sequence first engages them. */
export function simLockEngagementOrder(
  state: EvolveSimulationState,
): string[] {
  const order: string[] = [];
  for (const stepNo of state.appliedSteps) {
    for (const id of TRANSFORMATION_SEQUENCE[stepNo].gateLockIds) {
      if (!order.includes(id)) order.push(id);
    }
  }
  return order;
}

/** The design load case the simulation checks at Step 8 (Seat up). */
export const SIM_LOAD_CASE = {
  riderLb: LOAD_FIGURES.riderTopLb,
  cargoLb:
    LOAD_FIGURES.combinedWorstCaseLb.high - LOAD_FIGURES.riderTopLb,
  note:
    'Worst case from the design record: rider at his 145 lb top + Rex ' +
    'at the estimate + gear ≈ ' +
    LOAD_FIGURES.combinedWorstCaseLb.high +
    ' lb combined, against the ' +
    MAX_LOAD_LB +
    ' lb rating.',
} as const;

export function simStepForward(
  state: EvolveSimulationState,
): EvolveSimulationState {
  if (state.appliedSteps.length >= TRANSFORMATION_SEQUENCE.length) {
    return state; // already fully evolved (in simulation) — no-op
  }
  const step = TRANSFORMATION_SEQUENCE[state.appliedSteps.length];
  const appliedSteps = [...state.appliedSteps, step.step];
  const loadCheck =
    step.step === 8
      ? checkLoad(SIM_LOAD_CASE.riderLb, SIM_LOAD_CASE.cargoLb)
      : state.loadCheck;
  const lines = [
    SIMULATION_LABEL +
      ' — Step ' +
      step.step +
      ' applied: ' +
      step.title +
      '. Gate (simulated): ' +
      step.gate,
  ];
  if (step.step === 8 && loadCheck) {
    lines.push(
      SIMULATION_LABEL +
        ' — load check consulted at the seat press: ' +
        loadCheck.totalLb +
        ' lb against the ' +
        loadCheck.limitLb +
        ' lb cap — ' +
        (loadCheck.passes
          ? 'PASSES, margin ' + loadCheck.marginLb + ' lb.'
          : 'FAILS by ' + Math.abs(loadCheck.marginLb) + ' lb.'),
    );
  }
  if (step.step === 9) {
    lines.push(
      SIMULATION_LABEL +
        ' — evolution complete ON PAPER: biped → e-moto, all ' +
        LOCK_GROUPS.length +
        ' lock groups engaged or stow-locked. The real capability is ' +
        'unchanged: ' +
        TRANSFORMATION_CAPABILITY +
        '.',
    );
  }
  return {
    appliedSteps,
    phase: phaseFor(appliedSteps),
    direction: 'evolve',
    loadCheck,
    log: [...state.log, ...lines],
  };
}

export function simStepBack(
  state: EvolveSimulationState,
): EvolveSimulationState {
  if (state.appliedSteps.length === 0) return state; // at rest — no-op
  const removed = state.appliedSteps[state.appliedSteps.length - 1];
  const step = TRANSFORMATION_SEQUENCE[removed];
  const appliedSteps = state.appliedSteps.slice(0, -1);
  return {
    appliedSteps,
    phase: phaseFor(appliedSteps),
    direction: 'de-evolve',
    loadCheck: removed === 8 ? null : state.loadCheck,
    log: [
      ...state.log,
      SIMULATION_LABEL +
        ' — Step ' +
        step.step +
        ' read in reverse (de-evolve): ' +
        step.title +
        '. Gate re-verified in reverse (simulated): ' +
        step.gate,
    ],
  };
}

export function simRunAll(
  state: EvolveSimulationState,
): EvolveSimulationState {
  let s = state;
  while (s.appliedSteps.length < TRANSFORMATION_SEQUENCE.length) {
    s = simStepForward(s);
  }
  return s;
}

export function simRunBack(
  state: EvolveSimulationState,
): EvolveSimulationState {
  let s = state;
  while (s.appliedSteps.length > 0) s = simStepBack(s);
  return s;
}

export function simReset(): EvolveSimulationState {
  return createSimulation();
}

// ---------------------------------------------------------------------------
// The systems board — both configurations, checked against the record
// ---------------------------------------------------------------------------

/**
 * Stat provenance. 'design' = the design record states a value.
 * 'unknown' = the record says UNKNOWN / UNVERIFIED / NOT SPECIFIED.
 * 'set_at_build' = the record defers it (SET AT BUILD, pending a ruling,
 * not yet on hand). 'fault' = a known fault or unproven gate on record.
 * Anything but 'design' flags its system — named, never passed silently.
 */
export type SimStatStatus = 'design' | 'unknown' | 'set_at_build' | 'fault';

export interface SimStat {
  label: string;
  /** The design-record value, or the honest gap where there is none. */
  value: string;
  status: SimStatStatus;
}

export type SimForm = 'biped' | 'moto';

export type SimSystemVerdict = 'pass' | 'flagged';

export interface SimSystem {
  id: string;
  name: string;
  /** 'color-code' = one of the six Color Code Conduct systems. */
  group: 'color-code' | 'bike';
  stats: Record<SimForm, SimStat[]>;
}

export interface SimSystemCheck {
  systemId: string;
  systemName: string;
  form: SimForm;
  verdict: SimSystemVerdict;
  /** The stat labels that flagged this system (empty on a pass). */
  flaggedStats: string[];
  stats: SimStat[];
}

/**
 * The six Color Code Conduct systems (printer-casing-patterns, Dec 26,
 * 2026). The conduct keeps the established color language — the Dec 16
 * mood code, the servo-horn code (item 166), the black + red shells,
 * black as base — and the FINAL color-to-system mapping is Flip's
 * ruling, still pending. No per-system color is asserted here.
 */
export const COLOR_CODE_SYSTEMS = [
  { id: 'power', name: 'Power' },
  { id: 'brain', name: 'Brain / control' },
  { id: 'motion', name: 'Motion (servos)' },
  { id: 'voice', name: 'Voice / audio' },
  { id: 'vision', name: 'Vision / senses' },
  { id: 'safety', name: 'Safety / security' },
] as const;

export const COLOR_CODE_NOTE =
  'Six systems under the Color Code Conduct (Dec 26, 2026): Power · ' +
  'Brain/control · Motion · Voice/audio · Vision/senses · ' +
  'Safety/security. Final color-to-system mapping is Flip’s ruling — ' +
  'pending; this board asserts no per-system color.';

const driveDomain = VOLTAGE_DOMAINS[0];
const secondaryDomain = VOLTAGE_DOMAINS[1];
const taillight = STREET_KIT.find((i) => i.id === 'skeri-lights');

export const SIM_SYSTEMS: SimSystem[] = [
  {
    id: 'power',
    name: 'Power',
    group: 'color-code',
    stats: {
      biped: [
        {
          label: 'Power states',
          value:
            'Off / Powered — Inert / Active. Active only on the body’s ' +
            'R307 fingerprint match (brain-start spec §1).',
          status: 'design',
        },
        {
          label: 'Servo rails',
          value:
            '7.4V 2S (8.4V max), fused, one rail per PCA9685 (design ' +
            'record).',
          status: 'design',
        },
        {
          label: 'Overcurrent protection',
          value:
            'INA219 on the servo rails — sustained overcurrent drops ' +
            'the body back to inert behavior and reports.',
          status: 'design',
        },
        {
          label: 'Emergency shutdown',
          value:
            'Manual switch (register item 179) through a relay — forces ' +
            'Off from any state, no authentication.',
          status: 'design',
        },
      ],
      moto: [
        {
          label: 'Drive pack',
          value: 'Item 1 — 48V 21Ah (SKERI), on the factory loom.',
          status: 'design',
        },
        {
          label: 'Controller',
          value: 'Item 3 — 48V 70A.',
          status: 'design',
        },
        {
          label: 'Center motor',
          value: 'Item 2 — 2000W, peak 3200W.',
          status: 'design',
        },
        {
          label: 'Domain separation',
          value:
            driveDomain.label +
            ' and the ' +
            secondaryDomain.label +
            ' are NEVER power-merged; each keeps its own return path.',
          status: 'design',
        },
        {
          label: '48V→12V conversion feed',
          value:
            'Item 18’s conversion set as specced lists ~8V and 5V ' +
            'outputs and NO 12V output yet — the buy spec must be ' +
            'extended when converter sizing is known.',
          status: 'set_at_build',
        },
      ],
    },
  },
  {
    id: 'brain',
    name: 'Brain / control',
    group: 'color-code',
    stats: {
      biped: [
        {
          label: 'Body brain',
          value: 'ESP32 #1 (body brain); ESP32 #2 is the station rig.',
          status: 'design',
        },
        {
          label: 'Servo drivers',
          value: 'PCA9685 boards, one fused rail each.',
          status: 'design',
        },
        {
          label: 'Feed states',
          value:
            'Online / offline phone-fed / no feed. No feed state can ' +
            'power Rex or set him Active (feed model, Dec 22, 2026).',
          status: 'design',
        },
        {
          label: 'Activation rule',
          value:
            'App sign-in never activates the body — only the body’s ' +
            'R307 fingerprint match does.',
          status: 'design',
        },
      ],
      moto: [
        {
          label: 'Evolve command',
          value:
            'Known — command word “' +
            EVOLVE_COMMAND +
            '”. Capability: ' +
            TRANSFORMATION_CAPABILITY +
            '; the command cannot execute.',
          status: 'design',
        },
        {
          label: 'Governing gates',
          value:
            'The fingerprint power gate and the manual emergency ' +
            'shutdown govern the moto form exactly as they govern the ' +
            'biped (sequence preconditions).',
          status: 'design',
        },
        {
          label: 'Deployment agent (Steps 5–7)',
          value:
            'ADOPTED (Flip, Dec 27, 2026 — Moon Q1 closed): the ' +
            'shoulder-servo push-rod linkage, coupled to the Step 1 ' +
            'arm tuck, pushes the front-panel-parked fork into road ' +
            'position; the center-motor belt PTO (item 22) assists; ' +
            'pull-pin disconnect; shoulders can finish alone; L7 ' +
            'holds the fork.',
          status: 'design',
        },
      ],
    },
  },
  {
    id: 'motion',
    name: 'Motion (servos)',
    group: 'color-code',
    stats: {
      biped: [
        {
          label: 'Powered joints',
          value:
            '38 — spine 1, waist 1, neck 2, arms 22 (incl. 12 finger ' +
            'joints), legs 12 (blueprint servo map).',
          status: 'design',
        },
        {
          label: 'Joint ranges',
          value:
            'UNKNOWN — no file records a range of motion in degrees ' +
            'for any joint.',
          status: 'unknown',
        },
      ],
      moto: [
        {
          label: 'Fold positions',
          value:
            'Spine tipped to the top-frame position (≈90°, DERIVED), ' +
            'waist neutral, legs folded to the peg line and BOTH ' +
            'mounted on the rear axle, two-sided (A1), arms flat ' +
            'along the torso sides as the steering, head folded and ' +
            'rotated 180° (A7R).',
          status: 'design',
        },
        {
          label: 'Fold clearances',
          value:
            'SET AT BUILD — joint-center segment lengths are set at ' +
            'build; the knee fold is the tightest clearance problem ' +
            'in the design (draft §1).',
          status: 'set_at_build',
        },
        {
          label: 'Joint ranges',
          value:
            'UNKNOWN — no file records a range of motion in degrees ' +
            'for any joint.',
          status: 'unknown',
        },
      ],
    },
  },
  {
    id: 'voice',
    name: 'Voice / audio',
    group: 'color-code',
    stats: {
      biped: [
        {
          label: 'Hearing',
          value:
            'Shotgun mic (item 68) via USB-C adapter (item 87) + ' +
            'INMP441 array ×5 (item 158).',
          status: 'design',
        },
        {
          label: 'Speaking',
          value:
            'Joha JDS800 (item 8) → 4-inch 5W main voice (item 10), ' +
            '8Ω 1W tweeter (item 11), JDS800 subwoofer (item 9).',
          status: 'design',
        },
        {
          label: 'Item 8 charge port',
          value:
            'KNOWN FAULT — the JDS800’s DC 5V charge port is its only ' +
            'fault; repair owed in the voice phase.',
          status: 'fault',
        },
        {
          label: 'Hub voice on Flip’s phone',
          value:
            'Speak-on-arrival NOT PROVEN — the Hub voice gate is open ' +
            '(Dec 26 test: texts landed, the phone speaker stayed ' +
            'silent; retest deferred by Flip to Dec 27).',
          status: 'fault',
        },
      ],
      moto: [
        {
          label: 'Voice chain in moto form',
          value:
            'Unchanged — the same hearing/speaking chain rides in ' +
            'both forms; nothing in the record reassigns it.',
          status: 'design',
        },
        {
          label: 'Item 8 charge port',
          value:
            'KNOWN FAULT — carries into this form until the voice-' +
            'phase repair.',
          status: 'fault',
        },
      ],
    },
  },
  {
    id: 'vision',
    name: 'Vision / senses',
    group: 'color-code',
    stats: {
      biped: [
        {
          label: 'Face',
          value:
            'The docked phone IS the display — expression smile on ' +
            'the Rex-app background.',
          status: 'design',
        },
        {
          label: 'Head cameras',
          value:
            'W-formation array — five lenses, center larger, behind ' +
            'clear domes (item 108); ESP32-S3-CAM ×2 (item 167).',
          status: 'design',
        },
        {
          label: 'Distance / balance / touch senses',
          value:
            'HC-SR04 ultrasonics (item 154) · MPU-6050 (item 153) · ' +
            'FSR402 foot sensors (item 155).',
          status: 'design',
        },
      ],
      moto: [
        {
          label: 'Head in moto form',
          value:
            'Folded AND rotated 180° on the Huffy neck pivot (Step 2, ' +
            'lock L11; A7R, Dec 27, 2026): the phone’s screen faces ' +
            'BACKWARD toward the rider as the dashboard; the rear ' +
            '(main) camera faces FORWARD.',
          status: 'design',
        },
        {
          label: 'Camera operation in moto form',
          value:
            'Specified by A7R (Dec 27, 2026): the docked phone’s rear ' +
            '(main) camera is the forward vision in moto form; its ' +
            'rear flash/torch is the forward auxiliary light (SKERI ' +
            'headlight primary); GPS + internet + AI ride the same ' +
            'docked phone — the navigation. Design only; live ' +
            'function waits on the build and the Hub voice gate.',
          status: 'design',
        },
        {
          label: 'Rider rear view',
          value:
            'Item 95 mirrors on the arms — the rider’s mirrors; a ' +
            'mirror is never Rex’s primary rear eye.',
          status: 'design',
        },
      ],
    },
  },
  {
    id: 'safety',
    name: 'Safety / security',
    group: 'color-code',
    stats: {
      biped: [
        {
          label: 'Activation gate',
          value:
            'R307 fingerprint module (item 177): power up AND down ' +
            'through Flip’s fingerprint; the manual emergency ' +
            'shutdown is the standing exception.',
          status: 'design',
        },
        {
          label: 'FDA rule',
          value:
            'Everything project-wide meets the FDA standard for air ' +
            'quality/safety — this configuration in full, in both ' +
            'forms.',
          status: 'design',
        },
      ],
      moto: [
        {
          label: 'Governing gates',
          value:
            'Same fingerprint gate + emergency shutdown; the shutdown ' +
            'is tested from the moto form at Gate 9 before the ' +
            'pillars stow.',
          status: 'design',
        },
        {
          label: 'Brake cutoffs',
          value:
            'On the SKERI factory loom in their native connections — ' +
            'the harness is intact and untouched (confirmed by Flip, ' +
            'Dec 26, 2026).',
          status: 'design',
        },
        {
          label: 'Steering lock',
          value: 'FORBIDDEN — the steering is never locked, ever.',
          status: 'design',
        },
      ],
    },
  },
  {
    id: 'drive',
    name: 'Drive (chain line)',
    group: 'bike',
    stats: {
      biped: [
        {
          label: 'Motor in biped form',
          value:
            'Item 2 is the SKERI’s CENTER motor (chain drive — ' +
            'drivetrain correction, Dec 27, 2026): in biped form it ' +
            'rides low in the pelvis as the unit’s mass and the ' +
            'winch; in moto form its shaft carries the drive ' +
            'pulley/sprocket, and it is also the deployment-assist ' +
            'source (A3). The motor never leaves the pelvis.',
          status: 'design',
        },
        {
          label: 'Pulley ↔ winch-drum fitment',
          value:
            'SET AT BUILD — shaft-end swap or dual-fitment (needs ' +
            'list C3).',
          status: 'set_at_build',
        },
      ],
      moto: [
        { label: 'Chain layout', value: CHAIN_LINE.layout, status: 'design' },
        {
          label: 'Chain pitch class',
          value:
            'UNKNOWN — the class rated for a 2000W continuous / ' +
            '3200W peak drive is chosen at the bench; pitch must ' +
            'match the sprockets. Chain stock order (A6): the ' +
            'SKERI’s own chain first, the Huffy chain next, the MX ' +
            'chain only if needed.',
          status: 'unknown',
        },
        {
          label: 'Tooth counts / ratio',
          value:
            'UNKNOWN — ' +
            CHAIN_LINE.ratioFormula,
          status: 'unknown',
        },
        {
          label: 'Center distance',
          value:
            'SET AT BUILD — set by the rear mount’s position behind ' +
            'the pelvis (needs list C4).',
          status: 'set_at_build',
        },
        {
          label: 'Motor shaft end form',
          value:
            'UNKNOWN — diameter and end form (thread/flats/keyway) ' +
            'unrecorded; measured off item 2 itself.',
          status: 'unknown',
        },
        {
          label: 'Chain side',
          value: 'SET AT BUILD — nothing in the files fixes the side.',
          status: 'set_at_build',
        },
        {
          label: 'Tensioner',
          value:
            'SET AT BUILD — an INTERNAL fitment (A5): the tensioner ' +
            'rides inside the enclosed chain run with the internal ' +
            'guides (needs B4/B6); type (idler vs. spring-arm) and ' +
            'mounting point decided by the measured run.',
          status: 'set_at_build',
        },
      ],
    },
  },
  {
    id: 'steering',
    name: 'Steering',
    group: 'bike',
    stats: {
      biped: [
        {
          label: 'Neck pan',
          value:
            'The blue Huffy fork’s steerer in head-tube bearings ' +
            '(item 86) is the pan mechanism; nod/tilt stays on the ' +
            'tilt servo above the pivot.',
          status: 'design',
        },
        {
          label: 'Road fork at rest',
          value:
            'The SKERI fork stays whole; in the design it parks on ' +
            'the front panel, clear of every mechanism (Flip’s ' +
            'geometry direction, Dec 26, 2026).',
          status: 'design',
        },
      ],
      moto: [
        {
          label: 'Bars',
          value:
            'The arms ARE the steering — the forearms are the bars ' +
            'the rider holds.',
          status: 'design',
        },
        {
          label: 'Alignment',
          value:
            'Front leg + front tire align with the arms-as-handlebar: ' +
            'one steering line from the rider’s hands, through the ' +
            'fork, to the front wheel (Flip, Dec 26, 2026, 12:26 PM ' +
            'ET).',
          status: 'design',
        },
        {
          label: 'Steering travel',
          value:
            'UNKNOWN / SET AT BUILD — the fork must swing its full ' +
            'travel with head, arms, and torso clear (Gate 5); the ' +
            'travel figure exists in no file.',
          status: 'unknown',
        },
        {
          label: 'Steering lock',
          value: 'Never locked — locking it is forbidden.',
          status: 'design',
        },
      ],
    },
  },
  {
    id: 'brakes',
    name: 'Brakes',
    group: 'bike',
    stats: {
      biped: [
        {
          label: 'Brake set',
          value:
            'Register item 43 — the SKERI brake set, on hand; it ' +
            'rides again in moto form.',
          status: 'design',
        },
      ],
      moto: [
        {
          label: 'Brakes',
          value:
            'Item 43 set, tested at the levers at Gate 9 — both ' +
            'brakes must hold before the pillars stow.',
          status: 'design',
        },
        {
          label: 'Cutoffs',
          value:
            'Brake cutoffs on the intact SKERI loom cut the drive — ' +
            'native connections, harness never cut.',
          status: 'design',
        },
      ],
    },
  },
  {
    id: 'locks',
    name: 'Locks (13 groups)',
    group: 'bike',
    stats: {
      biped: [
        {
          label: 'Lock plan',
          value:
            '13 groups (L1–L13), each a pin or over-center mechanical ' +
            'lock — a servo positions, the lock carries the load. ' +
            'Design only: no lock has been built.',
          status: 'design',
        },
        {
          label: 'Per-arm lock arrangement (L10)',
          value:
            'SET AT BUILD — one lock per joint or one per arm is not ' +
            'decided in the record.',
          status: 'set_at_build',
        },
      ],
      moto: [
        {
          label: 'Engagement',
          value:
            'All 13 groups engage across the sequence gates, in gate ' +
            'order; road-load primaries: L1 spine, L3 hip pitch, L7 ' +
            'fork mount, L8 rear mount, L9 seat, L13 pulley fitment.',
          status: 'design',
        },
        {
          label: 'Rear mount structure (L8)',
          value:
            'The two-sided mount BOTH folded legs form on the rear ' +
            'axle (A1, Dec 27, 2026). Swingarm presence UNVERIFIED — ' +
            'the teardown census lists a swingarm class, but its ' +
            'presence waits on the teardown bag counts.',
          status: 'unknown',
        },
        {
          label: 'Per-arm lock arrangement (L10)',
          value:
            'SET AT BUILD — one lock per joint or one per arm is not ' +
            'decided in the record.',
          status: 'set_at_build',
        },
      ],
    },
  },
  {
    id: 'street-kit',
    name: 'Street kit',
    group: 'bike',
    stats: {
      biped: [
        {
          label: 'Kit state',
          value:
            'In inventory / on the donor: mirrors (item 95), ' +
            'blinkers (item 65), the SKERI light set, the Huffy ' +
            'crank/pedal set (item 86).',
          status: 'design',
        },
        {
          label: 'SKERI seat',
          value:
            'Register row 44 remainder (SKERI donor), on hand — a ' +
            'named part in BOTH forms (Flip, Dec 26, 2026), as ' +
            'adopted (A8, Dec 27, 2026): BUILT INTO HIS BACK — lies ' +
            'flat against his back, parallel, attached at the top ' +
            'only, doubling as his protective back pad; in moto ' +
            'form it is already there and locks with the torso at ' +
            'Step 8.',
          status: 'design',
        },
        {
          label: 'Seat dimensions',
          value:
            'UNKNOWN — no seat dimension is recorded in any file; ' +
            'measured off the seat itself at the bench.',
          status: 'unknown',
        },
        {
          label: 'SKERI fairings',
          value:
            'SKERI teardown stock (Dec 25, 2026), on hand — carried ' +
            'shell parts on the unit in this form: present, not worn ' +
            'as bike fairings.',
          status: 'design',
        },
      ],
      moto: [
        {
          label: 'Mirrors',
          value:
            'Item 95 — one pair, on the arms; the rider’s real ' +
            'rear-view mirrors in this form.',
          status: 'design',
        },
        {
          label: 'Blinkers',
          value:
            'Item 65 — LED pair, 12V, ~1–3W each; Flip operates his ' +
            'blinkers physically himself. Item 179 stays the ' +
            'emergency cutoff — not reassigned.',
          status: 'design',
        },
        {
          label: 'SKERI lights',
          value:
            'The bike’s own headlight + taillight ride again. ' +
            (taillight ? taillight.status : ''),
          status: 'design',
        },
        {
          label: 'SKERI seat',
          value:
            'Already in place — built into his back (A8, Dec 27, ' +
            '2026); at Step 8 the integrated seat/torso lock (L9 ' +
            'with L1/L2, engaged at Step 4) is verified under load — ' +
            'Flip’s riding seat, on hand (register row 44 remainder, ' +
            'SKERI donor). Clearance on its lock engagement: no ' +
            'rubbing, no tearing, in motion or seated (Flip, ' +
            'Dec 26, 2026).',
          status: 'design',
        },
        {
          label: 'Seat dimensions',
          value:
            'UNKNOWN — no seat dimension is recorded in any file; ' +
            'measured off the seat itself at the bench.',
          status: 'unknown',
        },
        {
          label: 'SKERI fairings',
          value:
            'Worn on the completed moto form — the fairings go back ' +
            'onto the unit: the dressed bike look, and body ' +
            'protection in this form (Flip, Dec 26, 2026). SKERI ' +
            'teardown stock, on hand.',
          status: 'design',
        },
        {
          label: 'Second pedal',
          value:
            'UNVERIFIED — crank, chainring, chain and at least one ' +
            'pedal are on the item 86 frame; the second pedal is ' +
            'confirmed at intake.',
          status: 'unknown',
        },
        {
          label: 'Vehicle classification (PA)',
          value:
            'NOT DETERMINED — final classification under PA rules ' +
            'is a later check, not a conclusion of this design.',
          status: 'unknown',
        },
      ],
    },
  },
  {
    id: 'load',
    name: 'Load rule (265 lb)',
    group: 'bike',
    stats: {
      biped: [
        {
          label: 'Frame standard',
          value:
            'Rex’s own structure is governed by the 250-lb frame ' +
            'standard; register row 25 corner brackets are barred ' +
            'from any load path.',
          status: 'design',
        },
        {
          label: 'Rex’s weight',
          value:
            'Computed estimate ≈' +
            LOAD_FIGURES.rexEstimateLb.low +
            '–' +
            LOAD_FIGURES.rexEstimateLb.high +
            ' lb — RULED by Flip, Dec 27, 2026: accepted as the ' +
            'design figure; up to 65 lb still manageable. The bench ' +
            'scale (item 50) proves the physical number section by ' +
            'section at build.',
          status: 'set_at_build',
        },
      ],
      moto: [
        {
          label: 'Rating',
          value:
            'SKERI EDB00 maximum load ' +
            MAX_LOAD_LB +
            ' lb (rider + cargo); the manual’s figure is 264 lb; ' +
            'the 300 lb listing is an outlier and is not used.',
          status: 'design',
        },
        {
          label: 'Design load case',
          value:
            'Rider at his 145 lb top + Rex at the estimate + gear → ' +
            'combined worst case ~' +
            LOAD_FIGURES.combinedWorstCaseLb.low +
            '–' +
            LOAD_FIGURES.combinedWorstCaseLb.high +
            ' lb, margin ~' +
            LOAD_FIGURES.marginLb +
            ' lb.',
          status: 'design',
        },
        {
          label: 'Check input — Rex’s weight',
          value:
            'The check runs on the ruled estimate above (accepted ' +
            'Dec 27, 2026; 65 lb approved maximum — at the maximum ' +
            'the combined load is 210 lb, ~55 lb under the rating); ' +
            'the bench scale proves the physical number — the cap ' +
            'itself is not an estimate.',
          status: 'set_at_build',
        },
      ],
    },
  },
];

/** Check one system in one form against the design record. */
export function checkSystem(
  system: SimSystem,
  form: SimForm,
): SimSystemCheck {
  const stats = system.stats[form];
  const flaggedStats = stats
    .filter((s) => s.status !== 'design')
    .map((s) => s.label + ' (' + s.status.replace('_', ' ') + ')');
  return {
    systemId: system.id,
    systemName: system.name,
    form,
    verdict: flaggedStats.length === 0 ? 'pass' : 'flagged',
    flaggedStats,
    stats,
  };
}

/** The full board: every system, both forms. */
export function buildSystemsBoard(): Record<SimForm, SimSystemCheck[]> {
  return {
    biped: SIM_SYSTEMS.map((s) => checkSystem(s, 'biped')),
    moto: SIM_SYSTEMS.map((s) => checkSystem(s, 'moto')),
  };
}

// ---------------------------------------------------------------------------
// End-state report — where a finished simulation run lands
// ---------------------------------------------------------------------------

export interface SimulationReport {
  label: typeof SIMULATION_LABEL;
  disclaimer: string;
  phase: SimPhase;
  stepsApplied: number[];
  locksEngaged: string[];
  lockStatuses: Record<string, SimLockStatus>;
  loadCheck: LoadCheckResult | null;
  board: Record<SimForm, SimSystemCheck[]>;
  /** Passed systems per form (verdict 'pass', against the record). */
  passedByForm: Record<SimForm, string[]>;
  /** Flagged systems per form, with their flagged stat labels. */
  flaggedByForm: Record<SimForm, { system: string; flaggedStats: string[] }[]>;
  /**
   * The honesty anchor: after any simulation run, the REAL capability
   * and body mode are exactly what the merged model says they are, and
   * the real transition function still refuses the real Evolve.
   */
  realCapabilityAfterSim: typeof TRANSFORMATION_CAPABILITY;
  realBodyModeAfterSim: RexBodyMode;
  realTransitionStillRefused: boolean;
}

export function simulationReport(
  state: EvolveSimulationState,
): SimulationReport {
  const board = buildSystemsBoard();
  const summarize = (checks: SimSystemCheck[]) => ({
    passed: checks
      .filter((c) => c.verdict === 'pass')
      .map((c) => c.systemName),
    flagged: checks
      .filter((c) => c.verdict === 'flagged')
      .map((c) => ({ system: c.systemName, flaggedStats: c.flaggedStats })),
  });
  const biped = summarize(board.biped);
  const moto = summarize(board.moto);
  return {
    label: SIMULATION_LABEL,
    disclaimer: SIMULATION_DISCLAIMER,
    phase: state.phase,
    stepsApplied: [...state.appliedSteps],
    locksEngaged: simLockEngagementOrder(state),
    lockStatuses: simLockStatuses(state),
    loadCheck: state.loadCheck,
    board,
    passedByForm: { biped: biped.passed, moto: moto.passed },
    flaggedByForm: { biped: biped.flagged, moto: moto.flagged },
    realCapabilityAfterSim: TRANSFORMATION_CAPABILITY,
    realBodyModeAfterSim: CURRENT_BODY_MODE,
    realTransitionStillRefused:
      requestBodyModeTransition('biped', 'moto').refused === true,
  };
}

// ---------------------------------------------------------------------------
// Visual state — the telemetry figure's derivation (Dec 26, 2026, additive)
// ---------------------------------------------------------------------------
//
// Flip's addition to the simulation screen: a side-view schematic of the
// design that folds as the steps are applied, with a telemetry strip
// under it. The figure is a SCHEMATIC OF THE DESIGN RECORD, labeled
// SIMULATION — it renders the same state this module already derives
// and invents nothing: every flag below is a pure function of the
// applied steps, the lock table is simLockStatuses /
// simLockEngagementOrder read back unchanged, and the load figure is
// the state's own loadCheck (the model's checkLoad, consulted at
// Step 8). No new model, no new numbers.

/** One step of the sequence, as the telemetry strip names it. */
export interface SimVisualStep {
  step: number;
  title: string;
  gate: string;
  /** The step's clearance check (stageTwo.ts), read back unchanged. */
  clearance: string;
}

export interface SimVisualState {
  /** How many steps are applied (0–10). */
  stepsApplied: number;
  phase: SimPhase;
  /**
   * Pillars down: Step 0 applied and Step 9 not yet — the pillars
   * deploy at Step 0 and stow at Step 9 (stageTwo.ts sequence).
   */
  pillarsDown: boolean;
  /** L12 stow-locked, exactly as simLockStatuses derives it. */
  pillarsStowed: boolean;
  /** Step 1 — hands stowed, arms folded along the torso sides. */
  armsFolded: boolean;
  /** Step 2 — head tucked flat against the torso top. */
  headTucked: boolean;
  /** Step 3 — legs folded back to the peg line. */
  legsFolded: boolean;
  /** Step 4 — torso tipped forward to the horizontal top-frame line. */
  torsoTipped: boolean;
  /** Step 5 — fork + front wheel (14 in) deployed at the front. */
  frontDeployed: boolean;
  /** Step 6 — rear wheel (12 in) mounted behind the pelvis. */
  rearMounted: boolean;
  /** Step 7 — pulley fitted, chain line on. */
  chainFitted: boolean;
  /** Step 8 — seat up on the torso/pelvis top line. */
  seatUp: boolean;
  /**
   * The completed moto form — the SKERI fairings are worn (they go
   * back onto the unit for Stage Two; in biped form they are carried
   * shell parts, not worn). True only at the finished form.
   */
  fairingsWorn: boolean;
  /** Step 9 — drive check done; the simulated machine is rideable. */
  driveChecked: boolean;
  /** The last step applied, or null at rest. */
  currentStep: SimVisualStep | null;
  /** The next step the sequence will apply, or null when complete. */
  nextStep: SimVisualStep | null;
  /** Lock ids engaged so far, in the model's engagement order. */
  engagedLocks: string[];
  /** Every lock group's status, exactly as simLockStatuses derives it. */
  lockStatuses: Record<string, SimLockStatus>;
  /** The model's load check once Step 8 has consulted it, else null. */
  loadCheck: LoadCheckResult | null;
}

/**
 * Per-step reset (Flip, Dec 26, 2026): resetting step N rolls the
 * simulation back to just before step N — that step and everything
 * stacked on it come back, gates re-verified in reverse. Implemented
 * purely as repeated simStepBack, the model's own de-evolve, so the
 * reverse log lines and the Step 8 load-check clearing behave exactly
 * as they do for a manual step back. Resetting a step that is not
 * currently applied is a no-op (the panel disables that icon).
 */
export function simResetToBeforeStep(
  state: EvolveSimulationState,
  stepNo: number,
): EvolveSimulationState {
  if (stepNo < 0 || stepNo >= state.appliedSteps.length) return state;
  let s = state;
  while (s.appliedSteps.length > stepNo) s = simStepBack(s);
  return s;
}

function visualStep(index: number | null): SimVisualStep | null {
  if (index === null) return null;
  const step = TRANSFORMATION_SEQUENCE[index];
  return {
    step: step.step,
    title: step.title,
    gate: step.gate,
    clearance: step.clearance,
  };
}

export function simVisualState(
  state: EvolveSimulationState,
): SimVisualState {
  const applied = (stepNo: number) => state.appliedSteps.includes(stepNo);
  const lockStatuses = simLockStatuses(state);
  const lastIndex =
    state.appliedSteps.length > 0
      ? state.appliedSteps[state.appliedSteps.length - 1]
      : null;
  const nextIndex =
    state.appliedSteps.length < TRANSFORMATION_SEQUENCE.length
      ? state.appliedSteps.length
      : null;
  return {
    stepsApplied: state.appliedSteps.length,
    phase: state.phase,
    pillarsDown: applied(0) && !applied(9),
    pillarsStowed: lockStatuses['L12'] === 'stowed-locked',
    armsFolded: applied(1),
    headTucked: applied(2),
    legsFolded: applied(3),
    torsoTipped: applied(4),
    frontDeployed: applied(5),
    rearMounted: applied(6),
    chainFitted: applied(7),
    seatUp: applied(8),
    fairingsWorn: applied(9),
    driveChecked: applied(9),
    currentStep: visualStep(lastIndex),
    nextStep: visualStep(nextIndex),
    engagedLocks: simLockEngagementOrder(state),
    lockStatuses,
    loadCheck: state.loadCheck,
  };
}

// ---------------------------------------------------------------------------
// Animation + turntable — motion BETWEEN the model's poses, and drawn
// views of the finished form (Flip, Dec 26, 2026, additive)
// ---------------------------------------------------------------------------
//
// Flip ran the PR #9 visual on his phone: the look was "excellent," and
// he asked for two things on top of it. (1) ANIMATION: the figure must
// MOVE through the steps — one piece at a time on the step controls,
// and a visible fold-through on the banner EVOLVE full run — instead
// of jumping between two still poses. (2) TURNTABLE: at the finished
// moto form, spin the figure through drawn front / back / other-side
// views taken from the design record (blueprint package, Dec 26, 2026).
//
// The helpers below only interpolate the DISPLAY between the step
// poses this module already defines. The simulation state stays the
// single source of truth: progress is a per-step 0..1 display value
// that moves one step at a time in sequence order, and wherever it
// settles it is EXACTLY the pose simVisualState derives for the true
// applied steps. The animation never invents an end state, and
// interrupting it (another control, a per-step reset, Reset
// simulation) simply retargets the same advance at the true state.

/**
 * Milliseconds the visual spends moving through one step — also the
 * panel's run-playback clock: a full run or a full unwind applies one
 * step per this many milliseconds (≈14 s for all ten). Flip's
 * phone-test ruling, Dec 26, 2026: the original 550 ms read as
 * "super fast" on his phone.
 */
export const SIM_ANIM_STEP_MS = 1400;

function animEase(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}

/** Continuous pose of the telemetry figure — one value per moving part. */
export interface SimAnimPose {
  /** Pillars: 0 stowed, 1 down (Step 0 deploys them, Step 9 stows). */
  pillarsDown: number;
  /** Arm hanging at the side: 1 at rest, 0 once Step 1 folds it. */
  armsHang: number;
  /** Arm folded along the torso: Step 1 on, until Step 5 takes it. */
  armsFold: number;
  /**
   * Forearms forward in the bar position (Step 5 on). Per Flip's
   * standing ruling the forearms ARE the bars the rider holds — one
   * steering line with the fork and the front leg; there is no
   * separate handlebar, and the item 95 mirrors ride on the arms.
   */
  armsBar: number;
  /** Head: 0 up, 1 tucked (Step 2). */
  headTuck: number;
  /** Legs: 0 standing, 1 folded to the peg line (Step 3). */
  legsFold: number;
  /** Torso tip in degrees: 0 standing, 90 on the top-frame line. */
  torsoTipDeg: number;
  /** Front end deployed (Step 5): fork + 14 in front wheel. */
  front: number;
  /** Rear wheel mounted (Step 6): the 12 in rear. */
  rear: number;
  /** Chain line fitted (Step 7). */
  chain: number;
  /** Seat up (Step 8). */
  seat: number;
  /** Drive checked (Step 9). */
  drive: number;
  /**
   * SKERI fairings worn (Step 9 — the completed form). The fairings
   * go back onto the unit for Stage Two (Flip, Dec 26, 2026): in
   * biped form they are carried shell parts and the standing figure
   * wears none of them; as the run completes, the finished moto form
   * wears them — the dressed look and body protection in that form.
   */
  fairings: number;
  /**
   * Pedals forward (Step 5 on): the item 86 Huffy crank set sits
   * forward of the seat, low — feet-forward pedaling (Flip's ruling,
   * Dec 26, 2026). In biped form the crank set parks with the
   * front-end assembly on the front panel and shows nothing extra on
   * the standing figure, so this is 0 until the front end deploys.
   * Placement is a drawing ruling; the mount and chain line stay
   * SET AT BUILD.
   */
  pedals: number;
}

/**
 * The pose builder both pose derivations share: given one value per
 * step (however timed), it composes the figure's pose from exactly
 * the same part relationships. At a binary input (each step 0 or 1)
 * the result is exactly the pose simVisualState derives for that
 * prefix — the endpoints are the model's poses, never new ones.
 */
function buildAnimPose(p: (i: number) => number): SimAnimPose {
  const p0 = p(0);
  const p1 = p(1);
  const p2 = p(2);
  const p3 = p(3);
  const p4 = p(4);
  const p5 = p(5);
  const p6 = p(6);
  const p7 = p(7);
  const p8 = p(8);
  const p9 = p(9);
  return {
    pillarsDown: p0 * (1 - p9),
    armsHang: 1 - p1,
    armsFold: p1 * (1 - p5),
    armsBar: p5,
    headTuck: p2,
    legsFold: p3,
    torsoTipDeg: 90 * p4,
    front: p5,
    rear: p6,
    chain: p7,
    seat: p8,
    drive: p9,
    pedals: p5,
    fairings: p9,
  };
}

/**
 * The figure's continuous pose for a per-step progress array, with
 * each step's motion eased on its own window (the stepped
 * animation's timing: one piece at a time, settling at each step).
 */
export function simAnimPose(progress: readonly number[]): SimAnimPose {
  return buildAnimPose((i) =>
    animEase(Math.min(1, Math.max(0, progress[i] ?? 0))),
  );
}

/**
 * The same pose for the smooth full-sequence player (below): the
 * per-step values are used as they stand, because that player's one
 * easing is applied to the whole run's sweep, not re-applied inside
 * each step's window. At any binary progress this returns exactly
 * simAnimPose's pose — the endpoints are the model's poses either
 * way; only the timing curve between them differs.
 */
export function simSmoothPose(progress: readonly number[]): SimAnimPose {
  return buildAnimPose((i) =>
    Math.min(1, Math.max(0, progress[i] ?? 0)),
  );
}

/** One animation advance: the new progress, what shows, whether settled. */
export interface SimAnimAdvance {
  progress: number[];
  /** Steps the display is showing (a prefix) — telemetry follows this. */
  shownSteps: number[];
  /** True when progress is exactly the target's binary pose. */
  done: boolean;
}

function animShownSteps(progress: readonly number[]): number[] {
  const shown: number[] = [];
  for (let i = 0; i < TRANSFORMATION_SEQUENCE.length; i += 1) {
    if ((progress[i] ?? 0) > 0) shown.push(i);
    else break;
  }
  return shown;
}

/**
 * Advance the display toward a target state by dtMs. One step moves at
 * a time, in sequence order — forward: the lowest step still to come
 * up; backward: the highest step still to come down — so a full run
 * folds through every step in order and a step back unwinds one piece.
 * Retargeting mid-flight (an interruption) is safe: the same advance
 * walks from wherever the display is to the new true state and
 * settles exactly on it.
 */
export function simAnimAdvance(
  current: readonly number[],
  targetSteps: readonly number[],
  dtMs: number,
): SimAnimAdvance {
  const n = TRANSFORMATION_SEQUENCE.length;
  const targetCount = Math.min(n, Math.max(0, targetSteps.length));
  const progress: number[] = [];
  for (let i = 0; i < n; i += 1) {
    progress.push(Math.min(1, Math.max(0, current[i] ?? 0)));
  }
  const move = Math.max(0, dtMs) / SIM_ANIM_STEP_MS;
  if (move > 0) {
    let idx = -1;
    for (let i = 0; i < targetCount; i += 1) {
      if (progress[i] < 1) {
        idx = i;
        break;
      }
    }
    if (idx >= 0) {
      progress[idx] = Math.min(1, progress[idx] + move);
    } else {
      for (let i = n - 1; i >= targetCount; i -= 1) {
        if (progress[i] > 0) {
          idx = i;
          break;
        }
      }
      if (idx >= 0) progress[idx] = Math.max(0, progress[idx] - move);
    }
  }
  let done = true;
  for (let i = 0; i < n; i += 1) {
    const want = i < targetCount ? 1 : 0;
    if (progress[i] !== want) {
      done = false;
      break;
    }
  }
  return { progress, shownSteps: animShownSteps(progress), done };
}

/**
 * The state the telemetry strip reads while the figure is mid-motion:
 * the true state, with the applied steps replaced by the steps the
 * display is currently showing. The load check follows the shown
 * steps exactly as the model consults it — present from the shown
 * Step 8 on, at the model's own design case. Once the advance settles,
 * this equals the true state in every field simVisualState reads.
 */
export function simAnimDisplayState(
  state: EvolveSimulationState,
  progress: readonly number[],
): EvolveSimulationState {
  const shownSteps = animShownSteps(progress);
  return {
    ...state,
    appliedSteps: shownSteps,
    phase: phaseFor(shownSteps),
    loadCheck: shownSteps.includes(8)
      ? checkLoad(SIM_LOAD_CASE.riderLb, SIM_LOAD_CASE.cargoLb)
      : null,
  };
}

// ---------------------------------------------------------------------------
// Turntable — drawn views of the finished moto form (Flip, Dec 26, 2026)
// ---------------------------------------------------------------------------
//
// Flip wants to spin the figure and inspect it from all sides — at
// ANY point of the sequence, not only once the run completes (his
// Dec 26, 2026 ruling: before he evolves also, and step by step).
// The views are DRAWN schematics from the design record (blueprint
// package, Dec 26, 2026) — side, front, back, other side — labeled
// as simulation views, rendered for the current state from the same
// pose the side view uses. They are not a 3D model and they invent
// nothing: at rest the front is the biped's front — the 16 in red
// front plate with the phone dock window centered and the
// fingerprint in the middle — and the back is the 21 in black back
// structure; at the finished form the views are the moto's: wheels
// 14 in front / 12 in rear, the forearms in the bar position with
// the item 95 mirrors on the arms in every view where the arms
// show, the item 86 pedals forward of the seat. Changing steps
// keeps the chosen view; it re-renders the new state.

export type SimSpinView = 'side' | 'front' | 'back' | 'other-side';

/** The turntable order: side -> front -> back -> other side. */
export const SIM_SPIN_VIEWS: readonly SimSpinView[] = [
  'side',
  'front',
  'back',
  'other-side',
];

export const SIM_SPIN_LABELS: Record<SimSpinView, string> = {
  side: 'Side',
  front: 'Front',
  back: 'Back',
  'other-side': 'Other side',
};

/**
 * The completed moto form, as a predicate. (Before Flip's Dec 26,
 * 2026 turntable ruling this gated the Spin controls; the turntable
 * now lives at every state — see simTurntableAvailable — and this
 * remains the model's name for the finished form, which the panel
 * uses to label what the views are showing.)
 */
export function simSpinAvailable(state: EvolveSimulationState): boolean {
  return state.phase === 'moto';
}

/**
 * The turntable — drawn front / back / other-side views of the
 * CURRENT state, plus the Spin auto-cycle — is available at EVERY
 * state of the sequence: the standing biped form, every intermediate
 * fold state, and the finished moto form (Flip's ruling, Dec 26,
 * 2026: "will it spin before he evolves also — and step by step, when
 * you do it one at a time?"). The views render the same pose the side
 * view renders, so they exist wherever the side view does. Changing
 * steps never forces the chosen view back to the side; the view
 * stays picked and re-renders the new state.
 */
export function simTurntableAvailable(
  state: EvolveSimulationState,
): boolean {
  // Every state the model can produce has a pose, and therefore
  // drawn views. The parameter is the rule's subject, not a gate.
  return state.appliedSteps.length >= 0;
}

/** The next turntable view, wrapping back to the side view. */
export function simSpinNext(view: SimSpinView): SimSpinView {
  const i = SIM_SPIN_VIEWS.indexOf(view);
  return SIM_SPIN_VIEWS[(i + 1) % SIM_SPIN_VIEWS.length];
}

// ---------------------------------------------------------------------------
// Run playback — the full run and the full unwind, dealt one step at
// a time on the animation clock (Flip's phone-test fix, Dec 26, 2026)
// ---------------------------------------------------------------------------
//
// Flip's phone test of the animated visual: pressing EVOLVE landed
// the finished bike in one jump ("boom it evolves completely"), and
// Reset jumped back the same way. The cause: simRunAll / simRunBack /
// simReset each produce the END state in a single call, so a panel
// that applies them directly shows the finished run instantly —
// position, locks, log, end-state report and all — and the only thing
// left to animate was the figure's private display progress chasing
// a state that had already landed.
//
// These helpers return a run as the sequence of states the model's
// own step functions produce on the way there, so the panel can
// apply one state per SIM_ANIM_STEP_MS and the whole panel walks
// through the run in sequence, telemetry following each shown step.
// Every element is a true model state: the forward sequence's
// applied steps are the prefixes 0..k in order, and its last element
// IS simRunAll's end state (the same simStepForward chain simRunAll
// composes); the unwind sequence's applied steps shrink one step at
// a time in reverse, and its last element IS simRunBack's end state
// — the zero state, no steps applied. A playback holds no state of
// its own: interrupting it just stops dealing, and the panel is left
// sitting on whichever true state was last applied.

/**
 * The full Evolve run as a playback: the states produced by applying
 * simStepForward one step at a time until the sequence completes.
 * Empty when the state is already fully evolved.
 */
export function simRunAllPlayback(
  state: EvolveSimulationState,
): EvolveSimulationState[] {
  const states: EvolveSimulationState[] = [];
  let s = state;
  while (s.appliedSteps.length < TRANSFORMATION_SEQUENCE.length) {
    s = simStepForward(s);
    states.push(s);
  }
  return states;
}

/**
 * The full unwind as a playback: the states produced by applying
 * simStepBack one step at a time until no steps remain — the reset
 * path, animated. Its last element is the zero state (appliedSteps
 * empty, phase biped), exactly simRunBack's end state. Empty when
 * the state is already at rest.
 */
export function simResetPlayback(
  state: EvolveSimulationState,
): EvolveSimulationState[] {
  const states: EvolveSimulationState[] = [];
  let s = state;
  while (s.appliedSteps.length > 0) {
    s = simStepBack(s);
    states.push(s);
  }
  return states;
}

// ---------------------------------------------------------------------------
// Smooth full-sequence play — the whole run at once, like a video
// (Flip, Dec 26, 2026, additive)
// ---------------------------------------------------------------------------
//
// Flip's second run mode, commissioned after the stepped playback
// landed: the panel already had the step-by-step animation (one
// piece at a time on the 1400 ms clock — "pretty cool," kept exactly
// as it is), and he asked for the other one: "the whole sequence at
// once," played like a video, the figure flowing through the motion
// instead of advancing in discrete step jumps.
//
// The honesty rules are the stepped playback's, unchanged:
//
// - The MODEL still advances only through its true step states. A
//   smooth run is built from the same playback sequences
//   (simRunAllPlayback going forward, simResetPlayback coming back),
//   and the panel applies those exact states, in order, as the sweep
//   passes each step boundary. No frame of the smooth player ever
//   writes a non-step state into the model.
// - The interpolation is VISUAL ONLY, and it stays between the
//   model's own step poses: a frame's progress is one value per
//   model step, fed through the same pose builder the stepped
//   animation uses (simSmoothPose). Adjacent steps crossfade — the
//   next piece starts moving before the current one quite finishes —
//   which is what makes it flow like a video instead of ticking.
//   No pose is invented: at the sweep's start the progress IS the
//   start state's binary pose, at its end it IS the end state's,
//   exactly.
// - Telemetry and gates follow the true step the motion is passing
//   through, the same display-state derivation the stepped animation
//   uses (simAnimDisplayState over the frame's progress).
// - The run ends EXACTLY on simRunAll's end state; the smooth reset
//   ends EXACTLY on the zero state — the last state of the playback
//   sequence is applied, and the final frame's progress is that
//   state's binary pose, bit for bit.
// - Interrupting (any step / run / reset control) cancels the sweep
//   and acts on the nearest settled true state — the state at the
//   last step boundary the sweep fully passed, which is the state
//   the model is already holding (frame.settledCount names it).

/**
 * Milliseconds for one full smooth sweep of all ten steps. A partial
 * sweep (fewer steps to traverse) scales in proportion, so the
 * sweep's speed is the same whatever the run's length. Flip asked
 * for a video-like run comparable to the stepped playback's ~14 s;
 * 12 s sits in that band with the crossfade's gentler motion.
 */
export const SIM_SMOOTH_RUN_MS = 12000;

/**
 * How wide one step's motion window is, in step units, inside the
 * sweep. At 1 the steps would tile end to end (the stepped feel);
 * at 1.5 each step's motion overlaps the next step's start by half
 * a step, so the figure is almost always moving in two places at
 * once and never pauses at a boundary — the video feel.
 */
export const SIM_SMOOTH_CROSSFADE = 1.5;

/** A smooth run, ready to play: its true states and its timing. */
export interface SimSmoothRun {
  /** The playback sequence — every state a true model state. */
  states: EvolveSimulationState[];
  /** Applied-steps count the sweep starts from. */
  fromCount: number;
  /** Applied-steps count the sweep ends on. */
  toCount: number;
  /** Total sweep duration, proportional to the steps traversed. */
  durationMs: number;
}

/**
 * Build a smooth run from a state: forward deals the full Evolve
 * (simRunAllPlayback), back deals the full unwind
 * (simResetPlayback — the same sequence, reversed). Null when there
 * is nothing to traverse (already at the form the direction names).
 */
export function simSmoothRun(
  state: EvolveSimulationState,
  direction: 'forward' | 'back',
): SimSmoothRun | null {
  const states =
    direction === 'forward'
      ? simRunAllPlayback(state)
      : simResetPlayback(state);
  if (states.length === 0) return null;
  const fromCount = state.appliedSteps.length;
  const toCount = states[states.length - 1].appliedSteps.length;
  return {
    states,
    fromCount,
    toCount,
    durationMs:
      (Math.abs(toCount - fromCount) * SIM_SMOOTH_RUN_MS) /
      TRANSFORMATION_SEQUENCE.length,
  };
}

/** One frame of a smooth run, at an elapsed time into the sweep. */
export interface SimSmoothFrame {
  /**
   * Per-step display progress (0..1 per step) — visual only. At
   * elapsed 0 it is exactly the start state's binary pose; at the
   * duration it is exactly the end state's.
   */
  progress: number[];
  /**
   * The applied-steps count of the nearest settled true state — the
   * last step boundary the sweep has fully passed. The model should
   * be holding exactly that state; an interrupt acts on it.
   */
  settledCount: number;
  /** True once the sweep has reached the end state. */
  done: boolean;
}

/**
 * The frame of a smooth run at elapsedMs. One easing (the module's
 * smoothstep) is applied to the whole sweep, so the run starts and
 * settles gently; inside the sweep, each step's window is
 * SIM_SMOOTH_CROSSFADE step-units wide and the windows are spaced
 * one step apart, so consecutive steps crossfade. The same frame
 * math runs both directions — a smooth reset is this sweep with
 * fromCount above toCount, unwinding the same windows in reverse.
 */
export function simSmoothFrameAt(
  run: Pick<SimSmoothRun, 'fromCount' | 'toCount' | 'durationMs'>,
  elapsedMs: number,
): SimSmoothFrame {
  const n = TRANSFORMATION_SEQUENCE.length;
  const { fromCount, toCount, durationMs } = run;
  const span = Math.abs(toCount - fromCount);
  const t =
    durationMs <= 0
      ? 1
      : Math.min(1, Math.max(0, elapsedMs / durationMs));
  const e = animEase(t);
  const forward = toCount >= fromCount;
  const progress: number[] = [];
  for (let i = 0; i < n; i += 1) progress.push(i < fromCount ? 1 : 0);
  if (span > 0) {
    const denom = span + SIM_SMOOTH_CROSSFADE - 1;
    const width = SIM_SMOOTH_CROSSFADE / denom;
    for (let j = 0; j < span; j += 1) {
      const start = j / denom;
      const local = Math.min(1, Math.max(0, (e - start) / width));
      if (forward) {
        progress[fromCount + j] = local;
      } else {
        progress[fromCount - 1 - j] = 1 - local;
      }
    }
  }
  // The nearest settled true state: going forward, the steps whose
  // progress has fully arrived; coming back, the steps not yet fully
  // unwound. At both ends of the sweep this is exact.
  let settledCount: number;
  if (t >= 1) {
    settledCount = toCount;
  } else if (forward) {
    settledCount = 0;
    while (
      settledCount < n &&
      progress[settledCount] === 1
    ) {
      settledCount += 1;
    }
    settledCount = Math.min(
      toCount,
      Math.max(fromCount, settledCount),
    );
  } else {
    settledCount = n;
    while (settledCount > 0 && progress[settledCount - 1] === 0) {
      settledCount -= 1;
    }
    settledCount = Math.max(
      toCount,
      Math.min(fromCount, settledCount),
    );
  }
  return { progress, settledCount, done: t >= 1 };
}

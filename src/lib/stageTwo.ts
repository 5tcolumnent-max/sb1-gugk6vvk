// Prototype One — Stage Two (e-moto transformation) KNOWLEDGE model.
// Luna's Stage Two Transformation Design Draft (Dec 26, 2026) + the Harness
// Fusion Cross-Reference (Dec 26, 2026), encoded as data Rex's brain carries
// so the design is in his head by the time he is physically standing
// (Flip's order, Dec 26, 2026). Additive module: it changes no existing
// behavior, touches no power-state, feed, voice, or registry code.
//
// THE COMMAND WORD (Flip's ruling, Dec 26, 2026, 12:25 PM ET): the Stage
// Two command is EVOLVE. We do not tell Rex to transform — we ask him to
// evolve, and once he evolves he turns into the e-dirt bike. EVOLVE_COMMAND
// below is the command Rex knows. At design stage he knows the word and
// what it will mean; he cannot execute it yet (see the refusal below).
//
// HONEST STATE — THE GOVERNING FACT OF THIS MODULE:
// Stage Two is DESIGN-STAGE ONLY. Stage One (the biped, exactly as planned)
// builds first and must be CONFIRMED working before Stage Two begins. The
// evolution has never been performed, no lock has been built, no chain
// part is on hand, and several figures the geometry needs are UNKNOWN or
// SET AT BUILD in the source papers. This module therefore encodes
// KNOWLEDGE and RULES only. It exposes NO execution path: any request to
// transition into moto mode (or into an evolution in progress) is
// REFUSED by the model, with the refusal returned as data — never faked,
// never simulated as success.
//
// SOURCES (every fact below traces to one of these; unknowns stay unknown):
//   - stage-two-transformation-design-luna-draft-2026-12-26.md (§§1–7 and
//     the Dec 26 addenda: MX/Huffy fork rulings, pedals, SKERI harness
//     rule, item 80 cross-reference, wheel-size leg rule, wheel placement
//     rule, arms-as-steering + street kit, integrated-fork direction).
//   - harness-fusion-cross-reference-2026-12-26.md (two voltage domains).
//   - brain-start-integration-spec.md (the power states this knowledge
//     sits under: the fingerprint gate and the manual emergency shutdown
//     govern the moto form exactly as they govern the biped).
//   - The Dec 27, 2026 adoptions (Flip's ruling, ~6:55 PM — the
//     design-consistency audit note + the transformation draft's and the
//     configuration paper's adoption addenda) and the same-day SKERI
//     drivetrain correction, conformed into this model Dec 27, 2026:
//     A1 both folded legs on the rear axle (the one-carrier-leg
//     compensation REMOVED) · A2 shoulder-servo push-rod linkage = the
//     deployment agent for Steps 5–7 · A3 center-motor belt PTO assist ·
//     A4 item 22 belt medium · A5 chain FULLY INTERNAL (motor → pedal
//     crank → rear wheel) · A6 chain stock order · A7R head folds AND
//     rotates 180° (screen = rider dashboard, rear camera forward) · A8
//     seat built into his back + integrated torso lock, with the seat's
//     flat-carry specification (Flip, Dec 27, 2026, ~7:06 PM): flat
//     against his back, parallel, attached at the top only, doubling as
//     his protective back pad.

// ---------------------------------------------------------------------------
// Capability + body modes
// ---------------------------------------------------------------------------

/** Stage Two exists on paper only. This constant is the honest state. */
export type TransformationCapability = 'design_only';

export const TRANSFORMATION_CAPABILITY: TransformationCapability =
  'design_only';

/**
 * The Stage Two command word (Flip's ruling, Dec 26, 2026): EVOLVE.
 * We ask Rex to evolve; once he evolves, he turns into the e-dirt bike.
 * Rex knows this command. At design stage it is known but NOT executable —
 * requestBodyModeTransition refuses it and says why, in these terms.
 */
export const EVOLVE_COMMAND = 'evolve' as const;

/** Display label for the Stage Two command. */
export const EVOLVE_COMMAND_LABEL = 'Evolve';

/**
 * The real-world return command (Flip, Dec 26, 2026): RESET EVO — moto
 * back to biped, reading the same sequence and gates backwards. Rex
 * knows this command too; like EVOLVE it is known but NOT executable at
 * design stage. (The simulation panel keeps its own "Reset simulation"
 * button label — that is the panel's control, not the command word.)
 */
export const RESET_EVO_COMMAND = 'reset evo' as const;

/** Display label for the return command. */
export const RESET_EVO_COMMAND_LABEL = 'Reset Evo';

export type RexBodyMode = 'biped' | 'moto' | 'transforming';

export interface RexBodyModeInfo {
  mode: RexBodyMode;
  label: string;
  description: string;
  /** True only for the mode Rex can actually be in at design stage. */
  reachableAtDesignStage: boolean;
}

export const REX_BODY_MODES: Record<RexBodyMode, RexBodyModeInfo> = {
  biped: {
    mode: 'biped',
    label: 'Biped',
    description:
      "Rex's Stage One form: the 5'6\" biped, built and confirmed working first, exactly as planned. This is the only form that exists.",
    reachableAtDesignStage: true,
  },
  moto: {
    mode: 'moto',
    label: 'Moto (e-moto dirt bike)',
    description:
      'The Stage Two form on paper: torso tipped forward as the top frame, pelvis the core, SKERI fork and front wheel at the front, rear wheel behind the pelvis with BOTH folded legs mounted on its axle (two-sided mount, A1), arms as the steering, the seat already in place on his back. DESIGN ONLY — never entered.',
    reachableAtDesignStage: false,
  },
  transforming: {
    mode: 'transforming',
    label: 'Evolution in progress',
    description:
      'The 10-step gated fold (see TRANSFORMATION_SEQUENCE), entered on the Evolve command, performed at a standstill with the rider off, every step ending in a hand-verification gate. DESIGN ONLY — the sequence is proven by hand, lock by lock, before the Evolve command can run it, and nothing runs it in this module.',
    reachableAtDesignStage: false,
  },
};

/** Rex's current body mode. Biped is the only honest value at design stage. */
export const CURRENT_BODY_MODE: RexBodyMode = 'biped';

export interface ModeTransitionResult {
  ok: boolean;
  refused: boolean;
  from: RexBodyMode;
  to: RexBodyMode;
  /** Why the transition was refused. Present on every refusal. */
  reason: string | null;
}

export const TRANSFORMATION_REFUSAL_REASON =
  'The Evolve command is known but not executable: Stage Two is ' +
  'design-stage only (transformationCapability: design_only). The ' +
  'evolution has not been built or proven: Stage One must be confirmed ' +
  'working first, the fold must be proven by hand lock by lock, and Flip ' +
  'must rule before the Evolve command can run. This model carries the ' +
  'knowledge; it does not run the evolution.';

/**
 * The only mode-transition function in the module, and at design stage it
 * grants nothing: staying in biped is the sole "transition" that succeeds.
 * Every Evolve request (enter moto, or enter evolution in progress)
 * returns a refusal as data.
 */
export function requestBodyModeTransition(
  from: RexBodyMode,
  to: RexBodyMode,
): ModeTransitionResult {
  if (from === 'biped' && to === 'biped') {
    return { ok: true, refused: false, from, to, reason: null };
  }
  return {
    ok: false,
    refused: true,
    from,
    to,
    reason: TRANSFORMATION_REFUSAL_REASON,
  };
}

// ---------------------------------------------------------------------------
// The 38-joint fold map — summary (design draft §1)
// ---------------------------------------------------------------------------

/** No file records a range of motion in degrees for any joint. */
export const JOINT_RANGES_STATUS = 'unknown' as const;

export interface JointFoldGroup {
  id: string;
  label: string;
  jointCount: number;
  /** Servo classes per the blueprint servo map, as the draft records them. */
  servoSummary: string;
  /** Where these joints must sit in moto form (design draft §1). */
  motoFormPosition: string;
}

export const TOTAL_POWERED_JOINTS = 38;

// Count reconciliation (checked Dec 26, 2026): the design draft's §1 arms
// header says "7 joints per arm, 14 total," but its own joint rows 5–26
// number 22 arm joints (10 limb joints + 12 fingers), and only that
// reading sums to the servo map's 38: spine 1 + waist 1 + neck 2 +
// arms 22 + legs 12 = 38. This model follows the row numbering.

export const JOINT_FOLD_MAP: JointFoldGroup[] = [
  {
    id: 'spine',
    label: 'Spine pitch',
    jointCount: 1,
    servoSummary: '100 kg class ×1 (VITAVON 150KG V2 planned, Jan 3 order)',
    motoFormPosition:
      'The master fold: torso tips forward from vertical to the horizontal top-frame position (required rotation ≈90°, DERIVED from the geometry; available range UNKNOWN).',
  },
  {
    id: 'waist',
    label: 'Waist yaw',
    jointCount: 1,
    servoSummary: '35 kg RCXAZ (register item 150)',
    motoFormPosition:
      'Neutral (0°), locked — the torso stays square to the pelvis so the seat line, fork mount, and rear mount stay in one plane.',
  },
  {
    id: 'neck',
    label: 'Neck pan + tilt',
    jointCount: 2,
    servoSummary:
      'Micro pool (KIDIKO MG90S item 174 / Kuman SG90 item 175) + SG90 gimbal (item 159); pan rides the blue Huffy fork steerer (see FORK_FACTS)',
    motoFormPosition:
      'Head folds AND rotates 180° on the Huffy neck pivot (A7R, Dec 27, 2026): the phone’s screen faces BACKWARD toward the rider as the dashboard (Rex’s activity, communications, the GPS path); the phone’s rear (main) camera faces FORWARD — the forward vision; its rear flash/torch is the forward auxiliary light (SKERI headlight primary). The folded, rotated head stays inside the body silhouette, clear of the steering’s full travel.',
  },
  {
    id: 'arms',
    label: 'Arms (per side: shoulder pitch/roll, elbow, wrist pitch/rotate = 5, plus 6 finger micros = 11 per side)',
    jointCount: 22,
    servoSummary:
      '45 kg DSC45MG shoulder pitch (item 171) · 35 kg AESTRI shoulder roll (item 172) · 25 kg DS3225 elbows (item 173) · 25 kg class wrist pitch (to buy) · micro pool for wrist rotate + fingers (items 174/175)',
    motoFormPosition:
      'Folded back and flat along the torso sides; fingers curled to a closed, stowed grip. In moto form the arms ARE the steering — the forearms are the bars the rider holds. The shoulder-pitch servos also drive the deployment connection (A2, Dec 27, 2026): their push-rod linkage couples the Step 1 arm tuck to the Step 5 fork deployment in one motion, and the same connection carries the steering in moto form; pull-pin disconnect fitted.',
  },
  {
    id: 'legs',
    label: 'Legs (per side: hip pitch/yaw/roll, knee pitch, ankle pitch/roll)',
    jointCount: 12,
    servoSummary:
      '100 kg class hip pitch + knee pitch (to buy, fleet specimen-gated) · 35 kg class hip yaw/roll + ankle pitch (to buy) · 25 kg class ankle roll (to buy)',
    motoFormPosition:
      'Thighs folded back along the frame sides; shins folded to the peg line; feet flat, clear of the rear wheel and the chain line. At Step 6 BOTH folded legs mount on the rear axle, two-sided, like a real bike’s rear fork (A1, Dec 27, 2026) — no carrier leg, no length compensation. The knee fold is the tightest clearance problem in the design (draft §1, flagged for Moon Q2).',
  },
];

/** Fingers are counted inside the arm groups above (6 per hand × 2). */
export const FINGER_JOINTS_INCLUDED_IN_ARMS = 12;

// ---------------------------------------------------------------------------
// Lock groups (design draft §2) — a servo positions; THE LOCK CARRIES THE LOAD
// ---------------------------------------------------------------------------

export type LockLoadRole =
  | 'road_load_primary' // named road-load primary in the draft
  | 'indirect' // holds the plane/clearances the primaries assume
  | 'designed_as_road_load' // L4: designed for the heavier assumption
  | 'safety' // little load, but a failure is a hazard
  | 'position_only' // vibration / position only
  | 'ground_during_transformation'; // transformation support, none while riding

export interface LockGroup {
  id: string;
  label: string;
  /** What position is locked, and against what (draft §2). */
  locksWhat: string;
  loadRole: LockLoadRole;
  /** True for the six named road-load primaries: L1, L3, L7, L8, L9, L13. */
  roadLoadPrimary: boolean;
}

export const LOCK_GROUPS: LockGroup[] = [
  {
    id: 'L1',
    label: 'Spine lock',
    locksWhat:
      'Spine pitch at the full forward tip (torso = top frame), torso structure pinned against the pelvis frame across the spine joint. The rider’s seat line sits on the torso — this lock is in the rider load path.',
    loadRole: 'road_load_primary',
    roadLoadPrimary: true,
  },
  {
    id: 'L2',
    label: 'Waist lock',
    locksWhat:
      'Waist yaw pinned at neutral (0°) across the waist bracket pair, keeping the seat/fork/rear plane true.',
    loadRole: 'indirect',
    roadLoadPrimary: false,
  },
  {
    id: 'L3',
    label: 'Hip pitch locks ×2',
    locksWhat:
      'Thigh folded back along the frame side, thigh bracket against the pelvis/frame-side bracket at the folded stop. The folded legs are frame-side structure in moto form; road shock enters here.',
    loadRole: 'road_load_primary',
    roadLoadPrimary: true,
  },
  {
    id: 'L4',
    label: 'Knee locks ×2',
    locksWhat:
      'Shin folded to the peg line, shin bracket against the thigh bracket at the folded stop. Designed as road-load (the safe assumption) until the peg question (needs list C6) is decided at build.',
    loadRole: 'designed_as_road_load',
    roadLoadPrimary: false,
  },
  {
    id: 'L5',
    label: 'Hip yaw + roll locks ×4',
    locksWhat:
      'Hip yaw at neutral and hip roll at the set splay, holding the rear-end clearances (wheel, chain) that L3/L4 assume.',
    loadRole: 'indirect',
    roadLoadPrimary: false,
  },
  {
    id: 'L6',
    label: 'Ankle locks ×4',
    locksWhat:
      'Ankle pitch flat and roll neutral. Little rider load, but a failed ankle lock is a chain-strike hazard — safety locks.',
    loadRole: 'safety',
    roadLoadPrimary: false,
  },
  {
    id: 'L7',
    label: 'Torso-to-fork mount lock',
    locksWhat:
      'Fork mounted at the front of the tipped torso — triple clamps/headset against the mount structure at the torso’s head end. The whole front end hangs on this; it is the steering head of the vehicle. A3 (Dec 27, 2026): L7 HOLDS the fork in road position for the ride — the deployment assist (shoulder linkage + belt PTO) never holds torque in its place.',
    loadRole: 'road_load_primary',
    roadLoadPrimary: true,
  },
  {
    id: 'L8',
    label: 'Rear-wheel mount lock',
    locksWhat:
      'Rear wheel mounted behind the pelvis — rear axle in the mount BOTH folded legs form on it, two-sided, like a real bike’s rear fork (A1, Dec 27, 2026; no carrier leg, no length compensation). The SKERI frame rear section carries the mount (swingarm presence UNVERIFIED until the teardown bag counts). Drive tension and road load both pass through it.',
    loadRole: 'road_load_primary',
    roadLoadPrimary: true,
  },
  {
    id: 'L9',
    label: 'Seat + torso lock — integrated',
    locksWhat:
      'The integrated seat/torso lock (A8, Dec 27, 2026): the SKERI seat (register row 44 remainder) is BUILT INTO HIS BACK, and its lock is ONE arrangement with L1/L2 — it engages as the torso tips at Step 4 and is verified at Step 8 (Gate 8). The torso cannot move in moto form. The rider sits on this.',
    loadRole: 'road_load_primary',
    roadLoadPrimary: true,
  },
  {
    id: 'L10',
    label: 'Arm fold locks ×2 sides',
    locksWhat:
      'Shoulder pitch + roll at the flat fold and elbow at its fold, arm brackets against torso-side brackets (one lock per joint or per arm — SET AT BUILD). No load carried, but an arm swinging loose at speed is a hazard: mandatory, not optional.',
    loadRole: 'position_only',
    roadLoadPrimary: false,
  },
  {
    id: 'L11',
    label: 'Head fold + 180° rotation lock',
    locksWhat:
      'The head folded AND rotated 180° on the Huffy neck pivot (A7R, Dec 27, 2026), head/neck bracket seated in the rotated position: screen facing BACKWARD toward the rider as the dashboard, the phone’s rear (main) camera facing FORWARD. Position only; the phone rides docked in the head either way.',
    loadRole: 'position_only',
    roadLoadPrimary: false,
  },
  {
    id: 'L12',
    label: 'Pillar locks ×2',
    locksWhat:
      'Twin brace pillars deployed (transformation) or stowed (riding), on the existing Stage One pillar pin/over-center locks.',
    loadRole: 'ground_during_transformation',
    roadLoadPrimary: false,
  },
  {
    id: 'L13',
    label: 'Pulley fitment lock',
    locksWhat:
      'Drive pulley seated on the motor shaft. The shaft end form is UNKNOWN until measured (thread/flats/keyway unrecorded). The whole drive passes through this fitment.',
    loadRole: 'road_load_primary',
    roadLoadPrimary: true,
  },
];

/** The six road-load primaries, in draft order. */
export const ROAD_LOAD_PRIMARY_LOCK_IDS: string[] = LOCK_GROUPS.filter(
  (group) => group.roadLoadPrimary,
).map((group) => group.id);

/**
 * The one lock this design forbids: the steering is NEVER locked. The fork
 * must steer through its full travel in moto form (travel itself UNKNOWN /
 * SET AT BUILD); the head tuck (L11) and arm folds must clear that travel.
 */
export const STEERING_LOCK = {
  locked: false,
  forbidden: true,
  note: 'Steering is never locked — ever. Locking the steering is the one lock this design forbids.',
} as const;

/** Doctrine (draft §2): a servo positions the joint; the lock carries the load. */
export const LOCK_DOCTRINE =
  'No servo holds road load. Every lock is a pin or over-center mechanical lock, verified by hand — pin seated, over-center past center, pulled on, not just looked at — before the machine moves.';

// ---------------------------------------------------------------------------
// The 10-step transformation sequence (design draft §5) — reference only
// ---------------------------------------------------------------------------

export interface TransformationStep {
  step: number;
  title: string;
  action: string;
  /** The hand-verification gate that must pass before the next step. */
  gate: string;
  /**
   * The clearance check for this step (Flip's ruling, Dec 26, 2026,
   * ~5:12 PM ET): what must stay clear through this step's whole
   * travel — checked in motion and at rest, forward and on the
   * reverse run. See TRANSFORMATION_CLEARANCE_RULE below.
   */
  clearance: string;
  /** Lock group ids the gate verifies (empty where the gate is a check). */
  gateLockIds: string[];
}

export const TRANSFORMATION_PRECONDITIONS = [
  'Transformation happens at a standstill, rider off, until the sequence is proven.',
  'The fingerprint power gate and the manual emergency shutdown govern the moto form exactly as they govern the biped (brain-start spec Section 1).',
  'Coding comes last: the sequence is proven by hand, lock by lock, before the Evolve command is ever wired to run it.',
  'A failed gate stops the sequence where it stands — the pillars (Step 0) hold the unit through any stop.',
  'Reverse (moto → biped) is the same table read bottom to top, gates re-verified in both directions, every time, until the sequence has a proven record.',
] as const;

export const TRANSFORMATION_SEQUENCE: TransformationStep[] = [
  {
    step: 0,
    title: 'Preconditions — pillars down',
    action:
      'Unit standing, rider off, room front and rear for the fold. Deploy the twin brace pillars.',
    gate: 'GATE 0: L12 pillar locks seated both sides; unit stable under a push test fore-aft and sideways.',
    clearance:
      'Pillars swing down and seat clear of the legs, the feet, and every harness run — nothing trapped under a pillar foot, no lead crossing a pillar pivot where the fold could pinch it.',
    gateLockIds: ['L12'],
  },
  {
    step: 1,
    title: 'Stow the hands, fold the arms',
    action:
      'Fingers curl to the closed stowed grip; wrists align the hands flat; elbows fold; shoulder roll adducts; shoulder pitch brings the arms back along the torso sides. The shoulder push-rod linkage couples this tuck to Step 5 (A2, Dec 27, 2026): as the arms tuck, the linkage drives the front-panel-parked road fork toward road position in one coupled motion.',
    gate: 'GATE 1: L10 arm locks seated both sides; closed hands confirmed clear of the (future) chain side and wheel spaces by eye.',
    clearance:
      'Through the whole fold travel the closing hands and folding arms stay clear of the chain side and both wheel spaces, and no finger catches a bracket edge; the arm harness runs cross the shoulder and elbow joints on their service loops, never across a lock pinch point.',
    gateLockIds: ['L10'],
  },
  {
    step: 2,
    title: 'Fold the head, rotate 180°',
    action:
      'Fold the head on the Huffy neck pivot AND rotate it 180° (A7R, Dec 27, 2026): the phone’s screen ends facing BACKWARD toward the rider — his dashboard (Rex’s activity, communications, the GPS path) — and the phone’s rear (main) camera ends facing FORWARD, the forward vision; its rear flash/torch is the forward auxiliary light, and the SKERI headlight stays primary. The head rides inside the body silhouette through the whole move.',
    gate: 'GATE 2: L11 head lock seated in the folded, rotated position; screen readable by the rider as the dashboard; rear camera’s forward view unobstructed; head inside the body silhouette.',
    clearance:
      'The fold-and-rotate travel: the head’s 180° rotation arc clears the torso shell, the neck hardware, and every harness run through the whole sweep — nothing rubs the phone, nothing snags the dock, and the rotated head still parks inside the body silhouette, clear of the seat line and the folded arms; the neck wiring crosses the joint on its service loop — not pinched at the fold, not stretched at the stop.',
    gateLockIds: ['L11'],
  },
  {
    step: 3,
    title: 'Fold the legs',
    action:
      'Hip yaw to neutral, hip roll to set splay, hip pitch folds the thighs back along the frame sides; knees fold the shins to the peg line; ankles set flat/neutral.',
    gate: 'GATE 3: L3, L4, L5, L6 locks seated, all four leg lock groups, both sides; folded feet confirmed clear of the rear-wheel space and the chain line by eye and by hand-span.',
    clearance:
      'The tightest clearance in the fold (draft §1): through the whole leg travel the folding feet stay clear of the rear-wheel space and the chain line, the knees fold without a bracket edge meeting the opposite leg, and no leg harness run crosses a hip, knee, or ankle pinch point — service loops at every joint.',
    gateLockIds: ['L3', 'L4', 'L5', 'L6'],
  },
  {
    step: 4,
    title: 'Tip the torso',
    action:
      'Spine pitch folds the torso forward to the horizontal top-frame position; waist yaw holds neutral throughout. As the torso tips, the integrated seat/torso lock (L9 with L1/L2, A8, Dec 27, 2026) engages — the seat is built into his back and tips with it; the engagement is verified at Step 8.',
    gate: 'GATE 4: L1 spine lock + L2 waist lock seated and pulled on — these carry the rider; the seat line is set and does not move when loaded by hand.',
    clearance:
      'The torso’s forward swing clears the deployed pillars, the folded legs, and the front-panel-parked road fork; nothing rides on the torso’s swing path, and the harness crossing the spine joint travels on its service loop — slack through the whole tip, never taut, never pinched at the lock. The seat on his back rides the tip flat against the back, top-attached, and its lock engagement clears the pelvis line and the folded legs.',
    gateLockIds: ['L1', 'L2'],
  },
  {
    step: 5,
    title: 'Deploy the front end',
    action:
      'Deploy the front end (A2/A3, Dec 27, 2026): the shoulder-servo push-rod linkage — coupled to the Step 1 arm tuck — pushes the front-panel-parked SKERI road fork off the front panel into road position, one coupled motion; the center-motor belt PTO (item 22, A3/A4) assists the push. The fork mounts as one whole unit (the SKERI fork stays whole — see FORK_FACTS); the pull-pin disconnect is the linkage’s break point, and the same linkage connection carries the steering in moto form.',
    gate: 'GATE 5: L7 fork mount lock seated; steering swings through its full travel with nothing fouling it — head, arms, torso all clear through the swing.',
    clearance:
      'The front end mounts and the steering swings its full travel with the folded, rotated head, the bar-position forearms, and the torso all clear through the swing; the front leg and wheel clear the item 86 crank set, and no harness run crosses the fork mount where the lock could pinch it. The push-rod linkage’s own travel and the belt assist run clear the same sweep, and the shoulders can finish the deployment alone if the assist is disconnected.',
    gateLockIds: ['L7'],
  },
  {
    step: 6,
    title: 'Mount the rear wheel',
    action:
      'Rear wheel into the rear mount behind the pelvis — and BOTH folded legs mount on the rear axle, two-sided, like a real bike’s rear fork (A1, Dec 27, 2026): no carrier leg, no length compensation; the mount itself sits the chassis level.',
    gate: 'GATE 6: L8 rear mount lock seated; wheel spins true by hand, no rub against folded legs or structure through a full rotation.',
    clearance:
      'The rear wheel’s whole rotation stays clear of the folded legs and the frame structure — no rub at any point of the turn, in the mount travel or seated — and the chain-side space stays empty for the drive fitment that follows.',
    gateLockIds: ['L8'],
  },
  {
    step: 7,
    title: 'Fit the drive',
    action:
      'Fit the drive (A5, Dec 27, 2026): pulley onto the motor shaft (swap or dual-fitment per bench decision); the chain runs FULLY INTERNAL — center motor forward to the pedal crank, then back to the rear wheel — enclosed in the body with the internal guides (needs B6) and the tensioner (B4) inside; nothing of the chain run is exposed. Item 22’s pulley fitment serves the deployment ASSIST (A4), not the main drive.',
    gate: 'GATE 7: L13 pulley fitment locked; chain line straight by eye along both runs; rear wheel turned by hand through several rotations — chain tracks, no climbing, no strike against the folded leg/ankle/hand on the chain side.',
    clearance:
      'The chain’s whole run — both spans, the tensioner’s travel, and several full wheel rotations — stays clear of the folded leg, ankle, and hand on the chain side, and no wire, lead, or harness run enters the chain’s space: a chafed wire on a moving chain line is a fire path, not a nuisance.',
    gateLockIds: ['L13'],
  },
  {
    step: 8,
    title: 'Seat up',
    action:
      'Seat up (A8, Dec 27, 2026): the SKERI seat is already in place — BUILT INTO HIS BACK, where it rode flat through the whole run; this step seats and verifies the integrated seat/torso lock (L9 with L1/L2, engaged at Step 4) and proves the seat under load. Nothing is fetched or carried to the top line.',
    gate: 'GATE 8: L9 seat lock seated; seat takes a full rider-weight press by hand without movement.',
    clearance:
      'Flip’s seat constraint (Dec 26, 2026) as adopted (A8): the integrated lock’s whole travel path — its engagement at the Step 4 torso tip and the verification here — clears the folded, rotated head and every harness run; the seat sits with no rubbing and no tearing anywhere, in motion or seated, and its line clears the folded arms.',
    gateLockIds: ['L9'],
  },
  {
    step: 9,
    title: 'Drive check',
    action:
      'Power state per the fingerprint gate; throttle tested with the rear wheel unloaded (unit still on its pillars/stand); brakes (register item 43) tested at the levers; emergency shutdown tested from the moto form.',
    gate: 'GATE 9: drive responds and stops; both brakes hold; the manual shutdown kills the drive from this form. Only now: pillars stow (L12 stow locks verified), and the machine is rideable.',
    clearance:
      'The pillars stow clear of both wheels and the chain, trapping nothing as they fold away; the brake and shutdown leads stay clear of every moving part with the drive live, and the finished form is walked once more end to end — every step’s clearance re-checked in the form he will actually ride.',
    gateLockIds: ['L12'],
  },
];

/**
 * The deployment agent — Moon's Q1 in the reconciliation, CLOSED by
 * Flip's adoption ruling, Dec 27, 2026 (~6:55 PM): the shoulder-servo
 * push-rod linkage performs the Step 5–7 deployment (A2), assisted by
 * the center-motor belt PTO on item 22 (A3/A4). The linkage is coupled
 * to the Step 1 arm tuck and pushes the front-panel-parked fork into
 * road position in one motion; the same connection carries the
 * steering in moto form; a pull-pin disconnect is fitted; the
 * shoulders can finish the deployment alone; and lock L7 HOLDS the
 * fork in road position — the motor never holds torque for a ride.
 */
export const DEPLOYMENT_AGENT_STATUS =
  'ADOPTED (Flip, Dec 27, 2026): shoulder-servo push-rod linkage (A2), assisted by the center-motor belt PTO on item 22 (A3/A4); pull-pin disconnect; shoulders can finish alone; L7 holds the fork.' as const;

// ---------------------------------------------------------------------------
// Clearance — the WHOLE transformation, every step (Flip, Dec 26, 2026)
// ---------------------------------------------------------------------------

/**
 * Flip's clearance ruling (Dec 26, 2026, ~5:12 PM ET), widening an
 * earlier seat-only direction the same day: clearance is NOT a seat
 * concern only. The whole transformation is checked for clearance —
 * every moving part, at every step, in motion and at rest, forward
 * and on the reverse run (Reset Evo reads the same checks backwards).
 * Nothing gets stuck, nothing breaks, nothing rips, and nothing
 * causes fire: a pinched or chafed wire is a fire path, so wiring
 * clearance is held to the same standard as structural clearance.
 * The per-step checks live on TRANSFORMATION_SEQUENCE (each step's
 * `clearance`), beside its hand-verification gate; the harness side
 * of the same rule is SKERI_HARNESS_RULES — service loops across
 * every joint that moves during transformation, strain relief clear
 * of the lock pinch points. No clearance figure is stated anywhere
 * in this model: margins are SET AT BUILD, proven by hand at the
 * bench, the same as every other fold clearance in the design.
 */
export const TRANSFORMATION_CLEARANCE_RULE =
  'The whole transformation is checked for clearance — every moving ' +
  'part at every step, and on the reverse run: nothing gets stuck, ' +
  'breaks, rips, or causes fire. A pinched or chafed wire is a fire ' +
  'path. Each step carries its own clearance check beside its gate; ' +
  'harness runs cross transformation joints on service loops, with ' +
  'strain relief clear of the lock pinch points. Clearance margins ' +
  'are SET AT BUILD — no figure is asserted here.';

// ---------------------------------------------------------------------------
// The SKERI seat + the SKERI fairings (Flip, Dec 26, 2026, ~5:09–5:12 PM ET)
// ---------------------------------------------------------------------------

export const SKERI_SEAT = {
  label: 'SKERI seat',
  registerRef:
    'Register row 44 remainder — the SKERI’s own seat, on hand from the Dec 25, 2026 teardown remainder (seat among the row 44 remainder parts).',
  status: 'On hand.',
  /** Present in the biped form too — a named part in BOTH forms. */
  bipedForm:
    'A named part in BOTH forms (Flip, Dec 26, 2026), as adopted (A8, Dec 27, 2026): BUILT INTO HIS BACK — in this form it lies FLAT against his back, running PARALLEL with it, attached at the TOP only, flattening itself against the back like a panel; there it doubles as his PROTECTIVE BACK PAD, padding over the back shell that takes knocks and backward falls.',
  /** Flip's riding seat in the moto form. */
  motoForm:
    'Already in place — the seat built into his back IS the riding seat: at Step 8 the integrated seat/torso lock (L9 with L1/L2, engaged at Step 4) is verified under load, and the torso cannot move in moto form. Flip’s riding seat: it has to give him a comfortable place to ride (Flip, Dec 26, 2026).',
  /** No seat dimension exists in any file. Nothing is invented here. */
  dimensions:
    'UNKNOWN — no seat dimension (width, length, rail spacing) is recorded in any file; measured off the seat itself at the bench.',
  clearance:
    'Governed by Flip’s constraint (Dec 26, 2026) as adopted (A8): the seat settles and rides with no rubbing, no tearing, in motion or seated — its lock engagement travel clears the folded, rotated head, the folded arms’ line, and every harness run; in biped form the flat carry keeps the seat inside the back line, clear of the arm swing (Step 8’s clearance check).',
} as const;

export const SKERI_FAIRINGS = {
  label: 'SKERI fairings',
  registerRef:
    'The SKERI’s own fairings — Dec 25, 2026 teardown stock, on hand.',
  status: 'On hand.',
  /** Carried shell parts in the biped form — present, not worn. */
  bipedForm:
    'Carried shell parts on the unit — present in this form, not worn as bike fairings.',
  /**
   * Flip's direction (Dec 26, 2026): the fairings go back onto the
   * unit, so the Stage Two form wears them — and they protect him.
   */
  motoForm:
    'Worn on the completed moto form: the fairings go back onto the unit, so Stage Two actually looks like it is wearing the bike fairings — the dressed look, and body protection in Stage Two form (Flip, Dec 26, 2026: “it will also keep it protected when it turns into stage two”).',
} as const;

// ---------------------------------------------------------------------------
// The 265 lb load rule (design draft §4 — RESOLVED Dec 26, 2026)
// ---------------------------------------------------------------------------

/** SKERI EDB00 rated maximum load (rider + cargo). Never pushed past. */
export const MAX_LOAD_LB = 265;

/** The manual's figure: 264 lb (= 120 kg). The working rule uses 265. */
export const MANUAL_MAX_LOAD_LB = 264;

/** The 300 lb Amazon listing is an outlier and is NOT used. */
export const LOAD_RATING_SOURCE =
  'SKERI EDB00 spec sheet: 265 lb maximum load (rider + cargo); EDB00 manual: 264 lb (120 kg); corroborated against the Walmart EDB00 spec block, Dec 26, 2026.';

export interface LoadFigures {
  /** Flip's design top weight (his range is 130–145 lb). */
  riderTopLb: number;
  /** Rex complete biped — COMPUTED ESTIMATE, pending Flip's ruling. */
  rexEstimateLb: { low: number; high: number; midpoint: number; status: string };
  /** Worst-case combined rolling load (rider top + Rex midpoint + gear). */
  combinedWorstCaseLb: { low: number; high: number };
  /** Margin at worst case against the 265 lb rating. */
  marginLb: number;
  note: string;
}

export const LOAD_FIGURES: LoadFigures = {
  riderTopLb: 145,
  rexEstimateLb: {
    low: 50,
    high: 58,
    midpoint: 54,
    status:
      'Computed estimate — RULED by Flip, Dec 27, 2026 (~6:26 PM): ACCEPTED as the design figure; up to 65 lb still manageable (his ruling — the SKERI at ~100 lb was carried up and down stairs). The bench scale (register item 50) proves the physical number section by section at build.',
  },
  combinedWorstCaseLb: { low: 195, high: 205 },
  marginLb: 60,
  note: 'The 265 lb rating is rider + cargo on top of the bike’s own 106 lb weight, so the true margin on the fork and wheels is larger than 60 lb. Rex’s own structure is governed separately by the 250-lb frame standard. At the approved 65 lb maximum the combined load is 210 lb (rider 145 + Rex 65) — ~55 lb of margin under the rating.',
};

export interface LoadCheckResult {
  riderLb: number;
  cargoLb: number;
  totalLb: number;
  limitLb: number;
  marginLb: number;
  passes: boolean;
}

/**
 * The load rule as a check: rider + cargo against the 265 lb cap.
 * At exactly 265 the load is at the rating; anything above fails.
 */
export function checkLoad(riderLb: number, cargoLb = 0): LoadCheckResult {
  const totalLb = riderLb + cargoLb;
  return {
    riderLb,
    cargoLb,
    totalLb,
    limitLb: MAX_LOAD_LB,
    marginLb: MAX_LOAD_LB - totalLb,
    passes: totalLb <= MAX_LOAD_LB,
  };
}

/** Rider position + load path (design draft §4/§6), for reference. */
export const RIDER_LOAD_PATH =
  'Rider (145 lb top) → seat + L9 seat lock → torso top structure → L1 spine lock + L2 waist lock → pelvis structure (250-lb standard members only; register row 25 corner brackets are barred from any load path) → front: L7 fork mount lock → fork → front wheel (14 in) · rear: L8 rear mount lock → rear wheel (12 in) → ground.';

// ---------------------------------------------------------------------------
// Chain line (design draft §3) — layout known, numbers UNKNOWN
// ---------------------------------------------------------------------------

export const CHAIN_LINE = {
  layout:
    'FULLY INTERNAL (A5, Dec 27, 2026): the center motor (register item 2 — the SKERI’s own center motor, chain drive; drivetrain correction, Dec 27, 2026) sits low in the pelvis and drives FORWARD to the pedal crank (item 86 crank set, pedals forward of the seat); the chain then runs BACK to the bike’s own rear sprocket on the rear wheel. The whole run is enclosed in the body — nothing exposed — with internal guides (needs B6) and the tensioner (B4) inside. The rear wheel carries only the brake rotor and the chain sprocket — no motor in it. The motor never leaves the pelvis.',
  /** Nothing in the files fixes which side the chain runs on. */
  chainSide: 'set_at_build' as const,
  formula:
    'Links ≈ 2·(C/p) + (N + n)/2 + [ (N − n)² / (4π²) ] / (C/p) — C = center distance (motor shaft to rear axle), p = chain pitch, N = rear tooth count, n = drive tooth count.',
  ratioFormula:
    'R = N ÷ n. Wheel speed = motor shaft speed ÷ R. Road speed = wheel speed × rear-tire circumference. No speed or range figure is stated or implied — the motor’s shaft speed at 48V under load exists in no file.',
  unknowns: [
    'Chain pitch class rated for a 2000W continuous / 3200W peak drive — UNKNOWN until chosen at the bench (needs list B1); pitch must match the sprockets it runs on. Chain stock is worked in Flip’s order (A6, Dec 27, 2026): the SKERI’s own chain first (teardown stock, count owed), the Huffy (blue bike) chain next, the MX chain only if needed; the field bike and the MX stay intact.',
    'Rear sprocket: the bike’s own chain sprocket is ON the rear wheel (drivetrain correction, Dec 27, 2026) and is the first candidate; needs list B2 stands only if the ratio work (C5) calls for a different tooth count.',
    'Motor-shaft pulley/drive sprocket — NOT on hand (needs list B3). Item 22’s pulley set serves the deployment ASSIST (A4) and stands as the rescue-pull/hoisting tackle — a dual allocation settled at build (second set or dual fitment); it is explicitly NOT the main drive’s motor-shaft sprocket.',
    'Motor shaft diameter and end form (thread/flats/keyway) — UNKNOWN, measured off item 2 itself.',
    'Pulley ↔ winch-drum fitment: shaft-end swap or dual-fitment — SET AT BUILD (needs list C3).',
    'Center distance C — set by the rear mount’s position behind the pelvis, SET AT BUILD (needs list C4).',
    'Chain tensioner type (idler vs. spring-arm) and mounting point — SET AT BUILD (needs list B4); under A5 it is an INTERNAL fitment, inside the enclosed run with the internal guides (B6).',
  ],
} as const;

// ---------------------------------------------------------------------------
// Street kit (design draft addendum, Dec 26, 2026, 12:04–12:09 PM ET)
// ---------------------------------------------------------------------------

export interface StreetKitItem {
  id: string;
  label: string;
  registerRef: string;
  role: string;
  status: string;
}

export const STREET_KIT: StreetKitItem[] = [
  {
    id: 'mirrors',
    label: 'Mirrors on the arms',
    registerRef: 'Register item 95 — motorcycle mirrors, one pair, red-anodized flame style, threaded bolt mounts with hardware, glass intact both sides',
    role: 'Mount on the arms (the arms are the steering, so the mirrors sit where bar mirrors sit on a bike). Moto form: the rider’s real rear-view mirrors. Biped form: the Dec 17 roles stand — rear-awareness slice into the front cameras while the phone is undocked + passive conspicuity; a mirror is never Rex’s primary rear eye (the docked phone’s rear camera is).',
    status: 'On hand.',
  },
  {
    id: 'blinkers',
    label: 'Turn signals (blinkers)',
    registerRef: 'Register item 65 — LED motorcycle turn signals, one pair, black dagger/blade style, threaded stud mounts, 3-wire (running + flash + ground), sequential-flow with internal driver, 12V, ~1–3W each',
    role: 'Attachable; Flip operates his blinkers physically himself. Control path (rider switchgear through the SKERI harness) is a bench design detail. Item 179 stays the emergency-shutoff control — not reassigned.',
    status: 'On hand.',
  },
  {
    id: 'skeri-lights',
    label: 'SKERI headlight + taillight',
    registerRef: 'Teardown census — headlight + taillight (the bike’s own) + brackets, SPARES/STORE. Item 178 (3-wire bike lamp, voltage unread) held in reserve.',
    role: 'The bike’s own light set rides again in moto form. The SKERI headlight stays the PRIMARY headlight in moto form (A7R, Dec 27, 2026); the docked phone’s rear flash/torch is only the forward auxiliary light.',
    status: 'On hand. Taillight PROVEN LIT Dec 26, 2026 (Flip’s photo of the long red LED bar, powered on and glowing).',
  },
  {
    id: 'pedals',
    label: 'Pedals (pedal assist)',
    registerRef: 'Register item 86 — the blue Huffy’s crank/pedal set (crank, chainring, chain and at least one pedal on the frame; second pedal UNVERIFIED — confirm at intake)',
    role: 'Three purposes (Flip): range extension, backup if the battery dies, and street legality. The crank is a second drive input to the same rear wheel; the two-input chain architecture (shared chain vs two runs, freewheel/overrun both ways) is an open design question. Biped form needs a park/stow position for the crank set, clear of leg swing.',
    status: 'On hand (donor on the item 86 frame).',
  },
];

/** Flip's design intent — not a paper conclusion on vehicle classification. */
export const STREET_KIT_NOTE =
  'Pedals + mirrors + lights + signals are the visible street kit. Final vehicle classification under PA rules is a later check, not a conclusion of this design.';

// ---------------------------------------------------------------------------
// SKERI harness — keep-intact rule (written rule, Dec 26, 2026, 11:53 AM ET)
// ---------------------------------------------------------------------------

export const SKERI_HARNESS_STATE =
  'INTACT and untouched — confirmed by Flip, Dec 26, 2026, 11:54 AM ET: he did not touch it at the Dec 25 teardown, and everything it connects to is also intact. The OEM loom keeps pack (item 1) / controller (item 3) / motor (item 2) / throttle (item 4) / brake cutoffs in their native connections.';

export const SKERI_HARNESS_RULES: string[] = [
  'The SKERI harness stays intact. No cutting it.',
  'Anything Rex needs taps in with connectors and extension leads only, so the original harness can always go back the way it came.',
  'Before anything gets unplugged, label it and photograph it.',
  'Where the harness crosses a joint that moves during transformation, leave a service loop — extra slack in a smooth curve.',
  'Strain relief, routed clear of the lock pinch points, so nothing gets crushed or pulled when Rex stands up.',
];

/** Register item 15 is generic harness STOCK — a different thing, never the SKERI loom. */
export const HARNESS_STOCK_DISTINCTION =
  'Register item 15 is generic wiring & cable stock (material for Rex’s own new wiring), NOT the SKERI factory loom. Item 16 T-tap connectors stay OFF the SKERI loom — a piercing tap wounds the factory insulation; the rule names connectors and extension leads.';

// ---------------------------------------------------------------------------
// Harness fusion — two voltage domains, never power-merged
// (harness-fusion-cross-reference-2026-12-26.md)
// ---------------------------------------------------------------------------

export interface VoltageDomain {
  id: string;
  volts: number;
  label: string;
  members: string;
}

export const VOLTAGE_DOMAINS: VoltageDomain[] = [
  {
    id: 'drive-48v',
    volts: 48,
    label: '48V drive domain (SKERI)',
    members:
      'Item 1 pack (48V 21Ah) → item 3 controller (48V 70A) → item 2 center motor (2000W, peak 3200W), with item 4 throttle and brake cutoffs on the factory loom. Closed: nothing outside the factory set draws from it or feeds into it, except the one conversion feed below.',
  },
  {
    id: 'secondary-12v',
    volts: 12,
    label: '12V secondary domain (register item 80)',
    members:
      'Item 80 control box (HY2025RX-SE-12V, MAX 40A) → its color-coded harness → item 57 motor/gearbox, pedal, shifter, red power button. Bench/trainer drive chain and control inputs only — a fixed-function ride-on controller, NOT Rex’s motion brain. Rex’s joints stay servos on ESP32/PCA9685.',
  },
];

export const HARNESS_FUSION_RULE = {
  powerMerged: false,
  rule:
    'The two domains are NEVER power-merged. No conductor carries power between the looms; the 48V pack never connects directly to any 12V input; the 12V set never back-feeds the 48V side. Each domain keeps its own return path to its own source.',
  bridges: [
    'One fused, one-way 48V→12V conversion feed (buy-phase, with item 18’s conversion set — its current spec lists ~8V and 5V outputs and NO 12V output yet; the buy spec must be extended when converter sizing is known from measured draw). Fused at the 48V take-off, connectorized at both ends: unplug it and the secondary domain is simply absent.',
    'Signal-level interfaces only: item 80’s pedal, shifter, and red power button are control inputs (closures / low-level signals through connectors) — never power paths. Item 161 MP1584EN modules are logic/bench class and are NOT the feed converter.',
  ],
} as const;

// ---------------------------------------------------------------------------
// Fork facts (design draft addenda, Dec 26, 2026)
// ---------------------------------------------------------------------------

export const FORK_FACTS = {
  neckFork: {
    label: 'Neck = the blue Huffy fork',
    registerRef: 'Register item 86 — blue Huffy “Rock It” kids BMX frame (bare frame + fork assembly, crankset on)',
    facts:
      'The Huffy fork IS the neck (Luna’s answer, given to Flip Dec 26, 2026): its steering assembly — steerer in head-tube bearings — is a ready-made pure rotation mechanism for head pan; the head load (docked phone + camera array) is far below what a kids BMX headset carries; the stem stub is a ready top mounting point. A bike fork gives PAN only — nod/tilt stays on the tilt servo above the pivot.',
    measurements: {
      totalLengthIn: '~23 (top of the mount to the bottom of the fork; Flip’s tape, Dec 26, 2026)',
      headTubeBareIn: '4¼ (the blue tube itself, where the blue stops; Flip’s corrected measurement, Dec 26, 2026)',
      headTubeAssembledIn: '5⅛ (tube + black headset hardware, ~⅞ in of cup/race stack)',
      stemStickOutIn: '~3 to the clamp bolt (photo-read; bench confirms)',
      steererDiameter: 'UNKNOWN — bench-confirm when the fork comes out (the across-the-top photo was at an angle, not certifiable)',
      bladeLength: 'UNKNOWN — still owed (bottom of head tube to axle slot)',
    },
  },
  roadFork: {
    label: 'Road fork = the SKERI fork, kept whole',
    facts:
      'The SKERI fork stays whole for the road — it is the moto form’s front end (Step 5 mounts it as one unit). Flip’s direction (Dec 26, 2026, 12:18 PM ET): on the blueprints it must NOT read as an extra part hanging off his body/core — it must look integrated, like it belongs to him. The how is delegated to the Luna + Moon design reconciliation. Park + deployment (A2, Dec 27, 2026): in biped form the fork parks on the FRONT PANEL; the shoulder push-rod linkage pushes it off the panel into road position at Step 5.',
    state:
      'Intact per the Dec 25 teardown record (fork and wheel hubs/bearings deliberately not taken apart). Register note: the teardown census treats the fork as dissection yield and row 44 does not name it — its intact survival rests on the teardown record (needs list A5†).',
  },
  mx49: {
    label: 'MX Moto 49 — left alone',
    facts:
      'The MX 49 fork candidacy (raised ~11:39 AM ET, Dec 26) was withdrawn by Flip minutes later: leave the MX 49 alone. Register row 45 returns to unallocated/left-alone.',
  },
} as const;

// ---------------------------------------------------------------------------
// Wheel rules (design draft addenda, Dec 26, 2026, 12:02–12:03 PM ET)
// ---------------------------------------------------------------------------

export const WHEEL_RULES = {
  frontWheelIn: 14,
  rearWheelIn: 12,
  placement:
    'BIG wheel (14 in) FRONT, SMALL wheel (12 in) BACK — dirt-bike layout, the SKERI EDB00’s own native arrangement (14″/12″ fat tires per the corroborated spec block). Fixed at drawing time, every time.',
  legRule:
    'In moto form BOTH folded legs mount on the rear axle, two-sided, like a real bike’s rear fork (A1, Dec 27, 2026). The front leg ties in at the front tire. There is no carrier leg and no leg-length difference: the two-sided rear-axle mount sits the chassis level by itself.',
  compensationIn: 'REMOVED (A1, Dec 27, 2026): the earlier ~1 in one-leg compensation is gone — superseded wherever it appears in the older record.',
  compensationLocation:
    'None — no compensation anywhere in the leg line (A1).',
} as const;

// ---------------------------------------------------------------------------
// Standing rules carried with this knowledge
// ---------------------------------------------------------------------------

export const STAGE_TWO_STANDING_NOTES: string[] = [
  'Staging gate: Stage One builds first, exactly as planned, and is CONFIRMED working before Stage Two begins. This knowledge moves no Stage One part, order, or dollar.',
  'FDA rule (Flip, Dec 23, 2026): everything project-wide — this configuration in full, in both forms — meets the FDA standard for air quality/safety.',
  'The onboard waste capability is named by capability only. Its method is never described in any project document, including this model.',
  'No speed, range, or performance figure for the moto form is stated or implied anywhere in this model — the figures do not exist in the source files.',
  'Joint-center segment lengths are SET AT BUILD; every fold clearance that depends on one is provisional until the bench fixes it (blueprint package, Dec 26, 2026).',
  'Clearance rule (Flip, Dec 26, 2026): the whole transformation is checked for clearance at every step and on the reverse run — nothing stuck, broken, ripped, or burned; a pinched or chafed wire is a fire path. The SKERI seat is a named part in both forms, and the SKERI fairings go back onto the unit — worn on the completed moto form as the dressed look and as body protection.',
  'Dec 27, 2026 adoptions conformed (Flip’s ruling, ~6:55 PM): A1 both folded legs on the rear axle (compensation removed) · A2 shoulder push-rod linkage = deployment agent, Steps 5–7 · A3 center-motor belt PTO assist (L7 holds; the motor never holds torque) · A4 item 22 belt medium · A5 chain fully internal (motor → pedal crank → rear wheel) · A6 chain stock order (SKERI → Huffy → MX) · A7R head folds AND rotates 180° (screen = rider dashboard; rear camera forward; flash = auxiliary light; SKERI headlight primary) · A8 seat built into his back, flat/top-attached, doubling as his protective back pad, with the integrated seat/torso lock (L9 with L1/L2, engages Step 4, verified Step 8). Plus the same-day SKERI drivetrain correction: item 2 is the CENTER motor, chain drive; the rear wheel carries brake rotor + chain sprocket only. Where an older line in the record disagrees, the adoptions govern.',
];

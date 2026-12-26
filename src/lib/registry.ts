// Prototype One — Registry ID Pad data model (Rex app side).
// Brain-Start Integration Spec, Section D (Flip, Dec 23, 2026). Additive
// module: it changes no existing behavior, touches no sign-in/security code,
// and has no path to Rex power activation. The Robotics dashboard reads from
// it for display only.
//
// WHAT THIS MIRRORS: the Registry ID Pad Space (the proving ground, proven
// on Flip's phone Dec 24, 2026) keeps one record per PERSON IN QUESTION —
// never the handler operating the unit. Each record holds the person's
// photo, their signature, and their fingerprints together: the complete
// signing card. This module models that same record so the Rex app can
// render it when the registry feed is connected.
//
// HONEST STATE: no registry data source is connected to the Rex app yet.
// The panel fed by this model shows an empty registry — no entries, and
// NEVER seeded or invented people. This run is simulation on Flip's
// profile until Rex is live (spec Section D, test pathway phase 2); when
// Rex is up, the live feed goes straight to the app.
//
// LANE RULES (spec Section D — they hold in the model, not just the prose):
//   - A registry record belongs to the person in question, never the
//     handler. Nothing here records a handler identity.
//   - The registry lane is separate: it never signs anyone in, never
//     touches the security system, and can never power or unlock Rex.
//     Owner activation stays Section 1: Flip's own fingerprint on the
//     body's R307 module, and nothing else.
//   - Signature + fingerprint are always paired — a document signed
//     through this system never carries a signature alone.
//   - Overall clearance has exactly ONE holder: the owner's own entry.

export type RegistryHand = 'right' | 'left';

export type RegistryFingerName =
  | 'thumb'
  | 'index'
  | 'middle'
  | 'ring'
  | 'little';

// One id per finger spot, in the pad's own naming (right_thumb … left_little).
export type RegistryFingerId =
  | 'right_thumb'
  | 'right_index'
  | 'right_middle'
  | 'right_ring'
  | 'right_little'
  | 'left_thumb'
  | 'left_index'
  | 'left_middle'
  | 'left_ring'
  | 'left_little';

export interface RegistryFingerSpotInfo {
  id: RegistryFingerId;
  hand: RegistryHand;
  finger: RegistryFingerName;
  label: string;
  shortLabel: string;
}

// The ten labeled spots, right hand first, thumb to little — the same
// order the face card's fingerprint strip reads in.
export const REGISTRY_FINGER_SPOTS: RegistryFingerSpotInfo[] = [
  { id: 'right_thumb', hand: 'right', finger: 'thumb', label: 'Right thumb', shortLabel: 'R thumb' },
  { id: 'right_index', hand: 'right', finger: 'index', label: 'Right index', shortLabel: 'R index' },
  { id: 'right_middle', hand: 'right', finger: 'middle', label: 'Right middle', shortLabel: 'R middle' },
  { id: 'right_ring', hand: 'right', finger: 'ring', label: 'Right ring', shortLabel: 'R ring' },
  { id: 'right_little', hand: 'right', finger: 'little', label: 'Right little', shortLabel: 'R little' },
  { id: 'left_thumb', hand: 'left', finger: 'thumb', label: 'Left thumb', shortLabel: 'L thumb' },
  { id: 'left_index', hand: 'left', finger: 'index', label: 'Left index', shortLabel: 'L index' },
  { id: 'left_middle', hand: 'left', finger: 'middle', label: 'Left middle', shortLabel: 'L middle' },
  { id: 'left_ring', hand: 'left', finger: 'ring', label: 'Left ring', shortLabel: 'L ring' },
  { id: 'left_little', hand: 'left', finger: 'little', label: 'Left little', shortLabel: 'L little' },
];

// One finger's captures. The spot shows the isolated fingertip-pad crop;
// the full original photo is always kept alongside it (the pad never
// discards the source). The circle registration mark is a third capture
// the same spot can carry.
export interface RegistryFingerprintSpot {
  finger: RegistryFingerId;
  /** Isolated fingertip-pad crop — what the spot and the face card show. */
  padCropImageRef: string | null;
  /** The full original camera photo the crop came from. Always kept. */
  originalImageRef: string | null;
  /** The registration-circle touch capture for this finger, when taken. */
  registrationImageRef?: string | null;
  capturedAt?: string | null;
}

export function emptyFingerprintSpots(): RegistryFingerprintSpot[] {
  return REGISTRY_FINGER_SPOTS.map((spot) => ({
    finger: spot.id,
    padCropImageRef: null,
    originalImageRef: null,
    registrationImageRef: null,
    capturedAt: null,
  }));
}

export type RegistryStatus =
  | 'contained'
  | 'quarantined'
  | 'left_alone'
  | 'hired';

export interface RegistryStatusInfo {
  status: RegistryStatus;
  label: string;
  description: string;
}

export const REGISTRY_STATUSES: Record<RegistryStatus, RegistryStatusInfo> = {
  contained: {
    status: 'contained',
    label: 'Contained',
    description: 'The person is held/contained under the standing orders on the entry.',
  },
  quarantined: {
    status: 'quarantined',
    label: 'Quarantined',
    description: 'The person is quarantined; the entry carries the reason (infected, dangerous, or wanted).',
  },
  left_alone: {
    status: 'left_alone',
    label: 'Left alone',
    description: 'No action against this person; the standing order is to leave them alone.',
  },
  hired: {
    status: 'hired',
    label: 'Hired',
    description:
      'The person is hired through this pad (the Commercial Rex hiring record): the entry carries their job/position and a description of their duty.',
  },
};

export type RegistryStatusReason = 'infected' | 'dangerous' | 'wanted';

export const REGISTRY_STATUS_REASONS: Record<
  RegistryStatusReason,
  { reason: RegistryStatusReason; label: string }
> = {
  infected: { reason: 'infected', label: 'Infected' },
  dangerous: { reason: 'dangerous', label: 'Dangerous' },
  // Flip, Dec 23, 2026: "Wanted will be with apprehend" — the reason reads
  // with its handling order wherever it is displayed.
  wanted: { reason: 'wanted', label: 'Wanted — apprehend' },
};

export type RegistryClearance =
  | 'entry'
  | 'intermediary'
  | 'advanced'
  | 'overall';

export interface RegistryClearanceInfo {
  clearance: RegistryClearance;
  /** Bar position, 1–4. Overall is level four — Flip's only. */
  level: number;
  label: string;
}

export const REGISTRY_CLEARANCES: Record<
  RegistryClearance,
  RegistryClearanceInfo
> = {
  entry: { clearance: 'entry', level: 1, label: 'Entry' },
  intermediary: { clearance: 'intermediary', level: 2, label: 'Intermediary' },
  advanced: { clearance: 'advanced', level: 3, label: 'Advanced' },
  overall: { clearance: 'overall', level: 4, label: 'Overall' },
};

export const REGISTRY_CLEARANCE_ORDER: RegistryClearance[] = [
  'entry',
  'intermediary',
  'advanced',
  'overall',
];

// ID activation (Flip, Dec 24, 2026): the person's face-card record goes
// onto an ID — a chip card carrying the record, encrypted to their
// profile. THE RULE: an ID is INVALID until the owner scans it on the pad
// and activates it himself. Activation is an owner-only action. States:
//   not_issued — no ID has been issued for this entry yet.
//   inactive   — an ID has been issued but not activated; it is not valid.
//   active     — the owner scanned the ID on the pad and activated it.
// This step models the state and the rule only: the physical chip
// read/write awaits reader hardware (NFC/chip reader, future lab
// hardware). Nothing here performs or fakes a chip scan.
export type RegistryIdActivation = 'not_issued' | 'inactive' | 'active';

export interface RegistryIdActivationInfo {
  state: RegistryIdActivation;
  label: string;
  description: string;
}

export const REGISTRY_ID_ACTIVATION: Record<
  RegistryIdActivation,
  RegistryIdActivationInfo
> = {
  not_issued: {
    state: 'not_issued',
    label: 'ID not issued',
    description: 'No ID chip card has been issued for this entry yet.',
  },
  inactive: {
    state: 'inactive',
    label: 'ID inactive',
    description:
      'An ID has been issued but is NOT valid — it becomes valid only when the owner scans it on the pad and activates it himself.',
  },
  active: {
    state: 'active',
    label: 'ID active',
    description:
      'The owner scanned this ID on the pad and activated it himself. Only an active ID is valid.',
  },
};

// An issued ID defaults to inactive; before issue it is not_issued. There
// is no path here for anyone but the owner to activate an ID, and no
// activation happens implicitly — issuing an ID never activates it.
export const DEFAULT_ID_ACTIVATION: RegistryIdActivation = 'inactive';

// Issued equipment (Flip, Dec 24, 2026): the equipment handed to a person
// under their classification — taser, their primary weapon, handcuffs,
// radio, whatever they hold — is CORPORATION property, issued to the
// person and owned by the corporation. Every piece is registered on the
// person's record with its numbers: the serial number, whatever
// identifying numbers are on it. Issued to the person; owned by the
// corporation; on the record.
//
// ASSIGNED UNIT (Flip, Dec 24, 2026, ~1:26 AM ET): a person's assigned
// UNIT is part of their equipment register too — the unit itself is
// registered on their record carrying the unit's serial number, like
// any issued piece (kind 'unit' above). The same serial-required
// validation covers it for assigned (non-carry) entries; the owner's
// level-four carry entries stay the exception, below.
//
// THE LEVEL FOUR EXCEPTION (Flip, Dec 24, 2026, ~12:23 AM ET) — the
// owner's card only: Flip is the founder and the primary investigator,
// so he can pick up ANY taser, any primary weapon, any handcuffs, any
// radio registered to the private sector. Only on level four — his
// card. Everyone else stays the same. His equipment is NOT permanently
// assigned to him the way everyone else's is: on his card he simply
// types the equipment that is with him, and he SKIPS the serial-number
// step — for him only — because he has no permanent one; he grabs
// whatever is free, whatever is not assigned to someone else. So:
// owner entry = carry entries (typed, serial optional, non-permanent);
// every other entry = registered assignment (serial required,
// permanent until taken away), unchanged. The exception is keyed to
// the Overall-clearance owner entry — the same one-holder guard as
// Overall itself (isOwnerEntry) — and the only way a carry entry comes
// into existence is addCarriedEquipment, which refuses every non-owner
// entry, so the exception cannot be applied to anyone else.
//
// LEGALITY RULE OF THUMB (Flip, Dec 24, 2026, ~12:28 AM ET): the only
// equipment anyone is allowed to use, overall, is equipment REGISTERED
// on the whole project. When equipment is assigned to anybody else,
// everything must be registered — serials, full registration. In this
// model that means: non-owner equipment is registered equipment only —
// there is no path for an unregistered piece on a non-owner entry (no
// factory creates one, and validation flags an assigned piece missing
// its serial). The owner's level-four carry entries are the SOLE
// exception: he taps in a piece with no registration, and that
// exception exists only on his own entry, through the one guarded
// factory above.
export type RegistryEquipmentKind =
  | 'taser'
  | 'primary_weapon'
  | 'handcuffs'
  | 'radio'
  | 'unit'
  | 'other';

export const REGISTRY_EQUIPMENT_KINDS: Record<
  RegistryEquipmentKind,
  { kind: RegistryEquipmentKind; label: string }
> = {
  taser: { kind: 'taser', label: 'Taser' },
  primary_weapon: { kind: 'primary_weapon', label: 'Primary weapon' },
  handcuffs: { kind: 'handcuffs', label: 'Handcuffs' },
  radio: { kind: 'radio', label: 'Radio' },
  unit: { kind: 'unit', label: 'Unit' },
  other: { kind: 'other', label: 'Other equipment' },
};

// Custody toggle (Flip, Dec 24, 2026): every issued piece is in hand or
// taken away, clicked in and out from inside the person's record. Taking
// a piece away NEVER touches the person's ID activation state — the ID
// stays open and active; the toggle governs only what the person
// currently holds.
export type RegistryEquipmentCustody = 'in_hand' | 'taken_away';

export const REGISTRY_EQUIPMENT_CUSTODY: Record<
  RegistryEquipmentCustody,
  { custody: RegistryEquipmentCustody; label: string }
> = {
  in_hand: { custody: 'in_hand', label: 'In hand' },
  taken_away: { custody: 'taken_away', label: 'Taken away' },
};

// Assignment (the Level Four exception, above): a piece is either
// ASSIGNED — permanently issued to the person, registered by its
// serial number, the rule for everyone — or CARRIED — a carry entry on
// the owner's own card only: typed in by the owner, serial optional,
// never a permanent assignment. Records written before this field
// existed carry no value and read as 'assigned' everywhere it matters
// (see isCarriedEquipment and the validation below).
export type RegistryEquipmentAssignment = 'assigned' | 'carried';

export const REGISTRY_EQUIPMENT_ASSIGNMENTS: Record<
  RegistryEquipmentAssignment,
  { assignment: RegistryEquipmentAssignment; label: string }
> = {
  assigned: { assignment: 'assigned', label: 'Assigned' },
  carried: { assignment: 'carried', label: 'Carried' },
};

// The standing line on the owner's card (Flip, Dec 24, 2026, ~12:26 AM
// ET): wherever another entry shows a serial number beside its
// equipment, the owner's carry entries show this line in that serial
// position instead. It is a display label for carry entries, in place
// of a serial — his access does not run through registration numbers.
export const REGISTRY_OWNER_CARRY_SERIAL_LABEL =
  'All access allowed — no serial number needed';

export interface RegistryIssuedEquipment {
  id: string;
  kind: RegistryEquipmentKind;
  /** The equipment's name/type as recorded (e.g. the specific model). */
  name: string;
  /** Serial / identifying number on the piece. Every ASSIGNED piece is
   *  registered by its numbers — an assigned entry without one is
   *  flagged by validation. A CARRIED piece (owner's card only, the
   *  Level Four exception) may leave this empty: the owner skips the
   *  serial step because nothing is permanently his. */
  serialNumber: string;
  /** Assigned (permanent, serial required — everyone) or carried
   *  (owner-only carry entry, serial optional, non-permanent). Absent
   *  on older records, which are assigned. */
  assignment?: RegistryEquipmentAssignment;
  /** Custody toggle: the piece is in the person's hands, or taken away.
   *  Independent of ID activation — see the governing rule above. */
  custody: RegistryEquipmentCustody;
  /** Deactivation/recovery state — see REGISTRY_EQUIPMENT_RECOVERY.
   *  'active' is the resting state; deactivation starts the flow that
   *  files an event on the card, flags Rex for assessment, and waits
   *  for the owner's okay before any recovery. */
  recoveryState: RegistryEquipmentRecoveryState;
  issuedAt?: string | null;
}

// Access points (Flip, Dec 24, 2026): named doors and areas on a
// person's record — "Quarantine room door", "Storage", "Lab" — each one
// allowed or restricted, clicked in and out from inside their record.
// GOVERNING RULE: access toggles NEVER change the ID activation state.
// A person who goes into quarantine gets their weapons taken away and
// the door of the room they are held in restricted — while their ID
// stays open and active. Activation governs whether the ID is valid at
// all; the toggles govern what a valid ID can reach.
export type RegistryAccessState = 'allowed' | 'restricted';

export const REGISTRY_ACCESS_STATES: Record<
  RegistryAccessState,
  { access: RegistryAccessState; label: string }
> = {
  allowed: { access: 'allowed', label: 'Allowed' },
  restricted: { access: 'restricted', label: 'Restricted' },
};

export interface RegistryAccessPoint {
  id: string;
  /** Door / area name as recorded (e.g. "Quarantine room door"). */
  name: string;
  access: RegistryAccessState;
  /** What kind of access point this is (Dec 26, 2026 layers): a gate, a
   *  door, an area, or a VEHICLE access point. Absent on older records,
   *  which read as doors/areas. */
  kind?: RegistryAccessPointKind;
  /** Security level 1–3 for gates/doors (Flip, Dec 24, 2026, ~1:24 AM
   *  ET). Absent when no level is recorded; any other value is invalid
   *  and validation flags it. */
  securityLevel?: number;
  /** Vehicle access points only: the kind of vehicle the point covers
   *  (Flip, Dec 24, 2026, ~1:53 AM ET). */
  vehicleKind?: RegistryVehicleKind;
}

// Equipment deactivation flow (Flip, Dec 24, 2026, ~12:14 AM ET — data
// model only; nothing here acts on anything). As soon as a piece of a
// person's issued equipment is DEACTIVATED on their record — stun gun,
// primary weapon, walkie-talkie/radio, whatever it is — three things
// happen on the record, automatically:
//   1. The deactivation FILES onto the person's card as an event
//      (RegistryEquipmentEvent, in the entry's equipmentEvents log).
//   2. Rex KNOWS: the entry's equipmentAssessmentNeeded flag goes up —
//      the registry is Rex's, so the notification is the flag on the
//      entry itself.
//   3. Rex ASSESSES whether the items need to be seized — and ASKS for
//      the okay. Flip/Luna give the okay; nothing is seized or
//      recovered on Rex's own say-so, and nothing in this module seizes
//      or recovers anything. On the okay, the person hands the items
//      over, and the OUTCOME is logged on the card: recovered or
//      outstanding.
// The recovery states a piece moves through:
//   active             — in service (the resting state).
//   deactivated        — deactivated on the record; filed as an event;
//                        the piece is taken away (custody follows).
//   assessment_pending — Rex is assessing whether seizure is needed.
//   okay_given         — the owner gave the okay; recovery may proceed.
//   recovered          — outcome logged: the piece was recovered.
//   outstanding        — outcome logged: the piece is still outstanding.
// The physical recovery itself is the built unit's future behavior
// (spec Section D) — this model carries the record side only. Like
// every access toggle, this flow never touches ID activation.
//
// THE OKAY ITSELF (Flip, Dec 24, 2026, ~12:16 AM ET): the yes or no on
// Rex's assessment can ONLY be recorded through the owner's fingerprint
// passkey on his phone, in the Rex app — the app's own passkey path,
// src/lib/passkey.ts (authenticateWithPasskey; the same Google +
// fingerprint sign-in the app already runs on). Rex asks; the request
// surfaces in the Rex app; only the owner's fingerprint passkey
// answering there records the okay. No fingerprint, no okay, nothing
// proceeds — a plain click can never set okay_given in this model: the
// transition refuses without a passkey-confirmed RegistryOwnerOkay, and
// validation flags any okay on record that lacks the confirmation.
// This is NOT the signature pad: the pad is a clerical tool and never a
// permission tool, so no okay ever comes through it. This model only
// records and requires the confirmation — the live passkey prompt wires
// to the app's existing passkey flow when this draft is taken up.
export type RegistryEquipmentRecoveryState =
  | 'active'
  | 'deactivated'
  | 'assessment_pending'
  | 'okay_given'
  | 'recovered'
  | 'outstanding';

export interface RegistryEquipmentRecoveryInfo {
  state: RegistryEquipmentRecoveryState;
  label: string;
  description: string;
}

export const REGISTRY_EQUIPMENT_RECOVERY: Record<
  RegistryEquipmentRecoveryState,
  RegistryEquipmentRecoveryInfo
> = {
  active: {
    state: 'active',
    label: 'Active',
    description: 'The piece is in service.',
  },
  deactivated: {
    state: 'deactivated',
    label: 'Deactivated',
    description:
      'Deactivated on the record — filed onto the card as an event, and Rex is notified (assessment flag up).',
  },
  assessment_pending: {
    state: 'assessment_pending',
    label: 'Assessment pending',
    description:
      'Rex is assessing whether this piece needs to be seized, and asks for the owner’s okay.',
  },
  okay_given: {
    state: 'okay_given',
    label: 'Okay given',
    description:
      'The owner gave the okay — recovery may proceed. Nothing proceeds before this.',
  },
  recovered: {
    state: 'recovered',
    label: 'Recovered',
    description: 'Outcome logged on the card: the piece was recovered.',
  },
  outstanding: {
    state: 'outstanding',
    label: 'Outstanding',
    description: 'Outcome logged on the card: the piece is still outstanding.',
  },
};

// One filed event in an entry's equipment log. Every step of the
// deactivation flow files onto the card as one of these — deactivation,
// assessment, the okay, and the recovery outcome.
export type RegistryEquipmentEventKind =
  | 'deactivated'
  | 'assessment_pending'
  | 'okay_given'
  | 'recovered'
  | 'outstanding';

export interface RegistryEquipmentEvent {
  id: string;
  /** The issued-equipment piece this event belongs to. */
  equipmentId: string;
  kind: RegistryEquipmentEventKind;
  /** When it happened (ISO), when the recorder supplies it. */
  at: string | null;
  note: string;
  /** okay_given events only: who gave the okay. */
  givenBy?: string | null;
  /** okay_given events only: the authority it was given under — the
   *  owner, or the unit's assigned agent (authority model above). */
  authority?: RegistryApprovalAuthority | null;
  /** okay_given events only: the okay was answered through the owner's
   *  fingerprint passkey in the Rex app. Without this, there is no
   *  okay — a plain click records nothing. */
  passkeyConfirmed?: boolean;
  /** okay_given events only: when the passkey confirmation happened. */
  passkeyConfirmedAt?: string | null;
}

// A photograph of something the person in question has, labeled with what
// it is and what the person claims it is. The camera records only what it
// can see; a chip or magnetic stripe needs reader hardware, not a camera.
export interface RegistryItemScan {
  id: string;
  photoRef: string | null;
  /** What the item is (our label). */
  itemLabel: string;
  /** What the person claims it is (their label). */
  claimLabel: string;
  createdAt?: string | null;
}

// One registry record: one person in question, everything together.
// There is deliberately no handler field — a registry entry is never the
// handler's identity (spec Section D, identity separation).
export interface RegistryEntry {
  id: string;
  name: string;
  photoImageRef: string | null;
  signatureImageRef: string | null;
  fingerprints: RegistryFingerprintSpot[];
  /** Legacy single-capture fields, kept from the pad's first version. */
  legacyFingerprintImageRef?: string | null;
  legacyFingerprintOriginalImageRef?: string | null;
  legacyRegistrationImageRef?: string | null;
  status: RegistryStatus;
  /** Set only for contained / quarantined entries. */
  statusReason: RegistryStatusReason | null;
  clearance: RegistryClearance;
  /** ID chip-card activation state — see REGISTRY_ID_ACTIVATION. An ID is
   *  invalid until the owner scans it on the pad and activates it himself. */
  idActivation: RegistryIdActivation;
  /** When the owner activated the ID, once active. */
  idActivatedAt?: string | null;
  /** The person's classification (e.g. "Security"). Shown on the entry
   *  and as a line on the face card. Empty when none is assigned. */
  classification: string;
  /** Corporation equipment issued to this person, each piece registered
   *  with its serial/identifying number. On the owner's own entry the
   *  list also holds his carry entries (the Level Four exception — see
   *  RegistryIssuedEquipment.assignment). */
  issuedEquipment: RegistryIssuedEquipment[];
  /** Named doors/areas this person's ID can or cannot open — each one
   *  allowed or restricted. Toggling these never changes idActivation. */
  accessPoints: RegistryAccessPoint[];
  /** The card's equipment log: every deactivation-flow step files here
   *  as an event (deactivation, assessment, the okay, the outcome). */
  equipmentEvents: RegistryEquipmentEvent[];
  /** Rex notification/assessment flag: up while any piece on this entry
   *  is deactivated or awaiting Rex's seizure assessment. The registry
   *  is Rex's, so the flag on the entry IS the notification. */
  equipmentAssessmentNeeded: boolean;
  /** Multiple classifications (Dec 26, 2026 layers): the tap-to-select
   *  list — every classification pressed is carried on the entry and
   *  shown in full on the face card. Absent on older records, which
   *  carry only the legacy single `classification` line above. */
  classifications?: RegistryClassificationSelection[];
  /** Vehicles matched to this face card (Vehicle Registry, Dec 26,
   *  2026 layers). Absent on older records. */
  vehicles?: RegistryVehicleAssignment[];
  /** HR time record: clock-in / clock-out entries (Dec 26, 2026
   *  layers). Record-keeping only. Absent on older records. */
  hrTimeEntries?: RegistryHrTimeEntry[];
  /** HR payroll record for this face card (Dec 26, 2026 layers):
   *  payroll info + tax-figure fields, figured from the face card by
   *  the AI engine (Luna now, Rex when live). RECORD-KEEPING ONLY —
   *  nothing here files taxes, withholds anything, or calls out. */
  hrPayroll?: RegistryHrPayroll;
  /** The entry's dated change log — the source of the end-of-day HR
   *  change rollup (Dec 26, 2026 layers). Absent on older records. */
  changeLog?: RegistryChangeEvent[];
  /** Live-picture intake check (Dec 26, 2026 layers): the anti-spoof
   *  rule recorded on the entry's photo. Absent until a check runs. */
  photoIntake?: RegistryPhotoIntakeCheck;
  /** Hired entries: the person's job or position. */
  jobTitle: string;
  /** Hired entries: the description of their duty. */
  dutyDescription: string;
  /** Free-text orders / instructions standing on this entry. */
  orders: string;
  filed: boolean;
  filedAt: string | null;
  scans: RegistryItemScan[];
  createdAt?: string | null;
  updatedAt?: string | null;
}

// The honest default: an empty registry. No entries are bundled, seeded,
// or invented — records appear here only when a real registry source is
// connected and reports them.
export const EMPTY_REGISTRY_ENTRIES: RegistryEntry[] = [];

export function countFilledFingerSpots(entry: RegistryEntry): number {
  return entry.fingerprints.filter(
    (spot) => spot.padCropImageRef != null || spot.originalImageRef != null,
  ).length;
}

export function entryHasAnyFingerprint(entry: RegistryEntry): boolean {
  return (
    countFilledFingerSpots(entry) > 0 ||
    entry.legacyFingerprintImageRef != null ||
    entry.legacyRegistrationImageRef != null
  );
}

// Only an active ID is valid. Inactive and not-issued IDs open nothing.
export function isIdValid(entry: RegistryEntry): boolean {
  return entry.idActivation === 'active';
}

// Group files (Flip, Dec 24, 2026 — "that's one of the main things"):
// the registry separates people into their own files. The files are
// views over the same records, never copies: Quarantined = status
// quarantined; Hired = status hired; Apprehended = the Wanted reason
// (Wanted — apprehend). The owner's own file is his own: in the All
// view, his entry (clearance overall) stands apart at the top.
export type RegistryGroupId = 'all' | 'quarantined' | 'hired' | 'apprehended';

export interface RegistryGroupInfo {
  group: RegistryGroupId;
  label: string;
  description: string;
}

export const REGISTRY_GROUPS: Record<RegistryGroupId, RegistryGroupInfo> = {
  all: {
    group: 'all',
    label: 'All',
    description:
      'Every registry entry, with the owner’s own entry apart at the top.',
  },
  quarantined: {
    group: 'quarantined',
    label: 'Quarantined',
    description: 'Every entry whose status is Quarantined.',
  },
  hired: {
    group: 'hired',
    label: 'Hired',
    description: 'Every entry whose status is Hired.',
  },
  apprehended: {
    group: 'apprehended',
    label: 'Apprehended',
    description:
      'Every entry carrying the Wanted reason — Wanted — apprehend.',
  },
};

export const REGISTRY_GROUP_ORDER: RegistryGroupId[] = [
  'all',
  'quarantined',
  'hired',
  'apprehended',
];

// The owner's own entry is the one holding Overall clearance — Flip's
// only, exactly one holder (collection-validated below).
export function isOwnerEntry(entry: RegistryEntry): boolean {
  return entry.clearance === 'overall';
}

// The Level Four equipment exception (see the issued-equipment note
// above): a piece is a CARRY entry only when it is marked carried —
// and carry entries exist only on the owner's own entry, because
// addCarriedEquipment (the only way to make one) refuses every other
// entry, and validation flags a carried piece found anywhere else.
// Everything not marked carried is assigned equipment, the standing
// rule for everyone, owner included.
export function isCarriedEquipment(piece: RegistryIssuedEquipment): boolean {
  return piece.assignment === 'carried';
}

/** The owner's carry entries on an entry — always empty for anyone
 *  but the owner; the panel shows these apart from assigned gear. */
export function carriedEquipment(
  entry: RegistryEntry,
): RegistryIssuedEquipment[] {
  return entry.issuedEquipment.filter((piece) => isCarriedEquipment(piece));
}

/** The permanently assigned pieces on an entry — serial-registered,
 *  subject to custody and the deactivation/recovery flow. */
export function assignedEquipment(
  entry: RegistryEntry,
): RegistryIssuedEquipment[] {
  return entry.issuedEquipment.filter((piece) => !isCarriedEquipment(piece));
}

export function entryBelongsToGroup(
  entry: RegistryEntry,
  group: RegistryGroupId,
): boolean {
  switch (group) {
    case 'all':
      return true;
    case 'quarantined':
      return entry.status === 'quarantined';
    case 'hired':
      return entry.status === 'hired';
    case 'apprehended':
      return entry.statusReason === 'wanted';
  }
}

export function entriesInGroup(
  entries: readonly RegistryEntry[],
  group: RegistryGroupId,
): RegistryEntry[] {
  return entries.filter((entry) => entryBelongsToGroup(entry, group));
}

export function countGroupEntries(
  entries: readonly RegistryEntry[],
  group: RegistryGroupId,
): number {
  return entriesInGroup(entries, group).length;
}

// Access summary (Flip, Dec 24, 2026): the compact line the entry view
// shows — how much of what is registered under the person's name is
// currently in hand / allowed. Reading or changing it never reaches the
// ID activation state: the toggles govern what a valid ID can reach,
// never whether the ID is valid.
export interface RegistryAccessSummary {
  equipmentInHand: number;
  equipmentTotal: number;
  accessPointsAllowed: number;
  accessPointsTotal: number;
}

export function accessSummary(entry: RegistryEntry): RegistryAccessSummary {
  // The summary counts ASSIGNED equipment only: the owner's carry
  // entries are not assignments, so they never enter the in-hand /
  // total counts (they show in their own panel section).
  const assigned = assignedEquipment(entry);
  return {
    equipmentInHand: assigned.filter(
      (piece) => piece.custody === 'in_hand',
    ).length,
    equipmentTotal: assigned.length,
    accessPointsAllowed: entry.accessPoints.filter(
      (point) => point.access === 'allowed',
    ).length,
    accessPointsTotal: entry.accessPoints.length,
  };
}

// AUTHORITY MODEL (Flip, Dec 24, 2026, ~12:17 AM ET) — governs every
// approval in this system, this recovery okay included:
//   - ALL action approvals in the Rex app are PASSKEY approvals —
//     including the approve-actions for the app's simulator bots. There
//     are no plain-click approvals anywhere in the approval model.
//   - Hierarchy: (a) the agent ASSIGNED to a unit is the only one whose
//     passkey controls what that unit does — the assigned agent's
//     passkey runs their unit's actions, and no one else's passkey
//     controls that unit; (b) the OWNER's passkey — Flip's, the
//     Overall-clearance holder — is the only one that overrules
//     everything, above every unit and every assigned agent.
//   Owner override above all; assigned-agent control at the unit;
//   nobody else's approval moves a unit.
//   - Per-unit passkey (Flip, Dec 24, 2026): verification applies per
//     unit for EVERY owner/agent — each unit, whether assigned to an
//     agent or bought for personal use, has its own app passkey, and
//     every yes/no from that unit's owner/agent requires it. Verbal
//     approvals are NEVER valid approvals in this model — in Flip's
//     words, anybody could fake a voice, but who could fake your
//     fingerprints. The owner's (Flip's) passkey override covers all
//     units — to work on any of them or overrule any of them.
//   - OWNER ROLLOVER (Flip, Dec 24, 2026, ~1:26 AM ET): when Flip puts
//     his profile and fingerprint on ANY unit, that unit rolls over
//     to him — his login overrules all other logins on that unit. It
//     is the owner override above, at the unit's own door: whichever
//     unit he signs into is his while he is on it, above its assigned
//     agent and any other login. RECORDED RULE ONLY: no login or
//     rollover behavior is built in this module — app authentication
//     is out of scope for the registry and for this change; the rule
//     governs when the draft is taken up.
// This module records the model for the registry's approvals; it does
// NOT rebuild the wider app's action system in this change — the
// general rule governs all approvals when this draft is taken up.
//
// A passkey approval, as recorded on the card. It exists only when the
// giver answered through their fingerprint passkey in the Rex app
// (src/lib/passkey.ts — authenticateWithPasskey). For the recovery
// okay, the giver is the owner, or the unit's assigned agent where the
// design gives them unit control — with the owner's passkey as the
// override above both. The transition to 'okay_given' requires one of
// these with passkeyConfirmed true; there is no other way to record
// the okay.
export type RegistryApprovalAuthority = 'owner' | 'assigned_agent';

export interface RegistryPasskeyApproval {
  /** Who gave the approval. */
  givenBy: string;
  /** Under what authority: the owner (whose passkey overrules
   *  everything), or the agent assigned to the unit. */
  authority: RegistryApprovalAuthority;
  /** True only when the approval was confirmed through the giver's
   *  fingerprint passkey in the Rex app. */
  passkeyConfirmed: boolean;
  /** When the passkey confirmation happened (ISO). */
  passkeyConfirmedAt: string | null;
}

export interface RegistryEquipmentTransitionOptions {
  /** When the step happened (ISO), when the recorder supplies it. The
   *  model never invents a timestamp. */
  at?: string | null;
  note?: string;
  eventId?: string;
  /** Required for the 'okay_given' transition, and only for it: the
   *  passkey-confirmed approval (owner, or the unit's assigned agent,
   *  per the authority model above). Without a confirmed approval the
   *  transition is refused and nothing is filed. */
  okay?: RegistryPasskeyApproval;
}

// Move one issued piece to a new recovery state, filing the step onto
// the card as an event and keeping the entry's assessment flag true to
// the pieces. Pure record-keeping: it returns a new entry and changes
// nothing else — no seizure, no recovery action, and (like every access
// toggle) no change to the ID activation state. Deactivation also takes
// the piece away (custody follows the deactivation). Moving a piece
// back to 'active' files no event — it is the resting state.
export function transitionEquipmentRecovery(
  entry: RegistryEntry,
  equipmentId: string,
  next: RegistryEquipmentRecoveryState,
  options: RegistryEquipmentTransitionOptions = {},
): RegistryEntry {
  const piece = entry.issuedEquipment.find((p) => p.id === equipmentId);
  if (!piece) return entry;
  if (next === 'okay_given' && !options.okay?.passkeyConfirmed) {
    // No fingerprint passkey confirmation, no okay: the transition does
    // not happen and nothing is filed on the card.
    return entry;
  }
  const issuedEquipment = entry.issuedEquipment.map((p) =>
    p.id === equipmentId
      ? {
          ...p,
          recoveryState: next,
          custody:
            next === 'deactivated'
              ? ('taken_away' as RegistryEquipmentCustody)
              : p.custody,
        }
      : p,
  );
  let equipmentEvents = entry.equipmentEvents;
  if (next !== 'active') {
    const kind: RegistryEquipmentEventKind = next;
    equipmentEvents = [
      ...entry.equipmentEvents,
      {
        id:
          options.eventId ??
          `${equipmentId}:${next}:${entry.equipmentEvents.length}`,
        equipmentId,
        kind,
        at: options.at ?? null,
        note: options.note ?? '',
        ...(kind === 'okay_given'
          ? {
              givenBy: options.okay?.givenBy ?? null,
              authority: options.okay?.authority ?? null,
              passkeyConfirmed: options.okay?.passkeyConfirmed === true,
              passkeyConfirmedAt: options.okay?.passkeyConfirmedAt ?? null,
            }
          : {}),
      },
    ];
  }
  return {
    ...entry,
    issuedEquipment,
    equipmentEvents,
    equipmentAssessmentNeeded: issuedEquipment.some(
      (p) =>
        p.recoveryState === 'deactivated' ||
        p.recoveryState === 'assessment_pending',
    ),
  };
}

// The deactivation itself (Flip, Dec 24, 2026): deactivate a piece on
// the record and everything files automatically — the piece is taken
// away, the event lands on the card, and Rex's assessment flag goes up.
export function deactivateEquipment(
  entry: RegistryEntry,
  equipmentId: string,
  options: RegistryEquipmentTransitionOptions = {},
): RegistryEntry {
  return transitionEquipmentRecovery(entry, equipmentId, 'deactivated', options);
}

// Recovery proceeds ONLY on the passkey-confirmed okay — never on
// Rex's assessment alone, and never autonomously.
export function recoveryMayProceed(piece: RegistryIssuedEquipment): boolean {
  return piece.recoveryState === 'okay_given';
}

// The passkey-confirmed okay on record for one piece, if there is one:
// the latest okay_given event whose passkeyConfirmed is true. An
// okay_given event without the confirmation is not an okay (validation
// flags it above).
export function passkeyOkayFor(
  entry: RegistryEntry,
  equipmentId: string,
): RegistryEquipmentEvent | null {
  const okays = entry.equipmentEvents.filter(
    (event) =>
      event.equipmentId === equipmentId &&
      event.kind === 'okay_given' &&
      event.passkeyConfirmed === true,
  );
  return okays.length > 0 ? okays[okays.length - 1] : null;
}

export interface RegistryCarriedEquipmentInput {
  id: string;
  kind: RegistryEquipmentKind;
  /** What the owner types in — the equipment that is with him. */
  name?: string;
  /** Optional, owner only: he skips the serial step because he has no
   *  permanent piece. Recorded when he supplies one, never required. */
  serialNumber?: string | null;
  /** When he picked it up (ISO), when the recorder supplies it. */
  at?: string | null;
}

// Add a CARRY entry to the owner's own card (the Level Four exception).
// The owner types what he is carrying; the serial is optional; the
// piece is flagged carried — not permanently assigned — and starts in
// hand, outside the deactivation/recovery flow (nothing is seized back
// from the owner; the flow exists for issued gear). Each add lands on
// the card immediately and STAYS: the carry entries accumulate on his
// entry as his standing equipped-with list — the running record of
// what he is equipped with — not a one-time note.
//
// STRUCTURAL GUARD: this is the ONLY way a carry entry is created, and
// it refuses every entry but the Overall-clearance owner's own — for a
// non-owner entry it returns the entry unchanged, so a carry entry
// cannot be created on anyone else's card. Validation independently
// flags a carried piece found on a non-owner entry, so even a record
// written some other way cannot pass as one.
export function addCarriedEquipment(
  entry: RegistryEntry,
  input: RegistryCarriedEquipmentInput,
): RegistryEntry {
  if (!isOwnerEntry(entry)) return entry;
  const piece: RegistryIssuedEquipment = {
    id: input.id,
    kind: input.kind,
    name: input.name ?? '',
    serialNumber: (input.serialNumber ?? '').trim(),
    assignment: 'carried',
    custody: 'in_hand',
    recoveryState: 'active',
    issuedAt: input.at ?? null,
  };
  return { ...entry, issuedEquipment: [...entry.issuedEquipment, piece] };
}

// ===========================================================================
// QUEUED SECTION D LAYERS (Flip, Dec 24, 2026 design; wired Dec 26, 2026
// under his "merge everything, wire everything up" directive). Everything
// in this section is record/model-level: vocabularies, assignments, and
// logs. No fake entries, no fake numbers — the honest defaults hold.
// ===========================================================================

// ---------------------------------------------------------------------------
// Departments + multiple classifications (Flip, Dec 24, 2026, ~1:20–1:22
// AM ET). A person's classifications are MULTIPLE and tap-to-select:
// whatever is pressed is what the ID carries, and ALL of them show on the
// face card. A classification/position can carry a HIRE-OPEN marker. The
// ten departments are drafted from Flip's twelve hats. The ID itself
// stays simple — badge number — the full list lives on the face card.
// ---------------------------------------------------------------------------

export interface RegistryDepartment {
  id: string;
  label: string;
}

export const REGISTRY_DEPARTMENTS: RegistryDepartment[] = [
  { id: 'human_resources', label: 'Human Resources' },
  { id: 'psychology', label: 'Psychology' },
  { id: 'security', label: 'Security' },
  { id: 'engineering', label: 'Engineering' },
  { id: 'research_development', label: 'Research & Development' },
  { id: 'communications', label: 'Communications' },
  { id: 'clerical_administrative', label: 'Clerical & Administrative' },
  { id: 'finance', label: 'Finance' },
  { id: 'media_content', label: 'Media & Content' },
  { id: 'business_operations', label: 'Business Operations' },
];

export interface RegistryClassification {
  id: string;
  label: string;
  /** The department this classification sits in, or null when it stands
   *  above departments (Principal Investigator). */
  departmentId: string | null;
  /** True for Principal Investigator: Flip's alone. It goes on his
   *  entry AUTOMATICALLY and his is the ONLY entry with that option —
   *  model-enforced in addClassification / ensureOwnerClassifications
   *  and flagged by validation anywhere else. */
  ownerOnly?: boolean;
}

export const PRINCIPAL_INVESTIGATOR_CLASSIFICATION_ID = 'principal_investigator';

export const REGISTRY_CLASSIFICATIONS: RegistryClassification[] = [
  {
    id: PRINCIPAL_INVESTIGATOR_CLASSIFICATION_ID,
    label: 'Principal Investigator',
    departmentId: null,
    ownerOnly: true,
  },
  { id: 'security_officer', label: 'Security', departmentId: 'security' },
  { id: 'engineer', label: 'Engineer', departmentId: 'engineering' },
  { id: 'researcher', label: 'Research & Development', departmentId: 'research_development' },
  { id: 'psychologist', label: 'Psychology', departmentId: 'psychology' },
  { id: 'hr_officer', label: 'Human Resources', departmentId: 'human_resources' },
  { id: 'communications_officer', label: 'Communications', departmentId: 'communications' },
  { id: 'clerk', label: 'Clerical & Administrative', departmentId: 'clerical_administrative' },
  { id: 'finance_officer', label: 'Finance', departmentId: 'finance' },
  { id: 'media_creator', label: 'Media & Content', departmentId: 'media_content' },
  { id: 'operations_manager', label: 'Business Operations', departmentId: 'business_operations' },
];

export function registryClassificationById(
  id: string,
): RegistryClassification | null {
  return REGISTRY_CLASSIFICATIONS.find((c) => c.id === id) ?? null;
}

/** One classification as carried on an entry. */
export interface RegistryClassificationSelection {
  classificationId: string;
  /** Hire-open marker: this classification/position is open to hire. */
  hireOpen?: boolean;
}

export function entryClassifications(
  entry: RegistryEntry,
): RegistryClassificationSelection[] {
  return entry.classifications ?? [];
}

export function entryClassificationLabels(entry: RegistryEntry): string[] {
  return entryClassifications(entry).map(
    (sel) => registryClassificationById(sel.classificationId)?.label ?? sel.classificationId,
  );
}

export function entryHasClassification(
  entry: RegistryEntry,
  classificationId: string,
): boolean {
  return entryClassifications(entry).some(
    (sel) => sel.classificationId === classificationId,
  );
}

// Tap-to-select: pressing a classification adds it if absent, and the
// entry carries ALL of them. Principal Investigator is refused for
// every entry but the owner's own — the function returns the entry
// unchanged, and validation flags a PI selection found anywhere else.
export function addClassification(
  entry: RegistryEntry,
  classificationId: string,
  options: { hireOpen?: boolean } = {},
): RegistryEntry {
  const classification = registryClassificationById(classificationId);
  if (!classification) return entry;
  if (classification.ownerOnly && !isOwnerEntry(entry)) return entry;
  if (entryHasClassification(entry, classificationId)) return entry;
  const selection: RegistryClassificationSelection = {
    classificationId,
    ...(options.hireOpen ? { hireOpen: true } : {}),
  };
  return {
    ...entry,
    classifications: [...entryClassifications(entry), selection],
  };
}

export function removeClassification(
  entry: RegistryEntry,
  classificationId: string,
): RegistryEntry {
  if (classificationId === PRINCIPAL_INVESTIGATOR_CLASSIFICATION_ID && isOwnerEntry(entry)) {
    // PI goes on Flip's entry automatically and stays — it is not a
    // tap-off item on the owner's own card.
    return entry;
  }
  return {
    ...entry,
    classifications: entryClassifications(entry).filter(
      (sel) => sel.classificationId !== classificationId,
    ),
  };
}

export function setClassificationHireOpen(
  entry: RegistryEntry,
  classificationId: string,
  hireOpen: boolean,
): RegistryEntry {
  return {
    ...entry,
    classifications: entryClassifications(entry).map((sel) =>
      sel.classificationId === classificationId
        ? { ...sel, hireOpen }
        : sel,
    ),
  };
}

// Principal Investigator goes on Flip's entry AUTOMATICALLY (Flip,
// Dec 24, 2026, ~1:22 AM ET): an owner entry that lacks it gains it;
// a non-owner entry is returned unchanged (and never gains it here).
export function ensureOwnerClassifications(entry: RegistryEntry): RegistryEntry {
  if (!isOwnerEntry(entry)) return entry;
  return addClassification(entry, PRINCIPAL_INVESTIGATOR_CLASSIFICATION_ID);
}

// ---------------------------------------------------------------------------
// Access points — kinds + security levels (Flip, Dec 24, 2026, ~1:24 AM
// ET) and vehicle access points (Flip, Dec 24, 2026, ~1:53 AM ET).
// Gates/doors carry a security level 1, 2, or 3 alongside allowed /
// restricted. A vehicle access point states the KIND of vehicle:
// e-moto e-bike, regular cruiser, or transporting vehicle (utility van
// or bigger). The governing rule from the base model still holds:
// toggles never change ID activation.
// ---------------------------------------------------------------------------

export type RegistryAccessPointKind = 'gate' | 'door' | 'area' | 'vehicle';

export const REGISTRY_ACCESS_POINT_KINDS: Record<
  RegistryAccessPointKind,
  { kind: RegistryAccessPointKind; label: string }
> = {
  gate: { kind: 'gate', label: 'Gate' },
  door: { kind: 'door', label: 'Door' },
  area: { kind: 'area', label: 'Area' },
  vehicle: { kind: 'vehicle', label: 'Vehicle' },
};

export const REGISTRY_ACCESS_SECURITY_LEVELS: readonly number[] = [1, 2, 3];

export function isValidAccessSecurityLevel(level: unknown): boolean {
  return (
    typeof level === 'number' &&
    REGISTRY_ACCESS_SECURITY_LEVELS.includes(level)
  );
}

export type RegistryVehicleKind =
  | 'e_moto_ebike'
  | 'regular_cruiser'
  | 'transporting_vehicle';

export const REGISTRY_VEHICLE_KINDS: Record<
  RegistryVehicleKind,
  { kind: RegistryVehicleKind; label: string }
> = {
  e_moto_ebike: { kind: 'e_moto_ebike', label: 'E-moto e-bike' },
  regular_cruiser: { kind: 'regular_cruiser', label: 'Regular cruiser' },
  transporting_vehicle: {
    kind: 'transporting_vehicle',
    label: 'Transporting vehicle — utility van or bigger',
  },
};

export interface RegistryAccessPointInput {
  id: string;
  name: string;
  access?: RegistryAccessState;
  kind?: RegistryAccessPointKind;
  securityLevel?: number;
  vehicleKind?: RegistryVehicleKind;
}

// Add a named access point. Refusals (entry returned unchanged): a
// security level outside 1–3, or a vehicle access point with no vehicle
// kind stated. A vehicle kind on a non-vehicle point is dropped, never
// recorded wrong.
export function addAccessPoint(
  entry: RegistryEntry,
  input: RegistryAccessPointInput,
): RegistryEntry {
  if (
    input.securityLevel !== undefined &&
    !isValidAccessSecurityLevel(input.securityLevel)
  ) {
    return entry;
  }
  if (input.kind === 'vehicle' && !input.vehicleKind) return entry;
  const point: RegistryAccessPoint = {
    id: input.id,
    name: input.name,
    access: input.access ?? 'restricted',
    ...(input.kind ? { kind: input.kind } : {}),
    ...(input.securityLevel !== undefined
      ? { securityLevel: input.securityLevel }
      : {}),
    ...(input.kind === 'vehicle' && input.vehicleKind
      ? { vehicleKind: input.vehicleKind }
      : {}),
  };
  return { ...entry, accessPoints: [...entry.accessPoints, point] };
}

// ---------------------------------------------------------------------------
// Vehicle Registry (Flip, Dec 24, 2026, ~1:29 AM ET): a vehicle locks
// onto the profile of whoever takes it; under Flip, vehicle + serial are
// matched to their face card. Flip himself only taps his face card that
// day to note what he took — no serial required for him (the same shape
// as his Level Four carry exception: everyone else registers in full).
// ---------------------------------------------------------------------------

export interface RegistryVehicleAssignment {
  id: string;
  /** The vehicle as recorded (e.g. "E-moto", "Hoover"). */
  name: string;
  kind: RegistryVehicleKind;
  /** The vehicle's serial, matched to the face card. Required for
   *  everyone under Flip; empty only on the owner's own entry. */
  serialNumber: string;
  /** When the vehicle was taken (ISO), when the recorder supplies it. */
  takenAt?: string | null;
  note?: string;
}

export interface RegistryVehicleInput {
  id: string;
  name: string;
  kind: RegistryVehicleKind;
  serialNumber?: string | null;
  takenAt?: string | null;
  note?: string;
}

// Match a vehicle to a face card. A non-owner assignment without its
// serial is REFUSED (entry returned unchanged) — vehicle + serial are
// matched to the card, or the assignment does not exist. On the owner's
// own entry the serial is optional: he taps his card and notes what he
// took.
export function assignVehicle(
  entry: RegistryEntry,
  input: RegistryVehicleInput,
): RegistryEntry {
  const serial = (input.serialNumber ?? '').trim();
  if (!isOwnerEntry(entry) && !serial) return entry;
  const vehicle: RegistryVehicleAssignment = {
    id: input.id,
    name: input.name,
    kind: input.kind,
    serialNumber: serial,
    takenAt: input.takenAt ?? null,
    ...(input.note ? { note: input.note } : {}),
  };
  return { ...entry, vehicles: [...(entry.vehicles ?? []), vehicle] };
}

export function entryVehicles(entry: RegistryEntry): RegistryVehicleAssignment[] {
  return entry.vehicles ?? [];
}

// ---------------------------------------------------------------------------
// HR payroll + time on the face card (Flip, Dec 24, 2026, ~1:30–1:33 AM
// ET). Every face card carries clock-in / clock-out, payroll info, and
// compliance figures figured to taxes (Social Security, Medicare,
// everything HR needs). The AI engine (Luna now, Rex when live) pulls
// what it needs from the face card and figures the HR + Clerical work.
// RECORD-KEEPING ONLY: this model stores what is recorded; it files no
// taxes, withholds nothing, and contacts no one — actual filing and
// withholding run through real tax channels when there are real
// employees. No payroll numbers are seeded or invented: every figure
// starts empty and is recorded only from a real record.
// ---------------------------------------------------------------------------

export interface RegistryHrTimeEntry {
  id: string;
  /** ISO timestamp of the clock-in. */
  clockInAt: string;
  /** ISO timestamp of the clock-out, or null while still clocked in. */
  clockOutAt: string | null;
  note?: string;
}

export interface RegistryHrPayroll {
  /** Payroll identifier as recorded (e.g. an employee/payroll number). */
  payrollId: string;
  /** Position the payroll record runs under, as recorded. */
  position: string;
  /** Pay basis as recorded in words (e.g. "hourly", "salary") — a
   *  recorded label, never a computed figure. */
  payBasis: string;
  /** Tax/compliance figures as recorded on the card — strings exactly
   *  as figured and recorded by the engine from the face card; empty
   *  until a real record supplies them. */
  taxFigures: {
    socialSecurity: string;
    medicare: string;
    federalWithholding: string;
    stateWithholding: string;
  };
}

export function emptyHrPayroll(): RegistryHrPayroll {
  return {
    payrollId: '',
    position: '',
    payBasis: '',
    taxFigures: {
      socialSecurity: '',
      medicare: '',
      federalWithholding: '',
      stateWithholding: '',
    },
  };
}

export function entryHrTimeEntries(entry: RegistryEntry): RegistryHrTimeEntry[] {
  return entry.hrTimeEntries ?? [];
}

export function clockIn(
  entry: RegistryEntry,
  input: { id: string; at: string; note?: string },
): RegistryEntry {
  const timeEntry: RegistryHrTimeEntry = {
    id: input.id,
    clockInAt: input.at,
    clockOutAt: null,
    ...(input.note ? { note: input.note } : {}),
  };
  return { ...entry, hrTimeEntries: [...entryHrTimeEntries(entry), timeEntry] };
}

export function clockOut(
  entry: RegistryEntry,
  timeEntryId: string,
  at: string,
): RegistryEntry {
  return {
    ...entry,
    hrTimeEntries: entryHrTimeEntries(entry).map((t) =>
      t.id === timeEntryId ? { ...t, clockOutAt: at } : t,
    ),
  };
}

// ---------------------------------------------------------------------------
// End-of-day HR change rollup (Flip, Dec 24, 2026, ~1:33 AM ET): at the
// end of the day a rollup lists ONLY that day's changes, in order — new
// face cards, employee changes, anybody detained, the sick, everything.
// Its own record: HR is a SEPARATE lane from DOE records and never
// merges into the DOE report.
// ---------------------------------------------------------------------------

export interface RegistryChangeEvent {
  id: string;
  /** When the change happened (ISO). The date part (first 10 chars)
   *  decides which day's rollup the change belongs to. */
  at: string;
  /** What changed, in plain words. */
  summary: string;
}

export function recordEntryChange(
  entry: RegistryEntry,
  change: RegistryChangeEvent,
): RegistryEntry {
  return { ...entry, changeLog: [...(entry.changeLog ?? []), change] };
}

export interface RegistryHrRollupItem {
  entryId: string;
  entryName: string;
  at: string;
  summary: string;
}

// The rollup for one day (dateISO = 'YYYY-MM-DD'): every change whose
// recorded date is that day and no other, across all entries, in the
// order they happened.
export function hrDailyRollup(
  entries: readonly RegistryEntry[],
  dateISO: string,
): RegistryHrRollupItem[] {
  const items: RegistryHrRollupItem[] = [];
  for (const entry of entries) {
    for (const change of entry.changeLog ?? []) {
      if (change.at.slice(0, 10) === dateISO) {
        items.push({
          entryId: entry.id,
          entryName: entry.name,
          at: change.at,
          summary: change.summary,
        });
      }
    }
  }
  return items.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
}

// ---------------------------------------------------------------------------
// Live-picture rule — anti-spoof (Flip, Dec 24, 2026, queued layer).
// Registry photos must be REAL LIVE pictures, eyes open — AI pictures
// and photos of another phone/PC/picture are detected and rejected right
// away. HONEST BOUND: detection is best-effort. This model records the
// rule and the check's outcome state; it does NOT perform detection and
// fakes none. A "passed" outcome means exactly: no bad signs detected —
// never certainty that the picture is genuine.
// ---------------------------------------------------------------------------

export type RegistryPhotoIntakeOutcome =
  | 'not_checked'
  | 'no_bad_signs_detected'
  | 'rejected';

export const REGISTRY_PHOTO_INTAKE_OUTCOMES: Record<
  RegistryPhotoIntakeOutcome,
  { outcome: RegistryPhotoIntakeOutcome; label: string; description: string }
> = {
  not_checked: {
    outcome: 'not_checked',
    label: 'Not checked',
    description: 'No live-picture check has been recorded for this photo yet.',
  },
  no_bad_signs_detected: {
    outcome: 'no_bad_signs_detected',
    label: 'No bad signs detected',
    description:
      'The live-picture check ran and found no bad signs. Best-effort only: a pass means no bad signs were detected, never certainty that the picture is genuine.',
  },
  rejected: {
    outcome: 'rejected',
    label: 'Rejected',
    description:
      'The live-picture check rejected this photo (eyes closed, an AI picture, or a picture of another screen/picture). A failed check is a hard reject.',
  },
};

export interface RegistryPhotoIntakeCheck {
  /** The standing rule this check enforces. */
  rule: 'live_picture_only';
  /** Eyes open in the live picture — required for acceptance. */
  eyesOpen: boolean | null;
  /** Where the picture came from, as recorded. */
  source: 'live_camera' | 'unknown';
  outcome: RegistryPhotoIntakeOutcome;
  /** Plain on-record reason, required when the outcome is a reject. */
  reason: string;
  /** When the check ran (ISO), when the recorder supplies it. */
  checkedAt: string | null;
}

// Record a live-picture check outcome on an entry. A reject must carry
// its plain reason — a reject recorded without one is refused (entry
// returned unchanged), so no silent rejection exists in this model.
export function recordPhotoIntakeCheck(
  entry: RegistryEntry,
  check: RegistryPhotoIntakeCheck,
): RegistryEntry {
  if (check.outcome === 'rejected' && !check.reason.trim()) return entry;
  return { ...entry, photoIntake: check };
}

// The pairing rule: signature and fingerprint travel together, or the
// record is incomplete. Holds for everyone — owner, hire, person in
// question — no exceptions.
export function hasSignatureFingerprintPair(entry: RegistryEntry): boolean {
  return entry.signatureImageRef != null && entryHasAnyFingerprint(entry);
}

export function validateRegistryEntry(entry: RegistryEntry): string[] {
  const issues: string[] = [];
  if (!entry.name.trim()) issues.push('Entry has no name.');
  if (entry.signatureImageRef != null && !entryHasAnyFingerprint(entry)) {
    issues.push(
      'Signature without a fingerprint — signature and fingerprint are always paired.',
    );
  }
  if (entry.signatureImageRef == null && entryHasAnyFingerprint(entry)) {
    issues.push(
      'Fingerprint without a signature — signature and fingerprint are always paired.',
    );
  }
  if (
    entry.statusReason != null &&
    entry.status !== 'contained' &&
    entry.status !== 'quarantined'
  ) {
    issues.push('A status reason belongs only to a Contained or Quarantined entry.');
  }
  for (const piece of entry.issuedEquipment) {
    const label = piece.name || REGISTRY_EQUIPMENT_KINDS[piece.kind].label;
    if (isCarriedEquipment(piece)) {
      // The Level Four exception: a carry entry's empty serial is the
      // design, never a flag — but only on the owner's own entry. A
      // carried piece anywhere else is the exception misapplied.
      if (!isOwnerEntry(entry)) {
        issues.push(
          `Carried equipment on a non-owner entry (${label}) — the Level Four carry exception belongs to the owner's own entry (Overall clearance) only; everyone else's equipment is a registered assignment with its serial number.`,
        );
      }
      continue;
    }
    if (!piece.serialNumber.trim()) {
      issues.push(
        `Issued equipment without its serial/identifying number (${label}) — every issued piece is registered by its numbers.`,
      );
    }
  }
  for (const point of entry.accessPoints) {
    if (!point.name.trim()) {
      issues.push(
        'An access point has no door/area name — access is recorded per named door or area.',
      );
    }
  }
  for (const piece of entry.issuedEquipment) {
    // Carried pieces (the owner's Level Four carry entries) never enter
    // the deactivation/recovery flow — none of these checks apply.
    if (isCarriedEquipment(piece)) continue;
    const label =
      piece.name || REGISTRY_EQUIPMENT_KINDS[piece.kind].label;
    if (piece.recoveryState === 'deactivated' && piece.custody === 'in_hand') {
      issues.push(
        `Deactivated equipment still marked in hand (${label}) — deactivation takes the piece away.`,
      );
    }
    if (
      piece.recoveryState === 'okay_given' &&
      !passkeyOkayFor(entry, piece.id)
    ) {
      issues.push(
        `${label} is marked okay-given with no passkey-confirmed okay on record — the okay exists only through a fingerprint passkey in the Rex app.`,
      );
    }
    if (
      (piece.recoveryState === 'recovered' ||
        piece.recoveryState === 'outstanding') &&
      !passkeyOkayFor(entry, piece.id)
    ) {
      issues.push(
        `Recovery outcome logged for ${label} without a passkey-confirmed okay on record — recovery proceeds only on that okay, never on Rex’s assessment alone.`,
      );
    }
  }
  for (const event of entry.equipmentEvents) {
    if (event.kind === 'okay_given' && event.passkeyConfirmed !== true) {
      issues.push(
        'An okay is on record without fingerprint passkey confirmation — no fingerprint, no okay: approvals in this system are passkey approvals only.',
      );
    }
  }
  for (const event of entry.equipmentEvents) {
    const target = entry.issuedEquipment.find(
      (piece) => piece.id === event.equipmentId,
    );
    if (!target) {
      issues.push(
        'An equipment event names a piece that is not on this entry’s issued-equipment register.',
      );
    } else if (isCarriedEquipment(target)) {
      issues.push(
        'An equipment event names a carried piece — the owner’s carry entries never enter the deactivation/recovery flow.',
      );
    }
  }
  // --- Queued layers (Dec 26, 2026) --------------------------------------
  const seenClassifications = new Set<string>();
  for (const sel of entryClassifications(entry)) {
    const classification = registryClassificationById(sel.classificationId);
    if (!classification) {
      issues.push(
        `An unknown classification is on this entry (${sel.classificationId}) — classifications come from the recorded vocabulary.`,
      );
      continue;
    }
    if (seenClassifications.has(sel.classificationId)) {
      issues.push(
        `The ${classification.label} classification is on this entry twice — tap-to-select carries each classification once.`,
      );
    }
    seenClassifications.add(sel.classificationId);
    if (classification.ownerOnly && !isOwnerEntry(entry)) {
      issues.push(
        'Principal Investigator is on a non-owner entry — it belongs to Flip’s own entry only, and no other entry carries that option.',
      );
    }
  }
  for (const point of entry.accessPoints) {
    if (
      point.securityLevel !== undefined &&
      !isValidAccessSecurityLevel(point.securityLevel)
    ) {
      issues.push(
        `An access point (${point.name || 'unnamed'}) carries security level ${point.securityLevel} — gate/door levels are 1, 2, or 3.`,
      );
    }
    if (point.kind === 'vehicle' && !point.vehicleKind) {
      issues.push(
        `A vehicle access point (${point.name || 'unnamed'}) does not state its vehicle kind — e-moto e-bike, regular cruiser, or transporting vehicle.`,
      );
    }
  }
  for (const vehicle of entryVehicles(entry)) {
    if (!isOwnerEntry(entry) && !vehicle.serialNumber.trim()) {
      issues.push(
        `A vehicle on this card (${vehicle.name || REGISTRY_VEHICLE_KINDS[vehicle.kind].label}) has no serial matched to it — vehicle + serial are matched to the face card for everyone under Flip; the no-serial tap is his own card only.`,
      );
    }
  }
  if (
    entry.photoIntake?.outcome === 'rejected' &&
    !entry.photoIntake.reason.trim()
  ) {
    issues.push(
      'A live-picture rejection is on record without its plain reason — a reject always says why.',
    );
  }
  return issues;
}

export function validateRegistryCollection(
  entries: readonly RegistryEntry[],
): string[] {
  const issues: string[] = [];
  const overallHolders = entries.filter((e) => e.clearance === 'overall');
  if (overallHolders.length > 1) {
    issues.push(
      'Overall clearance has more than one holder — it belongs to the owner’s own entry only.',
    );
  }
  const piHolders = entries.filter((e) =>
    entryHasClassification(e, PRINCIPAL_INVESTIGATOR_CLASSIFICATION_ID),
  );
  if (piHolders.length > 1) {
    issues.push(
      'Principal Investigator is carried by more than one entry — Flip is the only Principal Investigator.',
    );
  }
  for (const entry of entries) {
    for (const issue of validateRegistryEntry(entry)) {
      issues.push(`${entry.name || entry.id}: ${issue}`);
    }
  }
  return issues;
}

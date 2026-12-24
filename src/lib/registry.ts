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
export type RegistryEquipmentKind =
  | 'taser'
  | 'primary_weapon'
  | 'handcuffs'
  | 'radio'
  | 'other';

export const REGISTRY_EQUIPMENT_KINDS: Record<
  RegistryEquipmentKind,
  { kind: RegistryEquipmentKind; label: string }
> = {
  taser: { kind: 'taser', label: 'Taser' },
  primary_weapon: { kind: 'primary_weapon', label: 'Primary weapon' },
  handcuffs: { kind: 'handcuffs', label: 'Handcuffs' },
  radio: { kind: 'radio', label: 'Radio' },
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

export interface RegistryIssuedEquipment {
  id: string;
  kind: RegistryEquipmentKind;
  /** The equipment's name/type as recorded (e.g. the specific model). */
  name: string;
  /** Serial / identifying number on the piece. Every piece is registered
   *  by its numbers — an entry without one is flagged by validation. */
  serialNumber: string;
  /** Custody toggle: the piece is in the person's hands, or taken away.
   *  Independent of ID activation — see the governing rule above. */
  custody: RegistryEquipmentCustody;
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
   *  with its serial/identifying number. */
  issuedEquipment: RegistryIssuedEquipment[];
  /** Named doors/areas this person's ID can or cannot open — each one
   *  allowed or restricted. Toggling these never changes idActivation. */
  accessPoints: RegistryAccessPoint[];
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
  return {
    equipmentInHand: entry.issuedEquipment.filter(
      (piece) => piece.custody === 'in_hand',
    ).length,
    equipmentTotal: entry.issuedEquipment.length,
    accessPointsAllowed: entry.accessPoints.filter(
      (point) => point.access === 'allowed',
    ).length,
    accessPointsTotal: entry.accessPoints.length,
  };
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
    if (!piece.serialNumber.trim()) {
      issues.push(
        `Issued equipment without its serial/identifying number (${piece.name || REGISTRY_EQUIPMENT_KINDS[piece.kind].label}) — every issued piece is registered by its numbers.`,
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
  for (const entry of entries) {
    for (const issue of validateRegistryEntry(entry)) {
      issues.push(`${entry.name || entry.id}: ${issue}`);
    }
  }
  return issues;
}

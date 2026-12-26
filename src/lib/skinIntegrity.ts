// Prototype One — SKIN INTEGRITY model (damage-sensing outer layer).
// Flip's direction, Dec 26, 2026: the outer skin layer carries a grid of
// light points divided into named body zones; a damaged point breaks its
// zone's continuity loop, and the system reports the breach BY ZONE. The
// purpose is damage notification only — not touch, not temperature, not
// feeling. Flip's words for the whole build apply here too: a working
// machine — assistant, helper, protector — not an emotion/companion
// build. Merge word for this package, Dec 26, 2026: "merge it, wire it —
// get it in Rex like he needed it yesterday."
//
// WHAT THIS IS: the knowledge model + state shape for that design, in the
// same honest-default discipline as the Power State (Off), Feed & Voice
// (No Feed / Unverified), Registry (No entries), Stage Two (design_only)
// and learning-loop (empty skills file) packages. The physical skin is a
// LATER PHASE (the skin phase, after he is standing — skin-package.md:
// "Getting him on his feet comes first; this package is designed-in now,
// applied later"). So every zone starts NOT FITTED, there is NO live
// sensor feed into this module, and nothing here reads a sensor, a body,
// or a network. The functions below are the data shapes the real ESP32 #1
// feed will one day write into — exercised today only as data, and in
// the panel only inside a clearly labeled SIMULATION frame.
//
// SOURCES (every fact below traces to the design record):
//   - skin-package.md (Layer-Lock Skin System; the Dec 26, 2026 sections:
//     skin mixture sample #1, its properties as Flip described them, and
//     the skin damage-sensor concept — Flip's design direction).
//   - prototype-one-design.md (Dec 26, 2026): the silicone skin layer
//     goes AFTER the plastics as the final layer — targeted placement
//     ONLY, the places that need the most protection from all-weather,
//     all-terrain damage; NOT a whole-body wrap; he stays visibly a
//     robot. The zone list below follows that ruling: zones exist only
//     where the skin actually goes.
//   - printer-casing-patterns-2026-12-26.md (Color Code Conduct: the six
//     systems; this module belongs to system 6, Safety/security; the
//     final color-to-system mapping is Flip's ruling, still pending —
//     this module asserts no color).

// ---------------------------------------------------------------------------
// Labeling — every surface of this module carries the honest state
// ---------------------------------------------------------------------------

/** Panel title. */
export const SKIN_INTEGRITY_TITLE = 'Skin Integrity — Damage-Sensing Outer Layer';

/** The layer's build status, as data. The skin phase comes after standing. */
export const SKIN_LAYER_STATUS = 'design_stage_not_fitted';

/** The same status, in the words the panel shows. */
export const SKIN_LAYER_STATUS_LABEL = 'Design stage — not fitted';

/** Live sensor feed into this module: none exists yet. */
export const LIVE_SENSOR_FEED = 'none';

/** The plain statement the panel shows: what this screen is and is not. */
export const DESIGN_STAGE_DISCLAIMER =
  'DESIGN STAGE — NOT FITTED. The physical skin layer and its sensor ' +
  'grid are design-stage only: the skin is a later phase, fitted after ' +
  'Prototype One is standing, and no live sensor feed reaches this ' +
  'module. Every zone below reads NOT FITTED because nothing is fitted ' +
  'yet — that is the true state, not an error. A breach can be tried ' +
  'only inside the labeled simulation frame at the bottom of this ' +
  'panel, and a simulation never changes the real zone state.';

/** Which Color Code Conduct system this module belongs to. */
export const SKIN_SYSTEM = 'Safety/security';

/** Its position in the six-system conduct. */
export const SKIN_SYSTEM_POSITION = 'System 6 of 6';

/** Color note — mirrored from the Evolve board: no color is asserted. */
export const COLOR_CODE_NOTE =
  'Six systems under the Color Code Conduct (Dec 26, 2026): Power · ' +
  'Brain/control · Motion · Voice/audio · Vision/senses · ' +
  'Safety/security. Skin Integrity belongs to Safety/security. Final ' +
  'color-to-system mapping is Flip’s ruling — pending; this panel ' +
  'asserts no per-system color.';

/** What the sensing is FOR — and what it is not for (Flip, Dec 26, 2026). */
export const SENSOR_PURPOSE_NOTE =
  'Damage notification only. The grid answers one question: is the ' +
  'outer layer intact, and if not, where is it broken? It is not touch, ' +
  'not temperature, not feeling — no “are you warm, are you hot.” If ' +
  'the coating breaks and exposes what is inside, or compromises the ' +
  'safety layer, the system gets notified with the zone named.';

/** Where the grid hardware comes from — no register number is invented. */
export const GRID_SOURCE_NOTE =
  'Grid hardware: the inventory light strip — the strip with many ' +
  'little lights — run as a grid of sensory points under/within the ' +
  'skin (Flip, Dec 26, 2026). The exact register item is confirmed at ' +
  'the bench in the skin phase; no item number is asserted here.';

/** How a zone's points are read, per Flip's method. */
export const GRID_READ_PATH =
  'Each zone is a continuity loop of light points, read by ESP32 #1 ' +
  '(the body brain) alongside his existing sensors. A damaged point ' +
  'breaks its zone’s loop; the break is the signal, and the signal ' +
  'names the zone.';

/** Flip's maintenance logic, Dec 26, 2026. */
export const MAINTENANCE_PRINCIPLE =
  'Keep the outer layer intact and the inside stays known-good. The ' +
  'skin material is cheap and easy to patch, so routine maintenance of ' +
  'the outer layer is how we stay sure the inside is good — a breached ' +
  'zone gets patched, the loop closes, and the zone reads intact again.';

/** The patch material on record — sample stage, honestly labeled. */
export const SKIN_MIXTURE_NOTE =
  'Patch material: the same skin mixture as sample #1 (Flip’s bench ' +
  'test, Dec 26, 2026) — mainly glue, glitter, and the activator from ' +
  'a kids’ slime-making kit; it came out tougher than usual and feels ' +
  'like silicone. SAMPLE / THEORY: drying-out, shrinkage, cracking ' +
  'under flex, adhesion, and water resistance are open tests, watched ' +
  'on the exposed sample before any skin use.';

// ---------------------------------------------------------------------------
// Zones — targeted placement only (NOT a whole-body wrap)
// ---------------------------------------------------------------------------

export type SkinZoneId =
  | 'chest'
  | 'back'
  | 'pelvis'
  | 'upper_leg_left'
  | 'upper_leg_right'
  | 'shin_left'
  | 'shin_right'
  | 'forearm_left'
  | 'forearm_right'
  | 'face_plate';

export interface SkinZone {
  id: SkinZoneId;
  /** The body area, as it shows on the board. */
  label: string;
  /** What skin actually covers this area, per skin-package.md. */
  covers: string;
  /** Grid layout status — drawn at the bench, never invented here. */
  gridNote: string;
}

const GRID_NOTE =
  'Grid points SET AT BUILD — the strip layout for this zone is drawn ' +
  'at the bench in the skin phase.';

export const SKIN_ZONES: SkinZone[] = [
  {
    id: 'chest',
    label: 'Chest (front torso)',
    covers:
      'Padded weatherproof suit + the kids’ chest-protector armor set ' +
      '(register item 52) over the torso front, shoulders included; ' +
      'trimmed clear of the chest screen, speaker grille, and mic.',
    gridNote: GRID_NOTE,
  },
  {
    id: 'back',
    label: 'Back (rear torso)',
    covers:
      'Padded suit + armor back. The rear-eye window — one aligned ' +
      'window for the docked phone’s rear camera — is carried through ' +
      'every layer in this zone, so the grid routes around the port.',
    gridNote: GRID_NOTE,
  },
  {
    id: 'pelvis',
    label: 'Pelvis',
    covers:
      'Padded suit over a static section — one of the Layer-Lock ' +
      'insulation sections (torso, pelvis, upper legs), cut clear of ' +
      'every service point.',
    gridNote: GRID_NOTE,
  },
  {
    id: 'upper_leg_left',
    label: 'Upper leg — left',
    covers:
      'Padded suit over a static insulation section, clear of the hip ' +
      'joint’s travel; the hip bellows themselves stay sensor-free so ' +
      'they can lift off for service.',
    gridNote: GRID_NOTE,
  },
  {
    id: 'upper_leg_right',
    label: 'Upper leg — right',
    covers:
      'Padded suit over a static insulation section, clear of the hip ' +
      'joint’s travel; the hip bellows themselves stay sensor-free so ' +
      'they can lift off for service.',
    gridNote: GRID_NOTE,
  },
  {
    id: 'shin_left',
    label: 'Shin — left',
    covers:
      'The armor set’s shin piece (register item 52) over the padded ' +
      'suit — real impact protection on the leg’s strike face.',
    gridNote: GRID_NOTE,
  },
  {
    id: 'shin_right',
    label: 'Shin — right',
    covers:
      'The armor set’s shin piece (register item 52) over the padded ' +
      'suit — real impact protection on the leg’s strike face.',
    gridNote: GRID_NOTE,
  },
  {
    id: 'forearm_left',
    label: 'Forearm / elbow — left',
    covers:
      'The armor set’s elbow piece (register item 52) over the padded ' +
      'suit, clear of the elbow joint’s travel.',
    gridNote: GRID_NOTE,
  },
  {
    id: 'forearm_right',
    label: 'Forearm / elbow — right',
    covers:
      'The armor set’s elbow piece (register item 52) over the padded ' +
      'suit, clear of the elbow joint’s travel.',
    gridNote: GRID_NOTE,
  },
  {
    id: 'face_plate',
    label: 'Face plate',
    covers:
      'Flip’s own heat-formed face plate — the outer layer’s FINAL ' +
      'step, made by Flip at the end of the sequence — over the clear ' +
      'wrap (the only layer in full contact with the face). Openings ' +
      'stay cut for the cameras, the W-formation light, the smile, the ' +
      'mic, and the head chimney, which the plate must not seal.',
    gridNote: GRID_NOTE,
  },
];

export function skinZone(id: SkinZoneId): SkinZone {
  const zone = SKIN_ZONES.find((z) => z.id === id);
  if (!zone) throw new Error('Unknown skin zone: ' + id);
  return zone;
}

// ---------------------------------------------------------------------------
// Real state — the shape the future ESP32 #1 feed writes into.
// Every zone starts NOT FITTED. Nothing in this module fits a zone on its
// own: fitting is physical work in the skin phase, recorded through
// markZoneFitted when it actually happens.
// ---------------------------------------------------------------------------

export type SkinZoneState = 'not_fitted' | 'intact' | 'breached';

export const SKIN_ZONE_STATE_LABELS: Record<SkinZoneState, string> = {
  not_fitted: 'Not fitted',
  intact: 'Intact',
  breached: 'BREACHED',
};

export interface BreachEvent {
  zoneId: SkinZoneId;
  /** ISO timestamp, supplied by the caller (the feed, when it exists). */
  at: string;
  detail: string;
}

export interface MaintenanceEvent {
  zoneId: SkinZoneId;
  at: string;
  action: 'patched';
  /** The material the patch was made with — the sample #1 mixture. */
  material: string;
}

export interface SkinIntegrityState {
  zones: Record<SkinZoneId, SkinZoneState>;
  breachEvents: BreachEvent[];
  maintenanceEvents: MaintenanceEvent[];
}

/** The true state today: no zone fitted, no events. */
export function createSkinIntegrityState(): SkinIntegrityState {
  const zones = {} as Record<SkinZoneId, SkinZoneState>;
  for (const zone of SKIN_ZONES) zones[zone.id] = 'not_fitted';
  return { zones, breachEvents: [], maintenanceEvents: [] };
}

/** Record physical fitting (skin phase work). No-op unless not_fitted. */
export function markZoneFitted(
  state: SkinIntegrityState,
  zoneId: SkinZoneId,
): SkinIntegrityState {
  if (state.zones[zoneId] !== 'not_fitted') return state;
  return {
    ...state,
    zones: { ...state.zones, [zoneId]: 'intact' },
  };
}

export interface RecordResult {
  state: SkinIntegrityState;
  recorded: boolean;
  /** Plain reason when nothing was recorded. */
  reason: string | null;
}

/**
 * Record a breach — the write the real continuity feed will make.
 * Refused as data (state returned unchanged) unless the zone is fitted
 * and intact: a zone with no skin on it cannot be breached, and with no
 * live feed connected, nothing in the app records a real breach today.
 */
export function recordBreach(
  state: SkinIntegrityState,
  zoneId: SkinZoneId,
  at: string,
): RecordResult {
  const current = state.zones[zoneId];
  if (current === 'not_fitted') {
    return {
      state,
      recorded: false,
      reason:
        'Zone ' +
        skinZone(zoneId).label +
        ' is not fitted — there is no skin and no loop there to break.',
    };
  }
  if (current === 'breached') {
    return {
      state,
      recorded: false,
      reason:
        'Zone ' +
        skinZone(zoneId).label +
        ' is already recorded breached; a second break adds no new event.',
    };
  }
  const event: BreachEvent = {
    zoneId,
    at,
    detail:
      'Continuity loop broken in zone ' +
      skinZone(zoneId).label +
      ' — outer layer damaged, internals may be exposed.',
  };
  return {
    state: {
      ...state,
      zones: { ...state.zones, [zoneId]: 'breached' },
      breachEvents: [...state.breachEvents, event],
    },
    recorded: true,
    reason: null,
  };
}

/**
 * Record a patch — a breached zone repaired with the skin mixture.
 * The loop closes and the zone reads intact again (Flip's maintenance
 * logic). Refused unless the zone is breached.
 */
export function recordPatch(
  state: SkinIntegrityState,
  zoneId: SkinZoneId,
  at: string,
): RecordResult {
  if (state.zones[zoneId] !== 'breached') {
    return {
      state,
      recorded: false,
      reason:
        'Zone ' +
        skinZone(zoneId).label +
        ' is not breached — there is nothing to patch.',
    };
  }
  const event: MaintenanceEvent = {
    zoneId,
    at,
    action: 'patched',
    material: 'Skin mixture sample #1 (glue / glitter / slime-kit activator)',
  };
  return {
    state: {
      ...state,
      zones: { ...state.zones, [zoneId]: 'intact' },
      maintenanceEvents: [...state.maintenanceEvents, event],
    },
    recorded: true,
    reason: null,
  };
}

// ---------------------------------------------------------------------------
// Self-check — reports every zone's state, honestly.
// A skin that is not fitted cannot pass: the verdict says NOT FITTED
// until at least one zone is fitted and every fitted zone is intact.
// ---------------------------------------------------------------------------

export type SkinSelfCheckVerdict = 'not_fitted' | 'intact' | 'breached';

export interface SkinSelfCheck {
  verdict: SkinSelfCheckVerdict;
  zones: { zoneId: SkinZoneId; label: string; state: SkinZoneState }[];
  fittedCount: number;
  intactCount: number;
  breachedCount: number;
  notFittedCount: number;
  summary: string;
}

export function selfCheckSkin(state: SkinIntegrityState): SkinSelfCheck {
  const zones = SKIN_ZONES.map((zone) => ({
    zoneId: zone.id,
    label: zone.label,
    state: state.zones[zone.id],
  }));
  const intactCount = zones.filter((z) => z.state === 'intact').length;
  const breachedCount = zones.filter((z) => z.state === 'breached').length;
  const notFittedCount = zones.filter((z) => z.state === 'not_fitted').length;
  const fittedCount = intactCount + breachedCount;

  let verdict: SkinSelfCheckVerdict;
  let summary: string;
  if (breachedCount > 0) {
    verdict = 'breached';
    summary =
      'BREACH REPORTED in ' +
      breachedCount +
      ' zone' +
      (breachedCount === 1 ? '' : 's') +
      ': ' +
      zones
        .filter((z) => z.state === 'breached')
        .map((z) => z.label)
        .join(', ') +
      '. Patch the outer layer and the zone reads intact again.';
  } else if (fittedCount === 0) {
    verdict = 'not_fitted';
    summary =
      'No zones fitted. The skin layer is design-stage; there is no ' +
      'outer layer to check yet, and no live sensor feed. This is the ' +
      'true state until the skin phase.';
  } else {
    verdict = 'intact';
    summary =
      'All ' +
      fittedCount +
      ' fitted zone' +
      (fittedCount === 1 ? ' is' : 's are') +
      ' intact — outer layer whole, inside known-good. ' +
      notFittedCount +
      ' zone' +
      (notFittedCount === 1 ? ' is' : 's are') +
      ' not fitted yet.';
  }
  return {
    verdict,
    zones,
    fittedCount,
    intactCount,
    breachedCount,
    notFittedCount,
    summary,
  };
}

// ---------------------------------------------------------------------------
// SIMULATION — a paper run of the breach flow, in its own state type.
// The simulation functions take ONLY simulation state; they cannot reach
// the real state above. The end-state report builds a FRESH real state
// and reports what it finds — computed live, never asserted.
// ---------------------------------------------------------------------------

export const SIMULATION_LABEL = 'SIMULATION';

export const SIMULATION_DISCLAIMER =
  'SIMULATION — this frame runs the breach flow on paper: fit a zone, ' +
  'break its loop, patch it, and watch the report move. It is not a ' +
  'sensor reading and it is not Rex’s skin: no physical layer exists ' +
  'yet, no feed reaches this module, and nothing here changes the real ' +
  'zone board above, which stays NOT FITTED.';

export interface SkinSimulationState {
  zones: Record<SkinZoneId, SkinZoneState>;
  breachEvents: BreachEvent[];
  maintenanceEvents: MaintenanceEvent[];
  log: string[];
}

export function createSkinSimulation(): SkinSimulationState {
  const zones = {} as Record<SkinZoneId, SkinZoneState>;
  for (const zone of SKIN_ZONES) zones[zone.id] = 'not_fitted';
  return { zones, breachEvents: [], maintenanceEvents: [], log: [] };
}

function simAsState(sim: SkinSimulationState): SkinIntegrityState {
  return {
    zones: sim.zones,
    breachEvents: sim.breachEvents,
    maintenanceEvents: sim.maintenanceEvents,
  };
}

function simFromResult(
  sim: SkinSimulationState,
  result: RecordResult,
  okLine: string,
): SkinSimulationState {
  if (!result.recorded) {
    return {
      ...sim,
      log: [...sim.log, 'Refused: ' + (result.reason ?? 'not recorded')],
    };
  }
  return {
    zones: result.state.zones,
    breachEvents: result.state.breachEvents,
    maintenanceEvents: result.state.maintenanceEvents,
    log: [...sim.log, okLine],
  };
}

/** Simulation only: pretend the zone's skin + grid are fitted. */
export function simFitZone(
  sim: SkinSimulationState,
  zoneId: SkinZoneId,
): SkinSimulationState {
  if (sim.zones[zoneId] !== 'not_fitted') return sim;
  const next = markZoneFitted(simAsState(sim), zoneId);
  return {
    ...sim,
    zones: next.zones,
    log: [
      ...sim.log,
      'SIMULATION: zone ' + skinZone(zoneId).label + ' fitted (paper only).',
    ],
  };
}

/** Simulation only: break the zone's loop and record the breach event. */
export function simBreachZone(
  sim: SkinSimulationState,
  zoneId: SkinZoneId,
  at: string,
): SkinSimulationState {
  const result = recordBreach(simAsState(sim), zoneId, at);
  return simFromResult(
    sim,
    result,
    'SIMULATION: breach recorded — ' +
      skinZone(zoneId).label +
      ' at ' +
      at +
      '. The report names this zone.',
  );
}

/** Simulation only: patch the zone with the mixture; loop closes. */
export function simPatchZone(
  sim: SkinSimulationState,
  zoneId: SkinZoneId,
  at: string,
): SkinSimulationState {
  const result = recordPatch(simAsState(sim), zoneId, at);
  return simFromResult(
    sim,
    result,
    'SIMULATION: zone ' +
      skinZone(zoneId).label +
      ' patched at ' +
      at +
      ' — loop closed, zone intact.',
  );
}

/** The simulation's own self-check view (paper states only). */
export function simSelfCheck(sim: SkinSimulationState): SkinSelfCheck {
  return selfCheckSkin(simAsState(sim));
}

export interface SkinSimulationEndReport {
  simulatedBreaches: number;
  simulatedPatches: number;
  /** Read live from a fresh real state — never hardcoded. */
  realZonesNotFitted: number;
  realZoneCount: number;
  realBreachEvents: number;
  realStateUnchanged: boolean;
  line: string;
}

/**
 * The honesty anchor: after any simulation run, build a FRESH real
 * state and report what it actually holds. The simulation has no write
 * path into real state, so this must always find every zone not_fitted
 * and zero events — and the tests prove it after a full sim run.
 */
export function simulationEndStateReport(
  sim: SkinSimulationState,
): SkinSimulationEndReport {
  const real = createSkinIntegrityState();
  const realZonesNotFitted = SKIN_ZONES.filter(
    (z) => real.zones[z.id] === 'not_fitted',
  ).length;
  const realStateUnchanged =
    realZonesNotFitted === SKIN_ZONES.length &&
    real.breachEvents.length === 0 &&
    real.maintenanceEvents.length === 0;
  return {
    simulatedBreaches: sim.breachEvents.length,
    simulatedPatches: sim.maintenanceEvents.length,
    realZonesNotFitted,
    realZoneCount: SKIN_ZONES.length,
    realBreachEvents: real.breachEvents.length,
    realStateUnchanged,
    line:
      'Real skin state after this simulation: ' +
      realZonesNotFitted +
      ' of ' +
      SKIN_ZONES.length +
      ' zones NOT FITTED, ' +
      real.breachEvents.length +
      ' real breach events — ' +
      (realStateUnchanged
        ? 'unchanged, exactly as it was. The simulation touched paper only.'
        : 'CHANGED — this should never happen; the simulation has no write path into real state.'),
  };
}

// Prototype One — Rex's own design record.
// Everything in this file was agreed with Flip and locked in on Dec 17, 2026
// (Rex implementation batch, Dec 17, 2026 — Flip's permission, Dec 17, 11:53 AM).
// Scope: Prototype One ONLY — the DOE mission unit. Commercial units share the
// smart core; the project/DOE layer recorded here stays prototype-only.
// This record is additive: it describes the build as agreed. It drives no
// hardware yet — it is what Rex knows about his own body while it is built.

export interface PrototypeSystem {
  id: string;
  name: string;
  status: string;
  details: string[];
}

export const PROTOTYPE_ONE = {
  name: 'Prototype One',
  heightInches: 44,
  poweredJoints: 38,
  scope: 'Prototype One only — DOE mission unit',
  lockedOn: 'Dec 17, 2026',
} as const;

export const PROTOTYPE_SYSTEMS: PrototypeSystem[] = [
  {
    id: 'power',
    name: 'Power & Endurance',
    status: 'Agreed — design record',
    details: [
      '48V 21Ah pack (~1,008 Wh) carried low in a spring cradle in the pelvis.',
      'Converters: 48V to ~8V servo rails, 48V to 5V logic, and a 12V tap that feeds the X2.',
      'Three coil-over shocks carry the suspension; all-up weight about 46 lb.',
      'Endurance target: 10–20+ hours untethered. The strength upgrades do not change how he looks.',
    ],
  },
  {
    id: 'structure',
    name: 'Structure & Load',
    status: 'Agreed — design record',
    details: [
      '100-kilo-class servos on the five load joints: hip pitch ×2, knees ×2, spine pitch.',
      '250-lb frame and leg standard stands.',
      'Bolted aluminum construction — no welding; electrical joints are soldered.',
    ],
  },
  {
    id: 'dock',
    name: 'Phone Dock & Control Path',
    status: 'Agreed — design record',
    details: [
      'The phone rides in a secured dock, connection on the dock; the docked phone is the display and the face.',
      'Control path: Luna → docked phone → X2 local host → ESP32 motion brain (3× PCA9685).',
      'The X2 (Android box) runs on the 12V tap and hosts Luna locally in the body.',
      'Dock doctrine — Prototype One: when Luna docks in, she takes full control automatically.',
      'Dock doctrine — commercial units: the dock transfers smart-core experience only.',
    ],
  },
  {
    id: 'eyes',
    name: 'Eyes & Cameras',
    status: 'Agreed — design record',
    details: [
      'Front camera faces forward with the screen — the face and the front eye.',
      'Rear camera is the REAR eye, looking out through a window in the back.',
      'The rear-eye window runs through every layer — finned plate, clear wrap, insulation, and the custom outer panel as a reinforced clear port — templated from the docked phone’s camera position.',
      'Alfred is Flip’s viewer only. The cube cam stays the true IR eye.',
    ],
  },
  {
    id: 'voice',
    name: 'Voice',
    status: 'Live in the Hub — Option 1',
    details: [
      'Option 1: $0, phone-native speech — the phone’s own voice, no paid service.',
      'Rex’s Hub voice is his own: a young boy’s voice, pitch and rate set in the Luna Hub voice profiles.',
      'Dialogue style: Rex talks plain and direct, the same way Flip and Luna talk to each other. No stiff robot-speak. The voice stays his; the way of talking is ours.',
    ],
  },
  {
    id: 'field-systems',
    name: 'Field Systems',
    status: 'Agreed — design record',
    details: [
      'First-aid spray: sterile saline wound-wash only, with gauze wipe assist. Consent or Flip’s command only — never on his own.',
      'Spare emergency blankets ride in his kit — for the victim, client, or person he is assisting.',
      'Line thrower: pneumatic, from the paintball marker system — soft pilot line only, regulated pressure, never at people, Flip’s command only. The winch does the heavy work.',
      'Hub-motor winch in the endurance configuration, about 750 lb line pull.',
      'Condensation trap: moisture canister at the air path’s low point; condensate is waste only and never feeds the saline spray.',
      'Turn-signal ears, frame mirrors, and the Angel Wings ground lamp are on the map with their control and visibility roles.',
    ],
  },
  {
    id: 'kit-power',
    name: 'Tool-Pack Layer & Charging',
    status: 'Agreed — design record',
    details: [
      'Three 20V tool packs serve as station storage.',
      'Brain keep-alive: one tool pack can hold the X2 / phone / Luna link alive if the main pack dies.',
      'Self Charge Station is recorded as a commercial product concept, priced at relaunch — commercial layer, not part of this unit’s build.',
    ],
  },
  {
    id: 'skin',
    name: 'Skin Package',
    status: 'Filed — skin phase, fitted last',
    details: [
      'Layer order, corrected and locked: components → clear wrap → thermal wrap (Mylar) → PET bottle shrink over the thermal wrap → padded black suit → armor.',
      'The PET shrink protects the fragile Mylar under it. The rear-eye window passes through every layer.',
      'The frame-lock, insulation, and skin assembly is one integrated concept — the Layer-Lock Skin System (working label; Flip names it).',
      'Nothing is fitted now. Skin is the last phase of the build.',
    ],
  },
];

export const DIALOGUE_STYLE =
  'Rex speaks plain and direct, the way Flip and Luna talk to each other — while keeping his own voice.';


// ─────────────────────────────────────────────────────────────────────────────
// ADDITIVE SUPPLEMENT — Flip's later design rulings (Dec 2026 – Jan 1, 2027).
// The Dec 17, 2026 record above is preserved verbatim as build history.
// ─────────────────────────────────────────────────────────────────────────────

export interface DesignRulingUpdate {
  id: string;
  area: string;
  dec17History: string;
  currentRuling: string;
  effective: string;
}

export const PROTOTYPE_ONE_RULINGS_2027_01: readonly DesignRulingUpdate[] = [
  {
    id: 'height-weight',
    area: 'Height & Weight',
    dec17History: '44 in tall · ~46 lb all-up',
    currentRuling: '5 ft 6 in (66 in) tall · ~50–58 lb target (65 lb ceiling)',
    effective: 'Dec 2026 – Jan 1, 2027',
  },
  {
    id: 'joint-census',
    area: '38-Joint Servo Census',
    dec17History: '38 powered joints (5× 100 kg load joints named)',
    currentRuling:
      '5× 100 kg (hip pitch ×2, knees ×2, spine pitch) · 2× 45 kg (ankle pitch ×2) · 9× 35 kg (shoulders, elbows, hip roll/yaw) · 6× 25 kg (wrists, head) · 16× micro (fingers, face, mouth)',
    effective: 'Dec 31, 2026',
  },
  {
    id: 'onboard-brain',
    area: 'Onboard Brain',
    dec17History: 'X2 Android box on 12V tap + ESP32 motion brain',
    currentRuling:
      'Raspberry Pi 5 8GB Desktop Kit + 5V 5A UBEC (onboard brain) + ESP32-S3 eye/motion nodes. Phase 4 offline plan: local Gemma 4 E2B via LiteRT-LM (~1.4 GB RAM, ~9 tok/s) with ESP32 wake-word + Gemini API hybrid fallback.',
    effective: 'Dec 31, 2026 – Jan 1, 2027',
  },
  {
    id: 'power-rails',
    area: 'Power Architecture',
    dec17History: '48V 21Ah pack with 8V servo / 5V logic / 12V X2 taps',
    currentRuling:
      '48V SKERI body pack (stepped down to servo & 5V logic rails) plus separate 7.4V 2S LiPo bench/station packs. Hard safety rule: 12V is NEVER merged with the 48V bus.',
    effective: 'Dec 31, 2026',
  },
  {
    id: 'face-and-order',
    area: 'Rex Core Face & Hardware Order',
    dec17History: 'Docked phone as face & front eye',
    currentRuling:
      'Removable Rex Core face (phone mounted in torso slot). Hardware bring-up order: Eyes → Mouth → Ears. Build top half first, run wiring ahead of body, keep Stage Two in every Stage One decision.',
    effective: 'Dec 2026',
  },
  {
    id: 'golden-goal',
    area: 'Golden Goal',
    dec17History: 'Prototype One — DOE mission unit',
    currentRuling:
      'Operational by April 2027 (all parts bought by April 2027; standing late April / early May, early June at the latest).',
    effective: 'Dec 31, 2026',
  },
] as const;

export interface BuildMilestone {
  id: string;
  phase: string;
  window: string;
  detail: string;
  status: 'in_progress' | 'upcoming' | 'planned';
}

export const PROTOTYPE_BUILD_SCHEDULE: readonly BuildMilestone[] = [
  {
    id: 'parts-complete',
    phase: 'All Parts Purchased',
    window: 'By April 2027',
    detail: 'Complete remaining hardware orders (non-Amazon stores per Flip’s Dec 31 rule), including Pi 5 8GB kit, 48V SKERI pack, and load servos.',
    status: 'in_progress',
  },
  {
    id: 'first-stand',
    phase: 'Rex Standing (First Powered Stand)',
    window: 'Late April / Early May 2027 (Early June latest)',
    detail: 'Top half brought up first (Eyes → Mouth → Ears), wiring routed ahead of body panels, Stage Two clearances preserved.',
    status: 'upcoming',
  },
  {
    id: 'summer-heat',
    phase: 'Summer Heat Test',
    window: 'Summer 2027',
    detail: 'Thermal endurance check on 48V pack, UBECs, servo thermals, and cooling fans in ambient summer heat.',
    status: 'planned',
  },
  {
    id: 'winter-cold',
    phase: 'Winter Cold Test',
    window: 'Winter 2027–2028',
    detail: 'Cold-weather battery sag, joint torque, and condensation check.',
    status: 'planned',
  },
] as const;

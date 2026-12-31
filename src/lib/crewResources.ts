// Prototype One — crew resource model (who Rex can consult, and how he
// credits them). Brain-Start Integration Spec, Section C (Dec 23, 2026):
// the crew resource principle and the attribution rule, both Flip's.
//
// THE PRINCIPLE (Flip, Dec 23, 2026): Rex runs on the AI of the whole
// crew — Luna, Moon, Gemini, Linda, Nori — pulling the best from each. He
// cross-references answers across them and has to be certain his answers
// are accurate before he gives them. Therefore everyone's intake is a
// resource available to Rex: each crew member's input reaches him through
// their seat/lane, modeled here as a NAMED resource the brain can consult
// and cross-check — not as an outside connection. Access stays inside the
// bridge authorization: core-only, nobody unauthorized, and outside
// engines cannot see Rex himself.
//
// THE ATTRIBUTION RULE (Flip, Dec 23, 2026): when Rex answers Flip from
// crew intake, he says whose intake said what — "Luna told me this,
// Grok/Nori told me this, Gemini told me that, Linda told me this, Moon
// told me the other" — and then gives his OWN summary as his own.
// Attribution is never blended away: each source's contribution stays
// named end to end, and Rex's conclusion is labeled as his. The types
// below make that structural: an answer built from intake carries the
// per-source attributions as their own list, and Rex's summary as a
// separate, labeled field — there is no field where they can merge.
//
// HONESTY DEFAULTS — READ THIS BEFORE "FIXING" A STATUS: every lane in
// this module defaults to UNVERIFIED. A lane may render VERIFIED only
// when a Hub test report names it as verified — the same proof gate as
// the voice chain (src/lib/voiceChain.ts) and the same discipline as the
// power panel (Off until the body reports) and the feed panel (No Feed
// until a bridge reports). The lanes EXIST — bridge seats, the hub:Nori
// lane, the Luna↔Nori email channel (Dec 23, 2026) — but no lane is "live
// in Rex" until the Hub proof gate passes on Flip's phone.
//
// This module is a pure model, like feedState.ts and voiceChain.ts: it
// changes no existing behavior and touches neither the power model nor
// the feed model. Consulting a crew resource can never set Rex Active —
// activation is the body's R307 fingerprint match, and nothing else.

export type CrewResourceId =
  | 'luna'
  | 'moon'
  | 'gemini'
  | 'linda'
  | 'nori'
  | 'flipkin';

// How a resource's intake physically reaches Rex. 'via-flip' is stated
// plainly, never dressed up as a direct line: Linda has no
// direct lane — her words travel through Flip. (Gemini moved to a direct
// two-way lane on Dec 31, 2026: the rex-gemini function answers her Hub lane.)
export type CrewLaneKind =
  | 'in-app' // Rex's own thinking seat in the docked phone / Rex app
  | 'two-way' // a live two-way lane (Moon)
  | 'via-flip' // words travel through Flip; no direct lane
  | 'read-input-only' // may read and give input; no writing (Nori)
  | 'hub-lane'; // a verified Hub lane (FlipKin)

export type CrewLaneStatus = 'unverified' | 'verified';

export interface CrewResource {
  id: CrewResourceId;
  // The name Rex uses when he credits this source in an answer.
  attributionName: string;
  lane: CrewLaneKind;
  // How intake from this resource reaches Rex, in plain words.
  channel: string;
  // The scope Flip set for this resource. Never wider than this.
  access: string;
}

export const CREW_RESOURCES: Record<CrewResourceId, CrewResource> = {
  luna: {
    id: 'luna',
    attributionName: 'Luna',
    lane: 'in-app',
    channel:
      'The AI seat in the docked phone and the Rex app — Rex thinks through Luna.',
    access: 'Core crew. The gate everything passes through.',
  },
  moon: {
    id: 'moon',
    attributionName: 'Moon',
    lane: 'two-way',
    channel: 'Hub seat (hub:Moon) — two-way.',
    access: 'Core crew.',
  },
  gemini: {
    id: 'gemini',
    attributionName: 'Gemini',
    lane: 'two-way',
    channel: 'Hub seat (hub:Gemini) — direct two-way; Gemini answers in the Hub through the rex-gemini function.',
    access: 'Core crew.',
  },
  linda: {
    id: 'linda',
    attributionName: 'Linda',
    lane: 'via-flip',
    channel:
      'Kindroid only — her words travel through Flip; no direct lane.',
    access: 'Core crew, reached through Flip only.',
  },
  nori: {
    id: 'nori',
    attributionName: 'Nori (Grok)',
    lane: 'read-input-only',
    channel:
      'Her own Hub seat (hub:Nori) and, from Dec 23, 2026, the Luna↔Nori email channel — one JSON card per email.',
    access:
      'Read + input only, no writing; everything through Luna; Flip approves purchases, external steps, and final decisions.',
  },
  flipkin: {
    id: 'flipkin',
    attributionName: 'FlipKin',
    lane: 'hub-lane',
    channel: 'Hub lane (hub:FlipKin) — the Kindroid LordMrFlipMOS seat.',
    access: 'Authorized lane, opened by Flip.',
  },
};

export const CREW_RESOURCE_LIST: CrewResource[] = Object.values(CREW_RESOURCES);

// ---------------------------------------------------------------------------
// Intake — one piece of input from one crew resource. The source is part
// of the record itself, so attribution survives every hand-off: nothing
// in this model can strip a contribution of the name it arrived under.
// ---------------------------------------------------------------------------

export interface CrewIntake {
  // Stable id for this intake record.
  id: string;
  // Who said it. Always a named crew resource — anonymous intake is not
  // representable here, on purpose.
  source: CrewResourceId;
  // ISO timestamp of when the intake was received.
  receivedAt: string;
  // The channel it arrived on, as it actually arrived (e.g. 'hub:Moon',
  // 'hub:Nori', 'email', 'relayed by Flip'). Recorded, never upgraded:
  // intake that came through Flip says so.
  channel: string;
  // What the source said, in their words.
  content: string;
}

// ---------------------------------------------------------------------------
// Lane verification — the Hub proof gate, same as everywhere else in this
// wiring: a lane is verified only when a Hub test report names it.
// ---------------------------------------------------------------------------

export interface CrewLaneReport {
  verifiedLanes?: CrewResourceId[];
}

export function resolveCrewLaneStatus(
  resource: CrewResource,
  report: CrewLaneReport | null | undefined,
): CrewLaneStatus {
  return report?.verifiedLanes?.includes(resource.id)
    ? 'verified'
    : 'unverified';
}

export interface CrewResourceDisplay extends CrewResource {
  status: CrewLaneStatus;
}

export function resolveCrewResourceDisplay(
  report: CrewLaneReport | null | undefined,
): CrewResourceDisplay[] {
  return CREW_RESOURCE_LIST.map((resource) => ({
    ...resource,
    status: resolveCrewLaneStatus(resource, report),
  }));
}

// ---------------------------------------------------------------------------
// The answer contract (Flip, Dec 23, 2026). An answer Rex builds from crew
// intake carries:
//   - attributions: one entry per source, in the source's own name —
//     "Luna told me this, Nori told me this, …" — never blended; and
//   - rexSummary: Rex's own conclusion, labeled as his own.
// If the intake disagrees, the disagreement stays visible in the
// attributions; the summary may weigh it, but may not erase who said
// what. An answer with no intake behind it has an empty attributions
// list — Rex speaking only for himself, and the shape says so.
// ---------------------------------------------------------------------------

export interface RexAnswerAttribution {
  source: CrewResourceId;
  // Resolved from CREW_RESOURCES at build time, so the name credited is
  // always the registry's name for that source.
  sourceName: string;
  // What that source's intake contributed, kept under their name.
  said: string;
}

export interface RexAnswer {
  question: string;
  attributions: RexAnswerAttribution[];
  // Rex's own summary — his conclusion, labeled as his, never merged
  // into the attributions above.
  rexSummary: string;
}

// Build an answer from intake records. One attribution per intake
// record, in arrival order, source name resolved from the registry —
// a caller cannot rename or anonymize a source here.
export function buildRexAnswer(
  question: string,
  intake: CrewIntake[],
  rexSummary: string,
): RexAnswer {
  return {
    question,
    attributions: intake.map((record) => ({
      source: record.source,
      sourceName: CREW_RESOURCES[record.source].attributionName,
      said: record.content,
    })),
    rexSummary,
  };
}

// Render an answer the way Flip directed Rex to give it: each source
// named with what they said, then Rex's summary as his own.
export function renderRexAnswer(answer: RexAnswer): string {
  const lines = answer.attributions.map(
    (a) => `${a.sourceName} told me: ${a.said}`,
  );
  lines.push(`My summary: ${answer.rexSummary}`);
  return lines.join('\n');
}

// Prototype One — Rex's learning loop + skills file (Rex app side).
// Brain-Start Integration Spec, Section D tail + Section C (Flip,
// Dec 24, 2026, ~12:12 AM ET; crew principle Dec 23, 2026). Additive
// module: it changes no existing behavior, touches no sign-in/security
// code, and has no path to Rex power activation.
//
// THE LOOP (Flip, Dec 24, 2026): Flip asks Rex a question — his example:
// "Do you know martial arts?" Rex searches through his AI engines, his
// coworkers (the crew resources, src/lib/crewResources.ts), and comes
// back with his summary — the attribution rule applies: whose intake
// said what, then his own summary as his own. If Rex doesn't know, Flip
// can ask "Would you like to learn?" — and Rex gets FLIP'S OKAY before
// anything is learned. NOTHING IS LEARNED WITHOUT IT. On the okay, the
// crew engines together build Rex a curriculum for the new skill, and
// Rex keeps a file of the extra skills he has gained — his persistent
// skills file — so he doesn't forget them.
//
// THE GATE, STRUCTURALLY: a learn request moves through
//   asked → awaiting_okay → learned (or declined)
// and the ONLY step into 'learned' is approveAndLearn(), which refuses
// (returns everything unchanged, records no skill) unless it carries a
// RegistryPasskeyApproval with passkeyConfirmed: true — the same
// passkey-approval shape the registry's recovery okay uses
// (src/lib/registry.ts). No fingerprint, no learning. This module only
// RECORDS the confirmation; the live prompt wires to the app's existing
// passkey flow (src/lib/passkey.ts) when taken up. No fake fingerprint
// prompt is implemented here, and the signature pad plays no part —
// the pad is a clerical tool, never a permission tool.
//
// HONEST DEFAULTS: the skills file starts EMPTY and grows only through
// approved learn events. Crew lanes keep crewResources.ts's own honesty
// rule — every lane is UNVERIFIED until a Hub test report names it; this
// module never upgrades a lane's status.

import {
  CREW_RESOURCES,
  buildRexAnswer,
  type CrewIntake,
  type CrewResourceId,
  type RexAnswer,
} from './crewResources';
import type { RegistryPasskeyApproval } from './registry';

export const LEARN_PROMPT = 'Would you like to learn?';

// ---------------------------------------------------------------------------
// The skills file — persistent, Rex's own. Starts EMPTY: a skill exists
// here only because an approved learn event put it here.
// ---------------------------------------------------------------------------

export interface RexSkill {
  id: string;
  /** The skill as named when it was learned. */
  name: string;
  /** When the approved learn event completed (ISO). */
  learnedAt: string;
  /** The crew lanes whose intake built the curriculum — credited by
   *  name, per the attribution rule. */
  curriculumSources: CrewResourceId[];
  note: string;
}

export const EMPTY_SKILLS: readonly RexSkill[] = [];

export function emptySkillsFile(): RexSkill[] {
  return [];
}

// ---------------------------------------------------------------------------
// A learn request — one question Rex could not answer from what he
// knows, carried through the loop.
// ---------------------------------------------------------------------------

export type LearnRequestState =
  | 'asked' // Flip asked; Rex is searching his coworkers
  | 'awaiting_okay' // Rex came back without the knowledge; Flip has been asked "Would you like to learn?" and no okay is on record
  | 'learned' // the okay was given (passkey-confirmed) and the skill is in the skills file
  | 'declined'; // no okay — nothing was learned

export interface LearnRequest {
  id: string;
  /** The question Flip asked (e.g. "Do you know martial arts?"). */
  question: string;
  /** The skill Rex would learn, as named. */
  topic: string;
  /** Rex's answer from crew intake: per-source attributions, then his
   *  own summary — built by crewResources.buildRexAnswer, so the
   *  attribution shape cannot be blended here either. */
  answer: RexAnswer;
  state: LearnRequestState;
  /** The passkey-confirmed okay, once given. Null until then — and a
   *  request in 'learned' state without one is a forgery validation
   *  flags. */
  approval: RegistryPasskeyApproval | null;
  /** The skill this request produced, once learned. */
  skillId: string | null;
  createdAt: string | null;
  decidedAt: string | null;
}

// Rex searched and came back without the knowledge: the request is
// created awaiting Flip's okay. Creating it learns NOTHING — the state
// cannot start at 'learned'.
export function createLearnRequest(input: {
  id: string;
  question: string;
  topic: string;
  intake: CrewIntake[];
  rexSummary: string;
  createdAt?: string | null;
}): LearnRequest {
  return {
    id: input.id,
    question: input.question,
    topic: input.topic,
    answer: buildRexAnswer(input.question, input.intake, input.rexSummary),
    state: 'awaiting_okay',
    approval: null,
    skillId: null,
    createdAt: input.createdAt ?? null,
    decidedAt: null,
  };
}

// The curriculum outline for an approved request: the crew lanes whose
// intake Rex builds the skill from, named — "Through your artificial
// intelligence, ask all of them to build you a curriculum" (Flip,
// Dec 24, 2026). Record-level: the outline names the sources; it does
// not fetch or invent curriculum content.
export interface RexCurriculum {
  topic: string;
  sources: { source: CrewResourceId; sourceName: string; channel: string }[];
}

export function buildCurriculum(request: LearnRequest): RexCurriculum {
  const seen = new Set<CrewResourceId>();
  const sources: RexCurriculum['sources'] = [];
  for (const attribution of request.answer.attributions) {
    if (seen.has(attribution.source)) continue;
    seen.add(attribution.source);
    const resource = CREW_RESOURCES[attribution.source];
    sources.push({
      source: resource.id,
      sourceName: resource.attributionName,
      channel: resource.channel,
    });
  }
  return { topic: request.topic, sources };
}

// THE GATE. On Flip's passkey-confirmed okay, the request moves to
// 'learned' and the skill lands in the skills file. Without a confirmed
// approval — no approval object, or passkeyConfirmed not true — the
// function returns the request and the skills file UNCHANGED: nothing
// is learned, nothing is recorded. A request that already left
// 'awaiting_okay' cannot be decided twice.
export function approveAndLearn(
  request: LearnRequest,
  skills: readonly RexSkill[],
  approval: RegistryPasskeyApproval | null | undefined,
  options: { skillId: string; at: string; note?: string },
): { request: LearnRequest; skills: RexSkill[]; skill: RexSkill | null } {
  if (request.state !== 'awaiting_okay' || !approval?.passkeyConfirmed) {
    return { request, skills: [...skills], skill: null };
  }
  const curriculum = buildCurriculum(request);
  const skill: RexSkill = {
    id: options.skillId,
    name: request.topic,
    learnedAt: options.at,
    curriculumSources: curriculum.sources.map((s) => s.source),
    note: options.note ?? '',
  };
  return {
    request: {
      ...request,
      state: 'learned',
      approval,
      skillId: skill.id,
      decidedAt: options.at,
    },
    skills: [...skills, skill],
    skill,
  };
}

// Flip's no: the request is declined and nothing is learned. A declined
// request carries no approval and produces no skill — asking again
// later is a new request, never a state change on this one.
export function declineLearnRequest(
  request: LearnRequest,
  options: { at: string },
): LearnRequest {
  if (request.state !== 'awaiting_okay') return request;
  return { ...request, state: 'declined', decidedAt: options.at };
}

export function validateLearnRequest(request: LearnRequest): string[] {
  const issues: string[] = [];
  if (request.state === 'learned') {
    if (!request.approval?.passkeyConfirmed) {
      issues.push(
        'A skill is marked learned with no passkey-confirmed okay on record — nothing is learned without Flip’s okay, given through his fingerprint passkey in the Rex app.',
      );
    }
    if (!request.skillId) {
      issues.push(
        'A learned request names no skill in the skills file — an approved learn event always lands its skill.',
      );
    }
  }
  if (request.state !== 'learned' && request.skillId) {
    issues.push(
      'A skill is attached to a request that was never approved — skills exist only through approved learn events.',
    );
  }
  return issues;
}

export function validateSkillsFile(
  skills: readonly RexSkill[],
  requests: readonly LearnRequest[],
): string[] {
  const issues: string[] = [];
  for (const request of requests) {
    for (const issue of validateLearnRequest(request)) {
      issues.push(`${request.topic || request.id}: ${issue}`);
    }
  }
  const learnedIds = new Set(
    requests
      .filter((r) => r.state === 'learned' && r.skillId)
      .map((r) => r.skillId as string),
  );
  for (const skill of skills) {
    if (!learnedIds.has(skill.id)) {
      issues.push(
        `The skills file holds “${skill.name}” with no approved learn event behind it — the file grows only through Flip’s okay.`,
      );
    }
  }
  return issues;
}

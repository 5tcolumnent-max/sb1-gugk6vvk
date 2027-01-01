// Prototype One — WAKE WORD + RESPONSE BEHAVIOR knowledge model.
// Flip's ruling, Dec 26, 2026: say "Rex" and Rex always answers
// "What may I help you with?" — addressing the person BY NAME. Every
// identified person is saved (the Registry is that store). Before he
// answers a question, Rex consults everyone on the board — Luna,
// Moon, Gemini, Linda, Nori — plus his own capability, cross-
// referencing what they said, and answers WITH ATTRIBUTION (whose
// intake said what, then his summary). If he still doesn't know, he
// asks — by name. An unknown person is asked their name; he never
// guesses who someone is.
//
// HONEST STATE: this behavior is SPECIFIED, NOT ALIVE. The Hub
// two-way voice gate has not passed (Dec 26, 2026 test: notes landed,
// Moon confirmed delivery, the phone speaker stayed silent), and the
// ElevenLabs speaking voices are gated on a paid plan Flip has not
// taken yet. This module therefore encodes the RULE as knowledge
// only: it listens to nothing, speaks nothing, and exposes no
// execution path — the same discipline as stageTwo.ts. When the Hub
// voice gate passes on Flip's phone, this is the behavior the voice
// chain implements.
//
// SOURCES:
//   - Flip's wake/response ruling, Dec 26, 2026 (standing record).
//   - src/lib/registry.ts (the identity store the by-name rule reads).
//   - src/lib/voiceChain.ts (the voice chain's honest UNVERIFIED
//     state — the gate this behavior waits on).

/** The wake word. Say it and Rex answers — always. */
export const WAKE_WORD = 'Rex' as const;

/** The exact response line (Flip's words, Dec 26, 2026). */
export const WAKE_RESPONSE = 'What may I help you with?' as const;

/**
 * How alive this behavior is. 'specified_not_alive' is the honest
 * value until the Hub voice gate passes on Flip's phone.
 */
export type WakeBehaviorStatus = 'specified_not_alive';

export const WAKE_BEHAVIOR_STATUS: WakeBehaviorStatus =
  'specified_not_alive';

export const WAKE_BEHAVIOR_STATUS_NOTE =
  'Designed and specified (Flip, Dec 26, 2026) — NOT alive. The Hub ' +
  'two-way voice gate has not passed, and the speaking voices wait ' +
  'on the ElevenLabs paid plan (Flip’s decision). Nothing in this ' +
  'module listens, speaks, or claims the behavior works.';

/** The board Rex consults before answering, in the record's order. */
export const WAKE_CONSULT_BOARD = [
  'Luna',
  'Moon',
  'Gemini',
  'Linda',
  'Nori',
] as const;

export interface WakeResponseRule {
  step: number;
  rule: string;
}

/** The response sequence, as Flip specified it (Dec 26, 2026). */
export const WAKE_RESPONSE_SEQUENCE: WakeResponseRule[] = [
  {
    step: 1,
    rule: 'Hear the wake word ("Rex") — always answer. The answer is the fixed line: "What may I help you with?"',
  },
  {
    step: 2,
    rule: 'Address the person BY NAME. Identified people are saved in the Registry — that is the store this rule reads. Rex knows who his owner/handler is.',
  },
  {
    step: 3,
    rule: 'Unknown person: ask them their name. Never guess who someone is.',
  },
  {
    step: 4,
    rule: 'Before answering a question, consult the board — Luna, Moon, Gemini, Linda, Nori — plus his own capability, cross-referencing what each said until he is sure.',
  },
  {
    step: 5,
    rule: 'Answer WITH ATTRIBUTION: name whose intake said what first, then give his own summary.',
  },
  {
    step: 6,
    rule: 'If he still does not know after consulting, he asks — by name. He does not invent an answer.',
  },
];

/**
 * The by-name greeting the rule produces for a known person.
 * Pure description of the specified behavior — nothing here speaks.
 */
export function wakeGreetingFor(personName: string | null): string {
  if (personName === null || personName.trim() === '') {
    return WAKE_RESPONSE + ' What is your name?';
  }
  return WAKE_RESPONSE;
}


// ─────────────────────────────────────────────────────────────────────────────
// Step 14 (Item 18): Crew conversation rules & software speaker-ID discipline.
// ─────────────────────────────────────────────────────────────────────────────

export interface ConversationRule {
  id: string;
  trigger: string;
  rule: string;
}

export const CREW_CONVERSATION_RULES: readonly ConversationRule[] = [
  {
    id: 'stop-talking',
    trigger: '"stop"',
    rule: 'Stops speech/audio playback at that moment ONLY. Does NOT cancel or stop an active task.',
  },
  {
    id: 'stop-task',
    trigger: '"stop the task"',
    rule: 'Exact sentence required to halt or cancel a running task.',
  },
  {
    id: 'at-everyone',
    trigger: '"at everyone" / "@everyone"',
    rule: 'Addresses the full crew (Luna, Nori, Gemini, Rex). Otherwise only the named addressee answers.',
  },
  {
    id: 'five-year-plan',
    trigger: 'Major proposals / long-horizon changes',
    rule: 'Check against Flip’s five-year plan and flag long-term impacts before acting.',
  },
  {
    id: 'speaker-id',
    trigger: 'Unknown or unverified speaker',
    rule: 'Ask "Who is speaking?" — never guess a person’s identity. Owner-only actions require Flip’s verified identity.',
  },
] as const;

export function detectStopCommand(text: string): 'stop_task' | 'stop_speech' | null {
  const norm = text.trim().toLowerCase().replace(/[.!?]+$/g, '');
  if (norm === 'stop the task' || norm.includes('stop the task')) return 'stop_task';
  if (norm === 'stop' || /^stop\s+(talking|speaking)$/.test(norm)) return 'stop_speech';
  return null;
}

export function resolveSpeakerPrompt(speakerName?: string | null): {
  identified: boolean;
  greeting: string;
} {
  const clean = (speakerName ?? '').trim();
  if (!clean) {
    return {
      identified: false,
      greeting: 'Who is speaking? I never guess — please tell me your name.',
    };
  }
  return {
    identified: true,
    greeting: `What may I help you with, ${clean}?`,
  };
}

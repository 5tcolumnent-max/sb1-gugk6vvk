// Prototype One — voice chain model (AI ↔ voice box).
// Brain-Start Integration Spec addendum (Dec 22, 2026): Flip's direction on
// the Dec 22, 2026 voice call — wire Rex's AI smartness to his voice box so
// he speaks through the AI and hears Flip through the AI he has. The chain
// is Flip's own design, on hand in the inventory register; this module only
// models its status for display. Part numbers below are inventory register
// item numbers.
//
// THE CHAIN
//   HEARING — shotgun mic (item 68) via its USB-C adapter (item 87) into
//             the docked phone, plus the INMP441 mic array (item 158,
//             in transit).
//   THINKING — the AI in the docked phone / Rex app. The offline rule
//             applies (see src/lib/feedState.ts): the phone feed is the
//             source.
//   SPEAKING — the Joha JDS800 amp board (item 8) out to the 3-way voice:
//             the 4-inch 5W main voice (item 10), the 8Ω 1W tweeter
//             (item 11), and the JDS800 subwoofer (item 9).
//
// KNOWN FAULT (register, item 8): the JDS800 board's DC5V charge port is
// faulty — a voice-phase repair is owed before the speaking leg can be
// proven. The fault is part of the model, not a footnote: the panel shows
// it until a bench report clears it.
//
// PROOF GATE — READ THIS BEFORE "FIXING" A STATUS: every status in this
// module defaults to UNVERIFIED. The Hub two-way audio test is the only
// proof that the chain works end to end. A segment may render VERIFIED
// only when a Hub test report says that segment passed. Nothing here — no
// default, no fallback, no optimistic merge — may present any part of the
// voice chain as working on the app's own word. Same discipline as the
// power panel (Off until the body reports) and the feed panel (No Feed
// until a bridge reports).

export type VoiceSegmentId = 'hearing' | 'thinking' | 'speaking';

// 'fault' is a known hardware fault on record (register), independent of
// the Hub test: it displays alongside 'unverified' until a bench repair
// report clears it.
export type VoicePartStatus = 'unverified' | 'verified' | 'fault';

export interface VoicePart {
  // Inventory register item number; null where the "part" is the phone/app
  // itself rather than a register line.
  registerItem: number | null;
  name: string;
  role: string;
  // A fault already on record in the register, if any. Display-only: it
  // never lifts on its own; a bench report clears it through a Hub report.
  knownFault?: string;
  // Register status note (e.g. in transit), display-only.
  registerNote?: string;
}

export interface VoiceSegment {
  id: VoiceSegmentId;
  label: string;
  description: string;
  parts: VoicePart[];
}

export const VOICE_CHAIN: VoiceSegment[] = [
  {
    id: 'hearing',
    label: 'Hearing',
    description:
      'Flip’s voice into Rex: the shotgun mic and the mic array feed the docked phone.',
    parts: [
      {
        registerItem: 68,
        name: 'Mini shotgun microphone',
        role: 'Directional mic — Flip’s voice in',
      },
      {
        registerItem: 87,
        name: 'Microphone adapter (USB-C)',
        role: 'Carries the shotgun mic into the docked phone',
      },
      {
        registerItem: 158,
        name: 'INMP441 mic array ×5',
        role: 'Body hearing array',
        registerNote: 'In transit',
      },
    ],
  },
  {
    id: 'thinking',
    label: 'Thinking',
    description:
      'The AI smartness lives in the docked phone and the Rex app — offline, the phone feed is the source.',
    parts: [
      {
        registerItem: null,
        name: 'Docked phone + Rex app',
        role: 'The AI Rex speaks and hears through',
      },
    ],
  },
  {
    id: 'speaking',
    label: 'Speaking',
    description:
      'The Joha amp board drives the 3-way voice: main voice, tweeter, and subwoofer.',
    parts: [
      {
        registerItem: 8,
        name: 'Joha JDS800 amp board',
        role: 'Amplifier — audio in, mic input, amp out to the speakers',
        knownFault:
          'DC5V charge port faulty — voice-phase repair owed before this leg can be proven.',
      },
      {
        registerItem: 10,
        name: '4-inch 5W driver',
        role: 'Speaker #1 — his regular communication voice, bolted to the torso frame',
      },
      {
        registerItem: 11,
        name: '8Ω 1W driver',
        role: 'Speaker #2 — tweeter: treble, alarms, alert sounds',
      },
      {
        registerItem: 9,
        name: 'JDS800 subwoofer',
        role: 'Speaker #3 — the bass end, for music and anything bigger than normal voice',
      },
    ],
  },
];

// What a Hub two-way audio test reports back. A segment is verified only
// when the report names it as passed; the item-8 fault clears only when
// the report says the repair is done and the speaking leg passed with it.
export interface VoiceChainReport {
  verifiedSegments?: VoiceSegmentId[];
  item8FaultCleared?: boolean;
}

export interface VoicePartDisplay extends VoicePart {
  status: VoicePartStatus;
}

export interface VoiceSegmentDisplay extends Omit<VoiceSegment, 'parts'> {
  status: VoicePartStatus;
  parts: VoicePartDisplay[];
}

// Resolve what the panel may show. Default (no report): every segment
// UNVERIFIED, and the item-8 part shows its known fault. A part with a
// known fault shows 'fault' until the report clears it — even if its
// segment is otherwise reported verified, because a passed test on a
// faulty charge port is not a cleared fault.
export function resolveVoiceChainDisplay(
  report: VoiceChainReport | null | undefined,
): VoiceSegmentDisplay[] {
  const verified = new Set<VoiceSegmentId>(report?.verifiedSegments ?? []);
  const faultCleared = report?.item8FaultCleared === true;

  return VOICE_CHAIN.map((segment) => {
    const parts: VoicePartDisplay[] = segment.parts.map((part) => {
      if (part.knownFault && !faultCleared) {
        return { ...part, status: 'fault' as VoicePartStatus };
      }
      return {
        ...part,
        status: verified.has(segment.id)
          ? ('verified' as VoicePartStatus)
          : ('unverified' as VoicePartStatus),
      };
    });
    const status: VoicePartStatus = parts.some((p) => p.status === 'fault')
      ? 'fault'
      : verified.has(segment.id)
        ? 'verified'
        : 'unverified';
    return { ...segment, parts, status };
  });
}

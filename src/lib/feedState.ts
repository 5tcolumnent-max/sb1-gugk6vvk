// Prototype One — feed-state model (offline mode).
// Brain-Start Integration Spec addendum (Dec 22, 2026): offline mode and
// the phone-feed rule, directed by Flip on the Dec 22, 2026 voice call and
// folded into the wiring upgrade under his standing permission that day.
//
// FEED STATE IS NOT POWER STATE. The three power states live in
// src/lib/powerState.ts (Off / Powered-Inert / Active) and are untouched by
// this module. Feed state answers a different question: where does Rex's
// input come from right now? No feed state — online, phone-fed, or none —
// can power Rex up or set him Active. Activation is the body's R307
// fingerprint match, and nothing else. There is deliberately no transition
// in this file that touches the power model.
//
// THE THREE FEED STATES (Flip, Dec 22, 2026)
//   ONLINE — full feed. Rex is connected and takes his input through the
//            normal channel.
//   OFFLINE_PHONE_FED — offline mode: Rex mimics through the phone. He
//            only goes through what the owner feeds him through the phone —
//            the docked phone is his only input channel while offline, no
//            other path in. Two conditions ride on it:
//              (1) The owner must be logged into the Rex app on that phone
//                  (Prototype One: Flip's Rex app; Commercial Rex: the
//                  separate Commercial Rex app). No logged-in app session,
//                  no feed.
//              (2) If the wider connection is bad, he can still feed off
//                  the phone's Wi-Fi through the connection — the phone
//                  link itself keeps him fed.
//   NO_FEED — no feed reaching Rex. This is the default: until a bridge
//            reports a feed state, the app shows NO_FEED — the same honest
//            default discipline as the power panel showing Off until the
//            body brain reports.
//
// One offline standard across both versions (Flip, Dec 22, 2026): only the
// app differs — his Rex app for Prototype One, the separate Commercial Rex
// app for customers. The gate is the same.

export type RexFeedState = 'online' | 'offline-phone-fed' | 'no-feed';

export interface RexFeedStateInfo {
  state: RexFeedState;
  label: string;
  description: string;
}

export const REX_FEED_STATES: Record<RexFeedState, RexFeedStateInfo> = {
  online: {
    state: 'online',
    label: 'Online — Full Feed',
    description:
      'Rex is connected and takes his input through the normal channel.',
  },
  'offline-phone-fed': {
    state: 'offline-phone-fed',
    label: 'Offline — Phone-Fed',
    description:
      'Offline, Rex mimics through the phone: he only goes through what the owner feeds him through the phone, and the docked phone is his only input channel — no other path in. The owner must be logged into the Rex app on that phone, and if the wider connection is bad, the phone Wi-Fi link still feeds him.',
  },
  'no-feed': {
    state: 'no-feed',
    label: 'No Feed',
    description:
      'No feed is reaching Rex. This is what the app shows until a bridge reports otherwise.',
  },
};

// What a bridge (phone / body link) reports about the feed. Both fields are
// the bridge's word, never the app's assumption.
export interface RexFeedReport {
  state: RexFeedState;
  // True only when the owner is signed into the Rex app on the feeding
  // phone. Offline phone-feed does not exist without it (Flip, Dec 22).
  ownerAppLoggedIn?: boolean;
}

// The display rule, mirroring the power model's honesty: an offline
// phone-feed is shown only when the bridge reports it AND reports the
// owner logged into the app on that phone. Anything missing or unknown
// falls back to No Feed — never to a feed the app merely hopes exists.
export function resolveDisplayedFeedState(
  report: RexFeedReport | null | undefined,
): RexFeedState {
  if (!report) return 'no-feed';
  if (report.state === 'online') return 'online';
  if (report.state === 'offline-phone-fed') {
    return report.ownerAppLoggedIn === true
      ? 'offline-phone-fed'
      : 'no-feed';
  }
  return 'no-feed';
}

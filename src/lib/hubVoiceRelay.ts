// Luna Hub — voice relay window + arrival detection (Phase 5, Dec 26, 2026).
//
// WHY THIS FILE EXISTS — the frozen-window bug.
// The hub panel reads the conversation from `bridge_notes` (note_key
// 'hub:%'). From Phase 1 through Phase 4, fetchHubMessages() asked for the
// rows in ASCENDING created_at order with limit 100 — the OLDEST 100 hub
// rows on the table. That was harmless while the table held fewer than 100
// hub rows. The table crossed 100 hub rows on Dec 18, 2026 at 17:27 UTC
// (12:27 PM ET), in the middle of that day's Hub testing; by Dec 26 it
// held 325 hub rows. From the crossing on, every new arrival sat beyond
// position 100, outside the fetched window: the panel's arrival detection
// never saw it, speak-on-arrival never fired for it, and the conversation
// view quietly showed a frozen Dec 18 history. The Dec 26 Hub test notes
// sit at positions 287–288 of 325 — they could not have been spoken by
// the live code no matter how healthy the speech engine was. Phases 3 and
// 4 fixed real speech-engine faults (paused queue, long-utterance stalls)
// but were inaudible for this separate reason.
//
// THE FIX, in this module: always work on the NEWEST window of hub rows,
// presented chronologically. fetchHubMessages() in LunaHubModal.tsx now
// queries created_at DESCENDING with HUB_FETCH_LIMIT and reverses the
// result; selectHubWindow() below is the pure model of that query, kept
// here so the window behavior is testable without a database.
//
// The poll also tightens from 5000 ms to HUB_POLL_INTERVAL_MS while the
// panel is open, and the panel reloads immediately when the page becomes
// visible or regains focus (see LunaHubModal.tsx): Android Chrome
// throttles timers in hidden pages toward one minute, which stretched
// the old 5-second poll whenever Flip stepped away mid-test — and speech
// cannot be heard from a hidden page anyway. The catch-up load on return
// is what makes an arrival speak promptly once he is looking at the app.
//
// Arrival-detection semantics are Phase 2's, unchanged: the first
// successful load is the baseline and is never spoken; after that, a row
// is a fresh arrival only if its id is unseen and its speaker is not
// Flip. Fresh arrivals are returned in chronological (speaking) order.

export const HUB_FETCH_LIMIT = 100;
export const HUB_POLL_INTERVAL_MS = 2000;

export interface HubMessageLike {
  id?: string;
  speaker: string;
}

export interface HubRowLike {
  id: string;
  created_at: string;
}

// The pure model of the panel's fetch: given every hub row on the table
// (any order), return the newest `limit` rows in chronological order —
// exactly what "ORDER BY created_at DESC LIMIT n" followed by a reverse
// yields. New arrivals are always inside this window; under the old
// ascending query they fell outside it once the table outgrew the limit.
export function selectHubWindow<T extends HubRowLike>(
  rows: readonly T[],
  limit: number = HUB_FETCH_LIMIT,
): T[] {
  return [...rows]
    .sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0))
    .slice(-limit);
}

export interface ArrivalDetection<T extends HubMessageLike> {
  // True when this call established the baseline (first load): nothing
  // in `fresh` — history is never spoken.
  isBaseline: boolean;
  // Fresh arrivals to speak, in the order they appear in `messages`
  // (chronological, as the panel presents them).
  fresh: T[];
  // The seen-id set to keep for the next poll (a new Set on baseline;
  // the same Set, extended, afterwards).
  seenIds: Set<string>;
}

// Phase 2 arrival detection, extracted unchanged in behavior: baseline
// first, then only genuinely new, non-Flip rows are fresh.
export function detectFreshArrivals<T extends HubMessageLike>(
  seenIds: Set<string> | null,
  messages: readonly T[],
): ArrivalDetection<T> {
  if (seenIds === null) {
    return {
      isBaseline: true,
      fresh: [],
      seenIds: new Set(
        messages.map((m) => m.id).filter((id): id is string => !!id),
      ),
    };
  }
  const fresh = messages.filter(
    (m) => !!m.id && !seenIds.has(m.id) && m.speaker !== 'Flip',
  );
  messages.forEach((m) => {
    if (m.id) seenIds.add(m.id);
  });
  return { isBaseline: false, fresh, seenIds };
}

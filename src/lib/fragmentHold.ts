// Step 15 (Item 12): Fragment-hold buffer for the Hub.
// Assumptions (documented because Luna's doc notes fragment-hold was staged /
// not yet deployed while waiting for a quiet Hub):
//  1. Default is OFF so existing immediate-send Hub behavior is untouched.
//  2. When Flip toggles "Hold fragments" ON, each Enter/Send or dictated
//     fragment appends to an in-memory buffer instead of firing immediately,
//     giving Flip time to finish multi-part speech or thoughts without cutting
//     him off or dropping text.
//  3. Flip taps "Send combined" when finished (or "Clear" to discard).

export interface FragmentHoldState {
  enabled: boolean;
  fragments: string[];
}

export function appendFragment(state: FragmentHoldState, raw: string): FragmentHoldState {
  const piece = raw.trim();
  if (!piece) return state;
  return {
    ...state,
    fragments: [...state.fragments, piece],
  };
}

export function combineFragments(fragments: readonly string[]): string {
  return fragments
    .map((f) => f.trim())
    .filter(Boolean)
    .join(' ');
}

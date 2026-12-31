import type { GalleryItem } from './rexBank';

// ── Rex's face-card media inset — the pure model (Dec 29, 2026) ────
// Flip's design (Dec 29, 2026, ~8:37 AM): the media display belongs
// on Rex's face card, working "almost in the same form as the eye —
// when the eye opens it gives you a little camera view, the media
// should also be the same thing, but somewhere where it's not going
// to interfere with anything else, especially with that chat box."
//
// So the face card carries a small media inset (RexMediaInset):
// the newest media item from the same bank registry the gallery
// panel reads (../lib/rexBank), shown small; a tap expands it to a
// player right there on the face card; a close shrinks it back.
// This module is the testable shape of that behavior — which item
// the inset shows, what a tap does in each state, and the words the
// inset speaks for itself. The component owns only the registry
// read and the rendering.

/** The inset's two sizes — the eye's inset/expand pair, for media. */
export type FaceMediaView = 'inset' | 'expanded';

/** What a tap on the inset does, decided by what the inset holds. */
export type FaceMediaTap = 'expand' | 'open-gallery' | 'none';

/**
 * The item the inset shows: the newest MEDIA item in the registry
 * (video or audio — plain files stay in the gallery's Files tab).
 * Rows arrive newest-first from the gallery query, so the first
 * media item in the list is the newest one. Null when Rex has no
 * media yet — the inset then shows its honest empty state.
 */
export function pickFaceMediaItem(
  items: GalleryItem[] | null | undefined,
): GalleryItem | null {
  if (!items) return null;
  return items.find((i) => i.kind !== 'file') ?? null;
}

/**
 * Tap routing:
 *  - a playable item expands in place (the player is the point);
 *  - a non-playable item (its file lives in Rex's house; the
 *    registry carries only the pointer) opens the full gallery,
 *    where the pointer is shown honestly;
 *  - the empty inset opens the gallery too — that is where Flip
 *    sees the registry, empty or not.
 */
export function faceMediaTap(item: GalleryItem | null): FaceMediaTap {
  if (!item) return 'open-gallery';
  return item.playable ? 'expand' : 'open-gallery';
}

/** The inset's small-print line, by state. */
export function faceMediaCaption(item: GalleryItem | null): string {
  if (!item) return "Nothing in Rex's media yet — tap to open his gallery";
  if (item.playable) return item.kind === 'image' ? 'Tap to view here' : 'Tap to play here';
  return 'Tap to open his gallery';
}

/** Expanded player heading: name first, kind as the small print. */
export function faceMediaTitle(item: GalleryItem): string {
  return item.name;
}

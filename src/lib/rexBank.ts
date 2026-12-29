// ── Rex's bank — app-side model (Dec 29, 2026) ─────────────────────
// Flip's orders (Dec 28, 2026, ~11:24 PM and ~12:08 AM ET): Rex's
// bank is built like Luna's own memory — an index, organized
// entries, a file gallery, and find — and the app gains "an input,
// a text input bar, where we could start dropping emails into
// him. Like we did with Gemini and Nori."
//
// This module is the pure, testable half of two app pieces:
//
//   THE DROP BAR (RexDropBar.tsx) — Flip types or pastes material
//   (an email's text, a note, anything) and drops it INTO Rex's
//   bank. One submission = one bridge note:
//     title    : `hub:Bank`
//     note_key : `hub:<uuid>`        (minted by the component)
//     author   : `flip`              (the identity the app's other
//                                     panels already write with)
//     body     : the dropped text, exactly as dropped — no
//                transformation, no summary, no rewording.
//   The listener's bank intake (rex_listener.py, app-batch step)
//   stores each new hub:Bank note in Rex's knowledge bank with
//   learned_from="flip". The bar itself stores nothing else and
//   claims nothing else: its confirmation says the text was
//   dropped into the bank, because that is what the write did.
//
//   THE GALLERY (RexGalleryPanel.tsx) — the app-side read of the
//   bank's file/gallery registry: bridge_files rows whose
//   description carries the `rexbank` marker, exactly the rows
//   rex_knowledge.register_file writes from Luna's side. The
//   parsing below mirrors rex_knowledge.parse_gallery field for
//   field, so the app and the bank agree on what is his.
//
// No sample or demo data exists anywhere in this module: an
// empty registry parses to an empty gallery, and the panel says
// so in plain words.

/** The bridge lane the drop bar writes to. */
export const DROP_BAR_TITLE = 'hub:Bank';

/** The drop bar's character cap. Longer drops are stored at
 *  this length and the bar says so — never silently. */
export const DROP_BAR_MAX_CHARS = 8000;

/** Confirmation shown after a drop lands. */
export const DROP_CONFIRMATION = "Dropped into Rex's bank";

/** Note shown when a drop was longer than the cap. */
export const DROP_TRIMMED_NOTE =
  `That was long — Rex's bank took the first ${DROP_BAR_MAX_CHARS.toLocaleString('en-US')} characters.`;

/** The gallery registry marker (rex_knowledge.GALLERY_MARKER). */
export const GALLERY_MARKER = 'rexbank';

/** Honest empty state for the gallery panel. */
export const GALLERY_EMPTY_TEXT = "Nothing in Rex's gallery yet";

export interface DropNote {
  title: string;
  note_key: string;
  body: string;
  /** True when the dropped text exceeded the cap and the body
   *  was cut to DROP_BAR_MAX_CHARS. */
  trimmed: boolean;
}

/**
 * Build the bridge note for one drop. Returns null for an empty
 * or whitespace-only drop (the bar rejects those client-side —
 * an empty deposit teaches Rex nothing). The body is the text
 * exactly as dropped, capped at DROP_BAR_MAX_CHARS.
 */
export function buildDropNote(text: string, uuid: string): DropNote | null {
  if (typeof text !== 'string' || text.trim().length === 0) return null;
  const trimmed = text.length > DROP_BAR_MAX_CHARS;
  return {
    title: DROP_BAR_TITLE,
    note_key: `hub:${uuid}`,
    body: trimmed ? text.slice(0, DROP_BAR_MAX_CHARS) : text,
    trimmed,
  };
}

// ── Gallery model ──────────────────────────────────────────────────

export interface BridgeFileRow {
  workspace_path?: string | null;
  file_name?: string | null;
  description?: string | null;
  file_kind?: string | null;
  created_at?: string | null;
}

export type GalleryKind = 'video' | 'audio' | 'file';

export interface GalleryItem {
  /** Display name: the registry's name= stamp, else the file name. */
  name: string;
  /** Where the file lives — the pointer the registry carries. */
  pointer: string;
  kind: GalleryKind;
  /** True only when the item can actually play in the app: a
   *  video/audio item whose pointer is an http(s) URL. */
  playable: boolean;
  created_at: string;
}

const VIDEO_EXTS = ['.mp4', '.webm', '.mov', '.m4v'];
const AUDIO_EXTS = ['.mp3', '.wav', '.ogg', '.m4a', '.aac'];

function kindFromExtension(pointer: string): GalleryKind {
  const clean = pointer.split(/[?#]/)[0].toLowerCase();
  if (VIDEO_EXTS.some((e) => clean.endsWith(e))) return 'video';
  if (AUDIO_EXTS.some((e) => clean.endsWith(e))) return 'audio';
  return 'file';
}

/**
 * The media kind of one registry row: the row's own file_kind
 * wins when it names a media kind (register_file's kind is
 * free text — 'video' / 'audio' are the media values); anything
 * else falls back to the pointer's extension, then to 'file'.
 */
export function galleryKind(row: BridgeFileRow): GalleryKind {
  const declared = (row.file_kind || '').trim().toLowerCase();
  if (declared === 'video' || declared === 'audio') return declared;
  return kindFromExtension(row.workspace_path || '');
}

/** True when a pointer is an http(s) URL a browser player can open. */
export function isPlayablePointer(pointer: string): boolean {
  return /^https?:\/\//i.test((pointer || '').trim());
}

/**
 * Rex's gallery out of raw bridge_files rows — the mirror of
 * rex_knowledge.parse_gallery: only rows carrying the rexbank
 * marker are his; the name comes from the description's name=
 * stamp, falling back to the file name, then the pointer.
 */
export function parseGalleryRows(rows: BridgeFileRow[] | null | undefined): GalleryItem[] {
  const items: GalleryItem[] = [];
  for (const row of rows || []) {
    const desc = row.description || '';
    if (!desc.includes(GALLERY_MARKER)) continue;
    const pointer = row.workspace_path || '';
    const m = desc.match(/name=([^|]+)/);
    const name = (m ? m[1].trim() : '') || row.file_name || pointer;
    const kind = galleryKind(row);
    items.push({
      name,
      pointer,
      kind,
      playable: kind !== 'file' && isPlayablePointer(pointer),
      created_at: row.created_at || '',
    });
  }
  return items;
}

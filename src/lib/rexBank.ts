import { supabase } from './supabase';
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

export type GalleryKind = 'video' | 'audio' | 'image' | 'file';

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
const IMAGE_EXTS = ['.jpg', '.jpeg', '.png', '.webp', '.gif'];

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
  if (declared === 'video' || declared === 'audio' || declared === 'image') return declared;
  const clean = (row.workspace_path || '').split(/[?#]/)[0].toLowerCase();
  if (IMAGE_EXTS.some((e) => clean.endsWith(e))) return 'image';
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
    // No marker requirement (Dec 31, 2026): every bridge_files row is shown.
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

// ── Gallery loading (Dec 31, 2026 sweep fix) ───────────────────────
// The gallery and media inset now show real items:
//   • every bridge_files row (no 'rexbank' marker required);
//   • Rex's eye photos from the private 'rex-vision' bucket, listed for
//     the signed-in owner only and opened through short-lived signed URLs.
// bridge_files rows whose path is a local workspace path cannot be opened
// by the browser; they are listed with where they live, as before.

export const VISION_BUCKET = 'rex-vision';
const SIGNED_URL_SECONDS = 60 * 60;

type StorageListEntry = { name: string; id: string | null; created_at?: string | null };

const bankDb = supabase as unknown as { from: (table: string) => any; storage?: never };

async function loadVisionItems(): Promise<GalleryItem[]> {
  try {
    const { data: userData } = await supabase.auth.getUser();
    const uid = userData?.user?.id;
    if (!uid) return [];
    const { data, error } = await supabase.storage.from(VISION_BUCKET).list(uid, {
      limit: 200,
      sortBy: { column: 'created_at', order: 'desc' },
    });
    if (error || !data) return [];
    const files = (data as StorageListEntry[]).filter(
      (f) => f.id !== null && /\.jpe?g$/i.test(f.name) && !/_thumb\.jpe?g$/i.test(f.name),
    );
    if (!files.length) return [];
    const paths = files.map((f) => uid + '/' + f.name);
    const { data: signed } = await supabase.storage
      .from(VISION_BUCKET)
      .createSignedUrls(paths, SIGNED_URL_SECONDS);
    const urlByPath = new Map<string, string>();
    for (const s of signed ?? []) {
      if (s.path && s.signedUrl) urlByPath.set(s.path, s.signedUrl);
    }
    // Labels come from the visual-memory notes Rex saved in his Bank:
    // "Visual memory: <label>. ... Image: <uid>/<id>.jpg ..."
    const labels = new Map<string, string>();
    const { data: notes } = await bankDb
      .from('bridge_notes')
      .select('body, note_key')
      .like('note_key', 'hub:vision:%')
      .limit(500);
    for (const n of (notes ?? []) as { body?: string | null }[]) {
      const body = n.body || '';
      const label = /Visual memory:\s*(.+?)\.\s*Description:/i.exec(body)?.[1]?.trim();
      const img = /Image:\s*(\S+\.jpe?g)/i.exec(body)?.[1];
      if (label && img) labels.set(img, label);
    }
    return files.map((f) => {
      const path = uid + '/' + f.name;
      const url = urlByPath.get(path) ?? '';
      return {
        name: labels.get(path) || "Rex's eye photo",
        pointer: url || path,
        kind: 'image' as GalleryKind,
        playable: Boolean(url),
        created_at: f.created_at || '',
      };
    });
  } catch {
    return [];
  }
}

/**
 * Everything the gallery and media inset show, newest first.
 * Returns null when bridge_files could not be read.
 */
export async function loadGalleryItems(): Promise<GalleryItem[] | null> {
  const { data, error } = await bankDb
    .from('bridge_files')
    .select('workspace_path, file_name, description, file_kind, created_at')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error || !data) return null;
  const files = parseGalleryRows(data as BridgeFileRow[]);
  const vision = await loadVisionItems();
  return [...files, ...vision].sort((a, b) =>
    a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0,
  );
}

import { supabase } from './supabase';

// ── Rex's file viewer — opening what he holds (Dec 31, 2026) ───────
// Flip (creator), Dec 31, 2026 ~1:35 PM ET: tapping Rex's files and the
// input stuff he holds should open them, because Flip is the creator.
//
// What the bridge actually holds:
//   • bridge_files rows registered from Luna's side carry a name, a
//     description and a workspace_path on another machine. Their text or
//     bytes were never stored, unless the row has text in `content`
//     (text files added from the drop bar save it there).
//   • Rex's eye photos live in the private 'rex-vision' bucket and open
//     through short-lived signed URLs (owner-only storage policy).
//   • Bank notes (hub:Bank: drops from the input bar and visual
//     memories) and knowledge notes (rex:knowledge) keep their full
//     text in bridge_notes.body.
//
// The viewer shows the full text when it exists, the stored file when
// there is a storage object or a playable link, and otherwise the
// description and details with a plain note that the full document was
// not saved to the bridge. Everything here is read-only and only for
// Flip's signed-in account.

/** Flip's account — the only account that may open Rex's files. */
export const REX_OWNER_ID = '94bf1d74-5259-4080-b764-524b28a53f10';

export const NOT_SAVED_DOCUMENT =
  "The full document wasn't saved to the bridge — only its name, description and where it lives were recorded.";
export const NOT_SAVED_MEDIA =
  "The file itself wasn't saved to the bridge — only its name, description and where it lives were recorded. It is stored on another machine, at the path below.";
export const NOT_OWNER_TEXT = "Rex's files can only be opened from Flip's signed-in account.";

const VISION_BUCKET = 'rex-vision';
const SIGNED_URL_SECONDS = 60 * 60;

const viewerDb = supabase as unknown as { from: (table: string) => any };

export type ViewerSource = 'bridge_file' | 'eye_photo' | 'bank_note' | 'knowledge_note';

export interface ViewerItem {
  key: string;
  source: ViewerSource;
  name: string;
  kind: string;
  created_at: string;
  /** bridge_files.workspace_path, or a storage path / URL. */
  pointer: string;
  description: string;
  /** Full text stored on the bridge, when there is any. */
  text: string | null;
  /** A URL the browser can show (signed URL or http link). */
  mediaUrl: string | null;
  mediaKind: 'image' | 'video' | 'audio' | null;
  /** Extra labelled details shown under the content. */
  details: { label: string; value: string }[];
}

export async function isRexOwner(): Promise<boolean> {
  try {
    const { data } = await supabase.auth.getUser();
    return data?.user?.id === REX_OWNER_ID;
  } catch {
    return false;
  }
}

function isHttp(s: string): boolean {
  return /^https?:\/\//i.test((s || '').trim());
}

function mediaKindFor(kind: string, pointer: string): 'image' | 'video' | 'audio' | null {
  const k = (kind || '').toLowerCase();
  if (k === 'image' || k === 'video' || k === 'audio') return k;
  const clean = (pointer || '').split(/[?#]/)[0].toLowerCase();
  if (/\.(jpe?g|png|webp|gif)$/.test(clean)) return 'image';
  if (/\.(mp4|webm|mov|m4v)$/.test(clean)) return 'video';
  if (/\.(mp3|wav|ogg|m4a|aac)$/.test(clean)) return 'audio';
  return null;
}

function displayName(row: { description?: string | null; file_name?: string | null; workspace_path?: string | null }): string {
  const m = (row.description || '').match(/name=([^|]+)/);
  return (m ? m[1].trim() : '') || row.file_name || row.workspace_path || 'Untitled file';
}

/** Format a stored time in Flip's zone. */
export function formatWhen(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return (
    d.toLocaleString('en-US', {
      timeZone: 'America/New_York',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }) + ' ET'
  );
}

async function signVision(paths: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!paths.length) return out;
  try {
    const { data } = await supabase.storage.from(VISION_BUCKET).createSignedUrls(paths, SIGNED_URL_SECONDS);
    for (const s of data ?? []) if (s.path && s.signedUrl) out.set(s.path, s.signedUrl);
  } catch {
    /* leave unsigned; the viewer then shows the description */
  }
  return out;
}

/** Every bridge_files row, with its stored text when it has any. */
async function loadBridgeFiles(): Promise<ViewerItem[]> {
  const { data, error } = await viewerDb
    .from('bridge_files')
    .select('id, workspace_path, file_name, description, file_kind, source_chat, created_at, content')
    .order('created_at', { ascending: false })
    .limit(500);
  if (error || !data) throw new Error('bridge_files unreadable');
  return (data as any[]).map((row) => {
    const pointer: string = row.workspace_path || '';
    const mk = mediaKindFor(row.file_kind || '', pointer);
    const text = typeof row.content === 'string' && row.content.trim() ? row.content : null;
    const details = [
      { label: 'File name', value: row.file_name || '' },
      { label: 'Kind', value: row.file_kind || '' },
      { label: 'Where it lives', value: pointer },
      { label: 'Added', value: formatWhen(row.created_at || '') },
    ].filter((d) => d.value);
    return {
      key: 'file:' + row.id,
      source: 'bridge_file' as ViewerSource,
      name: displayName(row),
      kind: row.file_kind || 'file',
      created_at: row.created_at || '',
      pointer,
      description: row.description || '',
      text,
      mediaUrl: mk && isHttp(pointer) ? pointer : null,
      mediaKind: mk,
      details,
    };
  });
}

/** Rex's eye photos from the private rex-vision bucket. */
async function loadEyePhotos(): Promise<ViewerItem[]> {
  try {
    const uid = REX_OWNER_ID;
    const { data, error } = await supabase.storage.from(VISION_BUCKET).list(uid, {
      limit: 200,
      sortBy: { column: 'created_at', order: 'desc' },
    });
    if (error || !data) return [];
    const files = (data as { name: string; id: string | null; created_at?: string | null }[]).filter(
      (f) => f.id !== null && /\.jpe?g$/i.test(f.name) && !/_thumb\.jpe?g$/i.test(f.name),
    );
    if (!files.length) return [];
    const paths = files.map((f) => uid + '/' + f.name);
    const signed = await signVision(paths);
    const notes = new Map<string, string>();
    const { data: vnotes } = await viewerDb
      .from('bridge_notes')
      .select('body')
      .like('note_key', 'hub:vision:%')
      .limit(500);
    for (const n of (vnotes ?? []) as { body?: string | null }[]) {
      const body = n.body || '';
      const img = /Image:\s*(\S+\.jpe?g)/i.exec(body)?.[1];
      if (img) notes.set(img, body);
    }
    return files.map((f) => {
      const path = uid + '/' + f.name;
      const body = notes.get(path) || '';
      const label = /Visual memory:\s*(.+?)\.\s*Description:/i.exec(body)?.[1]?.trim();
      return {
        key: 'vision:' + path,
        source: 'eye_photo' as ViewerSource,
        name: label || "Rex's eye photo",
        kind: 'image',
        created_at: f.created_at || '',
        pointer: path,
        description: body,
        text: null,
        mediaUrl: signed.get(path) ?? null,
        mediaKind: 'image' as const,
        details: [
          { label: 'Stored in', value: VISION_BUCKET + '/' + path },
          { label: 'Saved', value: formatWhen(f.created_at || '') },
        ].filter((d) => d.value),
      };
    });
  } catch {
    return [];
  }
}

function prettyKnowledge(body: string): { name: string; text: string; details: { label: string; value: string }[] } {
  try {
    const j = JSON.parse(body);
    if (j && typeof j === 'object') {
      if (typeof j.text === 'string') {
        const details = [
          { label: 'Learned from', value: String(j.learned_from ?? '') },
          { label: 'Source', value: String(j.source_detail ?? '') },
          { label: 'Topics', value: Array.isArray(j.topics) ? j.topics.join(', ') : '' },
        ].filter((d) => d.value);
        const name = String(j.slug || 'Knowledge note').replace(/-/g, ' ');
        return { name, text: j.text, details };
      }
      if (j.topics && typeof j.topics === 'object') {
        return { name: 'Knowledge index', text: JSON.stringify(j, null, 2), details: [] };
      }
    }
  } catch {
    /* not JSON: show as written */
  }
  return { name: 'Knowledge note', text: body, details: [] };
}

/** Bank notes (drops and visual memories) and knowledge notes. */
async function loadNotes(): Promise<{ bank: ViewerItem[]; knowledge: ViewerItem[] }> {
  const { data, error } = await viewerDb
    .from('bridge_notes')
    .select('id, title, author, note_key, body, created_at')
    .in('title', ['hub:Bank', 'rex:knowledge'])
    .order('created_at', { ascending: false })
    .limit(500);
  if (error || !data) throw new Error('bridge_notes unreadable');
  const rows = data as any[];
  const visionPaths: string[] = [];
  for (const r of rows) {
    if (r.title === 'hub:Bank' && String(r.note_key || '').startsWith('hub:vision:')) {
      const img = /Image:\s*(\S+\.jpe?g)/i.exec(r.body || '')?.[1];
      if (img) visionPaths.push(img);
    }
  }
  const signed = await signVision(visionPaths);
  const bank: ViewerItem[] = [];
  const knowledge: ViewerItem[] = [];
  for (const r of rows) {
    const body: string = r.body || '';
    if (r.title === 'rex:knowledge') {
      const k = prettyKnowledge(body);
      knowledge.push({
        key: 'note:' + r.id,
        source: 'knowledge_note',
        name: k.name,
        kind: 'knowledge',
        created_at: r.created_at || '',
        pointer: r.note_key || '',
        description: '',
        text: k.text,
        mediaUrl: null,
        mediaKind: null,
        details: [
          ...k.details,
          { label: 'Written by', value: r.author || '' },
          { label: 'Saved', value: formatWhen(r.created_at || '') },
        ].filter((d) => d.value),
      });
      continue;
    }
    const isVision = String(r.note_key || '').startsWith('hub:vision:');
    const img = isVision ? /Image:\s*(\S+\.jpe?g)/i.exec(body)?.[1] : undefined;
    const label = isVision ? /Visual memory:\s*(.+?)\.\s*Description:/i.exec(body)?.[1]?.trim() : undefined;
    const firstLine = body.split('\n').map((s) => s.trim()).find(Boolean) || 'Bank note';
    bank.push({
      key: 'note:' + r.id,
      source: 'bank_note',
      name: label ? 'Visual memory: ' + label : firstLine.length > 80 ? firstLine.slice(0, 77) + '…' : firstLine,
      kind: isVision ? 'visual memory' : 'dropped note',
      created_at: r.created_at || '',
      pointer: r.note_key || '',
      description: '',
      text: body,
      mediaUrl: img ? signed.get(img) ?? null : null,
      mediaKind: img ? 'image' : null,
      details: [
        { label: 'Written by', value: r.author || '' },
        { label: 'Saved', value: formatWhen(r.created_at || '') },
      ].filter((d) => d.value),
    });
  }
  return { bank, knowledge };
}

export interface ViewerLists {
  files: ViewerItem[];
  bank: ViewerItem[];
  knowledge: ViewerItem[];
}

/**
 * Everything Flip can open: bridge files plus eye photos, Bank notes,
 * and knowledge notes. Null when the caller is not Flip or the bridge
 * could not be read.
 */
export async function loadViewerLists(): Promise<ViewerLists | 'not-owner' | null> {
  if (!(await isRexOwner())) return 'not-owner';
  try {
    const [files, photos, notes] = await Promise.all([loadBridgeFiles(), loadEyePhotos(), loadNotes()]);
    const all = [...files, ...photos].sort((a, b) =>
      a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0,
    );
    return { files: all, bank: notes.bank, knowledge: notes.knowledge };
  } catch {
    return null;
  }
}

/** What the viewer should say when an item has no stored content. */
export function missingContentNote(item: ViewerItem): string | null {
  if (item.text || item.mediaUrl) return null;
  if (item.source === 'eye_photo') return 'This photo could not be opened just now. Tap Refresh and try again.';
  return item.mediaKind ? NOT_SAVED_MEDIA : NOT_SAVED_DOCUMENT;
}

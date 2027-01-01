import { supabase } from './supabase';

// ── Pictures and videos in Rex's chat (Jan 1, 2027) ───────────────
// Flip asked for an input on Rex's chat so he can add pictures or
// videos. Files go to the PRIVATE 'rex-chat-media' bucket, inside
// Flip's own folder (<user id>/...), under storage rules that only
// let his signed-in user upload, read and delete there. The chat
// message itself is the same bridge row as any typed line; the file
// paths and types ride at the end of the body in a fenced block:
//
//   ```rex-media
//   {"v":1,"items":[{"kind":"image","path":"<uid>/<id>.jpg","mime":"image/jpeg","name":"bench.jpg","size":123,"analysis":"<uid>/<id>.see.jpg"}]}
//   ```
//
// so no table changes are needed. The chat strips the block from the
// visible text and shows the files through short-lived signed URLs.
// rex-gemini reads the same block server-side so Rex can look at them.

export const CHAT_MEDIA_BUCKET = 'rex-chat-media';
export const FLIP_USER_ID = '94bf1d74-5259-4080-b764-524b28a53f10';
export const IMAGE_MAX_BYTES = 10 * 1024 * 1024;
// The project's global storage upload limit is 50 MB per file (free plan).
export const VIDEO_MAX_BYTES = 50 * 1024 * 1024;
export const MAX_ATTACHMENTS = 6;
export const CHAT_MEDIA_ACCEPT = 'image/*,video/*';
export const SIGNED_URL_SECONDS = 60 * 60;

export type ChatMediaKind = 'image' | 'video';

export type ChatMediaItem = {
  kind: ChatMediaKind;
  path: string;
  mime: string;
  name: string;
  size: number;
  /** JPEG copy (≤ ~1.5 MB) Rex's vision path reads, for images. */
  analysis?: string;
  /** JPEG first frame of a video, shown as its poster and sent to Rex. */
  poster?: string;
};

const BT = String.fromCharCode(96, 96, 96);
const MEDIA_BLOCK_RE = new RegExp(BT + 'rex-media\\s*\\n([\\s\\S]*?)\\n?' + BT, 'g');
const OWNER_PATH_RE = new RegExp('^' + FLIP_USER_ID + '/[A-Za-z0-9._-]{1,120}$');

export function isOwnedMediaPath(path: unknown): path is string {
  return typeof path === 'string' && OWNER_PATH_RE.test(path) && !path.includes('..');
}

function validItem(raw: unknown): ChatMediaItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (o.kind !== 'image' && o.kind !== 'video') return null;
  if (!isOwnedMediaPath(o.path)) return null;
  const item: ChatMediaItem = {
    kind: o.kind,
    path: o.path,
    mime: typeof o.mime === 'string' ? o.mime.slice(0, 80) : '',
    name: typeof o.name === 'string' ? o.name.slice(0, 160) : '',
    size: typeof o.size === 'number' && Number.isFinite(o.size) ? o.size : 0,
  };
  if (isOwnedMediaPath(o.analysis)) item.analysis = o.analysis;
  if (isOwnedMediaPath(o.poster)) item.poster = o.poster;
  return item;
}

export function parseChatMedia(rawBody: string): { text: string; media: ChatMediaItem[] } {
  if (typeof rawBody !== 'string' || !rawBody.includes(BT + 'rex-media')) {
    return { text: typeof rawBody === 'string' ? rawBody : '', media: [] };
  }
  const media: ChatMediaItem[] = [];
  MEDIA_BLOCK_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = MEDIA_BLOCK_RE.exec(rawBody)) !== null) {
    try {
      const parsed = JSON.parse((m[1] ?? '').trim()) as { items?: unknown };
      if (Array.isArray(parsed?.items)) {
        for (const it of parsed.items) {
          const v = validItem(it);
          if (v && media.length < MAX_ATTACHMENTS) media.push(v);
        }
      }
    } catch {
      // Malformed block: ignore it; the text stays clean.
    }
  }
  MEDIA_BLOCK_RE.lastIndex = 0;
  const text = rawBody.replace(MEDIA_BLOCK_RE, '').replace(/\n{3,}/g, '\n\n').trim();
  return { text, media };
}

export function appendChatMedia(text: string, items: ChatMediaItem[]): string {
  if (!items.length) return text;
  const block = BT + 'rex-media\n' + JSON.stringify({ v: 1, items }) + '\n' + BT;
  return text.trim() ? text.trim() + '\n\n' + block : block;
}

export function formatBytes(n: number): string {
  if (n >= 1024 * 1024) return (n / (1024 * 1024)).toFixed(1) + ' MB';
  if (n >= 1024) return Math.round(n / 1024) + ' KB';
  return n + ' B';
}

const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif',
  'image/heic': 'heic', 'image/heif': 'heif', 'image/bmp': 'bmp',
  'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov', 'video/3gpp': '3gp',
  'video/x-m4v': 'm4v', 'video/ogg': 'ogv',
};
const STORED_MIMES = new Set(Object.keys(EXT_BY_MIME));

export function kindOfFile(file: File): ChatMediaKind | null {
  const t = (file.type || '').toLowerCase();
  if (t.startsWith('image/')) return 'image';
  if (t.startsWith('video/')) return 'video';
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (['jpg', 'jpeg', 'png', 'webp', 'gif', 'heic', 'heif', 'bmp'].includes(ext)) return 'image';
  if (['mp4', 'webm', 'mov', '3gp', 'm4v', 'ogv'].includes(ext)) return 'video';
  return null;
}

function mimeOfFile(file: File, kind: ChatMediaKind): string {
  const t = (file.type || '').toLowerCase();
  if (STORED_MIMES.has(t)) return t;
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const byExt: Record<string, string> = {
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif',
    heic: 'image/heic', heif: 'image/heif', bmp: 'image/bmp', mp4: 'video/mp4', webm: 'video/webm',
    mov: 'video/quicktime', '3gp': 'video/3gpp', m4v: 'video/x-m4v', ogv: 'video/ogg',
  };
  return byExt[ext] ?? (kind === 'image' ? 'image/jpeg' : 'video/mp4');
}

/** Returns an error message, or null when the file can be attached. */
export function checkAttachment(file: File): string | null {
  const kind = kindOfFile(file);
  if (!kind) return '"' + file.name + '" isn\'t a picture or a video, so it wasn\'t attached.';
  if (kind === 'image' && file.size > IMAGE_MAX_BYTES) {
    return '"' + file.name + '" is ' + formatBytes(file.size) + '. Pictures can be up to 10 MB.';
  }
  if (kind === 'video' && file.size > VIDEO_MAX_BYTES) {
    return '"' + file.name + '" is ' + formatBytes(file.size) + '. Videos can be up to 50 MB. Try a shorter clip.';
  }
  if (file.size === 0) return '"' + file.name + '" is empty, so it wasn\'t attached.';
  return null;
}

function canvasToJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/jpeg', quality));
}

async function drawToJpeg(
  source: CanvasImageSource,
  width: number,
  height: number,
  maxSide: number,
  maxBytes: number,
): Promise<Blob | null> {
  let side = maxSide;
  for (let attempt = 0; attempt < 4; attempt++) {
    const scale = Math.min(1, side / Math.max(width, height));
    const w = Math.max(1, Math.round(width * scale));
    const h = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(source, 0, 0, w, h);
    for (const q of [0.82, 0.7, 0.55]) {
      const blob = await canvasToJpeg(canvas, q);
      if (blob && blob.size <= maxBytes) return blob;
    }
    side = Math.round(side * 0.7);
  }
  return null;
}

/** JPEG copy of a picture for Rex to look at. Null if the browser can't decode it (e.g. some HEIC). */
export async function makeImageAnalysisCopy(file: File): Promise<Blob | null> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('decode'));
      img.src = url;
    });
    if (!img.naturalWidth || !img.naturalHeight) return null;
    return await drawToJpeg(img, img.naturalWidth, img.naturalHeight, 1280, 1_500_000);
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** First frame of a video as JPEG. Null if the browser can't decode the video. */
export async function makeVideoPoster(file: File): Promise<Blob | null> {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  try {
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.src = url;
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error('timeout')), 8000);
      video.onloadeddata = () => { window.clearTimeout(timer); resolve(); };
      video.onerror = () => { window.clearTimeout(timer); reject(new Error('decode')); };
    });
    const target = Math.min(0.5, (video.duration || 1) / 4);
    if (Number.isFinite(target) && target > 0) {
      await new Promise<void>((resolve) => {
        const timer = window.setTimeout(() => resolve(), 4000);
        video.onseeked = () => { window.clearTimeout(timer); resolve(); };
        try { video.currentTime = target; } catch { window.clearTimeout(timer); resolve(); }
      });
    }
    if (!video.videoWidth || !video.videoHeight) return null;
    return await drawToJpeg(video, video.videoWidth, video.videoHeight, 960, 1_200_000);
  } catch {
    return null;
  } finally {
    video.removeAttribute('src');
    try { video.load(); } catch { /* ignore */ }
    URL.revokeObjectURL(url);
  }
}

function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Date.now() + '-' + Math.random().toString(36).slice(2);
}

/** Upload one blob with progress (supabase-js upload has no progress events). */
async function uploadWithProgress(
  path: string,
  blob: Blob,
  contentType: string,
  onProgress?: (fraction: number) => void,
): Promise<void> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('not_signed_in');
  const base = (import.meta.env.VITE_SUPABASE_URL as string).replace(/\/$/, '');
  const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', base + '/storage/v1/object/' + CHAT_MEDIA_BUCKET + '/' + path);
    xhr.setRequestHeader('Authorization', 'Bearer ' + token);
    xhr.setRequestHeader('apikey', anon);
    xhr.setRequestHeader('Content-Type', contentType);
    xhr.setRequestHeader('x-upsert', 'false');
    xhr.timeout = 10 * 60 * 1000;
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) onProgress(Math.min(1, e.loaded / e.total));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) { onProgress?.(1); resolve(); return; }
      let detail = '';
      try { detail = String((JSON.parse(xhr.responseText) as { message?: string }).message ?? ''); } catch { /* ignore */ }
      if (xhr.status === 413 || /maximum allowed size|too large|payload/i.test(detail)) reject(new Error('too_large'));
      else if (xhr.status === 401 || xhr.status === 403 || /row-level security|Unauthorized/i.test(detail)) reject(new Error('not_allowed'));
      else if (/mime type/i.test(detail)) reject(new Error('bad_type'));
      else reject(new Error('upload_failed'));
    };
    xhr.onerror = () => reject(new Error('network'));
    xhr.ontimeout = () => reject(new Error('timeout'));
    xhr.send(blob);
  });
}

export function uploadErrorMessage(err: unknown, name: string): string {
  const code = err instanceof Error ? err.message : String(err);
  if (code === 'not_signed_in') return 'Sign in first to send pictures or videos to Rex.';
  if (code === 'too_large') return '"' + name + '" is too big to upload. Pictures up to 10 MB, videos up to 50 MB.';
  if (code === 'not_allowed') return 'Upload of "' + name + '" was refused. Make sure you\'re signed in as Flip.';
  if (code === 'bad_type') return '"' + name + '" is a file type the storage doesn\'t accept.';
  if (code === 'network') return 'Upload of "' + name + '" failed. Check your connection and try again.';
  if (code === 'timeout') return 'Upload of "' + name + '" took too long and was stopped. Try again.';
  return 'Upload of "' + name + '" failed. Please try again.';
}

/**
 * Upload one attachment (plus its JPEG copy for Rex) and return the
 * item to store on the message. Throws on failure of the main file.
 */
export async function uploadChatAttachment(
  file: File,
  onProgress?: (fraction: number) => void,
): Promise<ChatMediaItem> {
  const kind = kindOfFile(file);
  if (!kind) throw new Error('bad_type');
  const mime = mimeOfFile(file, kind);
  const ext = EXT_BY_MIME[mime] ?? (kind === 'image' ? 'jpg' : 'mp4');
  const id = newId();
  const path = FLIP_USER_ID + '/' + id + '.' + ext;
  // Prepare Rex's copy first so progress covers the main upload.
  const copy = kind === 'image' ? await makeImageAnalysisCopy(file) : await makeVideoPoster(file);
  await uploadWithProgress(path, file, mime, onProgress);
  const item: ChatMediaItem = { kind, path, mime, name: file.name.slice(0, 160), size: file.size };
  if (copy) {
    const copyPath = FLIP_USER_ID + '/' + id + '.' + (kind === 'image' ? 'see' : 'poster') + '.jpg';
    try {
      await uploadWithProgress(copyPath, copy, 'image/jpeg');
      if (kind === 'image') item.analysis = copyPath;
      else item.poster = copyPath;
    } catch {
      // Rex's copy is optional; the original is stored and shown.
    }
  } else if (kind === 'image' && mime === 'image/jpeg' && file.size <= 1_500_000) {
    item.analysis = path;
  }
  return item;
}

export async function removeChatMediaObjects(paths: string[]): Promise<void> {
  const clean = paths.filter(isOwnedMediaPath);
  if (!clean.length) return;
  try { await supabase.storage.from(CHAT_MEDIA_BUCKET).remove(clean); } catch { /* best effort */ }
}

const signedCache = new Map<string, { url: string; expires: number }>();

export async function signedMediaUrl(path: string): Promise<string | null> {
  if (!isOwnedMediaPath(path)) return null;
  const hit = signedCache.get(path);
  if (hit && hit.expires > Date.now() + 60_000) return hit.url;
  const { data, error } = await supabase.storage
    .from(CHAT_MEDIA_BUCKET)
    .createSignedUrl(path, SIGNED_URL_SECONDS);
  if (error || !data?.signedUrl) return null;
  signedCache.set(path, { url: data.signedUrl, expires: Date.now() + SIGNED_URL_SECONDS * 1000 });
  return data.signedUrl;
}

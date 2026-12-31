// ── Rex vision — camera teach & recognize helpers (Dec 31, 2026) ────
//
// Pure, testable client helpers for Rex's eye:
//   • Phrase detection for teach ("Rex, this is a controller",
//     "remember this as my mug", "this is my jacket") and recognize
//     ("what is this", "what am I holding", "have you seen this before",
//     "do you know what this is").
//   • Single-frame capture from the live <video> element into one
//     unmirrored ~1024px JPEG and one ~384px thumbnail JPEG.
//
// The eye is never turned on automatically: if the eye is off when a
// visual command is given, the Hub shows EYE_OFF_NOTICE instead.

export const VISION_CLIENT_TIMEOUT_MS = 35_000;
export const EYE_OFF_NOTICE = "Turn Rex's eye on first so he can see it.";
export const FRAME_NOT_READY_NOTICE = "Rex's eye is still waking up — try again in a second.";

export type VisionIntent =
  | { mode: 'teach'; label: string }
  | { mode: 'recognize' };

export interface CapturedFrame {
  /** Base64 JPEG (no data: prefix), resized to ~1024px max dimension. */
  image: string;
  /** Base64 JPEG (no data: prefix), resized to ~384px max dimension. */
  thumb: string;
  /** Data URL of the thumbnail for immediate chat preview. */
  previewUrl: string;
}

const TEACH_PATTERNS: RegExp[] = [
  /^(?:hey\s+)?(?:rex[,\s]+)?this\s+is\s+(?:a|an|my)\s+(.+?)[.!?]*$/i,
  /^(?:hey\s+)?(?:rex[,\s]+)?remember\s+this\s+as\s+(?:a|an|my\s+)?(.+?)[.!?]*$/i,
  /^(?:hey\s+)?(?:rex[,\s]+)?(?:learn|save)\s+this\s+as\s+(?:a|an|my\s+)?(.+?)[.!?]*$/i,
];

const RECOGNIZE_PATTERN =
  /\b(?:what\s+is\s+this|what['’]s\s+this|whats\s+this|what\s+am\s+i\s+holding|have\s+you\s+seen\s+this\s+before|do\s+you\s+know\s+what\s+this\s+is|recognize\s+this)\b/i;

export function parseVisionIntent(text: string): VisionIntent | null {
  const t = (text || '').trim();
  if (!t) return null;
  for (const re of TEACH_PATTERNS) {
    const m = re.exec(t);
    const label = m?.[1]?.trim();
    if (label && label.length <= 120) {
      return { mode: 'teach', label };
    }
  }
  if (RECOGNIZE_PATTERN.test(t)) {
    return { mode: 'recognize' };
  }
  return null;
}

function resizeVideoToJpeg(
  video: HTMLVideoElement,
  maxDim: number,
  quality: number,
): { base64: string; dataUrl: string } | null {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return null;
  const scale = Math.min(1, maxDim / Math.max(vw, vh));
  const w = Math.max(1, Math.round(vw * scale));
  const h = Math.max(1, Math.round(vh * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  // drawImage always reads raw, unmirrored video pixels even when the
  // preview element is mirrored with CSS (-scale-x-100).
  ctx.drawImage(video, 0, 0, w, h);
  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  const prefix = 'data:image/jpeg;base64,';
  if (!dataUrl.startsWith(prefix)) return null;
  return { base64: dataUrl.slice(prefix.length), dataUrl };
}

export function captureFrameFromVideo(video: HTMLVideoElement | null): CapturedFrame | null {
  if (!video || video.readyState < 2) return null;
  const full = resizeVideoToJpeg(video, 1024, 0.82);
  const thumb = resizeVideoToJpeg(video, 384, 0.75);
  if (!full || !thumb) return null;
  return {
    image: full.base64,
    thumb: thumb.base64,
    previewUrl: thumb.dataUrl,
  };
}

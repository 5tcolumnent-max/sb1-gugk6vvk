import { useEffect, useRef, useState } from 'react';
import { clearMicNotice, showMicNotice } from '../lib/micNotice';
import { ArrowLeft, Camera, Heart, Maximize2, Mic, Minimize2, Moon, Paperclip, Phone, Volume2, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  HUB_FETCH_LIMIT,
  HUB_POLL_INTERVAL_MS,
  detectFreshArrivals,
} from '../lib/hubVoiceRelay';
import RexFace from './RexFace';
import RexTelemetry from './RexTelemetry';
import RexDropBar from './RexDropBar';
import {
  EYE_OFF_NOTICE,
  FRAME_NOT_READY_NOTICE,
  VISION_CLIENT_TIMEOUT_MS,
  parseVisionIntent,
  type CapturedFrame,
  type VisionIntent,
} from '../lib/rexVision';
import RexFaceMenu from './RexFaceMenu';
import RexGalleryPanel from './RexGalleryPanel';
import { matchPassToLuna, queueLunaOutboxNote } from '../lib/rexOutbox';
import { detectStopCommand } from '../lib/wakeResponse';
import { appendFragment, combineFragments } from '../lib/fragmentHold';
import RexMediaInset from './RexMediaInset';
import { OpenMicYield } from '../lib/openMicYield';
import { awaitingRexReply, rexFaceState } from '../lib/rexFace';
import { REX_FACE_COLORS } from '../lib/rexFace';
import { parseRexCards, type RexCard } from '../lib/rexCards';
import RexCardView from './RexCard';
import { linkifyChatText } from '../lib/rexLinks';
import RexChatMedia from './RexChatMedia';
import {
  CHAT_MEDIA_ACCEPT,
  MAX_ATTACHMENTS,
  appendChatMedia,
  checkAttachment,
  kindOfFile,
  parseChatMedia,
  removeChatMediaObjects,
  uploadChatAttachment,
  uploadErrorMessage,
  type ChatMediaItem,
} from '../lib/rexChatMedia';

const LUNA_LANES = [
  { name: 'Flip', detail: 'Owner. Reads every lane.', initial: 'F', badge: 'bg-zinc-700 text-white border-zinc-400', icon: null, active: false },
  { name: 'Luna', detail: 'Keeper of the hub.', initial: 'L', badge: 'bg-blue-900 text-sky-200 border-sky-300/60', icon: 'moon', active: false },
  { name: 'Moon', detail: 'Messenger lane.', initial: 'M', badge: 'bg-slate-200 text-slate-800 border-slate-300', icon: null, active: false },
  { name: 'Rex', detail: 'App + Prototype One.', initial: 'R', badge: 'bg-orange-700 text-orange-100 border-orange-300/60', icon: null, active: true },
  { name: 'Gemini', detail: 'Direct two-way — Gemini answers here.', initial: 'G', badge: 'bg-gradient-to-br from-violet-600 to-blue-500 text-white border-violet-300/60', icon: null, active: false },
  { name: 'Linda', detail: 'Through Flip only.', initial: 'L', badge: 'bg-amber-500 text-amber-950 border-amber-300', icon: 'heart', active: false },
  { name: 'Nori', detail: 'Direct line to Nori — answers here.', initial: 'N', badge: 'bg-teal-700 text-teal-100 border-teal-300/60', icon: null, active: false },
];

// Public-asset URLs are built from the app's base path, never
// hardcoded to the domain root (face-card fix batch, Dec 29, 2026).
// The app is served from the /sb1-gugk6vvk/ subpath on GitHub
// Pages; a root-absolute assets URL misses the subpath and
// 404s — which is why the Crescent Crew banner (and the lane
// avatars cropped from it) rendered as a broken image / blank
// slot in the Hub while the same files sat in the repo all along.
// import.meta.env.BASE_URL is the --base value baked in at build
// time ('/sb1-gugk6vvk/' for the Pages build, '/' for a root
// build), so these URLs are correct on either host.
const assetUrl = (path: string) => `${import.meta.env.BASE_URL}${path}`;

// One-shot fallback for the same files (face-card fix batch,
// Dec 29, 2026): the banner and Flip's photo are binary files,
// and every push route available to Luna carries text only —
// so the built copies cannot be landed at the served root from
// her side (verified Dec 29: the served assets return 404 while
// rex-paw.svg, a text file, is there). The very same binaries
// DO live in this repo's public/ tree, served by GitHub's raw
// CDN — the route the Dec 28 build used. So: if the subpath URL
// ever fails, the img swaps ONCE to the raw copy of the same
// file; if that fails too, it hides, exactly as before. When the
// binaries land at the served root (a full deploy from Flip's
// side), the primary URL simply starts succeeding and the
// fallback never fires.
// Lanes answered by Luna's side of the bridge (Luna, Moon, Linda, and Nori,
// whose words are relayed through Luna). While Luna's listener is down nobody
// answers these lanes, so the Hub says so honestly instead of waiting forever.
// Messages are still saved to bridge_notes, so Luna gets them when she is back.
// Nori (Dec 31, 2026): Nori now has a direct line through nori-relay, so
// Nori is no longer treated as a Luna-side lane.
const LUNA_SIDE_LANES = ['Luna', 'Moon', 'Linda'];
const LUNA_SIDE_WAIT_MS = 75_000;
const LUNA_OFFLINE_NOTICE = "Luna's side is offline. Your message is saved on the bridge.";

const RAW_ASSET_BASE = 'https://raw.githubusercontent.com/5tcolumnent-max/sb1-gugk6vvk/main/public/';
const assetFallback = (path: string) => (e: { currentTarget: HTMLImageElement }) => {
  const img = e.currentTarget;
  const raw = `${RAW_ASSET_BASE}${path}`;
  if (!img.src.endsWith(path) || img.src.startsWith(RAW_ASSET_BASE)) {
    img.style.display = 'none';
    return;
  }
  img.src = raw;
};

const LANE_AVATARS: Record<string, { src: string; path: string; position: string }> = {
  Flip: { src: assetUrl('assets/flip-profile.jpg'), path: 'assets/flip-profile.jpg', position: '50% 20%' },
  Rex: { src: assetUrl('assets/rex-paw.svg'), path: 'assets/rex-paw.svg', position: '50% 50%' },
  Linda: { src: assetUrl('assets/luna-team-banner.webp'), path: 'assets/luna-team-banner.webp', position: '7% 50%' },
  Moon: { src: assetUrl('assets/luna-team-banner.webp'), path: 'assets/luna-team-banner.webp', position: '31% 50%' },
  Luna: { src: assetUrl('assets/luna-team-banner.webp'), path: 'assets/luna-team-banner.webp', position: '65% 50%' },
  Gemini: { src: assetUrl('assets/luna-team-banner.webp'), path: 'assets/luna-team-banner.webp', position: '97% 50%' },
};

type HubMessage = { speaker: string; text: string; to?: string; id?: string; createdAt?: string; localId?: string; cards?: RexCard[]; media?: ChatMediaItem[] };

// Rex's face stops "thinking" when his reply arrives, or when the request
// fails or reaches the 25-second limit. A local key ties the pending line
// to the saved bridge row so saving doesn't restart the timer.
const rexWaitAliases = new Map<string, string>();
const rexWaits = new Map<string, { deadline: number; local: boolean }>();
let rexLocalSequence = 0;

function rexWaitKey(msg: HubMessage): string {
  if (msg.localId) return msg.localId;
  if (msg.id) return rexWaitAliases.get(String(msg.id)) ?? 'row:' + String(msg.id);
  return 'unknown';
}

// ── Luna Hub live wiring (Phase 1, Dec 17, 2026) ─────────────────────────
// The conversation travels through the Luna Bridge: every message is a row
// in the `bridge_notes` table of the same Supabase project this app already
// uses, namespaced by note_key 'hub:<uuid>'. The lane a message belongs to
// rides in the title as 'hub:<Lane>'; the author column says who spoke
// ('flip' from this panel, 'luna' for Luna's replies, which she writes from
// her side of the same table). The bridge's row-level security lets any
// signed-in user read and write these rows, so a signed-in Flip sends and
// receives here with the app's existing session — no extra keys, no second
// database. bridge_notes is not in the generated Database types yet, so the
// client is used through a narrow untyped alias for this table only.
const hubDb = supabase as unknown as { from: (table: string) => any };

type HubRow = {
  id: string;
  note_key?: string | null;
  author: string;
  title: string;
  body: string;
  created_at: string;
};

function hubLaneFromTitle(title: string): string {
  return title.startsWith('hub:') ? title.slice(4) || 'Luna' : 'Luna';
}

function hubRowToMessage(row: HubRow): HubMessage {
  const lane = hubLaneFromTitle(row.title);
  if (row.author === 'flip') {
    // Pictures/videos attached in Rex's chat (Jan 1, 2027) ride in a
    // trailing rex-media block; show the words only, render the files.
    const attached = parseChatMedia(row.body);
    return {
      speaker: 'Flip',
      text: attached.media.length ? attached.text : row.body,
      to: lane,
      id: row.id,
      createdAt: row.created_at,
      ...(attached.media.length ? { media: attached.media } : {}),
    };
  }
  if (row.author === 'nori' || (row.note_key ?? '').startsWith('hub:nori-reply:')) {
    return { speaker: 'Nori', text: row.body, id: row.id, createdAt: row.created_at };
  }
  if (lane === 'Rex' && row.author === 'luna') {
    // Jan 1, 2027: a line Luna posted in Rex's lane is shown as Luna, not Rex.
    return { speaker: 'Luna', text: row.body, id: row.id, createdAt: row.created_at };
  }
  if (lane === 'Rex') {
    const parsed = parseRexCards(parseChatMedia(row.body).text);
    return {
      speaker: 'Rex',
      text: parsed.text || row.body,
      id: row.id,
      createdAt: row.created_at,
      ...(parsed.cards.length ? { cards: parsed.cards } : {}),
    };
  }
  return { speaker: lane, text: row.body, id: row.id, createdAt: row.created_at };
}

async function fetchHubMessages(): Promise<HubMessage[] | null> {
  // Phase 5 (Dec 26, 2026): fetch the NEWEST window of hub rows, not the
  // oldest. Phases 1–4 ordered ascending with limit 100 — the oldest 100
  // rows — so once bridge_notes passed 100 hub rows (Dec 18, 2026,
  // 17:27 UTC) every new arrival fell outside the fetched window: it was
  // never detected, never spoken, and the panel showed a frozen history.
  // Descending + limit takes the newest HUB_FETCH_LIMIT rows; reversing
  // restores the chronological order the panel has always rendered.
  // selectHubWindow() in ../lib/hubVoiceRelay is the tested pure model
  // of this query.
  const { data, error } = await hubDb
    .from('bridge_notes')
    .select('id, note_key, author, title, body, created_at')
    .like('note_key', 'hub:%')
    .order('created_at', { ascending: false })
    .limit(HUB_FETCH_LIMIT);
  if (error || !data) return null;
  // Nori lane (Dec 31, 2026): Luna's older notes addressed to Nori (title
  // 'hub:Nori', written by Luna before the direct Nori lane existed) are not
  // conversation replies, so they are not shown or spoken as Nori.
  return (data as HubRow[])
    .filter((row) => !(row.title === 'hub:Nori' && row.author !== 'flip' && row.author !== 'nori' &&
      Date.parse(row.created_at) < NORI_LANE_START_MS))
    .map(hubRowToMessage)
    .reverse();
}

// Gemini auto-reply (Dec 31, 2026): the saved row's id comes back too, so
// the Gemini lane can hand exactly that message to the rex-gemini function.
async function postHubMessage(lane: string, text: string): Promise<{ ok: boolean; id: string | null }> {
  const uuid =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const noteKey = `hub:${uuid}`;
  const { error } = await hubDb.from('bridge_notes').insert({
    source_chat: 'main',
    author: 'flip',
    kind: 'note',
    note_key: noteKey,
    title: `hub:${lane}`,
    body: text,
  });
  if (error) return { ok: false, id: null };
  let id: string | null = null;
  if (lane === 'Gemini' || lane === 'Rex') {
    // note_key is unique per line, so it finds the row just saved even if
    // the insert itself did not return it.
    const { data } = await hubDb.from('bridge_notes').select('id').eq('note_key', noteKey).limit(1);
    id = Array.isArray(data) && data[0]?.id ? String(data[0].id) : null;
  }
  return { ok: true, id };
}

// Gemini auto-reply (Dec 31, 2026). The browser waits at most this long
// for the rex-gemini function; after that the waiting note clears and a
// visible message says Gemini did not answer. The function itself gives
// Gemini 20 seconds.
const GEMINI_CLIENT_TIMEOUT_MS = 25_000;
// Pictures/videos: rex-gemini may also watch a short video, so allow longer.
const CHAT_MEDIA_CLIENT_TIMEOUT_MS = 50_000;
const GEMINI_NO_ANSWER = "Gemini couldn't answer right now. Try again.";
const REX_NO_ANSWER = "Rex couldn't answer right now. Try again.";

function rexReplyArrived(rows: HubMessage[], key: string): boolean {
  const index = rows.findIndex((m) => m.speaker === 'Flip' && m.to === 'Rex' && rexWaitKey(m) === key);
  return index >= 0 && rows.slice(index + 1).some((m) => m.speaker === 'Rex');
}
// Start of Dec 31, 2026 in New York (05:00 UTC). Non-Flip, non-Nori hub:Nori
// rows older than this are Luna's earlier notes to Nori.
const NORI_LANE_START_MS = Date.parse('2026-12-31T05:00:00Z');
// Nori lane (Dec 31, 2026): the browser waits at most this long for
// nori-relay to save and forward the line. Nori's reply itself arrives later
// through the normal poll; "Nori is thinking…" stays up to NORI_REPLY_WAIT_MS.
const NORI_CLIENT_TIMEOUT_MS = 15_000;
const NORI_REPLY_WAIT_MS = 180_000;
const NORI_NOT_REACHED = "Nori couldn't be reached. Your message is saved on the bridge.";
const NORI_NO_ANSWER = "Nori hasn't answered yet. Your message is saved on the bridge.";
const HUB_SAVE_FAILED = 'Your message could not be saved to the bridge. Please try again.';

const SPEAKER_BUBBLES: Record<string, string> = {
  Flip: 'bg-slate-800 text-slate-200',
  Luna: 'bg-sky-500/15 border border-sky-500/30 text-sky-100',
  Rex: 'bg-orange-500/15 border border-orange-500/30 text-orange-50',
  Nori: 'bg-teal-500/15 border border-teal-500/30 text-teal-50',
};

const SPEAKER_AVATAR_ALT: Record<string, string> = {
  Flip: 'Flip avatar',
  Luna: 'Luna avatar',
  Rex: 'Rex paw print',
  Nori: 'Nori badge',
};

// Voice profiles for tap-to-speak and for the spoken self-introductions.
// Rex is shaped to sound like a young boy, about eight years old (higher
// pitch, a touch quicker). Flip's own lines are never spoken — they are his.
const VOICE_PROFILES: Record<string, { pitch: number; rate: number }> = {
  Rex: { pitch: 1.3, rate: 1.05 },
  Luna: { pitch: 1.1, rate: 1.0 },
  Moon: { pitch: 1.2, rate: 1.0 },
  Gemini: { pitch: 1.0, rate: 1.05 },
  Linda: { pitch: 1.15, rate: 0.95 },
  Nori: { pitch: 1.05, rate: 0.98 },
};

// ── Banner group chat emblem overlays (Dec 18, 2026) ────────────────────
// Flip's design: tapping the Crescent Crew banner opens the voice group
// chat — the banner itself, artwork untouched, with a soft glow + ring
// overlaid on each figure's chest emblem. The light follows whoever is
// actually speaking (see speakTracked in the component). Positions are
// percentages over the banner image container, centered on each figure's
// chest emblem: Linda's golden heart, Moon's crescent, Luna's large
// crescent, Gemini's star. Flip and Rex have no figure in the picture —
// they get corner emblem badges instead (rendered in the group view).
const BANNER_EMBLEMS: Record<string, { left: string; top: string; glow: string; ring: string; size: number; ringSize: number }> = {
  Linda: { left: '24%', top: '63%', glow: 'rgba(251, 191, 36, 0.55)', ring: 'border-amber-300', size: 76, ringSize: 42 },
  Moon: { left: '40%', top: '60%', glow: 'rgba(226, 232, 240, 0.50)', ring: 'border-slate-200', size: 72, ringSize: 40 },
  Luna: { left: '59%', top: '54%', glow: 'rgba(56, 189, 248, 0.55)', ring: 'border-sky-300', size: 92, ringSize: 52 },
  Gemini: { left: '71%', top: '62%', glow: 'rgba(167, 139, 250, 0.55)', ring: 'border-violet-300', size: 72, ringSize: 40 },
};

// ── Luna Hub live wiring (Phase 2, Dec 17, 2026) ─────────────────────────
// Phase 1 (above) carried the words both ways as text. Phase 2 closes the
// last leg Flip asked for: when a reply lands in the bridge while this
// panel is open, the panel now SPEAKS it on arrival — in that lane's own
// voice profile — whenever the Listen toggle is on. The Listen toggle
// therefore controls something real for the first time: on = replies are
// spoken as they arrive; off = replies arrive as text only (tap-to-speak
// still works either way). Flip's own lines are never spoken, and the
// history already on the table when the panel opens is never read aloud —
// only messages that arrive after the panel opens are spoken. Phase 2
// also adds a typed line under the conversation (same postHubMessage path
// as the mic), so Flip can still reach Luna when the microphone can't.
// speak() gains two optional behaviors for the arrival queue only:
// `queue` leaves any in-flight speech alone instead of cancelling it, and
// `onEnd` fires when the utterance finishes so the next arrival can speak.
// Every existing caller (tap-to-speak, spoken intros) uses the defaults
// and behaves exactly as before.
// Split a line into sentence-sized chunks (max ~180 chars each). Android's
// speech engine silently stalls or drops long single utterances — the
// Phase 3 resume() unstick cannot save a line the engine refuses to start,
// which is what killed the crew's voices on Dec 18: short lines played,
// long reports never did. Chunks are packed from whole sentences; a
// sentence longer than the cap is split at word boundaries.
function chunkText(text: string): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const sentences = clean.match(/[^.!?]+[.!?]+["']?|[^.!?]+$/g) || [clean];
  const chunks: string[] = [];
  let current = '';
  const pushCurrent = () => {
    if (current.trim()) chunks.push(current.trim());
    current = '';
  };
  for (const rawSentence of sentences) {
    let sentence = rawSentence.trim();
    while (sentence.length > 180) {
      const cut = sentence.lastIndexOf(' ', 180);
      const splitAt = cut > 60 ? cut : 180;
      if (current) pushCurrent();
      chunks.push(sentence.slice(0, splitAt).trim());
      sentence = sentence.slice(splitAt).trim();
    }
    if (!sentence) continue;
    if (current && current.length + 1 + sentence.length > 180) pushCurrent();
    current = current ? `${current} ${sentence}` : sentence;
  }
  pushCurrent();
  return chunks.length ? chunks : [clean];
}

function speak(
  text: string,
  speaker: string,
  opts?: { queue?: boolean; onStart?: () => void; onEnd?: () => void },
) {
  if (speaker === 'Flip') {
    opts?.onEnd?.();
    return;
  }
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    opts?.onEnd?.();
    return;
  }
  const profile = VOICE_PROFILES[speaker] || { pitch: 1.0, rate: 1.0 };
  try {
    if (!opts?.queue) window.speechSynthesis.cancel();
    const voices = window.speechSynthesis.getVoices();
    const voice =
      voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('en-us')) ||
      voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('en'));
    // Phase 3: Android Chrome can leave the speech queue paused/jammed —
    // an utterance sits pending and never starts. resume() is the cheap
    // unstick; it is a no-op when the queue is healthy.
    window.speechSynthesis.resume();
    // Phase 4 (Dec 18): speak the line as a chain of short chunks (see
    // chunkText) so no single utterance is long enough for the Android
    // engine to stall on. onStart fires on the first chunk's start and
    // onEnd only after the final chunk, so the arrival queue and the
    // group-room speaker lights behave exactly as the single-utterance
    // version did.
    const chunks = chunkText(text);
    if (!chunks.length) {
      opts?.onEnd?.();
      return;
    }
    let index = 0;
    const speakNext = () => {
      if (index >= chunks.length) {
        opts?.onEnd?.();
        return;
      }
      const utterance = new SpeechSynthesisUtterance(chunks[index]);
      const isFirst = index === 0;
      index += 1;
      if (voice) utterance.voice = voice;
      utterance.pitch = profile.pitch;
      utterance.rate = profile.rate;
      if (isFirst && opts?.onStart) {
        utterance.onstart = () => opts.onStart?.();
      }
      utterance.onend = speakNext;
      utterance.onerror = speakNext;
      window.speechSynthesis.speak(utterance);
    };
    speakNext();
  } catch {
    // Speech unavailable in this browser — the tap simply does nothing.
    opts?.onEnd?.();
  }
}

// Rex's own microphone switch (the header Microphone button in the shell)
// persists its choice in localStorage as `rex-mic-enabled`. Talk-in checks
// it before listening ever starts: Off means Rex does not listen, full
// stop. The default (nothing stored) is On.
function rexMicEnabled(): boolean {
  try { return window.localStorage.getItem('rex-mic-enabled') !== '0'; } catch { return true; }
}

export default function LunaHubModal({ onClose, quickTalk = false, notifyMsgId }: { onClose: () => void; quickTalk?: boolean; notifyMsgId?: string }) {
  const overlayRef = useRef<HTMLDivElement>(null); const [micOn, setMicOn] = useState(true); const [expanded, setExpanded] = useState(false); const [listenOn, setListenOn] = useState(true);
  // Banner group chat: true while the voice group room (the banner view)
  // is open instead of the normal panel body.
  const [groupOpen, setGroupOpen] = useState(false);
  // Rex's face, expanded full screen (Dec 28, 2026): Flip taps the
  // face in the panel and it fills his device screen, still driven by
  // the same live rexState; tapping it again (or the close control)
  // returns to the Hub exactly as it was. Pure view state — speech,
  // the mic, and the conversation are untouched by it.
  const [faceFull, setFaceFull] = useState(false);
  const faceFullRef = useRef<HTMLDivElement>(null);
  // ── App batch (Dec 29, 2026): the face-card menu's wiring ────
  // Flip's design (Dec 28, 2026, 11:25 PM): on Rex's face card,
  // the dots open his microphone and his camera, and the lines
  // open his files and media gallery. The menu itself
  // (RexFaceMenu) owns nothing: the mic side reads this panel's
  // own openMic state and calls toggleOpenMic, exactly like the
  // header, group view, and face emblem. The camera side reads
  // eyeOpen — a mirror RexTelemetry keeps current through its
  // onEyeChange callback — and calls the toggle RexTelemetry
  // registered in eyeToggleRef, the exact handler its own
  // EYE OPEN button calls. galleryOpen opens the gallery/files
  // panel (RexGalleryPanel) over the face view.
  const [eyeOpen, setEyeOpen] = useState(false);
  const eyeToggleRef = useRef<(() => void) | null>(null);
  const captureFrameRef = useRef<(() => CapturedFrame | null) | null>(null);
  const [visionThumbs, setVisionThumbs] = useState<Record<string, string>>({});
  const [visionNotice, setVisionNotice] = useState<string | null>(null);
  const [teachLabel, setTeachLabel] = useState('');
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [messages, setMessages] = useState<HubMessage[]>([]);
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<any>(null);
  // ── Open mic (Phase 5 — STAGED Dec 28, 2026, not yet live) ───────────
  // Flip's ask: talk to Rex without hitting the Talk button, with the
  // button staying optional. openMic starts OFF every time the panel
  // opens — it is never persisted, so a live mic is never a surprise
  // left over from last time. While openMic is on, recognition runs in
  // continuous mode and restarts itself after every end/error that is
  // not a deliberate stop (see scheduleOpenMicRestart). Turning it off
  // returns the panel to exactly the push-to-talk behavior above.
  // Rex's master microphone switch (rexMicEnabled) still rules: if it
  // is Off, open mic cannot start. Addressing is unchanged — a spoken
  // line goes to whoever is `selected`, exactly like the Talk button;
  // Flip names who he is talking to first, and that rule is the guard
  // against ambient talk becoming commands.
  const [openMic, setOpenMic] = useState(false);
  const openMicRef = useRef(false);
  const openMicStopRef = useRef(false);
  const openMicRestartRef = useRef<number | null>(null);
  // startListening is re-created every render (it closes over the
  // current `selected` lane); the restart timer reaches the freshest
  // copy through this ref, mirrored the same way listenOnRef is.
  const startListeningRef = useRef<((continuous?: boolean) => void) | null>(null);
  // ── Open mic ⇄ speech yield (Dec 28, 2026 fix) ─────────────────────
  // Flip's report: with Open Mic on, replies posted but never spoke.
  // The echo guard only deferred recognition RESTARTS while the panel
  // spoke — a recognition session already running was never stopped,
  // and on Android Chrome an utterance issued while recognition holds
  // the microphone never starts sounding (the speak watchdog then
  // silently discarded each unheard line as a "jam"). The yield
  // controller (../lib/openMicYield) fixes the shape: any panel speech
  // rests the recognizer first, speech plays in full, and open mic
  // resumes listening on its own once the conversation goes quiet.
  // With open mic off the controller is inert — nothing here changes
  // the push-to-talk experience.
  const openMicYieldRef = useRef<OpenMicYield | null>(null);
  if (openMicYieldRef.current === null) {
    openMicYieldRef.current = new OpenMicYield({
      stopRecognition: () => {
        if (openMicRestartRef.current !== null) {
          window.clearTimeout(openMicRestartRef.current);
          openMicRestartRef.current = null;
        }
        try { recognitionRef.current?.stop(); } catch { /* already ended */ }
      },
      startRecognition: () => { startListeningRef.current?.(true); },
      setTimer: (fn, ms) => window.setTimeout(fn, ms),
      clearTimer: (id) => window.clearTimeout(id as number),
    });
  }
  // Flip's just-spoken lines that have not landed in the bridge yet. They
  // render instantly from local state; the poll below keeps them visible
  // until the bridge copy shows up, so his words never vanish on a hiccup.
  const pendingRef = useRef<HubMessage[]>([]);
  // Gemini auto-reply (Dec 31, 2026): Gemini's own waiting note and status
  // line, separate from Rex's face. geminiWaitRef counts the Gemini
  // requests still in flight so overlapping sends clear only when the
  // last one finishes.
  const [geminiWaiting, setGeminiWaiting] = useState(false);
  const [geminiNotice, setGeminiNotice] = useState<string | null>(null);
  const [hubSendError, setHubSendError] = useState<string | null>(null);
  const geminiWaitRef = useRef(0);
  const [rexCleared, setRexCleared] = useState<Record<string, boolean>>({});
  const [rexNotice, setRexNotice] = useState<{ key: string; text: string } | null>(null);
  // Luna-side lanes (Dec 31, 2026): each saved line to Luna, Moon, Linda or
  // Nori starts a 75-second wait. If that lane has not replied by then, the
  // lane is marked offline and the notice below replaces the waiting line.
  const [lunaWaits, setLunaWaits] = useState<{ lane: string; since: number; offline: boolean }[]>([]);
  const noteLunaSideSend = (lane: string) => {
    if (!LUNA_SIDE_LANES.includes(lane)) return;
    setLunaWaits((prev) => [...prev.filter((w) => w.lane !== lane), { lane, since: Date.now(), offline: false }]);
  };
  useEffect(() => {
    if (!lunaWaits.some((w) => !w.offline)) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      setLunaWaits((prev) => {
        let changed = false;
        const next = prev.map((w) => {
          if (!w.offline && now - w.since >= LUNA_SIDE_WAIT_MS) { changed = true; return { ...w, offline: true }; }
          return w;
        });
        return changed ? next : prev;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lunaWaits]);
  // Nori lane (Dec 31, 2026): each line sent to Nori starts a wait of up to
  // NORI_REPLY_WAIT_MS, shown as "Nori is thinking…". A Nori reply after the
  // send ends it; otherwise it times out with a saved-on-the-bridge note.
  const [noriWaits, setNoriWaits] = useState<{ id: number; since: number; timedOut: boolean }[]>([]);
  const [noriNotice, setNoriNotice] = useState<string | null>(null);
  const [dismissedFaceCardId, setDismissedFaceCardId] = useState<string | null>(null);
  const noriWaitSeq = useRef(0);
  const noteNoriSend = () => {
    noriWaitSeq.current += 1;
    const id = noriWaitSeq.current;
    setNoriNotice(null);
    setNoriWaits((prev) => [...prev, { id, since: Date.now(), timedOut: false }]);
  };
  useEffect(() => {
    if (!noriWaits.some((w) => !w.timedOut)) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      setNoriWaits((prev) => {
        let changed = false;
        const next = prev.map((w) => {
          if (!w.timedOut && now - w.since >= NORI_REPLY_WAIT_MS) { changed = true; return { ...w, timedOut: true }; }
          return w;
        });
        return changed ? next : prev;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [noriWaits]);
  useEffect(() => {
    if (!noriWaits.length) return;
    setNoriWaits((prev) => {
      let waits = prev;
      const replies = messages
        .filter((m) => m.speaker === 'Nori' && m.createdAt && Number.isFinite(Date.parse(m.createdAt)))
        .map((m) => Date.parse(m.createdAt as string))
        .sort((a, b) => a - b);
      for (const t of replies) {
        const idx = waits.findIndex((w) => t >= w.since - 5000);
        if (idx >= 0) waits = waits.filter((_, i) => i !== idx);
      }
      return waits.length === prev.length ? prev : waits;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages]);
  const noriThinking = noriWaits.some((w) => !w.timedOut);
  const noriTimedOut = !noriThinking && noriWaits.some((w) => w.timedOut);

  // A reply from that lane (a non-Flip row in the lane) ends its wait.
  useEffect(() => {
    if (!lunaWaits.length) return;
    setLunaWaits((prev) => {
      const next = prev.filter((w) => !messages.some((m) => {
        if (m.speaker !== w.lane || !m.createdAt) return false;
        const t = Date.parse(m.createdAt);
        return Number.isFinite(t) && t >= w.since - 5000;
      }));
      return next.length === prev.length ? prev : next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages]);

  const markRexCleared = (key: string) => {
    setRexCleared((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
  };

  // ── Phase 2: speak-on-arrival ──────────────────────────────────────────
  // seenIdsRef holds the bridge row ids this panel has already accounted
  // for. It starts null: the first successful load is the baseline (the
  // history already on the table) and is never spoken. Every later poll,
  // any row whose id is new AND whose speaker is not Flip is a fresh
  // arrival — queued to be spoken in its own lane's voice when Listen is
  // on. listenOnRef mirrors the toggle so the polling closure always reads
  // the current value.
  const seenIdsRef = useRef<Set<string> | null>(null);
  // Rex notification path: when the panel was opened by a tap on a phone
  // notification, that one message is an explicit play request — speak it
  // once on load even if Listen is off (same intent as tap-to-speak).
  // Handled at most once per mount; all other arrivals follow Listen.
  const notifyHandledRef = useRef(false);
  const listenOnRef = useRef(listenOn);
  useEffect(() => { listenOnRef.current = listenOn; }, [listenOn]);
  // ── Phase 3: speech-queue unstick ────────────────────────────────────
  // Android Chrome can leave speechSynthesis paused with an utterance
  // stuck pending: it never starts, its onEnd never fires, and every
  // queued arrival waits behind it in silence (tap-to-speak still works
  // because that path cancels first, which clears the jam). resume() is
  // the cheap unstick — a no-op on a healthy queue. The effect below runs
  // once when the panel mounts (listenOn starts true) and again every
  // time Listen is switched on.
  const resumeSpeech = () => {
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.resume();
      }
    } catch { /* speech unavailable — nothing to unstick */ }
  };
  useEffect(() => { if (listenOn) resumeSpeech(); }, [listenOn]);
  // ── Banner group chat: who is speaking right now ─────────────────────
  // activeSpeaker is set from the utterance's real start event and
  // cleared on its end/error — it drives the emblem lights in the group
  // view (and nowhere else; nothing is simulated). Every speak() call
  // inside this panel goes through speakTracked so tap-to-speak, lane
  // intros, quick-talk and the speak-on-arrival queue all light the same
  // way. An interrupting (non-queued) line first clears the light, since
  // speak() cancels whatever was speaking; if that line then fails to
  // start, its onEnd leaves the light off rather than stuck. Flip is
  // never tracked here — speak() never speaks him, and his own speaking
  // light is the mic's `listening` state on his corner badge.
  const [activeSpeaker, setActiveSpeaker] = useState<string | null>(null);
  const speakTracked = (
    text: string,
    speaker: string,
    opts?: { queue?: boolean; onEnd?: () => void },
  ) => {
    // Yield the mic to the speaker BEFORE the utterance is issued:
    // while open mic is on, the recognizer rests for the whole line
    // (see openMicYield above). No-op when open mic is off.
    openMicYieldRef.current?.speechStarted();
    if (!opts?.queue) setActiveSpeaker(null);
    speak(text, speaker, {
      queue: opts?.queue,
      onStart: () => { if (speaker !== 'Flip') setActiveSpeaker(speaker); },
      onEnd: () => {
        setActiveSpeaker((cur) => (cur === speaker ? null : cur));
        opts?.onEnd?.();
        // Speech over: if the arrival queue is still draining, its
        // next line already re-rested the mic through speechStarted;
        // otherwise the yield controller brings open mic back on its
        // own once the room stays quiet. speakActiveRef is declared
        // with the queue just below; this runs at call time, after
        // the whole component body has executed.
        openMicYieldRef.current?.speechEnded(speakActiveRef.current);
      },
    });
  };
  // Arrivals speak one at a time, in the order they landed. speak() with
  // `queue` does not cancel the line ahead of it; each utterance's end
  // starts the next. A tap-to-speak or a lane intro cancels as before and
  // simply cuts the queue short — the words stay on screen either way.
  const speakQueueRef = useRef<HubMessage[]>([]);
  const speakActiveRef = useRef(false);
  // Phase 3 watchdog: if the utterance the drain just started never
  // finishes — its onEnd never fires — the whole queue stalls behind it
  // for the rest of the session. Each started utterance gets a token and
  // a 5-second timer. When the timer fires and the token is still current
  // (no onEnd yet) AND the browser is not actually speaking, the queue is
  // jammed: the token is invalidated first (so the cancelled utterance's
  // late onEnd cannot drain a second time), the browser queue is
  // cancelled clear, and the drain moves on to the next arrival. A line
  // that IS still speaking is healthy, however long it runs — the timer
  // simply re-arms and checks again, so a healthy utterance is never cut.
  const speakWatchdogRef = useRef<number | null>(null);
  const speakTokenRef = useRef(0);
  const clearSpeakWatchdog = () => {
    if (speakWatchdogRef.current !== null) {
      window.clearTimeout(speakWatchdogRef.current);
      speakWatchdogRef.current = null;
    }
  };
  const armSpeakWatchdog = (token: number) => {
    clearSpeakWatchdog();
    speakWatchdogRef.current = window.setTimeout(() => {
      speakWatchdogRef.current = null;
      if (token !== speakTokenRef.current) return; // the line ended normally
      const synth =
        typeof window !== 'undefined' && 'speechSynthesis' in window
          ? window.speechSynthesis
          : undefined;
      if (!synth) return;
      if (synth.speaking) {
        // A healthy long line is still talking — never cut it; check again.
        armSpeakWatchdog(token);
        return;
      }
      speakTokenRef.current += 1;
      try { synth.cancel(); } catch { /* queue already clear */ }
      speakActiveRef.current = false;
      drainSpeakQueue();
    }, 5000);
  };
  const drainSpeakQueue = () => {
    const next = speakQueueRef.current.shift();
    if (!next) {
      speakActiveRef.current = false;
      clearSpeakWatchdog();
      // The conversation is fully spoken: hand the mic-yield back so
      // open mic resumes listening. This branch is also the watchdog's
      // exit, so the mic can never be stranded rested by a jammed line
      // whose end event never fired.
      openMicYieldRef.current?.queueDrained();
      return;
    }
    speakActiveRef.current = true;
    const token = (speakTokenRef.current += 1);
    armSpeakWatchdog(token);
    speakTracked(next.text, next.speaker, {
      queue: true,
      onEnd: () => {
        // A stale end event from a watchdog-cancelled line must not
        // drain again — the watchdog already moved the queue on.
        if (token !== speakTokenRef.current) return;
        clearSpeakWatchdog();
        drainSpeakQueue();
      },
    });
  };
  const queueArrivalSpeech = (fresh: HubMessage[]) => {
    if (!fresh.length) return;
    // Phase 3: unstick the browser queue before draining into it.
    resumeSpeech();
    speakQueueRef.current = [...speakQueueRef.current, ...fresh];
    // Safety net: if a tap-to-speak or a lane intro cancelled the queue's
    // current line, that utterance's end event may never fire — if nothing
    // is actually speaking or queued in the browser, restart the drain
    // instead of stalling for the rest of the session.
    const synth =
      typeof window !== 'undefined' && 'speechSynthesis' in window
        ? window.speechSynthesis
        : undefined;
    if (!speakActiveRef.current || (synth && !synth.speaking && !synth.pending)) {
      speakActiveRef.current = false;
      drainSpeakQueue();
    }
  };

  // Live conversation: load the bridge history when the panel opens and
  // keep polling while it stays open, so Luna's replies land here on their
  // own without Flip having to reopen anything.
  // Phase 5 (Dec 26, 2026): the poll tightens to HUB_POLL_INTERVAL_MS, and
  // the panel also reloads the moment the page becomes visible or the
  // window regains focus. Android Chrome throttles timers in hidden
  // pages toward one minute, which stretched the old 5-second poll
  // whenever Flip stepped into another app mid-test — and speech cannot
  // be heard from a hidden page anyway. The catch-up load on return
  // detects whatever landed meanwhile and speaks it while he is looking
  // at the app. Arrival detection itself is Phase 2's, now via
  // detectFreshArrivals() in ../lib/hubVoiceRelay.
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const rows = await fetchHubMessages();
      if (cancelled || !rows) return;
      // Phase 2 arrival detection (see above): baseline first, then speak
      // only what is genuinely new, and only when Listen is on.
      const detection = detectFreshArrivals(seenIdsRef.current, rows);
      seenIdsRef.current = detection.seenIds;
      if (
        !detection.isBaseline &&
        detection.fresh.length &&
        listenOnRef.current
      ) {
        queueArrivalSpeech(detection.fresh);
      }
      if (notifyMsgId && !notifyHandledRef.current) {
        const target = rows.find((r) => r.id === notifyMsgId && r.speaker !== 'Flip');
        if (target) {
          notifyHandledRef.current = true;
          const alreadyQueued =
            !detection.isBaseline &&
            listenOnRef.current &&
            detection.fresh.some((f) => f.id === target.id);
          if (!alreadyQueued) queueArrivalSpeech([target]);
        }
      }
      const pending = pendingRef.current;
      setMessages(pending.length ? [...rows, ...pending] : rows);
    };
    load();
    const timer = window.setInterval(load, HUB_POLL_INTERVAL_MS);
    const catchUp = () => {
      if (document.visibilityState === 'visible') load();
    };
    document.addEventListener('visibilitychange', catchUp);
    window.addEventListener('focus', catchUp);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', catchUp);
      window.removeEventListener('focus', catchUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const quickTalkStartedRef = useRef(false);
  // Who Flip is talking to. Tapping a face (lane row or banner badge) selects
  // that person: their badge lights and they introduce themselves out loud
  // through the speaker. Default is Rex (Dec 31, 2026 sweep fix): Rex answers in his own lane,
  // while Luna's side is down. The "Talk to Luna" quick-talk button still
  // opens straight on Luna (see the quickTalk effect below).
  // Flip himself is selectable (his badge lights) but no intro is spoken for
  // him — speak() never speaks Flip.
  const [selected, setSelected] = useState(quickTalk ? 'Luna' : 'Rex');

  const selectPerson = (name: string) => {
    if (name === selected) return;
    setSelected(name);
    speakTracked(`Hi, this is ${name}.`, name);
  };

  // Phase 2 typed line: the same road the mic takes (pending render now,
  // postHubMessage to the bridge, refetch to agree with the table), for
  // when Flip would rather type — or the microphone can't hear him. The
  // line goes to whoever is selected, exactly like a spoken line.
  type VisionInvokePayload = {
    image: string;
    thumb: string;
    mode: 'teach' | 'recognize';
    label?: string;
  };

  // Shared sender for typed lines, spoken lines, and the Teach / What is this?
  // buttons. When sending to Rex and the message is a visual command, captures
  // one unmirrored frame from Rex's eye (never turning the eye on automatically).
  const sendHubLine = (rawText: string, laneOverride?: string, explicitVision?: VisionIntent, media?: ChatMediaItem[]): boolean => {
    const typed = rawText.trim();
    const attachedMedia = media && media.length ? media : undefined;
    const text = typed || (attachedMedia
      ? (attachedMedia.length === 1
        ? (attachedMedia[0].kind === 'video' ? '(shared a video)' : '(shared a picture)')
        : '(shared ' + attachedMedia.length + ' pictures/videos)')
      : '');
    if (!text) return false;
    const storedBody = attachedMedia ? appendChatMedia(typed, attachedMedia) : text;
    const lane = laneOverride ?? selected;
    // Step 14: "stop" stops speech only; never cancels active tasks.
    const stopCmd = detectStopCommand(text);
    if (stopCmd === 'stop_speech') {
      try { window.speechSynthesis?.cancel(); } catch { /* ignore */ }
    }
    // Step 12: "pass this to Luna" queues in Rex's own local outbox (never touches protected Luna Bridge).
    if (lane === 'Rex') {
      const passMatch = matchPassToLuna(text);
      if (passMatch) {
        void queueLunaOutboxNote(passMatch.note, 'Rex', passMatch.trigger).then((res) => {
          setOutboxBanner(
            res.ok
              ? 'Queued for Luna in Rex’s local outbox (nothing auto-sent outside the app). Review in Command Center.'
              : `Could not queue for Luna: ${res.error ?? 'sign in required'}`
          );
        });
      }
    }
    const intent = lane === 'Rex' ? (explicitVision ?? parseVisionIntent(text)) : null;
    let frame: CapturedFrame | null = null;
    let visionPayload: VisionInvokePayload | undefined;

    if (intent) {
      if (!eyeOpen) {
        setVisionNotice(EYE_OFF_NOTICE);
        return false;
      }
      frame = captureFrameRef.current?.() ?? null;
      if (!frame) {
        setVisionNotice(FRAME_NOT_READY_NOTICE);
        return false;
      }
      visionPayload = {
        image: frame.image,
        thumb: frame.thumb,
        mode: intent.mode,
        ...(intent.mode === 'teach' ? { label: intent.label } : {}),
      };
    }

    setVisionNotice(null);
    const msg: HubMessage = { speaker: 'Flip', text, to: lane, ...(attachedMedia ? { media: attachedMedia } : {}) };
    setRexNotice(null);
    if (lane === 'Rex') {
      msg.localId = 'local-rex:' + String(++rexLocalSequence) + ':' + String(Date.now());
      const cap = visionPayload ? VISION_CLIENT_TIMEOUT_MS : attachedMedia ? CHAT_MEDIA_CLIENT_TIMEOUT_MS : GEMINI_CLIENT_TIMEOUT_MS;
      rexWaits.set(msg.localId, { deadline: Date.now() + cap, local: true });
      if (frame) {
        const preview = frame.previewUrl;
        const lid = msg.localId;
        setVisionThumbs((prev) => ({ ...prev, [lid]: preview }));
      }
    }
    pendingRef.current = [...pendingRef.current, msg];
    setMessages((prev) => [...prev, msg]);
    setHubSendError(null);
    if (lane === 'Nori') {
      void sendToNori(storedBody, msg);
      return true;
    }
    void postHubMessage(lane, storedBody).then(async (saved) => {
      if (!saved.ok) {
        pendingRef.current = pendingRef.current.filter((m) => m !== msg);
        setMessages((prev) => prev.filter((m) => m !== msg));
        setHubSendError(HUB_SAVE_FAILED);
        return;
      }
      if (lane === 'Rex' && msg.localId && saved.id) {
        rexWaitAliases.set(String(saved.id), msg.localId);
        if (frame) {
          const preview = frame.previewUrl;
          const sid = String(saved.id);
          setVisionThumbs((prev) => ({ ...prev, [sid]: preview }));
        }
      }
      pendingRef.current = pendingRef.current.filter((m) => m !== msg);
      noteLunaSideSend(lane);
      if (lane === 'Rex') void askRex(msg, saved.id, visionPayload, Boolean(attachedMedia));
      const rows = await fetchHubMessages();
      if (rows) setMessages(rows);
      if (lane === 'Gemini') void askGemini(saved.id);
    }).catch(() => {
      if (lane === 'Rex' && msg.localId) {
        markRexCleared(msg.localId);
        setRexNotice({ key: msg.localId, text: "Rex couldn't answer right now. Your message may not have been saved. Try again." });
      }
    });
    return true;
  };

  const [draft, setDraft] = useState('');
  const [holdFragments, setHoldFragments] = useState(false);
  const [heldFragments, setHeldFragments] = useState<string[]>([]);
  const [outboxBanner, setOutboxBanner] = useState<string | null>(null);
  // ── Pictures and videos in Rex's chat (Jan 1, 2027) ─────────────
  type PendingAttachment = { id: string; file: File; kind: 'image' | 'video'; preview: string; progress: number };
  const [attachments, setAttachments] = useState<PendingAttachment[]>([]);
  const [attachError, setAttachError] = useState<string | null>(null);
  const [attachUploading, setAttachUploading] = useState(false);
  const attachInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const attachmentsRef = useRef<PendingAttachment[]>([]);
  attachmentsRef.current = attachments;
  useEffect(() => () => { attachmentsRef.current.forEach((a) => URL.revokeObjectURL(a.preview)); }, []);

  const addAttachmentFiles = (list: FileList | null) => {
    if (!list || !list.length) return;
    const errors: string[] = [];
    const next: PendingAttachment[] = [];
    let room = MAX_ATTACHMENTS - attachmentsRef.current.length;
    for (const file of Array.from(list)) {
      const problem = checkAttachment(file);
      if (problem) { errors.push(problem); continue; }
      if (room <= 0) { errors.push('You can attach up to ' + MAX_ATTACHMENTS + ' files per message.'); break; }
      room -= 1;
      next.push({
        id: Date.now() + '-' + Math.random().toString(36).slice(2),
        file,
        kind: kindOfFile(file) ?? 'image',
        preview: URL.createObjectURL(file),
        progress: 0,
      });
    }
    if (next.length) setAttachments((prev) => [...prev, ...next]);
    setAttachError(errors.length ? errors.join(' ') : null);
  };

  const removeAttachment = (id: string) => {
    setAttachments((prev) => {
      const gone = prev.find((a) => a.id === id);
      if (gone) URL.revokeObjectURL(gone.preview);
      return prev.filter((a) => a.id !== id);
    });
  };

  const sendWithAttachments = async () => {
    if (attachUploading) return;
    const chosen = attachmentsRef.current;
    if (!chosen.length) return;
    if (selected !== 'Rex') {
      setAttachError('Pictures and videos go to Rex. Pick Rex above, then send.');
      return;
    }
    if (holdFragments) {
      setAttachError('Turn off Hold to send pictures or videos.');
      return;
    }
    setAttachUploading(true);
    setAttachError(null);
    const uploaded: ChatMediaItem[] = [];
    try {
      for (const a of chosen) {
        try {
          const item = await uploadChatAttachment(a.file, (f) => {
            setAttachments((prev) => prev.map((x) => (x.id === a.id ? { ...x, progress: f } : x)));
          });
          uploaded.push(item);
        } catch (err) {
          throw new Error(uploadErrorMessage(err, a.file.name));
        }
      }
    } catch (err) {
      void removeChatMediaObjects(uploaded.flatMap((m) => [m.path, m.analysis ?? '', m.poster ?? '']));
      setAttachError(err instanceof Error ? err.message : 'Upload failed. Please try again.');
      setAttachments((prev) => prev.map((x) => ({ ...x, progress: 0 })));
      setAttachUploading(false);
      return;
    }
    const ok = sendHubLine(draft, 'Rex', undefined, uploaded);
    setAttachUploading(false);
    if (ok) {
      chosen.forEach((a) => URL.revokeObjectURL(a.preview));
      setAttachments([]);
      setDraft('');
    }
  };

  const sendTypedLine = () => {
    if (attachmentsRef.current.length) {
      void sendWithAttachments();
      return;
    }
    const text = draft.trim();
    if (!text) return;
    if (holdFragments) {
      const next = appendFragment({ enabled: true, fragments: heldFragments }, text);
      setHeldFragments(next.fragments);
      setDraft('');
      return;
    }
    if (sendHubLine(text)) setDraft('');
  };

  const handleTeachButton = () => {
    const label = teachLabel.trim();
    if (!label) {
      setVisionNotice('Type a name for what you are showing Rex first.');
      return;
    }
    if (sendHubLine(`Rex, this is ${label}`, 'Rex', { mode: 'teach', label })) {
      setTeachLabel('');
    }
  };

  const handleRecognizeButton = () => {
    sendHubLine('Rex, what is this?', 'Rex', { mode: 'recognize' });
  };

  // Nori lane (Dec 31, 2026): the nori-relay function saves Flip's line to
  // the bridge and forwards it to Nori, signed. If the relay cannot be
  // reached or cannot save, the line is saved directly so it is never lost,
  // and the notice says Nori couldn't be reached.
  const sendToNori = async (text: string, msg: HubMessage) => {
    const dropPending = () => {
      pendingRef.current = pendingRef.current.filter((m) => m !== msg);
    };
    let savedByRelay = false;
    let delivered = false;
    let timer: number | undefined;
    try {
      const timeout = new Promise<'timeout'>((resolve) => {
        timer = window.setTimeout(() => resolve('timeout'), NORI_CLIENT_TIMEOUT_MS);
      });
      const call = supabase.functions
        .invoke('nori-relay', { body: { text } })
        .then((result) => {
          if (result.error) return 'failed' as const;
          const data = result.data as { ok?: boolean; id?: string; delivered?: boolean } | null;
          if (!data?.ok || !data.id) return 'failed' as const;
          delivered = data.delivered === true;
          return 'saved' as const;
        })
        .catch(() => 'failed' as const);
      const outcome = await Promise.race([call, timeout]);
      savedByRelay = outcome === 'saved';
    } catch {
      savedByRelay = false;
    } finally {
      if (timer !== undefined) window.clearTimeout(timer);
    }
    if (!savedByRelay) {
      const saved = await postHubMessage('Nori', text).catch(() => ({ ok: false, id: null }));
      dropPending();
      if (!saved.ok) {
        setMessages((prev) => prev.filter((m) => m !== msg));
        setHubSendError(HUB_SAVE_FAILED);
        return;
      }
      setNoriNotice(NORI_NOT_REACHED);
    } else {
      dropPending();
      if (delivered) noteNoriSend();
      else setNoriNotice(NORI_NOT_REACHED);
    }
    const rows = await fetchHubMessages().catch(() => null);
    if (rows) {
      const pending = pendingRef.current;
      setMessages(pending.length ? [...rows, ...pending] : rows);
    }
  };

  // Gemini auto-reply (Dec 31, 2026): after a Gemini-lane line is saved,
  // ask the rex-gemini Supabase function to answer it. The function writes
  // Gemini's reply (or a short "couldn't answer" line) back to the bridge,
  // and the normal poll brings it into the conversation. The waiting note
  // always clears: when the function answers, when it fails, or after
  // GEMINI_CLIENT_TIMEOUT_MS — whichever comes first.
  const askGemini = async (rowId: string | null) => {
    geminiWaitRef.current += 1;
    setGeminiWaiting(true);
    setGeminiNotice(null);
    let timer: number | undefined;
    try {
      if (!rowId) throw new Error('missing row id');
      const timeout = new Promise<'timeout'>((resolve) => {
        timer = window.setTimeout(() => resolve('timeout'), GEMINI_CLIENT_TIMEOUT_MS);
      });
      const call = supabase.functions
        .invoke('rex-gemini', { body: { id: rowId } })
        .then((result) => (result.error ? 'failed' : 'done'))
        .catch(() => 'failed');
      const outcome = await Promise.race([call, timeout]);
      const rows = await fetchHubMessages();
      if (rows) {
        const pending = pendingRef.current;
        setMessages(pending.length ? [...rows, ...pending] : rows);
      }
      if (outcome !== 'done') setGeminiNotice(GEMINI_NO_ANSWER);
    } catch {
      setGeminiNotice(GEMINI_NO_ANSWER);
    } finally {
      if (timer !== undefined) window.clearTimeout(timer);
      geminiWaitRef.current = Math.max(0, geminiWaitRef.current - 1);
      if (geminiWaitRef.current === 0) setGeminiWaiting(false);
    }
  };

  // Rex auto-reply: the same function answers Rex's lane as Rex. Whatever
  // happens — reply, listener reply, error, or the 25-second cap — the face
  // stops showing "thinking". A later reply from rex_listener.py still
  // arrives through the normal poll.
  const askRex = async (msg: HubMessage, rowId: string | null, vision?: VisionInvokePayload, hasMedia?: boolean) => {
    const key = rexWaitKey(msg);
    let timer: number | undefined;
    try {
      if (!rowId) throw new Error('missing row id');
      const defaultCap = vision ? VISION_CLIENT_TIMEOUT_MS : hasMedia ? CHAT_MEDIA_CLIENT_TIMEOUT_MS : GEMINI_CLIENT_TIMEOUT_MS;
      const deadline = rexWaits.get(key)?.deadline ?? Date.now() + defaultCap;
      const timeout = new Promise<'timeout'>((resolve) => {
        timer = window.setTimeout(() => resolve('timeout'), Math.max(0, deadline - Date.now()));
      });
      const call = (async () => {
        const invokeBody = vision ? { id: rowId, ...vision } : { id: rowId };
        const result = await supabase.functions.invoke('rex-gemini', { body: invokeBody });
        const rows = await fetchHubMessages().catch(() => null);
        return { failed: Boolean(result.error), rows };
      })();
      const outcome = await Promise.race([call, timeout]);
      if (outcome === 'timeout') throw new Error('timeout');
      if (outcome.rows) {
        const rows = outcome.rows;
        setMessages(() => {
          const pending = pendingRef.current;
          return pending.length ? [...rows, ...pending] : rows;
        });
      }
      if (outcome.failed && !(outcome.rows && rexReplyArrived(outcome.rows, key))) {
        setRexNotice({ key, text: REX_NO_ANSWER });
      }
    } catch {
      setRexNotice({ key, text: REX_NO_ANSWER });
    } finally {
      if (timer !== undefined) window.clearTimeout(timer);
      markRexCleared(key);
    }
  };

  // One road for every spoken line, Talk button or open mic: render
  // Flip's line now as pending, post it to the bridge for the selected
  // lane, then pull the bridge copy back so the panel and the table
  // agree on what was said. (Extracted unchanged from the Talk button's
  // onresult in Phase 5 so both input modes send identically.)
  const deliverSpokenLine = (transcript: string) => {
    sendHubLine(transcript);
  };

  // ── Open mic engine (Phase 5) ────────────────────────────────────────
  // Continuous recognition on Android Chrome ends itself constantly —
  // on silence, on a network hiccup, on a server-side timeout. That is
  // normal weather, not failure: while openMic is on, every end/error
  // that is not a deliberate stop schedules a restart ~150 ms later
  // (OPEN_MIC_RESTART_DELAY_MS).
  // Three errors ARE a real stop — 'not-allowed' / 'service-not-
  // allowed' (mic permission denied or revoked) and 'audio-capture'
  // (no working microphone): open mic turns itself off rather than
  // looping against a wall, and the toggle visibly goes off so Flip
  // can see it stopped.
  // Echo guard: while the panel itself is speaking (speakActiveRef —
  // the arrival queue is mid-line), the restart waits and re-checks,
  // so the recognizer does not transcribe the crew's own voices into
  // fake lines from Flip. Results that still land mid-speech are
  // dropped for the same reason.
  const stopOpenMic = () => {
    openMicStopRef.current = true;
    openMicRef.current = false;
    openMicYieldRef.current?.openMicStopped();
    if (openMicRestartRef.current !== null) {
      window.clearTimeout(openMicRestartRef.current);
      openMicRestartRef.current = null;
    }
    try { recognitionRef.current?.stop(); } catch { /* already stopped */ }
    setOpenMic(false);
    setListening(false);
    setMicOn(false);
  };

  // Open-mic restart cadence (tightened Dec 28, 2026, was 350 ms —
  // Flip: "tighten up the response time and on open mic"): how long
  // after a continuous session ends or errors before listening
  // resumes while open mic is on. Safe to shorten: the hard errors
  // (not-allowed / service-not-allowed / audio-capture) still stop
  // open mic outright, and every retry still waits for a full
  // start→end round trip, so a shorter delay cannot spin a hot loop.
  const OPEN_MIC_RESTART_DELAY_MS = 150;

  const scheduleOpenMicRestart = () => {
    if (!openMicRef.current || openMicStopRef.current) return;
    if (openMicRestartRef.current !== null) return;
    openMicRestartRef.current = window.setTimeout(() => {
      openMicRestartRef.current = null;
      if (!openMicRef.current || openMicStopRef.current) return;
      // Rested for speech: the yield controller owns the resume —
      // restarting here would hand the microphone back mid-reply.
      if (openMicYieldRef.current?.isRested()) return;
      if (speakActiveRef.current) { scheduleOpenMicRestart(); return; }
      startListeningRef.current?.(true);
    }, OPEN_MIC_RESTART_DELAY_MS);
  };

  const toggleOpenMic = () => {
    if (openMicRef.current) { stopOpenMic(); return; }
    // Rex's own microphone switch is Off — Rex does not listen, in any
    // mode. The toggle simply does not take.
    if (!rexMicEnabled()) { showMicNotice('disabled'); return; }
    const SpeechRecognitionCtor =
      typeof window !== 'undefined'
        ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        : null;
    if (!SpeechRecognitionCtor) { showMicNotice('unsupported'); return; } // no recognition in this browser
    clearMicNotice();
    openMicStopRef.current = false;
    openMicRef.current = true;
    setOpenMic(true);
    openMicYieldRef.current?.openMicStarted();
    startListening(true);
  };

  const startListening = (continuous = false) => {
    const SpeechRecognitionCtor =
      typeof window !== 'undefined'
        ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        : null;
    if (!SpeechRecognitionCtor) { showMicNotice('unsupported'); return; }
    if (listening) return;
    // Rested for speech (open mic only): continuous listening stays
    // down until the yield controller resumes it — a stray restart
    // must not grab the microphone back while a reply is speaking.
    // Push-to-talk (continuous = false) is never gated by the rest.
    if (continuous && openMicYieldRef.current?.isRested()) return;
    // Rex's own microphone switch (header Microphone button) is Off —
    // Rex does not listen. Both the Talk button and quick-talk's
    // auto-start come through here, so this one check covers both.
    if (!rexMicEnabled()) { showMicNotice('disabled'); return; }
    if (!continuous) clearMicNotice();
    const recognition = new SpeechRecognitionCtor();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    if (continuous) recognition.continuous = true;
    recognition.onresult = (event: any) => {
      // Push-to-talk delivers exactly one result. Continuous mode
      // delivers cumulative results across the session: walk only the
      // new ones from resultIndex, and send each FINAL result as its
      // own line through the same road the Talk button takes.
      if (!event?.results) return;
      for (let i = event.resultIndex || 0; i < event.results.length; i += 1) {
        const result = event.results[i];
        if (continuous && !result?.isFinal) continue;
        // Echo guard: never transcribe the panel's own spoken replies.
        if (continuous && speakActiveRef.current) continue;
        const transcript = result?.[0]?.transcript;
        if (transcript) deliverSpokenLine(transcript);
      }
    };
    recognition.onerror = (event: any) => {
      const micError = String(event?.error || 'unknown');
      if (!continuous || (micError !== 'no-speech' && micError !== 'aborted' && openMicRef.current && !openMicStopRef.current)) {
        showMicNotice(micError);
      }
      setListening(false);
      if (!continuous) { setMicOn(false); return; }
      const err = event?.error;
      if (err === 'not-allowed' || err === 'service-not-allowed' || err === 'audio-capture') {
        stopOpenMic();
        return;
      }
      // 'no-speech', 'network', 'aborted' and friends: normal weather
      // for continuous listening — restart while open mic is on.
      // micOn stays true across the gap; open mic is still the mode.
      scheduleOpenMicRestart();
    };
    recognition.onend = () => {
      setListening(false);
      if (!continuous) { setMicOn(false); return; }
      scheduleOpenMicRestart();
    };
    recognitionRef.current = recognition;
    setListening(true);
    setMicOn(true);
    try {
      recognition.start();
    } catch (error: any) {
      showMicNotice(String(error?.name || 'unknown'));
      setListening(false);
      if (!continuous) setMicOn(false);
      else scheduleOpenMicRestart();
    }
  };
  startListeningRef.current = startListening;

  const handleTalk = () => {
    // While open mic is on, the Talk button is its off switch — one
    // obvious way back to button-only, from either Talk control.
    if (openMicRef.current) { stopOpenMic(); return; }
    const SpeechRecognitionCtor =
      typeof window !== 'undefined'
        ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        : null;
    if (!SpeechRecognitionCtor) {
      // No speech recognition in this browser — keep the plain toggle behavior.
      showMicNotice('unsupported');
      setMicOn(!micOn);
      return;
    }
    if (listening) {
      try { recognitionRef.current?.stop(); } catch { /* already stopped */ }
      return;
    }
    startListening();
  };

  // Open mic never outlives the panel: closing the Hub stops the
  // recognizer and clears any pending restart.
  useEffect(() => () => {
    openMicStopRef.current = true;
    openMicRef.current = false;
    openMicYieldRef.current?.openMicStopped();
    if (openMicRestartRef.current !== null) {
      window.clearTimeout(openMicRestartRef.current);
      openMicRestartRef.current = null;
    }
    try { recognitionRef.current?.abort(); } catch { /* already gone */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Rex's face, full screen (Dec 28, 2026) ─────────────────────────
  // Flip's order: "expand to full screen on my device for your face
  // expressions." The overlay alone already fills the viewport; the
  // Fullscreen API is only a best-effort bonus on top — if it is
  // unavailable or denied, the expanded face still works, and nothing
  // about the feature waits on it. Escape closes too, same as the X.
  const openFaceFull = () => { setFaceFull(true); };
  const closeFaceFull = () => {
    setFaceFull(false);
    // The gallery panel lives inside the face view now (see its
    // render below): leaving the face closes the gallery with it,
    // so it never reappears unasked on the next face open.
    setGalleryOpen(false);
    try {
      if (typeof document !== 'undefined' && document.fullscreenElement) {
        void document.exitFullscreen().catch(() => { /* already out */ });
      }
    } catch { /* fullscreen unavailable — nothing to exit */ }
  };
  useEffect(() => {
    if (!faceFull) return;
    const el = faceFullRef.current as any;
    try {
      const p = el?.requestFullscreen?.();
      if (p && typeof p.catch === 'function') p.catch(() => { /* denied — the overlay is the full-screen feel */ });
    } catch { /* fullscreen unavailable — the overlay is the full-screen feel */ }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeFaceFull(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [faceFull]);

  // Quick-talk mode (the "Talk to Luna" button): one tap straight in,
  // skipping the menu. Luna introduces herself out loud once and the mic
  // starts listening right away where speech recognition is available.
  // Guarded to fire once; any failure falls back silently to the normal
  // panel. This only opens the line on Luna — live replies still come
  // through the bridge, as the note under the conversation says.
  useEffect(() => {
    if (!quickTalk || quickTalkStartedRef.current) return;
    quickTalkStartedRef.current = true;
    speakTracked('Hi, this is Luna.', 'Luna');
    startListening();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quickTalk]);

  const renderConversation = (size: 'sm' | 'lg') => {
    const lg = size === 'lg';
    const avatarSize = lg ? 'h-12 w-12 text-base' : 'h-9 w-9 text-sm';
    const bubblePad = lg ? 'px-4 py-3 text-base' : 'px-3.5 py-2.5 text-sm';
    return (
      <ul className="space-y-3">
        {messages.map((msg, i) => {
          const lane = LUNA_LANES.find((l) => l.name === msg.speaker);
          const avatar = LANE_AVATARS[msg.speaker];
          const speakable = msg.speaker !== 'Flip';
          return (
            <li key={i} className="flex items-start gap-3">
              <span className={`relative flex ${avatarSize} shrink-0 items-center justify-center rounded-full border font-bold ${lane ? lane.badge : 'bg-slate-700 text-white border-slate-500'} ${msg.speaker === 'Luna' ? 'badge-active' : ''}`}>
                {lane ? lane.initial : msg.speaker.charAt(0)}
                {avatar && (<img src={avatar.src} alt={SPEAKER_AVATAR_ALT[msg.speaker] || `${msg.speaker} avatar`} onError={assetFallback(avatar.path)} style={{ objectPosition: avatar.position }} className={`absolute inset-0 ${lg ? 'h-12 w-12' : 'h-9 w-9'} rounded-full object-cover`} />)}
                {msg.speaker === 'Luna' && <Moon className={`absolute -bottom-1 -right-1 ${lg ? 'h-4 w-4' : 'h-3.5 w-3.5'} rounded-full bg-blue-900 text-sky-300 border border-sky-300/60`} />}
              </span>
              <div className="min-w-0 flex-1 space-y-2">
                <button
                  type="button"
                  onClick={() => speakTracked(msg.text, msg.speaker)}
                  title={speakable ? `Tap to hear ${msg.speaker} speak` : undefined}
                  className={`rounded-2xl rounded-tl-sm ${bubblePad} text-left ${SPEAKER_BUBBLES[msg.speaker] || 'bg-slate-800 text-slate-200'} ${speakable ? 'cursor-pointer' : 'cursor-default'}`}
                >
                  {msg.speaker === 'Flip' && (visionThumbs[msg.id ?? ''] || visionThumbs[msg.localId ?? '']) && (
                    <img
                      src={visionThumbs[msg.id ?? ''] || visionThumbs[msg.localId ?? '']}
                      alt="Photo captured from Rex's eye"
                      className="mb-1.5 block h-20 w-20 rounded-lg border border-orange-500/40 object-cover"
                    />
                  )}
                  {msg.media && msg.media.length > 0 && <RexChatMedia items={msg.media} large={lg} />}
                  {linkifyChatText(msg.text)}
                  {msg.to && <span className="ml-2 text-xs opacity-60">to {msg.to}</span>}
                  {speakable && <Volume2 className={`${lg ? 'h-4 w-4' : 'h-3.5 w-3.5'} ml-2 inline opacity-60`} />}
                </button>
                {msg.cards && msg.cards.length > 0 && (
                  <div className="space-y-1.5">
                    {msg.cards.map((card, ci) => (
                      <RexCardView key={ci} card={card} />
                    ))}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    );
  };

  // ── Banner group chat view (Dec 18, 2026) ────────────────────────────
  // The voice room: the Crescent Crew banner full-width, artwork
  // untouched, overlay lights only. Each figure's chest emblem glows
  // while that person is actually speaking (activeSpeaker, tracked from
  // real utterance start/end in speakTracked); the others dim. Flip and
  // Rex have no figure in the picture, so they are corner emblem badges
  // at the top — Flip top-left, Rex top-right (Flip's pick of corners was
  // not specified; this pairing is noted in BUILD-NOTES). Flip's badge
  // lights while his mic is live (the recognition `listening` state —
  // the real signal that he is speaking); Rex's paw lights while a Rex
  // line is being spoken. Both badges are always shown while the room is
  // open: presence first, light when speaking. Voice only in here — no
  // message list, no text input; texting lives on Rex's face card
  // (face-card fix batch, Dec 29, 2026). The Talk
  // and Listen controls below are the same state and handlers as the
  // main panel header, so the room runs on the same bridge wiring.
  const renderGroupView = () => {
    const flipLit = listening;
    const rexLit = activeSpeaker === 'Rex';
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <button onClick={() => setGroupOpen(false)} aria-label="Back to Luna Hub" title="Back" className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-700/60 text-sm text-slate-300 hover:text-white hover:bg-slate-700/50 transition-colors"><ArrowLeft className="w-4 h-4" />Back</button>
          <span className="text-sm font-bold text-white">Group chat — the whole crew</span>
          <span className="ml-auto text-xs text-slate-400">Voice only</span>
        </div>
        <div className="relative">
          <img src={assetUrl('assets/luna-team-banner.webp')} alt="The Crescent Crew team banner" onError={assetFallback('assets/luna-team-banner.webp')} className="w-full rounded-xl border border-slate-700/60" />
          {Object.keys(BANNER_EMBLEMS).map((name) => {
            const emblem = BANNER_EMBLEMS[name];
            const lit = activeSpeaker === name;
            const dimmed = activeSpeaker !== null && !lit;
            return (
              <span key={name} className="pointer-events-none absolute flex items-center justify-center" style={{ left: emblem.left, top: emblem.top, width: emblem.size, height: emblem.size, transform: 'translate(-50%, -50%)' }} title={`${name} emblem`}>
                <span className="absolute inset-0 rounded-full transition-opacity duration-300" style={{ background: `radial-gradient(circle, ${emblem.glow} 0%, rgba(0,0,0,0) 70%)`, opacity: lit ? 1 : dimmed ? 0.08 : 0.3 }} />
                <span className={`relative rounded-full border-2 ${emblem.ring} transition-all duration-300`} style={{ width: emblem.ringSize, height: emblem.ringSize, opacity: lit ? 1 : dimmed ? 0.15 : 0.4, boxShadow: lit ? `0 0 16px 2px ${emblem.glow}` : 'none' }} />
              </span>
            );
          })}
          <div className="absolute left-3 top-3 flex flex-col items-center gap-1">
            <span className="relative flex h-11 w-11 items-center justify-center overflow-hidden rounded-full border-2 transition-all duration-300" style={{ borderColor: flipLit ? '#6ee7b7' : 'rgba(113, 113, 122, 0.8)', boxShadow: flipLit ? '0 0 18px 3px rgba(52, 211, 153, 0.65)' : 'none', opacity: flipLit ? 1 : 0.85 }} title="Flip — present">
              <img src={assetUrl('assets/flip-profile.jpg')} alt="Flip" onError={assetFallback('assets/flip-profile.jpg')} style={{ objectPosition: '50% 20%' }} className="absolute inset-0 h-11 w-11 rounded-full object-cover" />
            </span>
            <span className="rounded-full bg-slate-950/70 px-2 py-0.5 text-[10px] font-bold text-white">Flip</span>
          </div>
          <div className="absolute right-3 top-3 flex flex-col items-center gap-1">
            <span className="relative flex h-11 w-11 items-center justify-center rounded-full border-2 bg-orange-950/80 transition-all duration-300" style={{ borderColor: rexLit ? '#fdba74' : 'rgba(249, 115, 22, 0.45)', boxShadow: rexLit ? '0 0 18px 3px rgba(249, 115, 22, 0.65)' : 'none', opacity: rexLit ? 1 : 0.85 }} title="Rex — present">
              <img src={assetUrl('assets/rex-paw.svg')} alt="Rex paw print" className="h-6 w-6" onError={assetFallback('assets/rex-paw.svg')} />
            </span>
            <span className="rounded-full bg-slate-950/70 px-2 py-0.5 text-[10px] font-bold text-white">Rex</span>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-xl bg-slate-800/70 border border-slate-700/60 px-3.5 py-2.5">
          <Volume2 className={`h-5 w-5 ${listenOn ? 'text-green-400' : 'text-red-400'}`} />
          <span className="text-sm font-bold text-white">{activeSpeaker ? `${activeSpeaker} is speaking…` : flipLit ? 'You are speaking…' : openMic ? 'Open mic is on — just talk' : 'The room is quiet'}</span>
          <span className="ml-auto flex items-center gap-1.5 text-xs text-slate-300">
            <Mic className={`h-4 w-4 ${micOn ? 'text-green-400' : 'text-red-400'}`} />
            {micOn ? 'Mic on' : 'Mic off'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={handleTalk} aria-label={micOn ? 'Mute microphone' : 'Talk'} title="Talk" className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-sm font-bold transition-colors ${micOn ? 'text-green-300 bg-green-500/15 border-green-500/40' : 'text-red-300 bg-red-500/10 border-red-500/40'}`}><Mic className="w-4 h-4" />Talk</button>
          <button onClick={() => setListenOn(!listenOn)} aria-label={listenOn ? 'Stop listening' : 'Listen'} title="Listen" className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-sm font-bold transition-colors ${listenOn ? 'text-green-300 bg-green-500/15 border-green-500/40' : 'text-red-300 bg-red-500/10 border-red-500/40'}`}><Volume2 className="w-4 h-4" />Listen</button>
          <button onClick={toggleOpenMic} aria-label={openMic ? 'Turn open mic off' : 'Turn open mic on'} title="Open mic" className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-sm font-bold transition-colors ${openMic ? 'text-red-300 bg-red-500/15 border-red-500/40' : 'text-slate-300 bg-slate-800 border-slate-700/60 hover:text-white'}`}><span className={`h-2 w-2 rounded-full ${openMic ? 'bg-red-500 animate-pulse' : 'bg-slate-500'}`} />{openMic ? 'Open mic ON' : 'Open mic'}</button>
          <button onClick={() => setGroupOpen(false)} className="ml-auto px-3.5 py-2 rounded-xl bg-slate-800 border border-slate-700/60 text-sm text-slate-300 hover:text-white hover:bg-slate-700/50 transition-colors">Back to hub</button>
        </div>
        <p className="text-xs text-slate-500">Voice only in here — like a conference call with the whole crew. Whoever is speaking, their emblem lights up. Texting lives on Rex's face card, same as always.</p>
      </div>
    );
  };

  // ── Rex's face (Dec 28, 2026) ────────────────────────────────────────
  // Flip asked to SEE expressions while he and Rex speak, so he can
  // tell what Rex is doing. The state comes only from real signals in
  // this panel: activeSpeaker (a Rex utterance's actual start/end),
  // the mic's `listening` state, and whether Flip's latest line to Rex
  // is still waiting on Rex's reply on the bridge. Model: ../lib/rexFace.
  let waitingRexMessage: HubMessage | null = null;
  if (awaitingRexReply(messages)) {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].speaker === 'Flip') {
        waitingRexMessage = messages[i];
        break;
      }
    }
  }
  const rexKey = waitingRexMessage ? rexWaitKey(waitingRexMessage) : null;
  const rexCreatedAt = waitingRexMessage?.createdAt;
  const rexAlreadyCleared = Boolean(rexKey && rexCleared[rexKey]);
  useEffect(() => {
    if (!rexKey || rexAlreadyCleared) return;
    let wait = rexWaits.get(rexKey);
    if (!wait) {
      const now = Date.now();
      const created = rexCreatedAt ? Date.parse(rexCreatedAt) : NaN;
      const remaining = Number.isFinite(created)
        ? Math.min(GEMINI_CLIENT_TIMEOUT_MS, Math.max(0, created + GEMINI_CLIENT_TIMEOUT_MS - now))
        : GEMINI_CLIENT_TIMEOUT_MS;
      wait = { deadline: now + remaining, local: false };
      rexWaits.set(rexKey, wait);
    }
    const current = wait;
    const timer = window.setTimeout(() => {
      setRexCleared((prev) => (prev[rexKey] ? prev : { ...prev, [rexKey]: true }));
      if (current.local) {
        setRexNotice((prev) => prev ?? { key: rexKey, text: REX_NO_ANSWER });
      }
    }, Math.max(0, current.deadline - Date.now()));
    return () => window.clearTimeout(timer);
  }, [rexKey, rexCreatedAt, rexAlreadyCleared]);

  const rexState = rexFaceState({
    activeSpeaker,
    micListening: listening,
    awaitingRexReply: Boolean(rexKey && !rexCleared[rexKey]),
  });
  const visibleRexNotice = rexNotice && !rexReplyArrived(messages, rexNotice.key) ? rexNotice.text : null;
  // Face animation signals (Jan 1, 2027): concerned while an error is
  // showing; a key that changes when a new incoming message or link
  // card arrives (brief surprised look); attentive while Flip is
  // typing, so the eyes look down toward the chat box.
  const rexConcerned = Boolean(hubSendError || visibleRexNotice);
  let rexSurpriseKey: string | null = null;
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m.speaker !== 'Flip') {
      rexSurpriseKey = `${i}|${m.id ?? m.localId ?? m.createdAt ?? ''}|${m.cards?.length ?? 0}`;
      break;
    }
  }
  const rexAttentive = draft.trim().length > 0;
  // Only the latest Rex reply's cards (face-card declutter, Jan 1,
  // 2027). Searching back for any earlier Rex message that had cards
  // kept old link cards on the face after newer replies.
  const latestRexMsg = [...messages].reverse().find((m) => m.speaker === 'Rex');
  const latestRexCardMsg = latestRexMsg && latestRexMsg.cards && latestRexMsg.cards.length > 0
    ? latestRexMsg
    : undefined;
  const showFaceCards = Boolean(
    latestRexCardMsg &&
      latestRexCardMsg.cards &&
      latestRexCardMsg.cards.length > 0 &&
      (latestRexCardMsg.id ?? latestRexCardMsg.text) !== dismissedFaceCardId,
  );
  const selectedLunaWait = lunaWaits.find((w) => w.lane === selected) ?? null;


  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm"
      onClick={(e) => { if (e.target === overlayRef.current) onClose(); }}
    >
      <div className={`relative flex flex-col max-h-[92dvh] w-full ${expanded ? 'max-w-3xl' : 'max-w-lg'} mx-4 bg-slate-900 border border-sky-700/50 rounded-2xl shadow-2xl`}>
        <div className="flex flex-none items-center justify-between px-6 py-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-sky-500/10 border border-sky-500/30">
              <Moon className="w-4 h-4 text-sky-400" />
            </div>
            <h2 className="text-lg font-bold text-white">Luna Hub</h2>
          </div>
          <div className="flex items-center gap-1.5">
          <button onClick={handleTalk} aria-label={micOn ? 'Mute microphone' : 'Talk'} title="Talk" className={`p-1.5 rounded-lg transition-colors ${micOn ? 'text-green-400 bg-green-500/20' : 'text-red-400 bg-red-500/10'}`}><Mic className="w-4 h-4" /></button>
          <button onClick={toggleOpenMic} aria-label={openMic ? 'Turn open mic off' : 'Turn open mic on'} title={openMic ? 'Open mic is ON — tap to turn off' : 'Open mic — talk without the button'} className={`relative p-1.5 rounded-lg transition-colors ${openMic ? 'text-red-300 bg-red-500/20' : 'text-slate-400 hover:text-white hover:bg-slate-800'}`}><Mic className="w-4 h-4" />{openMic && <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-red-500 animate-pulse" />}</button>
          <button onClick={() => setListenOn(!listenOn)} aria-label={listenOn ? 'Stop listening' : 'Listen'} title="Listen" className={`p-1.5 rounded-lg transition-colors ${listenOn ? 'text-green-400 bg-green-500/20' : 'text-red-400 bg-red-500/10'}`}><Volume2 className="w-4 h-4" /></button>
          <button onClick={() => setExpanded(!expanded)} aria-label={expanded ? 'Exit fullscreen' : 'Expand'} title="Expand" className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors">{expanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}</button>
          <button onClick={onClose} aria-label="Close Luna Hub" title="Close" className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>
        </div>
        {openMic && (
          <div className="flex flex-none items-center gap-2 px-6 py-2 bg-red-950/60 border-b border-red-500/40" role="status" aria-live="polite">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75 animate-ping" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-500" />
            </span>
            <span className="text-xs font-bold tracking-wide text-red-200">OPEN MIC LIVE — Rex is listening. Everything you say goes to {selected}.</span>
            <button onClick={stopOpenMic} className="ml-auto px-2.5 py-1 rounded-lg bg-red-500/20 border border-red-400/50 text-xs font-bold text-red-100">Turn off</button>
          </div>
        )}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y px-6 py-5">
          {groupOpen ? renderGroupView() : (<>
          {quickTalk && (
            <div className="flex items-center gap-2 rounded-xl bg-sky-500/10 border border-sky-500/30 px-3.5 py-2.5 mb-4">
              <Phone className="h-4 w-4 shrink-0 text-sky-300" />
              <span className="text-sm font-bold text-sky-100">Live line to Luna — through Rex</span>
              <span className="ml-auto flex items-center gap-1.5 text-xs text-slate-300">
                <span className={`h-2 w-2 rounded-full ${listening ? 'bg-green-400 animate-pulse' : 'bg-slate-500'}`} />
                {listening ? 'Listening…' : 'Mic ready'}
              </span>
            </div>
          )}
          <div className="mb-4 cursor-pointer rounded-xl bg-slate-800/70 border border-orange-500/30 px-3.5 py-2.5" onClick={openFaceFull} role="button" aria-label="Expand Rex's face to full screen" title="Tap to see Rex's face full screen">
            <RexFace state={rexState} concerned={rexConcerned} surpriseKey={rexSurpriseKey} attentive={rexAttentive} />
          </div>
          {/* Rex's drop bar (app batch, Dec 29, 2026): the text
              input bar on Rex's side of the Hub, right under his
              face — Flip drops emails and notes straight into
              Rex's bank. It writes hub:Bank bridge notes; the
              listener's bank intake stores them as his knowledge. */}
          <RexDropBar />
          <p className="text-sm text-slate-400 mb-4">Everybody reads. Nobody rewrites another&apos;s notes.</p>
          {expanded ? (
<div className="space-y-4">
<div className="flex items-center gap-2 rounded-xl bg-slate-800/70 border border-slate-700/60 px-3.5 py-2.5">
<Volume2 className={`h-5 w-5 ${listenOn ? 'text-green-400' : 'text-red-400'}`} />
<span className="text-sm font-bold text-white">You&apos;re talking to: {selected}</span>
<span className="ml-auto flex items-center gap-1.5 text-xs text-slate-300">
<Mic className={`h-4 w-4 ${micOn ? 'text-green-400' : 'text-red-400'}`} />
{micOn ? 'Mic on' : 'Mic off'}
</span>
</div>
<div className="relative cursor-pointer" onClick={() => setGroupOpen(true)} title="Tap to open the group chat">
<img src={assetUrl('assets/luna-team-banner.webp')} alt="The Crescent Crew team banner" onError={assetFallback('assets/luna-team-banner.webp')} className="w-full rounded-xl border border-slate-700/60" />
<span className="badge-active absolute h-14 w-14 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: '59%', top: '60%' }} title="Luna is speaking" />
</div>
<div className="grid grid-cols-6 gap-2">
{['Linda', 'Moon', 'Luna', 'Gemini', 'Rex', 'Nori'].map((name) => { const lane = LUNA_LANES.find((l) => l.name === name); if (!lane) return null; return (<div key={lane.name} onClick={() => selectPerson(lane.name)} title={`Tap to talk to ${lane.name}`} className="flex cursor-pointer flex-col items-center gap-1.5"><span className={`relative flex h-12 w-12 items-center justify-center rounded-full border text-base font-bold ${lane.badge} ${lane.name === selected ? 'badge-active' : ''}`} title={`${lane.name} sender badge`}>{lane.initial}{LANE_AVATARS[lane.name] && (<img src={LANE_AVATARS[lane.name].src} alt={`${lane.name} avatar`} onError={assetFallback(LANE_AVATARS[lane.name].path)} style={{ objectPosition: LANE_AVATARS[lane.name].position }} className="absolute inset-0 h-12 w-12 rounded-full object-cover" />)}{lane.icon === 'moon' && <Moon className="absolute -bottom-1 -right-1 h-4 w-4 rounded-full bg-blue-950 p-0.5 text-sky-300" />}{lane.icon === 'heart' && <Heart className="absolute -bottom-1 -right-1 h-4 w-4 rounded-full bg-amber-950 p-0.5 text-amber-300" />}</span><span className="text-xs font-bold text-slate-300">{lane.name}</span>{LUNA_SIDE_LANES.includes(lane.name) && (<span className="rounded-full border border-slate-600 bg-slate-800 px-1.5 text-[9px] font-bold uppercase tracking-wide text-slate-400" title={lane.name + " is answered by Luna's side of the bridge"}>offline</span>)}</div>); })}
</div>
<div className="border-t border-slate-800 pt-4">
<h3 className="text-base font-bold text-white mb-3">Conversation</h3>
{renderConversation('lg')}
        {(geminiWaiting || geminiNotice || hubSendError || visibleRexNotice || visionNotice || selectedLunaWait || noriThinking || noriTimedOut || noriNotice) && (
          <div className="mt-3 space-y-1" role="status" aria-live="polite">
            {geminiWaiting && <p className="text-xs text-violet-200">Gemini is thinking…</p>}
            {!geminiWaiting && geminiNotice && <p className="text-xs text-amber-200">{geminiNotice}</p>}
            {hubSendError && <p className="text-xs text-red-300">{hubSendError}</p>}
            {visibleRexNotice && <p className="text-xs text-amber-200">{visibleRexNotice}</p>}
            {visionNotice && <p className="text-xs text-orange-200">{visionNotice}</p>}
  {noriThinking && <p className="text-xs text-teal-200">Nori is thinking…</p>}
  {noriTimedOut && <p className="text-xs text-amber-200">{NORI_NO_ANSWER}</p>}
  {!noriThinking && !noriTimedOut && noriNotice && <p className="text-xs text-amber-200">{noriNotice}</p>}
  {selectedLunaWait && !selectedLunaWait.offline && (
    <p className="flex items-center gap-1.5 text-xs text-slate-300"><span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-slate-500 border-t-sky-300" />Waiting for {selectedLunaWait.lane} — saved on the bridge.</p>
  )}
  {selectedLunaWait && selectedLunaWait.offline && (
    <p className="text-xs text-amber-200">{LUNA_OFFLINE_NOTICE} {selectedLunaWait.lane} will see it when Luna's side is back.</p>
  )}
          </div>
        )}
<p className="mt-3 text-xs text-slate-500">Tap a face up top to choose who you&apos;re talking to — they&apos;ll say their name out loud, like &apos;Hi, this is Luna.&apos; Your words go to whoever you picked, through the bridge to Luna — and her replies land back here on their own, spoken out loud when Listen is on.</p>
</div>
</div>
) : (
<>
<div className="relative mb-4 cursor-pointer" onClick={() => setGroupOpen(true)} title="Tap to open the group chat">
<img src={assetUrl('assets/luna-team-banner.webp')} alt="The Crescent Crew team banner" onError={assetFallback('assets/luna-team-banner.webp')} className="w-full rounded-xl border border-slate-700/60" />
<span className="absolute bottom-2 right-2 rounded-full bg-slate-950/70 border border-sky-500/40 px-2.5 py-1 text-[11px] font-bold text-sky-200">Tap for group chat</span>
</div>
<ul className="divide-y divide-slate-800/60">
            {LUNA_LANES.map((lane) => (
              <li key={lane.name} onClick={() => selectPerson(lane.name)} title={`Tap to talk to ${lane.name}`} className="flex cursor-pointer items-center gap-3 py-2.5">
                <span className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-sm font-bold ${lane.badge} ${lane.name === selected ? 'badge-active' : ''}`} title={`${lane.name} sender badge`}>
                  {lane.initial}{LANE_AVATARS[lane.name] && (<img src={LANE_AVATARS[lane.name].src} alt={`${lane.name} avatar`} onError={assetFallback(LANE_AVATARS[lane.name].path)} style={{ objectPosition: LANE_AVATARS[lane.name].position }} className="absolute inset-0 h-9 w-9 rounded-full object-cover" />)}
                  {lane.icon === 'moon' && <Moon className="absolute -bottom-1 -right-1 h-3.5 w-3.5 rounded-full bg-blue-950 p-0.5 text-sky-300" />}
                  {lane.icon === 'heart' && <Heart className="absolute -bottom-1 -right-1 h-3.5 w-3.5 rounded-full bg-amber-950 p-0.5 text-amber-300" />}
                </span>
                <span className="w-16 shrink-0 text-sm font-bold text-sky-300">{lane.name}</span>
                <span className="text-sm text-slate-300">{lane.detail}</span>
                {LUNA_SIDE_LANES.includes(lane.name) && (<span className="ml-auto shrink-0 rounded-full border border-slate-600 bg-slate-800 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-400" title={lane.name + " is answered by Luna's side of the bridge"}>offline</span>)}
              </li>
            ))}
          </ul>
          <div className="mt-5 border-t border-slate-800 pt-4">
<h3 className="text-sm font-bold text-white mb-3">Conversation</h3>
<p className="mb-3 text-xs text-slate-400">Talking to: <span className="font-bold text-sky-300">{selected}</span> — tap a face to switch.</p>
{selected === 'Nori' && (<p className="mb-3 text-xs text-teal-200/80">You're talking to Nori directly. Replies usually take a minute or two and are spoken out loud when Listen is on.</p>)}
{renderConversation('sm')}
{(geminiWaiting || geminiNotice || hubSendError || visibleRexNotice || visionNotice || selectedLunaWait || noriThinking || noriTimedOut || noriNotice) && (
<div className="mt-3 space-y-1" role="status" aria-live="polite">
  {geminiWaiting && <p className="text-xs text-violet-200">Gemini is thinking…</p>}
  {!geminiWaiting && geminiNotice && <p className="text-xs text-amber-200">{geminiNotice}</p>}
  {hubSendError && <p className="text-xs text-red-300">{hubSendError}</p>}
  {visibleRexNotice && <p className="text-xs text-amber-200">{visibleRexNotice}</p>}
  {visionNotice && <p className="text-xs text-orange-200">{visionNotice}</p>}
  {noriThinking && <p className="text-xs text-teal-200">Nori is thinking…</p>}
  {noriTimedOut && <p className="text-xs text-amber-200">{NORI_NO_ANSWER}</p>}
  {!noriThinking && !noriTimedOut && noriNotice && <p className="text-xs text-amber-200">{noriNotice}</p>}
  {selectedLunaWait && !selectedLunaWait.offline && (
    <p className="flex items-center gap-1.5 text-xs text-slate-300"><span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-slate-500 border-t-sky-300" />Waiting for {selectedLunaWait.lane} — saved on the bridge.</p>
  )}
  {selectedLunaWait && selectedLunaWait.offline && (
    <p className="text-xs text-amber-200">{LUNA_OFFLINE_NOTICE} {selectedLunaWait.lane} will see it when Luna's side is back.</p>
  )}
</div>
)}
<p className="mt-3 text-xs text-slate-500">Tap a face up top to choose who you&apos;re talking to — they&apos;ll say their name out loud, like &apos;Hi, this is Luna.&apos; Your words go to whoever you picked, through the bridge to Luna — and her replies land back here on their own, spoken out loud when Listen is on.</p>
</div>
<p className="mt-4 text-xs text-slate-500">The lane list is fixed. The conversation is live through the bridge.</p>
</>)}
          </>)}
        </div>
        <div className="flex flex-col gap-3 px-6 py-4 border-t border-slate-800">
          {/* The typed line no longer lives in this footer
              (face-card fix batch, Dec 29, 2026): Flip's ruling —
              the chat box was added to the wrong place; it belongs
              on Rex's face card, and its bulk down here is what
              piled the Hub menu up. The same form, the same draft
              state and the same sendTypedLine road now render at
              the bottom of the expanded face view below. The Hub
              footer keeps only its buttons. */}
          <div className={`flex gap-2 ${groupOpen ? 'justify-between' : 'justify-end'}`}>
            {groupOpen && (
              <button onClick={() => setGroupOpen(false)} className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 border border-slate-700/60 text-sm text-slate-300 hover:text-white hover:bg-slate-700/50 transition-colors"><ArrowLeft className="w-4 h-4" />Back to hub</button>
            )}
            <button onClick={onClose} className="px-4 py-2 rounded-xl bg-slate-800 border border-slate-700/60 text-sm text-slate-300 hover:text-white hover:bg-slate-700/50 transition-colors">Close</button>
          </div>
        </div>
      </div>
      {faceFull && (
        <div
          ref={faceFullRef}
          className="fixed inset-0 z-[80] flex flex-col"
          style={{ backgroundColor: REX_FACE_COLORS.background }}
          role="dialog"
          aria-modal="true"
          aria-label="Rex's face — full screen"
        >
          <div className="flex flex-none items-center justify-between px-4 py-3">
            {/* The face-card menu (app batch, Dec 29, 2026 —
                Flip's design: dots for the microphone and the
                camera, lines for his files and media gallery).
                It sits in the header row, above the face: clear
                of the centered face, the camera inset, and the
                PiP swap, none of which move. */}
            <RexFaceMenu
              micOpen={openMic}
              onToggleMic={toggleOpenMic}
              eyeOpen={eyeOpen}
              onToggleEye={() => eyeToggleRef.current?.()}
              onOpenGallery={() => setGalleryOpen(true)}
            />
            <button onClick={closeFaceFull} aria-label="Close full-screen face" title="Back to the Hub" className="p-2 rounded-full text-slate-300 hover:text-white hover:bg-slate-800 transition-colors">
              <X className="w-6 h-6" />
            </button>
          </div>
          <div className="relative flex min-h-0 flex-1 flex-col">
            {/* Media chip sits in its own row above the face, in
                normal flow, so it no longer floats over the face
                outline (face-card declutter, Jan 1, 2027). */}
            <div className="flex flex-none justify-end px-3 pb-1">
              <RexMediaInset onOpenGallery={() => setGalleryOpen(true)} />
            </div>
            {/* Rex telemetry (Dec 28, 2026): the expanded face view is
                the face-to-face conversation, so Rex's eye lives here —
                the same large face as faceMain, the small face as the
                swap inset. Telemetry owns only the camera and the
                layout swap; the face, the mic emblem inside it, and
                closeFaceFull are exactly as PR #24 left them. */}
            <RexTelemetry
              faceMain={<RexFace state={rexState} large onPress={closeFaceFull} concerned={rexConcerned} surpriseKey={rexSurpriseKey} attentive={rexAttentive} />}
              faceInset={<RexFace state={rexState} size={64} concerned={rexConcerned} surpriseKey={rexSurpriseKey} attentive={rexAttentive} />}
              onEyeChange={setEyeOpen}
              eyeToggleRef={eyeToggleRef}
              captureFrameRef={captureFrameRef}
              micOpen={openMic}
              onToggleMic={toggleOpenMic}
            />
            {/* Rex's media inset (face-card fix batch, Dec 29, 2026):
                the media display on the face card, eye-style — a
                small view at the top-right that expands to a player
                when tapped. The eye's inset owns the top-left, the
                face is centered, the mic/eye controls sit at the
                bottom of the telemetry, and the chat box is the bar
                below this whole area — the inset interferes with
                none of them. It reads the same bank registry the
                gallery panel reads; the gallery itself still opens
                from the face menu's lines, unchanged. */}
          </div>
          {/* The chat box, on the face card where it belongs
              (face-card fix batch, Dec 29, 2026 — moved, not copied:
              this is the Hub footer's old typed-line form, with the
              same draft state and the same sendTypedLine road, so a
              typed line still goes to whoever is selected, exactly
              as a spoken line does). It sits as the face view's
              bottom bar, below the face, the eye toggle and the mic
              emblem, so typing face-to-face with Rex never covers
              any of them. */}
          {showFaceCards && latestRexCardMsg?.cards && (
            <div className="relative z-10 flex-none max-h-36 overflow-y-auto border-t border-slate-800/80 bg-slate-950/90 px-4 py-2 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wide text-orange-300">
                  From Rex
                </span>
                <button
                  type="button"
                  onClick={() => setDismissedFaceCardId(latestRexCardMsg.id ?? latestRexCardMsg.text)}
                  className="text-[11px] text-slate-400 hover:text-slate-200 transition-colors"
                >
                  Dismiss
                </button>
              </div>
              {latestRexCardMsg.cards.map((card, ci) => (
                <RexCardView key={ci} card={card} compact />
              ))}
            </div>
          )}
          <div className="flex flex-none flex-col gap-2 border-t border-slate-800 px-4 py-3">
            {(visionNotice || visibleRexNotice || hubSendError || selectedLunaWait || noriThinking || noriTimedOut || noriNotice) && (
              <div className="space-y-0.5 text-center" role="status" aria-live="polite">
                {visionNotice && <p className="text-xs text-orange-200">{visionNotice}</p>}
  {noriThinking && <p className="text-xs text-teal-200">Nori is thinking…</p>}
  {noriTimedOut && <p className="text-xs text-amber-200">{NORI_NO_ANSWER}</p>}
  {!noriThinking && !noriTimedOut && noriNotice && <p className="text-xs text-amber-200">{noriNotice}</p>}
                {visibleRexNotice && <p className="text-xs text-amber-200">{visibleRexNotice}</p>}
                {hubSendError && <p className="text-xs text-red-300">{hubSendError}</p>}
  {selectedLunaWait && !selectedLunaWait.offline && (
    <p className="flex items-center gap-1.5 text-xs text-slate-300"><span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-slate-500 border-t-sky-300" />Waiting for {selectedLunaWait.lane} — saved on the bridge.</p>
  )}
  {selectedLunaWait && selectedLunaWait.offline && (
    <p className="text-xs text-amber-200">{LUNA_OFFLINE_NOTICE} {selectedLunaWait.lane} will see it when Luna's side is back.</p>
  )}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <form
                onSubmit={(e) => { e.preventDefault(); handleTeachButton(); }}
                className="flex flex-1 min-w-[200px] items-center gap-1.5"
              >
                <input
                  value={teachLabel}
                  onChange={(e) => setTeachLabel(e.target.value)}
                  placeholder="Label to teach (e.g. controller)…"
                  aria-label="Object name to teach Rex"
                  className="flex-1 min-w-0 rounded-xl bg-slate-800/90 border border-orange-500/30 px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-orange-400/60"
                />
                <button
                  type="submit"
                  className="shrink-0 rounded-xl bg-orange-600/80 border border-orange-400/40 px-3 py-1.5 text-xs font-bold text-white hover:bg-orange-600 transition-colors"
                >
                  Teach
                </button>
              </form>
              <button
                type="button"
                onClick={handleRecognizeButton}
                className="shrink-0 rounded-xl bg-slate-800 border border-orange-500/40 px-3 py-1.5 text-xs font-bold text-orange-100 hover:bg-slate-700/80 transition-colors"
              >
                What is this?
              </button>
            </div>
            <div className="flex flex-1 flex-col gap-1.5 min-w-0">
              {outboxBanner && (
                <div className="flex items-center justify-between gap-2 rounded-lg bg-sky-950/60 border border-sky-500/40 px-2.5 py-1 text-[11px] text-sky-200">
                  <span>{outboxBanner}</span>
                  <button type="button" onClick={() => setOutboxBanner(null)} className="text-sky-400 hover:text-white font-bold">×</button>
                </div>
              )}
              {holdFragments && heldFragments.length > 0 && (
                <div className="flex items-center justify-between gap-2 rounded-lg bg-amber-950/50 border border-amber-500/40 px-2.5 py-1.5 text-[11px] text-amber-100">
                  <span className="truncate">Held ({heldFragments.length}): {combineFragments(heldFragments)}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const combined = combineFragments(heldFragments);
                        if (combined && sendHubLine(combined)) setHeldFragments([]);
                      }}
                      className="rounded bg-amber-500/30 border border-amber-400/50 px-2 py-0.5 font-bold text-amber-100"
                    >
                      Send combined
                    </button>
                    <button
                      type="button"
                      onClick={() => setHeldFragments([])}
                      className="rounded bg-slate-800 border border-slate-700 px-2 py-0.5 text-slate-300"
                    >
                      Clear
                    </button>
                  </div>
                </div>
              )}
              {(attachments.length > 0 || attachError) && (
                <div className="rounded-xl border border-orange-500/30 bg-slate-900/70 p-2 space-y-1.5">
                  {attachments.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {attachments.map((a) => (
                        <div key={a.id} className="relative h-16 w-16 overflow-hidden rounded-lg border border-slate-600 bg-black">
                          {a.kind === 'video' ? (
                            <video src={a.preview} muted playsInline preload="metadata" className="h-full w-full object-cover" />
                          ) : (
                            <img src={a.preview} alt={a.file.name} className="h-full w-full object-cover" />
                          )}
                          {a.kind === 'video' && <span className="absolute bottom-0.5 left-0.5 rounded bg-black/70 px-1 text-[9px] text-white">video</span>}
                          {attachUploading && (
                            <div className="absolute inset-x-0 bottom-0 h-1.5 bg-slate-800">
                              <div className="h-full bg-sky-400 transition-all" style={{ width: Math.round(a.progress * 100) + '%' }} />
                            </div>
                          )}
                          {!attachUploading && (
                            <button
                              type="button"
                              onClick={() => removeAttachment(a.id)}
                              aria-label={'Remove ' + a.file.name}
                              className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-black/75 text-xs font-bold text-white"
                            >
                              ×
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                  {attachUploading && (
                    <p className="text-[11px] text-sky-200">
                      Uploading… {Math.round((attachments.reduce((s, a) => s + a.progress, 0) / Math.max(1, attachments.length)) * 100)}%
                    </p>
                  )}
                  {attachError && <p className="text-[11px] text-red-300">{attachError}</p>}
                </div>
              )}
              <form
                onSubmit={(e) => { e.preventDefault(); sendTypedLine(); }}
                className="flex flex-1 items-center gap-2"
              >
                <input
                  ref={attachInputRef}
                  type="file"
                  accept={CHAT_MEDIA_ACCEPT}
                  multiple
                  className="hidden"
                  onChange={(e) => { addAttachmentFiles(e.target.files); e.target.value = ''; }}
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept={CHAT_MEDIA_ACCEPT}
                  capture="environment"
                  className="hidden"
                  onChange={(e) => { addAttachmentFiles(e.target.files); e.target.value = ''; }}
                />
                <button
                  type="button"
                  onClick={() => attachInputRef.current?.click()}
                  disabled={attachUploading}
                  title="Attach pictures or videos for Rex"
                  aria-label="Attach pictures or videos for Rex"
                  className="shrink-0 rounded-xl border border-slate-700/60 bg-slate-800 px-2.5 py-2 text-slate-300 hover:text-white disabled:opacity-50"
                >
                  <Paperclip className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  disabled={attachUploading}
                  title="Take a picture or video with the camera"
                  aria-label="Take a picture or video with the camera"
                  className="shrink-0 rounded-xl border border-slate-700/60 bg-slate-800 px-2.5 py-2 text-slate-300 hover:text-white disabled:opacity-50 sm:hidden"
                >
                  <Camera className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setHoldFragments((v) => !v)}
                  title="Fragment-hold: buffer multi-part thoughts before sending"
                  className={`shrink-0 px-2.5 py-2 rounded-xl border text-xs font-bold transition-colors ${
                    holdFragments
                      ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                      : 'bg-slate-800 border-slate-700/60 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {holdFragments ? `Hold (${heldFragments.length})` : 'Hold'}
                </button>
                <input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={holdFragments ? `Add fragment for ${selected}…` : `Type to ${selected}…`}
                  aria-label={`Type a message to ${selected}`}
                  className="flex-1 min-w-0 rounded-xl bg-slate-800 border border-slate-700/60 px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500/50"
                />
                <button type="submit" disabled={attachUploading} className="px-4 py-2 rounded-xl bg-sky-600/80 border border-sky-500/40 text-sm font-bold text-white hover:bg-sky-600 transition-colors disabled:opacity-50">
                  {holdFragments ? 'Add' : 'Send'}
                </button>
              </form>
            </div>
          </div>
          {/* Rex's gallery & files panel (app batch, Dec 29, 2026;
              placement fixed the same day): what the face-card
              menu's lines open. It renders INSIDE this face
              overlay, as its last child — never as a sibling
              outside it. The overlay is the element sent to the
              Fullscreen API (see the faceFull effect above), and
              a fullscreen element owns the browser's top layer:
              only it and its descendants are presented, so a
              panel mounted outside it is invisible at any
              z-index while the face is full screen (the shipped
              bug: the lines mounted the panel and Flip saw
              nothing). Inside, the panel's own overlay (z-[90])
              paints above the header and the telemetry, and
              Flip closes it back to the face exactly as it was. */}
          {galleryOpen && (
            <RexGalleryPanel onClose={() => setGalleryOpen(false)} />
          )}
        </div>
      )}
    </div>
  );
}

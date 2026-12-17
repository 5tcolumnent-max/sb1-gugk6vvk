import { useEffect, useRef, useState } from 'react';
import { Heart, Maximize2, Mic, Minimize2, Moon, Phone, Volume2, X } from 'lucide-react';
import { supabase } from '../lib/supabase';

const LUNA_LANES = [
  { name: 'Flip', detail: 'Owner. Reads every lane.', initial: 'F', badge: 'bg-zinc-700 text-white border-zinc-400', icon: null, active: false },
  { name: 'Luna', detail: 'Keeper of the hub.', initial: 'L', badge: 'bg-blue-900 text-sky-200 border-sky-300/60', icon: 'moon', active: true },
  { name: 'Moon', detail: 'Messenger lane.', initial: 'M', badge: 'bg-slate-200 text-slate-800 border-slate-300', icon: null, active: false },
  { name: 'Rex', detail: 'App + Prototype One.', initial: 'R', badge: 'bg-teal-700 text-teal-100 border-teal-300/60', icon: null, active: false },
  { name: 'Gemini', detail: 'Edge correspondent — messages carried by Flip.', initial: 'G', badge: 'bg-gradient-to-br from-violet-600 to-blue-500 text-white border-violet-300/60', icon: null, active: false },
  { name: 'Linda', detail: 'Through Flip only.', initial: 'L', badge: 'bg-amber-500 text-amber-950 border-amber-300', icon: 'heart', active: false },
];

const LANE_AVATARS: Record<string, { src: string; position: string }> = {
  Flip: { src: '/assets/flip-profile.jpg', position: '50% 20%' },
  Rex: { src: '/assets/rex-paw.svg', position: '50% 50%' },
  Linda: { src: '/assets/luna-team-banner.webp', position: '7% 50%' },
  Moon: { src: '/assets/luna-team-banner.webp', position: '31% 50%' },
  Luna: { src: '/assets/luna-team-banner.webp', position: '65% 50%' },
  Gemini: { src: '/assets/luna-team-banner.webp', position: '97% 50%' },
};

type HubMessage = { speaker: string; text: string; to?: string };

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
  if (row.author === 'flip') return { speaker: 'Flip', text: row.body, to: lane };
  return { speaker: lane, text: row.body };
}

async function fetchHubMessages(): Promise<HubMessage[] | null> {
  const { data, error } = await hubDb
    .from('bridge_notes')
    .select('id, author, title, body, created_at')
    .like('note_key', 'hub:%')
    .order('created_at', { ascending: true })
    .limit(100);
  if (error || !data) return null;
  return (data as HubRow[]).map(hubRowToMessage);
}

async function postHubMessage(lane: string, text: string): Promise<boolean> {
  const uuid =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const { error } = await hubDb.from('bridge_notes').insert({
    source_chat: 'main',
    author: 'flip',
    kind: 'note',
    note_key: `hub:${uuid}`,
    title: `hub:${lane}`,
    body: text,
  });
  return !error;
}

const SPEAKER_BUBBLES: Record<string, string> = {
  Flip: 'bg-slate-800 text-slate-200',
  Luna: 'bg-sky-500/15 border border-sky-500/30 text-sky-100',
  Rex: 'bg-teal-500/15 border border-teal-500/30 text-teal-50',
};

const SPEAKER_AVATAR_ALT: Record<string, string> = {
  Flip: 'Flip avatar',
  Luna: 'Luna avatar',
  Rex: 'Rex paw print',
};

// Voice profiles for tap-to-speak and for the spoken self-introductions.
// Rex is shaped to sound like a young boy, about eight years old (higher
// pitch, a touch quicker). Flip's own lines are never spoken — they are his.
const VOICE_PROFILES: Record<string, { pitch: number; rate: number }> = {
  Rex: { pitch: 1.7, rate: 1.05 },
  Luna: { pitch: 1.1, rate: 1.0 },
  Moon: { pitch: 1.2, rate: 1.0 },
  Gemini: { pitch: 1.0, rate: 1.05 },
  Linda: { pitch: 1.15, rate: 0.95 },
};

function speak(text: string, speaker: string) {
  if (speaker === 'Flip') return;
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const profile = VOICE_PROFILES[speaker] || { pitch: 1.0, rate: 1.0 };
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const voices = window.speechSynthesis.getVoices();
    const voice =
      voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('en-us')) ||
      voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('en'));
    if (voice) utterance.voice = voice;
    utterance.pitch = profile.pitch;
    utterance.rate = profile.rate;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Speech unavailable in this browser — the tap simply does nothing.
  }
}

// Rex's own microphone switch (the header Microphone button in the shell)
// persists its choice in localStorage as `rex-mic-enabled`. Talk-in checks
// it before listening ever starts: Off means Rex does not listen, full
// stop. The default (nothing stored) is On.
function rexMicEnabled(): boolean {
  try { return window.localStorage.getItem('rex-mic-enabled') !== '0'; } catch { return true; }
}

export default function LunaHubModal({ onClose, quickTalk = false }: { onClose: () => void; quickTalk?: boolean }) {
  const overlayRef = useRef<HTMLDivElement>(null); const [micOn, setMicOn] = useState(true); const [expanded, setExpanded] = useState(false); const [listenOn, setListenOn] = useState(true);
  const [messages, setMessages] = useState<HubMessage[]>([]);
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<any>(null);
  // Flip's just-spoken lines that have not landed in the bridge yet. They
  // render instantly from local state; the poll below keeps them visible
  // until the bridge copy shows up, so his words never vanish on a hiccup.
  const pendingRef = useRef<HubMessage[]>([]);

  // Live conversation: load the bridge history when the panel opens and
  // keep polling while it stays open, so Luna's replies land here on their
  // own without Flip having to reopen anything.
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const rows = await fetchHubMessages();
      if (cancelled || !rows) return;
      const pending = pendingRef.current;
      setMessages(pending.length ? [...rows, ...pending] : rows);
    };
    load();
    const timer = window.setInterval(load, 5000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, []);
  const quickTalkStartedRef = useRef(false);
  // Who Flip is talking to. Tapping a face (lane row or banner badge) selects
  // that person: their badge lights and they introduce themselves out loud
  // through the speaker. Default is Luna, so the panel opens as it always has.
  // Flip himself is selectable (his badge lights) but no intro is spoken for
  // him — speak() never speaks Flip.
  const [selected, setSelected] = useState('Luna');

  const selectPerson = (name: string) => {
    if (name === selected) return;
    setSelected(name);
    speak(`Hi, this is ${name}.`, name);
  };

  const startListening = () => {
    const SpeechRecognitionCtor =
      typeof window !== 'undefined'
        ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        : null;
    if (!SpeechRecognitionCtor || listening) return;
    // Rex's own microphone switch (header Microphone button) is Off —
    // Rex does not listen. Both the Talk button and quick-talk's
    // auto-start come through here, so this one check covers both.
    if (!rexMicEnabled()) return;
    const recognition = new SpeechRecognitionCtor();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event: any) => {
      const transcript = event?.results?.[0]?.[0]?.transcript;
      if (transcript) {
        const msg: HubMessage = { speaker: 'Flip', text: transcript, to: selected };
        pendingRef.current = [...pendingRef.current, msg];
        setMessages((prev) => [...prev, msg]);
        // Send the line through the bridge to Luna, then pull the bridge
        // copy back so the panel and the table agree on what was said.
        void postHubMessage(selected, transcript).then(async (ok) => {
          if (!ok) return;
          pendingRef.current = pendingRef.current.filter((m) => m !== msg);
          const rows = await fetchHubMessages();
          if (rows) setMessages(rows);
        });
      }
    };
    recognition.onerror = () => { setListening(false); setMicOn(false); };
    recognition.onend = () => { setListening(false); setMicOn(false); };
    recognitionRef.current = recognition;
    setListening(true);
    setMicOn(true);
    try {
      recognition.start();
    } catch {
      setListening(false);
      setMicOn(false);
    }
  };

  const handleTalk = () => {
    const SpeechRecognitionCtor =
      typeof window !== 'undefined'
        ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        : null;
    if (!SpeechRecognitionCtor) {
      // No speech recognition in this browser — keep the plain toggle behavior.
      setMicOn(!micOn);
      return;
    }
    if (listening) {
      try { recognitionRef.current?.stop(); } catch { /* already stopped */ }
      return;
    }
    startListening();
  };

  // Quick-talk mode (the "Talk to Luna" button): one tap straight in,
  // skipping the menu. Luna introduces herself out loud once and the mic
  // starts listening right away where speech recognition is available.
  // Guarded to fire once; any failure falls back silently to the normal
  // panel. This only opens the line on Luna — live replies still come
  // through the bridge, as the note under the conversation says.
  useEffect(() => {
    if (!quickTalk || quickTalkStartedRef.current) return;
    quickTalkStartedRef.current = true;
    speak('Hi, this is Luna.', 'Luna');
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
                {avatar && (<img src={avatar.src} alt={SPEAKER_AVATAR_ALT[msg.speaker] || `${msg.speaker} avatar`} onError={(e) => { e.currentTarget.style.display = 'none'; }} style={{ objectPosition: avatar.position }} className={`absolute inset-0 ${lg ? 'h-12 w-12' : 'h-9 w-9'} rounded-full object-cover`} />)}
                {msg.speaker === 'Luna' && <Moon className={`absolute -bottom-1 -right-1 ${lg ? 'h-4 w-4' : 'h-3.5 w-3.5'} rounded-full bg-blue-900 text-sky-300 border border-sky-300/60`} />}
              </span>
              <button
                type="button"
                onClick={() => speak(msg.text, msg.speaker)}
                title={speakable ? `Tap to hear ${msg.speaker} speak` : undefined}
                className={`rounded-2xl rounded-tl-sm ${bubblePad} text-left ${SPEAKER_BUBBLES[msg.speaker] || 'bg-slate-800 text-slate-200'} ${speakable ? 'cursor-pointer' : 'cursor-default'}`}
              >
                {msg.text}
                {msg.to && <span className="ml-2 text-xs opacity-60">to {msg.to}</span>}
                {speakable && <Volume2 className={`${lg ? 'h-4 w-4' : 'h-3.5 w-3.5'} ml-2 inline opacity-60`} />}
              </button>
            </li>
          );
        })}
      </ul>
    );
  };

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
          <button onClick={() => setListenOn(!listenOn)} aria-label={listenOn ? 'Stop listening' : 'Listen'} title="Listen" className={`p-1.5 rounded-lg transition-colors ${listenOn ? 'text-green-400 bg-green-500/20' : 'text-red-400 bg-red-500/10'}`}><Volume2 className="w-4 h-4" /></button>
          <button onClick={() => setExpanded(!expanded)} aria-label={expanded ? 'Exit fullscreen' : 'Expand'} title="Expand" className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors">{expanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}</button>
          <button onClick={onClose} aria-label="Close Luna Hub" title="Close" className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y px-6 py-5">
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
<div className="relative">
<img src="/assets/luna-team-banner.webp" alt="The Crescent Crew team banner" className="w-full rounded-xl border border-slate-700/60" />
<span className="badge-active absolute h-14 w-14 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: '59%', top: '60%' }} title="Luna is speaking" />
</div>
<div className="grid grid-cols-5 gap-2">
{['Linda', 'Moon', 'Luna', 'Gemini', 'Rex'].map((name) => { const lane = LUNA_LANES.find((l) => l.name === name); if (!lane) return null; return (<div key={lane.name} onClick={() => selectPerson(lane.name)} title={`Tap to talk to ${lane.name}`} className="flex cursor-pointer flex-col items-center gap-1.5"><span className={`relative flex h-12 w-12 items-center justify-center rounded-full border text-base font-bold ${lane.badge} ${lane.name === selected ? 'badge-active' : ''}`} title={`${lane.name} sender badge`}>{lane.initial}{LANE_AVATARS[lane.name] && (<img src={LANE_AVATARS[lane.name].src} alt={`${lane.name} avatar`} onError={(e) => { e.currentTarget.style.display = 'none'; }} style={{ objectPosition: LANE_AVATARS[lane.name].position }} className="absolute inset-0 h-12 w-12 rounded-full object-cover" />)}{lane.icon === 'moon' && <Moon className="absolute -bottom-1 -right-1 h-4 w-4 rounded-full bg-blue-950 p-0.5 text-sky-300" />}{lane.icon === 'heart' && <Heart className="absolute -bottom-1 -right-1 h-4 w-4 rounded-full bg-amber-950 p-0.5 text-amber-300" />}</span><span className="text-xs font-bold text-slate-300">{lane.name}</span></div>); })}
</div>
<div className="border-t border-slate-800 pt-4">
<h3 className="text-base font-bold text-white mb-3">Conversation</h3>
{renderConversation('lg')}
<p className="mt-3 text-xs text-slate-500">Tap a face up top to choose who you&apos;re talking to — they&apos;ll say their name out loud, like &apos;Hi, this is Luna.&apos; Your words go to whoever you picked, through the bridge to Luna — and her replies land back here on their own.</p>
</div>
</div>
) : (
<>
<ul className="divide-y divide-slate-800/60">
            {LUNA_LANES.map((lane) => (
              <li key={lane.name} onClick={() => selectPerson(lane.name)} title={`Tap to talk to ${lane.name}`} className="flex cursor-pointer items-center gap-3 py-2.5">
                <span className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-sm font-bold ${lane.badge} ${lane.name === selected ? 'badge-active' : ''}`} title={`${lane.name} sender badge`}>
                  {lane.initial}{LANE_AVATARS[lane.name] && (<img src={LANE_AVATARS[lane.name].src} alt={`${lane.name} avatar`} onError={(e) => { e.currentTarget.style.display = 'none'; }} style={{ objectPosition: LANE_AVATARS[lane.name].position }} className="absolute inset-0 h-9 w-9 rounded-full object-cover" />)}
                  {lane.icon === 'moon' && <Moon className="absolute -bottom-1 -right-1 h-3.5 w-3.5 rounded-full bg-blue-950 p-0.5 text-sky-300" />}
                  {lane.icon === 'heart' && <Heart className="absolute -bottom-1 -right-1 h-3.5 w-3.5 rounded-full bg-amber-950 p-0.5 text-amber-300" />}
                </span>
                <span className="w-16 shrink-0 text-sm font-bold text-sky-300">{lane.name}</span>
                <span className="text-sm text-slate-300">{lane.detail}</span>
              </li>
            ))}
          </ul>
          <div className="mt-5 border-t border-slate-800 pt-4">
<h3 className="text-sm font-bold text-white mb-3">Conversation</h3>
<p className="mb-3 text-xs text-slate-400">Talking to: <span className="font-bold text-sky-300">{selected}</span> — tap a face to switch.</p>
{renderConversation('sm')}
<p className="mt-3 text-xs text-slate-500">Tap a face up top to choose who you&apos;re talking to — they&apos;ll say their name out loud, like &apos;Hi, this is Luna.&apos; Your words go to whoever you picked, through the bridge to Luna — and her replies land back here on their own.</p>
</div>
<p className="mt-4 text-xs text-slate-500">The lane list is fixed. The conversation is live through the bridge.</p>
</>)}
        </div>
        <div className="flex justify-end gap-2 px-6 py-4 border-t border-slate-800">
          <button onClick={onClose} className="px-4 py-2 rounded-xl bg-slate-800 border border-slate-700/60 text-sm text-slate-300 hover:text-white hover:bg-slate-700/50 transition-colors">Close</button>
        </div>
      </div>
    </div>
  );
}

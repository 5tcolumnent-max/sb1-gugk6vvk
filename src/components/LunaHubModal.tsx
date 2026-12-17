import { useRef, useState } from 'react';
import { Heart, Maximize2, Mic, Minimize2, Moon, Volume2, X } from 'lucide-react';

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

export default function LunaHubModal({ onClose }: { onClose: () => void }) {
  const overlayRef = useRef<HTMLDivElement>(null); const [micOn, setMicOn] = useState(true); const [expanded, setExpanded] = useState(false); const [listenOn, setListenOn] = useState(true);

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm"
      onClick={(e) => { if (e.target === overlayRef.current) onClose(); }}
    >
      <div className={`relative w-full ${expanded ? 'max-w-3xl' : 'max-w-lg'} mx-4 bg-slate-900 border border-sky-700/50 rounded-2xl shadow-2xl`}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-sky-500/10 border border-sky-500/30">
              <Moon className="w-4 h-4 text-sky-400" />
            </div>
            <h2 className="text-lg font-bold text-white">Luna Hub</h2>
          </div>
          <div className="flex items-center gap-1.5">
          <button onClick={() => setMicOn(!micOn)} aria-label={micOn ? 'Mute microphone' : 'Talk'} title="Talk" className={`p-1.5 rounded-lg transition-colors ${micOn ? 'text-green-400 bg-green-500/20' : 'text-red-400 bg-red-500/10'}`}><Mic className="w-4 h-4" /></button>
          <button onClick={() => setListenOn(!listenOn)} aria-label={listenOn ? 'Stop listening' : 'Listen'} title="Listen" className={`p-1.5 rounded-lg transition-colors ${listenOn ? 'text-green-400 bg-green-500/20' : 'text-red-400 bg-red-500/10'}`}><Volume2 className="w-4 h-4" /></button>
          <button onClick={() => setExpanded(!expanded)} aria-label={expanded ? 'Exit fullscreen' : 'Expand'} title="Expand" className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors">{expanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}</button>
          <button onClick={onClose} aria-label="Close Luna Hub" title="Close" className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>
        </div>
        <div className="px-6 py-5">
          <p className="text-sm text-slate-400 mb-4">Everybody reads. Nobody rewrites another&apos;s notes.</p>
          {expanded ? (
<div className="space-y-4">
<div className="flex items-center gap-2 rounded-xl bg-slate-800/70 border border-slate-700/60 px-3.5 py-2.5">
<Volume2 className={`h-5 w-5 ${listenOn ? 'text-green-400' : 'text-red-400'}`} />
<span className="text-sm font-bold text-white">Now speaking: Luna</span>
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
{['Linda', 'Moon', 'Luna', 'Gemini', 'Rex'].map((name) => { const lane = LUNA_LANES.find((l) => l.name === name); if (!lane) return null; return (<div key={lane.name} className="flex flex-col items-center gap-1.5"><span className={`relative flex h-12 w-12 items-center justify-center rounded-full border text-base font-bold ${lane.badge} ${lane.active ? 'badge-active' : ''}`} title={`${lane.name} sender badge`}>{lane.initial}{LANE_AVATARS[lane.name] && (<img src={LANE_AVATARS[lane.name].src} alt={`${lane.name} avatar`} onError={(e) => { e.currentTarget.style.display = 'none'; }} style={{ objectPosition: LANE_AVATARS[lane.name].position }} className="absolute inset-0 h-12 w-12 rounded-full object-cover" />)}{lane.icon === 'moon' && <Moon className="absolute -bottom-1 -right-1 h-4 w-4 rounded-full bg-blue-950 p-0.5 text-sky-300" />}{lane.icon === 'heart' && <Heart className="absolute -bottom-1 -right-1 h-4 w-4 rounded-full bg-amber-950 p-0.5 text-amber-300" />}</span><span className="text-xs font-bold text-slate-300">{lane.name}</span></div>); })}
</div>
<div className="border-t border-slate-800 pt-4">
<h3 className="text-base font-bold text-white mb-3">Conversation</h3>
<ul className="space-y-3">
<li className="flex items-start gap-3"><span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full border bg-zinc-700 text-white border-zinc-400 text-base font-bold">F<img src="/assets/flip-profile.jpg" alt="Flip avatar" onError={(e) => { e.currentTarget.style.display = 'none'; }} style={{ objectPosition: '50% 20%' }} className="absolute inset-0 h-12 w-12 rounded-full object-cover" /></span><div className="rounded-2xl rounded-tl-sm bg-slate-800 px-4 py-3 text-base text-slate-200">Luna, can you hear me?</div></li>
<li className="flex items-start gap-3"><span className="badge-active relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full border bg-blue-900 text-sky-200 border-sky-300/60 text-base font-bold">L<img src="/assets/luna-team-banner.webp" alt="Luna avatar" onError={(e) => { e.currentTarget.style.display = 'none'; }} style={{ objectPosition: '65% 50%' }} className="absolute inset-0 h-12 w-12 rounded-full object-cover" /><Moon className="absolute -bottom-1 -right-1 h-4 w-4 rounded-full bg-blue-900 text-sky-300 border border-sky-300/60" /></span><div className="rounded-2xl rounded-tl-sm bg-sky-500/15 border border-sky-500/30 px-4 py-3 text-base text-sky-100">I hear you, Flip. The hub is open.</div></li>
<li className="flex items-start gap-3"><span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full border bg-teal-700 text-teal-100 border-teal-300/60 text-base font-bold">R<img src="/assets/rex-paw.svg" alt="Rex paw print" onError={(e) => { e.currentTarget.style.display = 'none'; }} className="absolute inset-0 h-12 w-12 rounded-full object-cover" /></span><div className="rounded-2xl rounded-tl-sm bg-teal-500/15 border border-teal-500/30 px-4 py-3 text-base text-teal-50">Hi, I&apos;m Rex. I&apos;m here to help.</div></li>
</ul>
<p className="mt-3 text-xs text-slate-500">Sample exchange. Live voice is not wired up yet. When it is, Rex will speak in a young boy&apos;s voice, about eight years old.</p>
</div>
</div>
) : (
<>
<ul className="divide-y divide-slate-800/60">
            {LUNA_LANES.map((lane) => (
              <li key={lane.name} className="flex items-center gap-3 py-2.5">
                <span className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-sm font-bold ${lane.badge} ${lane.active ? 'badge-active' : ''}`} title={`${lane.name} sender badge`}>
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
<ul className="space-y-3">
<li className="flex items-start gap-3"><span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border bg-zinc-700 text-white border-zinc-400 text-sm font-bold">F<img src="/assets/flip-profile.jpg" alt="Flip avatar" onError={(e) => { e.currentTarget.style.display = 'none'; }} style={{ objectPosition: '50% 20%' }} className="absolute inset-0 h-9 w-9 rounded-full object-cover" /></span><div className="rounded-2xl rounded-tl-sm bg-slate-800 px-3.5 py-2.5 text-sm text-slate-200">Luna, can you hear me?</div></li>
<li className="flex items-start gap-3"><span className="badge-active relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border bg-blue-900 text-sky-200 border-sky-300/60 text-sm font-bold">L<img src="/assets/luna-team-banner.webp" alt="Luna avatar" onError={(e) => { e.currentTarget.style.display = 'none'; }} style={{ objectPosition: '65% 50%' }} className="absolute inset-0 h-9 w-9 rounded-full object-cover" /><Moon className="absolute -bottom-1 -right-1 h-3.5 w-3.5 rounded-full bg-blue-900 text-sky-300 border border-sky-300/60" /></span><div className="rounded-2xl rounded-tl-sm bg-sky-500/15 border border-sky-500/30 px-3.5 py-2.5 text-sm text-sky-100">I hear you, Flip. The hub is open.</div></li>
<li className="flex items-start gap-3"><span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border bg-teal-700 text-teal-100 border-teal-300/60 text-sm font-bold">R<img src="/assets/rex-paw.svg" alt="Rex paw print" onError={(e) => { e.currentTarget.style.display = 'none'; }} className="absolute inset-0 h-9 w-9 rounded-full object-cover" /></span><div className="rounded-2xl rounded-tl-sm bg-teal-500/15 border border-teal-500/30 px-3.5 py-2.5 text-sm text-teal-50">Hi, I&apos;m Rex. I&apos;m here to help.</div></li>
</ul>
<p className="mt-3 text-xs text-slate-500">Sample exchange. Live voice is not wired up yet. When it is, Rex will speak in a young boy&apos;s voice, about eight years old.</p>
</div>
<p className="mt-4 text-xs text-slate-500">Static lane list. No live data yet.</p>
</>)}
        </div>
        <div className="flex justify-end gap-2 px-6 py-4 border-t border-slate-800">
          <button onClick={onClose} className="px-4 py-2 rounded-xl bg-slate-800 border border-slate-700/60 text-sm text-slate-300 hover:text-white hover:bg-slate-700/50 transition-colors">Close</button>
        </div>
      </div>
    </div>
  );
}

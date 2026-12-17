import { useRef, useState } from 'react';
import { Heart, Maximize2, Mic, Minimize2, Moon, X } from 'lucide-react';

const LUNA_LANES = [
  { name: 'Flip', detail: 'Owner. Reads every lane.', initial: 'F', badge: 'bg-zinc-700 text-white border-zinc-400', icon: null, active: false },
  { name: 'Luna', detail: 'Keeper of the hub.', initial: 'L', badge: 'bg-blue-900 text-sky-200 border-sky-300/60', icon: 'moon', active: true },
  { name: 'Moon', detail: 'Messenger lane.', initial: 'M', badge: 'bg-slate-200 text-slate-800 border-slate-300', icon: null, active: false },
  { name: 'Rex', detail: 'App + Prototype One.', initial: 'R', badge: 'bg-teal-700 text-teal-100 border-teal-300/60', icon: null, active: false },
  { name: 'Gemini', detail: 'Edge correspondent \u2014 messages carried by Flip.', initial: 'G', badge: 'bg-gradient-to-br from-violet-600 to-blue-500 text-white border-violet-300/60', icon: null, active: false },
  { name: 'Linda', detail: 'Through Flip only.', initial: 'L', badge: 'bg-amber-500 text-amber-950 border-amber-300', icon: 'heart', active: false },
];

export default function LunaHubModal({ onClose }: { onClose: () => void }) {
  const overlayRef = useRef<HTMLDivElement>(null); const [micOn, setMicOn] = useState(false); const [expanded, setExpanded] = useState(false);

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
          <button onClick={() => setMicOn(!micOn)} aria-label={micOn ? 'Mute microphone' : 'Talk'} title="Talk" className={`p-1.5 rounded-lg transition-colors ${micOn ? 'text-sky-300 bg-sky-500/20' : 'text-slate-400 hover:text-white hover:bg-slate-800'}`}><Mic className="w-4 h-4" /></button>
          <button onClick={() => setExpanded(!expanded)} aria-label={expanded ? 'Exit fullscreen' : 'Expand'} title="Expand" className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors">{expanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}</button>
          <button onClick={onClose} aria-label="Close Luna Hub" title="Close" className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>
        </div>
        <div className="px-6 py-5">
          <p className="text-sm text-slate-400 mb-4">Everybody reads. Nobody rewrites another&apos;s notes.</p>
          <ul className="divide-y divide-slate-800/60">
            {LUNA_LANES.map((lane) => (
              <li key={lane.name} className="flex items-center gap-3 py-2.5">
                <span className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-sm font-bold ${lane.badge} ${lane.active ? 'badge-active' : ''}`} title={`${lane.name} sender badge`}>
                  {lane.initial}
                  {lane.icon === 'moon' && <Moon className="absolute -bottom-1 -right-1 h-3.5 w-3.5 rounded-full bg-blue-950 p-0.5 text-sky-300" />}
                  {lane.icon === 'heart' && <Heart className="absolute -bottom-1 -right-1 h-3.5 w-3.5 rounded-full bg-amber-950 p-0.5 text-amber-300" />}
                </span>
                <span className="w-16 shrink-0 text-sm font-bold text-sky-300">{lane.name}</span>
                <span className="text-sm text-slate-300">{lane.detail}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-slate-500">Static lane list. No live data yet.</p>
        </div>
        <div className="flex justify-end gap-2 px-6 py-4 border-t border-slate-800">
          <button onClick={onClose} className="px-4 py-2 rounded-xl bg-slate-800 border border-slate-700/60 text-sm text-slate-300 hover:text-white hover:bg-slate-700/50 transition-colors">Close</button>
        </div>
      </div>
    </div>
  );
}

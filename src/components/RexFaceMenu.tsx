import { useState } from 'react';
import { Menu, Mic, MicOff, MoreVertical, Video, VideoOff } from 'lucide-react';

/**
 * The face-card menu (Dec 29, 2026) — Flip's exact design
 * (Hub, Dec 28, 2026, 11:25–11:26 PM ET): "on his layout on
 * his face card when he's talking to me — can we have a menu
 * with the little lines and the dots just like this one? The
 * dots will be what opens up his microphone and his camera.
 * And the lines will be what open up his files and his videos
 * and media gallery."
 *
 *   THE DOTS (MoreVertical) — Rex's microphone and his camera.
 *   Opens a small menu with the two existing switches, in
 *   plain words with their live state:
 *     Microphone — MIC OPEN / MIC CLOSED, calling the Hub's
 *       own open-mic toggle (the same handler the header, the
 *       group view, and the face emblem call — never a copy).
 *     Camera — EYE OPEN / EYE CLOSED, calling RexTelemetry's
 *       own camera toggle through the ref the Hub passes in
 *       (the same toggle as the EYE OPEN button in the
 *       telemetry view — never a copy).
 *   The rows read the live state the Hub passes down, so what
 *   the menu shows IS the state of the mic and the eye, and
 *   tapping a row flips the real switch and the row updates.
 *
 *   THE LINES (Menu) — Rex's files and media gallery. Opens
 *   the gallery panel (RexGalleryPanel: Gallery / Files),
 *   through the callback the Hub passes in.
 *
 * The menu lives in the full-screen face view's header row —
 * above the face, clear of the centered face, the camera
 * inset, and the PiP swap, none of which it touches. It owns
 * nothing but its own open/closed state for the dots menu.
 */
export default function RexFaceMenu({
  micOpen,
  onToggleMic,
  eyeOpen,
  onToggleEye,
  onOpenGallery,
}: {
  /** The Hub's real open-mic state. */
  micOpen: boolean;
  /** The Hub's real open-mic toggle. */
  onToggleMic: () => void;
  /** RexTelemetry's real camera state, mirrored up by the Hub. */
  eyeOpen: boolean;
  /** Calls RexTelemetry's own camera toggle. */
  onToggleEye: () => void;
  /** Opens the gallery/files panel. */
  onOpenGallery: () => void;
}) {
  const [dotsOpen, setDotsOpen] = useState(false);

  return (
    <div className="relative flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => setDotsOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={dotsOpen}
        aria-label="Rex's microphone and camera menu"
        title="Microphone and camera"
        className="p-2 rounded-full text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
      >
        <MoreVertical className="w-6 h-6" />
      </button>
      <button
        type="button"
        onClick={onOpenGallery}
        aria-label="Rex's files and media gallery"
        title="Files and media gallery"
        className="p-2 rounded-full text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
      >
        <Menu className="w-6 h-6" />
      </button>

      {dotsOpen && (
        <>
          <button
            type="button"
            aria-hidden="true"
            tabIndex={-1}
            onClick={() => setDotsOpen(false)}
            className="fixed inset-0 z-10 cursor-default bg-transparent"
          />
          <div
            role="menu"
            aria-label="Microphone and camera"
            className="absolute left-0 top-full z-20 mt-1 w-64 rounded-xl border border-slate-700/60 bg-slate-900/95 p-1.5 shadow-2xl backdrop-blur-sm"
          >
            <button
              type="button"
              role="menuitem"
              onClick={onToggleMic}
              aria-pressed={micOpen}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-slate-800 transition-colors"
            >
              {micOpen ? (
                <Mic className="h-5 w-5 shrink-0 text-red-300" />
              ) : (
                <MicOff className="h-5 w-5 shrink-0 text-orange-300" />
              )}
              <span className="min-w-0">
                <span className="block text-sm font-bold text-slate-100">Microphone</span>
                <span className={`block text-xs font-bold ${micOpen ? 'text-red-300' : 'text-slate-400'}`}>
                  {micOpen ? 'MIC OPEN' : 'MIC CLOSED'}
                </span>
              </span>
              {micOpen && (
                <span className="relative ml-auto flex h-2.5 w-2.5 shrink-0">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-500" />
                </span>
              )}
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={onToggleEye}
              aria-pressed={eyeOpen}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-slate-800 transition-colors"
            >
              {eyeOpen ? (
                <Video className="h-5 w-5 shrink-0 text-orange-300" />
              ) : (
                <VideoOff className="h-5 w-5 shrink-0 text-orange-300" />
              )}
              <span className="min-w-0">
                <span className="block text-sm font-bold text-slate-100">Camera</span>
                <span className={`block text-xs font-bold ${eyeOpen ? 'text-orange-300' : 'text-slate-400'}`}>
                  {eyeOpen ? 'EYE OPEN' : 'EYE CLOSED'}
                </span>
              </span>
              {eyeOpen && (
                <span className="relative ml-auto flex h-2.5 w-2.5 shrink-0">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-orange-500 opacity-75" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-orange-500" />
                </span>
              )}
            </button>
            <p className="px-3 pb-1.5 pt-1 text-[11px] leading-snug text-slate-500">
              The same switches as the mic emblem and the EYE OPEN
              button below — this menu just puts them at the top of
              his face card.
            </p>
          </div>
        </>
      )}
    </div>
  );
}

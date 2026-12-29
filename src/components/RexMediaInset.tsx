import { useCallback, useEffect, useRef, useState } from 'react';
import { FileAudio, FileVideo, Images, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { parseGalleryRows } from '../lib/rexBank';
import {
  faceMediaCaption,
  faceMediaTap,
  faceMediaTitle,
  pickFaceMediaItem,
  type FaceMediaView,
} from '../lib/rexMedia';

/**
 * Rex's media inset — the little media view on his face card
 * (Dec 29, 2026). Flip's design (~8:37 AM): the media display
 * belongs on the face card, working like the eye — a small view
 * that expands when tapped — "somewhere where it's not going to
 * interfere with anything else, especially with that chat box."
 *
 * Placement is the design: the inset floats at the TOP-RIGHT of
 * the face view. The eye's camera inset owns the top-left, the
 * face is centered, the mic emblem and the eye toggle sit at the
 * bottom, and the chat box (moved onto the face card in this same
 * batch) is the bottom bar — the inset touches none of them.
 *
 * What it shows is the newest media item from the same bank
 * registry the gallery panel reads (bridge_files, parsed by
 * ../lib/rexBank) — the model in ../lib/rexMedia decides the
 * item and the tap routing:
 *   playable item  → tap expands an in-app player right here;
 *   pointer-only   → tap opens the full gallery (the lines' panel);
 *   nothing yet    → the inset says so, and a tap opens the
 *                    gallery so Flip sees the honest empty state.
 * The read is the gallery's own pattern (same table, same RLS,
 * same 30-second poll while the face is open) — no new keys, no
 * new service, nothing uploaded or recorded, ever.
 */

const mediaDb = supabase as unknown as {
  from: (table: string) => any;
};

const POLL_MS = 30000;

export default function RexMediaInset({
  onOpenGallery,
}: {
  /** Opens Rex's gallery & files panel (the face menu's lines). */
  onOpenGallery: () => void;
}) {
  const [items, setItems] = useState<ReturnType<typeof parseGalleryRows>>([]);
  const [view, setView] = useState<FaceMediaView>('inset');
  const mountedRef = useRef(true);

  const refresh = useCallback(async () => {
    const { data, error } = await mediaDb
      .from('bridge_files')
      .select('workspace_path, file_name, description, file_kind, created_at')
      .order('created_at', { ascending: false })
      .limit(200);
    if (!mountedRef.current || error || !data) return;
    setItems(parseGalleryRows(data));
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void refresh();
    const timer = window.setInterval(() => void refresh(), POLL_MS);
    return () => {
      mountedRef.current = false;
      window.clearInterval(timer);
    };
  }, [refresh]);

  const item = pickFaceMediaItem(items);

  // If the item the expanded player was showing leaves the
  // registry (or stops being playable), fall back to the inset —
  // never leave a player open on nothing.
  useEffect(() => {
    if (view === 'expanded' && (!item || !item.playable)) setView('inset');
  }, [view, item]);

  const handleTap = () => {
    const tap = faceMediaTap(item);
    if (tap === 'expand') setView('expanded');
    else if (tap === 'open-gallery') onOpenGallery();
  };

  if (view === 'expanded' && item && item.playable) {
    return (
      <div
        className="absolute right-3 top-3 z-20 w-[min(78vw,400px)] rounded-xl border-2 border-orange-500/60 bg-slate-900/95 p-3 shadow-xl backdrop-blur-sm"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-2">
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-bold text-slate-100">{faceMediaTitle(item)}</span>
            <span className="block text-xs uppercase tracking-wide text-slate-500">{item.kind} — playing on Rex&apos;s face card</span>
          </span>
          <button
            type="button"
            onClick={() => setView('inset')}
            aria-label="Shrink Rex's media back to the small view"
            title="Back to the small view"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {item.kind === 'video' && (
          <video
            src={item.pointer}
            controls
            playsInline
            className="mt-2 w-full rounded-lg border border-slate-700/60 bg-black"
          />
        )}
        {item.kind === 'audio' && (
          <audio src={item.pointer} controls className="mt-2 w-full" />
        )}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); handleTap(); }}
      aria-label={item ? `Rex's media: ${item.name}. ${faceMediaCaption(item)}` : `Rex's media. ${faceMediaCaption(null)}`}
      title={faceMediaCaption(item)}
      className="absolute right-3 top-3 z-20 flex w-36 items-center gap-2 rounded-xl border-2 border-orange-500/60 bg-slate-900/85 px-2.5 py-2 text-left shadow-xl backdrop-blur-sm transition-colors hover:bg-slate-900"
    >
      {item?.kind === 'audio' ? (
        <FileAudio className="h-6 w-6 shrink-0 text-orange-300" />
      ) : item?.kind === 'video' ? (
        <FileVideo className="h-6 w-6 shrink-0 text-orange-300" />
      ) : (
        <Images className="h-6 w-6 shrink-0 text-orange-300" />
      )}
      <span className="min-w-0">
        <span className="block truncate text-xs font-bold text-slate-100">
          {item ? item.name : "Rex's media"}
        </span>
        <span className="block text-[10px] leading-tight text-slate-400">
          {faceMediaCaption(item)}
        </span>
      </span>
    </button>
  );
}

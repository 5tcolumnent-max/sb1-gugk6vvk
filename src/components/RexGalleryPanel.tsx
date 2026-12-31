import { useCallback, useEffect, useRef, useState } from 'react';
import { FileAudio, FileQuestion, FileVideo, Image as ImageIcon, X } from 'lucide-react';
import {
  GALLERY_EMPTY_TEXT,
  loadGalleryItems,
  type GalleryItem,
} from '../lib/rexBank';

/**
 * Rex's media panel — his gallery and his files (Dec 29, 2026).
 *
 * Flip's commission (Dec 28, 2026, ~6:50 PM ET): a little
 * playback panel in the app, so when Rex is told to research
 * something he brings back videos, audio and clippings as
 * tappable cards right there — tap to expand and play in the
 * app, no leaving. And his face-card design (~11:25 PM ET):
 * "the lines will be what open up his files and his videos
 * and media gallery" — this panel is what the lines open.
 *
 * Data source (v1): the bank's file/gallery registry — the
 * bridge_files rows carrying the `rexbank` marker, written
 * from Luna's side by rex_knowledge.register_file. The panel
 * reads them through the same authenticated bridge path the
 * Hub and the other panels already use (this app's own
 * session, the table's existing RLS — no new keys, no new
 * service) and parses them with the same rules the bank uses
 * (../lib/rexBank mirrors rex_knowledge.parse_gallery).
 *
 * Two views of the one registry:
 *   Gallery — media cards. A card whose pointer is a playable
 *     http(s) media URL expands an in-app player (HTML5 video
 *     / audio with controls) right in the panel. A card whose
 *     pointer is not playable shows as a file card with its
 *     location text — the file itself lives in Rex's house;
 *     the registry carries the pointer, honestly labeled.
 *   Files — the whole registry as a plain list: name, kind,
 *     and where it lives.
 *
 * Honest states, like every panel here: while the registry is
 * being read the panel says so; if it cannot be read, it says
 * that and offers Refresh (nothing retries behind Flip's
 * back beyond the panel's own slow poll, the same pattern as
 * the Ask Luna panel); and an empty registry says "Nothing in
 * Rex's gallery yet" — there is no sample media, ever.
 */

const POLL_MS = 30000;

type LoadState =
  | { kind: 'loading' }
  | { kind: 'ready' }
  | { kind: 'unavailable'; message: string };

function KindIcon({ kind }: { kind: GalleryItem['kind'] }) {
  if (kind === 'video') return <FileVideo className="h-5 w-5 text-orange-300" />;
  if (kind === 'audio') return <FileAudio className="h-5 w-5 text-orange-300" />;
  if (kind === 'image') return <ImageIcon className="h-5 w-5 text-orange-300" />;
  return <FileQuestion className="h-5 w-5 text-slate-400" />;
}

export default function RexGalleryPanel({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<'gallery' | 'files'>('gallery');
  const [items, setItems] = useState<GalleryItem[]>([]);
  const [load, setLoad] = useState<LoadState>({ kind: 'loading' });
  const [expanded, setExpanded] = useState<string | null>(null);
  const mountedRef = useRef(true);

  const refresh = useCallback(async () => {
    const data = await loadGalleryItems();
    if (!mountedRef.current) return;
    if (!data) {
      setLoad({
        kind: 'unavailable',
        message:
          'The gallery could not be read just now. Nothing was ' +
          'retried automatically — tap Refresh to try again.',
      });
      return;
    }
    setItems(data);
    setLoad({ kind: 'ready' });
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

  const media = items.filter((i) => i.kind !== 'file');
  const galleryItems = tab === 'gallery' ? media : items;

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="flex max-h-[92dvh] w-full max-w-lg flex-col rounded-2xl border border-orange-700/50 bg-slate-900 shadow-2xl">
        <div className="flex flex-none items-center justify-between px-5 py-4 border-b border-slate-800">
          <h2 className="text-lg font-bold text-white">Rex&rsquo;s gallery &amp; files</h2>
          <button
            onClick={onClose}
            aria-label="Close Rex's gallery"
            title="Close"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-none items-center gap-2 px-5 pt-4">
          <button
            type="button"
            onClick={() => setTab('gallery')}
            aria-pressed={tab === 'gallery'}
            className={`px-3.5 py-1.5 rounded-full border text-sm font-bold transition-colors ${tab === 'gallery' ? 'text-orange-200 bg-orange-500/15 border-orange-500/40' : 'text-slate-300 bg-slate-800 border-slate-700/60 hover:text-white'}`}
          >
            Gallery
          </button>
          <button
            type="button"
            onClick={() => setTab('files')}
            aria-pressed={tab === 'files'}
            className={`px-3.5 py-1.5 rounded-full border text-sm font-bold transition-colors ${tab === 'files' ? 'text-orange-200 bg-orange-500/15 border-orange-500/40' : 'text-slate-300 bg-slate-800 border-slate-700/60 hover:text-white'}`}
          >
            Files
          </button>
          <button
            type="button"
            onClick={() => void refresh()}
            className="ml-auto px-3 py-1.5 rounded-lg border border-slate-600 bg-slate-800 text-sm font-medium text-slate-100"
          >
            Refresh
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y px-5 py-4">
          {load.kind === 'loading' && (
            <p className="text-sm text-slate-400">Reading Rex&rsquo;s gallery…</p>
          )}

          {load.kind === 'unavailable' && (
            <p className="text-sm leading-relaxed text-red-300/90" role="alert">
              {load.message}
            </p>
          )}

          {load.kind === 'ready' && items.length === 0 && (
            <p className="text-sm text-slate-400">{GALLERY_EMPTY_TEXT}</p>
          )}

          {load.kind === 'ready' && items.length > 0 && galleryItems.length === 0 && (
            <p className="text-sm text-slate-400">
              No videos or audio in Rex&rsquo;s gallery yet — his files are
              under the Files tab.
            </p>
          )}

          {tab === 'gallery' && galleryItems.length > 0 && (
            <ul className="space-y-3">
              {galleryItems.map((item, i) => {
                const key = `${item.pointer}-${i}`;
                const isOpen = expanded === key;
                return (
                  <li key={key} className="rounded-xl border border-slate-700/60 bg-slate-900/60 p-3">
                    <button
                      type="button"
                      onClick={() => item.playable && setExpanded(isOpen ? null : key)}
                      aria-expanded={item.playable ? isOpen : undefined}
                      className="flex w-full items-center gap-3 text-left"
                    >
                      <KindIcon kind={item.kind} />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-slate-100">{item.name}</span>
                        <span className="block text-xs uppercase tracking-wide text-slate-500">{item.kind}</span>
                      </span>
                      {item.playable && (
                        <span className="ml-auto shrink-0 text-xs font-bold text-orange-300">
                          {isOpen ? 'Close' : item.kind === 'image' ? 'View here' : 'Play here'}
                        </span>
                      )}
                    </button>
                    {isOpen && item.playable && item.kind === 'video' && (
                      <video
                        src={item.pointer}
                        controls
                        playsInline
                        className="mt-3 w-full rounded-lg border border-slate-700/60 bg-black"
                      />
                    )}
                    {isOpen && item.playable && item.kind === 'image' && (
                      <img
                        src={item.pointer}
                        alt={item.name}
                        className="mt-3 max-h-[60dvh] w-full rounded-lg border border-slate-700/60 bg-black object-contain"
                      />
                    )}
                    {isOpen && item.playable && item.kind === 'audio' && (
                      <audio src={item.pointer} controls className="mt-3 w-full" />
                    )}
                    {!item.playable && (
                      <p className="mt-2 break-all text-xs text-slate-400">
                        Lives at: {item.pointer}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {tab === 'files' && galleryItems.length > 0 && (
            <ul className="divide-y divide-slate-800/60">
              {galleryItems.map((item, i) => (
                <li key={`${item.pointer}-${i}`} className="flex items-center gap-3 py-2.5">
                  <KindIcon kind={item.kind} />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-slate-100">{item.name}</span>
                    <span className="block break-all text-xs text-slate-400">{item.pointer}</span>
                  </span>
                  <span className="ml-auto shrink-0 text-xs uppercase tracking-wide text-slate-500">{item.kind}</span>
                </li>
              ))}
            </ul>
          )}

          {load.kind === 'ready' && items.length > 0 && (
            <p className="mt-4 text-xs text-slate-500">
              These are the files in Rex&rsquo;s bank, plus the photos
              Rex&rsquo;s eye saved. Media with a playable link plays right
              here; everything else shows where it lives in his house.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, Eye, FileAudio, FileQuestion, FileText, FileVideo, Image as ImageIcon, X } from 'lucide-react';
import RexCommandCenter from './RexCommandCenter';
import RexEyesView from './RexEyesView';
import {
  GALLERY_EMPTY_TEXT,
  loadGalleryItems,
  type GalleryItem,
} from '../lib/rexBank';
import {
  NOT_OWNER_TEXT,
  formatWhen,
  loadViewerLists,
  missingContentNote,
  type ViewerItem,
  type ViewerLists,
} from '../lib/rexFileViewer';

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
 * Opening (Dec 31, 2026, Flip as creator): every card and row is
 * tappable and opens a reader over the panel. It shows the full
 * text when the bridge holds it, the stored file when there is a
 * storage object or playable link, and otherwise the description
 * and details with a plain note that the full document was not
 * saved to the bridge. Bank (drops and visual memories) and
 * Knowledge notes are listed in their own tabs and open the same
 * way. Only Flip's signed-in account can open them.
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

type Tab = 'eyes' | 'command' | 'gallery' | 'files' | 'bank' | 'knowledge';

function KindIcon({ kind }: { kind: GalleryItem['kind'] }) {
  if (kind === 'video') return <FileVideo className="h-5 w-5 text-orange-300" />;
  if (kind === 'audio') return <FileAudio className="h-5 w-5 text-orange-300" />;
  if (kind === 'image') return <ImageIcon className="h-5 w-5 text-orange-300" />;
  return <FileQuestion className="h-5 w-5 text-slate-400" />;
}

function ViewerIcon({ item }: { item: ViewerItem }) {
  if (item.mediaKind === 'video') return <FileVideo className="h-5 w-5 text-orange-300" />;
  if (item.mediaKind === 'audio') return <FileAudio className="h-5 w-5 text-orange-300" />;
  if (item.mediaKind === 'image') return <ImageIcon className="h-5 w-5 text-orange-300" />;
  if (item.source !== 'bridge_file') return <FileText className="h-5 w-5 text-orange-300" />;
  return <FileQuestion className="h-5 w-5 text-slate-400" />;
}

function linkify(text: string) {
  const parts = text.split(/(https?:\/\/[^\s]+)/g);
  return parts.map((p, i) =>
    /^https?:\/\//i.test(p) ? (
      <a key={i} href={p} target="_blank" rel="noopener noreferrer" className="text-sky-300 underline break-all">
        {p}
      </a>
    ) : (
      <span key={i}>{p}</span>
    ),
  );
}

function FileReader({ item, onClose }: { item: ViewerItem; onClose: () => void }) {
  const missing = missingContentNote(item);
  return (
    <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/80 backdrop-blur-sm p-3">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={item.name}
        className="flex max-h-[94dvh] w-full max-w-2xl flex-col rounded-2xl border border-orange-700/50 bg-slate-900 shadow-2xl"
      >
        <div className="flex flex-none items-start justify-between gap-3 px-5 py-4 border-b border-slate-800">
          <div className="min-w-0">
            <h3 className="break-words text-base font-bold text-white">{item.name}</h3>
            <p className="text-xs uppercase tracking-wide text-slate-500">{item.kind}</p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close this file"
            title="Close"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y px-5 py-4 space-y-4">
          {item.mediaUrl && item.mediaKind === 'image' && (
            <img
              src={item.mediaUrl}
              alt={item.name}
              className="max-h-[65dvh] w-full rounded-lg border border-slate-700/60 bg-black object-contain"
            />
          )}
          {item.mediaUrl && item.mediaKind === 'video' && (
            <video src={item.mediaUrl} controls playsInline className="w-full rounded-lg border border-slate-700/60 bg-black" />
          )}
          {item.mediaUrl && item.mediaKind === 'audio' && <audio src={item.mediaUrl} controls className="w-full" />}
          {item.mediaUrl && (
            <a
              href={item.mediaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block rounded-lg border border-slate-600 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-100"
            >
              Open full size
            </a>
          )}

          {item.text && (
            <pre className="whitespace-pre-wrap break-words rounded-lg border border-slate-700/60 bg-slate-950/60 p-3 font-sans text-sm leading-relaxed text-slate-100">
              {linkify(item.text)}
            </pre>
          )}

          {item.description && item.source !== 'bank_note' && (
            <div>
              <p className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-500">Description</p>
              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-200">{item.description}</p>
            </div>
          )}

          {missing && (
            <p className="rounded-lg border border-amber-600/40 bg-amber-500/10 px-3 py-2 text-sm leading-relaxed text-amber-200">
              {missing}
            </p>
          )}

          {item.details.length > 0 && (
            <dl className="space-y-1.5 border-t border-slate-800 pt-3 text-xs">
              {item.details.map((d) => (
                <div key={d.label} className="flex flex-col gap-0.5 sm:flex-row sm:gap-2">
                  <dt className="shrink-0 font-bold uppercase tracking-wide text-slate-500 sm:w-32">{d.label}</dt>
                  <dd className="break-all text-slate-300">{d.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </div>
    </div>
  );
}

function NoteList({ items, empty, onOpen }: { items: ViewerItem[]; empty: string; onOpen: (i: ViewerItem) => void }) {
  if (items.length === 0) return <p className="text-sm text-slate-400">{empty}</p>;
  return (
    <ul className="divide-y divide-slate-800/60">
      {items.map((item) => (
        <li key={item.key}>
          <button
            type="button"
            onClick={() => onOpen(item)}
            className="flex w-full items-center gap-3 py-2.5 text-left hover:bg-slate-800/40"
          >
            <ViewerIcon item={item} />
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-slate-100">{item.name}</span>
              <span className="block text-xs text-slate-400">
                {item.kind} · {formatWhen(item.created_at)}
              </span>
            </span>
            <span className="ml-auto shrink-0 text-xs font-bold text-orange-300">Open</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export default function RexGalleryPanel({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('gallery');
  const [items, setItems] = useState<GalleryItem[]>([]);
  const [load, setLoad] = useState<LoadState>({ kind: 'loading' });
  const [expanded, setExpanded] = useState<string | null>(null);
  const [lists, setLists] = useState<ViewerLists | null>(null);
  const [viewerState, setViewerState] = useState<'loading' | 'ready' | 'not-owner' | 'unavailable'>('loading');
  const [open, setOpen] = useState<ViewerItem | null>(null);
  const mountedRef = useRef(true);

  const refresh = useCallback(async () => {
    const [data, viewer] = await Promise.all([loadGalleryItems(), loadViewerLists()]);
    if (!mountedRef.current) return;
    if (viewer === 'not-owner') {
      setViewerState('not-owner');
      setLists(null);
    } else if (!viewer) {
      setViewerState('unavailable');
    } else {
      setLists(viewer);
      setViewerState('ready');
      setOpen((prev) => {
        if (!prev) return prev;
        const all = [...viewer.files, ...viewer.bank, ...viewer.knowledge];
        return all.find((v) => v.key === prev.key) ?? prev;
      });
    }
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

  // Match a gallery card to its viewer record: bridge files by path,
  // eye photos by their storage path (unsigned) or by name + time.
  const findViewer = (item: GalleryItem): ViewerItem | null => {
    if (!lists) return null;
    const byPointer = lists.files.find((v) => v.pointer && v.pointer === item.pointer);
    if (byPointer) return byPointer;
    const byUrl = lists.files.find(
      (v) => v.source === 'eye_photo' && v.mediaUrl && v.mediaUrl === item.pointer,
    );
    if (byUrl) return byUrl;
    return (
      lists.files.find((v) => v.name === item.name && v.created_at === item.created_at) ?? null
    );
  };

  const openItem = (item: GalleryItem) => {
    const v = findViewer(item);
    if (v) {
      setOpen(v);
      return;
    }
    // Viewer record not loaded: still show what the card knows.
    setOpen({
      key: 'card:' + item.pointer,
      source: 'bridge_file',
      name: item.name,
      kind: item.kind,
      created_at: item.created_at,
      pointer: item.pointer,
      description: '',
      text: null,
      mediaUrl: item.playable ? item.pointer : null,
      mediaKind: item.kind === 'file' ? null : item.kind,
      details: [
        { label: 'Where it lives', value: item.pointer },
        { label: 'Added', value: formatWhen(item.created_at) },
      ].filter((d) => d.value),
    });
  };

  const tabClass = (t: Tab) =>
    `px-3.5 py-1.5 rounded-full border text-sm font-bold transition-colors ${tab === t ? 'text-orange-200 bg-orange-500/15 border-orange-500/40' : 'text-slate-300 bg-slate-800 border-slate-700/60 hover:text-white'}`;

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

        <div className="flex flex-none items-center gap-2 overflow-x-auto px-5 pt-4">
          <button type="button" onClick={() => setTab('eyes')} aria-pressed={tab === 'eyes'} className={tabClass('eyes')}>
            <span className="inline-flex items-center gap-1.5"><Eye className="w-3.5 h-3.5" />Eyes</span>
          </button>
          <button type="button" onClick={() => setTab('command')} aria-pressed={tab === 'command'} className={tabClass('command')}>
            <span className="inline-flex items-center gap-1.5"><Activity className="w-3.5 h-3.5" />Command</span>
          </button>
          <button type="button" onClick={() => setTab('gallery')} aria-pressed={tab === 'gallery'} className={tabClass('gallery')}>
            Gallery
          </button>
          <button type="button" onClick={() => setTab('files')} aria-pressed={tab === 'files'} className={tabClass('files')}>
            Files
          </button>
          <button type="button" onClick={() => setTab('bank')} aria-pressed={tab === 'bank'} className={tabClass('bank')}>
            Bank
          </button>
          <button type="button" onClick={() => setTab('knowledge')} aria-pressed={tab === 'knowledge'} className={tabClass('knowledge')}>
            Knowledge
          </button>
          <button
            type="button"
            onClick={() => void refresh()}
            className="ml-auto shrink-0 px-3 py-1.5 rounded-lg border border-slate-600 bg-slate-800 text-sm font-medium text-slate-100"
          >
            Refresh
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y px-5 py-4">
          {viewerState === 'not-owner' && (
            <p className="mb-3 text-sm leading-relaxed text-red-300/90" role="alert">
              {NOT_OWNER_TEXT}
            </p>
          )}

          {tab === 'eyes' && <RexEyesView />}
          {tab === 'command' && <RexCommandCenter onOpenEyes={() => setTab('eyes')} />}

          {(tab === 'gallery' || tab === 'files') && (
            <>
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
                          onClick={() => {
                            if (item.playable) setExpanded(isOpen ? null : key);
                            else openItem(item);
                          }}
                          aria-expanded={item.playable ? isOpen : undefined}
                          className="flex w-full items-center gap-3 text-left"
                        >
                          <KindIcon kind={item.kind} />
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-semibold text-slate-100">{item.name}</span>
                            <span className="block text-xs uppercase tracking-wide text-slate-500">{item.kind}</span>
                          </span>
                          <span className="ml-auto shrink-0 text-xs font-bold text-orange-300">
                            {item.playable
                              ? isOpen
                                ? 'Close'
                                : item.kind === 'image'
                                  ? 'View here'
                                  : 'Play here'
                              : 'Open'}
                          </span>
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
                        {item.playable && (
                          <button
                            type="button"
                            onClick={() => openItem(item)}
                            className="mt-2 text-xs font-bold text-orange-300 underline"
                          >
                            Details
                          </button>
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
                    <li key={`${item.pointer}-${i}`}>
                      <button
                        type="button"
                        onClick={() => openItem(item)}
                        className="flex w-full items-center gap-3 py-2.5 text-left hover:bg-slate-800/40"
                      >
                        <KindIcon kind={item.kind} />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold text-slate-100">{item.name}</span>
                          <span className="block break-all text-xs text-slate-400">{item.pointer}</span>
                        </span>
                        <span className="ml-auto shrink-0 text-xs font-bold text-orange-300">Open</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {load.kind === 'ready' && items.length > 0 && (
                <p className="mt-4 text-xs text-slate-500">
                  These are the files in Rex&rsquo;s bank, plus the photos
                  Rex&rsquo;s eye saved. Tap any of them to open it. Media with a
                  playable link plays right here; when a file itself was never
                  saved to the bridge, opening it shows its description and
                  where it lives.
                </p>
              )}
            </>
          )}

          {tab === 'bank' && (
            <>
              {viewerState === 'loading' && <p className="text-sm text-slate-400">Reading Rex&rsquo;s Bank…</p>}
              {viewerState === 'unavailable' && (
                <p className="text-sm leading-relaxed text-red-300/90" role="alert">
                  Rex&rsquo;s Bank could not be read just now. Tap Refresh to try again.
                </p>
              )}
              {viewerState === 'ready' && lists && (
                <NoteList
                  items={lists.bank}
                  empty="Nothing has been dropped into Rex's Bank yet."
                  onOpen={setOpen}
                />
              )}
            </>
          )}

          {tab === 'knowledge' && (
            <>
              {viewerState === 'loading' && <p className="text-sm text-slate-400">Reading Rex&rsquo;s knowledge…</p>}
              {viewerState === 'unavailable' && (
                <p className="text-sm leading-relaxed text-red-300/90" role="alert">
                  Rex&rsquo;s knowledge notes could not be read just now. Tap Refresh to try again.
                </p>
              )}
              {viewerState === 'ready' && lists && (
                <NoteList items={lists.knowledge} empty="No knowledge notes yet." onOpen={setOpen} />
              )}
            </>
          )}
        </div>
      </div>
      {open && viewerState !== 'not-owner' && <FileReader item={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

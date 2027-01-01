import { useEffect, useState } from 'react';
import { signedMediaUrl, type ChatMediaItem } from '../lib/rexChatMedia';

// Pictures and videos attached to a chat line (Jan 1, 2027). The bucket
// is private, so each file is shown through a short-lived signed URL
// that only Flip's signed-in session can create.

function useSignedUrl(path: string | undefined): { url: string | null; failed: boolean } {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    setUrl(null);
    setFailed(false);
    if (!path) return;
    signedMediaUrl(path)
      .then((u) => { if (!live) return; if (u) setUrl(u); else setFailed(true); })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [path]);
  return { url, failed };
}

function MediaTile({ item, large }: { item: ChatMediaItem; large: boolean }) {
  const main = useSignedUrl(item.path);
  const poster = useSignedUrl(item.kind === 'video' ? item.poster : undefined);
  const [open, setOpen] = useState(false);
  const box = large ? 'max-h-80' : 'max-h-56';

  if (main.failed) {
    return (
      <span className="inline-block rounded-lg border border-slate-600 bg-slate-900/60 px-2 py-1 text-xs text-slate-300">
        {item.kind === 'video' ? 'Video' : 'Picture'}{item.name ? ' "' + item.name + '"' : ''} couldn't be opened.
      </span>
    );
  }
  if (!main.url) {
    return <span className={'inline-block animate-pulse rounded-lg bg-slate-700/60 ' + (large ? 'h-40 w-56' : 'h-28 w-40')} aria-label="Loading attachment" />;
  }
  if (item.kind === 'video') {
    return (
      <video
        src={main.url}
        poster={poster.url ?? undefined}
        controls
        playsInline
        preload="metadata"
        className={'block w-full max-w-sm rounded-lg border border-orange-500/30 bg-black ' + box}
      />
    );
  }
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="block" title="Tap to see full size" aria-label={'Open picture' + (item.name ? ' ' + item.name : '')}>
        <img
          src={main.url}
          alt={item.name || 'Picture sent to Rex'}
          className={'block max-w-full rounded-lg border border-orange-500/30 object-contain ' + box}
        />
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Picture full size"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/90 p-3"
        >
          <img src={main.url} alt={item.name || 'Picture sent to Rex'} className="max-h-full max-w-full object-contain" />
          <button type="button" onClick={() => setOpen(false)} className="absolute right-3 top-3 rounded-full bg-slate-800/90 px-3 py-1 text-sm font-bold text-white">Close</button>
        </div>
      )}
    </>
  );
}

export default function RexChatMedia({ items, large }: { items: ChatMediaItem[]; large: boolean }) {
  if (!items.length) return null;
  return (
    <div className="mb-1.5 flex flex-wrap gap-2">
      {items.map((item, i) => (
        <MediaTile key={item.path + i} item={item} large={large} />
      ))}
    </div>
  );
}

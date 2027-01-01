import { useState } from 'react';
import { ExternalLink, Mail, Play } from 'lucide-react';
import { isAllowedEmailRecipient, type RexCard } from '../lib/rexCards';

export default function RexCardView({
  card,
  compact = false,
}: {
  card: RexCard;
  compact?: boolean;
}) {
  if (card.type === 'link') {
    return (
      <div
        className={`rounded-xl border border-sky-500/40 bg-slate-900/90 text-left ${compact ? 'px-3 py-2' : 'px-3.5 py-2.5'}`}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-sky-100">{card.label}</p>
            <p className="truncate text-[11px] text-slate-400">{card.host}</p>
          </div>
          <a
            href={card.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-sky-400/50 bg-sky-600/80 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-600 transition-colors"
          >
            <span>Open</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    );
  }

  if (card.type === 'email') {
    // Defense-in-depth: never render a mailto card for a non-allowlisted address.
    if (!isAllowedEmailRecipient(card.to)) return null;
    return (
      <div
        className={`rounded-xl border border-orange-500/40 bg-slate-900/90 text-left ${compact ? 'px-3 py-2' : 'px-3.5 py-2.5'}`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <p className="truncate text-xs font-bold text-orange-100">
              Email to {card.to}
            </p>
            {card.subject && (
              <p className="truncate text-[11px] font-medium text-slate-200">
                {card.subject}
              </p>
            )}
            {card.body && (
              <p className={`whitespace-pre-wrap break-words text-[11px] text-slate-400 ${compact ? 'line-clamp-2' : 'line-clamp-4'}`}>
                {card.body}
              </p>
            )}
          </div>
          <a
            href={card.url}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-orange-400/50 bg-orange-600/80 px-3 py-1.5 text-xs font-bold text-white hover:bg-orange-600 transition-colors"
          >
            <Mail className="h-3.5 w-3.5" />
            <span>Open in my mail</span>
          </a>
        </div>
      </div>
    );
  }

  if (card.type === 'youtube') {
    return <RexYouTubePlayer card={card} compact={compact} />;
  }

  return null;
}

// Tap-to-play YouTube player inside the chat (Jan 1, 2027). Shows the
// video thumbnail first; the youtube-nocookie iframe loads only after
// Flip taps play, so nothing autoplays and the chat stays light.
function RexYouTubePlayer({
  card,
  compact,
}: {
  card: Extract<RexCard, { type: 'youtube' }>;
  compact: boolean;
}) {
  const [playing, setPlaying] = useState(false);
  const thumb = `https://i.ytimg.com/vi/${card.videoId}/hqdefault.jpg`;
  const embed = `https://www.youtube-nocookie.com/embed/${card.videoId}?autoplay=1&playsinline=1&rel=0`;
  return (
    <div
      data-rex-youtube={card.videoId}
      className={`overflow-hidden rounded-xl border border-red-500/40 bg-slate-900/90 text-left`}
    >
      <div className="relative aspect-video w-full bg-black">
        {playing ? (
          <iframe
            src={embed}
            title={card.title}
            className="absolute inset-0 h-full w-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        ) : (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setPlaying(true);
            }}
            aria-label={`Play ${card.title} on YouTube`}
            className="group absolute inset-0 h-full w-full"
          >
            <img src={thumb} alt={card.title} loading="lazy" className="h-full w-full object-cover opacity-90" />
            <span className="absolute inset-0 flex items-center justify-center">
              <span className="flex h-12 w-16 items-center justify-center rounded-xl bg-red-600/90 shadow-lg transition-colors group-hover:bg-red-600">
                <Play className="h-6 w-6 fill-white text-white" />
              </span>
            </span>
          </button>
        )}
      </div>
      <div className={`flex items-center justify-between gap-3 ${compact ? 'px-3 py-2' : 'px-3.5 py-2.5'}`}>
        <div className="min-w-0">
          <p className="truncate text-xs font-bold text-red-100">{card.title}</p>
          <p className="truncate text-[11px] text-slate-400">{card.channel ? `${card.channel} · YouTube` : 'YouTube'}</p>
        </div>
        <a
          href={card.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-red-400/50 bg-red-600/80 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-600 transition-colors"
        >
          <span>YouTube</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>
    </div>
  );
}

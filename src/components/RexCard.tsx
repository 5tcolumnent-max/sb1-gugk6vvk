import { ExternalLink, Mail } from 'lucide-react';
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

  return null;
}

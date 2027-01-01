// ── Rex rich cards — parser, validator, and speech stripper (Dec 31, 2026) ──
//
// Rex replies in bridge_notes (hub:Rex) can carry trailing fenced JSON blocks:
//   ```rex-card
//   {"v":1,"type":"link","label":"...","url":"https://..."}
//   ```
//   ```rex-card
//   {"v":1,"type":"email","to":"...","subject":"...","body":"...","url":"mailto:..."}
//   ```
//
// Security rules:
//   - Only public https:// URLs are allowed for link cards (no javascript:, data:, http:, or private hosts).
//   - Email cards are allowlist-only (case-insensitive), matching rex-gemini's server-side guard.
//   - No CC or BCC recipients are allowed; any cc/bcc parameters on mailto: URLs are stripped.

export const ALLOWED_EMAIL_RECIPIENTS = [
  'flip.mos215@mail.grokbot.com',
  'LUNA-7342@muse.ai',
  '5tcolumnent@gmail.com',
] as const;

export type RexLinkCard = {
  v: 1;
  type: 'link';
  label: string;
  url: string;
  host: string;
};

export type RexEmailCard = {
  v: 1;
  type: 'email';
  to: string;
  subject: string;
  body: string;
  url: string;
};

export type RexYouTubeCard = {
  v: 1;
  type: 'youtube';
  videoId: string;
  title: string;
  channel: string;
  url: string;
};

export type RexCard = RexLinkCard | RexEmailCard | RexYouTubeCard;

const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;

// Pulls the 11-character video id out of a YouTube watch/share/shorts/embed URL.
export function youTubeIdFromUrl(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    const host = u.hostname.toLowerCase().replace(/^(?:www\.|m\.)/, '');
    let id: string | null = null;
    if (host === 'youtu.be') id = u.pathname.split('/').filter(Boolean)[0] ?? null;
    else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      if (u.pathname === '/watch') id = u.searchParams.get('v');
      else {
        const m = u.pathname.match(/^\/(?:shorts|embed|live)\/([A-Za-z0-9_-]{11})/);
        id = m ? m[1] : null;
      }
    }
    return id && YOUTUBE_ID_RE.test(id) ? id : null;
  } catch {
    return null;
  }
}

const REX_CARD_BLOCK_RE = /```rex-card\s*([\s\S]*?)```/gi;

export function findAllowedEmailRecipient(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim();
  if (!cleaned || /[,;\s]/.test(cleaned)) return null;
  const lower = cleaned.toLowerCase();
  const team = ALLOWED_EMAIL_RECIPIENTS.find((a) => a.toLowerCase() === lower);
  if (team) return team;
  // SpaceX opened by Flip, Dec 31, 2026 (Tesla stays blocked).
  if (/^[a-z0-9._%+-]+@(?:[a-z0-9-]+\.)*spacex\.com$/i.test(cleaned)) return cleaned;
  return null;
}

export function isAllowedEmailRecipient(raw: string): boolean {
  return findAllowedEmailRecipient(raw) !== null;
}

function isSafeHttpsUrl(raw: string): { url: string; host: string } | null {
  if (typeof raw !== 'string') return null;
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'https:') return null;
    if (u.username || u.password) return null;
    const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (!h || h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) {
      return null;
    }
    if (h === '::1' || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80')) return null;
    const m = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
    if (m) {
      const [a, b] = [Number(m[1]), Number(m[2])];
      if (a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)) {
        return null;
      }
    }
    return { url: u.toString(), host: u.hostname.replace(/^www\./i, '') };
  } catch {
    return null;
  }
}

export function buildSafeMailtoUrl(toRaw: string, subjectRaw: string, bodyRaw: string): string | null {
  const canonicalTo = findAllowedEmailRecipient(toRaw);
  if (!canonicalTo) return null;
  const params = new URLSearchParams();
  const subject = subjectRaw.trim().slice(0, 180);
  const body = bodyRaw.trim().slice(0, 2000);
  if (subject) params.set('subject', subject);
  if (body) params.set('body', body);
  const qs = params.toString();
  return qs ? `mailto:${canonicalTo}?${qs}` : `mailto:${canonicalTo}`;
}

function validateCard(raw: unknown): RexCard | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (obj.v !== 1) return null;

  if (obj.type === 'link') {
    const safe = isSafeHttpsUrl(typeof obj.url === 'string' ? obj.url : '');
    if (!safe) return null;
    const label =
      typeof obj.label === 'string' && obj.label.trim()
        ? obj.label.trim().slice(0, 140)
        : safe.host;
    return {
      v: 1,
      type: 'link',
      label,
      url: safe.url,
      host: safe.host,
    };
  }

  // YouTube player card (Jan 1, 2027): only a real 11-character video id
  // that matches the card's own youtube.com watch link is accepted.
  if (obj.type === 'youtube') {
    const videoId = typeof obj.videoId === 'string' ? obj.videoId.trim() : '';
    if (!YOUTUBE_ID_RE.test(videoId)) return null;
    const url = typeof obj.url === 'string' && obj.url.trim()
      ? obj.url.trim()
      : 'https://www.youtube.com/watch?v=' + videoId;
    if (youTubeIdFromUrl(url) !== videoId) return null;
    const title = typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim().slice(0, 140) : 'YouTube video';
    const channel = typeof obj.channel === 'string' ? obj.channel.trim().slice(0, 80) : '';
    return { v: 1, type: 'youtube', videoId, title, channel, url: 'https://www.youtube.com/watch?v=' + videoId };
  }

  if (obj.type === 'email') {
    let toCandidate = typeof obj.to === 'string' ? obj.to.trim() : '';
    let subject = typeof obj.subject === 'string' ? obj.subject.trim() : '';
    let body = typeof obj.body === 'string' ? obj.body.trim() : '';

    // If a mailto: URL was supplied, verify its recipient is allowlisted too
    // and strip any cc/bcc parameters by rebuilding cleanly.
    if (typeof obj.url === 'string' && obj.url.trim()) {
      const rawUrl = obj.url.trim();
      if (!/^mailto:/i.test(rawUrl)) return null;
      const withoutScheme = rawUrl.slice('mailto:'.length);
      const qIdx = withoutScheme.indexOf('?');
      const urlTo = decodeURIComponent(qIdx >= 0 ? withoutScheme.slice(0, qIdx) : withoutScheme).trim();
      const canonicalFromUrl = findAllowedEmailRecipient(urlTo);
      if (!canonicalFromUrl) return null;
      if (!toCandidate) toCandidate = canonicalFromUrl;
      const canonicalToField = findAllowedEmailRecipient(toCandidate);
      if (!canonicalToField || canonicalToField.toLowerCase() !== canonicalFromUrl.toLowerCase()) {
        return null;
      }
      if (qIdx >= 0) {
        const qs = new URLSearchParams(withoutScheme.slice(qIdx + 1));
        if (!subject && qs.get('subject')) subject = qs.get('subject')!.trim();
        if (!body && qs.get('body')) body = qs.get('body')!.trim();
        // cc and bcc are intentionally ignored and never copied.
      }
    }

    const canonicalTo = findAllowedEmailRecipient(toCandidate);
    if (!canonicalTo) return null;
    const safeMailto = buildSafeMailtoUrl(canonicalTo, subject, body);
    if (!safeMailto) return null;

    return {
      v: 1,
      type: 'email',
      to: canonicalTo,
      subject: subject.slice(0, 180),
      body: body.slice(0, 2000),
      url: safeMailto,
    };
  }

  return null;
}

export function stripRexCards(rawBody: string): string {
  if (typeof rawBody !== 'string') return '';
  return rawBody.replace(REX_CARD_BLOCK_RE, '').replace(/\n{3,}/g, '\n\n').trim();
}

export function parseRexCards(rawBody: string): { text: string; cards: RexCard[] } {
  if (typeof rawBody !== 'string') return { text: '', cards: [] };
  const cards: RexCard[] = [];
  REX_CARD_BLOCK_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = REX_CARD_BLOCK_RE.exec(rawBody)) !== null) {
    const jsonText = (match[1] ?? '').trim();
    if (!jsonText) continue;
    try {
      const parsed: unknown = JSON.parse(jsonText);
      const valid = validateCard(parsed);
      if (valid) cards.push(valid);
    } catch {
      // Ignore malformed card blocks; text stays clean.
    }
  }
  return {
    text: stripRexCards(rawBody),
    cards,
  };
}

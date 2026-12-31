// rex-web-query — builds the web search query for Rex (Dec 31, 2026).
//
// Pure functions, no I/O, so they can be tested offline:
//   deno test supabase/functions/_shared/rex-web-query_test.ts
//
// Fixes the Dec 31 YouTube lookups: follow-up lines (a spelling correction,
// a bare name or handle, "that video", "again") re-run the earlier lookup
// with the correction applied; spelled-out letters are joined; filler is
// removed; YouTube requests are biased to YouTube; and speech-to-text
// versions of Flip's own names (Mouse, Moss, Mos, Flipmos) map to
// LordMrFlipMOS.

export interface PriorFlipLine {
  body: string;
  created_at: string;
}

export interface LookupPlan {
  run: boolean;
  query: string;
  followUp: boolean;
  youtube: boolean;
  selfLookup: boolean;
  reason: string;
}

export const FLIP_YOUTUBE_CHANNEL_URL = 'https://www.youtube.com/@LordMrFlipMOS';
export const FLIP_YOUTUBE_HANDLE = 'LordMrFlipMOS';

export const FOLLOW_UP_WINDOW_MS = 5 * 60_000;
const PRIOR_LINES_CONSIDERED = 3;

// Same trigger rex-gemini used before (needsWebLookup), kept here so the
// follow-up logic can tell whether an earlier line ran a lookup.
export const WEB_LOOKUP_PATTERN =
  /\b(weather|forecast|temperature|news|headlines|today|tonight|tomorrow|yesterday|right now|current(?:ly)?|latest|recent(?:ly)?|prices?|stocks?|scores?|look\s*(?:it\s*|this\s*|that\s*)?up|search|google|web|internet|online|find out|who|what|when|where|why|how|which|tell me about|explain|find|research|investigate|look\s+into|check\s+out|read\s+up|learn\s+about|educate|intake)\b|\?/i;
const NO_SEARCH_PATTERN =
  /^(?:hi|hello|hey|yo|thanks|thank you|ok|okay|yes|no|good (?:morning|night|evening)|how are you|are you there|rex)[\s!.,?]*$/i;
const RADIO_ONLY = /^(?:rex[\s,]+)?over(?:\s+and\s+out)?[\s.!?,]*$/i;

function hasUrl(text: string): boolean {
  return /https?:\/\/\S+/i.test(text);
}

export function needsWebLookup(text: string): boolean {
  const t = (text ?? '').trim();
  if (!t || NO_SEARCH_PATTERN.test(t)) return false;
  if (hasUrl(t)) return true;
  return WEB_LOOKUP_PATTERN.test(t);
}

// "l o r d m r f l i p m o s" / "l-o-r-d" / "l. o. r. d." -> "lordmrflipmos".
// Only runs of three or more single letters are joined, so "a b test" stays.
export function collapseSpelledLetters(text: string): string {
  return (text ?? '').replace(
    /\b[a-z](?:(?:[\s.\-]+|(?<=\.)\s*)[a-z]\b){2,}/gi,
    (m) => m.replace(/[\s.\-]+/g, ''),
  );
}

const FILLER_PATTERNS: RegExp[] = [
  /\bover and out\b/gi,
  /\bover\b/gi,
  /\brex\b/gi,
  /\b(?:would|could|can|will) you (?:be able to |please )?/gi,
  /\b(?:are|were) you able to\b/gi,
  /\b(?:is|was) it possible (?:for you )?to\b/gi,
  /\bplease\b/gi,
  /\bi want you to\b/gi,
  /\bi(?:'d| would) like you to\b/gi,
  /\bgo ahead and\b/gi,
  /\bfor me\b/gi,
  /\bspelling\s+(?:on|of)\s+(?:that|this|it)(?:\s+name)?\s+is\b/gi,
  /\b(?:the\s+)?spelling\s+is\b/gi,
  /\bit(?:'s| is) spelled\b/gi,
  /\bspelled\b/gi,
  /\bspelling\b/gi,
  /\b(?:look|looking)\s*(?:it|this|that|him|her)?\s*up\b/gi,
  /\bsearch (?:for )?\b/gi,
  /\bgoogle\b/gi,
  /\bfind out\b/gi,
  /\btry again\b/gi,
  /\b(?:um+|uh+|hey|okay|ok|so|well|alright)\b/gi,
];

export function stripFiller(text: string): string {
  let t = collapseSpelledLetters(text ?? '').replace(/[\u2019]/g, "'");
  for (const re of FILLER_PATTERNS) t = t.replace(re, ' ');
  t = t.replace(/[?!.,;:"]+/g, ' ');
  return t.replace(/\s+/g, ' ').trim();
}

// Flip's own names. MOS is spelled M-O-S and pronounced "Moss"; speech-to-text
// writes it Mouse, Moss, Moss's or Mos. Spaces are optional, any case.
const MOS = "(?:mos|moss|mouse)(?:'s|s)?";
const FLIP_IDENTITY_PATTERNS: RegExp[] = [
  new RegExp("\\blord\\s*mr\\.?\\s*flip\\s*" + MOS + "\\b", 'gi'),
  new RegExp("\\blord\\s*mister\\s*flip\\s*" + MOS + "\\b", 'gi'),
  new RegExp("\\blord\\s*m\\s*r\\s*flip\\s*" + MOS + "\\b", 'gi'),
  new RegExp("\\blord\\s*flip\\s*" + MOS + "\\b", 'gi'),
  /\blordmrflipmos\b/gi,
  /\bflip\s*mos(?:s|se)?(?:'s)?\b/gi,
  /\bflipmos(?:s)?\b/gi,
];

export function mentionsFlipIdentity(text: string): boolean {
  const t = collapseSpelledLetters(text ?? '').replace(/[\u2019]/g, "'");
  return FLIP_IDENTITY_PATTERNS.some((re) => {
    re.lastIndex = 0;
    return re.test(t);
  });
}

export function applyFlipAliases(text: string): string {
  let t = (text ?? '').replace(/[\u2019]/g, "'");
  for (const re of FLIP_IDENTITY_PATTERNS) {
    re.lastIndex = 0;
    t = t.replace(re, FLIP_YOUTUBE_HANDLE);
  }
  // Collapse repeats such as "LordMrFlipMOS LordMrFlipMOS".
  t = t.replace(/\b(LordMrFlipMOS)(?:\s+LordMrFlipMOS\b)+/g, '$1');
  return t.replace(/\s+/g, ' ').trim();
}

const YOUTUBE_RE = /\byou\s*tube\b/i;
const SELF_RE = /\b(?:me|myself|my (?:own )?(?:profile|channel|page|videos?|youtube|account|name)|who am i)\b/i;

export function mentionsYouTube(text: string): boolean {
  return YOUTUBE_RE.test(text ?? '');
}

// A short line that continues an earlier lookup rather than starting a new topic.
export function isFollowUpCandidate(text: string): boolean {
  const raw = (text ?? '').trim();
  if (!raw || RADIO_ONLY.test(raw) || NO_SEARCH_PATTERN.test(raw) || hasUrl(raw)) return false;
  const spelled = collapseSpelledLetters(raw);
  const cleaned = stripFiller(raw);
  if (!cleaned) {
    // "try again", "look it up again"
    return /\b(?:again|retry)\b/i.test(raw) && raw.length < 60;
  }
  if (raw.length > 160) return false;
  if (/\bspel(?:l|led|ling)\b/i.test(raw)) return true;
  if (spelled !== raw.replace(/[\u2019]/g, "'") && cleaned.split(' ').length <= 4) return true;
  if (/\b(?:again|retry)\b/i.test(raw) && cleaned.split(' ').length <= 4) return true;
  if (/\b(?:that|this|the same)\s+(?:video|channel|profile|one|person|guy|name|page|song)\b/i.test(raw)) return true;
  if (/^(?:and |so )?(?:it|that|this)$/i.test(cleaned)) return true;
  // A bare name or handle: one to three words, no verb-like question.
  const words = cleaned.split(' ');
  if (words.length <= 3 && !/\b(?:is|are|do|does|did|was|were|have|has|want|need|like|think|know|see|show|play|open|make|take|go|tell|give|let|stop)\b/i.test(cleaned)) {
    if (mentionsFlipIdentity(spelled)) return true;
    if (words.length === 1 && /^@?[a-z0-9_.]{3,40}$/i.test(words[0])) return true;
    if (words.length <= 3 && words.every((w) => /^@?[A-Z]/.test(w))) return true;
  }
  return false;
}

function refersBack(text: string): boolean {
  return /\b(?:that|this|the same)\s+(?:video|channel|profile|one|person|guy|name|page|song)\b|\b(?:it|again)\b/i.test(text ?? '');
}

function cleanSubject(text: string): string {
  let t = stripFiller(text);
  // Drop referential words and leftover connectors.
  t = t.replace(/\b(?:that|this|the same)\s+(?:video|channel|profile|one|person|guy|name|page|song)\b/gi, ' ');
  t = t.replace(/\b(?:again|retry|it)\b/gi, ' ');
  t = t.replace(/^(?:and|also|so|now|then)\b/i, ' ');
  t = t.replace(/\b(?:on|in|at)\s+you\s*tube\b/gi, ' YouTube ');
  t = t.replace(/\blook(?:ing)?\s+(?:at|for)\b/gi, ' ');
  t = t.replace(/\b(?:and|also)\b/gi, ' ');
  t = t.replace(/\b(?:me|myself|my (?:own )?(?:profile|channel|page|videos|youtube|account))\b/gi, ' ');
  t = t.replace(/^(?:on|of|is|that|this)\b\s*/i, ' ');
  return t.replace(/\s+/g, ' ').trim();
}

function finishQuery(subject: string, youtube: boolean, self: boolean): string {
  let q = applyFlipAliases(subject);
  if (self && !/LordMrFlipMOS/i.test(q)) q = (FLIP_YOUTUBE_HANDLE + ' ' + q).trim();
  if (youtube) {
    q = q.replace(/\byou\s*tube\b/gi, ' ').replace(/\s+/g, ' ').trim();
    q = (q + ' YouTube').trim();
  }
  return q.slice(0, 300);
}

/**
 * Decide whether to search and what query to send.
 * prior: Flip's earlier lines in the Rex lane, newest first, before this message.
 */
export function planLookup(current: string, currentCreatedAt: string, prior: PriorFlipLine[]): LookupPlan {
  const none: LookupPlan = { run: false, query: '', followUp: false, youtube: false, selfLookup: false, reason: 'no lookup' };
  const text = (current ?? '').trim();
  if (!text || RADIO_ONLY.test(text)) return none;

  const lines = prior
    .filter((p) => p && typeof p.body === 'string' && !RADIO_ONLY.test(p.body.trim()))
    .slice(0, PRIOR_LINES_CONSIDERED);
  const now = Date.parse(currentCreatedAt);
  const withinWindow = (p: PriorFlipLine) => {
    const t = Date.parse(p.created_at);
    return Number.isFinite(now) && Number.isFinite(t) && now - t <= FOLLOW_UP_WINDOW_MS && now - t >= 0;
  };

  const direct = needsWebLookup(text);
  const follow = isFollowUpCandidate(text);

  // Find the earlier lookup this line continues: the nearest earlier line that
  // ran a lookup itself, possibly through follow-ups in between.
  let anchorIndex = -1;
  if (follow || (direct && refersBack(text))) {
    for (let i = 0; i < lines.length; i++) {
      if (!withinWindow(lines[i])) break;
      if (needsWebLookup(lines[i].body)) { anchorIndex = i; break; }
      if (!isFollowUpCandidate(lines[i].body)) break;
    }
  }

  if (anchorIndex >= 0) {
    const chain = lines.slice(0, anchorIndex + 1).reverse(); // oldest first
    const anchor = chain[0].body;
    const youtube = mentionsYouTube(text) || chain.some((l) => mentionsYouTube(l.body));
    const anchorSubject = cleanSubject(anchor);
    const selfAnchor = SELF_RE.test(anchor) || mentionsFlipIdentity(anchor);
    // Latest correction wins: the current line if it names something, else the
    // latest earlier follow-up that named something.
    let correction = refersBack(text) || /\b(?:again|retry)\b/i.test(text) ? '' : cleanSubject(text);
    if (!correction) {
      for (const l of chain.slice(1).reverse()) {
        if (refersBack(l.body)) continue;
        const c = cleanSubject(l.body);
        if (c) { correction = c; break; }
      }
    }
    let subject: string;
    if (!correction) subject = anchorSubject;
    else if (mentionsFlipIdentity(correction) || /^@?[a-z0-9_.]+$/i.test(correction) || /\bspel(?:l|led|ling)\b/i.test(text)) {
      // A name or spelling replaces the earlier (possibly garbled) name.
      subject = correction;
    } else {
      subject = (anchorSubject + ' ' + correction).trim();
    }
    const self = selfAnchor || mentionsFlipIdentity(correction) || mentionsFlipIdentity(subject);
    const query = finishQuery(subject, youtube, self && (youtube || selfAnchor));
    return { run: true, query, followUp: true, youtube, selfLookup: self, reason: 'follow-up to earlier lookup' };
  }

  if (!direct) return none;
  if (hasUrl(text)) {
    return { run: true, query: text.replace(/[\s,]+over[.!?]?\s*$/i, '').trim() || text, followUp: false, youtube: false, selfLookup: false, reason: 'link' };
  }
  const youtube = mentionsYouTube(text);
  const subject = cleanSubject(text);
  const self = mentionsFlipIdentity(text) || (SELF_RE.test(text) && (youtube || /\b(?:profile|channel)\b/i.test(text)));
  const query = finishQuery(subject || text, youtube, self);
  return { run: true, query: query || text, followUp: false, youtube, selfLookup: self, reason: 'direct lookup' };
}

// True when a search result is Flip's YouTube channel page.
export function isFlipChannelResult(url: string, title = ''): boolean {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase().replace(/^(?:www|m)\./, '');
    if (host !== 'youtube.com') return false;
    if (/^\/@lordmrflipmos(?:\/|$)/i.test(u.pathname)) return true;
    return /^\/(?:channel|c|user)\//i.test(u.pathname) && /lord\s*mr\s*flip\s*mos/i.test(title);
  } catch {
    return false;
  }
}

// Old Rex replies that wrongly denied web access.
export const WEB_DENIAL_RE =
  /\b(?:cannot|can not|can't|unable to|do not have|don't have|not able to|no)\b[^.!?]{0,60}\b(?:browse|browsing|access|web browser|internet|external websites?|live web)\b/i;

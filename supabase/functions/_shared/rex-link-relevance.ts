// Link relevance rules for Rex chat (Jan 1, 2027).
// Search results are filtered before they reach the model, and links are
// attached to a reply only when Flip explicitly asked for links or sources.

export type WebSource = { title: string; url: string; snippet?: string; provided?: boolean };

const STOP = new Set(('a an the and or but of to in on at for from by with about into over under is are was were be been being am do does did ' +
 'i me my mine myself you your yours yourself we our us he him his she her they them their it its this that these those ' +
 'what whats which who whos whom when where why how can could would should will shall may might must ' +
 'give gives show send provide get got find pull up tell please pls rex flip lordmrflipmos link links url urls website websites site sites web webpage page pages source sources ' +
 'search searching look looking google internet online latest current currently recent recently news new some any few more ' +
 'read read up check go going want need like just now today tonight right here there info information details official home ' +
 'have has had not no yes okay ok so then also give thanks thank hey hi hello mi us http https www com org net ' +
 'article articles results result relevant good best top list related regarding summarize summarise explain learn ' +
 'cite cites citation reference references including include included attach attached').split(/\s+/));

function stem(w: string): string {
  if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
  if (w.length > 4 && /(ches|shes|sses|xes)$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us')) return w.slice(0, -1);
  return w;
}

export function topicTerms(text: string): string[] {
  const words = (text ?? '').toLowerCase().replace(/[’']/g, '').match(/[a-z0-9]+/g) ?? [];
  const out: string[] = [];
  for (const raw of words) {
    if (STOP.has(raw)) continue;
    if (raw.length < 3 && !/^[0-9]+$/.test(raw)) continue;
    const w = stem(raw);
    if (STOP.has(w)) continue;
    if (!out.includes(w)) out.push(w);
  }
  return out;
}

function matches(term: string, set: Set<string>, joined: string): boolean {
  if (set.has(term)) return true;
  if (term.length >= 4) {
    for (const s of set) {
      if (s.length >= 4 && (s.startsWith(term) || term.startsWith(s)) && Math.min(s.length, term.length) >= Math.ceil(Math.max(s.length, term.length) * 0.75)) return true;
    }
    if (term.length >= 5 && joined.includes(term)) return true;
  }
  return false;
}

export function overlap(terms: string[], text: string): string[] {
  const lower = (text ?? '').toLowerCase();
  let decoded = lower;
  try { decoded = decodeURIComponent(lower); } catch { /* keep */ }
  const set = new Set((decoded.match(/[a-z0-9]+/g) ?? []).map(stem));
  const joined = decoded.replace(/[^a-z0-9]+/g, '');
  return terms.filter((t) => matches(t, set, joined));
}

export function sufficientOverlap(terms: string[], found: string[]): boolean {
  if (!terms.length) return false;
  const n = terms.length;
  const needed = n <= 2 ? n : Math.max(2, Math.ceil(Math.min(n, 8) * 0.4));
  return found.length >= needed;
}

export const EXPLICIT_WEB_RE =
  /\b(?:look\s*(?:it\s*|this\s*|that\s*)?up\s+(?:on|online)|search\s+(?:the\s+)?(?:web|internet|online|google|youtube)|(?:on|from)\s+(?:the\s+)?(?:web|internet|google|youtube|wikipedia)|google\s+(?:it|that|this|for)|online|web\s+search|search\s+for)\b/i;

// True only when Flip's own message asks Rex to provide links or sources.
export function asksForLinks(text: string): boolean {
  const t = (text ?? '').replace(/[’]/g, "'");
  if (!t.trim()) return false;
  if (!/\b(?:don'?t|can'?t|cannot)\s+see\b/i.test(t) && /\b(?:don'?t|do not|stop|no more|without|no need to)\b[^.?!]{0,30}\b(?:links?|urls?|sources?)\b/i.test(t)) return false;
  if (/\b(?:don'?t|can'?t|cannot)\s+see\s+(?:the|that|any|a)\s+(?:links?|urls?)\b/i.test(t)) return true;
  const thing = '(?:links?|urls?|websites?|web\\s*sites?|web\\s*pages?|sources?|citations?|references?|portal|sign[\\s-]?in\\s*page|log[\\s-]?in\\s*page)';
  const patterns = [
    new RegExp('\\b(?:give|send|show|share|provide|get|find|pull\\s*up|bring|post|drop|need|want|list|include|attach|cite|search\\s*for|look\\s*up)\\b[^.?!]{0,60}?\\b' + thing + '\\b', 'i'),
    new RegExp('\\b(?:what|whats|what\'s|where)\\b[^.?!]{0,30}?\\b' + thing + '\\b', 'i'),
    new RegExp('\\b' + thing + '\\b[^.?!]{0,15}?\\b(?:about|for|to|on|of)\\b', 'i'),
    /\b(?:with|and)\s+(?:the\s+|some\s+)?(?:links|sources|urls)\b/i,
    /\b(?:don'?t|can'?t|cannot)\s+see\s+(?:the|that|any|a)\s+(?:links?|urls?)\b/i,
    /\b(?:sources|references|citations)\s*\??\s*(?:over)?\s*[.?!]*$/i,
    /\bwhere\s+can\s+i\s+(?:buy|watch|read|download|sign\s*in|log\s*in)\b/i,
  ];
  return patterns.some((p) => p.test(t));
}

// Flip refers to a link he himself gave earlier. Asking for a new link about
// some other subject ("pull up the link to my bandlab") is not this.
export function refersToPreviousLink(text: string): boolean {
  const t = (text ?? '').replace(/[’]/g, "'").trim();
  if (!t || t.length > 300) return false;
  const thing = String.raw`(?:links?|urls?|websites?|web\s*pages?|sites?|pages?|web\s*address(?:es)?|address(?:es)?)`;
  const re = (pattern: string) => new RegExp(pattern.split('THING').join(thing), 'i');
  return [
    re(String.raw`\bTHING\b[^.?!]{0,25}\b(?:i|ive|i've)\s+(?:just\s+|already\s+|earlier\s+)?(?:sent|send|gave|give|given|shared|dropped|pasted|typed|provided|saved|put)\b`),
    re(String.raw`\b(?:visited|visit|went\s+(?:on|to)|go\s+on|gone\s+(?:on|to)|go\s+to|opened|open|read|check(?:ed)?)\b[^.?!]{0,20}\b(?:that|this|the)\s+THING\b[\s.?!]*(?:over[\s.?!]*)?$`),
    re(String.raw`\bTHING\b[^.?!]{0,30}\b(?:input\s*box|drop\s*bar|input\s*bar|bank)\b`),
  ].some((pattern) => pattern.test(t));
}

const DIRECTORY_HOSTS = [
  'findglocal.com', 'findlocal.com', 'findlocals.com', 'yellowpages.com', 'whitepages.com', 'yelp.com',
  'manta.com', 'bizapedia.com', 'n49.com', 'cylex-usa.com', 'brownbook.net', 'hotfrog.com', 'superpages.com',
  'loc8nearme.com', 'mapquest.com', 'foursquare.com', 'bbb.org', 'chamberofcommerce.com', 'citysearch.net',
];

export function isJunkSource(url: string, title = '', snippet = '', query = ''): boolean {
  let u: URL;
  try { u = new URL(url); } catch { return true; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return true;
  if (u.username || u.password) return true;
  const host = u.hostname.toLowerCase().replace(/^(?:www|m)\./, '');
  let path = u.pathname + u.search;
  try { path = decodeURIComponent(path); } catch { /* keep */ }
  const full = host + path;
  const head = title + ' ' + snippet;

  // API endpoints and provider error / quota pages are never sources.
  if (/(?:^|\.)(?:api\.tavily\.com|tavily\.com\/.*(?:error|usage)|generativelanguage\.googleapis\.com|supabase\.co)$/.test(host)) return true;
  if (host === 'tavily.com' || host.endsWith('.tavily.com')) return true;
  if (/(?:^|\/)(?:sorry|errors?|error-pages?|403|404|429|500)(?:\/|$|[?#])/i.test(path)) return true;
  if (/(?:quota|rate[-_ ]?limit|resource[-_ ]exhausted|usage[-_ ]limit|too[-_ ]many[-_ ]requests)/i.test(full)) {
    if (!/(?:quota|rate[-_ ]?limit|usage limit)/i.test(query)) return true;
  }
  if (/\b(?:quota(?:s)?\s+(?:exceeded|exhausted|reached)|exceeded\s+(?:your|the)\s+(?:current\s+)?quota|rate[- ]limit(?:ing|ed|s)?|too many requests|resource_exhausted|usage limit|api quota|quota exceeded|insufficient credits)\b/i.test(head)) {
    if (!/(?:quota|rate[-_ ]?limit|usage limit)/i.test(query)) return true;
  }
  if (/^(?:404|403|429|500|502|503)\b|\b(?:page not found|access denied|just a moment|unusual traffic|are you a robot|verify you are human|internal server error|bad gateway)\b/i.test(title)) return true;
  if (/\b(?:unusual traffic from your computer|your quota|exceeded your current quota|RESOURCE_EXHAUSTED)\b/i.test(snippet)) return true;
  if (/^(?:google\.[a-z.]+)$/.test(host) && /(?:sorry|search\?)/i.test(path)) return true;

  // Generic help / support pages, unless Flip asked about help or that service.
  if (/^(?:help|support|docs-help)\./.test(host) || /^\/(?:help|support|hc|help-center)(?:\/|$)/i.test(u.pathname)) {
    const service = host.split('.').filter((p) => !['help', 'support', 'com', 'org', 'net', 'co', 'io'].includes(p));
    const q = query.toLowerCase().replace(/[^a-z0-9]/g, '');
    const named = service.some((p) => p.length >= 3 && q.includes(p));
    if (!named && !/\b(?:help|support|troubleshoot\w*|how to fix)\b/i.test(query)) return true;
  }

  if (DIRECTORY_HOSTS.some((d) => host === d || host.endsWith('.' + d))) {
    if (!/\b(?:near me|nearby|local|locals|businesses|directory|restaurants?|stores?|shops?|find\s+(?:a|me)\b)/i.test(query)) return true;
  }
  return false;
}

export function sourceText(s: WebSource): string {
  return [s.title, s.snippet ?? '', s.url].join(' ');
}

export function relevantToQuery(s: WebSource, query: string): boolean {
  if (isJunkSource(s.url, s.title, s.snippet ?? '', query)) return false;
  const terms = topicTerms(query);
  if (!terms.length) return false;
  const main = overlap(terms, [s.title, s.snippet ?? ''].join(' '));
  const all = overlap(terms, sourceText(s));
  // At least one topic word must appear in the title or snippet, not only the URL.
  return main.length > 0 && sufficientOverlap(terms, all);
}

export function relevantToReply(s: WebSource, query: string, reply: string): boolean {
  if (!relevantToQuery(s, query)) return false;
  const replyClean = (reply ?? '').replace(/https?:\/\/\S+/gi, ' ');
  const terms = topicTerms(query);
  const sourceTerms = overlap(terms, sourceText(s));
  if (overlap(sourceTerms, replyClean).length > 0) return true;
  const own = topicTerms([s.title, s.snippet ?? ''].join(' '));
  return overlap(own, replyClean).length >= 2;
}

export function canonUrl(url: string): string {
  try {
    const u = new URL(url);
    const path = u.pathname.replace(/\/+$/, '');
    return (u.hostname.toLowerCase().replace(/^(?:www|m)\./, '') + path + u.search);
  } catch {
    return url.trim();
  }
}

// Remove public web addresses from a reply that should not carry links.
// Private home-network addresses Flip already knows are left as they were
// only when the caller keeps them.
export function removeReplyLinks(text: string, keep: (url: string) => boolean): { text: string; kept: string[] } {
  const kept: string[] = [];
  let out = (text ?? '').replace(/\[([^\]\n]{1,200})\]\(\s*(https?:\/\/[^\s)]+)\s*\)/gi, (whole, label, url) => {
    if (keep(url)) { kept.push(url); return whole; }
    return /^https?:/i.test(label) ? '' : label;
  });
  out = out.replace(/<(https?:\/\/[^\s>]+)>/gi, (whole, url) => (keep(url) ? whole : ''));
  out = out.replace(/((?:https?:\/\/)|\bwww\.)[^\s<>"'`\])]+/gi, (whole, _p, offset: number, str: string) => {
    // Leave markdown targets that were kept above.
    if (offset >= 2 && str.slice(offset - 2, offset) === '](') return whole;
    const m = whole.match(/^(.*?)([.,;:!?]+)$/);
    const url = m ? m[1] : whole;
    const tail = m ? m[2] : '';
    const full = /^www\./i.test(url) ? 'https://' + url : url;
    if (keep(full)) { if (!kept.includes(full)) kept.push(full); return whole; }
    return '\u0000' + tail;
  });
  if (out.includes('\u0000')) {
    // Drop a dangling list made entirely of removed links, preserving the final "Over."
    out = out.replace(/(?:\s*(?:,|and|,\s*and)\s*)(?=\u0000)/gi, (m, offset: number) => {
      const before = out.slice(0, offset);
      return /\u0000\s*$/.test(before) || before.includes('\u0000') && /\u0000[,\s]*$/.test(before) ? '' : m;
    });
    out = out.replace(/(\u0000)[\s,]*(?:and\s*)?\u0000/gi, '$1');
    out = out.replace(/\s*\u0000/g, '');
    // Clean awkward sentence endings such as "You can read more at." 
    out = out.replace(/\s+(?:at|on|from|here at|via|see)\s*([.,])/gi, '$1');
    out = out.replace(/,?\s+(?:and|or)\s*([.!?])/gi, '$1');
    out = out.replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+([.,])/g, '$1').replace(/([.,])(?:\s*[,.])+/g, '$1');
  }
  return { text: out.trim(), kept };
}

export function isPrivateAddress(url: string): boolean {
  try {
    const h = new URL(url).hostname.toLowerCase();
    if (h === 'localhost' || h.endsWith('.local')) return true;
    const m = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
    if (!m) return false;
    const a = Number(m[1]), b = Number(m[2]);
    return a === 10 || a === 127 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
  } catch { return false; }
}

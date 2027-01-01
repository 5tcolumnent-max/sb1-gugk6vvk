// ── Rex YouTube playback (Jan 1, 2027) ─────────────────────────────
//
// Flip: "he's not playing anything". Rex's chat had no player, the
// prompts told him "You cannot play videos", "play ..." never started a
// web lookup, and the link filter removed web addresses from replies
// unless Flip asked for links. So a play request got "I cannot play
// videos or open websites directly" with no video and no link.
//
// This module is a separate path inside rex-gemini: when Flip asks Rex
// to play or open a song or video on YouTube, it finds a REAL video
// (YouTube search results page, or Flip's own channel page for "my
// songs" / "my channel"), checks the id with YouTube's oEmbed, and
// returns it so rex-gemini can attach a youtube card. The chat shows
// that card as a tap-to-play youtube-nocookie player plus a link.
// Only 11-character ids that came from YouTube itself are used.

export type YouTubeVideo = {
  videoId: string;
  title: string;
  channel: string;
  flipChannel: boolean;
};

export type PlayRequest = {
  play: boolean;
  flipMusic: boolean;
  subject: string;
  directId: string | null;
};

export const FLIP_CHANNEL_ID = 'UCcPrLfcSJ1Jh6v2rq3YwjvQ';
export const FLIP_CHANNEL_VIDEOS_URL = 'https://www.youtube.com/channel/' + FLIP_CHANNEL_ID + '/videos';
const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
// With no song named and no sign it is Flip's music, still prefer his channel.
const YT_GENERIC_OK = false;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

const YT_URL_ID_RE = /(?:youtube\.com\/(?:watch\?(?:[^\s]*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i;

const PLAY_VERB_RE = /\b(?:play|put on|listen to|start playing|queue(?: up)?)\b/i;
const OPEN_VERB_RE = /\b(?:open|pull up|bring up|show|go to|load|access|log ?in(?:to)?|check out|watch)\b/i;
const YOUTUBE_RE = /\byou\s*tube\b/i;
const MEDIA_NOUN_RE = /\b(?:songs?|music|videos?|tracks?|channel|album|playlist|mv|multimedia|media player)\b/i;
// Not media: games, sports, instruments played as a topic, "play" as in playing around.
const NOT_MEDIA_RE = /\b(?:soccer|football|basketball|chess|games?|playing around|role[- ]?play|play ?time|playground|display|player stats)\b/i;
const FLIP_NAME_RE = /\b(?:lord\s*mr\s*flip\s*mos|lordmrflipmos|lord\s*mister\s*flip\s*mos|flip\s*mos|flipmos|lord\s*mr\s*flip\s*mou?s[es]?)\b/i;
const MY_MUSIC_RE = /\b(?:my|mine|our)\s+(?:own\s+)?(?:songs?|music|videos?|tracks?|channel|youtube|you\s*tube|album|playlist|page)\b|\bone of my\b|\bmy own\b/i;

export function detectPlayRequest(raw: string): PlayRequest {
  const text = (raw ?? '').trim();
  const none: PlayRequest = { play: false, flipMusic: false, subject: '', directId: null };
  if (!text) return none;
  const idMatch = text.match(YT_URL_ID_RE);
  const directId = idMatch && VIDEO_ID_RE.test(idMatch[1]) ? idMatch[1] : null;
  const youtube = YOUTUBE_RE.test(text);
  const playVerb = PLAY_VERB_RE.test(text);
  const openVerb = OPEN_VERB_RE.test(text);
  const mediaNoun = MEDIA_NOUN_RE.test(text);

  let play = false;
  if (directId && (playVerb || openVerb || /\b(?:watch|listen)\b/i.test(text))) play = true;
  else if (youtube && (playVerb || openVerb || mediaNoun)) play = true;
  else if (playVerb && !NOT_MEDIA_RE.test(text)) {
    // "play <song>" — needs something after the verb, or a media noun.
    const after = text.replace(/^[\s\S]*?\b(?:play|put on|listen to|start playing|queue(?: up)?)\b/i, '').replace(/\bover\b/gi, '').trim();
    if (after.length >= 2 || mediaNoun) play = true;
  } else if (/\b(?:listen to|watch)\b/i.test(text) && mediaNoun && !NOT_MEDIA_RE.test(text)) play = true;
  // Jan 1, 2027: "pull them up on YouTube" / "bring him up on youtube".
  if (!play && youtube && /\b(?:pull|bring|put|show|place)\s+(?:them|him|her|it|that|those|me)\s+up\b/i.test(text)) play = true;
  // Asking for Flip's channel itself is not a request for one video; the
  // channel link is attached instead (rex-gemini). "place that YouTube
  // channel in the chat" used to play an unrelated video.
  if (play && /\bchannel\b/i.test(text) && !/\b(?:songs?|videos?|music|tracks?)\b/i.test(text)) play = false;
  if (!play) return none;

  const flipMusic = MY_MUSIC_RE.test(text) || FLIP_NAME_RE.test(text) ||
    (youtube && /\b(?:my|mine)\b/i.test(text));
  return { play: true, flipMusic, subject: extractSubject(text), directId };
}

// The song/video named in the request, with the command words removed.
export function extractSubject(raw: string): string {
  let t = ' ' + (raw ?? '') + ' ';
  t = t.replace(YT_URL_ID_RE, ' ');
  t = t.replace(/https?:\/\/\S+/gi, ' ');
  t = t.replace(/\bover(?: and out)?\b/gi, ' ');
  t = t.replace(/\b(?:hey|yo|ok|okay|please|rex|racks)\b/gi, ' ');
  t = t.replace(/\b(?:can|could|would|will) you (?:please )?/gi, ' ');
  t = t.replace(/\b(?:i want you to|i'd like you to|go ahead and|for me|let's|let us)\b/gi, ' ');
  t = t.replace(/\b(?:play|playing|put on|listen to|start playing|queue(?: up)?|open|pull up|bring up|show me|show|go to|load|access|log ?in(?:to)?|check out|watch)\b/gi, ' ');
  t = t.replace(/\b(?:on|from|in|at)?\s*(?:you\s*tube)\b/gi, ' ');
  t = t.replace(FLIP_NAME_RE, ' ');
  t = t.replace(/\b(?:(?:one|some|any) of )?(?:my|mine|our|your)\s+(?:own\s+)?(?:songs?|music|videos?|tracks?|channel|album|playlist|page)\b/gi, ' ');
  t = t.replace(/\b(?:a|an|the|some|any|one|song|songs|music|video|videos|track|channel|something|my|mine|our|your|me)\b/gi, ' ');
  t = t.replace(/\b(?:and|or|of|by|called|named|titled)\b/gi, ' ');
  t = t.replace(/[^\p{L}\p{N}'\- ]+/gu, ' ');
  return t.replace(/\s+/g, ' ').trim();
}

function isFlipChannelName(name: string): boolean {
  const n = (name ?? '').toLowerCase().replace(/[^a-z]/g, '');
  return n.includes('lordmrflipmos') || n === 'flipmos' || n.startsWith('flipmostopic');
}

type Found = { videoId: string; title: string; channel: string };

function extractInitialData(html: string): unknown {
  const m = html.match(/var ytInitialData = (\{.*?\});<\/script>/s);
  if (!m) return null;
  try { return JSON.parse(m[1]); } catch { return null; }
}

function textOf(o: unknown): string {
  if (!o || typeof o !== 'object') return '';
  const r = o as { simpleText?: string; runs?: { text?: string }[]; content?: string };
  if (typeof r.simpleText === 'string') return r.simpleText;
  if (typeof r.content === 'string') return r.content;
  if (Array.isArray(r.runs)) return r.runs.map((x) => x.text ?? '').join('');
  return '';
}

export function parseYouTubeListing(html: string): Found[] {
  const data = extractInitialData(html);
  const out: Found[] = [];
  const seen = new Set<string>();
  const walk = (o: unknown) => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) { for (const x of o) walk(x); return; }
    const d = o as Record<string, unknown>;
    const vr = d.videoRenderer as Record<string, unknown> | undefined;
    if (vr && typeof vr.videoId === 'string' && VIDEO_ID_RE.test(vr.videoId) && !seen.has(vr.videoId)) {
      seen.add(vr.videoId);
      out.push({
        videoId: vr.videoId,
        title: textOf(vr.title).trim(),
        channel: (textOf(vr.ownerText) || textOf(vr.longBylineText)).trim(),
      });
    }
    const lk = d.lockupViewModel as Record<string, unknown> | undefined;
    if (lk && typeof lk.contentId === 'string' && VIDEO_ID_RE.test(lk.contentId) &&
        lk.contentType === 'LOCKUP_CONTENT_TYPE_VIDEO' && !seen.has(lk.contentId)) {
      seen.add(lk.contentId);
      let title = '';
      try {
        const md = (lk.metadata as Record<string, unknown>).lockupMetadataViewModel as Record<string, unknown>;
        title = textOf(md.title).trim();
      } catch { /* no title */ }
      out.push({ videoId: lk.contentId, title, channel: '' });
    }
    for (const v of Object.values(d)) walk(v);
  };
  walk(data);
  return out;
}

async function fetchHtml(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9' },
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) throw new Error('youtube_http_' + res.status);
  return await res.text();
}

// Confirms the id is a real, embeddable public video; returns its title/channel.
async function oembed(videoId: string): Promise<{ title: string; channel: string } | null> {
  if (!VIDEO_ID_RE.test(videoId)) return null;
  try {
    const res = await fetch('https://www.youtube.com/oembed?format=json&url=' +
      encodeURIComponent('https://www.youtube.com/watch?v=' + videoId), { signal: AbortSignal.timeout(6_000) });
    if (!res.ok) return null;
    const j = await res.json() as { title?: string; author_name?: string };
    return { title: (j.title ?? '').trim(), channel: (j.author_name ?? '').trim() };
  } catch { return null; }
}

function words(s: string): string[] {
  return (s ?? '').toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, ' ').split(/\s+/).filter((w) => w.length > 1);
}

function titleScore(subject: string, title: string): number {
  const sw = words(subject);
  if (!sw.length) return 0;
  const tw = new Set(words(title));
  return sw.filter((w) => tw.has(w)).length / sw.length;
}

export async function findYouTubeVideo(req: PlayRequest): Promise<YouTubeVideo | null> {
  if (req.directId) {
    const info = await oembed(req.directId);
    if (!info) return null;
    return { videoId: req.directId, title: info.title, channel: info.channel, flipChannel: isFlipChannelName(info.channel) };
  }

  let candidates: Found[] = [];
  // A named title that is one of Flip's own uploads counts as his music too
  // (for example "play The Standard").
  let flipMusic = req.flipMusic;
  let own: Found[] = [];
  try {
    own = parseYouTubeListing(await fetchHtml(FLIP_CHANNEL_VIDEOS_URL))
      .map((f) => ({ ...f, channel: f.channel || 'LordMrFlipMOS' }));
  } catch (err) {
    console.error('rex youtube channel page failed', err instanceof Error ? err.message : String(err));
  }
  if (!flipMusic && req.subject && own.some((f) => titleScore(req.subject, f.title) >= 0.99 && words(req.subject).length >= 1)) {
    flipMusic = true;
  }
  if (!flipMusic && !req.subject && !YT_GENERIC_OK) flipMusic = true;
  if (flipMusic) {
    // Flip's own channel page lists his real uploads, newest first.
    try {
      if (req.subject) {
        const scored = own.map((f) => ({ f, s: titleScore(req.subject, f.title) })).filter((x) => x.s >= 0.6);
        scored.sort((a, b) => b.s - a.s);
        candidates = scored.map((x) => x.f);
      } else {
        candidates = own;
      }
    } catch (err) {
      console.error('rex youtube channel page failed', err instanceof Error ? err.message : String(err));
    }
    if (!candidates.length) {
      try {
        const q = ('LordMrFlipMOS ' + req.subject).trim();
        const res = parseYouTubeListing(await fetchHtml('https://www.youtube.com/results?search_query=' + encodeURIComponent(q)));
        candidates = res.filter((f) => isFlipChannelName(f.channel));
        if (req.subject) {
          const scored = candidates.map((f) => ({ f, s: titleScore(req.subject, f.title) })).filter((x) => x.s >= 0.5);
          if (scored.length) candidates = scored.sort((a, b) => b.s - a.s).map((x) => x.f);
        }
      } catch (err) {
        console.error('rex youtube search failed', err instanceof Error ? err.message : String(err));
      }
    }
  } else {
    const q = (req.subject || 'music').trim();
    try {
      candidates = parseYouTubeListing(await fetchHtml('https://www.youtube.com/results?search_query=' + encodeURIComponent(q)));
      if (req.subject) {
        const scored = candidates.map((f, i) => ({ f, i, s: titleScore(req.subject, f.title) }));
        // Keep YouTube's own order among results whose titles match the request.
        const good = scored.filter((x) => x.s >= 0.5);
        if (good.length) candidates = good.map((x) => x.f);
      }
    } catch (err) {
      console.error('rex youtube search failed', err instanceof Error ? err.message : String(err));
    }
  }

  for (const c of candidates.slice(0, 4)) {
    const info = await oembed(c.videoId);
    if (!info) continue;
    return {
      videoId: c.videoId,
      title: info.title || c.title,
      channel: info.channel || c.channel,
      flipChannel: isFlipChannelName(info.channel || c.channel),
    };
  }
  return null;
}

export function youTubeWatchUrl(videoId: string): string {
  return 'https://www.youtube.com/watch?v=' + videoId;
}

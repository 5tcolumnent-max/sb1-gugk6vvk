import type { ReactNode } from 'react';

// ── Clickable links in Hub chat bubbles (Jan 1, 2027) ─────────────
//
// Rex's replies are stored as plain text. When he writes a web address
// ("Here is the link: https://www.google.com/maps.") or a markdown link
// ("[Google Maps](https://www.google.com/maps)"), the chat used to show it
// as plain, unclickable text. This turns those into real links.
//
// Safety: only http:// and https:// addresses become links (never
// javascript:, data:, mailto: or anything else). Links open in a new tab
// with rel="noopener noreferrer". Everything is rendered as React text,
// never as HTML.

// [label](https://...)  |  <https://...>  |  https://... or http://...  |  www.example.com/...
const LINK_TOKEN_RE =
  /\[([^\]\n]{1,200})\]\(\s*((?:https?:\/\/)[^\s)]+)\s*\)|<((?:https?:\/\/)[^\s>]+)>|\bhttps?:\/\/[^\s<>"'`]+|\bwww\.[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[^\s<>"'`]*)?/gi;

function safeHttpUrl(raw: string): string | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u.toString();
  } catch {
    return null;
  }
}

// Drop sentence punctuation that follows a URL, keeping balanced brackets.
function trimTrailing(url: string): { url: string; tail: string } {
  let end = url.length;
  while (end > 0) {
    const ch = url[end - 1];
    if ('.,;:!?\'"'.includes(ch)) { end--; continue; }
    if (ch === ')' && (url.slice(0, end).split('(').length < url.slice(0, end).split(')').length)) { end--; continue; }
    if (ch === ']' && (url.slice(0, end).split('[').length < url.slice(0, end).split(']').length)) { end--; continue; }
    break;
  }
  return { url: url.slice(0, end), tail: url.slice(end) };
}

export function extractChatLinks(text: string): string[] {
  const out: string[] = [];
  for (const seg of splitChatLinks(text)) if (seg.href && !out.includes(seg.href)) out.push(seg.href);
  return out;
}

type Segment = { text: string; href?: string };

export function splitChatLinks(text: string): Segment[] {
  const src = typeof text === 'string' ? text : '';
  const segments: Segment[] = [];
  let last = 0;
  LINK_TOKEN_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = LINK_TOKEN_RE.exec(src)) !== null) {
    const whole = m[0];
    let label: string;
    let candidate: string;
    let tail = '';
    if (m[1] !== undefined && m[2] !== undefined) {
      label = m[1];
      candidate = m[2];
    } else if (m[3] !== undefined) {
      candidate = m[3];
      label = m[3];
    } else {
      const trimmed = trimTrailing(whole);
      candidate = trimmed.url;
      tail = trimmed.tail;
      label = candidate;
    }
    const href = safeHttpUrl(/^www\./i.test(candidate) ? 'https://' + candidate : candidate);
    if (m.index > last) segments.push({ text: src.slice(last, m.index) });
    if (href) {
      segments.push({ text: label, href });
      if (tail) segments.push({ text: tail });
    } else {
      segments.push({ text: whole });
    }
    last = m.index + whole.length;
    if (whole.length === 0) LINK_TOKEN_RE.lastIndex++;
  }
  if (last < src.length) segments.push({ text: src.slice(last) });
  return segments;
}

export function linkifyChatText(text: string): ReactNode {
  const segments = splitChatLinks(text);
  if (!segments.some((s) => s.href)) return text;
  return segments.map((s, i) =>
    s.href ? (
      <a
        key={i}
        href={s.href}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => e.stopPropagation()}
        className="text-sky-300 underline underline-offset-2 break-all font-medium hover:text-sky-200"
      >
        {s.text}
      </a>
    ) : (
      <span key={i}>{s.text}</span>
    ),
  );
}

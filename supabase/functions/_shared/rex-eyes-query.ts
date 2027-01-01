// Detects requests for Rex to look through his ESP32 eye camera.
export function isLocalCameraLink(url: string): boolean {
  try {
    const u = new URL(url);
    const h = u.hostname.toLowerCase();
    const local = /^192\.168\.\d{1,3}\.\d{1,3}$/.test(h) || /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h) ||
      /^172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/.test(h);
    if (!local) return false;
    return /^\/(?:stream|capture|video|live)?\/?$/i.test(u.pathname) || h === '192.168.1.119';
  } catch { return false; }
}

export function isLiveEyesQuery(text: string): boolean {
  const t = (text ?? '').replace(/[’]/g, "'");
  if (!t.trim()) return false;
  if (/\b(?:don'?t|do not|stop)\s+(?:look|looking|check|checking|go|going|open|opening)\b/i.test(t)) return false;

  const urls = t.match(/https?:\/\/[^\s<>"')\]]+/gi) ?? [];
  if (urls.some((u) => isLocalCameraLink(u.replace(/[.,;:!?]+$/, '')))) return true;
  if (/(?:^|[\s(])(?:192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3})(?::\d+)?\/(?:stream|capture|video|live)\b/i.test(t)) return true;
  if (/(?:^|\s)\/(?:stream|capture)\b/i.test(t) && !/https?:\/\//i.test(t)) return true;

  if (/\b(what\s+(do\s+you|can\s+you|are\s+you)\s+(see|seeing|looking\s+at)|describe\s+what\s+you\s+see|look\s+(through|with)\s+your\s+eyes?|tell\s+me\s+what\s+you\s+see|what'?s\s+in\s+front\s+of\s+you|can\s+you\s+see\s+(me|this|anything|what))\b/i.test(t)) return true;

  // Don't treat a public web page about some other stream as the eye camera.
  if (urls.length) return false;

  const verb = '(?:look(?:ing)?\\s+(?:at|into|through|in)|go(?:\\s+(?:in(?:to)?|to|on(?:to)?))?|check(?:\\s+out)?|open|view|pull\\s+up|show\\s+me|see|watch|visit|describe|access|enter|peek\\s+at)';
  const det = '(?:(?:the|your|my|that|this|our)\\s+)?';
  const adj = '(?:(?:live|camera|cam|eye|eyes|esp32(?:-s3-cam)?|video|current|saved)\\s+)*';
  const noun = '(?:stream(?:ing)?|live\\s+feed|camera|cam|eyes?)';
  const re = new RegExp('\\b' + verb + '\\s+(?:(?:in)?to\\s+)?' + det + adj + noun + '\\b', 'i');
  if (re.test(t)) return true;
  return /\b(?:what(?:'s|\s+is))\s+(?:on|in|through)\s+(?:the|your)\s+(?:live\s+)?(?:camera|stream|eye)\b/i.test(t);
}

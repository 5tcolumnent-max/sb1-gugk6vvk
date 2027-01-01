import { supabase } from './supabase';

// Step 12 (Item 13): "pass this to Luna" outbox.
// Queues notes inside Rex's own owner-only table (public.rex_luna_outbox).
// NEVER writes to protected Luna Bridge tables (bridge_notes/bridge_files)
// and NEVER auto-sends anything outside the app.

export interface LunaOutboxItem {
  id: string;
  source_lane: string;
  trigger_phrase: string;
  message_text: string;
  status: 'queued' | 'copied' | 'dismissed' | 'sent_manually';
  created_at: string;
}

const PASS_TO_LUNA_RE =
  /\b(?:pass|hand|forward|queue|send|save)\s+(?:this|that|it|the\s+note)?\s*(?:on\s+)?to\s+luna\b[:\-—,\s]*([\s\S]*)$/i;

export function matchPassToLuna(text: string): { trigger: string; note: string } | null {
  const trimmed = text.trim();
  const m = trimmed.match(PASS_TO_LUNA_RE);
  if (!m) return null;
  const after = (m[1] ?? '').trim();
  const idx = m.index ?? 0;
  const before = trimmed.slice(0, idx).trim();
  const note = after || before || trimmed;
  return {
    trigger: 'pass this to Luna',
    note: note.slice(0, 3500),
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const outboxDb = supabase as any;

export async function queueLunaOutboxNote(
  messageText: string,
  sourceLane = 'Rex',
  triggerPhrase = 'pass this to Luna',
): Promise<{ ok: boolean; error?: string }> {
  const { error } = await outboxDb.from('rex_luna_outbox').insert({
    source_lane: sourceLane,
    trigger_phrase: triggerPhrase,
    message_text: messageText.slice(0, 3500),
    status: 'queued',
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function listLunaOutboxNotes(limit = 30): Promise<LunaOutboxItem[]> {
  const { data, error } = await outboxDb
    .from('rex_luna_outbox')
    .select('id, source_lane, trigger_phrase, message_text, status, created_at')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error || !Array.isArray(data)) return [];
  return data as LunaOutboxItem[];
}

export async function updateLunaOutboxStatus(
  id: string,
  status: LunaOutboxItem['status'],
): Promise<boolean> {
  const { error } = await outboxDb
    .from('rex_luna_outbox')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', id);
  return !error;
}

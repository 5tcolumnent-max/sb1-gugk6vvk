import { useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import {
  DROP_CONFIRMATION,
  DROP_TRIMMED_NOTE,
  buildDropNote,
} from '../lib/rexBank';
import {
  BRIDGE_DOC_ACCEPT,
  buildBridgeDocRow,
  isTextDocument,
} from '../lib/bridgeDocs';

/**
 * Rex's drop bar — the text input bar (Dec 29, 2026).
 *
 * Flip's order (Dec 28, 2026, ~12:08 AM ET): "it'd be nice if
 * he had an input, a text input bar, where we could start
 * dropping emails into him. Like we did with Gemini and Nori."
 * The bar sits on Rex's side of the Hub, under his face: Flip
 * types or pastes material — an email's text, a note, anything
 * Rex should know — and drops it straight into Rex's bank.
 *
 * One drop = one bridge note, written through the same
 * authenticated bridge path the Hub and the Ask Luna panel
 * already use (bridge_notes under the table's existing RLS,
 * this app's own session — no new keys, no new service):
 *   note_key : `hub:<uuid>`     (minted here)
 *   title    : `hub:Bank`
 *   author   : `flip`           (the identity the app's panels
 *                                already write with)
 *   kind     : `note`, source_chat: `main`
 *   body     : the dropped text, exactly as dropped
 *
 * The listener's bank intake stores each new hub:Bank note in
 * Rex's knowledge bank (learned_from="flip", source "Dropped
 * into Rex's input bar in the app") — quietly: no Hub reply, no
 * notification, it is a deposit, not a conversation. The bar's
 * confirmation therefore says exactly what the write did —
 * "Dropped into Rex's bank" — and nothing more.
 *
 * Honesty rules, same as the other panels: an empty drop is
 * rejected here and never written; a drop longer than the cap
 * is stored at the cap and the bar SAYS so; a failed write
 * keeps Flip's text in the box — his words are never dropped
 * on a hiccup, and nothing retries behind his back.
 */

const bankDb = supabase as unknown as {
  from: (table: string) => any;
};

export default function RexDropBar() {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const mountedRef = useRef(true);
  // File picker (Dec 31, 2026): a text file is saved to bridge_files with
  // its full text, so Rex can read the document and not only its name.
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileBusy, setFileBusy] = useState(false);
  const [fileNote, setFileNote] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  async function drop() {
    if (sending) return;
    const uuid =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const built = buildDropNote(draft, uuid);
    if (!built) {
      setError('The box is empty — there is nothing to drop into his bank yet.');
      setNote(null);
      return;
    }
    setSending(true);
    setError(null);
    setNote(null);
    const { error: insertError } = await bankDb.from('bridge_notes').insert({
      source_chat: 'main',
      author: 'flip',
      kind: 'note',
      note_key: built.note_key,
      title: built.title,
      body: built.body,
    });
    if (!mountedRef.current) return;
    setSending(false);
    if (insertError) {
      // Keep the draft — Flip's words are never dropped on a
      // failed write, and nothing is retried behind his back.
      setError(
        "The drop could not be written to the bridge. Your text " +
          'is still in the box — tap Drop in to try again.',
      );
      return;
    }
    setDraft('');
    setNote(built.trimmed ? `${DROP_CONFIRMATION}. ${DROP_TRIMMED_NOTE}` : DROP_CONFIRMATION);
  }

  async function addFile(file: File | undefined) {
    if (!file || fileBusy) return;
    setFileNote(null);
    setFileError(null);
    if (!isTextDocument(file.name)) {
      setFileError(
        /\.pdf$/i.test(file.name)
          ? 'PDF text cannot be read here yet. Save it as a .txt or .md file and add that.'
          : 'Only text files can be added: .txt, .md, .json or .csv.',
      );
      return;
    }
    setFileBusy(true);
    try {
      const text = await file.text();
      const uuid =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const built = buildBridgeDocRow(file.name, text, uuid);
      if (!built) {
        setFileError('That file is empty, so nothing was saved.');
        return;
      }
      const { error: insertError } = await bankDb.from('bridge_files').insert(built.row);
      if (!mountedRef.current) return;
      if (insertError) {
        setFileError('The file could not be saved to the bridge. Please try again.');
        return;
      }
      setFileNote(
        built.trimmed
          ? `${built.row.file_name} was saved for Rex, cut at 300,000 characters.`
          : `${built.row.file_name} was saved with its full text for Rex.`,
      );
    } catch {
      if (mountedRef.current) setFileError('The file could not be read. Please try again.');
    } finally {
      if (mountedRef.current) setFileBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  return (
    <div className="mb-4 rounded-xl border border-orange-500/30 bg-slate-900/60 p-4">
      <div className="flex items-start gap-3 flex-wrap">
        <div>
          <h3 className="text-sm font-bold text-white">
            Drop into Rex&rsquo;s bank
          </h3>
          <p className="text-xs text-slate-400">
            Paste an email, a note, anything Rex should know. It
            lands in his knowledge bank under your name — quietly,
            like a deposit, not a conversation.
          </p>
        </div>
        <span className="ml-auto text-[11px] font-semibold uppercase tracking-wide text-orange-300 bg-orange-400/10 border border-orange-400/30 rounded-full px-2.5 py-1">
          Rex&rsquo;s input bar
        </span>
      </div>

      <textarea
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder="Drop text for Rex here…"
        aria-label="Text to drop into Rex's bank"
        rows={3}
        className="mt-3 w-full rounded-lg border border-slate-700 bg-slate-800/70 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-orange-500/50"
      />
      <div className="mt-2 flex items-center gap-2">
        <button
          type="button"
          onClick={() => void drop()}
          disabled={sending || draft.trim().length === 0}
          className="shrink-0 rounded-lg border border-orange-600/60 bg-orange-800/60 px-3 py-2 text-sm font-medium text-orange-100 disabled:opacity-50"
        >
          {sending ? 'Dropping…' : 'Drop in'}
        </button>
        {note && (
          <p className="text-xs font-semibold text-emerald-300" role="status">
            {note}
          </p>
        )}
      </div>

      {error && (
        <p className="mt-2 text-xs leading-relaxed text-red-300/90" role="alert">
          {error}
        </p>
      )}

      <div className="mt-3 flex items-center gap-2 flex-wrap border-t border-slate-700/60 pt-3">
        <input
          ref={fileInputRef}
          type="file"
          accept={BRIDGE_DOC_ACCEPT}
          aria-label="Text file to save for Rex"
          className="hidden"
          onChange={(e) => void addFile(e.target.files?.[0])}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={fileBusy}
          className="shrink-0 rounded-lg border border-slate-600 bg-slate-800/70 px-3 py-2 text-sm font-medium text-slate-100 disabled:opacity-50"
        >
          {fileBusy ? 'Saving file…' : 'Add a text file'}
        </button>
        <p className="text-xs text-slate-400">
          .txt, .md, .json or .csv. The file&rsquo;s text is saved so Rex can read it.
        </p>
        {fileNote && (
          <p className="w-full text-xs font-semibold text-emerald-300" role="status">
            {fileNote}
          </p>
        )}
        {fileError && (
          <p className="w-full text-xs leading-relaxed text-red-300/90" role="alert">
            {fileError}
          </p>
        )}
      </div>
    </div>
  );
}

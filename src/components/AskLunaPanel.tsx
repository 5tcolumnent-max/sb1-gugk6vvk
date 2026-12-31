import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';

/**
 * Ask Luna panel — Lane 1 of the Dec 28, 2026 lanes prep sheet,
 * built ON THE BRIDGE, at Flip's direction Dec 28, 2026 ("I'ma
 * start the first one with you… you're the channel to everybody
 * else" — Luna is Lane 1 because she is Rex's channel to the rest
 * of the board).
 *
 * STAGED Dec 28, 2026 in
 * `rex-app-wiring-staging/2026-12-28-luna-lane/` — a NEW standalone
 * file, additive only. Repo path at merge time:
 * `src/components/AskLunaPanel.tsx` in
 * `5tcolumnent-max/sb1-gugk6vvk`, against the app exactly as merged
 * through PR #15 and Supabase project `dmaydoibljhexcuimvzp`.
 *
 * ── How this lane works (and what it honestly is) ──────────────
 *
 * There is NO external "Luna API key" in this lane, and none is
 * invented. Luna already reaches Rex through the Luna Bridge — the
 * `bridge_notes` table this same app already reads and writes for
 * the Luna Hub (see LunaHubModal.tsx). This panel is a dedicated
 * question-and-answer surface on that same bridge:
 *
 *   QUESTION  — the signed-in user types a question here. The
 *   panel inserts one bridge_notes row:
 *     note_key : `askluna:q:<uuid>`     (the <uuid> is minted here)
 *     title    : `ask-luna:Luna`
 *     author   : `flip`
 *     kind     : `note`, source_chat: `main`
 *     body     : the question text
 *
 *   ANSWER — Luna's side (her existing bridge watch, ~1-minute
 *   poll) picks the question up, Luna answers, and the answer is
 *   posted back as a second bridge_notes row:
 *     note_key : `askluna:a:<uuid>`     (SAME <uuid> as the question)
 *     title    : `ask-luna:Luna`
 *     author   : `luna`
 *     body     : the answer text
 *
 *   This panel polls for `askluna:%` rows and pairs each answer
 *   with its question by the shared <uuid>.
 *
 * HONEST LATENCY LABEL — read before believing anything else on
 * this panel: this lane is BRIDGE-CARRIED, NOT REAL-TIME. There
 * is no API call and no instant reply. An answer arrives only
 * after Luna's watch picks the note up (about a minute, class)
 * AND Luna has actually answered — which can take longer. A
 * question with no answer row yet is shown as waiting, never as
 * answered. If the Hub speak-on-arrival gate (Step 0 of the prep
 * sheet) is still unproven on Flip's phone, nothing here changes
 * that: this panel is text on the bridge, same as the Hub.
 *
 * Why no Edge Function: the Hub already proves this exact path —
 * signed-in read/write on bridge_notes under the table's existing
 * RLS (`bridge_authenticated_all`), through this app's own
 * Supabase client, with no secret anywhere. An edge function
 * would add a deploy step and a service-key surface to move the
 * same rows. If a future direct Luna API lane (the prep sheet's
 * original Lane 1 door) is ever opened with a real key, it lands
 * as its own function + panel revision and this bridge lane stays
 * as the fallback — additive only, per the standing rule.
 *
 * bridge_notes is not in the generated Database types, so — same
 * as LunaHubModal.tsx — the client is used through a narrow
 * untyped alias for this table only.
 */

const bridgeDb = supabase as unknown as {
  from: (table: string) => any;
};

const QUESTION_KEY_PREFIX = 'askluna:q:';
const ANSWER_KEY_PREFIX = 'askluna:a:';
const LANE_TITLE = 'ask-luna:Luna';
const MAX_QUESTION_CHARS = 2000;
const POLL_MS = 20000;
// Luna's side is down (Dec 31, 2026): a question with no answer after this
// long is shown as "offline, no reply yet" instead of waiting forever. The
// question stays on the bridge, so Luna still gets it when she is back.
const OFFLINE_AFTER_MS = 75_000;
const OFFLINE_NOTICE =
  "Luna's side is offline. Your message is saved on the bridge. No reply yet.";

interface BridgeRow {
  id: string;
  author: string;
  title: string;
  body: string;
  note_key: string;
  created_at: string;
}

interface QaPair {
  uuid: string;
  question: string;
  askedAt: string;
  answer: string | null;
  answeredAt: string | null;
}

type LoadState =
  | { kind: 'loading' }
  | { kind: 'ready' }
  | { kind: 'unavailable'; message: string };

function pairRows(rows: BridgeRow[]): QaPair[] {
  const questions = new Map<string, BridgeRow>();
  const answers = new Map<string, BridgeRow>();
  for (const row of rows) {
    if (typeof row.note_key !== 'string') continue;
    if (row.note_key.startsWith(QUESTION_KEY_PREFIX)) {
      questions.set(row.note_key.slice(QUESTION_KEY_PREFIX.length), row);
    } else if (row.note_key.startsWith(ANSWER_KEY_PREFIX)) {
      answers.set(row.note_key.slice(ANSWER_KEY_PREFIX.length), row);
    }
  }
  const pairs: QaPair[] = [];
  for (const [uuid, q] of questions) {
    const a = answers.get(uuid);
    pairs.push({
      uuid,
      question: q.body,
      askedAt: q.created_at,
      answer: a ? a.body : null,
      answeredAt: a ? a.created_at : null,
    });
  }
  pairs.sort((x, y) => x.askedAt.localeCompare(y.askedAt));
  return pairs;
}

export default function AskLunaPanel() {
  const [draft, setDraft] = useState('');
  const [pairs, setPairs] = useState<QaPair[]>([]);
  const [load, setLoad] = useState<LoadState>({ kind: 'loading' });
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const mountedRef = useRef(true);
  const [now, setNow] = useState(() => Date.now());

  // Re-render every 5 seconds so a waiting question turns into the
  // offline notice once OFFLINE_AFTER_MS has passed.
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 5000);
    return () => window.clearInterval(timer);
  }, []);

  const refresh = useCallback(async () => {
    const { data, error } = await bridgeDb
      .from('bridge_notes')
      .select('id, author, title, body, note_key, created_at')
      .like('note_key', 'askluna:%')
      .order('created_at', { ascending: true })
      .limit(100);
    if (!mountedRef.current) return;
    if (error || !data) {
      setLoad({
        kind: 'unavailable',
        message:
          'The bridge could not be read just now. Nothing was ' +
          'retried automatically — tap Refresh to try again.',
      });
      return;
    }
    setPairs(pairRows(data as BridgeRow[]));
    setLoad({ kind: 'ready' });
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void refresh();
    const timer = window.setInterval(() => void refresh(), POLL_MS);
    return () => {
      mountedRef.current = false;
      window.clearInterval(timer);
    };
  }, [refresh]);

  async function ask() {
    const q = draft.trim().slice(0, MAX_QUESTION_CHARS);
    if (q.length === 0 || sending) return;
    setSending(true);
    setSendError(null);
    const uuid =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const { error } = await bridgeDb.from('bridge_notes').insert({
      source_chat: 'main',
      author: 'flip',
      kind: 'note',
      note_key: `${QUESTION_KEY_PREFIX}${uuid}`,
      title: LANE_TITLE,
      body: q,
    });
    setSending(false);
    if (error) {
      // Keep the draft — Flip's words are never dropped on a
      // failed send, and nothing is retried behind his back.
      setSendError(
        'The question could not be posted to the bridge. Your ' +
          'text is still in the box — tap Ask Luna to try again.',
      );
      return;
    }
    setDraft('');
    void refresh();
  }

  const waiting = pairs.filter((p) => p.answer === null).length;

  return (
    <div className="rounded-xl border border-slate-700/60 bg-slate-900/60 p-4">
      <div className="flex items-start gap-3 flex-wrap">
        <div>
          <h3 className="text-base font-semibold text-slate-100">
            Ask Luna
          </h3>
          <p className="text-xs text-slate-400">
            Lane 1 — Luna is Rex’s channel to the rest of the board.
            A question posted here rides the Luna Bridge to Luna as
            a tagged note; her answer rides back the same way and
            lands below.
          </p>
        </div>
        <span className="ml-auto text-[11px] font-semibold uppercase tracking-wide text-sky-300 bg-sky-400/10 border border-sky-400/30 rounded-full px-2.5 py-1">
          Bridge lane — not real-time
        </span>
      </div>

      <p className="mt-3 text-xs leading-relaxed text-amber-200/80">
        Honest timing: this is <strong>not</strong> a live API call.
        Luna’s bridge watch picks questions up on its poll — about a
        minute, class — and the answer itself takes as long as it
        takes. A question marked waiting has genuinely not been
        answered yet.
      </p>

      <div className="mt-3 flex gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void ask();
          }}
          placeholder="Ask Luna something…"
          className="flex-1 min-w-0 rounded-lg border border-slate-700 bg-slate-800/70 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500"
        />
        <button
          type="button"
          onClick={() => void ask()}
          disabled={sending || draft.trim().length === 0}
          className="shrink-0 rounded-lg border border-sky-600/60 bg-sky-800/60 px-3 py-2 text-sm font-medium text-sky-100 disabled:opacity-50"
        >
          {sending ? 'Posting…' : 'Ask Luna'}
        </button>
        <button
          type="button"
          onClick={() => void refresh()}
          className="shrink-0 rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 text-sm font-medium text-slate-100"
        >
          Refresh
        </button>
      </div>

      {sendError && (
        <p className="mt-3 text-xs leading-relaxed text-red-300/90">
          {sendError}
        </p>
      )}

      {load.kind === 'unavailable' && (
        <p className="mt-3 text-xs leading-relaxed text-red-300/90">
          {load.message}
        </p>
      )}

      {load.kind === 'ready' && pairs.length === 0 && (
        <p className="mt-3 text-xs text-slate-400">
          No questions yet on this lane. The first one posted above
          is the lane’s first real use.
        </p>
      )}

      {pairs.length > 0 && (
        <div className="mt-3">
          {waiting > 0 && (
            <p className="text-xs text-slate-400">
              {waiting === 1
                ? '1 question waiting for Luna.'
                : `${waiting} questions waiting for Luna.`}
            </p>
          )}
          <ul className="mt-2 space-y-3">
            {pairs.map((p) => (
              <li key={p.uuid} className="text-xs">
                <p className="leading-relaxed text-slate-100">
                  <span className="font-semibold text-slate-300">
                    You asked:
                  </span>{' '}
                  {p.question}
                </p>
                {p.answer !== null ? (
                  <p className="mt-1 leading-relaxed text-sky-100 bg-sky-500/10 border border-sky-500/25 rounded-lg px-3 py-2">
                    <span className="font-semibold text-sky-300">
                      Luna:
                    </span>{' '}
                    {p.answer}
                  </p>
                ) : now - Date.parse(p.askedAt) >= OFFLINE_AFTER_MS ? (
                  <p className="mt-1 leading-relaxed text-amber-200 bg-amber-500/10 border border-amber-500/25 rounded-lg px-3 py-2">
                    <span className="mr-2 rounded-full border border-amber-500/50 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide">
                      Offline
                    </span>
                    {OFFLINE_NOTICE} If Luna answers later, her reply
                    still lands here.
                  </p>
                ) : (
                  <p className="mt-1 leading-relaxed text-amber-200/80">
                    Waiting for Luna — posted to the bridge, not yet
                    answered. This panel checks again on its own
                    every 20 seconds while it is open.
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

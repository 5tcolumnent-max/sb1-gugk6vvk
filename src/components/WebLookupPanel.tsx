import { useState } from 'react';
import { supabase } from '../lib/supabase';

/**
 * Web Lookup panel — Lane 4 of the Dec 28, 2026 lanes prep sheet:
 * Rex looking things up himself, through his own back-end door
 * (the `web-lookup` Supabase Edge Function) instead of the phone
 * merely opening Chrome.
 *
 * Added Dec 28, 2026 — a NEW standalone file, additive only.
 * Mounted in RoboticsDashboard (PR #16). The lane is LIVE: the
 * provider is Tavily (slot filled, PR #17), the key is stored as
 * the `WEB_LOOKUP_API_KEY` Supabase secret, and the `web-lookup`
 * edge function is deployed and answering. If the back-end ever
 * answers `lane_not_configured`, this panel still shows that
 * plainly instead of pretending to search.
 */

interface WebLookupResult {
  title: string;
  url: string;
  snippet: string;
}

type PanelState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'results'; query: string; results: WebLookupResult[] }
  | { kind: 'not_configured'; message: string }
  | { kind: 'error'; message: string };

const NOT_CONFIGURED_FALLBACK =
  'This lane is not configured yet: no search provider has been ' +
  'chosen and no API key is stored. Both are Flip’s steps — the ' +
  'panel will search only once the lane is real.';

export default function WebLookupPanel() {
  const [query, setQuery] = useState('');
  const [state, setState] = useState<PanelState>({ kind: 'idle' });

  function clearSearch() {
    setQuery('');
    setState({ kind: 'idle' });
  }

  async function runLookup() {
    const q = query.trim();
    if (q.length === 0 || state.kind === 'loading') return;
    setState({ kind: 'loading' });
    try {
      const { data, error } = await supabase.functions.invoke(
        'web-lookup',
        { body: { query: q } },
      );
      if (error) {
        // The function answers non-2xx with a JSON body when the
        // lane is not configured or no provider is selected;
        // supabase-js surfaces that as an error whose `context` is
        // the raw Response — read the body's error code so the
        // panel can say "not configured" honestly instead of
        // showing a generic failure.
        let code = '';
        let message = '';
        try {
          const errBody = await (
            error as { context?: { json?: () => Promise<unknown> } }
          )?.context?.json?.();
          if (errBody !== null && typeof errBody === 'object') {
            const rec = errBody as { error?: unknown; message?: unknown };
            if (typeof rec.error === 'string') code = rec.error;
            if (typeof rec.message === 'string') message = rec.message;
          }
        } catch {
          // Body unreadable — fall through to the generic states.
        }
        if (
          code === 'lane_not_configured' ||
          code === 'provider_not_selected'
        ) {
          setState({
            kind: 'not_configured',
            message: message || NOT_CONFIGURED_FALLBACK,
          });
        } else {
          setState({
            kind: 'error',
            message:
              message ||
              'The lookup could not be completed. Nothing was ' +
                'retried automatically.',
          });
        }
        return;
      }
      if (
        data !== null &&
        typeof data === 'object' &&
        (data as { configured?: unknown }).configured === false
      ) {
        const rec = data as { message?: unknown };
        setState({
          kind: 'not_configured',
          message:
            typeof rec.message === 'string'
              ? rec.message
              : NOT_CONFIGURED_FALLBACK,
        });
        return;
      }
      const resultsRaw =
        data !== null && typeof data === 'object'
          ? (data as { results?: unknown }).results
          : undefined;
      const results: WebLookupResult[] = Array.isArray(resultsRaw)
        ? (resultsRaw as WebLookupResult[])
        : [];
      setState({ kind: 'results', query: q, results });
    } catch {
      setState({
        kind: 'error',
        message:
          'The lookup could not be completed. Nothing was retried ' +
          'automatically.',
      });
    }
  }

  return (
    <div className="rounded-xl border border-slate-700/60 bg-slate-900/60 p-4">
      <div className="flex items-start gap-3 flex-wrap">
        <div>
          <h3 className="text-base font-semibold text-slate-100">
            Web Lookup
          </h3>
          <p className="text-xs text-slate-400">
            Rex looks things up himself — a question goes to his own
            back-end lookup door and answers come back as a list of
            sources, not the phone just opening Chrome.
          </p>
        </div>
        <span className="ml-auto text-[11px] font-semibold uppercase tracking-wide text-emerald-300 bg-emerald-400/10 border border-emerald-400/30 rounded-full px-2.5 py-1">
          Live
        </span>
      </div>

      <div className="mt-3 flex gap-2">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void runLookup();
          }}
          placeholder="What should Rex look up?"
          className="flex-1 min-w-0 rounded-lg border border-slate-700 bg-slate-800/70 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500"
        />
        {query.length > 0 && (
          <button
            type="button"
            onClick={clearSearch}
            aria-label="Clear search"
            className="shrink-0 rounded-lg border border-slate-600 bg-slate-800 px-2.5 py-2 text-sm font-medium leading-none text-slate-300"
          >
            ×
          </button>
        )}
        <button
          type="button"
          onClick={() => void runLookup()}
          disabled={state.kind === 'loading' || query.trim().length === 0}
          className="shrink-0 rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 text-sm font-medium text-slate-100 disabled:opacity-50"
        >
          {state.kind === 'loading' ? 'Looking…' : 'Look up'}
        </button>
      </div>

      {state.kind === 'not_configured' && (
        <p className="mt-3 text-xs leading-relaxed text-amber-200/80">
          {state.message}
        </p>
      )}

      {state.kind === 'error' && (
        <p className="mt-3 text-xs leading-relaxed text-red-300/90">
          {state.message}
        </p>
      )}

      {state.kind === 'results' && (
        <div className="mt-3">
          <p className="text-xs text-slate-400">
            Results for{' '}
            <span className="text-slate-200">“{state.query}”</span>
            {state.results.length === 0
              ? ' — the provider returned no results.'
              : ''}
          </p>
          <ul className="mt-2 space-y-2">
            {state.results.map((r) => (
              <li key={r.url} className="text-xs">
                <a
                  href={r.url}
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-sky-300 underline decoration-sky-300/40 underline-offset-2"
                >
                  {r.title || r.url}
                </a>
                {r.snippet && (
                  <p className="mt-0.5 leading-relaxed text-slate-300">
                    {r.snippet}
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

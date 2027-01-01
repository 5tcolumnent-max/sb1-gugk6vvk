import { useCallback, useEffect, useRef, useState } from 'react';
import { ExternalLink, Eye, RefreshCw, Wifi, WifiOff } from 'lucide-react';
import { supabase } from '../lib/supabase';

interface EyesResponse {
  ok: boolean;
  online: boolean;
  has_frame: boolean;
  url: string | null;
  updated_at: string | null;
  last_seen: string | null;
  age_s: number | null;
  size_bytes?: number;
  rssi?: number | null;
  uptime_s?: number | null;
  camera_sensor?: string | null;
  frame_count?: number;
  error?: string;
}

const POLL_MS = 2500;

// Rex's ESP32-S3 eye camera on Flip's home Wi-Fi. The live stream is
// plain http on a local address, so it cannot be embedded in this
// https app (browsers block mixed content). Opening it as its own
// top-level page in a new tab is allowed. Change the address here.
export const REX_EYE_CAM_HOST = '192.168.1.119';
export const REX_EYE_LIVE_STREAM_URL = `http://${REX_EYE_CAM_HOST}/stream`;

function formatAge(ageS: number | null): string {
  if (ageS === null || !Number.isFinite(ageS)) return 'never';
  if (ageS < 5) return 'just now';
  if (ageS < 60) return `${ageS}s ago`;
  const m = Math.floor(ageS / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ${m % 60}m ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function formatClock(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' });
}

export default function RexEyesView() {
  const [data, setData] = useState<EyesResponse | null>(null);
  const [displayUrl, setDisplayUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const mountedRef = useRef(true);
  const inFlightRef = useRef(false);

  const fetchLatest = useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      const { data: sessData } = await supabase.auth.getSession();
      const token = sessData.session?.access_token;
      if (!token) {
        if (mountedRef.current) {
          setErrorMsg('Sign in as Flip to view Rex’s live eyes.');
          setLoading(false);
        }
        return;
      }

      const baseUrl = String(import.meta.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
      const anonKey = String(import.meta.env.VITE_SUPABASE_ANON_KEY || '');
      const res = await fetch(`${baseUrl}/functions/v1/rex-eyes`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          apikey: anonKey,
        },
        cache: 'no-store',
      });

      if (!mountedRef.current) return;
      if (res.status === 401 || res.status === 403) {
        setErrorMsg('Only Flip’s signed-in account can view Rex’s eyes.');
        setLoading(false);
        return;
      }
      if (!res.ok) {
        setErrorMsg(`Could not reach Rex’s eyes (HTTP ${res.status}).`);
        setLoading(false);
        return;
      }

      const json = (await res.json()) as EyesResponse;
      setData(json);
      setErrorMsg(null);
      setLoading(false);

      if (json.url) {
        // Preload next signed URL so the visible frame swaps without flickering.
        const img = new Image();
        img.onload = () => {
          if (mountedRef.current) setDisplayUrl(json.url);
        };
        img.src = json.url;
      }
    } catch {
      if (mountedRef.current) {
        setErrorMsg('Could not reach Rex’s eyes right now. Tap Refresh to try again.');
        setLoading(false);
      }
    } finally {
      inFlightRef.current = false;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void fetchLatest();

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchLatest();
      }
    }, POLL_MS);

    const onVis = () => {
      if (document.visibilityState === 'visible') void fetchLatest();
    };
    document.addEventListener('visibilitychange', onVis);

    return () => {
      mountedRef.current = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [fetchLatest]);

  const online = Boolean(data?.online);
  const lastSeenText = data?.last_seen
    ? `${formatAge(data.age_s)} · ${formatClock(data.last_seen)}`
    : 'No frame yet';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-700/60 bg-slate-900/70 px-3.5 py-2.5">
        <div className="flex items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold ${
              online
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                : 'border-amber-500/40 bg-amber-500/15 text-amber-200'
            }`}
          >
            {online ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            {online ? 'ONLINE' : 'OFFLINE'}
          </span>
          <span className="text-xs text-slate-300">
            Last seen: <strong className="text-slate-100">{lastSeenText}</strong>
          </span>
        </div>
        <button
          type="button"
          onClick={() => void fetchLatest()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-600 bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-100 hover:bg-slate-700"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      {loading && (
        <p className="text-sm text-slate-400">Connecting to Rex’s eyes…</p>
      )}

      {errorMsg && (
        <p className="text-sm leading-relaxed text-red-300/90" role="alert">
          {errorMsg}
        </p>
      )}

      {!loading && !errorMsg && !displayUrl && !data?.has_frame && (
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-700/60 bg-slate-900/50 px-6 py-10 text-center">
          <Eye className="mb-2 h-8 w-8 text-slate-500" />
          <p className="text-sm font-medium text-slate-200">Camera offline, no frames yet</p>
          <p className="mt-1 text-xs text-slate-400">
            Once the ESP32-S3-CAM is powered on and sending pictures, the latest one appears here and refreshes about every 2.5 seconds.
          </p>
        </div>
      )}

      {displayUrl && (
        <div className="overflow-hidden rounded-xl border border-slate-700/70 bg-black">
          <img
            src={displayUrl}
            alt="Latest frame from Rex's ESP32-S3-CAM eyes"
            className="block w-full h-auto object-contain max-h-[60vh] mx-auto"
          />
          <p className="bg-slate-950/90 px-3 py-1.5 text-center text-xs text-slate-300">
            Latest cloud picture · {data?.updated_at || data?.last_seen ? formatAge(data.age_s) : 'age unknown'}
            {data?.updated_at || data?.last_seen ? ` · ${formatClock(data.updated_at ?? data.last_seen)}` : ''}
          </p>
        </div>
      )}

      {data?.has_frame && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
          {data.camera_sensor && <span>Sensor: {data.camera_sensor}</span>}
          {typeof data.rssi === 'number' && <span>Wi-Fi: {data.rssi} dBm</span>}
          {typeof data.size_bytes === 'number' && data.size_bytes > 0 && (
            <span>Frame: {(data.size_bytes / 1024).toFixed(1)} KB</span>
          )}
          {typeof data.uptime_s === 'number' && (
            <span>Uptime: {Math.floor(data.uptime_s / 60)}m {data.uptime_s % 60}s</span>
          )}
        </div>
      )}

      <div className="space-y-1.5">
        <a
          href={REX_EYE_LIVE_STREAM_URL}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-orange-500/50 bg-orange-600/80 px-3.5 py-2 text-sm font-bold text-white hover:bg-orange-600 transition-colors"
        >
          Open live view (home Wi-Fi)
          <ExternalLink className="h-4 w-4" />
        </a>
        <p className="text-xs text-slate-400">
          The live view only works when this phone is on the same Wi-Fi as Rex’s camera.
        </p>
      </div>

      <p className="text-xs text-slate-400">
        Refreshes about every 2.5 seconds while open. You can also ask Rex “What do you see?” in chat.
      </p>
    </div>
  );
}

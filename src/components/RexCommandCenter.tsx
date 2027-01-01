import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Cpu,
  Eye,
  KeyRound,
  RefreshCw,
  Wifi,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  listLunaOutboxNotes,
  queueLunaOutboxNote,
  updateLunaOutboxStatus,
  type LunaOutboxItem,
} from '../lib/rexOutbox';

interface BoardSummary {
  board_id: string;
  name: string;
  role: string;
  hardware: string | null;
  firmware_version: string | null;
  last_seen: string | null;
  online: boolean;
  has_own_key: boolean;
  key_rotated_at: string | null;
}

interface TelemetryPoint {
  id: number;
  board_id: string;
  ts: string;
  source: string;
  rssi: number | null;
  uptime_s: number | null;
  free_heap: number | null;
  temp_c: number | null;
  fps: number | null;
  upload_ok: number | null;
  upload_fail: number | null;
  voltage_v: number | null;
  current_ma: number | null;
}

interface AlertItem {
  id: number;
  board_id: string;
  rule: string;
  severity: 'info' | 'warning' | 'critical';
  message: string;
  value: number | null;
  threshold: number | null;
  status: 'open' | 'acknowledged' | 'resolved';
  created_at: string;
  updated_at: string;
  acknowledged_at: string | null;
  resolved_at: string | null;
}

interface EyesTile {
  device_id: string;
  online: boolean;
  age_s: number | null;
  updated_at?: string | null;
  rssi?: number | null;
  frame_count?: number;
  camera_sensor?: string | null;
}

interface SnapshotResponse {
  ok: boolean;
  generated_at: string;
  boards: BoardSummary[];
  telemetry_by_board: Record<string, TelemetryPoint[]>;
  alerts: AlertItem[];
  eyes: EyesTile;
}

const POLL_MS = 15_000;

function formatAge(iso: string | null | undefined): string {
  if (!iso) return 'Never seen';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'Unknown';
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (s < 5) return 'just now';
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function formatUptime(s: number | null | undefined): string {
  if (s == null) return '—';
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

function Sparkline({
  values,
  color = '#f97316',
  label,
  unit = '',
}: {
  values: number[];
  color?: string;
  label: string;
  unit?: string;
}) {
  if (values.length < 2) return null;
  const w = 112;
  const h = 28;
  const pad = 3;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values
    .map((v, idx) => {
      const x = pad + (idx / (values.length - 1)) * (w - pad * 2);
      const y = h - pad - ((v - min) / span) * (h - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const latest = values[values.length - 1];
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1.5">
      <div className="min-w-0">
        <div className="text-[10px] uppercase tracking-wider text-slate-400">{label}</div>
        <div className="text-xs font-bold text-slate-100">
          {Number.isInteger(latest) ? latest : latest.toFixed(1)}
          {unit}
        </div>
      </div>
      <svg
        width={w}
        height={h}
        viewBox={`0 0 ${w} ${h}`}
        aria-label={`${label} trend`}
        className="shrink-0 overflow-visible"
      >
        <polyline
          fill="none"
          stroke={color}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={pts}
        />
      </svg>
    </div>
  );
}



// Phase 3 step 29: configurable 2S rail / overcurrent thresholds (rex_alert_thresholds, owner-only RLS).
interface ThresholdRow {
  rule: string;
  label: string;
  warn_value: number | null;
  critical_value: number | null;
  unit: string | null;
  enabled: boolean;
  note: string | null;
}

function Phase3ThresholdsCard() {
  const [rows, setRows] = useState<ThresholdRow[]>([]);
  const [draft, setDraft] = useState<Record<string, { warn: string; crit: string }>>({});
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (supabase as any)
      .from('rex_alert_thresholds')
      .select('rule, label, warn_value, critical_value, unit, enabled, note')
      .order('rule');
    if (error || !Array.isArray(data)) { setNote('Thresholds are visible only when signed in as Flip.'); return; }
    setRows(data as ThresholdRow[]);
    const d: Record<string, { warn: string; crit: string }> = {};
    for (const r of data as ThresholdRow[]) d[r.rule] = { warn: r.warn_value == null ? '' : String(r.warn_value), crit: r.critical_value == null ? '' : String(r.critical_value) };
    setDraft(d);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const save = async (rule: string) => {
    const d = draft[rule];
    if (!d) return;
    const warn = d.warn.trim() === '' ? null : Number(d.warn);
    const crit = d.crit.trim() === '' ? null : Number(d.crit);
    if ((warn != null && !Number.isFinite(warn)) || (crit != null && !Number.isFinite(crit))) { setNote('Enter numbers only.'); return; }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase as any)
      .from('rex_alert_thresholds')
      .update({ warn_value: warn, critical_value: crit, updated_at: new Date().toISOString() })
      .eq('rule', rule);
    setNote(error ? 'Could not save threshold.' : 'Threshold saved.');
    void load();
  };

  return (
    <div className="rounded-xl border border-amber-500/30 bg-slate-950/70 p-3.5 space-y-2">
      <p className="text-xs font-bold text-amber-200">Power Alert Thresholds — 2S rail &amp; overcurrent</p>
      <p className="text-[11px] text-slate-400">
        Checked on every telemetry reading that includes voltage or current. INA219 range is about 3.2 A.
      </p>
      {rows.map((r) => (
        <div key={r.rule} className="rounded-lg border border-slate-800 bg-slate-900/70 p-2.5 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-200">{r.label}</span>
            <span className="text-[10px] text-slate-500">{r.enabled ? 'on' : 'off'}</span>
          </div>
          <div className="flex items-center gap-2 flex-wrap text-[11px] text-slate-400">
            {r.rule !== 'rail_2s_overvoltage' && (
              <label className="flex items-center gap-1">Warn
                <input value={draft[r.rule]?.warn ?? ''} onChange={(e) => setDraft((p) => ({ ...p, [r.rule]: { warn: e.target.value, crit: p[r.rule]?.crit ?? '' } }))}
                  className="w-16 rounded bg-slate-950 border border-slate-700 px-1.5 py-0.5 text-slate-100" />
              </label>
            )}
            <label className="flex items-center gap-1">Critical
              <input value={draft[r.rule]?.crit ?? ''} onChange={(e) => setDraft((p) => ({ ...p, [r.rule]: { warn: p[r.rule]?.warn ?? '', crit: e.target.value } }))}
                className="w-16 rounded bg-slate-950 border border-slate-700 px-1.5 py-0.5 text-slate-100" />
            </label>
            <span>{r.unit}</span>
            <button type="button" onClick={() => void save(r.rule)} className="ml-auto rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-[11px] text-slate-200">Save</button>
          </div>
          {r.note && <p className="text-[10px] text-slate-500">{r.note}</p>}
        </div>
      ))}
      {note && <p className="text-[11px] text-amber-200">{note}</p>}
    </div>
  );
}

// Phase 3 step 36: secure OTA releases. Approve/cancel only; uploads and signing happen off the app.
interface OtaRelease {
  id: string;
  board_id: string;
  version: string;
  sha256: string;
  size_bytes: number | null;
  status: string;
  device_detail: string | null;
  created_at: string;
}

function OtaReleasesCard() {
  const [rels, setRels] = useState<OtaRelease[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.functions.invoke('rex-ota?owner=1', { method: 'GET' });
    if (error || !data) { setNote('Firmware releases are visible only when signed in as Flip.'); return; }
    setRels(((data as { releases?: OtaRelease[] }).releases) ?? []);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const act = async (action: 'approve' | 'cancel', id: string) => {
    setBusy(id);
    const { data, error } = await supabase.functions.invoke('rex-ota', { method: 'POST', body: { action, release_id: id } });
    setBusy(null);
    setNote(error || !data ? 'Could not update the release.' : action === 'approve' ? 'Approved. The board installs it on its next check (about 1 minute).' : 'Cancelled.');
    void load();
  };

  return (
    <div className="rounded-xl border border-sky-500/30 bg-slate-950/70 p-3.5 space-y-2">
      <p className="text-xs font-bold text-sky-200">Secure Firmware Updates (OTA)</p>
      <p className="text-[11px] text-slate-400">
        A board installs an update only after you approve it here, and only if its SHA-256 and signature match the key baked into the firmware. A new image that does not start healthy rolls back automatically.
      </p>
      {rels.length === 0 ? (
        <p className="text-[11px] text-slate-500">No firmware releases yet.</p>
      ) : (
        rels.map((r) => (
          <div key={r.id} className="rounded-lg border border-slate-800 bg-slate-900/70 p-2.5 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-200">{r.board_id} → {r.version}</p>
              <p className="text-[10px] text-slate-500 truncate">sha256 {r.sha256.slice(0, 16)}… · {r.status}{r.device_detail ? ' · ' + r.device_detail : ''}</p>
            </div>
            <div className="flex gap-1 shrink-0">
              {r.status === 'pending' && (
                <button type="button" disabled={busy === r.id} onClick={() => { if (window.confirm('Approve this firmware update for ' + r.board_id + '?')) void act('approve', r.id); }}
                  className="rounded bg-emerald-600/80 border border-emerald-500/40 px-2 py-0.5 text-[11px] font-bold text-white">Approve</button>
              )}
              {(r.status === 'pending' || r.status === 'approved') && (
                <button type="button" disabled={busy === r.id} onClick={() => void act('cancel', r.id)}
                  className="rounded bg-slate-800 border border-slate-700 px-2 py-0.5 text-[11px] text-slate-300">Cancel</button>
              )}
            </div>
          </div>
        ))
      )}
      {note && <p className="text-[11px] text-sky-200">{note}</p>}
    </div>
  );
}

// Phase 2 step 23: cloud e-stop flag for rex-body-1 (rex-body function, owner-only writes).
// The flag can only STOP motion. Clearing it never arms servos; arming stays a
// manual serial "reset" + "arm" at the bench. The hardware e-stop works without the cloud.
function BodyEstopCard() {
  const [estop, setEstop] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [confirmStop, setConfirmStop] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase.functions.invoke('rex-body?board_id=rex-body-1', { method: 'GET' });
    if (error || !data) { setNote('Could not read the cloud e-stop flag.'); return; }
    setEstop(Boolean((data as { estop?: boolean }).estop));
  }, []);

  useEffect(() => { void load(); }, [load]);

  const setFlag = async (value: boolean) => {
    setBusy(true);
    setNote(null);
    try {
      const { data, error } = await supabase.functions.invoke('rex-body', {
        method: 'POST',
        body: { board_id: 'rex-body-1', estop: value },
      });
      if (error || !data) setNote('Could not change the cloud e-stop flag.');
      else {
        setEstop(value);
        setNote(value
          ? 'Cloud e-stop SET. The body controller stops and latches within about 5 seconds of its next check.'
          : 'Cloud e-stop cleared. Servos stay disabled until you type reset, then arm, at the bench.');
      }
    } finally {
      setBusy(false);
      setConfirmStop(false);
    }
  };

  return (
    <div className="rounded-xl border border-red-500/40 bg-slate-950/70 p-3.5 space-y-2">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <p className="text-xs font-bold text-red-200">Body Controller — Cloud E-Stop (rex-body-1)</p>
        <span className={`text-[10px] font-semibold rounded-full border px-2 py-0.5 ${estop ? 'text-red-100 bg-red-500/20 border-red-400/50' : 'text-slate-300 bg-slate-700/30 border-slate-600/50'}`}>
          {estop === null ? 'unknown' : estop ? 'E-STOP SET' : 'clear'}
        </span>
      </div>
      <p className="text-[11px] text-slate-400">
        Software stop only, over Wi-Fi. It does not replace the hardware e-stop button, which must also cut servo power through a relay or contactor.
      </p>
      <div className="flex items-center gap-2 flex-wrap">
        {!estop && !confirmStop && (
          <button type="button" disabled={busy} onClick={() => setConfirmStop(true)}
            className="rounded-lg bg-red-600/80 border border-red-500/50 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-40">
            Set cloud e-stop
          </button>
        )}
        {!estop && confirmStop && (
          <>
            <button type="button" disabled={busy} onClick={() => void setFlag(true)}
              className="rounded-lg bg-red-600 border border-red-400 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-40">
              Confirm stop
            </button>
            <button type="button" onClick={() => setConfirmStop(false)}
              className="rounded-lg bg-slate-800 border border-slate-700 px-3 py-1.5 text-xs text-slate-300">
              Cancel
            </button>
          </>
        )}
        {estop && (
          <button type="button" disabled={busy} onClick={() => void setFlag(false)}
            className="rounded-lg bg-slate-800 border border-slate-600 px-3 py-1.5 text-xs font-semibold text-slate-200 disabled:opacity-40">
            Clear cloud e-stop (does not arm)
          </button>
        )}
        <button type="button" onClick={() => void load()} className="text-[11px] text-slate-400 underline">Refresh</button>
      </div>
      {note && <p className="text-[11px] text-amber-200">{note}</p>}
    </div>
  );
}


// ── Phase 4/5 (items 48, 49, 50, 51): Household Electrical & Environment ──
interface GridReadingRow {
  id: number;
  board_id: string | null;
  recorded_at: string;
  ac_voltage_v: number | null;
  frequency_hz: number | null;
  phase_deg: number | null;
  current_a: number | null;
  power_w: number | null;
  source: string | null;
}

function GridAndEnvironmentCard() {
  const [grid, setGrid] = useState<GridReadingRow | null>(null);
  const [envReading, setEnvReading] = useState<{ temp_c: number | null; humidity_pct: number | null; ts: string | null } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      const [gRes, tRes] = await Promise.all([
        supabase.from('rex_grid_readings').select('id,board_id,recorded_at,ac_voltage_v,frequency_hz,phase_deg,current_a,power_w,source').order('recorded_at', { ascending: false }).limit(1),
        supabase.from('rex_telemetry').select('ts,temp_c,extra').order('ts', { ascending: false }).limit(15),
      ]);
      if (!active) return;
      if (!gRes.error && gRes.data && gRes.data.length > 0) {
        setGrid(gRes.data[0] as GridReadingRow);
      } else {
        setGrid(null);
      }
      if (!tRes.error && tRes.data) {
        const hit = (tRes.data as Array<{ ts: string; temp_c: number | null; extra: Record<string, unknown> | null }>).find(
          (r) => r.extra && typeof r.extra === 'object' && 'env' in r.extra && (r.extra as Record<string, unknown>).env
        );
        if (hit && hit.extra && typeof hit.extra.env === 'object') {
          const e = hit.extra.env as Record<string, unknown>;
          setEnvReading({
            temp_c: typeof e.temp_c === 'number' ? e.temp_c : hit.temp_c,
            humidity_pct: typeof e.humidity_pct === 'number' ? e.humidity_pct : null,
            ts: hit.ts,
          });
        } else {
          setEnvReading(null);
        }
      }
      setLoading(false);
    }
    load();
    return () => { active = false; };
  }, []);

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-100">Household Electrical &amp; Environment</h3>
          <p className="text-xs text-slate-400">
            AC voltage, frequency &amp; phase (items 49–51) and ambient temp/humidity alongside power (item 48).
          </p>
        </div>
        <span className="rounded-full border border-slate-700 bg-slate-800/80 px-2.5 py-0.5 text-[11px] text-slate-300">
          {grid ? 'Live' : 'No data yet'}
        </span>
      </div>

      {loading ? (
        <div className="text-xs text-slate-500">Loading electrical and environment status…</div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 space-y-1.5">
            <div className="text-xs font-medium text-slate-200">Household Electrical (Isolated AC)</div>
            {grid ? (
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div><span className="text-slate-500">AC Voltage:</span> <span className="font-semibold text-slate-100">{grid.ac_voltage_v != null ? `${grid.ac_voltage_v.toFixed(1)} V` : '—'}</span></div>
                <div><span className="text-slate-500">Frequency:</span> <span className="font-semibold text-slate-100">{grid.frequency_hz != null ? `${grid.frequency_hz.toFixed(2)} Hz` : '—'}</span></div>
                <div><span className="text-slate-500">Phase:</span> <span className="font-semibold text-slate-100">{grid.phase_deg != null ? `${grid.phase_deg.toFixed(1)}°` : '—'}</span></div>
                <div><span className="text-slate-500">Power:</span> <span className="font-semibold text-slate-100">{grid.power_w != null ? `${grid.power_w.toFixed(0)} W` : '—'}</span></div>
              </div>
            ) : (
              <p className="text-xs text-slate-400">
                No household electrical data yet — waiting on isolated AC sensors. Alert thresholds (110/105 V low, 126/130 V high, 59.8–60.2 Hz) are active above.
              </p>
            )}
            <p className="text-[11px] text-amber-400/90">
              Safety: INA219 is low-voltage DC only. Never connect it to household AC mains.
            </p>
          </div>

          <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 space-y-1.5">
            <div className="text-xs font-medium text-slate-200">Ambient Temp &amp; Humidity (Item 48)</div>
            {envReading ? (
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div><span className="text-slate-500">Temperature:</span> <span className="font-semibold text-slate-100">{envReading.temp_c != null ? `${envReading.temp_c.toFixed(1)} °C` : '—'}</span></div>
                <div><span className="text-slate-500">Humidity:</span> <span className="font-semibold text-slate-100">{envReading.humidity_pct != null ? `${envReading.humidity_pct.toFixed(1)} %` : '—'}</span></div>
              </div>
            ) : (
              <p className="text-xs text-slate-400">
                No temp/humidity sensor data yet — waiting on SHT31 / BME280 sensor. Thermal alert (warn 45 °C, critical 55 °C) is ready.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Phase 4 (items 17 & 67): Offline Resilience & Local Pi 5 Gemma Brain ──
function OfflineAndLocalBrainCard() {
  const [online, setOnline] = useState<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [endpoint, setEndpoint] = useState<string>(() => {
    try { return localStorage.getItem('rex_local_brain_url') || 'http://rex-pi5.local:8080'; } catch { return 'http://rex-pi5.local:8080'; }
  });
  const [probeState, setProbeState] = useState<string>('');
  const [probing, setProbing] = useState(false);

  useEffect(() => {
    const onUp = () => setOnline(true);
    const onDown = () => setOnline(false);
    window.addEventListener('online', onUp);
    window.addEventListener('offline', onDown);
    return () => {
      window.removeEventListener('online', onUp);
      window.removeEventListener('offline', onDown);
    };
  }, []);

  const saveEndpoint = (val: string) => {
    setEndpoint(val);
    try { localStorage.setItem('rex_local_brain_url', val); } catch { /* ignore */ }
  };

  const testLocalBrain = async () => {
    setProbing(true);
    setProbeState('Checking /health…');
    try {
      const clean = endpoint.replace(/\/+$/, '');
      const res = await fetch(`${clean}/health`, { signal: AbortSignal.timeout(4000) });
      if (!res.ok) {
        setProbeState(`HTTP ${res.status} from local brain`);
      } else {
        const data = (await res.json()) as { ok?: boolean; temp_c?: number; model_present?: boolean };
        setProbeState(`Online — temp ${data.temp_c ?? '—'} °C, model ${data.model_present ? 'loaded' : 'not downloaded yet'}`);
      }
    } catch {
      setProbeState('Unreachable (expected until Raspberry Pi 5 kit is running on LAN).');
    } finally {
      setProbing(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-100">Offline Mode &amp; Local Gemma Brain (Pi 5)</h3>
          <p className="text-xs text-slate-400">
            Provider independence (item 17) and local Gemma 4 E2B endpoint on Raspberry Pi 5 (item 67).
          </p>
        </div>
        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${online ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30' : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'}`}>
          {online ? 'Network Online' : 'Offline Mode'}
        </span>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          type="text"
          value={endpoint}
          onChange={(e) => saveEndpoint(e.target.value)}
          placeholder="http://rex-pi5.local:8080"
          className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 focus:border-orange-500 focus:outline-none"
        />
        <button
          type="button"
          onClick={testLocalBrain}
          disabled={probing}
          className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50"
        >
          {probing ? 'Testing…' : 'Test Local Brain'}
        </button>
      </div>
      {probeState && <div className="text-xs text-slate-300">{probeState}</div>}
    </div>
  );
}

// ── Phase 5 (items 16 & 23): East/West Collectors & Handler Registry ──
interface CollectorRow {
  id: number;
  collector: string;
  recorded_at: string;
  category: string;
  summary: string;
}
interface HandlerRow {
  id: number;
  display_name: string;
  role: string;
  phone_label: string | null;
  enabled: boolean;
  notes: string | null;
}

function CollectorsAndHandlersCard() {
  const [collectors, setCollectors] = useState<CollectorRow[]>([]);
  const [handlers, setHandlers] = useState<HandlerRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      const [cRes, hRes] = await Promise.all([
        supabase.from('rex_collector_readings').select('id,collector,recorded_at,category,summary').order('recorded_at', { ascending: false }).limit(6),
        supabase.from('rex_handlers').select('id,display_name,role,phone_label,enabled,notes').order('id', { ascending: true }),
      ]);
      if (!active) return;
      setCollectors((!cRes.error && cRes.data ? cRes.data : []) as CollectorRow[]);
      setHandlers((!hRes.error && hRes.data ? hRes.data : []) as HandlerRow[]);
      setLoading(false);
    }
    load();
    return () => { active = false; };
  }, []);

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
      <div>
        <h3 className="text-sm font-semibold text-slate-100">East / West Collectors &amp; Handler Registry</h3>
        <p className="text-xs text-slate-400">
          Boundary data collectors (item 16) and multi-handler permissions table (item 23 — owner-only until Flip adds anyone).
        </p>
      </div>
      {loading ? (
        <div className="text-xs text-slate-500">Loading collectors and handlers…</div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 space-y-1.5">
            <div className="text-xs font-medium text-slate-200">East / West Data Collectors</div>
            {collectors.length === 0 ? (
              <p className="text-xs text-slate-400">No collector readings yet — ready for East/West boundary nodes or 4:11 evidence logs.</p>
            ) : (
              <ul className="space-y-1 text-xs text-slate-300">
                {collectors.map((c) => (
                  <li key={c.id} className="flex justify-between gap-2">
                    <span className="uppercase text-orange-400">{c.collector}</span>
                    <span className="truncate flex-1">{c.summary || c.category}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 space-y-1.5">
            <div className="text-xs font-medium text-slate-200">Authorized Handlers</div>
            {handlers.length === 0 ? (
              <p className="text-xs text-slate-400">Owner only (Flip Mos).</p>
            ) : (
              <ul className="space-y-1 text-xs text-slate-300">
                {handlers.map((h) => (
                  <li key={h.id} className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-100">{h.display_name}</span>
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] uppercase text-slate-300">{h.role}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}


// Item 39 — harvested SWEEPIN edge/bump sensors and smart-scale load cells
interface SweeperScaleData {
  any_cliff?: boolean;
  any_bump?: boolean;
  edge?: Array<{ cliff?: boolean; seen?: boolean }>;
  bump?: Array<{ pressed?: boolean; seen?: boolean }>;
  load?: { ok?: boolean; calibrated?: boolean; raw?: number | null; grams?: number | null };
}

function SweeperScaleLine() {
  const [reading, setReading] = useState<{ ts: string; board_id: string; data: SweeperScaleData } | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    let active = true;
    async function load() {
      const res = await supabase
        .from('rex_telemetry')
        .select('ts,board_id,extra')
        .not('extra->sweeper_scale', 'is', null)
        .order('ts', { ascending: false })
        .limit(1);
      if (!active) return;
      if (res.error) { setState('error'); return; }
      const row = res.data?.[0] as { ts: string; board_id: string; extra: Record<string, unknown> } | undefined;
      const data = row?.extra?.sweeper_scale;
      setReading(row && data && typeof data === 'object' ? { ts: row.ts, board_id: row.board_id, data: data as SweeperScaleData } : null);
      setState('ready');
    }
    load();
    const timer = window.setInterval(load, 15000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);

  const d = reading?.data;
  const cliff = d ? Boolean(d.any_cliff || d.edge?.some((x) => x.cliff || x.seen)) : false;
  const bump = d ? Boolean(d.any_bump || d.bump?.some((x) => x.pressed || x.seen)) : false;
  let loadText = 'no data yet';
  if (d?.load?.ok) {
    if (d.load.calibrated && typeof d.load.grams === 'number') loadText = d.load.grams.toFixed(1) + ' g';
    else if (typeof d.load.raw === 'number') loadText = 'raw ' + d.load.raw + ' (not calibrated)';
  }

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-xs text-slate-300">
      <span className="font-semibold text-slate-100">Sweeper &amp; scale sensors: </span>
      {d && reading ? (
        <span>
          Edge/cliff: {d.edge?.length ? (cliff ? 'Cliff detected' : 'Floor') : 'no data yet'}
          {' · '}Bump: {d.bump?.length ? (bump ? 'Bump detected' : 'Clear') : 'no data yet'}
          {' · '}Load: {loadText}
          <span className="text-slate-500">{' · '}{reading.board_id}, {new Date(reading.ts).toLocaleString()}</span>
        </span>
      ) : (
        <span>{state === 'loading' ? 'Loading…' : state === 'error' ? 'Could not read edge, bump and load data.' : 'Edge/cliff: no data yet · Bump: no data yet · Load: no data yet'}</span>
      )}
    </div>
  );
}


// ── Bluetooth Backup Control (v1.2-ble, Web Bluetooth fallback when Wi-Fi is down) ──
const REX_BLE_SVC_UUID    = '7e3a0001-9c4f-4b2e-8a1d-5f6c7b8e9a01';
const REX_BLE_CMD_UUID    = '7e3a0002-9c4f-4b2e-8a1d-5f6c7b8e9a01';
const REX_BLE_ESTOP_UUID  = '7e3a0003-9c4f-4b2e-8a1d-5f6c7b8e9a01';
const REX_BLE_STATUS_UUID = '7e3a0004-9c4f-4b2e-8a1d-5f6c7b8e9a01';

interface BleStatusPayload {
  fw?: string;
  armed?: boolean;
  estop?: boolean;
  btn?: boolean;
  cloud?: boolean;
  wifi?: boolean;
  bonds?: number;
  speed?: number;
  reason?: string;
  v?: number;
  ma?: number;
  pitch?: number;
  roll?: number;
  fall?: boolean;
  mods?: { ina?: number; mpu?: number; fsr?: number; mic?: number; gpio?: number };
}

interface WebBleChar {
  writeValue: (data: BufferSource) => Promise<void>;
  readValue: () => Promise<DataView>;
  startNotifications: () => Promise<WebBleChar>;
  addEventListener: (ev: string, fn: (e: Event) => void) => void;
  value?: DataView;
}
interface WebBleService {
  getCharacteristic: (uuid: string) => Promise<WebBleChar>;
}
interface WebBleGatt {
  connected: boolean;
  connect: () => Promise<WebBleGatt>;
  disconnect: () => void;
  getPrimaryService: (uuid: string) => Promise<WebBleService>;
}
interface WebBleDevice {
  name?: string;
  gatt?: WebBleGatt;
  addEventListener: (ev: string, fn: () => void) => void;
}
interface WebBluetoothApi {
  requestDevice: (opts: { filters: Array<{ services?: string[]; namePrefix?: string }>; optionalServices?: string[] }) => Promise<WebBleDevice>;
}

function BluetoothBackupCard() {
  const bleSupported = typeof navigator !== 'undefined' && 'bluetooth' in navigator;
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [deviceName, setDeviceName] = useState<string>('');
  const [status, setStatus] = useState<BleStatusPayload | null>(null);
  const [msg, setMsg] = useState<string>('');
  const [cmdInput, setCmdInput] = useState<string>('');

  const devRef = useRef<WebBleDevice | null>(null);
  const cmdRef = useRef<WebBleChar | null>(null);
  const estopRef = useRef<WebBleChar | null>(null);
  const statusRef = useRef<WebBleChar | null>(null);

  const parseStatus = (dv?: DataView) => {
    if (!dv) return;
    try {
      const txt = new TextDecoder().decode(dv.buffer.slice(dv.byteOffset, dv.byteOffset + dv.byteLength));
      const parsed = JSON.parse(txt) as BleStatusPayload;
      setStatus(parsed);
    } catch {
      /* ignore partial */
    }
  };

  const connectBle = async () => {
    if (!bleSupported) return;
    setConnecting(true);
    setMsg('Scanning for REX-BODY-1…');
    try {
      const bt = (navigator as unknown as { bluetooth: WebBluetoothApi }).bluetooth;
      const dev = await bt.requestDevice({
        filters: [{ services: [REX_BLE_SVC_UUID] }, { namePrefix: 'REX-BODY' }],
        optionalServices: [REX_BLE_SVC_UUID],
      });
      devRef.current = dev;
      setDeviceName(dev.name || 'REX-BODY-1');
      dev.addEventListener('gattserverdisconnected', () => {
        setConnected(false);
        cmdRef.current = null;
        estopRef.current = null;
        statusRef.current = null;
        setMsg('Bluetooth disconnected.');
      });
      if (!dev.gatt) throw new Error('No GATT server on device');
      const gatt = await dev.gatt.connect();
      const svc = await gatt.getPrimaryService(REX_BLE_SVC_UUID);
      const [cCmd, cEstop, cStatus] = await Promise.all([
        svc.getCharacteristic(REX_BLE_CMD_UUID),
        svc.getCharacteristic(REX_BLE_ESTOP_UUID),
        svc.getCharacteristic(REX_BLE_STATUS_UUID),
      ]);
      cmdRef.current = cCmd;
      estopRef.current = cEstop;
      statusRef.current = cStatus;
      cStatus.addEventListener('characteristicvaluechanged', (ev: Event) => {
        const target = ev.target as unknown as WebBleChar;
        parseStatus(target?.value);
      });
      await cStatus.startNotifications();
      const initial = await cStatus.readValue();
      parseStatus(initial);
      setConnected(true);
      setMsg('Connected. First encrypted command will prompt for the 6-digit passkey shown on Serial Monitor.');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Bluetooth connection cancelled or failed.');
      setConnected(false);
    } finally {
      setConnecting(false);
    }
  };

  const disconnectBle = () => {
    try { devRef.current?.gatt?.disconnect(); } catch { /* ignore */ }
    setConnected(false);
    setMsg('Disconnected.');
  };

  const sendEstop = async () => {
    if (!estopRef.current) { setMsg('Not connected.'); return; }
    try {
      await estopRef.current.writeValue(new TextEncoder().encode('estop'));
      setMsg('BLE E-STOP sent — body controller latched.');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Failed to send E-STOP.');
    }
  };

  const sendCmd = async (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    if (trimmed.toLowerCase() === 'estop') { await sendEstop(); return; }
    if (!cmdRef.current) { setMsg('Not connected.'); return; }
    try {
      await cmdRef.current.writeValue(new TextEncoder().encode(trimmed));
      setMsg(`Sent over encrypted BLE: ${trimmed}`);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Command failed (check pairing/passkey).');
    }
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-100">Bluetooth Backup Control</h3>
          <p className="text-xs text-slate-400">
            Direct BLE fallback for <span className="font-mono text-slate-300">REX-BODY-1</span> (v1.2-ble) when Wi-Fi is down. Single bonded phone; 6-digit passkey on Serial Monitor; hold BOOT 5 s to clear bond.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${connected ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30' : 'bg-slate-800 text-slate-400 border border-slate-700'}`}>
            {connected ? `Connected: ${deviceName}` : 'Not connected'}
          </span>
          {bleSupported && (
            connected ? (
              <button type="button" onClick={disconnectBle} className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700">
                Disconnect
              </button>
            ) : (
              <button type="button" onClick={connectBle} disabled={connecting} className="rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/25 disabled:opacity-50">
                {connecting ? 'Connecting…' : 'Connect / Pair BLE'}
              </button>
            )
          )}
        </div>
      </div>

      {!bleSupported && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          Web Bluetooth is not supported in this browser (for example iPhone Safari or Firefox). Open the Rex Command Center in <strong>Chrome on Android</strong> (or Chrome/Edge on desktop) over HTTPS to use Bluetooth backup.
        </div>
      )}

      {bleSupported && (
        <div className="space-y-3">
          <button
            type="button"
            onClick={sendEstop}
            disabled={!connected}
            className="w-full rounded-xl border-2 border-red-500 bg-red-600 py-3 text-sm font-bold tracking-wide text-white shadow hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-40"
          >
            EMERGENCY STOP (BLE E-STOP — ALWAYS ACCEPTED)
          </button>

          {connected && (
            <>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => sendCmd('disarm')} className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700">Disarm</button>
                <button type="button" onClick={() => sendCmd('neutral')} className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700">Neutral Pose</button>
                <button type="button" onClick={() => sendCmd('reset')} className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/20">Reset E-Stop Latch</button>
                <button type="button" onClick={() => sendCmd('arm')} className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/20">Arm (Neutral)</button>
                <button type="button" onClick={() => sendCmd('status')} className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700">Refresh Status</button>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={cmdInput}
                  onChange={(e) => setCmdInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && cmdInput.trim()) { sendCmd(cmdInput); setCmdInput(''); } }}
                  placeholder="BLE command (e.g. move neck_pan 100, speed 15, mod ina 1, sensors)"
                  className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => { if (cmdInput.trim()) { sendCmd(cmdInput); setCmdInput(''); } }}
                  className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
                >
                  Send
                </button>
              </div>

              {status && (
                <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs sm:grid-cols-4">
                  <div><span className="text-slate-500">Armed:</span> <span className={status.armed ? 'font-semibold text-emerald-300' : 'text-slate-200'}>{status.armed ? 'YES' : 'no'}</span></div>
                  <div><span className="text-slate-500">E-Stop:</span> <span className={status.estop ? 'font-semibold text-red-400' : 'text-slate-200'}>{status.estop ? `LATCHED (${status.reason || 'active'})` : 'clear'}</span></div>
                  <div><span className="text-slate-500">Wi-Fi:</span> <span className="text-slate-200">{status.wifi ? 'up' : 'down'}</span></div>
                  <div><span className="text-slate-500">Bonds / Speed:</span> <span className="text-slate-200">{status.bonds ?? 0} / {status.speed ?? 20}°/s</span></div>
                  {typeof status.v === 'number' && <div><span className="text-slate-500">Rail:</span> <span className="text-slate-200">{status.v.toFixed(2)} V / {status.ma ?? 0} mA</span></div>}
                  {typeof status.pitch === 'number' && <div><span className="text-slate-500">Tilt:</span> <span className="text-slate-200">P {status.pitch.toFixed(1)}° R {status.roll?.toFixed(1) ?? 0}°</span></div>}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {msg && <div className="text-xs text-slate-300">{msg}</div>}
    </div>
  );
}

export default function RexCommandCenter({
  onOpenEyes,
}: {
  onOpenEyes: () => void;
}) {
  const [snap, setSnap] = useState<SnapshotResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyAlertId, setBusyAlertId] = useState<number | null>(null);
  const [showResolved, setShowResolved] = useState(false);
  const mountedRef = useRef(true);

  const loadSnapshot = useCallback(async () => {
    try {
      const { data: sessData } = await supabase.auth.getSession();
      const token = sessData.session?.access_token;
      if (!token) {
        if (mountedRef.current) {
          setErrorMsg('Sign in as Flip to open Rex’s Command Center.');
          setLoading(false);
        }
        return;
      }
      const baseUrl = String(import.meta.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
      const anonKey = String(import.meta.env.VITE_SUPABASE_ANON_KEY || '');
      const res = await fetch(`${baseUrl}/functions/v1/rex-telemetry`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          apikey: anonKey,
        },
        cache: 'no-store',
      });
      if (!mountedRef.current) return;
      if (res.status === 401 || res.status === 403) {
        setErrorMsg('Only Flip’s signed-in account can read the Command Center.');
        setLoading(false);
        return;
      }
      if (!res.ok) {
        setErrorMsg(`Could not load Command Center (HTTP ${res.status}).`);
        setLoading(false);
        return;
      }
      const json = (await res.json()) as SnapshotResponse;
      setSnap(json);
      setErrorMsg(null);
      setLoading(false);
    } catch {
      if (mountedRef.current) {
        setErrorMsg('Network error loading Command Center.');
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void loadSnapshot();
    void loadLocalTables();
    const timer = window.setInterval(() => void loadSnapshot(), POLL_MS);
    return () => {
      mountedRef.current = false;
      window.clearInterval(timer);
    };
  }, [loadSnapshot]);

  const updateAlert = async (alertId: number, action: 'acknowledge' | 'resolve') => {
    setBusyAlertId(alertId);
    try {
      const { data: sessData } = await supabase.auth.getSession();
      const token = sessData.session?.access_token;
      if (!token) return;
      const baseUrl = String(import.meta.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
      const anonKey = String(import.meta.env.VITE_SUPABASE_ANON_KEY || '');
      const res = await fetch(`${baseUrl}/functions/v1/rex-telemetry`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          apikey: anonKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ alert_id: alertId, action }),
      });
      if (res.ok) {
        await loadSnapshot();
      }
    } finally {
      if (mountedRef.current) setBusyAlertId(null);
    }
  };

  if (loading && !snap) {
    return (
      <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-sm text-slate-300">
        Loading Rex’s Command Center…
      </div>
    );
  }

  if (errorMsg && !snap) {
    return (
      <div className="space-y-3 rounded-xl border border-red-700/50 bg-red-950/30 p-4 text-sm text-red-200">
        <p>{errorMsg}</p>
        <button
          type="button"
          onClick={() => void loadSnapshot()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-orange-500/40 bg-orange-500/15 px-3 py-1.5 text-xs font-bold text-orange-200"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </button>
      </div>
    );
  }

  const boards = snap?.boards ?? [];
  const telByBoard = snap?.telemetry_by_board ?? {};
  const allAlerts = snap?.alerts ?? [];
  const activeAlerts = allAlerts.filter((a) => a.status !== 'resolved');
  const resolvedAlerts = allAlerts.filter((a) => a.status === 'resolved');
  const onlineCount = boards.filter((b) => b.online).length;
  const eyes = snap?.eyes;

  return (
    <div className="space-y-4">
      {/* Header summary strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-orange-500/30 bg-slate-950/70 px-3.5 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <Activity className="h-4 w-4 shrink-0 text-orange-400" />
          <div className="text-xs text-slate-200">
            <span className="font-bold text-orange-200">{onlineCount}/{boards.length}</span> boards online
            <span className="mx-1.5 text-slate-600">·</span>
            <span className={activeAlerts.length > 0 ? 'font-bold text-amber-300' : 'text-slate-400'}>
              {activeAlerts.length} open {activeAlerts.length === 1 ? 'alert' : 'alerts'}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadSnapshot()}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-200 hover:border-orange-500/50 hover:text-orange-200"
        >
          <RefreshCw className="h-3 w-3" />
          Sync
        </button>
      </div>

      {/* Eye-status tile linking to Eyes tab */}
      <button
        type="button"
        onClick={onOpenEyes}
        className="flex w-full items-center justify-between gap-3 rounded-xl border border-orange-500/40 bg-orange-500/10 px-3.5 py-3 text-left transition-colors hover:bg-orange-500/15"
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-orange-500/40 bg-slate-900 text-orange-300">
            <Eye className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-white">Rex Eyes</span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  eyes?.online
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : 'bg-slate-800 text-slate-400 border border-slate-700'
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${eyes?.online ? 'bg-emerald-400' : 'bg-slate-500'}`} />
                {eyes?.online ? 'ONLINE' : 'OFFLINE'}
              </span>
            </div>
            <div className="truncate text-xs text-slate-300">
              {eyes?.updated_at
                ? `Last frame ${formatAge(eyes.updated_at)} · ${eyes.frame_count ?? 0} frames`
                : 'No cloud frames yet'}
            </div>
          </div>
        </div>
        <span className="shrink-0 text-xs font-bold text-orange-300">Open Eyes →</span>
      </button>

      {/* Open alerts */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-orange-300">
            Alerts ({activeAlerts.length})
          </h3>
          {resolvedAlerts.length > 0 && (
            <button
              type="button"
              onClick={() => setShowResolved((v) => !v)}
              className="text-xs text-slate-400 hover:text-slate-200"
            >
              {showResolved ? 'Hide resolved' : `Show ${resolvedAlerts.length} resolved`}
            </button>
          )}
        </div>

        {activeAlerts.length === 0 ? (
          <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/50 px-3.5 py-2.5 text-xs text-slate-400">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            No open board alerts.
          </div>
        ) : (
          <div className="space-y-2">
            {activeAlerts.map((a) => {
              const isCrit = a.severity === 'critical';
              const busy = busyAlertId === a.id;
              return (
                <div
                  key={a.id}
                  className={`rounded-xl border p-3 ${
                    isCrit
                      ? 'border-red-500/50 bg-red-950/30'
                      : 'border-amber-500/40 bg-amber-950/20'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0">
                      <AlertTriangle
                        className={`mt-0.5 h-4 w-4 shrink-0 ${isCrit ? 'text-red-400' : 'text-amber-300'}`}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white">{a.message}</div>
                        <div className="mt-0.5 text-[11px] text-slate-400">
                          {a.board_id} · {a.rule} · {formatAge(a.created_at)}
                          {a.status === 'acknowledged' ? ' · Acknowledged' : ''}
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {a.status === 'open' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void updateAlert(a.id, 'acknowledge')}
                        className="inline-flex items-center gap-1 rounded-lg border border-orange-500/50 bg-orange-500/15 px-2.5 py-1 text-xs font-bold text-orange-200 disabled:opacity-50"
                      >
                        <Check className="h-3 w-3" />
                        Acknowledge
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void updateAlert(a.id, 'resolve')}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-600 bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-200 disabled:opacity-50"
                    >
                      Resolve
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {showResolved && resolvedAlerts.length > 0 && (
          <div className="space-y-1.5 pt-1">
            {resolvedAlerts.slice(0, 10).map((a) => (
              <div
                key={a.id}
                className="rounded-lg border border-slate-800 bg-slate-950/40 px-3 py-2 text-xs text-slate-400"
              >
                <span className="font-semibold text-slate-300">{a.board_id}</span> — {a.message}{' '}
                <span className="text-slate-500">({formatAge(a.resolved_at ?? a.updated_at)})</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Boards + telemetry sparklines */}
      <div className="space-y-2.5">
        <h3 className="text-xs font-bold uppercase tracking-wider text-orange-300">
          Boards ({boards.length})
        </h3>
        {boards.map((b) => {
          const pts = telByBoard[b.board_id] ?? [];
          const latest = pts.length > 0 ? pts[pts.length - 1] : null;
          const rssiSeries = pts.map((p) => p.rssi).filter((v): v is number => v !== null);
          const heapSeries = pts
            .map((p) => (p.free_heap !== null ? Math.round(p.free_heap / 1024) : null))
            .filter((v): v is number => v !== null);

          return (
            <div
              key={b.board_id}
              className="rounded-xl border border-slate-700/70 bg-slate-950/60 p-3.5 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                        b.online ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]' : 'bg-slate-600'
                      }`}
                    />
                    <span className="truncate text-sm font-bold text-white">{b.name}</span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    {b.board_id} · {b.role}
                    {b.hardware ? ` · ${b.hardware}` : ''}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className={`text-xs font-bold ${b.online ? 'text-emerald-300' : 'text-slate-400'}`}>
                    {b.online ? 'Online' : 'Offline'}
                  </div>
                  <div className="text-[11px] text-slate-500">{formatAge(b.last_seen)}</div>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 text-[11px]">
                <span className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-900 px-2 py-0.5 text-slate-300">
                  <Cpu className="h-3 w-3 text-orange-400" />
                  FW: {b.firmware_version || 'unreported'}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-900 px-2 py-0.5 text-slate-300">
                  <KeyRound className="h-3 w-3 text-orange-400" />
                  {b.has_own_key ? 'Per-board key' : 'Shared key'}
                </span>
                {latest?.rssi != null && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-900 px-2 py-0.5 text-slate-300">
                    <Wifi className="h-3 w-3 text-orange-400" />
                    {latest.rssi} dBm
                  </span>
                )}
              </div>

              {latest ? (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-1.5">
                      <div className="text-[10px] uppercase text-slate-500">Uptime</div>
                      <div className="font-semibold text-slate-200">{formatUptime(latest.uptime_s)}</div>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-1.5">
                      <div className="text-[10px] uppercase text-slate-500">Uploads OK / Fail</div>
                      <div className="font-semibold text-slate-200">
                        {latest.upload_ok ?? '—'} / {latest.upload_fail ?? '—'}
                      </div>
                    </div>
                    {latest.voltage_v != null && (
                      <div className="rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-1.5">
                        <div className="text-[10px] uppercase text-slate-500">Voltage</div>
                        <div className="font-semibold text-slate-200">{latest.voltage_v.toFixed(2)} V</div>
                      </div>
                    )}
                    {latest.temp_c != null && (
                      <div className="rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-1.5">
                        <div className="text-[10px] uppercase text-slate-500">Chip Temp</div>
                        <div className="font-semibold text-slate-200">{latest.temp_c.toFixed(1)} °C</div>
                      </div>
                    )}
                  </div>
                  {(rssiSeries.length >= 2 || heapSeries.length >= 2) && (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <Sparkline values={rssiSeries} label="Wi-Fi RSSI" unit=" dBm" color="#f97316" />
                      <Sparkline values={heapSeries} label="Free Heap" unit=" KB" color="#38bdf8" />
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-xs text-slate-500">No telemetry recorded yet.</div>
              )}
            </div>
          );
        })}
      </div>
      <BodyEstopCard />
      <BluetoothBackupCard />
      <Phase3ThresholdsCard />
      <OtaReleasesCard />
      <GridAndEnvironmentCard />
      <OfflineAndLocalBrainCard />
      <CollectorsAndHandlersCard />
      <SweeperScaleLine />
    </div>
  );
}

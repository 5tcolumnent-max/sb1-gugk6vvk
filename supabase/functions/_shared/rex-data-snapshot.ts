/**
 * rex-data-snapshot — shared, READ-ONLY loader and snapshot builder for
 * Rex's data tables (Dec 31, 2026, "Wire Rex to all databases").
 *
 * Used by:
 *   - rex-gemini: adds the "Rex data snapshot" to Rex's context for Flip's
 *     signed-in session only;
 *   - rex-data: returns the same snapshot as JSON for the ESP32 brain / apps.
 *
 * Safety rules:
 *   - Only HTTP GET requests to PostgREST (select). Nothing is ever written.
 *   - Only tables in REX_DATA_TABLES are read (whitelist). Secrets and auth
 *     material are never listed: passkey_*, biometric_credentials,
 *     push_subscriptions, user_preferences.
 *   - Columns whose names look like a token, secret, key, password,
 *     credential, session, endpoint or auth value are dropped, as are
 *     ip_address, latitude/longitude and authorized_by.
 *   - Tables that carry a user_id are filtered to Flip's user id.
 */

export const FLIP_USER_ID = '94bf1d74-5259-4080-b764-524b28a53f10';

export type Row = Record<string, unknown>;

export interface TableSpec {
  table: string;
  /** Plain name Rex and Flip use. */
  label: string;
  /** Extra words that make this table relevant to a question. */
  aliases: string[];
  /** Columns to read (already without sensitive ones). */
  columns: string[];
  /** Column used for "newest" and ordering. */
  timeColumn: string | null;
  /** Table has a user_id column: filter to Flip. */
  owned: boolean;
  /** bridge_notes / bridge_files are already in Rex's context in full; count only. */
  countOnly?: boolean;
}

export const REX_DATA_TABLES: TableSpec[] = [
  { table: 'alerts', label: 'alerts', aliases: ['alert', 'alarm', 'warning', 'hazard'], columns: ['alert_level', 'alert_type', 'trigger_conditions', 'sensor_data_snapshot', 'status', 'dispatched', 'created_at', 'resolved_at'], timeColumn: 'created_at', owned: true },
  { table: 'alert_thresholds', label: 'alert thresholds', aliases: ['threshold', 'thresholds', 'rule', 'rules'], columns: ['rule_name', 'rule_description', 'conditions', 'alert_level', 'is_active', 'updated_at'], timeColumn: 'updated_at', owned: false },
  { table: 'sensor_readings', label: 'sensor readings', aliases: ['sensor', 'sensors', 'smoke', 'flame', 'heat', 'temperature', 'telemetry', 'lab', 'laboratory'], columns: ['sensor_type', 'value', 'unit', 'location', 'recorded_at'], timeColumn: 'recorded_at', owned: true },
  { table: 'infrastructure_readings', label: 'infrastructure readings', aliases: ['infrastructure', 'perimeter', 'network', 'thermal', 'boundary', 'telemetry', 'monitor'], columns: ['sensor_id', 'sensor_type', 'location', 'value', 'unit', 'risk_level', 'nist_control', 'recorded_at'], timeColumn: 'recorded_at', owned: true },
  { table: 'robotics_telemetry', label: 'robotics telemetry', aliases: ['robot', 'robots', 'robotics', 'drone', 'drones', 'battery', 'telemetry', 'mission', 'aquatic', 'aerial', 'mechanical'], columns: ['drone_id', 'drone_type', 'mission_id', 'status', 'battery_pct', 'altitude_m', 'depth_m', 'heading_deg', 'speed_ms', 'signal_strength', 'lidar_range_m', 'sonar_depth_m', 'obstacle_detected', 'obstacle_distance_m', 'temperature_c', 'payload_active', 'recorded_at'], timeColumn: 'recorded_at', owned: true },
  { table: 'feed_heartbeats', label: 'feed heartbeats', aliases: ['feed', 'feeds', 'heartbeat', 'heartbeats', 'online', 'offline', 'signal', 'telemetry'], columns: ['feed_id', 'feed_type', 'feed_label', 'last_seen_at', 'signal_strength', 'status', 'reconnect_attempts', 'last_error'], timeColumn: 'last_seen_at', owned: true },
  { table: 'external_feeds', label: 'external feeds', aliases: ['external', 'feed', 'feeds'], columns: ['feed_type', 'status', 'confidence_score', 'recorded_at'], timeColumn: 'recorded_at', owned: true },
  { table: 'safety_scan_results', label: 'safety scan results', aliases: ['safety', 'scan', 'scans', 'scanner', 'pathogen', 'hazard', 'lab', 'laboratory', 'sample', 'micro'], columns: ['scan_id', 'sample_label', 'hazard_level', 'confidence_pct', 'pathogen_detected', 'pathogen_class', 'gram_stain', 'shape', 'notes', 'analyst', 'status', 'scanned_at'], timeColumn: 'scanned_at', owned: true },
  { table: 'safety_interlocks', label: 'safety interlocks', aliases: ['interlock', 'interlocks', 'safety', 'mission'], columns: ['mission_id', 'status', 'requested_action', 'created_at', 'resolved_at'], timeColumn: 'created_at', owned: true },
  { table: 'human_authorization_logs', label: 'human authorization logs', aliases: ['authorization', 'authorize', 'approval', 'approve', 'command', 'mission'], columns: ['mission_id', 'status', 'command', 'timestamp'], timeColumn: 'timestamp', owned: true },
  { table: 'grant_milestones', label: 'grant milestones', aliases: ['grant', 'grants', 'milestone', 'milestones', 'due', 'deadline', 'submission', 'doe', 'genesis'], columns: ['title', 'description', 'due_date', 'status', 'phase', 'priority', 'updated_at'], timeColumn: 'updated_at', owned: true },
  { table: 'budget_items', label: 'budget items', aliases: ['budget', 'money', 'spent', 'spend', 'cost', 'allocated', 'funds', 'finance'], columns: ['category', 'item_name', 'description', 'allocated_amount', 'spent_amount', 'status', 'acquisition_date', 'updated_at'], timeColumn: 'updated_at', owned: true },
  { table: 'compliance_documents', label: 'compliance documents', aliases: ['compliance', 'document', 'documents', 'documentation', 'docs', 'narrative', 'nist'], columns: ['title', 'document_type', 'version', 'status', 'notes', 'updated_at'], timeColumn: 'updated_at', owned: true },
  { table: 'audit_log_entries', label: 'audit log', aliases: ['audit', 'log', 'logs', 'activity', 'events', 'history'], columns: ['timestamp', 'module', 'action', 'detail', 'severity', 'entity_type'], timeColumn: 'timestamp', owned: true },
  { table: 'audit_log', label: 'audit log (legacy)', aliases: ['audit', 'log'], columns: ['action', 'resource_type', 'created_at'], timeColumn: 'created_at', owned: true },
  { table: 'incident_records', label: 'incident records', aliases: ['incident', 'incidents'], columns: ['incident_id', 'title', 'description', 'severity', 'status', 'category', 'detected_at', 'resolved_at', 'assigned_to', 'nist_phase'], timeColumn: 'detected_at', owned: true },
  { table: 'vulnerability_findings', label: 'vulnerability findings', aliases: ['vulnerability', 'vulnerabilities', 'cve', 'patch', 'security'], columns: ['vuln_id', 'cve_id', 'title', 'severity', 'cvss_score', 'asset_type', 'status', 'patch_available', 'first_detected', 'last_seen', 'remediated_at'], timeColumn: 'last_seen', owned: true },
  { table: 'threat_intel_feeds', label: 'threat intel feeds', aliases: ['threat', 'threats', 'intel'], columns: ['indicator_type', 'threat_actor', 'campaign', 'confidence', 'severity', 'source', 'last_seen', 'active', 'description'], timeColumn: 'last_seen', owned: true },
  { table: 'evidence_files', label: 'evidence files', aliases: ['evidence', 'recording', 'recordings'], columns: ['file_type', 'duration_seconds', 'file_size_bytes', 'created_at'], timeColumn: 'created_at', owned: true },
  { table: 'forensic_analysis_sessions', label: 'forensic analysis sessions', aliases: ['forensic', 'forensics', 'analysis', 'laboratory'], columns: ['mode', 'source_file_name', 'status', 'started_at', 'completed_at'], timeColumn: 'started_at', owned: true },
  { table: 'forensic_artifacts', label: 'forensic artifacts', aliases: ['forensic', 'forensics', 'artifact', 'artifacts', 'custody'], columns: ['artifact_id', 'artifact_type', 'name', 'description', 'classification', 'status', 'chain_of_custody', 'collected_at'], timeColumn: 'collected_at', owned: true },
  { table: 'forensic_slr_detections', label: 'forensic sign-language detections', aliases: ['forensic', 'sign', 'slr', 'detection'], columns: ['sign', 'confidence', 'handedness', 'recorded_at'], timeColumn: 'recorded_at', owned: true },
  { table: 'forensic_vsr_results', label: 'forensic lip-reading results', aliases: ['forensic', 'lip', 'vsr', 'transcript'], columns: ['transcript', 'confidence', 'frames_processed', 'latency_ms', 'recorded_at'], timeColumn: 'recorded_at', owned: true },
  { table: 'ruby_cases', label: 'Ruby case', aliases: ['ruby', 'case', 'cases', 'walmart'], columns: ['id', 'title', 'summary', 'status', 'created_at'], timeColumn: 'created_at', owned: false },
  { table: 'ruby_timeline', label: 'Ruby case timeline', aliases: ['ruby', 'timeline', 'case', 'walmart'], columns: ['id', 'case_id', 'event_time', 'event', 'details'], timeColumn: null, owned: false },
  { table: 'ruby_evidence', label: 'Ruby case evidence', aliases: ['ruby', 'evidence', 'case', 'walmart'], columns: ['id', 'case_id', 'evidence_type', 'description', 'file_ref'], timeColumn: null, owned: false },
  { table: 'scam_cases', label: 'scam cases', aliases: ['scam', 'scams', 'case', 'cases', 'khan'], columns: ['case_name', 'status', 'summary', 'created_at'], timeColumn: 'created_at', owned: false },
  { table: 'case_accounts', label: 'case accounts', aliases: ['case', 'cases', 'account', 'accounts', 'profile', 'scam'], columns: ['case_name', 'platform', 'handle', 'display_name', 'role', 'followers', 'notes', 'created_at'], timeColumn: 'created_at', owned: false },
  { table: 'case_evidence', label: 'case evidence', aliases: ['case', 'cases', 'evidence', 'scam'], columns: ['case_name', 'file_name', 'description', 'created_at'], timeColumn: 'created_at', owned: false },
  { table: 'case_timeline', label: 'case timeline', aliases: ['case', 'cases', 'timeline', 'scam'], columns: ['case_name', 'event_date', 'event', 'created_at'], timeColumn: 'created_at', owned: false },
  { table: 'bridge_sync_log', label: 'bridge sync log', aliases: ['sync', 'stamp', 'proof', 'bridge'], columns: ['event', 'source_chat', 'detail', 'created_at'], timeColumn: 'created_at', owned: false },
  { table: 'bridge_notes', label: 'bridge notes (conversations, Bank, knowledge, memory)', aliases: ['notes', 'bank', 'conversation'], columns: [], timeColumn: 'created_at', owned: false, countOnly: true },
  { table: 'bridge_files', label: 'bridge files', aliases: ['files', 'documents', 'documentation'], columns: [], timeColumn: 'created_at', owned: false, countOnly: true },
];

/** Tables deliberately never read by Rex. */
export const REX_DATA_EXCLUDED: Record<string, string> = {
  passkey_challenges: 'passkey auth material',
  passkey_credentials: 'passkey auth material',
  passkey_verifications: 'passkey auth material',
  biometric_credentials: 'biometric credential material',
  push_subscriptions: 'push endpoint and encryption keys',
  user_preferences: 'account settings (excluded by design)',
};

const SENSITIVE_COLUMN_RE = /(token|secret|password|passwd|credential|session|endpoint|p256dh|^auth$|_auth$|^key$|_key$|api_?key|private)/i;
const SENSITIVE_COLUMNS = new Set(['ip_address', 'latitude', 'longitude', 'authorized_by', 'spatial_map_json', 'note_key']);

export function isSensitiveColumn(name: string): boolean {
  return SENSITIVE_COLUMN_RE.test(name) || SENSITIVE_COLUMNS.has(name);
}

export function safeColumns(spec: TableSpec): string[] {
  return spec.columns.filter((c) => !isSensitiveColumn(c));
}

export interface TableData {
  spec: TableSpec;
  ok: boolean;
  count: number;
  rows: Row[];
  error?: string;
}

export interface AttentionFlag {
  level: 'critical' | 'warning' | 'info';
  table: string;
  text: string;
}

export interface Snapshot {
  generated_at: string;
  attention: AttentionFlag[];
  tables: {
    table: string;
    label: string;
    ok: boolean;
    rows: number;
    newest: string | null;
    relevant: boolean;
    latest: Row[];
    error?: string;
  }[];
  text: string;
}

// ── Loading (GET only) ─────────────────────────────────────────────

export interface LoadOptions {
  supabaseUrl: string;
  dbHeaders: Record<string, string>;
  userId: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

const LATEST_ROWS = 40;

async function loadTable(spec: TableSpec, opts: LoadOptions): Promise<TableData> {
  const f = opts.fetchImpl ?? fetch;
  try {
    const url = new URL(opts.supabaseUrl + '/rest/v1/' + spec.table);
    if (spec.countOnly) {
      url.searchParams.set('select', spec.timeColumn ?? 'created_at');
      url.searchParams.set('limit', '1');
    } else {
      const cols = safeColumns(spec);
      url.searchParams.set('select', cols.length ? cols.join(',') : '*');
      url.searchParams.set('limit', String(LATEST_ROWS));
    }
    if (spec.timeColumn) url.searchParams.set('order', spec.timeColumn + '.desc.nullslast');
    else if (spec.columns.includes('id')) url.searchParams.set('order', 'id.desc');
    if (spec.owned) url.searchParams.set('user_id', 'eq.' + opts.userId);
    const res = await f(url.toString(), {
      method: 'GET',
      headers: { ...opts.dbHeaders, Prefer: 'count=exact' },
      signal: AbortSignal.timeout(opts.timeoutMs ?? 4_000),
    });
    if (!res.ok) return { spec, ok: false, count: 0, rows: [], error: 'http_' + res.status };
    const rows = (await res.json()) as Row[];
    const range = res.headers.get('content-range') ?? '';
    const total = range.includes('/') ? Number(range.split('/')[1]) : NaN;
    const clean = (Array.isArray(rows) ? rows : []).map((r) => {
      const out: Row = {};
      for (const [k, v] of Object.entries(r)) if (!isSensitiveColumn(k)) out[k] = v;
      return out;
    });
    return { spec, ok: true, count: Number.isFinite(total) ? total : clean.length, rows: spec.countOnly ? clean : clean };
  } catch (e) {
    return { spec, ok: false, count: 0, rows: [], error: e instanceof Error ? e.name : 'error' };
  }
}

/** Reads every whitelisted table for Flip. Returns [] for anyone else. */
export async function loadRexData(opts: LoadOptions): Promise<TableData[]> {
  if (opts.userId !== FLIP_USER_ID) return [];
  return await Promise.all(REX_DATA_TABLES.map((spec) => loadTable(spec, opts)));
}

// ── Formatting helpers ─────────────────────────────────────────────

function compact(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  return text.slice(0, Math.max(0, max - 1)).trimEnd() + '…';
}

function shortTime(v: unknown): string {
  if (typeof v !== 'string' || !v) return '';
  const m = v.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/);
  return m ? m[1] + ' ' + m[2] : v.slice(0, 24);
}

function parseTime(v: unknown): number | null {
  if (typeof v !== 'string' || !v) return null;
  let iso = v.includes('T') ? v : v.replace(' ', 'T');
  iso = iso.replace(/([+-]\d{2})$/, '$1:00');
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : null;
}

function num(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function str(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') return compact(JSON.stringify(v));
  return compact(String(v));
}

function daysAgo(t: number, now: number): string {
  const d = Math.floor((now - t) / 86_400_000);
  if (d <= 0) return 'today';
  if (d === 1) return '1 day ago';
  return d + ' days ago';
}

const SKIP_IN_SUMMARY = new Set(['id', 'user_id', 'created_at', 'updated_at', 'case_id']);

/** One compact line for a row: time, then key=value pairs. */
export function summarizeRow(spec: TableSpec, row: Row, max = 170): string {
  const parts: string[] = [];
  const t = spec.timeColumn ? shortTime(row[spec.timeColumn]) : '';
  if (t) parts.push(t);
  else if (row.event_time) parts.push(str(row.event_time));
  else if (row.event_date) parts.push(str(row.event_date));
  for (const [k, v] of Object.entries(row)) {
    if (SKIP_IN_SUMMARY.has(k) || k === spec.timeColumn || isSensitiveColumn(k)) continue;
    if (k === 'event_time' || k === 'event_date') continue;
    const s = str(v);
    if (!s || s === '{}' || s === '[]') continue;
    parts.push(k + '=' + clip(s, 90));
  }
  return clip(parts.join(' | '), max);
}

function newestOf(d: TableData): string | null {
  if (!d.rows.length) return null;
  const col = d.spec.timeColumn;
  if (!col) return null;
  const v = d.rows[0][col];
  return typeof v === 'string' ? v : null;
}

// ── Relevance (same idea as rex-gemini keywords()/relevance()) ──────

export function keywords(text: string): string[] {
  const stop = new Set(['the','and','for','that','this','with','what','whats','about','from','have','your','you','rex','please','tell','does','did','are','was','were','can','could','would','there','their','they','them','into','file','files','read','know','any','how','need','needs','updates','update','status','now','all','show','give','get','see','latest','new']);
  return [...new Set((text.toLowerCase().match(/[a-z0-9][a-z0-9'-]{2,}/g) ?? []).filter((w) => !stop.has(w)))];
}

export function relevance(text: string, words: string[]): number {
  const lower = text.toLowerCase();
  return words.reduce((n, w) => {
    if (lower.includes(w)) return n + 1;
    // Plural/singular tolerance: "sensors" matches "sensor", "battery" matches "batteries".
    if (w.endsWith('s') && w.length > 3 && lower.includes(w.slice(0, -1))) return n + 1;
    if (lower.includes(w + 's')) return n + 1;
    return n;
  }, 0);
}

const UPDATE_REQUEST_RE = /\b(updates?|status|attention|what.{0,20}(need|should) (i|to) do|to-?do|anything (new|wrong)|notifications?|report|overview|summary|everything|all (my |the )?(data|tables|databases))\b/i;

export function isUpdateRequest(message: string): boolean {
  return UPDATE_REQUEST_RE.test(message);
}

function tableScore(d: TableData, words: string[]): number {
  if (!words.length) return 0;
  const head = [d.spec.table.replace(/_/g, ' '), d.spec.label, ...d.spec.aliases, ...d.spec.columns.map((c) => c.replace(/_/g, ' '))].join(' ');
  const body = d.rows.slice(0, 6).map((r) => Object.values(r).map(str).join(' ')).join(' ');
  return relevance(head, words) * 2 + relevance(body, words);
}

// ── Attention pass (deterministic) ─────────────────────────────────

const CLOSED_RE = /^(completed?|done|closed|resolved|clear|cancelled|canceled|approved|remediated|fixed|paid)$/i;
const OPEN_CASE_RE = /\b(open|gathering|pending|investigating|in progress|follow[- ]?up)\b/i;
const STALE_FEED_MS = 24 * 60 * 60 * 1000;
const RECENT_CRITICAL_MS = 14 * 24 * 60 * 60 * 1000;

function latestPer(rows: Row[], key: string, timeCol: string): Row[] {
  const seen = new Map<string, Row>();
  for (const r of rows) {
    const k = str(r[key]);
    const prev = seen.get(k);
    if (!prev || (parseTime(r[timeCol]) ?? 0) > (parseTime(prev[timeCol]) ?? 0)) seen.set(k, r);
  }
  return [...seen.values()];
}

export function attentionFlags(data: TableData[], now = Date.now()): AttentionFlag[] {
  const by = new Map(data.filter((d) => d.ok).map((d) => [d.spec.table, d]));
  const flags: AttentionFlag[] = [];
  const add = (level: AttentionFlag['level'], table: string, text: string) => flags.push({ level, table, text });

  // Open alerts.
  const alerts = by.get('alerts');
  if (alerts) {
    const open = alerts.rows.filter((r) => !CLOSED_RE.test(str(r.status)) && !r.resolved_at);
    if (open.length) {
      add(open.some((r) => (num(r.alert_level) ?? 0) >= 3) ? 'critical' : 'warning', 'alerts',
        open.length + ' alert' + (open.length === 1 ? '' : 's') + ' still open: ' +
        [...new Set(open.map((r) => str(r.alert_type)))].join(', ') + ' (latest ' + shortTime(open[0].created_at) + ' UTC)');
    }
  }

  // Sensor readings above the warning/critical thresholds recorded with alerts.
  const sensors = by.get('sensor_readings');
  if (sensors && alerts) {
    const thresholds = new Map<string, { warn: number | null; crit: number | null }>();
    for (const a of alerts.rows) {
      const tc = a.trigger_conditions as Row | null;
      if (tc && typeof tc === 'object' && tc.sensor_id) {
        thresholds.set(str(tc.sensor_id), { warn: num(tc.threshold_warning), crit: num(tc.threshold_critical) });
      }
    }
    for (const r of latestPer(sensors.rows, 'sensor_type', 'recorded_at')) {
      const th = thresholds.get(str(r.sensor_type));
      const v = num(r.value);
      if (!th || v === null) continue;
      if (th.crit !== null && v >= th.crit) add('critical', 'sensor_readings', str(r.sensor_type) + ' latest reading ' + v + ' ' + str(r.unit) + ' is at or above its critical threshold ' + th.crit + ' (' + shortTime(r.recorded_at) + ' UTC)');
      else if (th.warn !== null && v >= th.warn) add('warning', 'sensor_readings', str(r.sensor_type) + ' latest reading ' + v + ' ' + str(r.unit) + ' is at or above its warning threshold ' + th.warn + ' (' + shortTime(r.recorded_at) + ' UTC)');
    }
  }

  // Infrastructure readings: latest per sensor with elevated risk.
  const infra = by.get('infrastructure_readings');
  if (infra) {
    for (const r of latestPer(infra.rows, 'sensor_id', 'recorded_at')) {
      const risk = str(r.risk_level).toLowerCase();
      if (risk === 'high' || risk === 'critical') {
        add(risk === 'critical' ? 'critical' : 'warning', 'infrastructure_readings', str(r.sensor_id) + ' (' + str(r.location) + ') latest reading ' + str(r.value) + ' ' + str(r.unit) + ' is ' + risk + ' risk (' + shortTime(r.recorded_at) + ' UTC)');
      }
    }
  }

  // Robotics: latest per drone, low battery, obstacle, emergency.
  const robots = by.get('robotics_telemetry');
  if (robots) {
    for (const r of latestPer(robots.rows, 'drone_id', 'recorded_at')) {
      const b = num(r.battery_pct);
      const when = shortTime(r.recorded_at) + ' UTC';
      if (b !== null && b <= 25) add(b <= 15 ? 'critical' : 'warning', 'robotics_telemetry', str(r.drone_id) + ' battery is low at ' + b + '% (status ' + str(r.status) + ', ' + when + ')');
      if (r.obstacle_detected === true) add('warning', 'robotics_telemetry', str(r.drone_id) + ' reported an obstacle' + (r.obstacle_distance_m ? ' ' + str(r.obstacle_distance_m) + ' m away' : '') + ' (' + when + ')');
      if (/emergency|error|fault|failed/i.test(str(r.status))) add('critical', 'robotics_telemetry', str(r.drone_id) + ' status is ' + str(r.status) + ' (' + when + ')');
    }
  }

  // Feeds: offline/degraded, or not seen for over a day (stale).
  const feeds = by.get('feed_heartbeats');
  if (feeds && feeds.rows.length) {
    const bad = feeds.rows.filter((r) => /offline|degraded|lost|error/i.test(str(r.status)));
    if (bad.length) add('warning', 'feed_heartbeats', bad.length + ' feed' + (bad.length === 1 ? '' : 's') + ' not healthy: ' + bad.map((r) => str(r.feed_id) + ' ' + str(r.status)).join(', '));
    const stale = feeds.rows.filter((r) => { const t = parseTime(r.last_seen_at); return t !== null && now - t > STALE_FEED_MS; });
    if (stale.length) {
      const newest = Math.max(...stale.map((r) => parseTime(r.last_seen_at) ?? 0));
      add('info', 'feed_heartbeats', stale.length + ' of ' + feeds.rows.length + ' feeds are stale: last heartbeat ' + shortTime(new Date(newest).toISOString()) + ' UTC (' + daysAgo(newest, now) + ')');
    }
  }

  // Safety scans: latest scan per sample that found a hazard (grouped, labels kept short).
  const scans = by.get('safety_scan_results');
  if (scans) {
    const label = (r: Row) => { const l = str(r.sample_label); return l.length > 32 ? 'sample ' + str(r.scan_id) : l; };
    const latest = latestPer(scans.rows, 'sample_label', 'scanned_at')
      .sort((a, b) => (parseTime(b.scanned_at) ?? 0) - (parseTime(a.scanned_at) ?? 0));
    const failed = latest.filter((r) => /fail|error|rejected/i.test(str(r.status)));
    if (failed.length) add('warning', 'safety_scan_results', failed.length + ' safety scan' + (failed.length === 1 ? '' : 's') + ' failed: ' + failed.map(label).join(', '));
    const high = latest.filter((r) => r.pathogen_detected === true && /high|critical/i.test(str(r.hazard_level)) && !CLOSED_RE.test(str(r.status)));
    if (high.length) {
      add('critical', 'safety_scan_results', high.length + ' safety scan' + (high.length === 1 ? '' : 's') + ' with a high hazard and pathogen detected: ' +
        high.slice(0, 3).map((r) => label(r) + (r.pathogen_class ? ' (' + str(r.pathogen_class) + ')' : '')).join('; ') +
        ' — latest ' + shortTime(high[0].scanned_at) + ' UTC');
    }
    const medium = latest.filter((r) => r.pathogen_detected === true && /medium/i.test(str(r.hazard_level)));
    if (medium.length) add('warning', 'safety_scan_results', medium.length + ' safety scan' + (medium.length === 1 ? '' : 's') + ' with a medium hazard and pathogen detected: ' + medium.slice(0, 3).map(label).join(', ') + ' (latest ' + shortTime(medium[0].scanned_at) + ' UTC)');
  }

  // Safety interlocks waiting.
  const interlocks = by.get('safety_interlocks');
  if (interlocks) {
    const waiting = interlocks.rows.filter((r) => !r.resolved_at && !CLOSED_RE.test(str(r.status)) && !/approve/i.test(str(r.status)));
    if (waiting.length) add('warning', 'safety_interlocks', waiting.length + ' safety interlock' + (waiting.length === 1 ? '' : 's') + ' unresolved');
  }

  // Grant milestones overdue or due within 7 days.
  const grants = by.get('grant_milestones');
  if (grants) {
    const open = grants.rows.filter((r) => !CLOSED_RE.test(str(r.status)));
    const overdue = open.filter((r) => { const t = parseTime(r.due_date); return t !== null && t < now; });
    const soon = open.filter((r) => { const t = parseTime(r.due_date); return t !== null && t >= now && t - now <= 7 * 86_400_000; });
    if (overdue.length) add('warning', 'grant_milestones', overdue.length + ' grant milestone' + (overdue.length === 1 ? '' : 's') + ' overdue: ' + overdue.map((r) => str(r.title) + ' (due ' + shortTime(r.due_date).slice(0, 10) + ')').join('; '));
    if (soon.length) add('info', 'grant_milestones', soon.length + ' grant milestone' + (soon.length === 1 ? '' : 's') + ' due within 7 days: ' + soon.map((r) => str(r.title)).join('; '));
  }

  // Budget: overspent, or 90%+ used.
  const budget = by.get('budget_items');
  if (budget && budget.rows.length) {
    const over = budget.rows.filter((r) => { const a = num(r.allocated_amount), s = num(r.spent_amount); return a !== null && s !== null && s > a; });
    const near = budget.rows.filter((r) => { const a = num(r.allocated_amount), s = num(r.spent_amount); return a !== null && s !== null && a > 0 && s <= a && s / a >= 0.9; });
    const odd = budget.rows.filter((r) => /overdue|over|exceeded/i.test(str(r.status)));
    if (over.length) add('warning', 'budget_items', 'Over budget: ' + over.map((r) => str(r.item_name) + ' (spent ' + str(r.spent_amount) + ' of ' + str(r.allocated_amount) + ')').join('; '));
    if (near.length) add('info', 'budget_items', near.length + ' budget item' + (near.length === 1 ? '' : 's') + ' at 90% or more of the allocation: ' + near.slice(0, 4).map((r) => str(r.item_name) + ' (' + str(r.spent_amount) + '/' + str(r.allocated_amount) + ')').join('; ') + (near.length > 4 ? '; and ' + (near.length - 4) + ' more' : ''));
    if (odd.length) add('warning', 'budget_items', 'Budget items marked ' + [...new Set(odd.map((r) => str(r.status)))].join('/') + ': ' + odd.map((r) => str(r.item_name)).join('; '));
    const alloc = budget.rows.reduce((n, r) => n + (num(r.allocated_amount) ?? 0), 0);
    const spent = budget.rows.reduce((n, r) => n + (num(r.spent_amount) ?? 0), 0);
    if (alloc > 0) add('info', 'budget_items', 'Budget total: spent ' + spent.toFixed(2) + ' of ' + alloc.toFixed(2) + ' allocated (' + Math.round((spent / alloc) * 100) + '%)');
  }

  // Compliance documents not approved.
  const docs = by.get('compliance_documents');
  if (docs) {
    const latest = latestPer(docs.rows, 'title', 'updated_at');
    const pending = latest.filter((r) => /draft|rejected|revision|changes/i.test(str(r.status)));
    if (pending.length) add('warning', 'compliance_documents', 'Compliance documents needing work: ' + pending.map((r) => str(r.title) + ' (' + str(r.status) + ')').join('; '));
  }

  // Incidents and vulnerabilities still open.
  for (const t of ['incident_records', 'vulnerability_findings']) {
    const d = by.get(t);
    if (!d) continue;
    const open = d.rows.filter((r) => !CLOSED_RE.test(str(r.status)) && !r.resolved_at && !r.remediated_at);
    if (open.length) add(open.some((r) => /critical|high/i.test(str(r.severity))) ? 'critical' : 'warning', t, open.length + ' open ' + d.spec.label + ': ' + open.slice(0, 3).map((r) => str(r.title)).join('; '));
  }

  // Cases still open.
  for (const t of ['ruby_cases', 'scam_cases']) {
    const d = by.get(t);
    if (!d) continue;
    for (const r of d.rows) {
      const s = str(r.status);
      if (OPEN_CASE_RE.test(s) && !/^closed/i.test(s)) add('info', t, d.spec.label + ' "' + str(r.title ?? r.case_name) + '" status: ' + clip(s, 80));
    }
  }

  // Recent critical audit entries.
  const audit = by.get('audit_log_entries');
  if (audit) {
    const crit = audit.rows.filter((r) => /critical/i.test(str(r.severity)) && (parseTime(r.timestamp) ?? 0) > now - RECENT_CRITICAL_MS);
    if (crit.length) add('warning', 'audit_log_entries', crit.length + ' critical audit log entr' + (crit.length === 1 ? 'y' : 'ies') + ' in the last 14 days, latest: ' + str(crit[0].module) + ' ' + str(crit[0].action) + ' (' + shortTime(crit[0].timestamp) + ' UTC)');
  }

  const rank = { critical: 0, warning: 1, info: 2 };
  return flags.sort((a, b) => rank[a.level] - rank[b.level]);
}

// ── Snapshot builder ───────────────────────────────────────────────

export const SNAPSHOT_CHARS = 3_000;
export const SNAPSHOT_CHARS_FOCUSED = 4_200;
const ATTENTION_CHARS = 1_150;

export function buildSnapshot(data: TableData[], message: string, opts: { maxChars?: number; now?: number } = {}): Snapshot {
  const now = opts.now ?? Date.now();
  const words = keywords(message);
  const focused = isUpdateRequest(message);
  const maxChars = opts.maxChars ?? (focused ? SNAPSHOT_CHARS_FOCUSED : SNAPSHOT_CHARS);
  // Leave room for the table lines: attention gets at most this share.
  const attentionCap = Math.min(ATTENTION_CHARS, Math.floor(maxChars * 0.4));
  const attention = attentionFlags(data, now);

  const scored = data.map((d) => ({ d, score: tableScore(d, words) }));
  const lines: string[] = [];
  lines.push("Rex data snapshot (read-only; Flip's data tables, newest first; times UTC):");
  if (attention.length) {
    lines.push("Needs Flip's attention:");
    let used = 0;
    let shown = 0;
    for (const f of attention) {
      const l = '- [' + f.level + '] ' + clip(f.text, 220);
      if (used + l.length > attentionCap && shown > 0) break;
      lines.push(l);
      used += l.length + 1;
      shown++;
    }
    if (shown < attention.length) lines.push('- (' + (attention.length - shown) + ' more flag' + (attention.length - shown === 1 ? '' : 's') + ' not shown)');
  } else {
    lines.push("Needs Flip's attention: nothing flagged right now.");
  }

  const tables: Snapshot['tables'] = [];
  const withRows = scored.filter((x) => x.d.ok && x.d.count > 0).sort((a, b) => b.score - a.score || b.d.count - a.d.count);
  const empty = scored.filter((x) => x.d.ok && x.d.count === 0).map((x) => x.d.spec.table);
  const failed = scored.filter((x) => !x.d.ok).map((x) => x.d.spec.table);

  let text = lines.join('\n');
  type Entry = { d: TableData; relevant: boolean; score: number; head: string; rows: string[] };
  const entries: Entry[] = [];
  let plainWithRows = 0;
  for (const { d, score } of withRows) {
    const relevant = score > 0;
    const newest = newestOf(d);
    // Relevant tables get up to 5 latest rows; otherwise the biggest tables
    // (or, for an update request, every table) get their latest 1-2.
    let show = relevant ? 3 : (focused || plainWithRows < 8) ? (focused ? 2 : 1) : 0;
    if (!relevant && show) plainWithRows++;
    if (d.spec.countOnly) show = 0;
    const head = '- ' + d.spec.label + ' [' + d.spec.table + ']: ' + d.count + ' row' + (d.count === 1 ? '' : 's') +
      (newest ? ', newest ' + shortTime(newest) : '') + (relevant ? ' (matches this question)' : '');
    const rowLines = d.rows.slice(0, show).map((r) => '    * ' + summarizeRow(d.spec, r, relevant ? 150 : 110));
    entries.push({ d, relevant, score, head, rows: rowLines });
    tables.push({ table: d.spec.table, label: d.spec.label, ok: true, rows: d.count, newest, relevant, latest: d.rows.slice(0, Math.max(show, 3)) });
  }
  for (const x of scored.filter((x) => !x.d.ok || x.d.count === 0)) {
    tables.push({ table: x.d.spec.table, label: x.d.spec.label, ok: x.d.ok, rows: x.d.count, newest: null, relevant: false, latest: [], error: x.d.error });
  }

  const tail: string[] = [];
  if (empty.length) tail.push('Empty tables (0 rows): ' + empty.join(', '));
  if (failed.length) tail.push('Could not read right now: ' + failed.join(', '));

  // Tables that match the question, or (for an update request) that have a
  // flag, are shown in full with their latest rows. The rest go on compact
  // "count, newest" lists so every table stays visible.
  const flagged = new Set(attention.map((f) => f.table));
  const detailed = entries.filter((e) => e.relevant || (focused && flagged.has(e.d.spec.table)));
  const compactOnes = entries.filter((e) => !detailed.includes(e));
  const compactLine = (e: Entry) => e.d.spec.label + ' ' + e.d.count + (newestOf(e.d) ? ' (' + shortTime(newestOf(e.d)).slice(0, 10) + ')' : '');

  const render = (dropDetailFrom: number, dropCompactFrom: number, dropTail: boolean) => {
    const out = [text];
    if (detailed.length) {
      out.push(detailed.some((e) => e.relevant) ? 'Tables matching this question:' : 'Tables with attention flags:');
      detailed.forEach((e, i) => out.push([e.head, ...(i >= dropDetailFrom ? [] : e.rows)].join('\n')));
    }
    const shownCompact = compactOnes.slice(0, Math.max(0, compactOnes.length - dropCompactFrom));
    if (shownCompact.length) {
      out.push((detailed.length ? 'Other tables' : 'Tables') + ' (rows, newest date UTC): ' + shownCompact.map(compactLine).join('; ') +
        (shownCompact.length < compactOnes.length ? '; and ' + (compactOnes.length - shownCompact.length) + ' more' : ''));
      const withRows = shownCompact.filter((e) => e.rows.length);
      if (withRows.length) out.push('Latest rows:\n' + withRows.map((e) => e.d.spec.label + ': ' + e.rows.map((l) => l.replace(/^\s*\* /, '')).join(' || ')).join('\n'));
    }
    if (!dropTail) out.push(...tail);
    return out.join('\n');
  };

  let dropDetail = detailed.length;
  let dropCompact = 0;
  let dropTail = false;
  let result = render(detailed.length, 0, false);
  const nonMatching = compactOnes.filter((e) => e.rows.length);
  for (let i = nonMatching.length - 1; i >= 0 && result.length > maxChars; i--) {
    nonMatching[i].rows = [];
    result = render(detailed.length, 0, false);
  }
  // 3. shrink matching-table rows from the least relevant, down to 1 row each
  for (let k = detailed.length - 1; k >= 0 && result.length > maxChars; k--) {
    if (detailed[k].rows.length > 1) detailed[k].rows = detailed[k].rows.slice(0, 1);
    result = render(dropDetail, dropCompact, dropTail);
  }
  // 4. drop the empty-table list, then compact tables from the end
  if (result.length > maxChars) { dropTail = true; result = render(dropDetail, 0, true); }
  while (result.length > maxChars && dropCompact < compactOnes.length) { dropCompact++; result = render(dropDetail, dropCompact, dropTail); }
  // 5. last resort: drop matching-table rows entirely, least relevant first
  for (let k = detailed.length - 1; k >= 0 && result.length > maxChars; k--) {
    dropDetail = k;
    result = render(dropDetail, dropCompact, dropTail);
  }
  text = clip(result, maxChars);

  return { generated_at: new Date(now).toISOString(), attention, tables, text };
}

/** Convenience: load + build. Returns '' text when not Flip or on failure. */
export async function rexDataSnapshot(opts: LoadOptions, message: string): Promise<Snapshot | null> {
  if (opts.userId !== FLIP_USER_ID) return null;
  try {
    const data = await loadRexData(opts);
    if (!data.some((d) => d.ok)) return null;
    return buildSnapshot(data, message);
  } catch {
    return null;
  }
}

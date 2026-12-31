// Offline test of the Rex data snapshot builder with sample rows.
// Run: deno test --allow-read supabase/functions/_shared/rex-data-snapshot_test.ts
import { assert, assertEquals } from 'jsr:@std/assert@1';
import {
  attentionFlags,
  buildSnapshot,
  isSensitiveColumn,
  loadRexData,
  REX_DATA_TABLES,
  safeColumns,
  type Row,
  type TableData,
  FLIP_USER_ID,
} from './rex-data-snapshot.ts';

const NOW = Date.parse('2026-12-31T18:00:00Z');

function td(table: string, rows: Row[], count = rows.length): TableData {
  const spec = REX_DATA_TABLES.find((s) => s.table === table)!;
  return { spec, ok: true, count, rows };
}

function sample(): TableData[] {
  return [
    td('alerts', [
      { alert_level: 2, alert_type: 'WARNING_HEAT_DS18B20', trigger_conditions: { sensor_id: 'heat-ds18b20', threshold_warning: 45, threshold_critical: 65 }, status: 'open', created_at: '2026-04-23 23:39:56+00', resolved_at: null },
    ]),
    td('sensor_readings', [
      { sensor_type: 'heat-ds18b20', value: '50.2', unit: '°C', location: 'Heat Sensor', recorded_at: '2026-12-30 10:00:00+00' },
      { sensor_type: 'smoke-mq2', value: '5.2', unit: 'ADC', location: 'Smoke Sensor', recorded_at: '2026-12-30 10:00:00+00' },
    ]),
    td('infrastructure_readings', [
      { sensor_id: 'PERI-N-001', sensor_type: 'perimeter', location: 'North Boundary', value: '30', unit: 'events/hr', risk_level: 'critical', recorded_at: '2026-12-30 10:00:00+00' },
      { sensor_id: 'NET-MON-001', sensor_type: 'network', location: 'Network', value: '20', unit: 'Mbps', risk_level: 'low', recorded_at: '2026-12-30 10:00:00+00' },
    ], 360),
    td('robotics_telemetry', [
      { drone_id: 'AQU-02', drone_type: 'aquatic', status: 'returning', battery_pct: 21, signal_strength: 58, obstacle_detected: false, recorded_at: '2026-12-14 03:01:35+00' },
    ], 20),
    td('feed_heartbeats', [
      { feed_id: 'NET-MON-001', feed_type: 'sensor', status: 'offline', last_seen_at: '2026-04-23 23:59:52+00' },
      { feed_id: 'AER-01', feed_type: 'drone', status: 'online', last_seen_at: '2026-04-24 02:12:35+00' },
    ]),
    td('safety_scan_results', [
      { scan_id: 'SCAN-1', sample_label: 'fan', hazard_level: 'high', pathogen_detected: true, pathogen_class: 'Example pathogen', status: 'confirmed', scanned_at: '2026-12-19 18:58:57+00' },
    ]),
    td('grant_milestones', [
      { title: 'Phase II draft', due_date: '2026-12-01 23:59:00+00', status: 'in_progress', priority: 'high', updated_at: '2026-12-01 00:00:00+00' },
      { title: 'Old done item', due_date: '2026-04-01 23:59:00+00', status: 'completed', updated_at: '2026-04-01 00:00:00+00' },
    ]),
    td('budget_items', [
      { category: 'hardware', item_name: 'Cameras', allocated_amount: '100.00', spent_amount: '120.00', status: 'active', updated_at: '2026-12-01 00:00:00+00' },
      { category: 'overhead', item_name: 'Rent', allocated_amount: '300.00', spent_amount: '280.00', status: 'active', updated_at: '2026-12-01 00:00:00+00' },
    ]),
    td('ruby_cases', [{ id: 1, title: 'Example case', summary: 'Example', status: 'follow-up open', created_at: '2026-12-07 13:54:30+00' }]),
    td('audit_log_entries', [
      { timestamp: '2026-12-29 18:58:13+00', module: 'RoboticsDashboard', action: 'DRONE_STATUS_CHANGE', detail: 'AER-02 → emergency', severity: 'critical' },
    ], 179),
    td('threat_intel_feeds', []),
    td('bridge_notes', [{ created_at: '2026-12-31 17:00:00+00' }], 1991),
  ];
}

Deno.test('attention rules flag the expected problems', () => {
  const flags = attentionFlags(sample(), NOW);
  const text = flags.map((f) => f.text).join('\n');
  assert(text.includes('1 alert still open'), text);
  assert(text.includes('heat-ds18b20 latest reading 50.2'), text);
  assert(text.includes('PERI-N-001') && text.includes('critical risk'), text);
  assert(text.includes('AQU-02 battery is low at 21%'), text);
  assert(text.includes('NET-MON-001 offline'), text);
  assert(text.includes('feeds are stale'), text);
  assert(text.includes('high hazard'), text);
  assert(text.includes('1 grant milestone overdue: Phase II draft'), text);
  assert(!text.includes('Old done item'), text);
  assert(text.includes('Over budget: Cameras'), text);
  assert(text.includes('Rent (280.00/300.00)'), text);
  assert(text.includes('follow-up open'), text);
  assert(text.includes('critical audit log entry'), text);
  assertEquals(flags[0].level, 'critical');
});

Deno.test('snapshot is capped, prioritizes matching tables, and lists attention first', () => {
  const snap = buildSnapshot(sample(), 'how is the drone battery?', { now: NOW });
  assert(snap.text.length <= 3_000, String(snap.text.length));
  assert(snap.text.indexOf("Needs Flip's attention") < snap.text.indexOf('Tables matching this question:'));
  const robot = snap.tables.find((t) => t.table === 'robotics_telemetry')!;
  assert(robot.relevant);
  assert(snap.text.includes('robotics telemetry [robotics_telemetry]') && snap.text.includes('(matches this question)'));
  assert(snap.text.includes('Empty tables (0 rows): threat_intel_feeds'));
  const notes = snap.text.split('\n').find((l) => l.includes('bridge notes'))!;
  assert(notes.includes('bridge notes (conversations, Bank, knowledge, memory) 1991'));
});

Deno.test('sensitive columns are never selected', () => {
  for (const s of REX_DATA_TABLES) for (const c of safeColumns(s)) assert(!isSensitiveColumn(c), s.table + '.' + c);
  for (const c of ['session_id', 'ip_address', 'public_key', 'refresh_token', 'password', 'credential_id', 'endpoint', 'latitude']) assert(isSensitiveColumn(c), c);
  const names = REX_DATA_TABLES.map((s) => s.table);
  for (const t of ['passkey_credentials', 'passkey_challenges', 'passkey_verifications', 'biometric_credentials', 'push_subscriptions', 'user_preferences']) assert(!names.includes(t), t);
});

Deno.test('loader uses GET only, filters to Flip, and refuses other users', async () => {
  const calls: { url: string; method: string }[] = [];
  const fake: typeof fetch = (input, init) => {
    calls.push({ url: String(input), method: init?.method ?? 'GET' });
    return Promise.resolve(new Response(JSON.stringify([{ created_at: '2026-12-30 00:00:00+00', session_id: 'x' }]), { status: 200, headers: { 'content-range': '0-0/7' } }));
  };
  const none = await loadRexData({ supabaseUrl: 'https://example.supabase.co', dbHeaders: {}, userId: 'someone-else', fetchImpl: fake });
  assertEquals(none.length, 0);
  assertEquals(calls.length, 0);
  const data = await loadRexData({ supabaseUrl: 'https://example.supabase.co', dbHeaders: {}, userId: FLIP_USER_ID, fetchImpl: fake });
  assertEquals(data.length, REX_DATA_TABLES.length);
  assert(calls.every((c) => c.method === 'GET'));
  for (const c of calls) {
    const u = new URL(c.url);
    const spec = REX_DATA_TABLES.find((s) => u.pathname.endsWith('/' + s.table))!;
    if (spec.owned) assertEquals(u.searchParams.get('user_id'), 'eq.' + FLIP_USER_ID);
    assert(!(u.searchParams.get('select') ?? '').includes('session_id'));
  }
  assertEquals(data[0].count, 7);
  assert(!('session_id' in data[0].rows[0]));
});

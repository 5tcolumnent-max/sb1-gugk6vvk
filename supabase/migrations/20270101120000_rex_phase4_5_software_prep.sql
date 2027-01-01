-- Rex Phase 4 & 5 software prep (additive only, owner-only RLS)
-- Owner UUID: 94bf1d74-5259-4080-b764-524b28a53f10

-- 1. Register Mini-Station (item 34) and Pi 5 Local Brain (item 67) in rex_boards
insert into public.rex_boards (board_id, name, role, hardware, firmware_version, meta)
values
  ('rex-station-1', 'Mini-Station Home Base', 'station', 'ESP32 / ESP32-S3 + INA219', 'rex-station v1.0-phase4', '{"step":35,"item":34,"phase":4}'::jsonb),
  ('rex-pi5-brain', 'Pi 5 Local Gemma Brain', 'local-brain', 'Raspberry Pi 5 8GB + 5V 5A UBEC', 'rex-pi5-brain v1.0', '{"item":67,"phase":4,"purchase_on_hold":true}'::jsonb)
on conflict (board_id) do nothing;

-- 2. Seed configurable household electrical (item 50) & thermal (item 48) alert thresholds
insert into public.rex_alert_thresholds (rule, label, warn_value, critical_value, unit, enabled, note)
values
  ('grid_ac_voltage_low',  'Household AC voltage low',  110.0, 105.0, 'V',  true, 'Item 50 — isolated AC sensor only; never connect INA219 to mains'),
  ('grid_ac_voltage_high', 'Household AC voltage high', 126.0, 130.0, 'V',  true, 'Item 50 — isolated AC sensor only'),
  ('grid_freq_low',        'Household AC frequency low', 59.8,  59.5, 'Hz', true, 'Item 50 — 60 Hz nominal US grid'),
  ('grid_freq_high',       'Household AC frequency high',60.2,  60.5, 'Hz', true, 'Item 50 — 60 Hz nominal US grid'),
  ('env_temp_high',        'Ambient / enclosure temp high', 45.0, 55.0, 'C', true, 'Item 48 — SHT31/BME280 thermal correlation alongside power')
on conflict (rule) do nothing;

-- 3. Household electrical readings table (items 49 & 51)
create table if not exists public.rex_grid_readings (
  id bigserial primary key,
  board_id text references public.rex_boards(board_id) on delete set null,
  recorded_at timestamptz not null default now(),
  ac_voltage_v double precision,
  frequency_hz double precision,
  phase_deg double precision,
  current_a double precision,
  power_w double precision,
  source text default 'isolated_ac_sensor',
  extra jsonb not null default '{}'::jsonb
);
create index if not exists rex_grid_readings_recorded_at_idx on public.rex_grid_readings (recorded_at desc);

alter table public.rex_grid_readings enable row level security;
drop policy if exists rex_grid_readings_owner_select on public.rex_grid_readings;
create policy rex_grid_readings_owner_select on public.rex_grid_readings
  for select to authenticated
  using (auth.uid() = '94bf1d74-5259-4080-b764-524b28a53f10'::uuid);

-- 4. East / West data collectors & 4:11 evidence collector readings (item 16)
create table if not exists public.rex_collector_readings (
  id bigserial primary key,
  collector text not null check (collector in ('east', 'west', 'station', 'manual')),
  recorded_at timestamptz not null default now(),
  category text not null default 'telemetry',
  summary text not null default '',
  metrics jsonb not null default '{}'::jsonb,
  evidence_path text,
  board_id text references public.rex_boards(board_id) on delete set null
);
create index if not exists rex_collector_readings_recorded_at_idx on public.rex_collector_readings (recorded_at desc);

alter table public.rex_collector_readings enable row level security;
drop policy if exists rex_collector_readings_owner_all on public.rex_collector_readings;
create policy rex_collector_readings_owner_all on public.rex_collector_readings
  for all to authenticated
  using (auth.uid() = '94bf1d74-5259-4080-b764-524b28a53f10'::uuid)
  with check (auth.uid() = '94bf1d74-5259-4080-b764-524b28a53f10'::uuid);

-- 5. Multi-handler registry (item 23 — owner-only RLS; Flip remains sole owner until explicitly expanded)
create table if not exists public.rex_handlers (
  id bigserial primary key,
  display_name text not null,
  role text not null check (role in ('owner', 'operator', 'observer')),
  phone_label text,
  enabled boolean not null default true,
  notes text,
  created_at timestamptz not null default now()
);

alter table public.rex_handlers enable row level security;
drop policy if exists rex_handlers_owner_all on public.rex_handlers;
create policy rex_handlers_owner_all on public.rex_handlers
  for all to authenticated
  using (auth.uid() = '94bf1d74-5259-4080-b764-524b28a53f10'::uuid)
  with check (auth.uid() = '94bf1d74-5259-4080-b764-524b28a53f10'::uuid);

insert into public.rex_handlers (display_name, role, phone_label, enabled, notes)
select 'Flip Mos', 'owner', 'Primary Phone', true, 'Sole owner. Other handlers stay disabled until Flip approves.'
where not exists (select 1 from public.rex_handlers where role = 'owner');

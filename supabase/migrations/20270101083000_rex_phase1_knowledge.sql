-- Rex Phase 1 Knowledge & Persistence (Steps 12, 16, 17 — Jan 1, 2027)
-- Additive only. Owner-only RLS (Flip: 94bf1d74-5259-4080-b764-524b28a53f10).
-- Never touches protected Luna Bridge tables (bridge_notes, bridge_files, bridge_sync_log).

create table if not exists public.rex_luna_outbox (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default '94bf1d74-5259-4080-b764-524b28a53f10'::uuid,
  source_lane text not null default 'Rex',
  trigger_phrase text not null default 'pass this to Luna',
  message_text text not null,
  status text not null default 'queued' check (status in ('queued', 'copied', 'dismissed', 'sent_manually')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists rex_luna_outbox_created_idx
  on public.rex_luna_outbox (created_at desc);

alter table public.rex_luna_outbox enable row level security;

drop policy if exists "rex_luna_outbox_owner_all" on public.rex_luna_outbox;
create policy "rex_luna_outbox_owner_all"
  on public.rex_luna_outbox
  for all
  to authenticated
  using (auth.uid() = '94bf1d74-5259-4080-b764-524b28a53f10'::uuid)
  with check (auth.uid() = '94bf1d74-5259-4080-b764-524b28a53f10'::uuid);

create table if not exists public.rex_memory_imports (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default '94bf1d74-5259-4080-b764-524b28a53f10'::uuid,
  source_label text not null,
  period_label text,
  content text not null,
  item_count integer not null default 1,
  status text not null default 'imported' check (status in ('imported', 'archived')),
  imported_at timestamptz not null default now()
);

create index if not exists rex_memory_imports_imported_idx
  on public.rex_memory_imports (imported_at desc);

alter table public.rex_memory_imports enable row level security;

drop policy if exists "rex_memory_imports_owner_all" on public.rex_memory_imports;
create policy "rex_memory_imports_owner_all"
  on public.rex_memory_imports
  for all
  to authenticated
  using (auth.uid() = '94bf1d74-5259-4080-b764-524b28a53f10'::uuid)
  with check (auth.uid() = '94bf1d74-5259-4080-b764-524b28a53f10'::uuid);

create table if not exists public.rex_registry_entries (
  id text primary key,
  owner_id uuid not null default '94bf1d74-5259-4080-b764-524b28a53f10'::uuid,
  full_name text not null,
  badge_number text,
  group_id text not null default 'hired',
  status text not null default 'active',
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists rex_registry_entries_updated_idx
  on public.rex_registry_entries (updated_at desc);

alter table public.rex_registry_entries enable row level security;

drop policy if exists "rex_registry_entries_owner_all" on public.rex_registry_entries;
create policy "rex_registry_entries_owner_all"
  on public.rex_registry_entries
  for all
  to authenticated
  using (auth.uid() = '94bf1d74-5259-4080-b764-524b28a53f10'::uuid)
  with check (auth.uid() = '94bf1d74-5259-4080-b764-524b28a53f10'::uuid);

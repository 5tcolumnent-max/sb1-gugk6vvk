-- Passkey (WebAuthn) storage for the fingerprint second factor.
-- Credentials and challenges are written only by the passkey Edge Function
-- (service role). Users can read their own credentials and verifications.

create table if not exists public.passkey_credentials (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  credential_id text not null unique,
  public_key text not null,
  counter bigint not null default 0,
  transports text[] null,
  created_at timestamptz not null default now()
  );

create index if not exists passkey_credentials_user_id_idx
on public.passkey_credentials (user_id);

create table if not exists public.passkey_challenges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  challenge text not null,
  type text not null check (type in ('registration', 'authentication')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
  );

create index if not exists passkey_challenges_user_id_idx
on public.passkey_challenges (user_id);

create table if not exists public.passkey_verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  verified_at timestamptz not null default now(),
  expires_at timestamptz not null
  );

create index if not exists passkey_verifications_user_id_idx
on public.passkey_verifications (user_id);

alter table public.passkey_credentials enable row level security;
alter table public.passkey_challenges enable row level security;
alter table public.passkey_verifications enable row level security;

create policy "Users can view their own passkey credentials"
on public.passkey_credentials
for select
using (auth.uid() = user_id);

create policy "Users can view their own passkey verifications"
on public.passkey_verifications
for select
using (auth.uid() = user_id);

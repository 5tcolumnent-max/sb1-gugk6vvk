-- push_subscriptions — Rex notification path (STAGED SQL — NOT RUN).
--
-- STAGED Dec 28, 2026, in
-- `rex-app-wiring-staging/2026-12-28-rex-notification-path/` —
-- NOT EXECUTED against any database. Runs only at build time
-- (README §5 step 2), pasted by Flip into the Supabase SQL editor
-- for project dmaydoibljhexcuimvzp, the same way the Dec 28, 2026
-- RLS fix was applied.
--
-- One row per device/browser subscription Flip enables from the
-- app's "Phone alerts" toggle. The front end (src/lib/rexNotify.ts)
-- writes rows with the signed-in user's own session; the
-- rex-notify Edge Function reads all rows with the service role
-- (service role bypasses RLS by design) and deletes dead ones.
--
-- Posture matches the rest of the app: RLS on, a user touches
-- only their own rows, no anonymous access.

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

alter table public.push_subscriptions enable row level security;

create policy "users read own push subscriptions"
  on public.push_subscriptions
  for select
  using (auth.uid() = user_id);

create policy "users insert own push subscriptions"
  on public.push_subscriptions
  for insert
  with check (auth.uid() = user_id);

create policy "users update own push subscriptions"
  on public.push_subscriptions
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "users delete own push subscriptions"
  on public.push_subscriptions
  for delete
  using (auth.uid() = user_id);

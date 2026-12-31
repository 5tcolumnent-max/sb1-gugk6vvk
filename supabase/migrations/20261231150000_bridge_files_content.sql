-- Store the text of bridge documents so Rex can read them (Dec 31, 2026).
--
-- bridge_files rows registered by Luna carry only a name, a description,
-- and a workspace_path that points into Luna's own workspace, which is not
-- in Supabase. The document text itself was never stored, so Rex could see
-- file names and descriptions but not what the documents say.
--
-- Additive only: one nullable column and one size check. Existing rows keep
-- every value they have; their content stays NULL until the file is added
-- again with its text. No policy changes: the existing
-- bridge_authenticated_all policy (authenticated users only) covers the new
-- column, and anon has no policy on this table.

alter table public.bridge_files
  add column if not exists content text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'bridge_files_content_len'
      and conrelid = 'public.bridge_files'::regclass
  ) then
    alter table public.bridge_files
      add constraint bridge_files_content_len
      check (content is null or char_length(content) <= 300000);
  end if;
end $$;

comment on column public.bridge_files.content is
  'Full text of a text document (txt, md, json, csv), up to 300000 characters. NULL when no text was stored.';

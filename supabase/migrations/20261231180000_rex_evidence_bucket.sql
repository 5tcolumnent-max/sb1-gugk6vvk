-- Private storage bucket for 4:11 Evidence attachments (Dec 31, 2026).
--
-- Additive only: creates the private 'rex-evidence' bucket and lets only
-- Flip's own signed-in user upload, read, and delete files inside his own
-- folder (<user id>/...). Nothing is public.

insert into storage.buckets (id, name, public, file_size_limit)
values ('rex-evidence', 'rex-evidence', false, 52428800)
on conflict (id) do update set
  public = false,
  file_size_limit = 52428800;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'rex_evidence_owner_insert'
  ) then
    create policy rex_evidence_owner_insert
      on storage.objects
      for insert
      to authenticated
      with check (
        bucket_id = 'rex-evidence'
        and auth.uid() = '94bf1d74-5259-4080-b764-524b28a53f10'::uuid
        and (storage.foldername(name))[1] = auth.uid()::text
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'rex_evidence_owner_select'
  ) then
    create policy rex_evidence_owner_select
      on storage.objects
      for select
      to authenticated
      using (
        bucket_id = 'rex-evidence'
        and auth.uid() = '94bf1d74-5259-4080-b764-524b28a53f10'::uuid
        and (storage.foldername(name))[1] = auth.uid()::text
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'rex_evidence_owner_delete'
  ) then
    create policy rex_evidence_owner_delete
      on storage.objects
      for delete
      to authenticated
      using (
        bucket_id = 'rex-evidence'
        and auth.uid() = '94bf1d74-5259-4080-b764-524b28a53f10'::uuid
        and (storage.foldername(name))[1] = auth.uid()::text
      );
  end if;
end $$;

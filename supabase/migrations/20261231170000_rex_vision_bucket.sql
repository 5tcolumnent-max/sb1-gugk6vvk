-- Private storage bucket for Rex's visual memories (Dec 31, 2026).
--
-- Additive only: creates the private 'rex-vision' bucket (JPEG only, 2 MB
-- cap) and restricts reads and deletes to Flip's own user id and folder.
-- Uploads happen server-side through rex-gemini after verifying the signed-in
-- user. Display uses short-lived signed URLs.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'rex-vision',
  'rex-vision',
  false,
  2097152,
  array['image/jpeg']
)
on conflict (id) do update set
  public = false,
  file_size_limit = 2097152,
  allowed_mime_types = array['image/jpeg'];

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'rex_vision_owner_select'
  ) then
    create policy rex_vision_owner_select
      on storage.objects
      for select
      to authenticated
      using (
        bucket_id = 'rex-vision'
        and auth.uid() = '94bf1d74-5259-4080-b764-524b28a53f10'::uuid
        and (storage.foldername(name))[1] = auth.uid()::text
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'rex_vision_owner_delete'
  ) then
    create policy rex_vision_owner_delete
      on storage.objects
      for delete
      to authenticated
      using (
        bucket_id = 'rex-vision'
        and auth.uid() = '94bf1d74-5259-4080-b764-524b28a53f10'::uuid
        and (storage.foldername(name))[1] = auth.uid()::text
      );
  end if;
end $$;

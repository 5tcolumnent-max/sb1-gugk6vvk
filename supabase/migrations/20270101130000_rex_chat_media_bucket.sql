-- Private storage bucket for pictures and videos Flip attaches in Rex's chat (Jan 1, 2027).
--
-- Additive only: creates the private 'rex-chat-media' bucket (images and
-- videos, 50 MB per file = the project's global storage upload limit) and
-- lets only Flip's own signed-in user upload, read, and delete files inside
-- his own folder (<user id>/...). Nothing is public; the chat shows files
-- through short-lived signed URLs. rex-gemini reads them server-side so Rex
-- can look at what Flip sent.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'rex-chat-media',
  'rex-chat-media',
  false,
  52428800,
  array['image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif','image/bmp',
        'video/mp4','video/webm','video/quicktime','video/3gpp','video/x-m4v','video/ogg']
)
on conflict (id) do nothing;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'rex_chat_media_owner_insert') then
    create policy rex_chat_media_owner_insert on storage.objects for insert to authenticated
      with check (bucket_id = 'rex-chat-media' and auth.uid() = '94bf1d74-5259-4080-b764-524b28a53f10'::uuid and (storage.foldername(name))[1] = auth.uid()::text);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'rex_chat_media_owner_select') then
    create policy rex_chat_media_owner_select on storage.objects for select to authenticated
      using (bucket_id = 'rex-chat-media' and auth.uid() = '94bf1d74-5259-4080-b764-524b28a53f10'::uuid and (storage.foldername(name))[1] = auth.uid()::text);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'rex_chat_media_owner_delete') then
    create policy rex_chat_media_owner_delete on storage.objects for delete to authenticated
      using (bucket_id = 'rex-chat-media' and auth.uid() = '94bf1d74-5259-4080-b764-524b28a53f10'::uuid and (storage.foldername(name))[1] = auth.uid()::text);
  end if;
end $$;

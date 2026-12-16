-- Export page brochure PDF uploaded from Admin -> Settings.
-- 1. Allows PDF uploads (application/pdf) in the shared admin-assets bucket.
-- 2. Exposes only app_settings.data.exportBrochure to public visitors via public_export_brochure().

update storage.buckets
   set file_size_limit = 26214400,
       allowed_mime_types = array[
         'image/jpeg', 'image/png', 'image/webp', 'image/svg+xml',
         'video/mp4', 'video/webm', 'video/ogg', 'video/quicktime',
         'application/pdf'
       ]
 where id = 'admin-assets';

create or replace function public.public_export_brochure()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select data -> 'exportBrochure' from public.app_settings where id = 1),
    '{}'::jsonb
  );
$$;

revoke all on function public.public_export_brochure() from public;
grant execute on function public.public_export_brochure() to anon, authenticated;

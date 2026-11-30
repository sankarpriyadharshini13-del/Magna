-- One optional product video clip, shown in the product-page gallery after the photos.
-- Also lets the shared admin-assets bucket store short MP4 / WebM clips (photos stay small in the API).
-- Run after 20261129010000_order_show_delivery_charge.sql. Safe to run more than once.

alter table public.products add column if not exists video text not null default '';

update storage.buckets
   set file_size_limit = 26214400,
       allowed_mime_types = array[
         'image/jpeg', 'image/png', 'image/webp', 'image/svg+xml',
         'video/mp4', 'video/webm', 'video/ogg', 'video/quicktime'
       ]
 where id = 'admin-assets';

-- Ordered product media: photos and the video in the exact order chosen in Admin → Products & Stock.
-- `images` and `video` stay in sync for older code; `media` is the display order for the product-page slider.
-- Run after 20261130010000_order_dispatch.sql. Safe to run more than once.

alter table public.products add column if not exists media jsonb not null default '[]'::jsonb;

-- Existing products: photos first (in their saved order), then the video if there was one.
update public.products p
   set media = coalesce(
     (
       select jsonb_agg(jsonb_build_object('type', 'image', 'url', u.img) order by u.ord)
         from unnest(p.images) with ordinality as u(img, ord)
     ),
     '[]'::jsonb
   )
 where jsonb_typeof(p.media) = 'array'
   and jsonb_array_length(p.media) = 0
   and cardinality(p.images) > 0;

update public.products p
   set media = p.media || jsonb_build_array(jsonb_build_object('type', 'video', 'url', p.video))
 where p.video <> ''
   and not exists (
     select 1 from jsonb_array_elements(p.media) as item where item ->> 'type' = 'video'
   );

alter table public.products drop constraint if exists products_media_array;
alter table public.products add constraint products_media_array check (jsonb_typeof(media) = 'array');

-- Admin-entered product category used to group the shop and export catalogues.
-- Safe to run more than once.

alter table public.products
  add column if not exists category text not null default '';

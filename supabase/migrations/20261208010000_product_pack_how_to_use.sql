alter table public.products
  add column if not exists pack_how_to_use text not null default '';

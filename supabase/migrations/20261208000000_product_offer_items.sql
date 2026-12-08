alter table public.products
  add column if not exists offer_items jsonb not null default '[]'::jsonb;

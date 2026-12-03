-- Freeze the product name on every review. Run after 20261108000000_product_level_reviews.sql.
-- Safe to run more than once.
--
--   * reviews.product_name keeps the name the customer saw when they rated the product, so renaming
--     or deleting that product later never rewrites an old review. Before this, deleting a product
--     set reviews.product_id to null and the review fell back to "Unknown product".
--   * The database fills the name from the customer's delivered order, never the browser.
--   * published_reviews() / published_reviews_page() hand out the frozen name.

alter table public.reviews add column if not exists product_name text not null default '';

-- Backfill the reviews saved before this column existed: the name exactly as it was sold, then the
-- current catalogue name, then the only product in the order (for reviews whose product was
-- already deleted before this migration).
update public.reviews r
set product_name = coalesce(
  (
    select nullif(btrim(i.name), '')
    from public.order_items i
    where i.order_number = r.order_number
      and i.product_id = r.product_id
    order by i.id
    limit 1
  ),
  (select nullif(btrim(p.name), '') from public.products p where p.id = r.product_id),
  (
    select case
             when count(distinct nullif(btrim(i.name), '')) = 1 then min(nullif(btrim(i.name), ''))
           end
    from public.order_items i
    where i.order_number = r.order_number
  ),
  'Removed product'
)
where btrim(r.product_name) = '';

-- Same as before, plus: freeze the product name on the new review.
create or replace function public.set_review_author()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.user_id := (select auth.uid());
  new.message := btrim(coalesce(new.message, ''));
  new.created_at := now();
  new.published := false;
  new.published_at := null;
  new.customer_name := coalesce(
    (select nullif(btrim(o.ship_name), '') from public.orders o where o.number = new.order_number),
    (select nullif(btrim(c.name), '') from public.orders o join public.customers c on c.id = o.customer_id where o.number = new.order_number),
    'Customer'
  );
  -- Ensure product_id is set
  if new.product_id is null then
    raise exception 'product_id_required' using errcode = '23502';
  end if;
  -- The name the customer bought, snapshotted so a rename or delete can't change this review later.
  new.product_name := coalesce(
    (
      select nullif(btrim(i.name), '')
      from public.order_items i
      where i.order_number = new.order_number
        and i.product_id = new.product_id
      order by i.id
      limit 1
    ),
    (select nullif(btrim(p.name), '') from public.products p where p.id = new.product_id),
    nullif(btrim(new.product_name), ''),
    'Removed product'
  );
  return new;
end;
$$;
revoke execute on function public.set_review_author() from public, anon, authenticated;

-- Website reviews: show the frozen name, falling back to the catalogue only for rows saved before
-- the column existed (and to a neutral label if even that product is gone).
create or replace function public.published_reviews(p_limit integer default 12)
returns table (id uuid, name text, rating smallint, message text, products text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id,
         public.review_display_name(r.customer_name),
         r.rating,
         r.message,
         coalesce(nullif(btrim(r.product_name), ''), p.name, 'Removed product'),
         r.created_at
  from public.reviews r
  left join public.products p on p.id = r.product_id
  where r.published
  order by r.created_at desc
  limit least(greatest(coalesce(p_limit, 12), 1), 50)
$$;

-- Same, with paging and the optional star filter.
create or replace function public.published_reviews_page(p_limit integer default 12, p_offset integer default 0, p_rating integer default null)
returns table (id uuid, name text, rating smallint, message text, products text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id,
         public.review_display_name(r.customer_name),
         r.rating,
         r.message,
         coalesce(nullif(btrim(r.product_name), ''), p.name, 'Removed product'),
         r.created_at
  from public.reviews r
  left join public.products p on p.id = r.product_id
  where r.published and (p_rating is null or r.rating = p_rating)
  order by r.created_at desc, r.id
  limit least(greatest(coalesce(p_limit, 12), 1), 50)
  offset greatest(coalesce(p_offset, 0), 0)
$$;

revoke execute on function public.published_reviews(integer) from public;
grant execute on function public.published_reviews(integer) to anon, authenticated, service_role;
revoke execute on function public.published_reviews_page(integer, integer, integer) from public;
grant execute on function public.published_reviews_page(integer, integer, integer) to anon, authenticated, service_role;

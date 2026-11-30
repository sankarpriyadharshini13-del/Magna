-- Dispatch step between packing and delivery: an order must be dispatched before it can be delivered.
-- Run after 20261130000000_product_video.sql. Safe to run more than once.

alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check
  check (status in ('New', 'Packed', 'Dispatched', 'Delivered', 'Cancelled'));

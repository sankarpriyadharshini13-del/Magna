-- Email automation tables. Run after 20261203000000_review_product_name.sql. Safe to run more than once.
--
--   * email_log records every automated email. A unique index on (kind, ref, recipient) where
--     status = 'sent' is what makes sends at-most-once: a retried Razorpay webhook, a re-run cron
--     job or a double-clicked bulk action can never email the same customer twice. Failed attempts
--     are kept for the admin to read but never block a later retry.
--   * cart_snapshots keeps a copy of a signed-in customer's cart so the abandoned-cart cron can email
--     a reminder. One row per customer; placing the order (or emptying the cart) deletes it.
--
-- Both tables are written only by the server with the service-role key, so they get row-level
-- security with no policies: no anon or customer client can read or write them, and the admin panel
-- goes through /api/admin/* (which uses the service key).

create table if not exists public.email_log (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null,
  ref        text not null,
  recipient  text not null,
  subject    text not null default '',
  status     text not null default 'sent' check (status in ('sent', 'failed')),
  error      text,
  created_at timestamptz not null default now(),
  constraint email_log_kind_len check (length(kind) between 1 and 60),
  constraint email_log_ref_len check (length(ref) between 1 and 120),
  constraint email_log_recipient_len check (length(recipient) between 3 and 320)
);

-- The de-duplication guarantee. Partial, so a failed attempt never blocks the next try.
create unique index if not exists email_log_sent_once_idx
  on public.email_log (kind, ref, recipient)
  where status = 'sent';

create index if not exists email_log_created_idx on public.email_log (created_at desc);
create index if not exists email_log_kind_idx on public.email_log (kind, created_at desc);

alter table public.email_log enable row level security;

create table if not exists public.cart_snapshots (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  email       text,
  name        text,
  items       jsonb not null default '[]'::jsonb,
  subtotal    numeric(12, 2) not null default 0,
  updated_at  timestamptz not null default now(),
  reminded_at timestamptz,
  constraint cart_snapshots_email_len check (email is null or length(email) <= 320),
  constraint cart_snapshots_name_len check (name is null or length(name) <= 120)
);

-- The cron query: untouched carts that were never reminded.
create index if not exists cart_snapshots_pending_idx
  on public.cart_snapshots (updated_at)
  where reminded_at is null;

alter table public.cart_snapshots enable row level security;

-- Housekeeping: the log is an audit trail, not a ledger. Keep ~13 months.
create or replace function public.prune_email_log()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare removed integer;
begin
  delete from public.email_log where created_at < now() - interval '13 months';
  get diagnostics removed = row_count;
  return removed;
end;
$$;
revoke execute on function public.prune_email_log() from public, anon, authenticated;

-- Store the destination country on pending online checkouts so it is preserved after payment.
-- Safe to run more than once.

alter table public.pending_checkouts add column if not exists country text not null default 'India';

alter table public.pending_checkouts drop constraint if exists pending_checkouts_country_length;
alter table public.pending_checkouts add constraint pending_checkouts_country_length check (length(country) <= 80);

-- Store mandatory phone number from sign-up metadata into public.profiles
-- and index profiles(phone) for fast phone-based sign-in lookup.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email, phone)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    new.email,
    nullif(btrim(new.raw_user_meta_data ->> 'phone'), '')
  )
  on conflict (id) do update
    set email = excluded.email,
        phone = coalesce(nullif(btrim(public.profiles.phone), ''), excluded.phone);
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create index if not exists profiles_phone_idx
  on public.profiles (phone)
  where phone is not null and phone <> '';

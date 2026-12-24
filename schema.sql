-- Geethanjali service desk: run once in Supabase > SQL Editor.
-- All data lives in one table. Only people whose email is in sd_staff can read or write it.

create table if not exists public.sd_staff (
  email text primary key
);

create table if not exists public.sd_docs (
  coll text not null,
  id text not null,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (coll, id)
);

alter table public.sd_staff enable row level security;  -- no policies: the website can't read or change it
alter table public.sd_docs enable row level security;

create or replace function public.sd_is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.sd_staff where lower(email) = lower(auth.jwt() ->> 'email'));
$$;

drop policy if exists "staff read" on public.sd_docs;
drop policy if exists "staff insert" on public.sd_docs;
drop policy if exists "staff update" on public.sd_docs;
drop policy if exists "staff delete" on public.sd_docs;
create policy "staff read"   on public.sd_docs for select to authenticated using (public.sd_is_staff());
create policy "staff insert" on public.sd_docs for insert to authenticated with check (public.sd_is_staff());
create policy "staff update" on public.sd_docs for update to authenticated using (public.sd_is_staff()) with check (public.sd_is_staff());
create policy "staff delete" on public.sd_docs for delete to authenticated using (public.sd_is_staff());

-- Customer page (menneer.in/customer): customers can book and check their own booking only.
create or replace function public.sd_book(p_name text, p_phone text, p_area text, p_address text, p_product text, p_problem text, p_pref_date text)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_phone text := right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10);
  v_id text;
  v_now bigint := (extract(epoch from now()) * 1000)::bigint;
begin
  if length(v_phone) < 10 or coalesce(trim(p_name), '') = '' then
    raise exception 'Name and a 10 digit phone number are needed';
  end if;
  if (select count(*) from public.sd_docs where coll = 'bookings' and data->>'phone' = v_phone
      and (data->>'createdAt')::bigint > v_now - 86400000) >= 5 then
    raise exception 'Too many bookings from this phone today';
  end if;
  v_id := 'BK' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
  insert into public.sd_docs (coll, id, data) values ('bookings', v_id, jsonb_build_object(
    'bookingId', v_id, 'name', left(trim(p_name), 80), 'phone', v_phone,
    'area', left(coalesce(p_area, ''), 80), 'address', left(coalesce(p_address, ''), 200),
    'product', left(coalesce(p_product, ''), 60), 'problem', left(coalesce(p_problem, ''), 500),
    'prefDate', left(coalesce(p_pref_date, ''), 10), 'status', 'booked',
    'times', jsonb_build_object('booked', v_now), 'createdAt', v_now));
  return v_id;
end $$;

create or replace function public.sd_track(p_phone text, p_booking text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('bookingId', id, 'product', data->>'product', 'prefDate', data->>'prefDate',
    'status', data->>'status', 'techName', data->>'techName', 'times', data->'times')
  from public.sd_docs
  where coll = 'bookings' and id = upper(trim(p_booking))
    and data->>'phone' = right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10)
  limit 1;
$$;

grant execute on function public.sd_book(text, text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.sd_track(text, text) to anon, authenticated;

-- After you add your user in Authentication > Users, allow your email (type your own email below):
-- insert into public.sd_staff (email) values ('your-email@example.com');

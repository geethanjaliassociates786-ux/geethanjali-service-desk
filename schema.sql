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

-- After you add your user in Authentication > Users, allow your email (type your own email below):
-- insert into public.sd_staff (email) values ('your-email@example.com');

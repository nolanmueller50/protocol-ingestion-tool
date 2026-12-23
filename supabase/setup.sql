-- Trial To-Dos database. Paste all of this into Supabase > SQL Editor and click Run.
-- It is safe to run more than once: nothing is deleted.

-- Who may use the site. A login works only if its email is listed here.
create table if not exists public.team (
  email text primary key check (email = lower(trim(email)) and email like '%@%'),
  name text not null check (trim(name) <> '')
);

-- What each trial needs. `data` holds the tasks, applications, deadlines and questions.
create table if not exists public.trials (
  id uuid primary key,
  season int not null check (season between 2000 and 2100),
  code text not null check (code <> ''),
  data jsonb not null,
  version int not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (season, code)
);

-- One row per finished item, kept apart from the trial so people can check off at the same time.
create table if not exists public.check_offs (
  item_id uuid primary key,
  trial_id uuid not null references public.trials (id) on delete cascade,
  status text not null check (status in ('done', 'skipped')),
  date date not null,
  note text not null default '' check (length(note) <= 2000),
  name text not null,
  user_id uuid not null,
  created_at timestamptz not null default now()
);
create index if not exists check_offs_trial_id on public.check_offs (trial_id);

create table if not exists public.settings (
  key text primary key,
  value jsonb not null
);

-- Functions used by the rules below. The private schema is not reachable from the website.
create schema if not exists private;

create or replace function private.member_name() returns text
language sql stable security definer set search_path = '' as $$
  select t.name from public.team t
  join auth.users u on lower(u.email) = t.email
  where u.id = (select auth.uid()) and u.email_confirmed_at is not null
$$;

-- The database, not the browser, records who made a change.
create or replace function private.stamp_check_off() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.user_id := auth.uid();
  new.name := private.member_name();
  new.created_at := now();
  return new;
end $$;

create or replace function private.stamp_trial() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.version := case when tg_op = 'UPDATE' then old.version + 1 else 1 end;
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;

revoke all on all functions in schema private from public;
grant usage on schema private to authenticated;
grant execute on function private.member_name() to authenticated;

create or replace trigger stamp before insert on public.check_offs
  for each row execute function private.stamp_check_off();
create or replace trigger stamp before insert or update on public.trials
  for each row execute function private.stamp_trial();

-- Access: nothing without a login, and nothing for a login that is not on the team list.
alter table public.team enable row level security;
alter table public.trials enable row level security;
alter table public.check_offs enable row level security;
alter table public.settings enable row level security;

revoke all on public.team, public.trials, public.check_offs, public.settings from anon, authenticated;
grant select on public.team to authenticated;
grant select, insert, update, delete on public.trials to authenticated;
grant select, insert, delete on public.check_offs to authenticated;
grant select, insert, update on public.settings to authenticated;

drop policy if exists "team reads" on public.team;
create policy "team reads" on public.team for select to authenticated
  using ((select private.member_name()) is not null);

drop policy if exists "team manages" on public.trials;
create policy "team manages" on public.trials for all to authenticated
  using ((select private.member_name()) is not null) with check ((select private.member_name()) is not null);

drop policy if exists "team manages" on public.check_offs;
create policy "team manages" on public.check_offs for all to authenticated
  using ((select private.member_name()) is not null) with check ((select private.member_name()) is not null);

drop policy if exists "team manages" on public.settings;
create policy "team manages" on public.settings for all to authenticated
  using ((select private.member_name()) is not null) with check ((select private.member_name()) is not null);

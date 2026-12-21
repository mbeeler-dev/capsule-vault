-- Capsule Vault: community catalog corrections and admin review.
-- Additive only: creates two new tables, touches nothing that exists. Safe to run more than once.

create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table public.admins enable row level security;
-- A user can only see whether they themselves are an admin.
drop policy if exists "admins read self" on public.admins;
create policy "admins read self" on public.admins for select to authenticated using (user_id = auth.uid());

create table if not exists public.corrections (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  figure_id text check (figure_id is null or length(figure_id) <= 64),
  figure_name text check (figure_name is null or length(figure_name) <= 140),
  kind text not null check (kind in ('name','date','variant','photo','acc','3p','maker','other')),
  details text not null check (length(details) between 5 and 2000),
  evidence text check (evidence is null or (length(evidence) <= 500 and evidence ~* '^https?://')),
  status text not null default 'open' check (status in ('open','accepted','rejected')),
  review_note text check (review_note is null or length(review_note) <= 1000),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
alter table public.corrections enable row level security;

drop policy if exists "corrections insert own" on public.corrections;
create policy "corrections insert own" on public.corrections for insert to authenticated
  with check (user_id = auth.uid() and status = 'open' and reviewed_at is null and reviewed_by is null and review_note is null);

drop policy if exists "corrections read own or admin" on public.corrections;
create policy "corrections read own or admin" on public.corrections for select to authenticated
  using (user_id = auth.uid() or exists (select 1 from public.admins a where a.user_id = auth.uid()));

drop policy if exists "corrections admin review" on public.corrections;
create policy "corrections admin review" on public.corrections for update to authenticated
  using (exists (select 1 from public.admins a where a.user_id = auth.uid()))
  with check (exists (select 1 from public.admins a where a.user_id = auth.uid()));

grant select on public.admins to authenticated;
grant select, insert, update on public.corrections to authenticated;

-- Limit spam: at most 20 suggestions per user per day.
create or replace function public.corrections_rate_limit() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.corrections where user_id = new.user_id and created_at > now() - interval '1 day') >= 20 then
    raise exception 'Too many suggestions today. Try again tomorrow.';
  end if;
  return new;
end $$;
drop trigger if exists corrections_rate_limit on public.corrections;
create trigger corrections_rate_limit before insert on public.corrections for each row execute function public.corrections_rate_limit();

-- Make yourself the admin (run once, with your own sign-in email):
-- insert into public.admins (user_id) select id from auth.users where email = 'YOUR_EMAIL_HERE' on conflict do nothing;

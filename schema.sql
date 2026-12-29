-- OpenGate database setup / repair. Safe to rerun for these tables.
create extension if not exists pgcrypto;
do $$ begin create type public.review_status as enum ('pending','approved','rejected'); exception when duplicate_object then null; end $$;
do $$ begin create type public.listing_kind as enum ('lesson','barn','volunteer','equipment','scholarship','apparel'); exception when duplicate_object then null; end $$;
-- Add apparel to an existing enum if needed (Postgres supports this idempotently in modern Supabase).
alter type public.listing_kind add value if not exists 'apparel';
create table if not exists public.profiles(id uuid primary key references auth.users(id) on delete cascade, display_name text not null default 'Member', role text not null default 'member' check(role in ('member','moderator','admin')), created_at timestamptz not null default now());
create table if not exists public.listings(id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade, kind public.listing_kind not null, title text not null, location_label text not null default 'Not specified', cost_label text, description text not null, image_url text, original_url text, status public.review_status not null default 'pending', created_at timestamptz not null default now());
alter table public.listings add column if not exists original_url text;
create table if not exists public.community_posts(id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade, title text not null, body text not null, status public.review_status not null default 'pending', created_at timestamptz not null default now());
create table if not exists public.saved_listings(user_id uuid not null references auth.users(id) on delete cascade, listing_id uuid not null references public.listings(id) on delete cascade, created_at timestamptz not null default now(), primary key(user_id,listing_id));
create table if not exists public.reports(id uuid primary key default gen_random_uuid(), reporter_id uuid references auth.users(id) on delete set null, listing_id uuid references public.listings(id) on delete cascade, reason text not null, status text not null default 'pending', created_at timestamptz not null default now());
-- Keep the existing source_name schema; do not require source_id.
create table if not exists public.external_sources(id uuid primary key default gen_random_uuid(), name text not null, feed_url text, is_active boolean not null default true, created_at timestamptz not null default now());
create table if not exists public.external_listings(id uuid primary key default gen_random_uuid(), external_id text, kind text not null, title text not null, location_label text, cost_label text, description text, original_url text not null, image_url text, source_name text, source_updated_at timestamptz, last_verified_at timestamptz default now(), expires_at timestamptz, is_active boolean not null default true, created_at timestamptz not null default now());
alter table public.external_listings add column if not exists external_id text;
alter table public.external_listings add column if not exists kind text;
alter table public.external_listings add column if not exists title text;
alter table public.external_listings add column if not exists location_label text;
alter table public.external_listings add column if not exists cost_label text;
alter table public.external_listings add column if not exists description text;
alter table public.external_listings add column if not exists original_url text;
alter table public.external_listings add column if not exists image_url text;
alter table public.external_listings add column if not exists source_name text;
alter table public.external_listings add column if not exists source_updated_at timestamptz;
alter table public.external_listings add column if not exists last_verified_at timestamptz default now();
alter table public.external_listings add column if not exists expires_at timestamptz;
alter table public.external_listings add column if not exists is_active boolean not null default true;
alter table public.external_listings alter column is_active set default true;
alter table public.external_sources enable row level security;
alter table public.external_listings enable row level security;
alter table public.profiles enable row level security;
alter table public.listings enable row level security;
alter table public.community_posts enable row level security;
alter table public.saved_listings enable row level security;
alter table public.reports enable row level security;
-- Create a profile automatically when someone signs up.
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into public.profiles(id,display_name,role)
  values(new.id, coalesce(new.raw_user_meta_data->>'display_name','Member'), 'member')
  on conflict (id) do nothing;
  return new;
end; $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();
-- Prevent members from promoting themselves by editing their own profile.
create or replace function public.prevent_role_change() returns trigger language plpgsql as $$
begin
  if new.role is distinct from old.role and auth.role() <> 'service_role' then
    raise exception 'Only a trusted project administrator may change account roles';
  end if;
  return new;
end; $$;
drop trigger if exists protect_profile_role on public.profiles;
create trigger protect_profile_role before update on public.profiles for each row execute procedure public.prevent_role_change();
-- Reset only policies with these names, then recreate them.
drop policy if exists profiles_read on public.profiles; create policy profiles_read on public.profiles for select using (true);
drop policy if exists profiles_insert_self on public.profiles; create policy profiles_insert_self on public.profiles for insert to authenticated with check (auth.uid()=id);
drop policy if exists profiles_update_self on public.profiles; create policy profiles_update_self on public.profiles for update to authenticated using (auth.uid()=id) with check (auth.uid()=id);
drop policy if exists listings_read on public.listings; create policy listings_read on public.listings for select using(status='approved' or owner_id=auth.uid());
drop policy if exists listings_insert_self on public.listings; create policy listings_insert_self on public.listings for insert to authenticated with check(owner_id=auth.uid() and status='pending');
drop policy if exists posts_read on public.community_posts; create policy posts_read on public.community_posts for select using(status='approved' or owner_id=auth.uid());
drop policy if exists posts_insert_self on public.community_posts; create policy posts_insert_self on public.community_posts for insert to authenticated with check(owner_id=auth.uid() and status='pending');
drop policy if exists saved_self on public.saved_listings; create policy saved_self on public.saved_listings for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
drop policy if exists reports_insert_self on public.reports; create policy reports_insert_self on public.reports for insert to authenticated with check(reporter_id=auth.uid());
drop policy if exists external_sources_read on public.external_sources; create policy external_sources_read on public.external_sources for select using(is_active=true);
drop policy if exists external_listings_read on public.external_listings; create policy external_listings_read on public.external_listings for select using(is_active=true);
grant usage on schema public to anon, authenticated;
grant select on public.external_sources, public.external_listings to anon, authenticated;
grant select,insert,update on public.profiles to authenticated;
grant select,insert on public.listings, public.community_posts to authenticated;
grant select,insert,delete on public.saved_listings to authenticated;
grant insert on public.reports to authenticated;
-- Admin role is assigned manually by the project owner in SQL; never from the browser.

drop policy if exists listings_moderator_update on public.listings;
create policy listings_moderator_update on public.listings for update to authenticated using (exists(select 1 from public.profiles p where p.id=auth.uid() and p.role in ('admin','moderator'))) with check (exists(select 1 from public.profiles p where p.id=auth.uid() and p.role in ('admin','moderator')));
drop policy if exists posts_moderator_update on public.community_posts;
create policy posts_moderator_update on public.community_posts for update to authenticated using (exists(select 1 from public.profiles p where p.id=auth.uid() and p.role in ('admin','moderator'))) with check (exists(select 1 from public.profiles p where p.id=auth.uid() and p.role in ('admin','moderator')));
grant update on public.listings, public.community_posts to authenticated;

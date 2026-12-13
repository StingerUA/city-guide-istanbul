-- Admin-managed settings for the 81 provinces and for categories.
-- Only rows an admin has edited exist; the app falls back to built-in defaults for the rest.
-- Written only by the server (secret key). Signed-in users may read them (they are public configuration).
begin;

create table if not exists public.cg_cities (
  slug text primary key check (slug ~ '^[a-z]{2,40}$'),
  status text not null default 'soon' check (status in ('active','soon','hidden')),
  version integer not null default 1 check (version > 0),
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
create index if not exists cg_cities_status_idx on public.cg_cities(status);

create table if not exists public.cg_categories (
  key text primary key check (key ~ '^[a-z]{2,40}$'),
  enabled boolean not null default true,
  position integer not null default 0,
  version integer not null default 1 check (version > 0),
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

alter table public.cg_cities enable row level security;
alter table public.cg_categories enable row level security;

drop policy if exists "cities_read" on public.cg_cities;
create policy "cities_read" on public.cg_cities for select to authenticated using (true);
drop policy if exists "categories_read" on public.cg_categories;
create policy "categories_read" on public.cg_categories for select to authenticated using (true);

revoke all on public.cg_cities from anon, authenticated;
revoke all on public.cg_categories from anon, authenticated;
grant select on public.cg_cities to authenticated;
grant select on public.cg_categories to authenticated;

-- Speeds up the per-city catalogue as more provinces go live.
create index if not exists cg_venues_city_status_idx on public.cg_venues(city, status);

commit;

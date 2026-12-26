-- Banners with partners' offers on the travellers' home page.
-- A partner writes a banner for an own place; it is shown after an admin approves it and only between its dates.
-- Written and read only by the server (secret key).
begin;

create table if not exists public.cg_banners (
  id uuid primary key default gen_random_uuid(),
  venue_id text not null references public.cg_venues(id) on delete cascade,
  owner_id text not null,
  status text not null default 'pending' check (status in ('pending','published','rejected','archived')),
  starts_on date not null,
  ends_on date not null,
  version integer not null default 1 check (version > 0),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null,
  check (ends_on >= starts_on)
);
create index if not exists cg_banners_venue_idx on public.cg_banners(venue_id);
create index if not exists cg_banners_owner_idx on public.cg_banners(owner_id);
create index if not exists cg_banners_live_idx on public.cg_banners(status, ends_on);
create index if not exists cg_banners_updated_by_idx on public.cg_banners(updated_by);

alter table public.cg_banners enable row level security;
revoke all on public.cg_banners from anon, authenticated;
grant select, insert, update, delete on public.cg_banners to service_role;

commit;

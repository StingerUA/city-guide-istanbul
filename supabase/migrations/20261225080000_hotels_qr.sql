-- Hotels with their own QR link (cityguidetr.com/h/<code>) and an anonymous daily counter.
-- Nothing about the guest is stored: only the hotel, the day, the page language and how many times.
-- Written and read only by the server (secret key).
begin;

create table if not exists public.cg_hotels (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9]{6}$'),
  active boolean not null default true,
  version integer not null default 1 check (version > 0),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
create index if not exists cg_hotels_updated_by_idx on public.cg_hotels(updated_by);

create table if not exists public.cg_hotel_stats (
  hotel_id uuid not null references public.cg_hotels(id) on delete cascade,
  day date not null,
  event text not null check (event in ('open','signin')),
  lang text not null check (lang ~ '^[a-z]{2}$'),
  n integer not null default 0 check (n >= 0),
  primary key (hotel_id, day, event, lang)
);

alter table public.cg_hotels enable row level security;
alter table public.cg_hotel_stats enable row level security;
revoke all on public.cg_hotels from anon, authenticated;
revoke all on public.cg_hotel_stats from anon, authenticated;
grant select, insert, update, delete on public.cg_hotels to service_role;
grant select, insert, update, delete on public.cg_hotel_stats to service_role;

-- One more opening of the hotel page (or one more guest who signed in after it), counted per day.
create or replace function public.cg_hotel_hit(p_code text, p_event text, p_lang text)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select id into v_id from public.cg_hotels where code = p_code and active;
  if v_id is null then
    return false;
  end if;
  insert into public.cg_hotel_stats (hotel_id, day, event, lang, n)
  values (v_id, (now() at time zone 'Europe/Istanbul')::date, p_event, p_lang, 1)
  on conflict (hotel_id, day, event, lang)
  do update set n = public.cg_hotel_stats.n + 1;
  return true;
end
$$;

-- Totals per hotel for the admin page: [{"hotel_id":…,"event":"open","lang":"de","n":12},…]
create or replace function public.cg_hotel_summary(p_days integer)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb)
  from (
    select hotel_id, event, lang, sum(n)::integer as n
    from public.cg_hotel_stats
    where day > (now() at time zone 'Europe/Istanbul')::date - p_days
    group by hotel_id, event, lang
  ) t
$$;

revoke all on function public.cg_hotel_hit(text, text, text) from public, anon, authenticated;
revoke all on function public.cg_hotel_summary(integer) from public, anon, authenticated;
grant execute on function public.cg_hotel_hit(text, text, text) to service_role;
grant execute on function public.cg_hotel_summary(integer) to service_role;

commit;

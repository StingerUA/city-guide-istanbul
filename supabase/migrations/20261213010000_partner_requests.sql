-- Business owners apply on the partner site; an admin approves (role becomes 'partner') or rejects.
-- Written only by the server (secret key); browsers may read their own request through RLS.
begin;

create table if not exists public.cg_partner_requests (
  user_id uuid primary key references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  version integer not null default 1 check (version > 0),
  payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists cg_partner_requests_status_idx on public.cg_partner_requests(status, updated_at desc);

alter table public.cg_partner_requests enable row level security;

drop policy if exists "partner_requests_self_or_admin" on public.cg_partner_requests;
create policy "partner_requests_self_or_admin" on public.cg_partner_requests
for select to authenticated using (user_id = (select auth.uid()) or (select private.cg_is_admin()));

revoke all on public.cg_partner_requests from anon, authenticated;
grant select on public.cg_partner_requests to authenticated;

commit;

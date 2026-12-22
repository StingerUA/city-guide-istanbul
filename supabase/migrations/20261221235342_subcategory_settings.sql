-- Editable subcategory settings managed by City Guide admins.
-- Only edited rows are stored; unedited subcategories use built-in defaults.
begin;

create table if not exists public.cg_subcategories (
  category text not null check (category in ('restaurant','shopping','fun','nightlife','rent','beauty','history','nature','museum','pray','clinic','emergency','hotel')),
  id text not null check (id ~ '^[a-z0-9][a-z0-9-]{0,59}$'),
  enabled boolean not null default true,
  position integer not null default 0,
  version integer not null default 1 check (version > 0),
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null,
  primary key (category,id)
);

create index if not exists cg_subcategories_order_idx
  on public.cg_subcategories(category, position);

alter table public.cg_subcategories enable row level security;

drop policy if exists "subcategories_read" on public.cg_subcategories;
create policy "subcategories_read"
  on public.cg_subcategories
  for select
  to authenticated
  using (true);

revoke all on public.cg_subcategories from anon, authenticated;
grant select on public.cg_subcategories to authenticated;
grant select, insert, update, delete on public.cg_subcategories to service_role;

commit;

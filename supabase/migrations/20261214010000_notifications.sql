-- Notifications for travellers (bell in the app header and the Account page).
-- user_id set: a notification for that person (booking update, support reply, review answer, partner decision).
-- user_id null: an announcement an admin sent to everyone.
-- Written only by the server (secret key). People can read their own rows and the announcements.
begin;

create table if not exists public.cg_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  kind text not null check (kind in ('booking','support','review','partner','news')),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);
create index if not exists cg_notifications_user_created_idx on public.cg_notifications(user_id, created_at desc);
create index if not exists cg_notifications_broadcast_idx on public.cg_notifications(created_at desc) where user_id is null;

alter table public.cg_notifications enable row level security;
drop policy if exists "notifications_read_own" on public.cg_notifications;
create policy "notifications_read_own" on public.cg_notifications for select to authenticated
  using (user_id is null or user_id = (select auth.uid()));

revoke all on public.cg_notifications from anon, authenticated;
grant select on public.cg_notifications to authenticated;

commit;

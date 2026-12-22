begin;

-- The only website administrators are the two existing confirmed accounts
-- plus the already-registered, email-confirmed Muzaffer account.
-- Admin status is derived from auth.users, never from editable profile metadata.
create or replace function private.cg_is_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users u
    where u.id = (select auth.uid())
      and u.email_confirmed_at is not null
      and lower(u.email) in (
        'nncdecdgc@gmail.com',
        'sayitatas63@gmail.com',
        'muzafferenesipci@gmail.com'
      )
  );
$$;

-- The Worker calls this with the visitor's own Supabase access token.
-- It returns only a boolean and is unavailable to anonymous callers.
create or replace function public.cg_can_access_investor_page()
returns boolean
language sql stable security invoker
set search_path = ''
as $$
  select coalesce(
    (select auth.uid()) is not null
    and private.cg_is_admin(),
    false
  );
$$;

revoke all on function public.cg_can_access_investor_page() from public, anon;
grant execute on function public.cg_can_access_investor_page() to authenticated;

comment on function public.cg_can_access_investor_page() is
  'Returns true only for an active authenticated caller whose confirmed email is one of the three designated City Guide administrators.';

-- Remove the deprecated one-password authentication verifier and signing key.
-- The compressed page content remains server-only and is still read only by service_role.
alter table public.cg_private_investor_assets
  drop column if exists password_salt,
  drop column if exists password_hash,
  drop column if exists password_iterations,
  drop column if exists session_hmac_key;

comment on table public.cg_private_investor_assets is
  'Server-only compressed investor page source. Accessible only by service_role from the City Guide Worker after administrator authorization.';

commit;

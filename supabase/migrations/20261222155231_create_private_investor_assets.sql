create table public.cg_private_investor_assets (
  id text primary key check (id = 'investor_page'),
  content_gzip_base64 text not null,
  password_salt text not null,
  password_hash text not null,
  password_iterations integer not null check (password_iterations >= 600000),
  session_hmac_key text not null,
  updated_at timestamptz not null default now()
);

alter table public.cg_private_investor_assets enable row level security;

revoke all privileges on table public.cg_private_investor_assets from public, anon, authenticated;
grant select on table public.cg_private_investor_assets to service_role;

comment on table public.cg_private_investor_assets is
  'Server-only investor page source and authentication verifier. Accessible only by service_role from the City Guide Worker.';

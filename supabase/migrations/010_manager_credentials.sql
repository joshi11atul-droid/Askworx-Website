-- Settings > Manager: keep the manager's login password so the admin can see it again.
-- Same approach as customer_credentials. Only the admin can read or change it (the manager cannot read this table).
create table if not exists public.manager_credentials (
  id int primary key default 1 check (id = 1),
  password text not null,
  updated_at timestamptz default now()
);
alter table public.manager_credentials enable row level security;
drop policy if exists "admin manages manager_credentials" on public.manager_credentials;
create policy "admin manages manager_credentials" on public.manager_credentials for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- the server function (service_role) and the admin need table privileges on both manager tables
grant select, insert, update, delete on public.manager_access to service_role;
grant select, insert, update, delete on public.manager_credentials to service_role, authenticated;

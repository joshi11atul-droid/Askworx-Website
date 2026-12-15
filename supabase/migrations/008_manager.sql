-- Manager login: a second kind of staff account with limited access that the admin controls (Settings > Manager).
-- The manager is a Supabase Auth user with app_metadata.role = 'manager'. What he may open is stored in manager_access
-- and enforced here in the database, so switching a tick off in Settings takes effect immediately.

create table if not exists public.manager_access (
  id int primary key default 1 check (id = 1),
  name text, email text, user_id uuid,
  pages jsonb not null default '{"dashboard":true,"crm":true,"create":true,"demos":true,"orders":true}',
  updated_at timestamptz default now()
);
alter table public.manager_access enable row level security;

create or replace function public.is_manager() returns boolean language sql stable set search_path = '' as $$
  select coalesce((select auth.jwt()->'app_metadata'->>'role'),'') = 'manager' $$;

-- true when the signed-in user is the manager AND the admin has ticked this page (dashboard, crm, create, demos, orders)
create or replace function public.mgr_can(p text) returns boolean language sql stable security definer set search_path = public as $$
  select public.is_manager() and coalesce((select (pages->>p)::boolean from public.manager_access where id = 1), false) $$;
revoke all on function public.mgr_can(text) from public, anon;
grant execute on function public.mgr_can(text) to authenticated;

drop policy if exists "admin manages manager_access" on public.manager_access;
create policy "admin manages manager_access" on public.manager_access for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists "manager reads own access" on public.manager_access;
create policy "manager reads own access" on public.manager_access for select to authenticated using ((select public.is_manager()));

-- CRM
do $$ declare t text; begin
  foreach t in array array['crm_leads','crm_conversations','crm_meetings','crm_stage_log','crm_custom_fields'] loop
    execute format('drop policy if exists "manager crm %1$s" on public.%1$s', t);
    execute format('create policy "manager crm %1$s" on public.%1$s for all to authenticated using ((select public.mgr_can(''crm''))) with check ((select public.mgr_can(''crm'')))', t);
  end loop;
end $$;
drop policy if exists "manager reads crm_meta" on public.crm_meta;
create policy "manager reads crm_meta" on public.crm_meta for select to authenticated using ((select public.mgr_can('crm')));
drop policy if exists "manager own crm_settings" on public.crm_settings;
create policy "manager own crm_settings" on public.crm_settings for all to authenticated
  using ((select public.mgr_can('crm')) and owner_id = (select auth.uid())) with check ((select public.mgr_can('crm')) and owner_id = (select auth.uid()));

-- Trial requests and orders
drop policy if exists "manager manages demo" on public.demo_requests;
create policy "manager manages demo" on public.demo_requests for all to authenticated
  using ((select public.mgr_can('demos'))) with check ((select public.mgr_can('demos')));
drop policy if exists "manager reads orders" on public.orders;
create policy "manager reads orders" on public.orders for select to authenticated using ((select public.mgr_can('orders')));

-- Create User (customers, their access lists and login details) + dashboard numbers
drop policy if exists "manager reads customers" on public.customers;
create policy "manager reads customers" on public.customers for select to authenticated
  using ((select public.mgr_can('create')) or (select public.mgr_can('dashboard')));
drop policy if exists "manager writes customers" on public.customers;
create policy "manager writes customers" on public.customers for insert to authenticated with check ((select public.mgr_can('create')));
drop policy if exists "manager updates customers" on public.customers;
create policy "manager updates customers" on public.customers for update to authenticated
  using ((select public.mgr_can('create'))) with check ((select public.mgr_can('create')));
drop policy if exists "manager credentials" on public.customer_credentials;
create policy "manager credentials" on public.customer_credentials for all to authenticated
  using ((select public.mgr_can('create'))) with check ((select public.mgr_can('create')));
drop policy if exists "manager assignments" on public.assignments;
create policy "manager assignments" on public.assignments for all to authenticated
  using ((select public.mgr_can('create'))) with check ((select public.mgr_can('create')));
drop policy if exists "manager reads assignments" on public.assignments;
create policy "manager reads assignments" on public.assignments for select to authenticated using ((select public.mgr_can('dashboard')));
drop policy if exists "manager reads projects" on public.projects;
create policy "manager reads projects" on public.projects for select to authenticated
  using ((select public.mgr_can('create')) or (select public.mgr_can('dashboard')));

-- dashboard totals: admin, or the manager when Dashboard is ticked
create or replace function public.admin_stats() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not ((select public.is_admin()) or (select public.mgr_can('dashboard'))) then raise exception 'not allowed' using errcode = '42501'; end if;
  return jsonb_build_object(
    'projects',    (select count(*) from projects),
    'published',   (select count(*) from projects where published),
    'overdue',     (select count(*) from projects where s_status <> 'Completed' and coalesce(data->>'close','') <> '' and (data->>'close') < to_char(current_date,'YYYY-MM-DD')),
    'status',      (select coalesce(jsonb_object_agg(s,n),'{}'::jsonb) from (select s_status s, count(*) n from projects group by 1) x),
    'assignments', (select count(*) from assignments),
    'perCustomer', (select coalesce(jsonb_object_agg(customer_id,n),'{}'::jsonb) from (select customer_id, count(*) n from assignments group by 1) x),
    'recent',      (select coalesce(jsonb_agg(r),'[]'::jsonb) from (
                      select id, data->>'title' title, s_status status,
                             case when data->>'progress' ~ '^[0-9]+$' then (data->>'progress')::int else 0 end progress, s_upd upd
                      from projects order by s_upd desc nulls last, id limit 8) r)
  );
end $$;
revoke all on function public.admin_stats() from public, anon;
grant execute on function public.admin_stats() to authenticated;

insert into public.manager_access (id) values (1) on conflict (id) do nothing;

-- Table permissions (applied live as "manager_access_grants"): RLS decides who may do what.
grant select, insert, update, delete on public.manager_access to authenticated;
grant execute on function public.is_manager() to authenticated;
grant execute on function public.mgr_can(text) to authenticated;
revoke all on public.manager_access from anon;

-- Already applied to project yihunhyxgrfaqbzelxmo (ASKWORX) - kept for reference / re-creating elsewhere.
create table public.customers (id uuid primary key references auth.users(id) on delete cascade, company text not null, contact text, phone text, email text not null unique, email2 text, duration text, coverage text, states text[] not null default '{}', type text default 'Paid', status text not null default 'Active', start_date date, end_date date, notes text, created_at timestamptz not null default now());
create table public.projects (id text primary key, data jsonb not null, published boolean not null default true, updated_at timestamptz not null default now());
create table public.assignments (customer_id uuid not null references public.customers(id) on delete cascade, project_id text not null references public.projects(id) on delete cascade, primary key (customer_id, project_id));
create index on public.assignments (project_id);
create table public.customer_credentials (customer_id uuid primary key references public.customers(id) on delete cascade, password text not null, updated_at timestamptz not null default now());
alter table public.customers enable row level security; alter table public.projects enable row level security; alter table public.assignments enable row level security; alter table public.customer_credentials enable row level security;
create or replace function public.is_admin() returns boolean language sql stable set search_path = '' as $$ select coalesce((select auth.jwt()->'app_metadata'->>'role'),'')='admin' $$;
create policy "admin all customers" on public.customers for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admin all projects" on public.projects for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admin all assignments" on public.assignments for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admin only credentials" on public.customer_credentials for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "customer reads self" on public.customers for select to authenticated using (id = (select auth.uid()));
create policy "customer reads own assignments" on public.assignments for select to authenticated using (customer_id = (select auth.uid()));
create policy "customer reads assigned projects" on public.projects for select to authenticated using (published and exists (select 1 from public.assignments a join public.customers c on c.id = a.customer_id where a.project_id = projects.id and a.customer_id = (select auth.uid()) and c.status = 'Active' and (c.end_date is null or c.end_date >= current_date)));
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.customers, public.projects, public.assignments, public.customer_credentials to authenticated;
revoke all on public.customers, public.projects, public.assignments, public.customer_credentials from anon;

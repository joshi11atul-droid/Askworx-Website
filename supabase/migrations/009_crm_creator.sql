-- CRM "Creator": who created / owns a lead, with a list of creator names managed in CRM > Settings.
alter table public.crm_leads add column if not exists creator text check (creator is null or char_length(creator)<=80);
create index if not exists crm_leads_creator_idx on public.crm_leads(creator);

create table if not exists public.crm_creators(
 name text primary key check (char_length(name) between 1 and 80),
 sort integer not null default 0,
 created_at timestamptz not null default now());

drop trigger if exists crm_creators_bump on public.crm_creators;
create trigger crm_creators_bump after insert or update or delete on public.crm_creators for each statement execute function public.crm_bump();

alter table public.crm_creators enable row level security;
drop policy if exists "admin all crm_creators" on public.crm_creators;
create policy "admin all crm_creators" on public.crm_creators for all to authenticated
 using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists "manager all crm_creators" on public.crm_creators;
create policy "manager all crm_creators" on public.crm_creators for all to authenticated
 using ((select public.mgr_can('crm'))) with check ((select public.mgr_can('crm')));
revoke all on public.crm_creators from anon;
grant select,insert,update,delete on public.crm_creators to authenticated, service_role;

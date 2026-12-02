-- 003_crm.sql  (reference copy – ALREADY APPLIED to the live ASKWORX project as migration "crm_tables_and_website_flow")
-- Re-created from the live schema so the repository documents it. Safe to read; only run on a fresh project.
-- CRM tables are readable/writable by administrators ONLY (public.is_admin()); customers and visitors have no access.

create table if not exists public.crm_leads(
 id uuid primary key default gen_random_uuid(),
 owner_id uuid default auth.uid() references auth.users(id) on delete set null,
 company text not null check (char_length(company) between 1 and 200),
 industry text, person text not null check (char_length(person) between 1 and 200), designation text,
 p1 text not null default '' check (char_length(p1)<=40), p2 text, more text[] not null default '{}',
 email text check (email is null or char_length(email)<=200), city text, area text,
 interest smallint not null default 3 check (interest between 1 and 5),
 stage text not null default 'Leads' check (stage in ('Leads','Demo','Prospect','Follow-up','Won','Lost')),
 next_fu timestamptz, next_act text, last_conv timestamptz,
 extra jsonb not null default '{}'::jsonb,            -- values of custom columns (keys x_xxxx)
 source text,                                          -- e.g. 'Website trial request', 'Excel import'
 customer_id uuid references public.customers(id) on delete set null,   -- portal account, once created
 created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table if not exists public.crm_conversations(
 id uuid primary key default gen_random_uuid(), lead_id uuid not null references public.crm_leads(id) on delete cascade,
 at timestamptz not null default now(), details text not null default '', next text, meeting_id uuid,
 created_by uuid default auth.uid() references auth.users(id) on delete set null, created_at timestamptz not null default now());
create table if not exists public.crm_meetings(
 id uuid primary key default gen_random_uuid(), lead_id uuid not null references public.crm_leads(id) on delete cascade,
 title text not null default 'Meeting', at timestamptz not null, dur integer not null default 30, type text, notes text,
 rem integer not null default 15, status text not null default 'Scheduled' check (status in ('Scheduled','Completed','Cancelled')),
 ntf boolean not null default false, created_at timestamptz not null default now());
create table if not exists public.crm_stage_log(
 id uuid primary key default gen_random_uuid(), lead_id uuid not null references public.crm_leads(id) on delete cascade,
 at timestamptz not null default now(), from_stage text, to_stage text not null);
create table if not exists public.crm_custom_fields(
 k text primary key check (k ~ '^x_[a-z0-9]+$'), label text not null check (char_length(label) between 1 and 80),
 sort integer not null default 0, created_at timestamptz not null default now());
create table if not exists public.crm_settings(   -- per-admin table column order / theme
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade, key text not null, value jsonb not null,
 updated_at timestamptz not null default now(), primary key(owner_id,key));
create table if not exists public.crm_meta(id integer primary key default 1 check (id=1), v bigint not null default 0);  -- bumped on every CRM change; other tabs poll it
insert into public.crm_meta(id,v) values (1,0) on conflict do nothing;

create index if not exists crm_leads_stage_idx on public.crm_leads(stage);
create index if not exists crm_leads_next_fu_idx on public.crm_leads(next_fu);
create index if not exists crm_leads_customer_idx on public.crm_leads(customer_id);
create index if not exists crm_leads_owner_idx on public.crm_leads(owner_id);
create index if not exists crm_leads_email_idx on public.crm_leads(lower(email));
create index if not exists crm_leads_phone_idx on public.crm_leads(right(regexp_replace(p1,'\D','','g'),10));
create index if not exists crm_conv_lead_idx on public.crm_conversations(lead_id);
create index if not exists crm_conv_by_idx on public.crm_conversations(created_by);
create index if not exists crm_meet_lead_idx on public.crm_meetings(lead_id);
create index if not exists crm_meet_at_idx on public.crm_meetings(at);
create index if not exists crm_log_lead_idx on public.crm_stage_log(lead_id);

alter table public.demo_requests add column if not exists crm_lead_id uuid references public.crm_leads(id) on delete set null;
alter table public.contact_messages add column if not exists crm_lead_id uuid references public.crm_leads(id) on delete set null;

create or replace function public.crm_bump() returns trigger language plpgsql security definer set search_path='' as
$$ begin update public.crm_meta set v = v + 1 where id = 1; return null; end $$;
create or replace function public.crm_touch() returns trigger language plpgsql set search_path='' as
$$ begin new.updated_at = now(); return new; end $$;

create or replace function public.crm_upsert_enquiry(p_company text,p_person text,p_phone text,p_email text,p_details text,p_source text,p_next text default 'Follow-up call')
returns uuid language plpgsql set search_path='' as $$
declare lid uuid; digits text := right(regexp_replace(coalesce(p_phone,''),'\D','','g'),10); em text := lower(coalesce(p_email,''));
begin
  select id into lid from public.crm_leads
   where (digits <> '' and right(regexp_replace(p1,'\D','','g'),10) = digits) or (em <> '' and lower(email) = em)
   order by created_at limit 1;
  if lid is null then
    insert into public.crm_leads(company,person,p1,email,interest,stage,next_fu,next_act,last_conv,source)
    values (left(p_company,200),left(p_person,200),left(coalesce(p_phone,''),40),nullif(em,''),3,'Leads',now(),p_next,now(),p_source) returning id into lid;
    insert into public.crm_stage_log(lead_id,to_stage) values (lid,'Leads');
  else
    update public.crm_leads set last_conv=now(),
      next_fu=case when stage in ('Won','Lost') then next_fu else now() end,
      next_act=case when stage in ('Won','Lost') then next_act else p_next end where id=lid;
  end if;
  insert into public.crm_conversations(lead_id,at,details,next) values (lid,now(),left(p_details,4000),p_next);
  return lid;
end $$;

-- every website trial request becomes (or updates) a CRM lead; never blocks the visitor's form
create or replace function public.crm_from_demo() returns trigger language plpgsql security definer set search_path='' as $$
declare lid uuid;
begin
  begin
    lid := public.crm_upsert_enquiry(new.company, trim(new.first_name||' '||new.last_name), new.phone, new.email,
            'Requested a trial from the website.'||coalesce(' Remark: '||new.remark,''), 'Website trial request', 'Demo');
    update public.demo_requests set crm_lead_id = lid where id = new.id;
  exception when others then raise warning 'crm_from_demo failed: %', sqlerrm;
  end;
  return null;
end $$;

drop trigger if exists crm_leads_touch on public.crm_leads;
create trigger crm_leads_touch before update on public.crm_leads for each row execute function public.crm_touch();
drop trigger if exists crm_leads_bump on public.crm_leads;
create trigger crm_leads_bump after insert or update or delete on public.crm_leads for each statement execute function public.crm_bump();
drop trigger if exists crm_conv_bump on public.crm_conversations;
create trigger crm_conv_bump after insert or update or delete on public.crm_conversations for each statement execute function public.crm_bump();
drop trigger if exists crm_meet_bump on public.crm_meetings;
create trigger crm_meet_bump after insert or update or delete on public.crm_meetings for each statement execute function public.crm_bump();
drop trigger if exists crm_fields_bump on public.crm_custom_fields;
create trigger crm_fields_bump after insert or update or delete on public.crm_custom_fields for each statement execute function public.crm_bump();
drop trigger if exists demo_requests_to_crm on public.demo_requests;
create trigger demo_requests_to_crm after insert on public.demo_requests for each row execute function public.crm_from_demo();

alter table public.crm_leads enable row level security; alter table public.crm_conversations enable row level security;
alter table public.crm_meetings enable row level security; alter table public.crm_stage_log enable row level security;
alter table public.crm_custom_fields enable row level security; alter table public.crm_settings enable row level security;
alter table public.crm_meta enable row level security;
create policy "admin all crm_leads" on public.crm_leads for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admin all crm_conversations" on public.crm_conversations for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admin all crm_meetings" on public.crm_meetings for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admin all crm_stage_log" on public.crm_stage_log for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admin all crm_custom_fields" on public.crm_custom_fields for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admin own crm_settings" on public.crm_settings for all to authenticated using ((select public.is_admin()) and owner_id=(select auth.uid())) with check ((select public.is_admin()) and owner_id=(select auth.uid()));
create policy "admin reads crm_meta" on public.crm_meta for select to authenticated using ((select public.is_admin()));

-- explicit grants: signed-in users only (RLS then limits them to administrators); anon gets nothing
revoke all on public.crm_leads,public.crm_conversations,public.crm_meetings,public.crm_stage_log,public.crm_custom_fields,public.crm_settings,public.crm_meta from anon, public;
grant select,insert,update,delete on public.crm_leads,public.crm_conversations,public.crm_meetings,public.crm_stage_log,public.crm_custom_fields,public.crm_settings to authenticated, service_role;
grant select on public.crm_meta to authenticated; grant all on public.crm_meta to service_role;
revoke execute on function public.crm_upsert_enquiry(text,text,text,text,text,text,text) from public, anon;
grant execute on function public.crm_upsert_enquiry(text,text,text,text,text,text,text) to authenticated, service_role;

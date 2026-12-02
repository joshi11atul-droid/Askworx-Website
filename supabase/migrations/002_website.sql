-- Applied to project yihunhyxgrfaqbzelxmo on 2026-12-03 as "website_forms_plans_content". Kept for reference.
create table public.demo_requests (
  id bigint generated always as identity primary key, created_at timestamptz not null default now(),
  company text not null check (char_length(company) between 1 and 200),
  first_name text not null check (char_length(first_name) between 1 and 100),
  last_name text not null check (char_length(last_name) between 1 and 100),
  phone text not null check (char_length(phone) between 6 and 20),
  email text not null check (char_length(email) <= 200 and email ~* '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$'),
  remark text check (remark is null or char_length(remark) <= 2000),
  status text not null default 'New' check (status in ('New','Contacted','Converted','Closed')), admin_note text);
create table public.contact_messages (
  id bigint generated always as identity primary key, created_at timestamptz not null default now(),
  name text not null check (char_length(name) between 1 and 150),
  email text not null check (char_length(email) <= 200 and email ~* '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$'),
  phone text check (phone is null or char_length(phone) <= 20), subject text check (subject is null or char_length(subject) <= 200),
  message text not null check (char_length(message) between 1 and 4000),
  status text not null default 'New' check (status in ('New','Replied','Closed')), admin_note text);
create table public.plans (id text primary key, name text not null, price_6m integer, price_1y integer, price_2y integer,
  mail_ids integer not null default 1, mail_frequency text not null default 'Mail Every 15 days', popular boolean not null default false,
  active boolean not null default true, sort integer not null default 0, updated_at timestamptz not null default now());
create table public.site_content (key text primary key, value jsonb not null, updated_at timestamptz not null default now());
alter table public.demo_requests enable row level security; alter table public.contact_messages enable row level security;
alter table public.plans enable row level security; alter table public.site_content enable row level security;
create policy "public can submit demo" on public.demo_requests for insert to anon, authenticated with check (status = 'New' and admin_note is null);
create policy "admin manages demo" on public.demo_requests for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "public can send message" on public.contact_messages for insert to anon, authenticated with check (status = 'New' and admin_note is null);
create policy "admin manages messages" on public.contact_messages for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "everyone reads active plans" on public.plans for select to anon, authenticated using (active or (select public.is_admin()));
create policy "admin writes plans" on public.plans for insert to authenticated with check ((select public.is_admin()));
create policy "admin updates plans" on public.plans for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admin deletes plans" on public.plans for delete to authenticated using ((select public.is_admin()));
create policy "everyone reads content" on public.site_content for select to anon, authenticated using (true);
create policy "admin writes content" on public.site_content for insert to authenticated with check ((select public.is_admin()));
create policy "admin updates content" on public.site_content for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admin deletes content" on public.site_content for delete to authenticated using ((select public.is_admin()));
grant usage on schema public to anon, authenticated;
grant insert (company, first_name, last_name, phone, email, remark) on public.demo_requests to anon;
grant insert (name, email, phone, subject, message) on public.contact_messages to anon;
grant select on public.plans, public.site_content to anon;
grant select, insert, update, delete on public.demo_requests, public.contact_messages, public.plans, public.site_content to authenticated;
grant all on public.demo_requests, public.contact_messages, public.plans, public.site_content to service_role;
-- Seed: plans (State, Multi State, India – District and Multi District intentionally excluded) and site_content
-- (hero, contact, stats, testimonials) were inserted with content from askworx.com.

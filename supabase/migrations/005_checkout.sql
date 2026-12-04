-- Online subscription (Razorpay) and 3-day trial sign-up. Applied to the live project.
-- Public visitors never touch these tables directly: the edge function "public-checkout" (service role) does.

-- trial requests now carry what the visitor asked for
alter table public.demo_requests add column if not exists coverage text;
alter table public.demo_requests add column if not exists states text[] not null default '{}';
alter table public.demo_requests add column if not exists categories text[] not null default '{}';
alter table public.demo_requests add column if not exists customer_id uuid;

-- paid orders
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  status text not null default 'Created' check (status in ('Created','Processing','Paid','Failed')),
  razorpay_order_id text unique,
  razorpay_payment_id text,
  amount integer not null,               -- rupees
  currency text not null default 'INR',
  plan text not null,                    -- State / Multi-State / Pan India
  duration text not null,                -- 6 Months / 1 Year / 2 Years
  coverage text not null,
  states text[] not null default '{}',
  categories text[] not null default '{}',
  company text not null,
  contact text,
  phone text not null,
  email text not null,
  email2 text,
  start_date date not null,
  end_date date not null,
  customer_id uuid,
  crm_lead_id uuid,
  note text
);
alter table public.orders enable row level security;
drop policy if exists "admin manages orders" on public.orders;
create policy "admin manages orders" on public.orders for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
grant select, update, delete on public.orders to authenticated;
grant all on public.orders to service_role;
create index if not exists orders_email_idx on public.orders (lower(email));

-- throttle for the public trial endpoint
create table if not exists public.signup_log (id bigint generated always as identity primary key, ip text not null, kind text not null, at timestamptz not null default now());
alter table public.signup_log enable row level security;
grant all on public.signup_log to service_role;
create index if not exists signup_log_ip_idx on public.signup_log (ip, at);

-- one trial per phone number
create or replace function public.phone_taken(p text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.customers where right(regexp_replace(coalesce(phone,''), '\D', '', 'g'), 10) = right(regexp_replace(coalesce(p,''), '\D', '', 'g'), 10) and length(regexp_replace(coalesce(p,''), '\D', '', 'g')) >= 10)
$$;

-- same access rule as the admin panel: visible projects in the covered states and chosen categories
create or replace function public.assign_projects(p_customer uuid) returns integer language plpgsql security definer set search_path = '' as $$
declare c record; n integer;
begin
  select coverage, states, categories into c from public.customers where id = p_customer;
  if not found then return 0; end if;
  delete from public.assignments where customer_id = p_customer;
  insert into public.assignments (customer_id, project_id)
  select p_customer, pr.id from public.projects pr
   where pr.published
     and (c.coverage = 'Pan India' or (pr.data->>'state') = any (c.states))
     and (coalesce(array_length(c.categories, 1), 0) = 0 or coalesce(array_length(c.categories, 1), 0) >= 4
          or coalesce(jsonb_array_length(pr.data->'cats'), 0) = 0
          or exists (select 1 from jsonb_array_elements_text(pr.data->'cats') pc, unnest(c.categories) cc where lower(pc) like '%' || lower(cc) || '%'));
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.assign_projects(uuid) from public, anon, authenticated;
revoke all on function public.phone_taken(text) from public, anon, authenticated;
grant execute on function public.assign_projects(uuid) to service_role;
grant execute on function public.phone_taken(text) to service_role;

-- 18% GST on online subscriptions (applied as migration "orders_gst")
alter table public.orders alter column amount type numeric(12,2);
alter table public.orders add column if not exists base_amount numeric(12,2);
alter table public.orders add column if not exists tax_amount numeric(12,2);
alter table public.orders add column if not exists tax_rate smallint not null default 18;
comment on column public.orders.amount is 'Total charged in rupees, including GST';

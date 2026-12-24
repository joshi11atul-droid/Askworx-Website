-- 015: demo (trial) customers see all their related leads but can open only 25 of them; the contact and project details of unopened leads are not sent to the browser. Paid customers are not affected.
create table if not exists public.lead_opens (
  customer_id uuid not null references public.customers(id) on delete cascade,
  project_id text not null references public.projects(id) on delete cascade,
  opened_at timestamptz not null default now(),
  primary key (customer_id, project_id));
alter table public.lead_opens enable row level security;
drop policy if exists "customer reads own lead_opens" on public.lead_opens;
create policy "customer reads own lead_opens" on public.lead_opens for select to authenticated using (customer_id = (select auth.uid()));
drop policy if exists "admin all lead_opens" on public.lead_opens;
create policy "admin all lead_opens" on public.lead_opens for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
revoke all on public.lead_opens from anon;
grant select on public.lead_opens to authenticated;

create or replace function public.portal_open_lead(p_id text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid(); c customers%rowtype; d jsonb; used int; lim constant int := 25; had boolean;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select * into c from customers where id = uid and status = 'Active' and (end_date is null or end_date >= current_date);
  if not found then return jsonb_build_object('ok', false, 'reason', 'inactive'); end if;
  select pr.data || jsonb_build_object('id', pr.id) into d from assignments a join projects pr on pr.id = a.project_id
   where a.customer_id = uid and pr.id = p_id and pr.published;
  if d is null then return jsonb_build_object('ok', false, 'reason', 'notfound'); end if;
  if c.type = 'Paid' then return jsonb_build_object('ok', true, 'data', d || jsonb_build_object('opened', true), 'trial', false); end if;
  perform pg_advisory_xact_lock(hashtext(uid::text));
  select exists (select 1 from lead_opens where customer_id = uid and project_id = p_id) into had;
  select count(*) into used from lead_opens where customer_id = uid;
  if not had then
    if used >= lim then return jsonb_build_object('ok', false, 'reason', 'limit', 'used', used, 'limit', lim, 'trial', true); end if;
    insert into lead_opens(customer_id, project_id) values (uid, p_id) on conflict do nothing;
    used := used + 1;
  end if;
  return jsonb_build_object('ok', true, 'data', d || jsonb_build_object('opened', true), 'trial', true, 'used', used, 'limit', lim);
end $$;
revoke all on function public.portal_open_lead(text) from public, anon;
grant execute on function public.portal_open_lead(text) to authenticated;

create or replace function public.portal_query(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  q text := lower(btrim(coalesce(p->>'q','')));
  days int := nullif(p->>'days','')::int;
  srt text := coalesce(p->>'sort','upd');
  mode text := coalesce(p->>'mode','rows');
  off int := greatest(coalesce((p->>'offset')::int,0),0);
  lim int := least(greatest(coalesce((p->>'limit')::int,100),1),500);
  since text := case when nullif(p->>'days','') is null then null else to_char(current_date - (p->>'days')::int, 'YYYY-MM-DD') end;
  f_state text[] := coalesce(array(select jsonb_array_elements_text(coalesce(p->'state','[]'))),'{}');
  f_city  text[] := coalesce(array(select jsonb_array_elements_text(coalesce(p->'city','[]'))),'{}');
  f_stat  text[] := coalesce(array(select jsonb_array_elements_text(coalesce(p->'status','[]'))),'{}');
  f_cost  text[] := coalesce(array(select jsonb_array_elements_text(coalesce(p->'cost','[]'))),'{}');
  f_cat   text[] := coalesce(array(select jsonb_array_elements_text(coalesce(p->'category','[]'))),'{}');
  res jsonb;
  is_trial boolean := false;
  used int := 0;
  lim_open constant int := 25;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if not exists (select 1 from customers c where c.id = uid and c.status = 'Active' and (c.end_date is null or c.end_date >= current_date)) then
    return jsonb_build_object('total',0,'rows','[]'::jsonb);
  end if;
  select (c.type is distinct from 'Paid') into is_trial from customers c where c.id = uid;
  if is_trial then select count(*) into used from lead_opens o where o.customer_id = uid; end if;

  with f as materialized (
    select pr.id, pr.s_state st, pr.s_city ct, pr.s_status ss, pr.s_upd upd, pr.s_cost cost, pr.s_cats cats, cb.cb,
      (q = '' or position(q in pr.s_hay) > 0) mq,
      (since is null or pr.s_upd = '' or pr.s_upd >= since) md,
      (cardinality(f_state)=0 or pr.s_state = any(f_state)) m_state,
      (cardinality(f_city)=0  or pr.s_city = any(f_city)) m_city,
      (cardinality(f_stat)=0  or pr.s_status = any(f_stat)) m_status,
      (cardinality(f_cost)=0  or cb.cb = any(f_cost)) m_cost,
      (cardinality(f_cat)=0   or pr.s_cats && f_cat) m_cat
    from assignments a
    join projects pr on pr.id = a.project_id
    cross join lateral (select case when pr.s_cost < 100 then 'Under ₹100 Cr' when pr.s_cost < 500 then '₹100 – 500 Cr'
                                    when pr.s_cost < 1000 then '₹500 – 1,000 Cr' else 'Above ₹1,000 Cr' end cb) cb
    where a.customer_id = uid and pr.published
  )
  select case when mode = 'facets' then
    jsonb_build_object(
      'state',   (select coalesce(jsonb_object_agg(st,n),'{}') from (select st, count(*) n from f where mq and md and m_city and m_status and m_cost and m_cat and st not in ('','-') group by st) x),
      'city',    (select coalesce(jsonb_object_agg(ct,n),'{}') from (select ct, count(*) n from f where mq and md and m_state and m_status and m_cost and m_cat and ct not in ('','-') group by ct) x),
      'status',  (select coalesce(jsonb_object_agg(ss,n),'{}') from (select ss, count(*) n from f where mq and md and m_state and m_city and m_cost and m_cat and ss not in ('','-') group by ss) x),
      'cost',    (select coalesce(jsonb_object_agg(cb,n),'{}') from (select cb, count(*) n from f where mq and md and m_state and m_city and m_status and m_cat group by cb) x),
      'category',(select coalesce(jsonb_object_agg(c,n),'{}') from (select c, count(*) n from f, unnest(cats) c where mq and md and m_state and m_city and m_status and m_cost and c<>'' group by c) x),
      'total',   (select count(*) from f where mq and md and m_state and m_city and m_status and m_cost and m_cat),
      'cost_sum',(select coalesce(sum(cost),0) from f where mq and md and m_state and m_city and m_status and m_cost and m_cat),
      'month',   (select coalesce(jsonb_object_agg(mo,n),'{}') from (select left(upd,7) mo, count(*) n from f where mq and md and m_state and m_city and m_status and m_cost and m_cat and upd is not null and upd <> '' group by 1) x),
      'cat_cost',(select coalesce(jsonb_object_agg(c,sm),'{}') from (select c, sum(cost) sm from f, unnest(cats) c where mq and md and m_state and m_city and m_status and m_cost and m_cat and c<>'' group by c) x))
  else
    jsonb_build_object(
      'total', (select count(*) from f where mq and md and m_state and m_city and m_status and m_cost and m_cat),
      'rows',  coalesce((select jsonb_agg(case when is_trial and lo.project_id is null
                      then (pr.data - 'contact' - 'contractor' - 'constr' - 'architect' - 'details' - 'place' - 'owner') || jsonb_build_object('id', pr.id, 'locked', true)
                      else pr.data || jsonb_build_object('id', pr.id, 'opened', lo.project_id is not null) end order by k.rn)
                 from (select id, row_number() over (order by
                         case when srt = 'hi' then cost end desc nulls last,
                         case when srt = 'lo' then cost end asc nulls last,
                         case when srt not in ('hi','lo') then upd end desc nulls last, id) rn
                       from f where mq and md and m_state and m_city and m_status and m_cost and m_cat
                       order by rn offset off limit lim) k
                 join projects pr on pr.id = k.id
                 left join lead_opens lo on lo.customer_id = uid and lo.project_id = pr.id), '[]'::jsonb))
  end into res from (select 1) one;
  return res || jsonb_build_object('trial', is_trial, 'open_used', used, 'open_limit', lim_open);
end $$;
revoke all on function public.portal_query(jsonb) from public, anon;
grant execute on function public.portal_query(jsonb) to authenticated;

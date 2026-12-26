-- 017: RERA projects.
-- A project is a RERA project when data->>'src' = 'rera'. Each customer gets 'Projects', 'RERA' or both (ticked by the admin).
-- Existing customers and online sign-ups get 'Projects' only.

alter table public.customers add column if not exists products text[] not null default '{Projects}';
alter table public.customers drop constraint if exists customers_products_check;
alter table public.customers add constraint customers_products_check check (cardinality(products) > 0 and products <@ array['Projects','RERA']);

create or replace function public.assign_projects(p_customer uuid) returns integer language plpgsql security definer set search_path = '' as $$
declare c record; n integer;
begin
  select coverage, states, categories, products into c from public.customers where id = p_customer;
  if not found then return 0; end if;
  delete from public.assignments where customer_id = p_customer;
  insert into public.assignments (customer_id, project_id)
  select p_customer, pr.id from public.projects pr
   where pr.published
     and (case when pr.data->>'src' = 'rera' then 'RERA' else 'Projects' end) = any (c.products)
     and (c.coverage = 'Pan India' or (pr.data->>'state') = any (c.states))
     and (coalesce(array_length(c.categories, 1), 0) = 0 or coalesce(array_length(c.categories, 1), 0) >= 4
          or coalesce(jsonb_array_length(pr.data->'cats'), 0) = 0
          or exists (select 1 from jsonb_array_elements_text(pr.data->'cats') pc, unnest(c.categories) cc where lower(pc) like '%' || lower(cc) || '%'));
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.assign_projects(uuid) from public, anon, authenticated;
grant execute on function public.assign_projects(uuid) to service_role;

-- Trial accounts must go through portal_query / portal_open_lead. Without this they could read the projects
-- table directly and get the contact details of leads they have not opened.
drop policy if exists "customer reads assigned projects" on public.projects;
create policy "customer reads assigned projects" on public.projects for select to authenticated using (published and exists (
  select 1 from public.assignments a join public.customers c on c.id = a.customer_id
   where a.project_id = projects.id and a.customer_id = (select auth.uid()) and c.type = 'Paid' and c.status = 'Active' and (c.end_date is null or c.end_date >= current_date)));

-- portal list: adds the Project Type filter, a 'Not given' cost band, and hides RERA details of unopened leads from trial accounts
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
  f_ind   text[] := coalesce(array(select jsonb_array_elements_text(coalesce(p->'industry','[]'))),'{}');
  f_cat   text[] := coalesce(array(select jsonb_array_elements_text(coalesce(p->'category','[]'))),'{}');
  f_src   text[] := coalesce(array(select jsonb_array_elements_text(coalesce(p->'source','[]'))),'{}');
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
    select pr.id, pr.s_state st, pr.s_city ct, pr.s_status ss, pr.s_upd upd, pr.s_cost cost, pr.s_cats cats, cb.cb, coalesce(pr.data->>'industry','') ind, lower(coalesce(pr.data->>'title','')) ttl,
      (q = '' or position(q in pr.s_hay) > 0) mq,
      (since is null or pr.s_upd = '' or pr.s_upd >= since) md,
      (cardinality(f_state)=0 or pr.s_state = any(f_state)) m_state,
      (cardinality(f_city)=0  or pr.s_city = any(f_city)) m_city,
      (cardinality(f_stat)=0  or pr.s_status = any(f_stat)) m_status,
      (cardinality(f_cost)=0  or cb.cb = any(f_cost)) m_cost,
      (cardinality(f_cat)=0   or pr.s_cats && f_cat) m_cat,
      (cardinality(f_ind)=0   or coalesce(pr.data->>'industry','') = any(f_ind)) m_ind0,
      (cardinality(f_src)=0   or (case when pr.data->>'src' = 'rera' then 'RERA' else 'Projects' end) = any(f_src)) m_src,
      (case when pr.data->>'src' = 'rera' then 'RERA' else 'Projects' end) src
    from assignments a
    join projects pr on pr.id = a.project_id
    cross join lateral (select case when pr.s_cost <= 0 then 'Not given' when pr.s_cost < 100 then 'Under ₹100 Cr' when pr.s_cost < 500 then '₹100 – 500 Cr'
                                    when pr.s_cost < 1000 then '₹500 – 1,000 Cr' else 'Above ₹1,000 Cr' end cb) cb
    where a.customer_id = uid and pr.published
  )
  , g as (select f.*, (m_ind0 and m_src) m_ind from f)
  select case when mode = 'facets' then
    jsonb_build_object(
      'source',  (select coalesce(jsonb_object_agg(src,n),'{}') from (select src, count(*) n from g where mq and md and m_state and m_city and m_status and m_cost and m_cat and m_ind0 group by src) x),
      'industry',(select coalesce(jsonb_object_agg(ind,n),'{}') from (select ind, count(*) n from g where mq and md and m_state and m_city and m_status and m_cost and m_cat and m_src and ind not in ('','-') group by ind) x),
      'state',   (select coalesce(jsonb_object_agg(st,n),'{}') from (select st, count(*) n from g where mq and md and m_city and m_status and m_cost and m_cat and m_ind and st not in ('','-') group by st) x),
      'city',    (select coalesce(jsonb_object_agg(ct,n),'{}') from (select ct, count(*) n from g where mq and md and m_state and m_status and m_cost and m_cat and m_ind and ct not in ('','-') group by ct) x),
      'status',  (select coalesce(jsonb_object_agg(ss,n),'{}') from (select ss, count(*) n from g where mq and md and m_state and m_city and m_cost and m_cat and m_ind and ss not in ('','-') group by ss) x),
      'cost',    (select coalesce(jsonb_object_agg(cb,n),'{}') from (select cb, count(*) n from g where mq and md and m_state and m_city and m_status and m_cat and m_ind group by cb) x),
      'category',(select coalesce(jsonb_object_agg(c,n),'{}') from (select c, count(*) n from g, unnest(cats) c where mq and md and m_state and m_city and m_status and m_cost and m_ind and c<>'' group by c) x),
      'total',   (select count(*) from g where mq and md and m_state and m_city and m_status and m_cost and m_cat and m_ind),
      'cost_sum',(select coalesce(sum(cost),0) from g where mq and md and m_state and m_city and m_status and m_cost and m_cat and m_ind),
      'month',   (select coalesce(jsonb_object_agg(mo,n),'{}') from (select left(upd,7) mo, count(*) n from g where mq and md and m_state and m_city and m_status and m_cost and m_cat and m_ind and upd is not null and upd <> '' group by 1) x),
      'cat_cost',(select coalesce(jsonb_object_agg(c,sm),'{}') from (select c, sum(cost) sm from g, unnest(cats) c where mq and md and m_state and m_city and m_status and m_cost and m_cat and m_ind and c<>'' group by c) x))
  else
    jsonb_build_object(
      'total', (select count(*) from g where mq and md and m_state and m_city and m_status and m_cost and m_cat and m_ind),
      'rows',  coalesce((select jsonb_agg(case when is_trial and lo.project_id is null
                      then (pr.data - 'contact' - 'contractor' - 'constr' - 'architect' - 'details' - 'place' - 'owner' - 'rera') || jsonb_build_object('id', pr.id, 'locked', true)
                      else pr.data || jsonb_build_object('id', pr.id, 'opened', lo.project_id is not null) end order by k.rn)
                 from (select id, row_number() over (order by
                         case when srt = 'hi' then cost end desc nulls last,
                         case when srt = 'lo' then cost end asc nulls last,
                         case when srt = 'old' then upd end asc nulls last,
                         case when srt = 'az' then ttl end asc nulls last,
                         case when srt not in ('hi','lo','old','az') then upd end desc nulls last, id) rn
                       from g where mq and md and m_state and m_city and m_status and m_cost and m_cat and m_ind
                       order by rn offset off limit lim) k
                 join projects pr on pr.id = k.id
                 left join lead_opens lo on lo.customer_id = uid and lo.project_id = pr.id), '[]'::jsonb))
  end into res from (select 1) one;
  return res || jsonb_build_object('trial', is_trial, 'open_used', used, 'open_limit', lim_open);
end $$;
revoke all on function public.portal_query(jsonb) from public, anon;
grant execute on function public.portal_query(jsonb) to authenticated;

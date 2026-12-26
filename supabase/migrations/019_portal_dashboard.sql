-- 019: customer dashboard. Totals and charts for the signed-in customer's own assigned projects.
-- Additive only: one new function. It returns counts, sums and project headlines (title, place, value);
-- no contact details. Promoter names are returned to paid accounts only, as trial accounts see them after opening a lead.
create or replace function public.portal_dashboard(p jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  c record;
  pick text := nullif(btrim(coalesce(p->>'state','')), '');
  today text := to_char(current_date, 'YYYY-MM-DD');
  d30 text := to_char(current_date - 30, 'YYYY-MM-DD');
  yr int := extract(year from current_date)::int;
  cap constant numeric := 100000;   -- a value above ₹1,00,000 Cr is a data entry mistake: left out of totals
  res jsonb;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select coverage, states, type into c from customers where id = uid and status = 'Active' and (end_date is null or end_date >= current_date);
  if not found then return jsonb_build_object('total', 0); end if;

  with a as materialized (
    select pr.id,
      case when pr.s_state in ('', '-') then '' else pr.s_state end st,
      case when pr.s_city in ('', '-') then '' else pr.s_city end ct,
      case when pr.s_status in ('', '-') then '' else pr.s_status end ss,
      case when pr.s_cost > 0 and pr.s_cost <= cap then pr.s_cost end v,
      case when pr.s_cost > cap then 1 else 0 end bad,
      case
        when 'Residential & Commercial' = any(pr.s_cats) or (pr.s_cats && array['Residential'] and pr.s_cats && array['Commercial']) then 'Residential + Commercial'
        when pr.s_cats && array['Industrial'] then 'Industrial'
        when pr.s_cats && array['Residential'] then 'Residential'
        when pr.s_cats && array['Commercial'] then 'Commercial'
        when pr.s_cats && array['Government'] then 'Government'
        else 'Not classified' end ty,
      left(coalesce(pr.data->>'added', ''), 10) added,
      left(coalesce(nullif(pr.data->'rera'->>'end', ''), pr.data->>'close', ''), 4) done,
      coalesce(pr.data->>'industry', '') ind,
      coalesce(pr.data->'rera'->>'promoter', '') promoter,
      coalesce(pr.data->>'title', '') title, coalesce(pr.data->>'code', '') code, pr.s_upd upd
    from assignments x join projects pr on pr.id = x.project_id
    where x.customer_id = uid and pr.published
  ),
  f as materialized (select * from a where pick is null or st = pick),
  g as (select count(distinct st) filter (where st <> '') < 2 as by_city from f),
  ar as (
    select case when g.by_city then f.ct else f.st end k, f.ty, count(*) n, coalesce(sum(f.v), 0) v
    from f, g group by 1, 2
  ),
  areas as (
    select k, sum(n) total, sum(v) value, jsonb_object_agg(ty, n) types from ar where k <> '' group by k order by sum(n) desc, k limit 100
  )
  select jsonb_build_object(
    'plan_states', (select coalesce(jsonb_agg(st order by st), '[]') from (select distinct st from a where st <> '' and (c.coverage = 'Pan India' or st = any(c.states))) z),
    'by_city', (select by_city from g),
    'total', (select count(*) from f),
    'added30', (select count(*) from f where added >= d30),
    'value', (select coalesce(round(sum(v)), 0) from f),
    'value_count', (select count(v) from f),
    'value_skipped', (select coalesce(sum(bad), 0) from f),
    'typical', (select round((percentile_cont(0.5) within group (order by v))::numeric, 2) from f where v is not null),
    'states', (select count(distinct st) from f where st <> ''),
    'cities', (select count(distinct (st, ct)) from f where ct <> ''),
    'area_missing', (select count(*) from f, g where (case when g.by_city then f.ct else f.st end) = ''),
    'areas', (select coalesce(jsonb_agg(jsonb_build_object('name', k, 'total', total, 'value', round(value), 'types', types) order by total desc, k), '[]') from areas),
    'types', (select coalesce(jsonb_object_agg(ty, jsonb_build_object('n', n, 'value', v)), '{}') from (select ty, count(*) n, coalesce(round(sum(v)), 0) v from f group by ty) z),
    'status', (select coalesce(jsonb_object_agg(ss, types), '{}') from (select ss, jsonb_object_agg(ty, n) types from (select ss, ty, count(*) n from f where ss <> '' group by 1, 2) y group by ss) z),
    'bands', (select coalesce(jsonb_object_agg(b, n), '{}') from (select case when v is null then 'Not given' when v < 10 then 'Under 10' when v < 50 then '10–50' when v < 100 then '50–100' when v < 500 then '100–500' when v < 1000 then '500–1,000' else '1,000+' end b, count(*) n from f group by 1) z),
    'months', (select coalesce(jsonb_object_agg(m, n), '{}') from (select left(added, 7) m, count(*) n from f where added >= to_char(date_trunc('month', current_date) - interval '11 months', 'YYYY-MM-DD') and added <= today group by 1) z),
    'completion', (select coalesce(jsonb_object_agg(y, n), '{}') from (select least(done::int, yr + 6) y, count(*) n from f where done ~ '^[0-9]{4}$' and done::int >= yr group by 1) z),
    'industries', (select coalesce(jsonb_agg(jsonb_build_array(ind, n) order by n desc, ind), '[]') from (select ind, count(*) n from f where ind not in ('', '-') group by ind order by count(*) desc, ind limit 10) z),
    'promoters', case when c.type = 'Paid' then (select coalesce(jsonb_agg(jsonb_build_array(promoter, n) order by n desc, promoter), '[]') from (select promoter, count(*) n from f where promoter not in ('', '-') group by promoter order by count(*) desc, promoter limit 8) z) else '[]'::jsonb end,
    'biggest', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'code', code, 'title', title, 'state', st, 'city', ct, 'type', ty, 'value', v) order by v desc, id), '[]') from (select * from f where v is not null order by v desc, id limit 8) z),
    'latest', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'code', code, 'title', title, 'state', st, 'city', ct, 'type', ty, 'value', v, 'added', added) order by added desc, upd desc, id), '[]') from (select * from f order by added desc, upd desc, id limit 8) z)
  ) into res;
  return res;
end $$;
revoke all on function public.portal_dashboard(jsonb) from public, anon;
grant execute on function public.portal_dashboard(jsonb) to authenticated;

-- 020: admin dashboard. Project totals and data checks for the admin (or a manager allowed to see the dashboard).
-- Additive only: one new function. No contact details are returned.
create or replace function public.admin_dashboard() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  cap constant numeric := 100000;   -- a value above ₹1,00,000 Cr is a data entry mistake: left out of totals
  res jsonb;
begin
  if not (coalesce((select public.is_admin()), false) or coalesce((select public.mgr_can('dashboard')), false)) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  with f as materialized (
    select id, published,
      case when s_state in ('', '-') then '' else s_state end st,
      case when s_city in ('', '-') then '' else s_city end ct,
      case when s_status in ('', '-') then '' else s_status end ss,
      case when s_cost > 0 and s_cost <= cap then s_cost end v,
      s_cost raw,
      case
        when 'Residential & Commercial' = any(s_cats) or (s_cats && array['Residential'] and s_cats && array['Commercial']) then 'Residential + Commercial'
        when s_cats && array['Industrial'] then 'Industrial'
        when s_cats && array['Residential'] then 'Residential'
        when s_cats && array['Commercial'] then 'Commercial'
        when s_cats && array['Government'] then 'Government'
        else 'Not classified' end ty,
      left(coalesce(data->>'added', ''), 10) added,
      case when data->>'src' = 'rera' then 'RERA' else 'Projects' end src,
      coalesce(data->>'industry', '') ind,
      coalesce(data->>'title', '') title, coalesce(data->>'code', '') code,
      (coalesce(data->>'contact', '') <> '' or coalesce(jsonb_array_length(case when jsonb_typeof(data->'rera'->'contacts') = 'array' then data->'rera'->'contacts' end), 0) > 0) has_contact
    from projects
  ),
  ar as (select st, ty, count(*) n, coalesce(sum(v), 0) v from f where st <> '' group by 1, 2)
  select jsonb_build_object(
    'total', (select count(*) from f),
    'hidden', (select count(*) from f where not published),
    'added30', (select count(*) from f where added >= to_char(current_date - 30, 'YYYY-MM-DD')),
    'value', (select coalesce(round(sum(v)), 0) from f),
    'areas', (select coalesce(jsonb_agg(jsonb_build_object('name', st, 'total', total, 'value', round(value), 'types', types) order by total desc, st), '[]')
              from (select st, sum(n) total, sum(v) value, jsonb_object_agg(ty, n) types from ar group by st) x),
    'types', (select coalesce(jsonb_object_agg(ty, n), '{}') from (select ty, count(*) n from f group by ty) z),
    'status', (select coalesce(jsonb_object_agg(ss, n), '{}') from (select ss, count(*) n from f where ss <> '' group by ss) z),
    'sources', (select coalesce(jsonb_object_agg(src, n), '{}') from (select src, count(*) n from f group by src) z),
    'bands', (select coalesce(jsonb_object_agg(b, n), '{}') from (select case when v is null then 'Not given' when v < 10 then 'Under 10' when v < 50 then '10–50' when v < 100 then '50–100' when v < 500 then '100–500' when v < 1000 then '500–1,000' else '1,000+' end b, count(*) n from f group by 1) z),
    'months', (select coalesce(jsonb_object_agg(m, n), '{}') from (select left(added, 7) m, count(*) n from f where added >= to_char(date_trunc('month', current_date) - interval '11 months', 'YYYY-MM-DD') group by 1) z),
    'industries', (select coalesce(jsonb_agg(jsonb_build_array(ind, n) order by n desc, ind), '[]') from (select ind, count(*) n from f where ind not in ('', '-') group by ind order by count(*) desc, ind limit 10) z),
    'missing', jsonb_build_object(
      'state', (select count(*) from f where st = ''),
      'city', (select count(*) from f where ct = ''),
      'value', (select count(*) from f where raw is null or raw <= 0),
      'contact', (select count(*) from f where not has_contact),
      'type', (select count(*) from f where ty = 'Not classified')),
    'wrong_count', (select count(*) from f where raw > cap),
    'wrong', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'code', code, 'title', title, 'value', raw) order by raw desc), '[]') from (select * from f where raw > cap order by raw desc limit 30) z)
  ) into res;
  return res;
end $$;
revoke all on function public.admin_dashboard() from public, anon;
grant execute on function public.admin_dashboard() to authenticated;

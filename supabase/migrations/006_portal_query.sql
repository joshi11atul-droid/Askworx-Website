-- Fast, paged project list for the customer portal.
-- The old portal downloaded every assigned project (up to ~9,000 rows, ~15 MB) before showing anything.
-- portal_query() filters, sorts and pages on the server and returns only what the screen needs:
--   mode 'rows'   : one chunk of projects (offset/limit, max 500) plus the total match count
--   mode 'facets' : counts per State / City / Status / Cost / Category for the filter panel
-- Runs as the signed-in customer (auth.uid()) and re-checks Active + not expired, exactly like the RLS policy.
create or replace function public.aw_cost(d jsonb) returns numeric
language sql immutable parallel safe as $$
  select case when d->>'cost' ~ '^[0-9]+(\.[0-9]+)?$' then (d->>'cost')::numeric else 0 end
$$;
create or replace function public.aw_cats(d jsonb) returns text[]
language sql immutable parallel safe as $$
  select case
    when jsonb_typeof(d->'cats')='array' and jsonb_array_length(d->'cats')>0 then array(select jsonb_array_elements_text(d->'cats'))
    when coalesce(d->>'category','')<>'' then array[d->>'category']
    else '{}'::text[] end
$$;


-- Pre-computed, always-in-sync search columns (generated from the JSON, so the admin panel needs no change).
alter table public.projects
  add column if not exists s_state  text    generated always as (coalesce(data->>'state','')) stored,
  add column if not exists s_city   text    generated always as (coalesce(data->>'city','')) stored,
  add column if not exists s_status text    generated always as (coalesce(data->>'status','')) stored,
  add column if not exists s_upd    text    generated always as (coalesce(data->>'upd','')) stored,
  add column if not exists s_cost   numeric generated always as (public.aw_cost(data)) stored,
  add column if not exists s_cats   text[]  generated always as (public.aw_cats(data)) stored,
  add column if not exists s_hay    text    generated always as (lower(
      coalesce(data->>'title','')||' '||coalesce(data->>'code','')||' '||coalesce(data->>'product','')||' '||coalesce(data->>'contact','')||' '||
      coalesce(data->>'state','')||' '||coalesce(data->>'city','')||' '||coalesce(data->>'industry',''))) stored;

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
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if not exists (select 1 from customers c where c.id = uid and c.status = 'Active' and (c.end_date is null or c.end_date >= current_date)) then
    return jsonb_build_object('total',0,'rows','[]'::jsonb);
  end if;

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
      'total',   (select count(*) from f where mq and md and m_state and m_city and m_status and m_cost and m_cat))
  else
    jsonb_build_object(
      'total', (select count(*) from f where mq and md and m_state and m_city and m_status and m_cost and m_cat),
      'rows',  coalesce((select jsonb_agg(pr.data || jsonb_build_object('id', pr.id) order by k.rn)
                 from (select id, row_number() over (order by
                         case when srt = 'hi' then cost end desc nulls last,
                         case when srt = 'lo' then cost end asc nulls last,
                         case when srt not in ('hi','lo') then upd end desc nulls last, id) rn
                       from f where mq and md and m_state and m_city and m_status and m_cost and m_cat
                       order by rn offset off limit lim) k
                 join projects pr on pr.id = k.id), '[]'::jsonb))
  end into res from (select 1) one;
  return res;
end $$;
revoke all on function public.portal_query(jsonb) from public, anon;
grant execute on function public.portal_query(jsonb) to authenticated;

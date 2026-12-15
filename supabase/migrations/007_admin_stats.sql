-- Small, fast numbers for the admin dashboard so it does not have to download every project first.
create or replace function public.admin_stats() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not (select public.is_admin()) then raise exception 'admins only' using errcode = '42501'; end if;
  return jsonb_build_object(
    'projects',    (select count(*) from projects),
    'published',   (select count(*) from projects where published),
    'overdue',     (select count(*) from projects where s_status <> 'Completed' and coalesce(data->>'close','') <> '' and (data->>'close') < to_char(current_date,'YYYY-MM-DD')),
    'status',      (select coalesce(jsonb_object_agg(s,n),'{}'::jsonb) from (select s_status s, count(*) n from projects group by 1) x),
    'assignments', (select count(*) from assignments),
    'perCustomer', (select coalesce(jsonb_object_agg(customer_id,n),'{}'::jsonb) from (select customer_id, count(*) n from assignments group by 1) x),
    'recent',      (select coalesce(jsonb_agg(r),'[]'::jsonb) from (
                      select id, data->>'title' title, s_status status,
                             case when data->>'progress' ~ '^[0-9]+$' then (data->>'progress')::int else 0 end progress, s_upd upd
                      from projects order by s_upd desc nulls last, id limit 8) r)
  );
end $$;
revoke all on function public.admin_stats() from public, anon;
grant execute on function public.admin_stats() to authenticated;

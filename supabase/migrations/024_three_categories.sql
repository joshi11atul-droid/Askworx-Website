-- 024: only three categories (Industrial, Residential, Commercial) and one standard Industry list.
-- Residential + Commercial -> Residential. Government, or no category -> Industrial. Applies to stored rows and later imports.
create or replace function public.aw_industry(v text) returns text
language sql immutable set search_path = '' as $$
  with part as (  -- a project listing several industries keeps the most detailed one (first on a tie)
    select btrim(p) p from unnest(string_to_array(replace(coalesce(v, ''), '>', '›'), ';')) with ordinality u(p, n)
    where btrim(p) not in ('', '-') order by length(p) - length(replace(p, '›', '')) desc, n limit 1)
  select coalesce((select case when p in ('Automobile & Auto Parts', 'IT, Data Centre & Electronics', 'Engineering & Electrical Equipment', 'Renewable Energy', 'Oil & Gas', 'Mining & Minerals', 'Distillery & Alcohol', 'Pharma & Healthcare', 'Food, Sugar & Beverages', 'Fertiliser & Agrochemicals', 'Waste Management & Recycling', 'Chemicals & Petrochemicals', 'Cement & Building Materials', 'Iron, Steel & Metals', 'Textiles & Leather', 'Paper, Packaging & Plastics', 'Power & Energy', 'Railway & Metro', 'Ports, Airports & Logistics', 'Roads & Bridges', 'Water & Irrigation', 'Construction & Real Estate', 'Education, Research & Defence', 'Other Infrastructure', 'Other Manufacturing', 'Other') then p else coalesce(
    (select r.name from (values
      (0, 'automobile|auto ancillar|tyres', 'Automobile & Auto Parts'),
      (1, 'electronic products|i-c-t|data centre|telecom', 'IT, Data Centre & Electronics'),
      (2, 'engineering|elevator', 'Engineering & Electrical Equipment'),
      (3, 'solar|wind|hydel|bagasse|bio-mass|bio gas|non-conventional', 'Renewable Energy'),
      (4, 'oil & gas|refinery|lpg', 'Oil & Gas'),
      (5, 'mining|quary|quarry', 'Mining & Minerals'),
      (6, 'distil', 'Distillery & Alcohol'),
      (7, 'drugs|pharma|healthcare|hospital|medical', 'Pharma & Healthcare'),
      (8, 'food|sugar|beverage|animal feed', 'Food, Sugar & Beverages'),
      (9, 'fertili|agro|herbi|pesticide|seed|agricultur', 'Fertiliser & Agrochemicals'),
      (10, 'solid waste', 'Waste Management & Recycling'),
      (11, 'chemical|dyes', 'Chemicals & Petrochemicals'),
      (12, 'cement|ceramic|building material|plywood|glass|bathroom', 'Cement & Building Materials'),
      (13, 'metal|iron|steel|alloy|alumin|copper', 'Iron, Steel & Metals'),
      (14, 'textile|textyle|leather|garment', 'Textiles & Leather'),
      (15, 'paper|packag|plastic|rubber', 'Paper, Packaging & Plastics'),
      (16, 'electricity|energy|storage|transmission|power', 'Power & Energy'),
      (17, 'rail|metro', 'Railway & Metro'),
      (18, 'airport|port|freezone|warehouse|water transport', 'Ports, Airports & Logistics'),
      (19, 'road|bridge|rope', 'Roads & Bridges'),
      (20, 'water|irrigation', 'Water & Irrigation'),
      (21, 'construction|apartment|township|building', 'Construction & Real Estate'),
      (22, 'social|education|defence|science|r&d|lab', 'Education, Research & Defence'),
      (23, 'infrastructure', 'Other Infrastructure'),
      (24, 'manufacturing|process|retail|furniture', 'Other Manufacturing')
    ) r(ord, pat, name) where lower(part.p) ~ r.pat order by r.ord limit 1), 'Other') end from part), '')
$$;
create or replace function public.projects_merge_types() returns trigger
language plpgsql set search_path = '' as $$
declare old_cats jsonb; cats jsonb; txt text; rc boolean; cat text;
begin
  old_cats := case when jsonb_typeof(new.data->'cats') = 'array' and jsonb_array_length(new.data->'cats') > 0 then new.data->'cats'
    when coalesce(new.data->>'category', '') <> '' then jsonb_build_array(new.data->>'category') else '[]'::jsonb end;
  txt := coalesce(new.data->>'category', '') || ' ' || old_cats::text;
  rc := txt ~* 'resid|mixed' and txt ~* 'commer|mixed';
  select coalesce(jsonb_agg(c order by n), '[]') into cats from (
    select c, min(n) n from (
      select case when (rc and t.c ~* 'resid|commer|mixed') or t.c ~* 'resid' then 'Residential'
        when t.c ~* 'gov|industr' then 'Industrial' when t.c ~* 'commer' then 'Commercial' else 'Industrial' end c, t.n
      from jsonb_array_elements_text(old_cats) with ordinality t(c, n)) a
    group by c) b;
  if cats = '[]'::jsonb then cats := '["Industrial"]'; end if;
  select string_agg(c, ', ') into cat from jsonb_array_elements_text(cats) c;
  new.data := new.data || jsonb_build_object('category', cat, 'cats', cats);
  if coalesce(new.data->>'src', '') <> 'rera' and cats ? 'Industrial' and coalesce(new.data->>'industry', '') <> '' then
    new.data := jsonb_set(new.data, '{industry}', to_jsonb(public.aw_industry(new.data->>'industry')));
  end if;
  return new;
end $$;

-- keep the old values so this can be undone
create table if not exists public.projects_types_before_024 as
  select id, data->'category' category, data->'cats' cats, data->'industry' industry from public.projects;
alter table public.projects_types_before_024 enable row level security;
revoke all on public.projects_types_before_024 from anon, authenticated;
create table if not exists public.customers_categories_before_024 as select id, categories from public.customers;
alter table public.customers_categories_before_024 enable row level security;
revoke all on public.customers_categories_before_024 from anon, authenticated;

drop trigger if exists projects_merge_types on public.projects;
create trigger projects_merge_types before insert or update on public.projects
  for each row execute function public.projects_merge_types();
update public.projects set data = data
 where coalesce(data->>'category', '') not in ('Industrial', 'Residential', 'Commercial')
    or data->'cats' is distinct from jsonb_build_array(data->>'category')
    or (coalesce(data->>'src', '') <> 'rera' and data->>'category' = 'Industrial'
        and coalesce(data->>'industry', '') is distinct from public.aw_industry(data->>'industry'));

-- customers: Government is no longer a choice; keep the one affected customer's Residential + Commercial leads
update public.customers set categories = categories || array['Residential']
 where status = 'Active' and type = 'Paid' and 'Commercial' = any(categories) and not ('Residential' = any(categories));
update public.customers set categories = case when array_remove(categories, 'Government') = '{}' and 'Government' = any(categories)
   then array['Industrial'] else array_remove(categories, 'Government') end
 where 'Government' = any(categories);

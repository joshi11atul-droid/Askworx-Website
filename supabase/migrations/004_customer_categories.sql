-- Customer project categories (Industrial, Residential, Commercial, Government).
-- Already applied to the live project. Empty array = all categories (keeps older accounts unchanged).
alter table public.customers add column if not exists categories text[] not null default '{}';
comment on column public.customers.categories is 'Project categories the customer subscribed to: Industrial, Residential, Commercial, Government. Empty = all categories.';

-- 3 Year and 5 Year plan prices. Empty = that duration is not shown to customers.
alter table public.plans add column if not exists price_3y integer, add column if not exists price_5y integer;

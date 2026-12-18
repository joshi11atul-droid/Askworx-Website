-- Invoice numbers and "invoice emailed" marker for paid online orders
create sequence if not exists public.invoice_seq;
alter table public.orders add column if not exists invoice_no text;
alter table public.orders add column if not exists invoice_sent_at timestamptz;
create unique index if not exists orders_invoice_no_key on public.orders(invoice_no) where invoice_no is not null;

-- AW/2026-27/0001 : Indian financial year (April to March), running number
create or replace function public.next_invoice_no() returns text
language plpgsql security definer set search_path = public as $$
declare d date := (now() at time zone 'Asia/Kolkata')::date;
        fy int := case when extract(month from d) >= 4 then extract(year from d)::int else extract(year from d)::int - 1 end;
begin
  return 'AW/' || fy || '-' || right((fy + 1)::text, 2) || '/' || lpad(nextval('public.invoice_seq')::text, 4, '0');
end $$;
revoke all on function public.next_invoice_no() from public, anon, authenticated;
grant execute on function public.next_invoice_no() to service_role;

-- 6-digit customer passwords: server-side secret and a lock after wrong tries.
-- Only the edge functions (service role) can read or change these.
create table if not exists public.app_secrets (name text primary key, value text not null);
create table if not exists public.login_attempts (key text primary key, fails int not null default 0, first_at timestamptz not null default now(), locked_until timestamptz);
alter table public.app_secrets enable row level security;
alter table public.login_attempts enable row level security;
revoke all on public.app_secrets, public.login_attempts from anon, authenticated;

-- a random secret, made once; never change it, or every 6-digit password stops working
insert into public.app_secrets (name, value)
values ('pin_pepper', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
on conflict (name) do nothing;

-- counts one try BEFORE the password is checked, so tries sent side by side cannot slip through.
-- false = locked. p_max tries inside p_minutes lock the key for p_minutes.
create or replace function public.login_try(p_key text, p_max int, p_minutes int) returns boolean
language plpgsql security definer set search_path = public as $$
declare r public.login_attempts;
begin
  insert into login_attempts (key) values (p_key) on conflict (key) do nothing;
  select * into r from login_attempts where key = p_key for update;
  if r.locked_until > now() then return false; end if;
  if r.locked_until is not null or r.first_at < now() - make_interval(mins => p_minutes) then
    r.fails := 0; r.first_at := now();
  end if;
  r.fails := r.fails + 1;
  update login_attempts set fails = r.fails, first_at = r.first_at,
    locked_until = case when r.fails >= p_max then now() + make_interval(mins => p_minutes) end
  where key = p_key;
  return true;
end $$;
revoke all on function public.login_try(text, int, int) from public, anon, authenticated;
grant execute on function public.login_try(text, int, int) to service_role;

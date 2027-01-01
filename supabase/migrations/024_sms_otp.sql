-- Mobile OTP for the free trial. Every SMS is counted here before it is sent (hard daily lock).
create table if not exists public.sms_otp (
  id uuid primary key default gen_random_uuid(),
  phone text not null,
  ip text not null default '',
  session_info text,
  attempts int not null default 0,
  verified boolean not null default false,
  at timestamptz not null default now()
);
alter table public.sms_otp enable row level security;
revoke all on public.sms_otp from anon, authenticated;
grant all on public.sms_otp to service_role;
create index if not exists sms_otp_at on public.sms_otp (at);

-- Takes one of the SMS slots. Limits are for any 24 hours: 10 in total, 3 per mobile number, 4 per network.
-- The lock makes requests that arrive together wait their turn, so the total can never pass the limit.
create or replace function public.reserve_sms(p_phone text, p_ip text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; since timestamptz := now() - interval '24 hours';
begin
  perform pg_advisory_xact_lock(hashtext('askworx.reserve_sms'));
  delete from public.sms_otp where at < now() - interval '30 days' and not verified;
  if (select count(*) from public.sms_otp where at > since) >= 10 then return jsonb_build_object('why', 'day'); end if;
  if (select count(*) from public.sms_otp where at > since and phone = p_phone) >= 3 then return jsonb_build_object('why', 'phone'); end if;
  if (select count(*) from public.sms_otp where at > since and ip = p_ip) >= 4 then return jsonb_build_object('why', 'ip'); end if;
  insert into public.sms_otp (phone, ip) values (p_phone, p_ip) returning id into v_id;
  return jsonb_build_object('id', v_id);
end $$;
revoke all on function public.reserve_sms(text, text) from public, anon, authenticated;
grant execute on function public.reserve_sms(text, text) to service_role;

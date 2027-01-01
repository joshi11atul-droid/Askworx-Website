import { createClient } from 'npm:@supabase/supabase-js@2';
/* customer-login: customer sign-in and password reset, with a lock after wrong tries.
   A 6-digit password is never stored as typed: the login system holds a long value made from it and a server secret,
   so guessing the 6 digits only works through this function, where every try is counted. */
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const J = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });
const MAX_TRIES = 5, MINUTES = 15, MAX_PER_NETWORK = 30;
const WRONG = { error: 'Incorrect email or password.', code: 'invalid_credentials' };
const LOCKED = { error: 'Too many wrong tries. Please wait 15 minutes, or use “Forgot password?”.', code: 'locked' };
const DOWN = { error: 'We could not sign you in just now. Please try again.' };
const isPin = (p: string) => /^\d{6}$/.test(p);
async function pinSecret(admin: any, id: string, pin: string) {
  const { data } = await admin.from('app_secrets').select('value').eq('name', 'pin_pepper').single();
  if (!data?.value) throw new Error('pin_pepper is missing');
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(data.value), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(id + ':' + pin));
  return 'Aw1!' + Array.from(new Uint8Array(mac), (x) => x.toString(16).padStart(2, '0')).join('').slice(0, 40);
}
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return J({ error: 'POST only' }, 405);
  const url = Deno.env.get('SUPABASE_URL')!;
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  let b: Record<string, unknown> = {}; try { b = await req.json(); } catch { return J({ error: 'Invalid request.' }, 400); }

  /* the customer arrived from the emailed reset link and chose a new password */
  if (b.action === 'set_password') {
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
    const { data } = await admin.auth.getUser(token);
    const user = data?.user;
    if (!user) return J({ error: 'This reset session has expired.' }, 401);
    const pin = String(b.password ?? '');
    if (!isPin(pin)) return J({ error: 'Enter exactly 6 digits.' }, 400);
    const { data: c } = await admin.from('customers').select('id, email').eq('id', user.id).maybeSingle();
    if (!c) return J({ error: 'This is not a customer account.' }, 403);
    const { error } = await admin.auth.admin.updateUserById(c.id, { password: await pinSecret(admin, c.id, pin) });
    if (error) return J({ error: 'Could not save the password. Please try again.' }, 500);
    /* keep the admin's credentials page correct, and lift any lock */
    await admin.from('customer_credentials').upsert({ customer_id: c.id, password: pin });
    await admin.from('login_attempts').delete().eq('key', 'email:' + c.email.toLowerCase());
    return J({ ok: true });
  }

  const email = String(b.email ?? '').trim().toLowerCase().slice(0, 200), password = String(b.password ?? '').slice(0, 72);
  if (!email || !password) return J(WRONG, 400);
  const ip = (req.headers.get('x-forwarded-for') ?? 'unknown').split(',')[0].trim();
  for (const [key, max] of [['ip:' + ip, MAX_PER_NETWORK], ['email:' + email, MAX_TRIES]] as [string, number][]) {
    const { data, error } = await admin.rpc('login_try', { p_key: key, p_max: max, p_minutes: MINUTES });
    if (error) return J(DOWN, 500);
    if (!data) return J(LOCKED, 429);
  }
  /* only real customers reach the login system: made-up emails cannot use up its limits */
  const { data: c } = await admin.from('customers').select('id').eq('email', email).maybeSingle();
  if (!c) return J(WRONG, 400);
  const r = await fetch(url + '/auth/v1/token?grant_type=password', {
    method: 'POST',
    headers: { apikey: req.headers.get('apikey') ?? '', 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: isPin(password) ? await pinSecret(admin, c.id, password) : password }),
  });
  if (r.status === 400) return J(WRONG, 400);
  if (!r.ok) return J(DOWN, r.status === 429 ? 429 : 500);
  await admin.from('login_attempts').delete().eq('key', 'email:' + email);
  return J(await r.json());
});

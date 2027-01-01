import { createClient } from 'npm:@supabase/supabase-js@2';
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const J = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });
const CATS = ['Industrial', 'Residential', 'Commercial', 'Government'];
const cats = (v: unknown) => Array.isArray(v) ? v.filter((x) => CATS.includes(x as string)) : [];
const PAGES = ['dashboard', 'crm', 'create', 'demos', 'orders'];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
/* a 6-digit password is stored as a long value made from it and a server secret (see customer-login) */
const isPin = (p: string) => /^\d{6}$/.test(p);
async function pinSecret(admin: any, id: string, pin: string) {
  const { data } = await admin.from('app_secrets').select('value').eq('name', 'pin_pepper').single();
  if (!data?.value) throw new Error('pin_pepper is missing');
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(data.value), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(id + ':' + pin));
  return 'Aw1!' + Array.from(new Uint8Array(mac), (x) => x.toString(16).padStart(2, '0')).join('').slice(0, 40);
}
const tempPw = () => 'Aw1!' + crypto.randomUUID();
/* creates the login; the long value needs the new account's id, so it is set right after */
async function createPinUser(admin: any, email: string, pin: string) {
  const r = await admin.auth.admin.createUser({ email, password: tempPw(), email_confirm: true });
  if (r.error || !r.data?.user) return r;
  const u = await admin.auth.admin.updateUserById(r.data.user.id, { password: await pinSecret(admin, r.data.user.id, pin) });
  if (u.error) { await admin.auth.admin.deleteUser(r.data.user.id); return { data: { user: null }, error: u.error }; }
  return r;
}
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const url = Deno.env.get('SUPABASE_URL')!;
  const caller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
  const { data: { user } } = await caller.auth.getUser();
  const role = user?.app_metadata?.role;
  if (role !== 'admin' && role !== 'manager') return J({ error: 'Not allowed' }, 403);
  const admin = createClient(url, Deno.env.get('SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const b = await req.json();
  const action = b.action;

  /* the manager may only create and edit customers, and only while the admin has ticked Create User */
  if (role === 'manager') {
    if (!['create', 'update', 'resetmail'].includes(action)) return J({ error: 'Admins only' }, 403);
    const { data: acc } = await admin.from('manager_access').select('pages,user_id').eq('id', 1).maybeSingle();
    if (!acc || acc.user_id !== user!.id || !acc.pages?.create) return J({ error: 'Your access to Create User has been switched off.' }, 403);
    if (action === 'update') {
      const { data: ex } = await admin.from('customers').select('id').eq('id', b.id).maybeSingle();
      if (!ex) return J({ error: 'Customer not found' }, 404);
    }
  }

  if (action === 'create') {
    const email = String(b.email || '').trim().toLowerCase();
    if (!email || !b.password) return J({ error: 'email and password required' }, 400);
    const pw = String(b.password);
    const { data, error } = isPin(pw) ? await createPinUser(admin, email, pw) : await admin.auth.admin.createUser({ email, password: pw, email_confirm: true });
    if (error) return J({ error: error.message }, 400);
    const id = data.user.id;
    const c = b.customer || {};
    const { error: e2 } = await admin.from('customers').upsert({ id, email, company: c.company, contact: c.contact, phone: c.phone, email2: c.email2, duration: c.duration, coverage: c.coverage, states: c.states ?? [], categories: cats(c.categories), type: c.type, status: c.status ?? 'Active', start_date: c.start || null, end_date: c.end || null, notes: c.notes });
    if (e2) { await admin.auth.admin.deleteUser(id); return J({ error: e2.message }, 400); }
    /* demo / trial from the CRM: store the password for the credentials page and give the account its projects straight away */
    await admin.from('customer_credentials').upsert({ customer_id: id, password: b.password });
    try { await admin.rpc('assign_projects', { p_customer: id }); } catch (_) { /* assigned later by the admin panel */ }
    return J({ id });
  }
  if (action === 'update') {
    const c = b.customer || {};
    const upd: Record<string, unknown> = {};
    if (b.email) upd.email = String(b.email).trim().toLowerCase();
    if (b.password) upd.password = isPin(String(b.password)) ? await pinSecret(admin, b.id, String(b.password)) : b.password;
    if (Object.keys(upd).length) { const { error } = await admin.auth.admin.updateUserById(b.id, upd); if (error) return J({ error: error.message }, 400); }
    const { error } = await admin.from('customers').update({ email: upd.email, company: c.company, contact: c.contact, phone: c.phone, email2: c.email2, duration: c.duration, coverage: c.coverage, states: c.states ?? [], categories: cats(c.categories), type: c.type, status: c.status, start_date: c.start || null, end_date: c.end || null, notes: c.notes }).eq('id', b.id);
    if (error) return J({ error: error.message }, 400);
    /* saving the customer also lifts a lock from wrong password tries */
    if (upd.email) await admin.from('login_attempts').delete().eq('key', 'email:' + upd.email);
    return J({ ok: true });
  }
  if (action === 'resetmail') {
    const { error } = await caller.auth.resetPasswordForEmail(String(b.email), { redirectTo: b.redirectTo });
    return error ? J({ error: error.message }, 400) : J({ ok: true });
  }

  /* ---- admin only from here ---- */
  if (role !== 'admin') return J({ error: 'Admins only' }, 403);
  if (action === 'delete') {
    const { error } = await admin.auth.admin.deleteUser(b.id);
    return error ? J({ error: error.message }, 400) : J({ ok: true });
  }
  /* Settings > Manager: create the manager login, change his email / password / name, change what he may open */
  if (action === 'manager_set') {
    const { data: acc } = await admin.from('manager_access').select('*').eq('id', 1).maybeSingle();
    const email = String(b.email || '').trim().toLowerCase();
    const name = String(b.name || '').trim();
    const pw = b.password ? String(b.password) : '';
    if (!EMAIL.test(email)) return J({ error: 'Enter a valid manager email address.' }, 400);
    if (pw && pw.length < 8) return J({ error: 'The manager password must have at least 8 characters.' }, 400);
    const pages: Record<string, boolean> = {};
    for (const p of PAGES) pages[p] = !!(b.pages && b.pages[p]);
    let uid = acc?.user_id as string | null;
    if (uid) {
      const { data: cur } = await admin.auth.admin.getUserById(uid);
      if (!cur?.user || cur.user.app_metadata?.role !== 'manager') uid = null; /* never touch an account that is not the manager */
    }
    if (!uid) {
      if (!pw) return J({ error: 'Set a password for the new manager login.' }, 400);
      const { data, error } = await admin.auth.admin.createUser({ email, password: pw, email_confirm: true, app_metadata: { role: 'manager' }, user_metadata: { name } });
      if (error) return J({ error: /already|registered|exists/i.test(error.message) ? 'That email already has an account. Use a different email for the manager.' : error.message }, 400);
      uid = data.user.id;
    } else {
      const upd: Record<string, unknown> = { email, user_metadata: { name }, email_confirm: true };
      if (pw) upd.password = pw;
      const { error } = await admin.auth.admin.updateUserById(uid, upd);
      if (error) return J({ error: /already|registered|exists/i.test(error.message) ? 'That email already has an account. Use a different email for the manager.' : error.message }, 400);
      if (pw) await admin.auth.admin.signOut(uid, 'global').catch(() => {});
    }
    const { error: e3 } = await admin.from('manager_access').upsert({ id: 1, name, email, user_id: uid, pages, updated_at: new Date().toISOString() });
    if (e3) return J({ error: e3.message }, 400);
    /* keep the password so the admin can see it again in Settings > Manager (admin-only table) */
    if (pw) await admin.from('manager_credentials').upsert({ id: 1, password: pw, updated_at: new Date().toISOString() });
    return J({ ok: true, created: !acc?.user_id });
  }
  if (action === 'manager_remove') {
    const { data: acc } = await admin.from('manager_access').select('user_id').eq('id', 1).maybeSingle();
    if (acc?.user_id) {
      const { data: cur } = await admin.auth.admin.getUserById(acc.user_id);
      if (cur?.user?.app_metadata?.role === 'manager') await admin.auth.admin.deleteUser(acc.user_id);
    }
    await admin.from('manager_credentials').delete().eq('id', 1);
    await admin.from('manager_access').update({ user_id: null, email: null, name: null, updated_at: new Date().toISOString() }).eq('id', 1);
    return J({ ok: true });
  }
  return J({ error: 'Unknown action' }, 400);
});

import { createClient } from 'npm:@supabase/supabase-js@2';
/* public-checkout: online subscription (Razorpay) and 3-day trial sign-up.
   Secrets needed for payments: RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET (and RAZORPAY_WEBHOOK_SECRET for the webhook).
   Prices always come from the `plans` table, never from the browser. */
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-razorpay-signature', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const J = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });
const STATES: string[] = ["Andhra Pradesh","Arunachal Pradesh","Assam","Bihar","Chhattisgarh","Goa","Gujarat","Haryana","Himachal Pradesh","Jharkhand","Karnataka","Kerala","Madhya Pradesh","Maharashtra","Manipur","Meghalaya","Mizoram","Nagaland","Odisha","Punjab","Rajasthan","Sikkim","Tamil Nadu","Telangana","Tripura","Uttar Pradesh","Uttarakhand","West Bengal","Andaman and Nicobar Islands","Chandigarh","Dadra and Nagar Haveli and Daman and Diu","Delhi","Jammu and Kashmir","Ladakh","Lakshadweep","Puducherry"];
const CATS = ['Industrial', 'Residential', 'Commercial', 'Government'];
const PLAN_ID: Record<string, string> = { 'State': 'state', 'Multi-State': 'multi-state', 'Pan India': 'india' };
const DUR: Record<string, { col: string; months: number }> = { '6 Months': { col: 'price_6m', months: 6 }, '1 Year': { col: 'price_1y', months: 12 }, '2 Years': { col: 'price_2y', months: 24 }, '3 Years': { col: 'price_3y', months: 36 }, '5 Years': { col: 'price_5y', months: 60 } };
const TRIAL_DAYS = 3;
const GST = 18; // percent, added on top of the plan price
const taxOf = (base: number) => Math.round(base * GST) / 100;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const clean = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
const istToday = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
const addDays = (d: string, n: number) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const addMonths = (d: string, n: number) => { const x = new Date(d + 'T00:00:00Z'), day = x.getUTCDate(); x.setUTCDate(1); x.setUTCMonth(x.getUTCMonth() + n); const last = new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate(); x.setUTCDate(Math.min(day, last)); return x.toISOString().slice(0, 10); };
const genPw = (): string =>{const a=new Uint32Array(1);let p;do{crypto.getRandomValues(a);p=String(a[0]%1000000).padStart(6,'0')}while(/^(\d)\1{5}$/.test(p)||p==='123456'||p==='654321');return p};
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
const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');
async function hmac(secret: string, msg: string) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return hex(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(msg))); }
const same = (a: string, b: string) => { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; };

type Buyer = { company: string; first_name: string; last_name: string; phone: string; email: string; email2: string; coverage: string; states: string[]; categories: string[]; duration: string; start: string; remark: string };
function buyer(b: Record<string, unknown>, paid: boolean): Buyer | { error: string } {
  const o: Buyer = { company: clean(b.company, 200), first_name: clean(b.first_name, 100), last_name: clean(b.last_name, 100), phone: clean(b.phone, 20), email: clean(b.email, 200).toLowerCase(), email2: clean(b.email2, 200).toLowerCase(), coverage: clean(b.coverage, 20), states: Array.isArray(b.states) ? [...new Set((b.states as unknown[]).map((x) => clean(x, 40)))] : [], categories: Array.isArray(b.categories) ? [...new Set((b.categories as unknown[]).map((x) => clean(x, 20)))] : [], duration: clean(b.duration, 12), start: clean(b.start, 10), remark: clean(b.remark, 1000) };
  if (!o.company) return { error: 'Enter the company name.' };
  if (!o.first_name || !o.last_name) return { error: 'Enter your first and last name.' };
  if (!/^\+?\d{10,15}$/.test(o.phone.replace(/[\s()-]/g, ''))) return { error: 'Enter a valid phone number with 10 to 15 digits.' };
  if (!EMAIL.test(o.email)) return { error: 'Enter a valid email address.' };
  if (o.email2 && !EMAIL.test(o.email2)) return { error: 'The secondary email is not valid.' };
  if (!PLAN_ID[o.coverage]) return { error: 'Choose a plan: State, Multi-State or Pan India.' };
  if (o.states.some((s) => !STATES.includes(s))) return { error: 'One of the selected states is not valid.' };
  if (o.coverage === 'State' && o.states.length !== 1) return { error: 'Select one state.' };
  if (o.coverage === 'Multi-State' && o.states.length < 2) return { error: 'Select at least two states for Multi-State.' };
  if (o.coverage === 'Multi-State' && o.states.length > 5) return { error: 'Multi-State allows up to 5 states. For more, choose Pan India.' };
  if (o.coverage === 'Pan India') o.states = [];
  if (!o.categories.length || o.categories.some((c) => !CATS.includes(c))) return { error: 'Select at least one category.' };
  if (paid) {
    if (!DUR[o.duration]) return { error: 'Choose a duration.' };
    const t = istToday();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(o.start)) o.start = t;
    if (o.start < t || o.start > addDays(t, 90)) return { error: 'The start date must be within the next 90 days.' };
  }
  return o;
}
/* ---- mobile OTP for the free trial (Firebase phone sign-in). Switched on only when the FIREBASE_API_KEY secret exists.
   The key stays on the server, so every SMS has to pass reserve_sms (10 in any 24 hours). ---- */
const FB_KEY = Deno.env.get('FIREBASE_API_KEY') ?? '';
const OTP_ON = !!FB_KEY;
const indian = (p: string) => /^(?:\+91|91|0)?([6-9]\d{9})$/.exec(p.replace(/[\s()-]/g, ''))?.[1] ?? '';
const OTP_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
async function otpSign(phone: string, exp: number) { return exp + '.' + await hmac(OTP_KEY, 'otp|' + indian(phone) + '|' + exp); }
async function otpValid(phone: string, tok: string) { const [e] = String(tok).split('.'); const exp = Number(e); if (!indian(phone) || !exp || exp < Date.now()) return false; return same(await otpSign(phone, exp), String(tok)); }
async function firebase(path: string, body?: Record<string, string>) {
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/${path}?key=${FB_KEY}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) console.error('Firebase ' + path + ' failed:', r.status, String(j?.error?.message ?? '').slice(0, 200));
  return { ok: r.ok, status: r.status, j };
}
const CALL = ' Please call us on +91 82692 94031 and we will start your trial.';
const SMS_LIMIT: Record<string, string> = { day: 'We cannot send any more codes today.' + CALL, phone: 'A code was already sent to this number 3 times today.' + CALL, ip: 'Too many codes were requested from this network today.' + CALL };
const person = (o: { first_name: string; last_name: string }) => (o.first_name + ' ' + o.last_name).trim();

/* ---- invoice / "payment received" email (sent from the askworx.com mailbox over SMTP; needs SMTP_HOST, SMTP_USER, SMTP_PASS secrets) ---- */
const SELLER = { name: Deno.env.get('SELLER_NAME') ?? 'Askworx', gstin: Deno.env.get('SELLER_GSTIN') ?? '', addr: '101, Ashray-10, New Ranip, Ahmedabad - 382480, Gujarat, India', email: 'contact@askworx.com', phone: '+91 82692 94031', web: 'www.askworx.com' };
const esc = (v: unknown) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
const money = (n: unknown) => 'Rs ' + Number(n ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nice = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
function receiptContent(o: any, inv: string, existing: boolean, paymentId: string, end: string) {
  const covers = (o.coverage === 'Pan India' ? 'Pan India' : o.coverage + (o.states?.length ? ' (' + o.states.join(', ') + ')' : '')) + ' - ' + (o.categories ?? []).join(', ');
  const desc = 'Askworx upcoming project leads subscription - ' + covers + ' - ' + o.duration + ' (' + nice(o.start_date) + ' to ' + nice(end) + ')';
  const login = existing ? 'Your existing login continues to work, and the new period has been added to your account.' : 'Your login ID is <b>' + esc(o.email) + '</b>. Your password was shown on the screen right after payment. If you did not save it, reply to this email or call us and we will send it again.';
  const today = nice(istToday());
  const row = (a: string, b: string, bold = false) => '<tr><td style="padding:6px 0;color:#555">' + a + '</td><td style="padding:6px 0;text-align:right;' + (bold ? 'font-weight:700;font-size:16px;color:#2d2457' : '') + '">' + b + '</td></tr>';
  const html = '<div style="font-family:Arial,Helvetica,sans-serif;background:#f6f3ec;padding:20px"><div style="max-width:620px;margin:auto;background:#fff;border-radius:12px;overflow:hidden;border:1px solid #e6dfd0">'
    + '<div style="background:#2d2457;color:#fff;padding:18px 24px"><div style="font-size:22px;font-weight:700">Payment received</div><div style="opacity:.85;font-size:13px">Thank you for subscribing to Askworx</div></div>'
    + '<div style="padding:22px 24px;color:#222;font-size:14px;line-height:1.5">'
    + '<p style="margin-top:0">Dear ' + esc(o.contact || o.company) + ',</p><p>We have received your payment. Your subscription is now active. ' + login + '</p>'
    + '<table style="width:100%;border-collapse:collapse;margin:14px 0"><tr><td style="vertical-align:top;width:50%"><b>Invoice</b><br>No: ' + esc(inv) + '<br>Date: ' + today + '</td><td style="vertical-align:top"><b>Billed to</b><br>' + esc(o.company) + '<br>' + esc(o.contact) + '<br>' + esc(o.email) + '<br>' + esc(o.phone) + '</td></tr></table>'
    + '<div style="border:1px solid #e6dfd0;border-radius:8px;padding:12px 14px;margin-bottom:10px">' + esc(desc) + '</div>'
    + '<table style="width:100%;border-collapse:collapse;border-top:1px solid #e6dfd0">' + row('Plan amount', money(o.base_amount)) + row('GST @ ' + (o.tax_rate ?? 18) + '%', money(o.tax_amount)) + row('Total paid', money(o.amount), true) + '</table>'
    + '<p style="color:#555;font-size:12px;margin-top:14px">Payment ID: ' + esc(paymentId) + '<br>Order ID: ' + esc(o.razorpay_order_id) + '<br>Paid securely through Razorpay.</p>'
    + '<p style="margin:18px 0"><a href="https://askworx.com/login.html" style="background:#ac7529;color:#fff;text-decoration:none;padding:10px 18px;border-radius:999px;font-weight:700">Log in to Askworx</a></p>'
    + '<hr style="border:none;border-top:1px solid #e6dfd0"><p style="font-size:12px;color:#555;margin-bottom:0"><b>' + esc(SELLER.name) + '</b>' + (SELLER.gstin ? ' | GSTIN: ' + esc(SELLER.gstin) : '') + '<br>' + esc(SELLER.addr) + '<br>' + SELLER.phone + ' | ' + SELLER.email + ' | ' + SELLER.web + '<br>Refunds and cancellations: https://askworx.com/refund-cancellation.html</p>'
    + '</div></div></div>';
  const text = 'Payment received - Askworx\n\nInvoice ' + inv + ' (' + today + ')\nBilled to: ' + o.company + '\n' + desc + '\n\nPlan amount: ' + money(o.base_amount) + '\nGST @ ' + (o.tax_rate ?? 18) + '%: ' + money(o.tax_amount) + '\nTotal paid: ' + money(o.amount) + '\n\nPayment ID: ' + paymentId + '\nLogin: https://askworx.com/login.html (ID: ' + o.email + ')\n\n' + SELLER.name + (SELLER.gstin ? ', GSTIN ' + SELLER.gstin : '') + '\n' + SELLER.addr + '\n' + SELLER.phone + ' | ' + SELLER.email;
  return { html, text };
}
async function sendReceipt(o: any, inv: string, existing: boolean, paymentId: string, end: string): Promise<boolean> {
  const host = Deno.env.get('SMTP_HOST') ?? '', user = Deno.env.get('SMTP_USER') ?? '', pass = Deno.env.get('SMTP_PASS') ?? '';
  if (!host || !user || !pass) { console.error('Receipt email skipped: SMTP_HOST / SMTP_USER / SMTP_PASS secrets are not set'); return false; }
  try {
    const { html, text } = receiptContent(o, inv, existing, paymentId, end);
    const { SMTPClient } = await import('https://deno.land/x/denomailer@1.6.0/mod.ts'); // loaded only when an email is sent, so a problem here can never stop payments
    const client = new SMTPClient({ connection: { hostname: host, port: Number(Deno.env.get('SMTP_PORT') ?? '465'), tls: (Deno.env.get('SMTP_PORT') ?? '465') !== '587', auth: { username: user, password: pass } } });
    const to = [String(o.email)]; if (o.email2) to.push(String(o.email2));
    await client.send({ from: SELLER.name + ' <' + (Deno.env.get('SMTP_FROM') ?? user) + '>', to, bcc: Deno.env.get('SMTP_BCC') ?? user, replyTo: SELLER.email, subject: 'Payment received - Askworx invoice ' + inv, content: text, html });
    await client.close();
    return true;
  } catch (e) { console.error('Receipt email failed:', String((e as Error).message ?? e).slice(0, 300)); return false; }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return J({ error: 'POST only' }, 405);
  const url = Deno.env.get('SUPABASE_URL')!;
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const KEY = Deno.env.get('RAZORPAY_KEY_ID') ?? '', SECRET = Deno.env.get('RAZORPAY_KEY_SECRET') ?? '', WH = Deno.env.get('RAZORPAY_WEBHOOK_SECRET') ?? '';
  const raw = await req.text();

  /* ---- Razorpay webhook: fulfils the order even if the customer closed the browser ---- */
  const sig = req.headers.get('x-razorpay-signature');
  if (sig) {
    if (!WH || !same(await hmac(WH, raw), sig)) return J({ error: 'bad signature' }, 400);
    let ev: any = {}; try { ev = JSON.parse(raw); } catch { return J({ error: 'bad json' }, 400); }
    const pay = ev?.payload?.payment?.entity;
    if ((ev.event === 'payment.captured' || ev.event === 'order.paid') && (pay?.order_id || ev?.payload?.order?.entity?.id)) {
      const r = await fulfil(admin, pay?.order_id ?? ev.payload.order.entity.id, pay?.id ?? '');
      if ('error' in r) return J(r, 500);
    }
    return J({ ok: true });
  }

  let b: Record<string, unknown> = {}; try { b = JSON.parse(raw || '{}'); } catch { return J({ error: 'Invalid request.' }, 400); }
  const action = b.action;

  /* OTP becomes compulsory only after one real code has been verified, so an unfinished Google setup cannot stop free trials */
  const otpArmed = async () => { if (!OTP_ON) return false; const { count, error } = await admin.from('sms_otp').select('id', { count: 'exact', head: true }).eq('verified', true); return !error && (count ?? 0) > 0; };
  if (action === 'otp_status') return J({ available: OTP_ON, required: await otpArmed() });
  if (action === 'otp_start' || action === 'send_otp') {
    if (!OTP_ON) return J({ error: 'Phone verification is not switched on.' }, 503);
    const ph = indian(clean(b.phone, 20)); if (!ph) return J({ error: 'Enter a 10 digit Indian mobile number.' }, 400);
    /* checked first, so that no SMS is spent on someone who cannot take a trial */
    const email = clean(b.email, 200).toLowerCase();
    if (email) { const { data: ex } = await admin.from('customers').select('id').eq('email', email).maybeSingle(); if (ex) return J({ error: 'This email already has an Askworx account. Please log in, or contact us if you forgot the password.' }, 409); }
    const { data: taken } = await admin.rpc('phone_taken', { p: ph });
    if (taken) return J({ error: 'A trial or account already exists for this phone number. Please contact us.' }, 409);
    if (action === 'otp_start') {
      const r = await firebase('recaptchaParams');
      return r.ok && r.j.recaptchaSiteKey ? J({ site_key: r.j.recaptchaSiteKey }) : J({ error: 'We could not start phone verification.' + CALL }, 502);
    }
    const captcha = String(b.captcha ?? '').slice(0, 4000); if (!captcha) return J({ error: 'Please tick "I am not a robot".' }, 400);
    const ip = (req.headers.get('x-forwarded-for') ?? 'unknown').split(',')[0].trim();
    const { data: slot, error: se } = await admin.rpc('reserve_sms', { p_phone: ph, p_ip: ip });
    if (se || !slot) { console.error('reserve_sms failed:', se?.message); return J({ error: 'We could not send the OTP. Please try again.' }, 500); }
    if (!slot.id) return J({ error: SMS_LIMIT[slot.why] ?? SMS_LIMIT.day }, 429);
    const r = await firebase('accounts:sendVerificationCode', { phoneNumber: '+91' + ph, recaptchaToken: captcha });
    if (!r.ok || !r.j.sessionInfo) {
      if (r.status >= 400 && r.status < 500) await admin.from('sms_otp').delete().eq('id', slot.id); // Google refused, so no SMS went out
      return J({ error: 'We could not send the OTP. Please check the number and try again.' }, 502);
    }
    await admin.from('sms_otp').update({ session_info: r.j.sessionInfo }).eq('id', slot.id);
    return J({ id: slot.id });
  }
  if (action === 'verify_otp') {
    if (!OTP_ON) return J({ error: 'Phone verification is not switched on.' }, 503);
    const ph = indian(clean(b.phone, 20)), code = clean(b.code, 10), id = clean(b.id, 40);
    const { data: row } = await admin.from('sms_otp').select('*').eq('id', id).eq('phone', ph).maybeSingle();
    if (!row?.session_info || Date.now() - Date.parse(row.at) > 10 * 60e3 || row.attempts >= 5) return J({ error: 'This code has expired. Please ask for a new one.' }, 400);
    await admin.from('sms_otp').update({ attempts: row.attempts + 1 }).eq('id', id);
    const r = await firebase('accounts:signInWithPhoneNumber', { sessionInfo: row.session_info, code });
    if (!r.ok || !r.j.idToken) return J({ error: 'That code is not correct or has expired.' }, 400);
    await admin.from('sms_otp').update({ verified: true }).eq('id', id);
    return J({ token: await otpSign(ph, Date.now() + 20 * 60e3) });
  }
  const needOtp = async (ph: string) => (await otpArmed()) && !(await otpValid(ph, clean(b.otp_token, 200)));

  /* ---- 1. create a Razorpay order for a paid subscription ---- */
  if (action === 'create_order') {
    if (!KEY || !SECRET) return J({ error: 'Online payment is not switched on yet. Please contact us to subscribe.' }, 503);
    const o = buyer(b, true); if ('error' in o) return J(o, 400);
    const { data: plan } = await admin.from('plans').select('*').eq('id', PLAN_ID[o.coverage]).eq('active', true).maybeSingle();
    const price = plan?.[DUR[o.duration].col];
    if (!price || price < 1) return J({ error: 'This plan and duration is not available online. Please contact us.' }, 400);
    const end = addMonths(o.start, DUR[o.duration].months), ref = crypto.randomUUID();
    const tax = taxOf(price), total = Math.round((price + tax) * 100) / 100;
    /* Razorpay only accepts the API key from the website's whitelisted IP, so the order goes through the forwarder on askworx.com (api/razorpay-order.php); direct call is the fallback. */
    const body = JSON.stringify({ amount: Math.round(total * 100), currency: 'INR', receipt: ref.slice(0, 40), notes: { company: o.company, plan: o.coverage, duration: o.duration, base: String(price), gst: String(tax) } });
    const basic = 'Basic ' + btoa(KEY + ':' + SECRET);
    const PROXY = Deno.env.get('RAZORPAY_PROXY_URL') ?? 'https://askworx.com/api/razorpay-order.php';
    let r: Response | null = null, rj: any = {};
    if (PROXY) { try { const x = await fetch(PROXY, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-RZP-Auth': basic }, body }); const j = await x.json(); if (x.status !== 404 && x.status !== 405) { r = x; rj = j; } } catch (_e) { r = null; } }
    if (!r) { r = await fetch('https://api.razorpay.com/v1/orders', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: basic }, body }); rj = await r.json().catch(() => ({})); }
    if (!r.ok || !rj.id) {
      const why = String(rj?.error?.description || rj?.error?.code || ('HTTP ' + r.status)).slice(0, 160);
      console.error('Razorpay order failed:', r.status, JSON.stringify(rj?.error || rj).slice(0, 400));
      return J({ error: 'The payment gateway could not start the payment (' + why + '). Please try again or contact us.' }, 502);
    }
    const { error } = await admin.from('orders').insert({ id: ref, razorpay_order_id: rj.id, amount: total, base_amount: price, tax_amount: tax, tax_rate: GST, plan: o.coverage, duration: o.duration, coverage: o.coverage, states: o.states, categories: o.categories, company: o.company, contact: person(o), phone: o.phone, email: o.email, email2: o.email2 || null, start_date: o.start, end_date: end, note: o.remark || null });
    if (error) return J({ error: 'Could not save the order. Please try again.' }, 500);
    return J({ key: KEY, order_id: rj.id, amount: Math.round(total * 100), currency: 'INR', price, tax, total, start: o.start, end, name: person(o), email: o.email, phone: o.phone });
  }

  /* ---- 2. the browser reports a finished payment: verify the signature, then create the account ---- */
  if (action === 'verify') {
    const oid = clean(b.razorpay_order_id, 60), pid = clean(b.razorpay_payment_id, 60), sg = clean(b.razorpay_signature, 128);
    if (!SECRET || !oid || !pid || !sg || !same(await hmac(SECRET, oid + '|' + pid), sg)) return J({ error: 'The payment could not be verified.' }, 400);
    const r = await fulfil(admin, oid, pid);
    return 'error' in r ? J(r, 500) : J(r);
  }

  /* ---- 3. free trial: 3 days, no payment ---- */
  if (action === 'trial') {
    const o = buyer(b, false); if ('error' in o) return J(o, 400);
    if (await needOtp(o.phone)) return J({ error: 'Please verify your phone number with the OTP.' }, 403);
    const ip = (req.headers.get('x-forwarded-for') ?? 'unknown').split(',')[0].trim();
    const since = new Date(Date.now() - 3600e3).toISOString();
    const { count } = await admin.from('signup_log').select('id', { count: 'exact', head: true }).eq('ip', ip).eq('kind', 'trial').gte('at', since);
    if ((count ?? 0) >= 5) return J({ error: 'Too many trial requests from this network. Please try again later or contact us.' }, 429);
    const { data: ex } = await admin.from('customers').select('id').eq('email', o.email).maybeSingle();
    if (ex) return J({ error: 'This email already has an Askworx account. Please log in, or contact us if you forgot the password.' }, 409);
    const { data: taken } = await admin.rpc('phone_taken', { p: o.phone });
    if (taken) return J({ error: 'A trial or account already exists for this phone number. Please contact us.' }, 409);
    await admin.from('signup_log').insert({ ip, kind: 'trial' });
    const password = genPw(), start = istToday(), end = addDays(start, TRIAL_DAYS);
    const { data: u, error: ue } = await createPinUser(admin, o.email, password);
    if (ue || !u?.user) return J({ error: /registered|exists/i.test(ue?.message ?? '') ? 'This email already has an Askworx account. Please log in.' : 'Could not create the trial account. Please try again.' }, 400);
    const cid = u.user.id;
    const { error: ce } = await admin.from('customers').upsert({ id: cid, email: o.email, company: o.company, contact: person(o), phone: o.phone, email2: o.email2 || null, duration: '', coverage: o.coverage, states: o.states, categories: o.categories, type: 'Trial', status: 'Active', start_date: start, end_date: end, notes: 'Self-service trial from the website.' });
    if (ce) { await admin.auth.admin.deleteUser(cid); return J({ error: 'Could not create the trial account. Please try again.' }, 500); }
    await admin.from('customer_credentials').upsert({ customer_id: cid, password });
    await admin.rpc('assign_projects', { p_customer: cid });
    const remark = `Trial (${TRIAL_DAYS} days): ${o.coverage}${o.states.length ? ' - ' + o.states.join(', ') : ''}; ${o.categories.join(', ')}.` + (o.remark ? ' ' + o.remark : '');
    const { data: dr } = await admin.from('demo_requests').insert({ company: o.company, first_name: o.first_name, last_name: o.last_name, phone: o.phone, email: o.email, remark, status: 'Converted', coverage: o.coverage, states: o.states, categories: o.categories, customer_id: cid }).select('id, crm_lead_id').single();
    if (dr?.crm_lead_id) {
      await admin.from('crm_leads').update({ stage: 'Demo', customer_id: cid, next_act: 'Trial follow-up call' }).eq('id', dr.crm_lead_id);
      await admin.from('crm_stage_log').insert({ lead_id: dr.crm_lead_id, to_stage: 'Demo' });
      await admin.from('crm_conversations').insert({ lead_id: dr.crm_lead_id, at: new Date().toISOString(), details: `Trial account issued automatically (${TRIAL_DAYS} days, until ${end}). ${remark}`, next: 'Trial follow-up call' });
    }
    return J({ email: o.email, password, start, end, days: TRIAL_DAYS });
  }
  return J({ error: 'Unknown action' }, 400);
});

/* creates (or renews) the customer once Razorpay has confirmed the payment; safe to call twice */
async function fulfil(admin: ReturnType<typeof createClient>, rzOrder: string, paymentId: string): Promise<Record<string, unknown>> {
  const { data: claimed } = await admin.from('orders').update({ status: 'Processing', razorpay_payment_id: paymentId || null }).eq('razorpay_order_id', rzOrder).eq('status', 'Created').select('*').maybeSingle();
  let o = claimed as any;
  if (!o) {
    for (let i = 0; i < 8; i++) {
      const { data } = await admin.from('orders').select('*').eq('razorpay_order_id', rzOrder).maybeSingle();
      if (!data) return { error: 'Order not found.' };
      if (data.status === 'Paid') return await credsOf(admin, data);
      await sleep(1500);
    }
    return { error: 'Your payment is being processed. Please check again in a minute.' };
  }
  try {
    const email = String(o.email).toLowerCase(), months = DUR[o.duration]?.months ?? 12;
    const { data: ex } = await admin.from('customers').select('*').eq('email', email).maybeSingle();
    let cid: string, password: string | null = null, end = o.end_date as string, existing = false;
    if (ex) {
      existing = true; cid = ex.id;
      const base = ex.end_date && ex.end_date > o.start_date ? ex.end_date : o.start_date;
      end = addMonths(base, months);
      const pan = ex.coverage === 'Pan India' || o.coverage === 'Pan India';
      await admin.from('customers').update({ type: 'Paid', status: 'Active', duration: o.duration, coverage: pan ? 'Pan India' : (ex.states?.length || 0) + (o.states?.length || 0) > 1 ? 'Multi-State' : o.coverage, states: pan ? [] : [...new Set([...(ex.states ?? []), ...(o.states ?? [])])], categories: [...new Set([...(ex.categories ?? []), ...(o.categories ?? [])])], end_date: end, start_date: ex.start_date ?? o.start_date }).eq('id', cid);
    } else {
      password = genPw();
      const { data: u, error: ue } = await createPinUser(admin, email, password);
      if (ue || !u?.user) throw new Error(ue?.message ?? 'could not create login');
      cid = u.user.id;
      const { error: ce } = await admin.from('customers').upsert({ id: cid, email, company: o.company, contact: o.contact, phone: o.phone, email2: o.email2, duration: o.duration, coverage: o.coverage, states: o.states, categories: o.categories, type: 'Paid', status: 'Active', start_date: o.start_date, end_date: end, notes: 'Online subscription (Razorpay ' + (paymentId || o.razorpay_payment_id || '') + ').' });
      if (ce) { await admin.auth.admin.deleteUser(cid); throw new Error(ce.message); }
      await admin.from('customer_credentials').upsert({ customer_id: cid, password });
    }
    await admin.rpc('assign_projects', { p_customer: cid });
    let lid: string | null = null;
    try {
      const d = `Paid subscription Rs ${o.amount} incl. ${o.tax_rate ?? 18}% GST (${o.coverage}${o.states?.length ? ' - ' + o.states.join(', ') : ''}; ${o.categories.join(', ')}; ${o.duration}). Razorpay payment ${paymentId}. ${existing ? 'Existing account renewed.' : 'Account created.'}`;
      const r = await admin.rpc('crm_upsert_enquiry', { p_company: o.company, p_person: o.contact ?? '', p_phone: o.phone, p_email: email, p_details: d, p_source: 'Website subscription', p_next: 'Onboarding call' });
      lid = r.data as string | null;
      if (lid) { await admin.from('crm_leads').update({ stage: 'Won', customer_id: cid, next_fu: null }).eq('id', lid); await admin.from('crm_stage_log').insert({ lead_id: lid, to_stage: 'Won' }); }
    } catch (_e) { /* CRM sync is best effort; the account is already created */ }
    let inv: string | null = null; try { const ir = await admin.rpc('next_invoice_no'); inv = (ir.data as string | null) ?? null; } catch (_e) { /* invoice number is best effort */ }
    await admin.from('orders').update({ status: 'Paid', paid_at: new Date().toISOString(), customer_id: cid, crm_lead_id: lid, end_date: end, invoice_no: inv, note: existing ? 'Existing account renewed' : o.note }).eq('id', o.id);
    /* payment-received email with the invoice; runs in the background so the customer is not kept waiting */
    const job = sendReceipt(o, inv ?? ('AW-' + String(o.id).slice(0, 8)), existing, paymentId || o.razorpay_payment_id || '', end).then(async (ok) => { if (ok) await admin.from('orders').update({ invoice_sent_at: new Date().toISOString() }).eq('id', o.id); });
    const ER = (globalThis as any).EdgeRuntime; if (ER?.waitUntil) ER.waitUntil(job); else await job;
    return { email, password, end, existing, amount: o.amount };
  } catch (e) {
    await admin.from('orders').update({ status: 'Created', note: 'Fulfilment failed: ' + String((e as Error).message).slice(0, 200) }).eq('id', o.id);
    return { error: 'Your payment was received but the account could not be set up automatically. Please contact us with order ' + o.id + '.' };
  }
}
async function credsOf(admin: ReturnType<typeof createClient>, o: any): Promise<Record<string, unknown>> {
  const existing = String(o.note ?? '').startsWith('Existing');
  const { data } = await admin.from('customer_credentials').select('password').eq('customer_id', o.customer_id).maybeSingle();
  return { email: o.email, password: existing ? null : data?.password ?? null, end: o.end_date, existing, amount: o.amount };
}

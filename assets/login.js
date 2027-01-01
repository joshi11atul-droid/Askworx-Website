/* AskWorx login page: Public (customer) and Admin sign-in, email-only password reset, and setting a new password from the emailed link. */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const EMAIL=/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const params=new URLSearchParams(location.search);
let role=params.get('as')==='admin'?'admin':'public';
const tabs=[$('t-public'),$('t-admin')];
const forms={login:$('loginform'),forgot:$('forgotform'),newpw:$('newpwform')};
const TEXT={public:['Customer login','Use the email and password sent to you by AskWorx.'],admin:['Administrator login','For the AskWorx team. Your account must have administrator access.']};

function msg(el,kind,html){el.className='fmsg '+kind+' show';el.innerHTML=html}
function clear(el){el.className='fmsg';el.textContent=''}
function fieldErr(input,m){const f=input.closest('.fld');f.classList.toggle('bad',!!m);input.setAttribute('aria-invalid',m?'true':'false');$(input.id+'-e').textContent=m||'';return!m}
function busy(btn,on,label){btn.disabled=on;if(on){btn.dataset.l=btn.innerHTML;btn.innerHTML='<span class="spin" aria-hidden="true"></span> '+label}else if(btn.dataset.l)btn.innerHTML=btn.dataset.l}
function show(name){Object.entries(forms).forEach(([k,f])=>f.hidden=k!==name);const first=forms[name].querySelector('input');first&&setTimeout(()=>first.focus(),30)}
function niceError(x){
 if(x&&x.name==='TypeError')return'We could not reach the login service. Check your internet connection and try again.';
 if(x&&x.code==='locked')return x.message;
 if(x&&x.status===429)return'Too many attempts. Please wait a few minutes and try again.';
 if(x&&(x.status===400||x.code==='invalid_credentials'))return'Incorrect email or password.';
 if(x&&x.code==='email_not_confirmed')return'This email address has not been confirmed yet. Please contact AskWorx.';
 return(x&&x.message)||'Something went wrong. Please try again.'}

/* ---- tabs ---- */
function setRole(r,focus){role=r;tabs.forEach(t=>{const on=t.dataset.role===r;t.setAttribute('aria-selected',String(on));t.tabIndex=on?0:-1});
 $('authpanel').setAttribute('aria-labelledby','t-'+r);$('lt').textContent=TEXT[r][0];$('ls').textContent=TEXT[r][1];clear($('lmsg'));
 ['le','lp'].forEach(id=>fieldErr($(id),''));if(forms.newpw.hidden)show(forms.forgot.hidden?'login':'forgot');if(focus)tabs.find(t=>t.dataset.role===r).focus()}
tabs.forEach(t=>{t.addEventListener('click',()=>setRole(t.dataset.role));t.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();setRole(role==='public'?'admin':'public',true)}})});
setRole(role);
/* Admin login is reached from the footer link (login.html?as=admin); customers only see their own login */
(function(){const p=$('authpanel');if(!p)return;const n=document.createElement('p');n.className='swap';n.innerHTML=role==='admin'?'Not an administrator? <a href="login.html">Customer login</a>':'';if(role==='admin')p.appendChild(n)})();

/* ---- show / hide password ---- */
document.querySelectorAll('[data-show]').forEach(b=>b.addEventListener('click',()=>{const i=$(b.dataset.show),s=i.type==='password';i.type=s?'text':'password';b.textContent=s?'Hide':'Show';b.setAttribute('aria-label',s?'Hide password':'Show password')}));

/* ---- already signed in? ---- */
try{if(sessionStorage.getItem('aw_admin_msg')!==null){sessionStorage.removeItem('aw_admin_msg');if(!AWSB.peek('aw_sb_admin'))msg($('lmsg'),'info','Please sign in with an administrator account to open the admin panel.')}}catch(e){}
try{if($('lmsg').classList.contains('show'));else if(AWSB.peek('aw_sb_admin'))msg($('lmsg'),'info','You are already signed in as an administrator. <a href="admin/">Open the admin panel</a>.');
 else if(AWSB.peek('aw_sb'))msg($('lmsg'),'info','You are already signed in. <a href="portal/">Open my project leads</a>.')}catch(e){}

/* ---- sign in ---- */
forms.login.addEventListener('submit',async e=>{e.preventDefault();const em=$('le'),pw=$('lp'),btn=$('lgo'),m=$('lmsg');clear(m);
 const ok1=fieldErr(em,!em.value.trim()?'Enter your email address.':EMAIL.test(em.value.trim())?'':'Enter a valid email address.'),ok2=fieldErr(pw,pw.value?'':'Enter your password.');
 if(!ok1||!ok2){(ok1?pw:em).focus();return}
 const email=em.value.trim().toLowerCase();busy(btn,true,'Signing in…');
 try{
  if(role==='admin'){const A=AWSB('aw_sb_admin');await A.signIn(email,pw.value);
   if(!A.isStaff()){A.out();throw new Error('This account does not have administrator access. Use Public login instead.')}
   msg(m,'ok','Signed in. Opening the admin panel…');location.href='admin/';return}
  const C=AWSB('aw_sb');await C.signInCustomer(email,pw.value);
  if(C.isStaff()){C.out();throw new Error('This is a team account. Use the “Admin login” link at the bottom of this page.')}
  const me=(await C.rest('customers?select=company,status,end_date&id=eq.'+C.user().id))[0];
  if(!me){C.out();throw new Error('No customer account is linked to this email. Please contact AskWorx.')}
  if(me.status!=='Active'){C.out();throw new Error('This account is not active. Please contact AskWorx.')}
  if(me.end_date&&me.end_date<new Date().toISOString().slice(0,10)){C.out();throw new Error('Your subscription has expired. Please contact AskWorx to renew.')}
  try{sessionStorage.removeItem('aw_session')}catch(x){}
  msg(m,'ok','Signed in. Opening your project leads…');location.href='portal/'}
 catch(x){busy(btn,false);msg(m,'bad',AWSITE_esc(niceError(x)));pw.value='';pw.focus()}});
const AWSITE_esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

/* ---- forgot password (email only) ---- */
$('tofg').addEventListener('click',()=>{$('fe').value=$('le').value;clear($('fmsg'));show('forgot')});
$('tologin').addEventListener('click',()=>{clear($('lmsg'));show('login')});
forms.forgot.addEventListener('submit',async e=>{e.preventDefault();const em=$('fe'),btn=$('fgo'),m=$('fmsg');clear(m);
 if(!fieldErr(em,!em.value.trim()?'Enter your email address.':EMAIL.test(em.value.trim())?'':'Enter a valid email address.')){em.focus();return}
 busy(btn,true,'Sending…');
 try{await AWSB('aw_sb_recover').recover(em.value.trim().toLowerCase(),location.origin+location.pathname+(role==='admin'?'?as=admin':''));
  msg(m,'ok','If an account exists for this email, a password reset link is on its way. Check your inbox (and spam folder) and open the link on this device.')}
 catch(x){msg(m,'bad',AWSITE_esc(x.status===429?'Too many reset emails were requested. Please wait a while and try again.':niceError(x)))}
 finally{busy(btn,false)}});

/* ---- arriving from the emailed reset link ---- */
const R=AWSB('aw_sb_recover');
/* customers use a 6-digit password; admin and manager accounts keep 8 or more characters */
let staffReset=false;
const isStaffToken=t=>{try{const p=JSON.parse(atob(t.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));return['admin','manager'].includes(p.app_metadata&&p.app_metadata.role)}catch(e){return false}};
function resetRules(staff){staffReset=staff;
 $('nphint').textContent=staff?'Choose a password with at least 8 characters.':'Choose a 6-digit password (numbers only).';
 ['np','np2'].forEach(id=>{const i=$(id);if(staff){i.removeAttribute('inputmode');i.removeAttribute('maxlength')}else{i.setAttribute('inputmode','numeric');i.setAttribute('maxlength','6')}});
 $('np').setAttribute('minlength',staff?'8':'6')}
function readHash(){const h=new URLSearchParams(location.hash.slice(1));
 if(h.get('error')||h.get('error_code')){history.replaceState(null,'',location.pathname+location.search);show('login');
  msg($('lmsg'),'bad',AWSITE_esc(h.get('error_code')==='otp_expired'?'This reset link has expired or was already used. Request a new one with “Forgot password?”.':(h.get('error_description')||'The reset link could not be used.').replace(/\+/g,' ')))}
 if(h.get('access_token')&&h.get('type')==='recovery'){R.useToken(h.get('access_token'),h.get('refresh_token'),+h.get('expires_in')||3600);history.replaceState(null,'',location.pathname+location.search);clear($('lmsg'));resetRules(isStaffToken(h.get('access_token')));show('newpw')}}
readHash();addEventListener('hashchange',readHash);
forms.newpw.addEventListener('submit',async e=>{e.preventDefault();const a=$('np'),b=$('np2'),btn=$('npgo'),m=$('npmsg');clear(m);
 const ok1=fieldErr(a,staffReset?(a.value.length<8?'Use at least 8 characters.':''):/^\d{6}$/.test(a.value)?'':'Enter exactly 6 digits.'),ok2=fieldErr(b,b.value!==a.value?'The passwords do not match.':'');if(!ok1||!ok2)return;
 busy(btn,true,'Saving…');
 try{await (staffReset?R.setPassword(a.value):R.setCustomerPassword(a.value));R.out();a.value=b.value='';show('login');msg($('lmsg'),'ok','Your password has been updated. Log in with your new password.')}
 catch(x){msg(m,'bad',AWSITE_esc(x.status===401||/expired|not signed/i.test(x.message)?'This reset session has expired. Request a new link with “Forgot password?”.':niceError(x)))}
 finally{busy(btn,false)}});
})();

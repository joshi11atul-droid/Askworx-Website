/* AskWorx public website – navigation, motion, pop-up tips, live content from Supabase, and the demo/contact forms. */
(function(){
'use strict';
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const RM=matchMedia('(prefers-reduced-motion: reduce)').matches;
const inr=n=>'₹'+Number(n).toLocaleString('en-IN');

/* ---------- header ---------- */
const hdr=$('.hdr'),nav=$('#nav'),mb=$('.menu-btn');
const onScroll=()=>hdr&&hdr.classList.toggle('scrolled',scrollY>8);addEventListener('scroll',onScroll,{passive:true});onScroll();
function closeMenu(){if(!nav)return;nav.classList.remove('open');mb&&mb.setAttribute('aria-expanded','false')}
mb&&mb.addEventListener('click',()=>{const o=!nav.classList.contains('open');nav.classList.toggle('open',o);mb.setAttribute('aria-expanded',String(o));if(o)nav.querySelector('a')?.focus()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&nav?.classList.contains('open')){closeMenu();mb.focus()}});
document.addEventListener('click',e=>{if(nav?.classList.contains('open')&&!e.target.closest('#nav,.menu-btn'))closeMenu()});
/* Signed-in people get a direct link back to their area */
try{const L=$('#navlogin');if(L){if(sessionStorage.getItem('aw_sb_admin')){L.textContent='Admin panel';L.href=L.dataset.root+'admin/'}else if(sessionStorage.getItem('aw_sb')){L.textContent='My project leads';L.href=L.dataset.root+'portal/'}}}catch(e){}

/* ---------- reveal on scroll ---------- */
if(!RM&&'IntersectionObserver' in window){const io=new IntersectionObserver(es=>es.forEach(en=>{if(en.isIntersecting){en.target.classList.add('in');io.unobserve(en.target)}}),{rootMargin:'0px 0px -8% 0px',threshold:.08});$$('.reveal').forEach(el=>io.observe(el))}
else $$('.reveal').forEach(el=>el.classList.add('in'));

/* ---------- smooth page change (fallback when View Transitions are not supported) ---------- */
if(!RM)document.addEventListener('click',e=>{const a=e.target.closest('a[href]');if(!a||e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||a.target||a.hasAttribute('download'))return;
 const u=new URL(a.href,location.href);if(u.origin!==location.origin||u.pathname===location.pathname||!/\.html$|\/$/.test(u.pathname))return;e.preventDefault();document.body.classList.add('leaving');setTimeout(()=>location.href=a.href,170)});
addEventListener('pageshow',e=>{if(e.persisted)document.body.classList.remove('leaving')});

/* ---------- pop-up supporting text (hover, keyboard focus, tap on touch) ---------- */
const tip=document.createElement('div');tip.className='tipbox';tip.id='aw-tip';tip.setAttribute('role','tooltip');document.body.append(tip);
let tipFor=null;
function showTip(el){tipFor=el;tip.textContent=el.dataset.tip;tip.classList.remove('below');tip.style.left='0px';tip.style.top='0px';
 const r=el.getBoundingClientRect(),tw=Math.min(320,innerWidth-24);tip.style.maxWidth=tw+'px';const th=tip.offsetHeight,w=tip.offsetWidth;
 let x=Math.min(Math.max(12,r.left+Math.min(r.width,w)/2-w/2+ (r.width>w?0:0)),innerWidth-w-12);if(r.width>w)x=Math.max(12,Math.min(r.left,innerWidth-w-12));
 let y=r.top-th-12;if(y<70){y=r.bottom+12;tip.classList.add('below')}
 tip.style.left=(x+scrollX)+'px';tip.style.top=(y+scrollY)+'px';tip.style.setProperty('--ax',Math.max(14,Math.min(w-26,r.left+Math.min(r.width,w)/2-x-6))+'px');
 el.setAttribute('aria-describedby','aw-tip');requestAnimationFrame(()=>tip.classList.add('show'))}
function hideTip(){if(!tipFor)return;tipFor.removeAttribute('aria-describedby');tipFor=null;tip.classList.remove('show')}
function initTips(root=document){$$('[data-tip]',root).forEach(el=>{if(el.dataset.tipReady)return;el.dataset.tipReady=1;if(!el.matches('a,button,input,textarea,select,[tabindex]'))el.tabIndex=0;
 el.addEventListener('mouseenter',()=>showTip(el));el.addEventListener('mouseleave',hideTip);el.addEventListener('focus',()=>showTip(el));el.addEventListener('blur',hideTip);
 el.addEventListener('pointerup',e=>{if(e.pointerType==='touch'){e.preventDefault();tipFor===el?hideTip():showTip(el)}})})}
document.addEventListener('keydown',e=>{if(e.key==='Escape')hideTip()});
document.addEventListener('pointerdown',e=>{if(tipFor&&!e.target.closest('[data-tip]'))hideTip()});
addEventListener('scroll',()=>{if(tipFor&&!tipFor.matches(':focus'))hideTip()},{passive:true});
initTips();

/* ---------- live content managed in the admin panel ---------- */
const PATH=(o,p)=>p.split('.').reduce((a,k)=>a==null?a:a[k],o);
function applyContent(C){
 $$('[data-c]').forEach(el=>{const v=PATH(C,el.dataset.c);if(typeof v==='string'&&v.trim())el.textContent=v});
 const ct=C.contact||{};
 if(ct.phone)$$('[data-tel]').forEach(a=>a.href='tel:'+ct.phone.replace(/[^\d+]/g,''));
 if(ct.email)$$('[data-mail]').forEach(a=>a.href='mailto:'+ct.email);
 if(ct.address){const m=$('#map');if(m&&m.dataset.addr!==ct.address){m.dataset.addr=ct.address;m.src='https://www.google.com/maps?q='+encodeURIComponent(ct.address)+'&output=embed'}const ml=$('#maplink');if(ml)ml.href='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(ct.address)}
 const st=$('#stats');if(st&&Array.isArray(C.stats)&&C.stats.length)st.innerHTML=C.stats.map((s,i)=>`<div class="stat reveal in" style="--d:${i*.08}s"><b>${esc(s.value)}</b><span>${esc(s.label)}</span><small>${esc(s.note||'')}</small></div>`).join('');countUp(st);
 const q=$('#quotes');if(q&&Array.isArray(C.testimonials)&&C.testimonials.length)q.innerHTML=C.testimonials.map((t,i)=>`<figure class="card lift quote reveal in" style="--d:${(i%3)*.08}s"><blockquote>${esc(t.quote)}</blockquote><figcaption><b>${esc(t.name)}</b><small>${esc(t.role||'')}</small></figcaption></figure>`).join('');if(typeof buildSlider==='function'&&q&&C.testimonials&&C.testimonials.length)buildSlider();;
}
async function loadContent(){if(!window.AWPUB)return;let C=null;try{C=JSON.parse(sessionStorage.getItem('aw_content')||'null')}catch(e){}if(C)applyContent(C);
 try{const rows=await AWPUB.get('site_content?select=key,value');C={};rows.forEach(r=>C[r.key]=r.value);try{sessionStorage.setItem('aw_content',JSON.stringify(C))}catch(e){}applyContent(C)}catch(e){/* keep the content already on the page */}}

/* ---------- reviews: slide one by one every 2 s; paused while the pointer or keyboard focus is on it ---------- */
let qTimer=null;
function buildSlider(){const q=$('#quotes');if(!q)return;const figs=$$('figure',q);if(figs.length<2)return;clearInterval(qTimer);
 figs.forEach(f=>{f.classList.remove('reveal');f.classList.add('in');f.removeAttribute('style')});
 q.classList.add('slider');q.setAttribute('role','region');q.setAttribute('aria-roledescription','carousel');q.setAttribute('aria-label','Customer reviews');
 const tr=document.createElement('div');tr.className='qtrack';figs.forEach(f=>tr.appendChild(f));
 const dots=document.createElement('div');dots.className='qdots';
 let i=0,hold=false;const go=n=>{i=(n+figs.length)%figs.length;figs.forEach((f,k)=>f.classList.toggle('cur',k===i));[...dots.children].forEach((d,k)=>d.setAttribute('aria-current',String(k===i)));figs.forEach((f,k)=>f.setAttribute('aria-hidden',String(k!==i)))};
 figs.forEach((_,k)=>{const b=document.createElement('button');b.type='button';b.setAttribute('aria-label','Show review '+(k+1)+' of '+figs.length);b.addEventListener('click',()=>go(k));dots.appendChild(b)});
 q.innerHTML='';q.append(tr);q.after(dots);document.querySelectorAll('.qdots').forEach((d,k,a)=>{if(d!==dots)d.remove()});go(0);
 const stop=()=>{hold=true},start=()=>{hold=false};
 [q,dots].forEach(el=>{el.addEventListener('mouseenter',stop);el.addEventListener('mouseleave',start);el.addEventListener('focusin',stop);el.addEventListener('focusout',start);el.addEventListener('touchstart',stop,{passive:true});el.addEventListener('touchend',()=>setTimeout(start,4000),{passive:true})});
 if(!RM)qTimer=setInterval(()=>{if(!hold&&!document.hidden)go(i+1)},2000)}
buildSlider();

/* ---------- figures count up when they come into view ---------- */
function countUp(root){if(!root)return;$$('.stat b',root).forEach(b=>{if(b.dataset.cu)return;const m=b.textContent.trim().match(/^([\d,]+(?:\.\d+)?)(.*)$/);if(!m)return;b.dataset.cu='1';
 const target=parseFloat(m[1].replace(/,/g,'')),suf=m[2],comma=m[1].includes(','),fmt=n=>{const r=Math.round(n);return comma?r.toLocaleString('en-IN'):String(r)};
 b.setAttribute('aria-label',b.textContent.trim());if(RM)return;b.textContent=fmt(0)+suf;
 const run=()=>{const t0=performance.now(),D=2000;const step=t=>{const p=Math.min(1,(t-t0)/D),e=1-Math.pow(1-p,4);b.textContent=fmt(target*e)+suf;if(p<1)requestAnimationFrame(step)};requestAnimationFrame(step)};
 if('IntersectionObserver' in window){const io=new IntersectionObserver(es=>{if(es.some(x=>x.isIntersecting)){io.disconnect();run()}},{threshold:.35});io.observe(b)}else run()})}
countUp($('#stats'));
/* ---------- hero attributes: point at / tap a circle and the centre grows to show its details; cycles on its own when idle ---------- */
(function(){const o=$('#orbit');if(!o)return;const orbs=$$('.orb',o),stage=$('.stage',o),det=$('.cdet',o),cap=o.parentNode.querySelector('.ocap'),T={};
 $$('template',o).forEach(t=>T[t.dataset.i]=t.innerHTML);
 let cur=null,user=0,k=0;
 const show=li=>{cur=li;orbs.forEach(x=>{x.classList.toggle('on',x===li);x.querySelector('button').setAttribute('aria-pressed',String(x===li))});
  if(li){const i=li.dataset.i;o.dataset.a=i;o.classList.add('act');det.innerHTML=T[i];if(cap){const t=document.createElement('div');t.innerHTML=T[i];cap.innerHTML='<b>'+t.querySelector('b').textContent+'</b>'+t.querySelector('span').textContent}}
  else{delete o.dataset.a;o.classList.remove('act');if(cap)cap.innerHTML=''}};
 orbs.forEach(li=>{const b=li.querySelector('button');
  li.addEventListener('pointerenter',e=>{if(e.pointerType!=='mouse')return;user=Date.now();show(li)});li.addEventListener('pointerleave',e=>{if(e.pointerType!=='mouse')return;user=Date.now();show(null)});
  b.addEventListener('focus',()=>{user=Date.now();li._f=Date.now();show(li)});b.addEventListener('blur',()=>show(null));
  b.addEventListener('click',()=>{const fresh=Date.now()-(li._f||0)<400;user=Date.now();show(cur===li&&!fresh&&matchMedia('(hover:none)').matches?null:li)})});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')show(null)});
 document.addEventListener('click',e=>{if(cur&&!o.contains(e.target))show(null)});
 if(RM)return;
 o.addEventListener('pointermove',e=>{if(e.pointerType!=='mouse')return;const r=o.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;stage.style.setProperty('--ry',(x*9).toFixed(2)+'deg');stage.style.setProperty('--rx',(-y*9).toFixed(2)+'deg')});
 o.addEventListener('pointerleave',()=>{stage.style.setProperty('--ry','0deg');stage.style.setProperty('--rx','0deg')});
 /* when nobody is interacting, walk through the attributes one by one */
 setInterval(()=>{if(document.hidden||Date.now()-user<7000||o.matches(':hover'))return;const r=o.getBoundingClientRect();if(r.bottom<0||r.top>innerHeight)return;show(orbs[k++%orbs.length])},3800)})();
if($('[data-c],#stats,#quotes,#map'))loadContent();

/* ---------- plans ---------- */
const DUR=[['price_6m','6 Month'],['price_1y','1 Year'],['price_2y','2 Year']];
let PLANS=null,dur='price_1y';
function planCard(p,i){return`<article class="card lift plan reveal in ${p.popular?'pop':''}" style="--d:${i*.08}s" aria-labelledby="pl-${esc(p.id)}">${p.popular?'<span class="badge">Popular</span>':''}
 <h3 id="pl-${esc(p.id)}">${esc(p.name)}</h3><p class="muted" style="margin:0">Subscription coverage: ${esc(p.name)}</p>
 <div class="price"><b data-price="${esc(p.id)}">${p[dur]!=null?inr(p[dur]):'—'}</b><span>/ <span data-durlabel>${DUR.find(d=>d[0]===dur)[1]}</span></span></div><small class="taxnote">Tax extra (18% GST)</small>
 <a class="btn ${p.popular?'gold':'ghost'}" href="contact.html?plan=${encodeURIComponent(p.name)}" data-plan="${esc(p.name)}" data-subscribe="${esc(({'state':'State','multi-state':'Multi-State','india':'Pan India'})[p.id]||'State')}">Subscribe <span class="arr" aria-hidden="true">→</span></a></article>`}
function renderPlans(){const box=$('#plans');if(!box||!PLANS)return;
 if(!PLANS.length){box.innerHTML='<div class="state-box" style="grid-column:1/-1">Our plans are being updated. Please <a href="contact.html">contact us</a> for current pricing.</div>';$('#cmp')&&($('#cmp').innerHTML='');return}
 box.innerHTML=PLANS.map(planCard).join('');
 const t=$('#cmp');if(t)t.innerHTML=`<table class="cmp"><caption class="sr">Compare plans</caption><thead><tr><th scope="col">Plan</th>${PLANS.map(p=>`<th scope="col">${esc(p.name)}</th>`).join('')}</tr></thead><tbody>
  ${DUR.map(([k,l])=>`<tr><th scope="row">${l}</th>${PLANS.map(p=>`<td>${p[k]!=null?inr(p[k]):'—'}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
 const pick=$('#planpick');if(pick){const cur=pick.value;pick.innerHTML='<option value="">Select a plan (optional)</option>'+PLANS.map(p=>`<option>${esc(p.name)}</option>`).join('');pick.value=cur}}
function setDur(k){dur=k;$$('.dur button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.k===k)));movePill();
 $$('[data-price]').forEach(b=>{const p=PLANS.find(x=>x.id===b.dataset.price);b.classList.add('swap');setTimeout(()=>{b.textContent=p&&p[k]!=null?inr(p[k]):'—';b.classList.remove('swap')},RM?0:160)});$$('[data-durlabel]').forEach(s=>s.textContent=DUR.find(d=>d[0]===k)[1])}
function movePill(){const on=$('.dur button[aria-pressed="true"]'),pill=$('.dur .pill');if(on&&pill){pill.style.width=on.offsetWidth+'px';pill.style.transform=`translateX(${on.offsetLeft-5}px)`}}
$$('.dur button').forEach(b=>b.addEventListener('click',()=>setDur(b.dataset.k)));addEventListener('resize',movePill);
async function loadPlans(){const box=$('#plans');PLANS=JSON.parse($('#plans-default')?.textContent||'[]');
 try{const rows=await AWPUB.get('plans?select=id,name,price_6m,price_1y,price_2y,popular,sort&active=eq.true&order=sort.asc');PLANS=rows}catch(e){const n=$('#plans-note');if(n){n.hidden=false}}
 renderPlans();movePill();box&&box.setAttribute('aria-busy','false')}
if($('#plans')||$('#planpick'))loadPlans();

/* ---------- forms (trial request) ---------- */
const EMAIL=/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const RULES={
 required:(v,l)=>v.trim()?'':`Enter your ${l}.`,
 email:v=>!v.trim()?'Enter your email address.':EMAIL.test(v.trim())?'':'Enter a valid email address, for example name@company.com.',
 phone:(v,l,req)=>{const d=v.replace(/[\s()-]/g,'');if(!d)return req?'Enter your phone number.':'';return /^\+?\d{10,15}$/.test(d)?'':'Enter a valid phone number with 10 to 15 digits.'}};
function check(f,inp){const fld=inp.closest('.fld'),err=fld.querySelector('.err'),req=inp.required,l=inp.dataset.label||'details',v=inp.value;
 let m='';if(inp.type==='email')m=RULES.email(v);else if(inp.type==='tel')m=RULES.phone(v,l,req);else if(req)m=RULES.required(v,l);
 if(!m&&inp.maxLength>0&&v.length>inp.maxLength)m=`Keep this under ${inp.maxLength} characters.`;
 fld.classList.toggle('bad',!!m);inp.setAttribute('aria-invalid',m?'true':'false');if(err)err.textContent=m;return!m}
$$('form[data-table]').forEach(f=>{
 const msg=f.querySelector('.fmsg'),btn=f.querySelector('button[type=submit]'),label=btn.innerHTML;
 $$('input,textarea',f).forEach(i=>{i.addEventListener('blur',()=>{if(i.value||i.dataset.touched)check(f,i);i.dataset.touched=1});i.addEventListener('input',()=>{if(i.closest('.fld').classList.contains('bad'))check(f,i)})});
 const q=new URLSearchParams(location.search).get('plan');if(q&&f.elements.remark&&!f.elements.remark.value)f.elements.remark.value=`Enquiry about the ${q} plan.`;
 f.addEventListener('submit',async e=>{e.preventDefault();msg.className='fmsg';msg.textContent='';
  const ins=$$('input:not([type=hidden]),textarea',f);const ok=ins.map(i=>check(f,i)).every(Boolean);
  if(!ok){const first=f.querySelector('[aria-invalid="true"]');first&&first.focus();msg.className='fmsg bad show';msg.textContent='Please correct the highlighted fields.';return}
  const row={};ins.forEach(i=>{const v=i.value.trim();if(i.name)row[i.name]=v||null});if(row.email)row.email=row.email.toLowerCase();if(row.phone)row.phone=row.phone.replace(/[\s()-]/g,'');
  if(f.hasAttribute('data-trial')&&window.AWCHECKOUT){const pre={...row};const m=(row.remark||'').match(/Enquiry about the (.+?) plan/);window.AWCHECKOUT.open({mode:'trial',prefill:pre,form:f,coverage:m?({'State':'State','Multi State':'Multi-State','Multi-State':'Multi-State','India':'Pan India','Pan India':'Pan India'})[m[1]]:undefined});return}
  btn.disabled=true;btn.innerHTML='<span class="spin" aria-hidden="true"></span> Sending…';f.setAttribute('aria-busy','true');
  try{if(!window.AWPUB)throw new Error('offline');await AWPUB.insert(f.dataset.table,row);
   f.reset();ins.forEach(i=>{delete i.dataset.touched;i.removeAttribute('aria-invalid');i.closest('.fld').classList.remove('bad')});
   msg.className='fmsg ok show';msg.innerHTML='<span aria-hidden="true">✓</span><span>'+esc(f.dataset.ok)+'</span>';msg.focus()}
  catch(x){msg.className='fmsg bad show';msg.innerHTML='<span aria-hidden="true">!</span><span>We could not send your details just now. Please check your connection and try again, or call <a data-tel href="tel:+918269294031">+91 82692 94031</a> / email <a data-mail href="mailto:contact@askworx.com">contact@askworx.com</a>.</span>';msg.focus()}
  finally{btn.disabled=false;btn.innerHTML=label;f.removeAttribute('aria-busy')}})});

/* year in footer */
$$('[data-year]').forEach(s=>s.textContent=new Date().getFullYear());
window.AWSITE={initTips,esc};
})();

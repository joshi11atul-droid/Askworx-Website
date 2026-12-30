/* AskWorx – Subscribe (paid, Razorpay) and Ask for a Trial (free, 3 days) pop-up.
   One dialog serves both: details -> plan / states / categories -> pay (or start trial) -> login details.
   All prices, payment checks and account creation happen in the Supabase edge function "public-checkout". */
(function(){
'use strict';
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const inr=n=>'₹'+Number(n).toLocaleString('en-IN');
const COVS=[['State','State','One state'],['Multi-State','Multi-State','Two or more states'],['Pan India','Pan India','All states & UTs']];
const PLAN_ID={'State':'state','Multi-State':'multi-state','Pan India':'india'};
const CATS=['Industrial','Residential','Commercial','Government'];
const DURS=[['6 Months','price_6m',6],['1 Year','price_1y',12],['2 Years','price_2y',24],['3 Years','price_3y',36],['5 Years','price_5y',60]];
const TRIAL_DAYS=3,MAX_STATES=5;
const SV=d=>`<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const CAT_IC={Industrial:SV('<path d="M3 21V10l6 4V10l6 4V5h4v16z"/><path d="M7 17h2M12 17h2"/>'),Residential:SV('<path d="M4 11 12 4l8 7v9H4z"/><path d="M10 20v-5h4v5"/>'),Commercial:SV('<path d="M5 21V4h10v17M15 9h4v12"/><path d="M8 8h1M11 8h1M8 12h1M11 12h1M8 16h1M11 16h1"/>'),Government:SV('<path d="M3 21h18M5 18V10M9.5 18V10M14.5 18V10M19 18V10M3 10l9-6 9 6z"/>')};
const COV_IC={'State':SV('<path d="M12 21s-6-5.6-6-11a6 6 0 0 1 12 0c0 5.4-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/>'),'Multi-State':SV('<path d="M8 19s-4-3.8-4-7.4A4 4 0 0 1 12 11.6C12 15.2 8 19 8 19z"/><path d="M16 15s-4-3.8-4-7.4a4 4 0 0 1 8 0C20 11.2 16 15 16 15z"/>'),'Pan India':SV('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.3 3.6 5.2 3.6 8.5s-1 6.2-3.6 8.5c-2.6-2.3-3.6-5.2-3.6-8.5s1-6.2 3.6-8.5z"/>')};
const GIFT=SV('<path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13"/><path d="M12 7S10 3 8 4s0 3 4 3c4 0 6-2 4-3s-4 3-4 3"/>');
const TICK=SV('<path d="M5 12.5l4.5 4.5L19 7.5"/>');
const EMAIL=/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const todayS=()=>iso(new Date());
const addDays=(s,n)=>{const d=new Date(s+'T00:00:00');d.setDate(d.getDate()+n);return iso(d)};
const addMonths=(s,n)=>{const d=new Date(s+'T00:00:00'),day=d.getDate();d.setDate(1);d.setMonth(d.getMonth()+n);d.setDate(Math.min(day,new Date(d.getFullYear(),d.getMonth()+1,0).getDate()));return iso(d)};
const fmtD=s=>s?new Date(s+'T00:00:00').toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'}):'';
const states=()=>window.AW_STATES||[];
let PLANS=null,dlg=null,S=null,rzp=null,lastFocus=null,OTPREQ=null;

async function loadPlans(){if(PLANS)return PLANS;
 try{if(!window.AWPUB)throw 0;PLANS=await AWPUB.get('plans?select=id,name,price_6m,price_1y,price_2y,price_3y,price_5y,active&active=eq.true')}catch(e){try{PLANS=JSON.parse($('#plans-default')?.textContent||'[]')}catch(x){PLANS=[]}}
 return PLANS}
const priceOf=(cov,dur)=>{const p=(PLANS||[]).find(x=>x.id===PLAN_ID[cov]),col=(DURS.find(d=>d[0]===dur)||[])[1];return p&&col&&p[col]!=null?+p[col]:null};

/* 3 and 5 years are offered only when a price is set for the chosen plan (any plan, before one is chosen) */
const durList=cov=>DURS.filter(([l,,m])=>m<=24||(cov?[cov]:Object.keys(PLAN_ID)).some(c=>priceOf(c,l)>0));
function fresh(o){const p=o.prefill||{};return{mode:o.mode,coverage:o.coverage||'',states:[],cats:[],duration:o.duration||'1 Year',company:p.company||'',first:p.first_name||'',last:p.last_name||'',phone:p.phone||'',email:p.email||'',email2:'',remark:p.remark||'',q:'',form:o.form||null,otpTok:'',otpPhone:'',otpSent:false,otpMsg:'',otpBusy:false,errs:{},busy:false,view:'form',step:1,result:null,msg:''}}

/* ---------- dialog shell ---------- */
let popup=null,wired=new WeakSet();
function wire(el){if(wired.has(el))return;wired.add(el);
 el.addEventListener('click',onClick);el.addEventListener('input',onInput);el.addEventListener('change',onInput);el.addEventListener('submit',e=>{e.preventDefault();go()});el.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.id==='cx-otpcode'){e.preventDefault();otpVerify()}else if(e.target.id==='cx-ddq'&&e.key==='Enter')e.preventDefault();else if(e.key==='Escape'&&S&&S.dd){e.preventDefault();e.stopPropagation();ddSet(false);const b=document.querySelector('.cx-ddb');b&&b.focus()}})}
document.addEventListener('click',e=>{if(S&&S.dd&&!e.composedPath().some(n=>n.id==='cx-pick'))ddSet(false)});
function ensure(){if(popup){dlg=popup;return}popup=dlg=document.createElement('dialog');dlg.className='cx';dlg.setAttribute('aria-labelledby','cx-title');document.body.append(dlg);
 dlg.addEventListener('cancel',e=>{if(S&&S.busy)e.preventDefault();else if(S&&S.dd){e.preventDefault();ddSet(false)}});
 dlg.addEventListener('close',()=>{if(S&&S.paying)return;if(S&&S.view==='done'&&S.form)try{S.form.reset()}catch(e){}const was=S&&S.form;S=null;lastFocus&&lastFocus.focus&&lastFocus.focus();remountInline()});
 wire(dlg);
 dlg.addEventListener('mousedown',e=>{if(e.target===dlg&&!(S&&S.busy))dlg.close()})}
/* the free-trial card on the page shows step 1 inline; Next moves on to the pop-up */
let inlineHost=null;
function mountInline(el){inlineHost=el;el.classList.add('cx','cx-inline');wire(el);dlg=el;
 const q=new URLSearchParams(location.search).get('plan'),cov=q?({'State':'State','Multi State':'Multi-State','Multi-State':'Multi-State','India':'Pan India','Pan India':'Pan India'})[q]:undefined;
 S=fresh({mode:'trial',coverage:cov||''});S.inline=true;el.innerHTML='<div class="cx-load"><span class="spin" aria-hidden="true"></span> Loading…</div>';
 loadPlans().then(()=>{if(S&&S.inline&&dlg===el)render()})}
function remountInline(){if(inlineHost&&!(popup&&popup.open))mountInline(inlineHost)}

async function open(o){lastFocus=document.activeElement;if(inlineHost)inlineHost.innerHTML='';ensure();S=fresh(o);dlg.classList.add('cx-wide');dlg.classList.toggle('cx-paid',o.mode==='paid');dlg.innerHTML='<div class="cx-load"><span class="spin" aria-hidden="true"></span> Loading…</div>';if(!dlg.open)dlg.showModal();document.documentElement.classList.add('cx-open');await loadPlans();if(S)render()}
function close(){if(dlg===inlineHost)return;dlg&&dlg.open&&dlg.close();document.documentElement.classList.remove('cx-open')}

/* ---------- views ---------- */
const fld=(k,l,o={})=>`<div class="fld${S.errs[k]?' bad':''}${o.full?' full':''}"><label for="cx-${k}">${l}${o.req?' <span class="req" aria-hidden="true">*</span>':o.opt?' <span class="opt">(optional)</span>':''}</label><input id="cx-${k}" data-k="${k}" type="${o.type||'text'}" value="${esc(S[k])}" maxlength="${o.max||200}" ${o.ac?`autocomplete="${o.ac}"`:''} ${o.im?`inputmode="${o.im}"`:''} ${o.req?'required aria-required="true"':''} ${S.errs[k]?`aria-invalid="true" aria-describedby="cx-e-${k}"`:''}><span class="err" id="cx-e-${k}" aria-live="polite">${esc(S.errs[k]||'')}</span></div>`;
function ddList(){const multi=S.coverage==='Multi-State',q=(S.q||'').toLowerCase(),list=states().filter(x=>x.toLowerCase().includes(q));
 return list.map(x=>`<li><label><input type="${multi?'checkbox':'radio'}" name="cx-state" data-a="st" value="${esc(x)}" ${S.states.includes(x)?'checked':''}> ${esc(x)}</label></li>`).join('')||'<li class="muted sm" style="padding:8px 10px">No matching state</li>'}
const ddLabel=()=>{const multi=S.coverage==='Multi-State';return S.states.length?(multi?S.states.length+' selected':esc(S.states[0])):(multi?'Select states':'Select state')};
const ddChips=()=>S.states.length?S.states.map(s=>`<span class="cx-chip on">${esc(s)}<button type="button" data-a="unstate" data-v="${esc(s)}" aria-label="Remove ${esc(s)}">×</button></span>`).join(''):'';
function pickHtml(){const multi=S.coverage==='Multi-State';
 if(!S.coverage)return`<div class="cx-pick${S.errs.states?' bad':''}" id="cx-pick"><span class="err" id="cx-e-states" aria-live="polite">${esc(S.errs.states||'')}</span></div>`;
 if(S.coverage==='Pan India')return`<div class="cx-note" id="cx-pick">All ${states().length} states and union territories included.</div>`;
 return`<div class="cx-pick${S.errs.states?' bad':''}" id="cx-pick"><div class="cx-lab">${multi?'Your states (up to '+MAX_STATES+')':'Your state'} <span class="req" aria-hidden="true">*</span></div>
 <button type="button" class="cx-ddb${S.dd?' open':''}" data-a="ddtoggle" aria-haspopup="listbox" aria-expanded="${!!S.dd}"><span id="cx-ddlab">${ddLabel()}</span><i aria-hidden="true">▾</i></button>
 <div class="cx-ddp" id="cx-ddp" ${S.dd?'':'hidden'}><input type="search" id="cx-ddq" placeholder="Search state…" autocomplete="off" aria-label="Search states" value="${esc(S.q||'')}"><ul class="cx-list cx-splist" id="cx-ddl" role="listbox">${ddList()}</ul><div class="cx-msg" id="cx-ddmsg" role="alert"></div></div>
 <div class="cx-chips" id="cx-ddchips">${ddChips()}</div><span class="err" id="cx-e-states" aria-live="polite">${esc(S.errs.states||'')}</span></div>`}
function pickRefresh(){const l=document.getElementById('cx-ddlab'),c=document.getElementById('cx-ddchips'),u=document.getElementById('cx-ddl');if(l)l.innerHTML=ddLabel();if(c)c.innerHTML=ddChips();if(u)u.innerHTML=ddList()}
function ddSet(open,focus){if(!S)return;S.dd=open;const p=document.getElementById('cx-ddp'),b=document.querySelector('.cx-ddb');if(!p||!b)return;p.hidden=!open;b.classList.toggle('open',open);b.setAttribute('aria-expanded',open);
 if(open){const q=document.getElementById('cx-ddq');if(focus&&q)q.focus({preventScroll:true});p.scrollIntoView({block:'nearest',behavior:'smooth'})}}
function ddPick(t){const m=document.getElementById('cx-ddmsg');m.className='cx-msg';m.textContent='';delete S.errs.states;const e=document.getElementById('cx-e-states');if(e)e.textContent='';const pk=document.getElementById('cx-pick');pk&&pk.classList.remove('bad');
 if(S.coverage==='Multi-State'){if(t.checked){if(S.states.length>=MAX_STATES){t.checked=false;m.className='cx-msg bad show';m.textContent='Up to '+MAX_STATES+' states in Multi-State. For more, choose Pan India.';return}S.states=[...S.states,t.value]}else S.states=S.states.filter(x=>x!==t.value);pickRefresh()}
 else{S.states=[t.value];pickRefresh();ddSet(false)}upd()}
const catChips=()=>`<div class="cx-chips">${CATS.map(c=>`<button type="button" class="cx-chip tg${S.cats.includes(c)?' on':''}" data-a="cat" data-v="${c}" aria-pressed="${S.cats.includes(c)}"><i class="cx-ci">${S.cats.includes(c)?TICK:CAT_IC[c]}</i>${c}</button>`).join('')}</div>`;
const catsHtml=()=>`<div class="cx-cats${S.errs.cats?' bad':''}" id="cx-cats" role="group" aria-labelledby="cx-s0"><p class="cx-hint" id="cx-catlab">Choose one or more <span class="req" aria-hidden="true">*</span></p>${catChips()}<span class="err" id="cx-e-cats" aria-live="polite">${esc(S.errs.cats||'')}</span></div>`;
function trialSum(edit){const end=addDays(todayS(),TRIAL_DAYS),states_=S.coverage==='Pan India'?'All states & UTs':(S.states.join(', ')||'–');
 return`<div class="cx-sum cx-tsum" id="cx-sum" aria-live="polite"><p class="cx-rt">${S.coverage?esc(S.coverage)+' plan':'Your free plan'}</p><dl><div><dt>Coverage</dt><dd>${esc(states_)}</dd></div><div><dt>Category</dt><dd>${esc(S.cats.join(', ')||'–')}</dd></div><div><dt>Trial ends</dt><dd>${fmtD(end)}</dd></div></dl>
 <div class="cx-total">${edit?'<button type="button" class="cx-edit" data-a="back">Change plan</button>':''}<span>${TRIAL_DAYS}-day access</span><b>Free</b></div></div>`}
const money=price=>({tax:Math.round(price*18)/100,total:Math.round(price*118)/100});
function sumHtml(edit){if(S.mode!=='paid')return'';const price=S.coverage?priceOf(S.coverage,S.duration):null,m=price!=null?money(price):null;
 const states_=S.coverage==='Pan India'?'All states & UTs':(S.states.join(', ')||'–');
 return`<div class="cx-sum" id="cx-sum" aria-live="polite"><dl><div><dt>Plan</dt><dd>${esc(S.coverage||'–')}</dd></div><div><dt>States</dt><dd>${esc(states_)}</dd></div><div><dt>Category</dt><dd>${esc(S.cats.join(', ')||'–')}</dd></div><div><dt>Duration</dt><dd>${esc(S.duration)}</dd></div></dl>
 ${m?`<dl class="cx-amt"><div><dt>Subtotal</dt><dd>${inr(price)}</dd></div><div><dt>GST 18%</dt><dd>${inr(m.tax)}</dd></div></dl>`:''}
 <div class="cx-total"><span>Total</span>${!S.coverage?'<b class="cx-tbd">Select a plan</b>':m?`<b>${inr(m.total)}</b>`:'<b class="cx-tbd">Not available online</b>'}</div>${edit?'<button type="button" class="cx-edit" data-a="back">Change plan</button>':''}</div>`}
/* short total beside the button, used on phones where the summary is hidden */
function footTotal(){const price=S.coverage?priceOf(S.coverage,S.duration):null;
 return`<div class="cx-ftot" id="cx-ftot">${price!=null?`<b>${inr(money(price).total)}</b><small>incl. GST</small>`:'<small>Select a plan</small>'}</div>`}
const payLabel=()=>{const price=priceOf(S.coverage,S.duration);return price!=null?'Pay '+inr(money(price).total):'Pay securely'};
const stepBar=n=>{const L=S.mode==='paid'?['Plan details','Contact details','Payment']:['Select plan','Contact details','Credentials'];
 return`<ol class="cx-steps" aria-label="Progress">${L.map((l,i)=>`<li class="${n===i+1?'cur':n>i+1?'done':''}" ${n===i+1?'aria-current="step"':''}><i>${n>i+1?'✓':i+1}</i><span>${l}</span></li>`).join('')}</ol>`}
const paidHead=(n,title)=>`<header class="cx-h"><h2 id="cx-title" tabindex="-1">${title}</h2><button type="button" class="cx-x" data-a="close" aria-label="Close">×</button></header><ol class="cx-prog" aria-label="Progress">${['Plan','Details','Payment'].map((l,i)=>`<li class="${n===i+1?'cur':n>i+1?'done':''}" ${n===i+1?'aria-current="step"':''}>${l}</li>`).join('')}</ol>`;
const head=(n,title)=>`<header class="cx-h"><div><span class="cx-kick">Step ${n} of 3</span><h2 id="cx-title" tabindex="-1">${title}</h2></div>${S.mode==='trial'&&S.inline?`<span class="cx-free">${GIFT}<span><b>${TRIAL_DAYS}-day</b> free trial</span></span>`:''}<button type="button" class="cx-x" data-a="close" aria-label="Close">×</button></header>${stepBar(n)}`;
const msgBox=()=>`<div class="cx-msg${S.msg?' bad show':''}" role="alert" id="cx-msg">${S.msg}</div>`;
const durHtml=()=>`<div class="cx-dur" id="cx-dur" role="group" aria-label="Duration">${durList(S.coverage).map(([l])=>`<button type="button" data-a="dur" data-v="${l}" aria-pressed="${S.duration===l}" class="${S.duration===l?'on':''}">${l}</button>`).join('')}</div>`;
const planPrice=v=>{const p=priceOf(v,S.duration);return p!=null?inr(p):'–'};
function paidStep1(){return`<form novalidate>${paidHead(1,'Choose your plan')}
 <section aria-labelledby="cx-s0"><h3 id="cx-s0">Project category <span class="cx-sub">Choose one or more</span></h3><div class="cx-cats${S.errs.cats?' bad':''}" id="cx-cats" role="group" aria-labelledby="cx-s0">${catChips()}<span class="err" id="cx-e-cats" aria-live="polite">${esc(S.errs.cats||'')}</span></div></section>
 <section aria-labelledby="cx-s2"><h3 id="cx-s2">Coverage</h3><fieldset class="cx-cov"><legend class="sr">Plan</legend>${COVS.map(([v,l,sm])=>`<label class="cx-opt${S.coverage===v?' on':''}"><input type="radio" name="cx-cov" data-a="cov" value="${v}" ${S.coverage===v?'checked':''}><b>${l}</b><small>${sm}</small><em>${planPrice(v)}</em></label>`).join('')}</fieldset>${pickHtml()}</section>
 <section aria-labelledby="cx-s3"><h3 id="cx-s3">Duration <span class="cx-sub">Prices are before 18% GST</span></h3>${durHtml()}${S.errs.duration?`<span class="err">${esc(S.errs.duration)}</span>`:''}</section>
 ${msgBox()}
 <footer class="cx-f">${footTotal()}<button type="submit" class="btn gold" id="cx-go">Continue <span class="arr" aria-hidden="true">→</span></button></footer></form>`}
function step1Html(){const paid=S.mode==='paid';if(paid)return paidStep1();
 return`<form novalidate>${head(1,paid?'Choose your plan':'Start your free trial')}
 <section aria-labelledby="cx-s0"><h3 id="cx-s0">Project category</h3>${catsHtml()}</section>
 <section aria-labelledby="cx-s2"><h3 id="cx-s2">Plan and coverage</h3><fieldset class="cx-cov"><legend class="sr">Plan</legend>${COVS.map(([v,l,sm])=>`<label class="cx-opt${S.coverage===v?' on':''}"><input type="radio" name="cx-cov" data-a="cov" value="${v}" ${S.coverage===v?'checked':''}><i class="cx-oi">${COV_IC[v]}</i><b>${l}</b><small>${sm}${paid&&priceOf(v,S.duration)!=null?' · '+inr(priceOf(v,S.duration))+' + tax':''}</small></label>`).join('')}</fieldset>${pickHtml()}</section>
 ${msgBox()}
 <footer class="cx-f">${S.inline?`<span class="cx-fnote">${TICK}No payment or card needed</span>`:''}<button type="button" class="btn ghost" data-a="close">Cancel</button><button type="submit" class="btn gold" id="cx-go">Next <span class="arr" aria-hidden="true">→</span></button></footer></form>`}
function step2Html(){const paid=S.mode==='paid',btn=paid?payLabel():'Start my free trial';
 return`<form novalidate>${(paid?paidHead:head)(S.busy?3:2,'Your details')}
 <section aria-labelledby="cx-s1"><h3 id="cx-s1">${paid?'Company and contact':'Company and personal details'}</h3><div class="fgrid">${fld('company','Company name',{req:1,full:1,ac:'organization'})}${fld('first','First name',{req:1,ac:'given-name',max:100})}${fld('last','Last name',{req:1,ac:'family-name',max:100})}${fld('phone','Phone',{req:1,type:'tel',ac:'tel',im:'tel',max:20})}${otpBox()}${fld('email','Email (your login ID)',{req:1,type:'email',ac:'email'})}${fld('email2','Secondary email',{opt:1,type:'email',full:1})}</div></section>
 ${msgBox()}
 <footer class="cx-f"><button type="button" class="btn ghost" data-a="back" ${S.busy?'disabled':''}>← Back</button><button type="submit" class="btn gold" id="cx-go" ${S.busy?'disabled':''}>${S.busy?'<span class="spin" aria-hidden="true"></span> '+(paid?'Please wait…':'Creating your trial…'):esc(btn)+' <span class="arr" aria-hidden="true">→</span>'}</button></footer></form>`}
const ICO={lock:'<path d="M6 11h12v9H6z"/><path d="M9 11V8a3 3 0 0 1 6 0v3"/>',doc:'<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/>',key:'<circle cx="8" cy="15" r="4"/><path d="m11 12 8-8M16 7l2 2"/>',gift:'<path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13"/><path d="M12 7S10 3 8 4s0 3 4 3c4 0 6-2 4-3s-4 3-4 3"/>',call:'<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>'};
const ico=k=>`<svg viewBox="0 0 24 24" aria-hidden="true">${ICO[k]}</svg>`;
const railSum=edit=>S.mode==='paid'?sumHtml(edit):trialSum(edit);/* paid: order summary; trial: purple rail */
function railHtml(){const paid=S.mode==='paid',T=paid?[['lock','Secure payment by Razorpay: UPI, cards or net banking'],['doc','GST invoice with every payment'],['key','Login details the moment you pay']]:[['gift','No payment or card needed'],['key','Login details shown instantly'],['call','Our team calls to help you start']];
 return`<aside class="cx-rail" aria-label="Summary"><div class="cx-brand"><img src="${esc((window.AW_ROOT||'')+'assets/logo.png')}" alt="Askworx" width="90" height="40"></div><span class="cx-kick">${paid?'Askworx subscription':'Free trial · '+TRIAL_DAYS+' days'}</span>${railSum(S.step===2)}<ul class="cx-trust">${T.map(([k,t])=>`<li>${ico(k)}<span>${t}</span></li>`).join('')}</ul></aside>`}
const sideHtml=()=>`<aside class="cx-side" aria-label="Order summary"><img src="${esc((window.AW_ROOT||'')+'assets/logo.png')}" alt="Askworx" width="90" height="40"><h3>Order summary</h3>${sumHtml(S.step===2)}<p class="cx-note2">A new plan starts on the day you pay.<br>Secure payment by Razorpay (UPI, cards, net banking). GST invoice and login details right after payment.</p></aside>`;
const formHtml=()=>{const f=S.step===2?step2Html():step1Html();if(!S.inline&&S.mode==='paid')return`<div class="cx-pay${S.anim?' cx-in':''}"><div class="cx-main">${f}</div>${sideHtml()}</div>`;return S.inline?f:`<div class="cx-shell${S.anim?' cx-in':''}">${railHtml()}<div class="cx-main">${f}</div></div>`};
function doneHtml(){const r=S.result||{},paid=S.mode==='paid',hi=esc(S.first||'there');
 return`<div class="cx-done"><button type="button" class="cx-x" data-a="close" aria-label="Close">×</button><div class="cx-ok" aria-hidden="true"><svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="24"/><path d="M15 27.5l7.2 7.2L37.5 19"/></svg></div><span class="cx-kick">${paid?'Askworx subscription':'Free trial · '+TRIAL_DAYS+' days'}</span><h2 id="cx-title" tabindex="-1">${paid?(r.existing?'Subscription renewed':'Payment successful'):'Your free plan is ready'}</h2>
 <p>${paid?(r.existing?'Hi '+hi+', your subscription is extended until <b>'+fmtD(r.end)+'</b>. Log in with your existing password.':'Hi '+hi+', thank you for subscribing. Your Askworx account is active until <b>'+fmtD(r.end)+'</b>. Here are your login details:'):'Hi '+hi+', welcome to Askworx! Your free trial is active for <b>'+TRIAL_DAYS+' days</b>, until <b>'+fmtD(r.end)+'</b>. Log in with the details below and explore the upcoming projects in your plan.'}</p>
 ${r.password?`<dl class="cx-cred"><div><dt>Login ID (email)</dt><dd><code id="cx-c-e">${esc(r.email)}</code><button type="button" class="btn sm ghost" data-a="copy" data-t="cx-c-e">Copy</button></dd></div><div><dt>Password</dt><dd><code id="cx-c-p">${esc(r.password)}</code><button type="button" class="btn sm ghost" data-a="copy" data-t="cx-c-p">Copy</button></dd></div></dl><p class="muted sm">Please save these now. You can change the password after you log in.${paid?'':' Trial accounts can view projects but cannot download them to Excel. Our team will call you soon to help you get the most from your trial.'}</p>`:`<dl class="cx-cred"><div><dt>Login ID (email)</dt><dd><code>${esc(r.email)}</code></dd></div></dl>`}
 <div class="cx-f"><a class="btn gold" href="${esc((window.AW_ROOT||'')+'login.html')}">Go to login <span class="arr" aria-hidden="true">→</span></a></div></div>`}
function render(){if(!dlg||!S)return;if(dlg!==inlineHost){dlg.classList.toggle('cx-wide',S.view!=='done');dlg.classList.toggle('cx-paid',S.mode==='paid')}const k=S.view+S.step;S.anim=S._k!==k;S._k=k;dlg.innerHTML=S.view==='done'?doneHtml():formHtml()}

/* ---------- events ---------- */
function onClick(e){const b=e.target.closest('[data-a]');if(!b||!S||S.busy&&b.dataset.a!=='copy')return;const a=b.dataset.a;
 if(a==='close')close();
 else if(a==='back'){if(S.busy)return;S.step=1;S.errs={};S.msg='';render();top()}
 else if(a==='cat'){const v=b.dataset.v;S.cats=S.cats.includes(v)?S.cats.filter(x=>x!==v):CATS.filter(x=>x===v||S.cats.includes(x));delete S.errs.cats;$('#cx-cats').outerHTML=catsHtml();upd()}
 else if(a==='dur'){S.duration=b.dataset.v;delete S.errs.duration;refreshPrices();upd();const x=$('#cx-dur button.on');x&&x.focus({preventScroll:true})}
 else if(a==='ddtoggle')ddSet(!S.dd,true)
 else if(a==='otpsend')otpSend(b)
 else if(a==='otpverify')otpVerify(b)
 else if(a==='unstate'){S.states=S.states.filter(s=>s!==b.dataset.v);pickRefresh();upd()}
 else if(a==='copy'){const t=document.getElementById(b.dataset.t);try{navigator.clipboard.writeText(t.textContent);b.textContent='Copied'}catch(x){const r=document.createRange();r.selectNodeContents(t);getSelection().removeAllRanges();getSelection().addRange(r);b.textContent='Selected'}setTimeout(()=>b.textContent='Copy',1600)}}
function onInput(e){const t=e.target;if(!S)return;
 if(t.dataset.a==='cov'){S.coverage=t.value;S.states=S.coverage==='Pan India'?[]:S.coverage==='State'?S.states.slice(0,1):S.states;delete S.errs.states;$$('.cx-opt',dlg).forEach(l=>l.classList.toggle('on',l.contains(t)));S.q='';S.dd=S.coverage!=='Pan India';$('#cx-pick').outerHTML=pickHtml();refreshPrices();upd();if(S.dd)ddSet(true,false);return}
 if(t.dataset.a==='st'){if(e.type==='change')ddPick(t);return}
 if(t.id==='cx-ddq'){S.q=t.value;const u=document.getElementById('cx-ddl');if(u)u.innerHTML=ddList();return}
 const k=t.dataset.k;if(!k)return;S[k]=t.value;if(k==='phone')otpReset();if(S.msg){S.msg='';const mm=$('#cx-msg');if(mm){mm.className='cx-msg';mm.textContent=''}}if(S.errs[k]){delete S.errs[k];const f=t.closest('.fld');f&&f.classList.remove('bad');const er=f&&f.querySelector('.err');er&&(er.textContent='')}}
function upd(){const el=$('#cx-sum');if(el)el.outerHTML=railSum(S.step===2);const t=$('#cx-ftot');if(t)t.outerHTML=footTotal()}
function refreshPrices(){if(S.mode!=='paid')return;if(!durList(S.coverage).some(d=>d[0]===S.duration))S.duration='1 Year';
 $$('.cx-opt',dlg).forEach(l=>{const em=l.querySelector('em');if(em)em.textContent=planPrice(l.querySelector('input').value)});
 const d=$('#cx-dur');if(d)d.outerHTML=durHtml()}

/* ---------- phone OTP ---------- */
const ph10=()=>S.phone.replace(/[\s()-]/g,'');
const phOk=()=>/^\+?\d{10,15}$/.test(ph10());
const verified=()=>!!S.otpTok&&S.otpPhone===ph10();
function otpInner(){if(!OTPREQ)return'';
 if(verified())return`<span class="cx-ver">✓ Phone number verified</span>`;
 const m=S.otpMsg?`<span class="cx-otpmsg${S.otpBad?' bad':''}" aria-live="polite">${esc(S.otpMsg)}</span>`:'';
 const e=S.errs.otp?`<span class="err">${esc(S.errs.otp)}</span>`:'';
 if(!S.otpSent)return`<div class="cx-otprow"><button type="button" class="btn ghost sm" data-a="otpsend" ${S.otpBusy?'disabled':''}>${S.otpBusy?'Sending…':'Send OTP to verify phone'}</button><span class="muted sm">We text a 6-digit code to this number.</span></div>${m}${e}`;
 return`<div class="cx-otprow"><input id="cx-otpcode" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="6-digit OTP" aria-label="OTP"><button type="button" class="btn gold sm" data-a="otpverify" ${S.otpBusy?'disabled':''}>${S.otpBusy?'Checking…':'Verify'}</button><button type="button" class="cx-edit" data-a="otpsend">Resend OTP</button></div>${m}${e}`}
const otpBox=()=>OTPREQ?`<div class="fld full cx-otp" id="cx-otp">${otpInner()}</div>`:'';
const otpRefresh=()=>{const el=document.getElementById('cx-otp');if(el)el.innerHTML=otpInner()};
function otpReset(){if(!OTPREQ)return;if(S.otpTok&&S.otpPhone!==ph10()||S.otpSent&&S.otpPhone!==ph10()){S.otpTok='';S.otpSent=false;S.otpMsg='';otpRefresh()}}
async function otpStatus(){if(OTPREQ!==null)return OTPREQ;try{const r=await AWPUB.fn('public-checkout',{action:'otp_status'});OTPREQ=!!(r.ok&&r.data&&r.data.required)}catch(e){OTPREQ=false}return OTPREQ}
async function otpSend(){if(!phOk()){S.errs.phone='Enter a valid phone number with 10 to 15 digits.';S.otpMsg='';keepRender();return}
 delete S.errs.phone;S.otpBusy=true;S.otpMsg='';S.errs.otp='';otpRefresh();
 try{const r=await AWPUB.fn('public-checkout',{action:'send_otp',phone:ph10()});S.otpBusy=false;
  if(r.ok){S.otpSent=true;S.otpPhone=ph10();S.otpBad=false;S.otpMsg='OTP sent to '+ph10()+'.'}else{S.otpBad=true;S.otpMsg=(r.data&&r.data.error)||'Could not send the OTP. Please try again.'}}
 catch(e){S.otpBusy=false;S.otpBad=true;S.otpMsg='Could not reach the server. Please try again.'}otpRefresh();const c=document.getElementById('cx-otpcode');c&&c.focus()}
async function otpVerify(){const c=document.getElementById('cx-otpcode'),code=(c&&c.value||'').trim();if(!/^\d{4,8}$/.test(code)){S.otpBad=true;S.otpMsg='Enter the code we sent you.';otpRefresh();return}
 S.otpBusy=true;S.otpMsg='';otpRefresh();
 try{const r=await AWPUB.fn('public-checkout',{action:'verify_otp',phone:ph10(),code});S.otpBusy=false;
  if(r.ok&&r.data.token){S.otpTok=r.data.token;S.otpPhone=ph10();S.otpMsg='';delete S.errs.otp}else{S.otpBad=true;S.otpMsg=(r.data&&r.data.error)||'That code is not correct.'}}
 catch(e){S.otpBusy=false;S.otpBad=true;S.otpMsg='Could not reach the server. Please try again.'}otpRefresh()}

/* ---------- validate / submit ---------- */
function validate1(){const e={};
 if(!S.coverage)e.states='Choose State, Multi-State or Pan India.';
 if(S.coverage==='State'&&S.states.length!==1)e.states='Select one state.';
 if(S.coverage==='Multi-State'&&S.states.length<2)e.states='Select at least two states.';
 if(S.coverage==='Multi-State'&&S.states.length>MAX_STATES)e.states='Multi-State allows up to '+MAX_STATES+' states. For more, choose Pan India.';
 if(!S.cats.length)e.cats='Select at least one category.';
 if(S.mode==='paid'&&priceOf(S.coverage,S.duration)==null)e.duration='This plan is not available online. Please contact us.';
 return e}
function validate2(){const e={},ph=S.phone.replace(/[\s()-]/g,'');
 if(!S.company.trim())e.company='Enter the company name.';if(!S.first.trim())e.first='Enter your first name.';if(!S.last.trim())e.last='Enter your last name.';
 if(!/^\+?\d{10,15}$/.test(ph))e.phone='Enter a valid phone number with 10 to 15 digits.';
 if(!EMAIL.test(S.email.trim()))e.email='Enter a valid email address, for example name@company.com.';
 if(S.email2.trim()&&!EMAIL.test(S.email2.trim()))e.email2='Enter a valid email address.';
 if(OTPREQ&&!verified())e.otp='Please verify your phone number with the OTP.';
 return e}
const payload=()=>({otp_token:S.otpTok,company:S.company.trim(),first_name:S.first.trim(),last_name:S.last.trim(),phone:S.phone.replace(/[\s()-]/g,''),email:S.email.trim().toLowerCase(),email2:S.email2.trim().toLowerCase(),coverage:S.coverage,states:S.coverage==='Pan India'?[]:S.states,categories:S.cats,duration:S.duration,remark:S.remark.trim()});
/* the pop-up is a native dialog and always sits on top, so it is hidden while the Razorpay window is open */
function hideDlg(){if(S&&dlg&&dlg!==inlineHost&&dlg.open){S.paying=true;dlg.close()}}
function showDlg(){if(S)S.paying=false;if(dlg&&dlg!==inlineHost&&!dlg.open)dlg.showModal()}
function fail(m){S.busy=false;S.msg=esc(m);keepRender()}
function keepRender(){const y=dlg.scrollTop;render();dlg.scrollTop=y;const first=dlg.querySelector('.fld.bad input,.bad input,#cx-msg.show');first&&first.focus&&first.focus({preventScroll:false})}
function top(){const t=$('#cx-title');if(dlg===inlineHost)return;dlg.scrollTop=0;t&&t.focus({preventScroll:true})}
async function go(){if(!S||S.busy)return;S.msg='';
 if(S.step===1){S.errs=validate1();if(Object.keys(S.errs).length){S.msg='Please correct the highlighted fields.';keepRender();return}await otpStatus();S.step=2;S.errs={};if(S.inline){S.inline=false;S.form=null;const keep=S;if(inlineHost)inlineHost.innerHTML='<div class="cx-load">Continue in the window that just opened…</div>';ensure();S=keep;dlg=popup;lastFocus=document.activeElement;dlg.innerHTML='';if(!dlg.open)dlg.showModal();document.documentElement.classList.add('cx-open')}render();top();return}
 S.errs=validate2();
 if(Object.keys(S.errs).length){S.msg='Please correct the highlighted fields.';keepRender();return}
 const e1=validate1();if(Object.keys(e1).length){S.step=1;S.errs=e1;S.msg='Please check your plan and coverage.';render();top();return}
 S.busy=true;render();
 try{if(!window.AWPUB||!AWPUB.fn)throw new Error('offline');
  if(S.mode==='trial'){const r=await AWPUB.fn('public-checkout',{action:'trial',...payload()});
   if(!r.ok)return fail(r.data.error||'We could not create your trial just now. Please try again or call us.');
   S.result=r.data;S.view='done';S.busy=false;render();msgForm(`Your ${TRIAL_DAYS}-day trial is ready. Your login details are shown on screen.`);return}
  const o=await AWPUB.fn('public-checkout',{action:'create_order',...payload()});
  if(!o.ok)return fail(o.data.error||'We could not start the payment. Please try again.');
  await razorpay(o.data)}
 catch(x){fail('We could not reach the server. Please check your connection and try again, or call +91 82692 94031.')}}
function msgForm(t){const m=S&&S.form&&S.form.querySelector('.fmsg');if(m){m.className='fmsg ok show';m.innerHTML='<span aria-hidden="true">✓</span><span>'+esc(t)+'</span>'}}
function loadRzp(){return new Promise((res,rej)=>{if(window.Razorpay)return res();const s=document.createElement('script');s.src='https://checkout.razorpay.com/v1/checkout.js';s.onload=res;s.onerror=()=>rej(new Error('rzp'));document.head.append(s)})}
async function razorpay(o){try{await loadRzp()}catch(e){return fail('The payment window could not load. Please check your connection and try again.')}
 const p=payload();
 rzp=new window.Razorpay({key:o.key,amount:o.amount,currency:o.currency,order_id:o.order_id,name:'Askworx',description:`${p.coverage} subscription · ${p.duration}`,prefill:{name:o.name,email:o.email,contact:o.phone},notes:{company:p.company},theme:{color:'#AC7529'},
  modal:{ondismiss:()=>{showDlg();if(S&&S.view==='form'&&S.busy){S.busy=false;S.msg='Payment was not completed. You have not been charged. You can try again.';keepRender()}}},
  handler:async resp=>{showDlg();S.busy=true;S.msg='';render();
   try{const r=await AWPUB.fn('public-checkout',{action:'verify',razorpay_order_id:resp.razorpay_order_id,razorpay_payment_id:resp.razorpay_payment_id,razorpay_signature:resp.razorpay_signature});
    if(!r.ok){S.busy=false;S.msg=esc(r.data.error||'We could not confirm your payment. If money was deducted, please contact us with payment ID '+resp.razorpay_payment_id+'.');keepRender();return}
    S.result=r.data;S.view='done';S.busy=false;render()}
   catch(x){S.busy=false;S.msg='We could not confirm your payment right now. If money was deducted, please contact us with payment ID '+esc(resp.razorpay_payment_id)+'.';keepRender()}}});
 rzp.on('payment.failed',r=>{if(S){S.busy=false;S.msg=esc((r&&r.error&&r.error.description)||'The payment failed. Please try again.');keepRender()}});
 hideDlg();rzp.open()}

/* ---------- public hooks ---------- */
document.addEventListener('click',e=>{const t=e.target.closest('[data-subscribe]');if(!t||e.defaultPrevented||e.metaKey||e.ctrlKey)return;e.preventDefault();
 const k=document.querySelector('.dur button[aria-pressed="true"]'),dur=k?{price_6m:'6 Months',price_1y:'1 Year',price_2y:'2 Years',price_3y:'3 Years',price_5y:'5 Years'}[k.dataset.k]:null;
 open({mode:'paid',coverage:t.dataset.subscribe||'',duration:dur||'1 Year'})},true);
document.addEventListener('click',e=>{const t=e.target.closest('[data-trial-open]');if(!t||e.defaultPrevented||e.metaKey||e.ctrlKey)return;e.preventDefault();
 const q=new URLSearchParams(location.search).get('plan'),cov=q?({'State':'State','Multi State':'Multi-State','Multi-State':'Multi-State','India':'Pan India','Pan India':'Pan India'})[q]:undefined;
 open({mode:'trial',coverage:cov||'',form:t.closest('.trialcard')})},true);
document.querySelectorAll('.trialcard').forEach(mountInline);
window.AWCHECKOUT={open,close};
})();

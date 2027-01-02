/* RERA projects: Excel reader mapping and the detail view. Shared by the admin panel and the customer portal. */
(()=>{'use strict';
const HEAD=['Project Id','Project Title','Srctor','Project Type','Project State','Project District','Project City/Town','Project Address','Project Postal Code','Project Cost (Cr)','Project Area (SqM)','Project Start Date','Project Approval Date','Project End Date','Blocks/Units/Flats','Total Units','Promoroe Company name','Promotor Type','Promotor Website','Promotor Address','Promotor Name','Mobile 1','Mobile 2','Mobile 3','Mobile 4','Email','Email 2',
 'Partner name','Mobile','Email',...[2,3,4,5].flatMap(n=>[`Partner ${n} name`,`Partner ${n} Mobile`,`Partner ${n} Email`]),'Other Partners','Architect Company Name','Architech Name','Architect Phone','Architect Email','Architect Address','Architect Licence No','Structural Engineer Name','Structural Engineer Phone','Structural Engineer Email','Contractor Name','Contractor Phone','Contractor Email'];
const norm=s=>String(s||'').toLowerCase().replace(/[^a-z]/g,'');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>{const n=typeof v==='number'?v:parseFloat(String(v??'').replace(/,/g,''));return isFinite(n)&&n>0?n:0};
const list=(v,re)=>String(v??'').split(re).map(x=>x.trim()).filter(x=>x&&x!=='-');
/* website categories are Industrial / Residential / Commercial / Government: plots and villas count as Residential */
const catOf=c=>{const s=String(c||'').toLowerCase();if(/mixed/.test(s)||(/resid/.test(s)&&/commer/.test(s)))return'Residential & Commercial';if(/commer/.test(s))return'Commercial';if(/industr/.test(s))return'Industrial';if(/gov/.test(s))return'Government';return s?'Residential':''};
const statusOf=(start,end,today)=>end&&end<today?'Completed':start?(start>today?'Upcoming':'Under Construction'):'Planning';
const idOf=code=>'rera-'+String(code).toLowerCase().replace(/[^a-z0-9]+/g,'-');
/* contact n: 1 the promoter, 2 the second contact of older files, 3-7 partners 1-5.
   Each number and email remembers its column (pk, ek), so hiding a column in Settings hides exactly that one. */
const CONTACT=[{n:1,name:'p1',role:'role',ph:['ph1','mb2','mb3','mb4'],em:['em1','em1b']},{n:2,name:'p2',ph:['ph2','ph3'],em:['em2']},...[1,2,3,4,5].map(i=>({n:i+2,name:'pt'+i+'n',ph:['pt'+i+'m'],em:['pt'+i+'e']}))];
const ENGINEER=[{t:'arch',role:'Architect',name:'arn',firm:'arco',ph:'arph',em:'arem',address:'arad',licence:'arlic'},{t:'struct',role:'Structural engineer',name:'sen',ph:'seph',em:'seem'},{t:'con',role:'Contractor',name:'con',ph:'coph',em:'coem'}];
const digits=p=>String(p).replace(/\D/g,'').slice(-10);
const goodPhone=p=>{const d=p.replace(/\D/g,'');return d.length>=6&&!/^(\d)\1+$/.test(d)};
/* rows[0] is the heading row. Column names come from the lead format (Settings > Lead format); repeated headings are matched in order. */
function parse(rows,{fixText,parseDate,today,format}){
 const F=format||AWFormat.get('rera'),C=AWFormat.match('rera',F,rows[0]),colName=k=>F.fields.find(f=>f.k===k).col;
 if(C.code<0||C.title<0||C.state<0)throw new Error(`This does not look like a RERA file. It needs the columns “${colName('code')}”, “${colName('title')}” and “${colName('state')}”. Use the headings of the RERA example file.`);
 const out=[],skipped=[],seen=new Map();
 rows.slice(1).forEach((r,i)=>{if(!r.some(x=>String(x??'').trim()))return;
  const g=k=>C[k]===undefined||C[k]<0?'':(r[C[k]]??''),t=k=>{const v=fixText(g(k));return v==='-'?'':v};
  const code=t('code');if(!code){skipped.push(i+2);return}
  /* every number / email of the given columns once, with the column it came from */
  const pick=(keys,re,ok,id,seenSet)=>{const v=[],k=[];for(const key of keys)for(const x of list(g(key),re).map(x=>x.replace(/\.0$/,''))){if(!ok(x)||seenSet.has(id(x)))continue;seenSet.add(id(x));v.push(x);k.push(key)}return[v,k]};
  const contacts=[];
  for(const c of CONTACT){const name=t(c.name),[phones,pk]=pick(c.ph,/[,;\/|\n]+/,goodPhone,digits,new Set()),[emails,ek]=pick(c.em,/[,;\/|\s]+/,x=>x.includes('@'),x=>x.toLowerCase(),new Set());
   if(!name&&!phones.length&&!emails.length)continue;
   const main=contacts[0];/* a partner row that only repeats the promoter adds nothing */
   if(c.n>2&&main&&main.n===1&&name.toLowerCase()===main.name.toLowerCase()&&phones.every(x=>main.phones.some(y=>digits(y)===digits(x)))&&emails.every(x=>main.emails.some(y=>y.toLowerCase()===x.toLowerCase())))continue;
   contacts.push({n:c.n,name,role:c.role?t(c.role):'',phones,emails,pk,ek})}
  const engineers=ENGINEER.map(e=>({t:e.t,name:t(e.name),firm:e.firm?t(e.firm):'',phones:pick([e.ph],/[,;\/|\n]+/,goodPhone,digits,new Set())[0],emails:pick([e.em],/[,;\/|\s]+/,x=>x.includes('@'),x=>x.toLowerCase(),new Set())[0],address:e.address?t(e.address):'',licence:e.licence?t(e.licence):''}))
   .filter(e=>e.name||e.firm||e.phones.length||e.emails.length||e.address||e.licence);
  const start=parseDate(g('start')),end=parseDate(g('end')),approved=parseDate(g('approved')),ptag=t('cat'),sector=t('sector');
  let cat=catOf(ptag)||catOf(sector);if(cat==='Residential'&&!/resid|villa/i.test(ptag)&&/commer/i.test(sector))cat='Commercial';
  const units=Math.round(num(g('units'))),area=num(g('area')),who=e=>e?[e.name,e.firm].filter(Boolean).join(', '):'';
  const rera={category:ptag,sector,area,units,blocks:t('blocks'),district:t('district'),pincode:t('pincode'),start,end,approved,address:t('address'),promoter:{name:t('company'),type:t('ptype'),website:t('web'),office:t('office')},contacts,others:t('others'),engineers};
  /* ptag, area, units and appr are repeated outside "rera" so the list card can show them on a trial lead that is not opened yet */
  const l={src:'rera',id:idOf(code),code,title:t('title')||rera.promoter.name||'Project '+code,cost:Math.round(num(g('cost'))*100)/100,state:t('state'),city:t('city')||rera.district,country:'India',place:rera.address,
   contact:contactText(contacts)+(rera.others?'\n\nOther partners: '+rera.others:''),
   cats:cat?[cat]:[],category:cat,ptag,area,units,appr:approved,industry:'',product:'',cap:'',contractor:who(engineers.find(e=>e.t==='con')),constr:'',architect:who(engineers.find(e=>e.t==='arch')),details:rera.promoter.name?'Promoter: '+rera.promoter.name:'',
   status:statusOf(start,end,today),close:end,upd:approved||today,rera,x:AWFormat.extras('rera',F,C,r,{fixText,parseDate})};
  if(seen.has(l.id))out[seen.get(l.id)]=l;else{seen.set(l.id,out.length);out.push(l)}});
 return{out,skipped,missing:Object.keys(C).filter(k=>C[k]<0),missingCols:AWFormat.missingCols('rera',F,C)}}
/* importing a file that lacks some columns: the project keeps what it already had for them */
function keep(old,n,missing,today){const m=new Set(missing),o=old.rera||{},r={...n.rera,promoter:{...n.rera.promoter}},op=o.promoter||{};
 for(const[k,p]of[['cat','category'],['sector','sector'],['area','area'],['units','units'],['blocks','blocks'],['district','district'],['address','address'],['pincode','pincode'],['start','start'],['approved','approved'],['end','end'],['others','others']])if(m.has(k)&&o[p]!==undefined)r[p]=o[p];
 for(const[k,p]of[['company','name'],['ptype','type'],['web','website'],['office','office']])if(m.has(k)&&op[p]!==undefined)r.promoter[p]=op[p];
 for(const k of['cost','city','title'])if(m.has(k)&&old[k]!==undefined)n[k]=old[k];
 if(m.has('cat')){n.category=old.category;n.cats=old.cats;n.ptag=r.category}
 if(m.has('area'))n.area=r.area;if(m.has('units'))n.units=r.units;if(m.has('approved'))n.appr=r.approved;
 if(m.has('address'))n.place=old.place;if(m.has('end'))n.close=old.close;if(m.has('company'))n.details=old.details;
 const by=(a,i)=>(a||[]).find((c,j)=>(c.n||j+1)===i)||{};
 r.contacts=CONTACT.map(d=>{const a=by(o.contacts,d.n),b=by(n.rera.contacts,d.n);
  const join=(list,keys,cols)=>{const v=[...(b[list]||[])],k=[...(b[keys]||[])];(a[list]||[]).forEach((x,i)=>{const col=(a[keys]||[])[i]||cols[0];if(m.has(col)&&!v.includes(x)){v.push(x);k.push(col)}});return[v,k]};
  const[phones,pk]=join('phones','pk',d.ph),[emails,ek]=join('emails','ek',d.em);
  return{n:d.n,name:(m.has(d.name)?a.name:b.name)||'',role:d.role?(m.has(d.role)?a.role:b.role)||'':'',phones,emails,pk,ek}}).filter(c=>c.name||c.phones.length||c.emails.length);
 r.engineers=ENGINEER.map(d=>{const a=(o.engineers||[]).find(e=>e.t===d.t)||{},b=(n.rera.engineers||[]).find(e=>e.t===d.t)||{};
  const f=(key,col,none)=>(col&&m.has(col)?a[key]:b[key])||none;
  return{t:d.t,name:f('name',d.name,''),firm:f('firm',d.firm,''),phones:f('phones',d.ph,[]),emails:f('emails',d.em,[]),address:f('address',d.address,''),licence:f('licence',d.licence,'')}}).filter(e=>e.name||e.firm||e.phones.length||e.emails.length||e.address||e.licence);
 const who=t=>{const e=r.engineers.find(x=>x.t===t);return e?[e.name,e.firm].filter(Boolean).join(', '):''};n.architect=who('arch');n.contractor=who('con');
 n.contact=contactText(r.contacts)+(r.others?'\n\nOther partners: '+r.others:'');n.rera=r;n.status=statusOf(r.start,r.end,today);return n}

// ---- detail view ----
const P={build:'M5 3h14v18H5zM9 7h1M14 7h1M9 11h1M14 11h1M9 15h1M14 15h1M10 21v-3h4v3',doc:'M6 3h9l4 4v14H6zM14 3v5h5M9 13h6M9 17h6',bag:'M3 8h18v12H3zM8 8V5h8v3M3 13h18',ph:'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z',mail:'M3 5h18v14H3zM3 7l9 6 9-6',chat:'M4 20l1.5-4.5A8 8 0 1 1 8.5 18.5z',copy:'M9 9h11v11H9zM5 15H4V4h11v1',map:'M3 7l6-3 6 3 6-3v13l-6 3-6-3-6 3zM9 4v13M15 7v13',pin:'M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11zM12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',star:'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',l:'M14 6l-6 6 6 6',r:'M10 6l6 6-6 6',x:'M6 6l12 12M18 6L6 18'};
const ic=n=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`;
const day=s=>s?new Date(s+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):'';
const span=(a,b)=>{const x=new Date(a),y=new Date(b);let m=(y.getUTCFullYear()-x.getUTCFullYear())*12+y.getUTCMonth()-x.getUTCMonth();if(y.getUTCDate()<x.getUTCDate())m--;if(m<1)return'under a month';const Y=Math.floor(m/12),M=m%12;return[Y?Y+(Y>1?' years':' year'):'',M?M+(M>1?' months':' month'):''].filter(Boolean).join(' ')};
const val=(l,v,cls='')=>`<div class="rr-f ${cls}"><small>${l}</small>${v?`<b>${esc(v)}</b>`:'<b class="rr-nil">Not given</b>'}</div>`;
const copyBtn=(text,label)=>`<button type="button" class="rr-ib" data-rr="copy" data-v="${esc(text)}" aria-label="Copy ${esc(label)}" title="Copy">${ic('copy')}</button>`;
/* one phone number or email as a row of a person card: value, then call / WhatsApp / mail / copy */
function phoneRow(p,label){const d=p.replace(/\D/g,''),ten=d.length>=10?d.slice(-10):'',mob=/^[6-9]/.test(ten)&&(d.length===10||(d.length===12&&d.startsWith('91'))||(d.length===11&&d[0]==='0'));
 return`<div class="rr-cr"><span class="rr-cv">${label?`<small>${esc(label)}</small>`:''}<span class="rr-num">${esc(mob?ten.slice(0,5)+' '+ten.slice(5):p)}</span></span><a class="rr-mb dark" href="tel:${mob?'+91'+ten:esc(p.replace(/[^\d+]/g,''))}" aria-label="Call" title="Call">${ic('ph')}</a>${mob?`<a class="rr-mb wa" href="https://wa.me/91${ten}" target="_blank" rel="noopener" aria-label="WhatsApp" title="WhatsApp">${ic('chat')}</a>`:''}${copyBtn(p,'phone number')}</div>`}
const mailRow=(m,label)=>`<div class="rr-cr"><span class="rr-cv">${label?`<small>${esc(label)}</small>`:''}<span class="rr-mail">${esc(m)}</span></span>${/^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(m)?`<a class="rr-mb" href="mailto:${esc(m)}" aria-label="Write email" title="Write email">${ic('mail')}</a>`:''}${copyBtn(m,'email')}</div>`;
const initials=n=>String(n).replace(/[^\p{L}\p{N} ]/gu,' ').trim().split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase()||'?';
const person=(name,role,rows='')=>`<div class="rr-box">${name?`<div class="rr-who"><span class="rr-av">${esc(initials(name))}</span><div><b>${esc(name)}</b>${role?`<small>${esc(role)}</small>`:''}</div></div>`:role?`<div class="rr-who"><div><b>${esc(role)}</b></div></div>`:''}${rows}</div>`;
/* opts: {pos:'3 of 556', prev, next, star: true|false|null, locked, format} */
const ICON={details:'doc',promoter:'bag',engineers:'build',contacts:'ph'};
const ROLE=n=>n===1?'Promoter':n===2?'Second contact':'Partner '+(n-2);
/* the contacts as the format allows them to be seen */
function seenContacts(r,show){const on=k=>show[k]!==0;return(r.contacts||[]).map((c,i)=>{const n=c.n||i+1,d=CONTACT[n-1]||CONTACT[0];
 const part=(list,keys,cols)=>(c[list]||[]).filter((x,j)=>c[keys]?on(c[keys][j]):cols.some(on));
 return{n,name:on(d.name)?c.name:'',role:d.role&&on(d.role)?c.role:'',phones:part('phones','pk',d.ph),emails:part('emails','ek',d.em)}}).filter(c=>c.name||c.phones.length||c.emails.length)}
function seenEngineers(r,show){const on=k=>k&&show[k]!==0;return(r.engineers||[]).map(e=>{const d=ENGINEER.find(x=>x.t===e.t)||ENGINEER[0];
 return{role:d.role,name:on(d.name)?e.name:'',firm:on(d.firm)?e.firm:'',phones:on(d.ph)?e.phones||[]:[],emails:on(d.em)?e.emails||[]:[],address:on(d.address)?e.address:'',licence:on(d.licence)?e.licence:''}}).filter(e=>e.name||e.firm||e.phones.length||e.emails.length||e.address||e.licence)}
const contactText=list=>list.map(c=>[c.name+(c.role?' ('+c.role+')':''),(c.phones||[]).join(', '),(c.emails||[]).join(', ')].filter(Boolean).join('\n')).join('\n\n');
function detail(p,opts={}){const r=p.rera||{},pr=r.promoter||{},F=opts.format||AWFormat.get('rera'),where=[...new Set([p.city,r.district,p.state].filter(Boolean))].join(', ');
 const nav=(opts.pos?`<span class="rr-pos">${esc(opts.pos)}</span><button type="button" class="rr-nb" data-rr="prev" aria-label="Previous project" ${opts.prev?'':'disabled'}>${ic('l')}</button><button type="button" class="rr-nb" data-rr="next" aria-label="Next project" ${opts.next?'':'disabled'}>${ic('r')}</button>`:'')+(opts.star==null?'':`<button type="button" class="rr-nb${opts.star?' on':''}" data-rr="star" aria-pressed="${!!opts.star}" aria-label="Shortlist this project">${ic('star')}</button>`)+`<button type="button" class="rr-nb dark" data-rr="close" aria-label="Close">${ic('x')}</button>`;
 const head=`<header class="rr-head"><div><h2>${esc(p.title)}</h2><p>${ic('pin')}${esc(where||'–')}</p></div><nav>${nav}</nav></header>`;
 if(opts.locked)return`<div class="rr">${head}<div class="rr-card rr-lock"><h3>This project is locked</h3><p>Opening it uses one of your free trial opens.</p><button type="button" class="rr-pill dark" data-rr="open">Open this project</button></div></div>`;
 const today=new Date().toISOString().slice(0,10),{start:s,end:e}=r,show={};F.fields.forEach(f=>show[f.k]=f.show);
 const site=[r.address,p.city,r.district,p.state,r.pincode].filter(Boolean).join(', '),contacts=seenContacts(r,show),engineers=seenEngineers(r,show);
 const others=show.others!==0?String(r.others||'').split(/[;\n]+/).map(x=>x.trim()).filter(Boolean):[];
 let timeDone=0,whoDone=0,engDone=0;
 const people=()=>contacts.map(c=>person(c.name,c.role||ROLE(c.n),c.phones.map(x=>phoneRow(x)).join('')+c.emails.map(x=>mailRow(x)).join(''))).join('')
  +(others.length?`<div class="rr-box"><div class="rr-who"><div><b>Other partners</b></div></div>${others.map(x=>`<div class="rr-sm">${esc(x)}</div>`).join('')}</div>`:'');
 const small=(l,v)=>v?`<div class="rr-sm"><em>${l}</em> ${esc(v)}</div>`:'';
 const eng=()=>engineers.map(x=>person(x.name||x.firm,x.role,x.phones.map(v=>phoneRow(v)).join('')+x.emails.map(v=>mailRow(v)).join('')+small('Firm',x.name?x.firm:'')+small('Address',x.address)+small('Licence no.',x.licence))).join('');
 const time=()=>{const a=show.start?s:'',b=show.end?e:'';if(!a&&!b)return'';const w=a&&b&&b>a?Math.max(0,Math.min(100,(Date.parse(today)-Date.parse(a))/(Date.parse(b)-Date.parse(a))*100)):0;
  const note=a&&b&&b>a?`${span(a,b)} in total. ${b<today?'The end date has passed.':a>today?'Not started yet.':span(today,b)+' left.'}`:'',lab=k=>F.fields.find(f=>f.k===k).label;
  return`<div class="rr-time"><div class="rr-row"><span>${show.start?(a?esc(lab('start'))+' '+day(a):'Start date not given'):''}</span><span>${show.end?(b?esc(lab('end'))+' '+day(b):'End date not given'):''}</span></div><div class="rr-bar"><i style="width:${a&&b?Math.max(3,w):0}%"></i></div>${note?`<small>${note}</small>`:''}</div>`};
 const stat=(l,v,sub)=>`<div class="rr-stat"><small>${esc(l)}</small>${v?`<b>${esc(v)}</b>`:'<b class="rr-nil">Not given</b>'}${sub?`<span>${esc(sub)}</span>`:''}</div>`;
 const link=(l,w)=>{const u=/^https?:\/\//i.test(w)?w:/^www\./i.test(w)?'https://'+w:'';return u?`<div class="rr-f"><small>${esc(l)}</small><b><a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(w)}</a></b></div>`:val(esc(l),w)};
 /* one detail as [group, html]; neighbours of the same group share a grid */
 const part=f=>{const l=f.label,k=f.k;
  if(k==='title')return null;
  if(k==='cost')return['stats',stat(l,p.cost?'₹'+p.cost.toLocaleString('en-IN')+' Cr':'',p.cost?'₹'+Math.round(p.cost*1e7).toLocaleString('en-IN'):'')];
  if(k==='area')return['stats',stat(l,r.area?r.area.toLocaleString('en-IN')+' sq m':'',r.area?(Math.round(r.area/4046.86*100)/100).toLocaleString('en-IN')+' acre':'')];
  if(k==='units')return r.units?['stats',stat(l,r.units.toLocaleString('en-IN'),'')]:null;
  if(k==='start'||k==='end'){if(timeDone)return null;timeDone=1;return['time',time()]}
  if(k==='code')return['rows',val(esc(l),p.code)];
  if(k==='sector')return r.sector?['rows',val(esc(l),r.sector)]:null;
  if(k==='cat')return['rows',val(esc(l),r.category)];
  if(k==='approved')return['rows',val(esc(l),day(r.approved))];
  if(k==='blocks')return r.blocks?['rows',val(esc(l),r.blocks,'wide')]:null;
  if(k==='district')return['rows',val(esc(l),r.district)];
  if(k==='city')return['rows',val(esc(l),p.city)];
  if(k==='state')return['rows',val(esc(l),p.state)];
  if(k==='pincode')return['rows',val(esc(l),r.pincode)];
  if(k==='address')return['wide',`<div class="rr-f"><small>${esc(l)}</small><b>${esc(r.address||'Not given')}${r.address?` <a class="rr-pill" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(site)}" target="_blank" rel="noopener noreferrer">${ic('map')}Map</a>`:''}</b></div>`];
  if(k==='company')return['wide',`<p class="rr-co">${esc(pr.name||'Not given')}</p>`];
  if(k==='ptype')return pr.type?['rows',val(esc(l),pr.type,'wide')]:null;
  if(k==='web')return pr.website?['rows',link(l,pr.website).replace('rr-f"','rr-f wide"')]:null;
  if(k==='office')return pr.office?['wide',val(esc(l),pr.office)]:null;
  if(AWFormat.ENG.includes(k)){if(engDone)return null;engDone=1;return['eng',eng()]}
  if(!AWFormat.isCustom('rera',k)){if(whoDone)return null;whoDone=1;return['people',people()]}
  const v=(p.x||{})[k]??'',t=AWFormat.show(f,v),many=String(v).split(f.look==='phone'?/[,;\/|\n]+/:/[,;\/|\s]+/).map(x=>x.trim()).filter(Boolean);
  if(f.look==='tile'||f.look==='money')return['stats',stat(l,t,'')];
  if(f.look==='long')return['wide',val(esc(l),t,'rr-pre')];
  if(f.look==='link')return['rows',link(l,t)];
  if(f.look==='phone')return many.length?['wide',person('',l,many.map(x=>phoneRow(x)).join(''))]:['rows',val(esc(l),'')];
  if(f.look==='email')return many.length?['wide',person('',l,many.map(x=>mailRow(x)).join(''))]:['rows',val(esc(l),'')];
  if(f.look==='person')return t?['wide',person(t,l)]:['rows',val(esc(l),'')];
  return['rows',val(esc(l),t)]};
 const box=b=>{const groups=[];F.fields.filter(f=>f.box===b.id&&f.show).forEach(f=>{const x=part(f);if(!x||!x[1])return;const g=groups[groups.length-1];if(g&&g[0]===x[0])g[1]+=x[1];else groups.push([x[0],x[1]])});
  if(!groups.length&&!(b.id==='contacts'&&show.p1))return'';
  const body=groups.map(([g,h])=>g==='stats'?`<div class="rr-stats">${h}</div>`:g==='rows'?`<div class="rr-fields${b.side==='full'?'':' two'}">${h}</div>`:h).join('');
  const copy=groups.some(g=>g[0]==='people')&&contacts.length?copyBtn(contactText(contacts),'all contact details'):'';
  const warn=b.id==='details'&&p.cost>5000?'<p class="rr-warn">This value looks too high and may be a typing mistake. Please confirm it before using.</p>':'';
  return`<section class="rr-card${b.gold?' rr-contact':''}"><h3><span class="rr-hi">${ic(ICON[b.id]||'doc')}</span>${esc(b.title||'Details')}${copy}</h3>${warn}${body||'<p>No details were given for this project.</p>'}</section>`};
 const side=x=>F.boxes.filter(b=>b.side===x).map(box).join('');
 const cols=['left','middle','right'].map(side).filter(Boolean),full=side('full');
 return`<div class="rr">${head}${cols.length?`<div class="rr-cols n${cols.length}">${cols.map(c=>`<div class="rr-side">${c}</div>`).join('')}</div>`:''}${full?`<div class="rr-side rr-full">${full}</div>`:''}</div>`}
/* a normal (not RERA) project in the same cards: Project details, then Promoter details with each person's name, designation, phone and email.
   The single "Contact Details" text is split here by AWContacts; opts as for detail(). */
function project(p,opts={}){const F=opts.format||AWFormat.get('projects'),f=k=>F.fields.find(x=>x.k===k&&x.show);
 const where=[...new Set([f('city')&&p.city,f('state')&&p.state,f('country')&&p.country].filter(Boolean))].join(', ');
 const nav=(opts.pos?`<span class="rr-pos">${esc(opts.pos)}</span><button type="button" class="rr-nb" data-rr="prev" aria-label="Previous project" ${opts.prev?'':'disabled'}>${ic('l')}</button><button type="button" class="rr-nb" data-rr="next" aria-label="Next project" ${opts.next?'':'disabled'}>${ic('r')}</button>`:'')+(opts.star==null?'':`<button type="button" class="rr-nb${opts.star?' on':''}" data-rr="star" aria-pressed="${!!opts.star}" aria-label="Shortlist this project">${ic('star')}</button>`)+`<button type="button" class="rr-nb dark" data-rr="close" aria-label="Close">${ic('x')}</button>`;
 const head=`<header class="rr-head"><div><h2>${esc(f('title')?p.title:p.code)}</h2><p>${ic('pin')}${esc(where||'–')}</p></div><nav>${nav}</nav></header>`;
 if(opts.locked)return`<div class="rr">${head}<div class="rr-card rr-lock"><h3>This project is locked</h3><p>Opening it uses one of your free trial opens.</p><button type="button" class="rr-pill dark" data-rr="open">Open this project</button></div></div>`;
 const stats=[],rows=[],wide=[],team=[];
 const stat=(l,v,sub)=>`<div class="rr-stat"><small>${esc(l)}</small><b>${esc(v)}</b>${sub?`<span>${esc(sub)}</span>`:''}</div>`;
 for(const x of F.fields){const k=x.k,l=x.label;if(!x.show||k==='title'||k==='contact')continue;
  if(AWFormat.isCustom('projects',k)){const v=(p.x||{})[k]??'',t=AWFormat.show(x,v);if(!t)continue;
   if(x.look==='phone'||x.look==='email'){const many=String(v).split(x.look==='phone'?/[,;\/|\n]+/:/[,;\/|\s]+/).map(y=>y.trim()).filter(Boolean);wide.push(person('',l,many.map(y=>(x.look==='phone'?phoneRow:mailRow)(y)).join('')))}
   else if(x.look==='money')stats.push(stat(l,t));else if(x.look==='long')wide.push(val(esc(l),t,'rr-pre'));else rows.push(val(esc(l),t));continue}
  if(k==='cost'){if(p.cost)stats.push(stat(l,'₹'+Number(p.cost).toLocaleString('en-IN')+' Cr','₹'+Math.round(p.cost*1e7).toLocaleString('en-IN')));continue}
  const v=k==='category'?(p.cats||[]).join(', ')||p.category||'':k==='upd'||k==='close'?day(p[k]):p[k];if(!v)continue;
  if(k==='contractor'||k==='constr'||k==='architect')team.push(person(String(v),l));
  else if(k==='cap')stats.push(stat(l,String(v)));
  else if(k==='details')wide.push(val(esc(l),v,'rr-pre'));
  else if(k==='place')wide.push(`<div class="rr-f"><small>${esc(l)}</small><b>${esc(v)} <a class="rr-pill" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([v,p.city,p.state].filter(Boolean).join(', '))}" target="_blank" rel="noopener noreferrer">${ic('map')}Map</a></b></div>`);
  else rows.push(val(esc(l),v))}
 const card=(id,title,body,extra='',cls='')=>`<section class="rr-card${cls}"><h3><span class="rr-hi">${ic(ICON[id])}</span>${title}${extra}</h3>${body}</section>`;
 const cols=[card('details','Project details',(stats.length?`<div class="rr-stats">${stats.join('')}</div>`:'')+(rows.length?`<div class="rr-fields two">${rows.join('')}</div>`:'')+wide.join(''))];
 if(team.length)cols.push(card('engineers','Engineer details',team.join('')));
 if(f('contact')){const c=AWContacts.split(p.contact),office=c.phones.map(x=>phoneRow(x)).join('')+c.emails.map(x=>mailRow(x)).join('');
  const people=c.people.map(x=>person(x.name,x.designation,x.phones.map(y=>phoneRow(y)).join('')+x.emails.map(y=>mailRow(y)).join(''))).join('')
   +(office?person('',c.people.length?'Office':'Contact',office):'');
  const small=(l,v)=>v?`<div class="rr-f"><small>${l}</small><b>${v}</b></div>`:'';
  const web=c.web.map(w=>`<a href="${esc(/^https?:/i.test(w)?w:'https://'+w)}" target="_blank" rel="noopener noreferrer">${esc(w)}</a>`).join('<br>');
  const all=contactText([...c.people.map(x=>({...x,role:x.designation})),{name:'',phones:c.phones,emails:c.emails}]).trim();
  cols.push(card('promoter','Promoter details',(c.company?`<p class="rr-co">${esc(c.company)}</p>`:'')+(people||(p.contact?'':'<p>No details were given for this project.</p>'))
   +small('Address',c.address.map(esc).join('<br>'))+small('Fax',c.fax.map(esc).join('<br>'))+small('Website',web)
   +(p.contact?`<details class="rr-orig"><summary>Show full original text</summary><pre>${esc(AWContacts.clean(p.contact).trim())}</pre></details>`:''),all?copyBtn(all,'all contact details'):'',' rr-contact'))}
 return`<div class="rr">${head}<div class="rr-cols n${cols.length}">${cols.map(x=>`<div class="rr-side">${x}</div>`).join('')}</div></div>`}
// ---- list card ----
const CARD={rupee:'M6 4h12M6 9h12M14 20 7 13h2a4 4 0 0 0 0-9',area:'M3 9V3h6M21 9V3h-6M3 15v6h6M21 15v6h-6',build:'M5 3h14v18H5zM9 7h1M14 7h1M9 11h1M14 11h1M9 15h1M14 15h1',pin:P.pin,city:'M4 21V8l6-3v16M10 21V3l10 4v14M3 21h18M14 10h2M14 14h2',cal:'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4',chev:'m9 6 6 6-6 6',star:P.star,lock:'M5 11h14v9H5zM8 11V8a4 4 0 0 1 8 0v3'};
const ci=n=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${CARD[n]}"/></svg>`;
/* o: {attrs, cls, star: true|false|null, locked, opened, extra (html after the category), format}
   One short row per project: only details that nearly every RERA project has. */
function card(p,o={}){const r=p.rera||{},F=o.format||AWFormat.get('rera'),show={};F.fields.forEach(f=>show[f.k]=f.show);
 const tag=show.cat?(p.ptag||r.category||p.category):'',area=show.area?(p.area||r.area):0,blocks=show.blocks?String(r.blocks||p.units||r.units||''):'',city=p.city||r.district;
 const phone=o.locked?'':(seenContacts(r,show).flatMap(c=>c.phones)[0]||''),d=phone.replace(/\D/g,''),mob=d.length===10&&/^[6-9]/.test(d);
 const col=(label,v,cls='')=>`<div class="rc-c ${cls}"><small>${label}</small><b title="${esc(v)}">${v?esc(v):'–'}</b></div>`;
 return`<div class="rc ${o.cls||''}" ${o.attrs||''}><div class="rc-t"><h3 title="${esc(p.title)}">${esc(p.title)}</h3><div class="rc-tags">${tag?`<span class="rc-tag" title="${esc(tag)}">${esc(tag)}</span>`:''}${o.locked?`<span class="rc-tag lock lkc">${ci('lock')}Tap to open</span>`:o.opened?'<span class="rc-tag open opd">Opened ✓</span>':''}${o.extra||''}</div></div>
${col('Project ID',show.code?p.code:'')}${col('Sector',show.sector?r.sector:'')}${col('Area',area?Math.round(area).toLocaleString('en-IN')+' sq m':'')}${col('Block / Flat / Units',blocks,'rc-bl')}${col('State',show.state?p.state:'')}${col('City',city)}
<div class="rc-c rc-ph">${phone?`<div><small>Mobile</small><b>${esc(mob?d.slice(0,5)+' '+d.slice(5):phone)}</b></div><a class="rc-call" href="tel:${mob?'+91'+d:esc(phone.replace(/[^\d+]/g,''))}" onclick="event.stopPropagation()" aria-label="Call ${esc(phone)}" title="Call">${ic('ph')}</a>`:'<div><small>Mobile</small><b>–</b></div>'}</div>
<div class="rc-a">${o.star==null?'':`<button type="button" class="rc-star${o.star?' on':''}" data-rcstar="${esc(p.id)}" aria-pressed="${!!o.star}" aria-label="Shortlist this project">${ci('star')}</button>`}<span class="rc-go">${ci('chev')}</span></div></div>`}
/* list row of a Parivesh (not RERA) project; o as for card(). The company name is the heading;
   the project title stands in when no name can be read or the trial lead is not opened yet. */
function lead(p,o={}){const F=o.format||AWFormat.get('projects'),show={};F.fields.forEach(f=>show[f.k]=f.show);
 const see=!o.locked&&show.contact,name=(see&&AWContacts.company(p.contact))||p.title||'',phone=see?AWContacts.phone(p.contact):'',d=phone.replace(/\D/g,'').replace(/^(91|0)(?=\d{10}$)/,''),mob=d.length===10&&/^[6-9]/.test(d);
 const ini=name.replace(/^(m\/s\.?|the)\s+/i,'').split(/[^\p{L}\p{N}]+/u).filter(Boolean).slice(0,2).map(w=>w[0]).join('').toUpperCase();
 const cat=(p.cats||[]).join(', ')||p.category||'';
 const btn=phone?`<a class="rp-call" href="tel:${mob?'+91'+d:esc(phone.replace(/[^\d+]/g,''))}" onclick="event.stopPropagation()" title="Call ${esc(phone)}">${ic('ph')}<span>${esc(mob?d.slice(0,5)+' '+d.slice(5):phone)}</span></a>`:`<span class="rp-call off">${o.locked?ci('lock')+'Open to see':'No number'}</span>`;
 return`<div class="rp ${o.cls||''}" ${o.attrs||''}><div class="rp-co"><i aria-hidden="true">${esc(ini||'–')}</i><div><span>${o.opened?'<em class="rp-op">Opened ✓</em>':''}${show.code?esc(p.code||''):''}${o.extra||''}</span><b title="${esc(name)}">${esc(name||'–')}</b></div></div>
<div class="rp-cat">${cat?`<em class="${/resid/i.test(cat)?'res':''}" title="${esc(cat)}">${esc(cat)}</em>`:'–'}</div><div class="rp-ind"><span title="${esc(p.industry||'')}">${esc(p.industry||'–')}</span></div><div class="rp-st"><span title="${esc(p.state||'')}">${esc(p.state||'–')}</span></div><div class="rp-city">${ic('pin')}<span title="${esc(p.city||'')}">${esc(p.city||'–')}</span></div><div class="rp-val">${p.cost?'₹'+Number(p.cost).toLocaleString('en-IN')+' Cr':'–'}</div><div class="rp-ph">${btn}</div></div>`}
/* the whole list: Parivesh rows that follow each other share one box with the column names shown once */
const LHEAD='<div class="rp-h" aria-hidden="true"><span>Company</span><span>Category</span><span>Industry Type</span><span>State</span><span>City</span><span>Value</span><span>Phone</span></div>';
function leadList(items,render){let out='',run='';const end=()=>{if(run)out+=`<div class="rp-box">${LHEAD}${run}</div>`;run=''};
 for(const p of items){if(p.src==='rera'){end();out+=render(p)}else run+=render(p)}end();return out}
/* one click handler for the view; on = {prev, next, star, close, open} */
function bind(root,on){root.onclick=e=>{const b=e.target.closest('[data-rr]');if(!b)return;const k=b.dataset.rr;
 if(k==='copy'){navigator.clipboard?.writeText(b.dataset.v).then(()=>{b.classList.add('done');setTimeout(()=>b.classList.remove('done'),1200)});return}
 e.stopPropagation();on[k]&&on[k]()}}

const css=`
.rr{--rr-ink:#1e1a33;--rr-dark:#2f2752;--rr-gold:#ac7529;--rr-card:#f2ece0;--rr-mute:#6a6680;background:#faf7f2;color:var(--rr-ink);padding:16px;text-align:left;line-height:1.45;font-size:15px}
.rr svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:none}
.rr h2{font-family:inherit;margin:0;font-size:28px;font-weight:500;line-height:1.2;color:var(--rr-ink)}
.rr-head{display:flex;gap:12px;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;margin-bottom:14px}
.rr-head>div{min-width:0;flex:1 1 260px}.rr-head p{margin:4px 0 0;display:flex;gap:6px;align-items:center;color:var(--rr-mute)}
.rr-head nav{display:flex;gap:8px;align-items:center;margin-left:auto}.rr-pos{color:var(--rr-mute);margin-right:4px;white-space:nowrap}
.rr-nb{width:44px;height:44px;border:0;border-radius:12px;background:#fff;color:var(--rr-ink);display:grid;place-items:center;cursor:pointer;padding:0}
.rr-nb:disabled{opacity:.35;cursor:default}.rr-nb.dark{background:var(--rr-dark);color:#fff}.rr-nb.on{background:var(--rr-gold);color:#fff}.rr-nb.on path{fill:currentColor}
.rr-full{margin-top:14px}.rr-pre b{white-space:pre-line}.rr-side>.rr-card:last-child{flex:1}.rr-full>.rr-card{flex:none!important}.rr-cols{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;align-items:stretch}.rr-cols.n2{grid-template-columns:minmax(0,1fr) minmax(0,1.1fr)}.rr-cols.n3{grid-template-columns:minmax(0,1.15fr) minmax(0,1fr) minmax(0,1fr)}.rr-side{display:flex;flex-direction:column;gap:14px;min-width:0}
.rr-card{background:var(--rr-card);border-radius:20px;padding:18px;min-width:0}
.rr h3{display:flex;gap:12px;align-items:center;margin:0 0 12px;font-size:19px;font-weight:500;color:inherit}
.rr-hi{width:38px;height:38px;border-radius:10px;background:#fff;color:var(--rr-ink);display:grid;place-items:center}
.rr-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(96px,1fr));gap:8px;margin-bottom:12px}
.rr-stat{background:#fff;border-radius:14px;padding:12px;min-width:0}.rr-stat small,.rr-f small{display:block;color:var(--rr-mute);font-size:13px}
.rr-stat b{display:block;font-size:17px;font-weight:500;overflow-wrap:anywhere}.rr-stat span{font-size:12.5px;color:var(--rr-mute)}
.rr .rr-nil{color:#a29fae;font-weight:400}
.rr-row{display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap}
.rr-time small{color:var(--rr-mute)}.rr-bar{height:9px;border-radius:9px;background:#fff;margin:6px 0;overflow:hidden}.rr-bar i{display:block;height:100%;background:var(--rr-dark);border-radius:9px}
.rr-fields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));column-gap:16px}.rr-fields.two{grid-template-columns:repeat(2,minmax(0,1fr))}.rr-fields .wide{grid-column:1/-1}
.rr-f{border-top:1px solid #e0d8c8;padding:8px 0;min-width:0}.rr-f b{font-weight:400;overflow-wrap:anywhere}.rr-f a:not(.rr-pill){color:var(--rr-dark)}
.rr-co{margin:0 0 8px;font-size:20px;overflow-wrap:anywhere}.rr-warn{background:#fbe9e7;color:#a3342d;border-radius:12px;padding:9px 12px;margin:0 0 10px;font-size:13px}
.rr-contact{background:var(--rr-gold);color:#fff}.rr-contact>.rr-fields .rr-f,.rr-contact>.rr-f{border-color:rgba(255,255,255,.35)}.rr-contact>.rr-fields small,.rr-contact>.rr-f small{color:#fbeeda}.rr-contact>.rr-fields a,.rr-contact>.rr-f a:not(.rr-pill){color:#fff}.rr-contact>.rr-stats{color:var(--rr-ink)}.rr-contact .rr-nil{color:#f3e3c8}.rr-contact .rr-stat .rr-nil{color:#a29fae}.rr-contact h3 .rr-ib{margin-left:auto;background:#fff}.rr-contact .rr-hi{color:var(--rr-gold)}
.rr-box{background:#fff;color:var(--rr-ink);border-radius:14px;padding:10px 12px;min-width:0;margin-bottom:8px}.rr-box small{color:var(--rr-mute);font-size:12px}
.rr-who{display:flex;gap:10px;align-items:center}.rr-who>div{min-width:0}.rr-who b,.rr-who small{display:block;line-height:1.3}.rr-who b{font-weight:600;font-size:14px;overflow-wrap:anywhere}
.rr-av{width:36px;height:36px;border-radius:11px;background:var(--rr-dark);color:#e3bd85;display:grid;place-items:center;font-weight:600;font-size:13px;flex:none}
.rr-cr{display:flex;align-items:center;gap:5px;border-top:1px solid #eee6d8;margin-top:7px;padding-top:7px}.rr-cv{flex:1;min-width:0}.rr-cv small{display:block}
.rr-num{font-size:17px;white-space:nowrap}.rr-mail{font-size:13px;overflow-wrap:anywhere}
.rr-mb{width:32px;height:32px;border-radius:10px;display:inline-grid;place-items:center;background:var(--rr-card);color:var(--rr-ink);text-decoration:none;flex:none}.rr-mb svg{width:16px;height:16px}
.rr .rr-mb.dark{background:var(--rr-dark);color:#fff}.rr .rr-mb.wa{background:#e2f3e8;color:#1f7a4d}
.rr-sm{font-size:12.5px;margin-top:6px;overflow-wrap:anywhere}.rr-sm em{font-style:normal;color:var(--rr-mute);margin-right:4px}
.rr .rr-pill{display:inline-flex;gap:6px;align-items:center;border:0;border-radius:999px;padding:9px 15px;background:#f2ece0;color:var(--rr-ink);font:inherit;font-size:14px;text-decoration:none;cursor:pointer}
.rr .rr-pill.dark{background:var(--rr-dark);color:#fff}.rr-f .rr-pill{background:#fff;padding:5px 12px;margin-left:6px}
.rr-ib{flex:none;width:32px;height:32px;border:0;border-radius:10px;background:transparent;color:var(--rr-ink);display:grid;place-items:center;cursor:pointer;padding:0}.rr-ib.done{background:#cfe8d0}
.rr-lock{text-align:center;padding:36px 18px}.rr-lock h3{justify-content:center}
.rr details.rr-orig{border:0;padding:0;margin:8px 0 0;font-size:13px}.rr details.rr-orig summary{display:list-item;list-style:disclosure-closed inside;padding:6px 0;font-size:13px;font-weight:400;color:inherit}.rr details.rr-orig[open] summary{list-style-type:disclosure-open}.rr details.rr-orig summary::after{content:none}.rr details.rr-orig pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;margin:4px 0 0}
dialog.rr-wide{width:min(1240px,96vw);max-width:96vw;padding:0;background:#faf7f2;border:0;border-radius:22px}dialog.rr-wide>.in{padding:0}.tile .cell.val b{font-size:15px}
@media(max-width:1100px){.rr-cols.n3{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.rr-cols.n3>.rr-side:last-child{grid-column:1/-1}}
@media(max-width:760px){.rr{padding:12px}.rr h2{font-size:22px}.rr-cols,.rr-cols.n3,.rr-cols.n2{grid-template-columns:minmax(0,1fr)}.rr-cols.n3>.rr-side:last-child{grid-column:auto}.rr-stat{padding:9px}.rr-stat b{font-size:15px}}
.rc{position:relative;background:#fff;color:#322b4d;border:1px solid #ece6dc;border-radius:12px;text-align:left;cursor:pointer;min-width:0;display:grid;transition:box-shadow .15s,border-color .15s}
.rc::before{content:"";position:absolute;left:0;top:8px;bottom:8px;width:4px;background:#ac7529;border-radius:0 4px 4px 0}
.rc:hover,.rc:focus-visible{box-shadow:0 4px 14px rgba(50,43,77,.1);border-color:#e3c99c}
.rc:focus-visible{outline:3px solid #7a6bd6;outline-offset:2px}
.rc svg{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;flex:none}
.rc-t{min-width:0}
.rc h3{margin:0 0 3px;font-family:inherit;font-size:14px;font-weight:700;line-height:1.25;color:#322b4d;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.rc-tags{display:flex;gap:5px;min-width:0}.rc-tag{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.rc-tag{display:inline-block;align-items:center;gap:4px;border-radius:999px;padding:0 9px;font-size:11.5px;line-height:19px;font-weight:700;background:#fbf0dc;color:#8a5f23}
.rc-tag.lock{background:#f0eef4;color:#5d5873}.rc-tag.open{background:#e3f4ec;color:#2f8f6b}.rc-tag svg{width:11px;height:11px}
.rc-c{min-width:0;align-self:stretch;display:flex;flex-direction:column;justify-content:center;border-left:1px solid #e6dfd2;padding:0 7px}
.rc small{display:block;white-space:nowrap;font-size:10px;letter-spacing:.04em;font-weight:700;color:#9a93ad;text-transform:uppercase;line-height:1.5}
.rc-c b{display:block;font-size:13.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rc .rc-ph{flex-direction:row;justify-content:flex-start;align-items:center;gap:6px}.rc-ph>div{min-width:0}.rc .rc-call{width:30px;height:30px;border-radius:9px;background:#2f2752;color:#fff;display:grid;place-items:center;flex:none;margin-left:auto}.rc .rc-call:hover{background:#ac7529}
.rc-a{display:flex;align-items:center;justify-content:flex-end;gap:2px}
.rc-star,.rc-go{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;border:0;padding:0;background:#f4effa;color:#322b4d}
.rc-star{background:transparent;color:#b9b0ca;cursor:pointer}.rc-star:hover{background:#fdf2e0;color:#ac7529}.rc-star.on{color:#ac7529}.rc-star.on path{fill:currentColor}
.rc{grid-template-columns:minmax(122px,1fr) 106px 96px 98px 132px 136px 102px 142px 60px;column-gap:0;align-items:center;padding:8px 10px 8px 18px}
@media(max-width:1360px){.rc{grid-template-columns:repeat(4,minmax(0,1fr));row-gap:6px}.rc-t+.rc-c,.rc-c:nth-of-type(6){border-left:0;padding-left:0}.rc-t{grid-column:1/-1;padding-right:70px}.rc h3{white-space:normal}.rc-a{position:absolute;top:8px;right:8px}}
@media(max-width:600px){.rc{grid-template-columns:repeat(3,minmax(0,1fr))}.rc-c:nth-of-type(6){border-left:1px solid #e6dfd2;padding-left:8px}.rc-c:nth-of-type(5),.rc-c:nth-of-type(8){border-left:0;padding-left:0}.rc-ph{grid-column:span 2}.rc .rc-call{margin-left:8px}.rc small{letter-spacing:.03em}}
.rp-box{container-type:inline-size;min-width:0;background:#fff;border:1px solid #ece6dc;border-radius:14px;overflow:hidden;color:#2a2347;text-align:left}
.rp svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;flex:none}
.rp,.rp-h{display:grid;grid-template-columns:minmax(0,2.6fr) 102px minmax(0,1.2fr) minmax(0,.9fr) minmax(0,.9fr) 98px 152px;align-items:center;column-gap:12px;padding:0 16px}
.rp-h{background:#2f2752;color:#f0d9ae;height:36px;font-size:10.5px;font-weight:700;letter-spacing:.09em;text-transform:uppercase}
.rp-h span:nth-child(6){text-align:right}.rp-h span:nth-child(7){text-align:center}
.rp{height:82px;border-top:1px solid #f0ebe1;cursor:pointer}.rp:nth-child(odd){background:#fdfbf7}.rp:hover,.rp:focus-visible{background:#fbf5ea}.rp:focus-visible{outline:2px solid #7a6bd6;outline-offset:-2px}
.rp>div{min-width:0}.rp-co{display:flex;gap:12px;align-items:center}.rp-co>div{min-width:0}
.rp-co i{font-style:normal;width:38px;height:38px;border-radius:10px;background:#fbf0dc;color:#8a5a1c;display:grid;place-items:center;font-weight:800;font-size:13px;flex:none}
.rp-co b,.rp-co>div>span,.rp-cat em{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rp-ind span,.rp-st span,.rp-city span{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;line-height:1.35;overflow-wrap:anywhere}
.rp-co b{font-size:15px;line-height:1.3;white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow-wrap:anywhere}.rp-co>div>span{font-size:12px;color:#7d769a}
.rp-op{font-style:normal;font-weight:700;color:#2f2752;margin-right:8px}
.rp-cat em{display:inline-block;max-width:100%;vertical-align:middle;font-style:normal;font-size:12px;font-weight:700;line-height:1.6;border-radius:99px;padding:2px 12px;background:#eeeaf8;color:#2f2752}.rp-cat em.res{background:#fbf0dc;color:#8a5f23}
.rp-ind,.rp-st,.rp-city{display:flex;gap:6px;align-items:center;font-size:13.5px;color:#4b4468}
.rp-val{text-align:right;color:#8a5a1c;font-size:16px;font-weight:800;white-space:nowrap}
.rp-call{display:flex;gap:7px;align-items:center;justify-content:center;height:34px;border:1.5px solid #2f2752;border-radius:99px;font-size:13.5px;font-weight:700;color:#2f2752;text-decoration:none;white-space:nowrap;overflow:hidden;padding:0 8px}
a.rp-call:hover{background:#2f2752;color:#fff}.rp-call.off{border-color:#e3dfea;color:#7d769a;font-weight:600}
@container (max-width:900px){.rp-h{display:none}
.rp{height:auto;grid-template-columns:minmax(0,1fr) auto;row-gap:8px;padding:12px 14px}
.rp-co{grid-column:1/-1}.rp-ind,.rp-city{justify-self:end;text-align:right}.rp-val{text-align:left}.rp-ph{min-width:150px}}`;
if(typeof document!=='undefined'){const s=document.createElement('style');s.textContent=css;document.head.append(s)}
window.AWRera={HEAD,parse,keep,detail,project,card,bind,catOf,statusOf,seenContacts,seenEngineers,contactText,lead,list:leadList};
})();

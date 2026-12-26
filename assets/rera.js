/* RERA projects: Excel reader mapping and the detail view. Shared by the admin panel and the customer portal. */
(()=>{'use strict';
const HEAD=['Project ID','Project Name','Category','Cost (Cr)','Area','Blocks','State','District','City/Town','Address','Pincode','Start date','Approved Date','End Date','Company Name','Website','Address','Contact Person','Designation','Phone','Email','Contact Person','Phone','Phone','Email'];
const norm=s=>String(s||'').toLowerCase().replace(/[^a-z]/g,'');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>{const n=typeof v==='number'?v:parseFloat(String(v??'').replace(/,/g,''));return isFinite(n)&&n>0?n:0};
const list=(v,re)=>String(v??'').split(re).map(x=>x.trim()).filter(x=>x&&x!=='-');
/* website categories are Industrial / Residential / Commercial / Government: plots and villas count as Residential */
const catOf=c=>{const s=String(c||'').toLowerCase();if(/mixed/.test(s)||(/resid/.test(s)&&/commer/.test(s)))return'Residential & Commercial';if(/commer/.test(s))return'Commercial';if(/industr/.test(s))return'Industrial';if(/gov/.test(s))return'Government';return s?'Residential':''};
const statusOf=(start,end,today)=>end&&end<today?'Completed':start?(start>today?'Upcoming':'Under Construction'):'Planning';
const idOf=code=>'rera-'+String(code).toLowerCase().replace(/[^a-z0-9]+/g,'-');
/* rows[0] is the heading row. Column names come from the lead format (Settings > Lead format); repeated headings are matched in order. */
function parse(rows,{fixText,parseDate,today,format}){
 const F=format||AWFormat.get('rera'),idx=AWFormat.match('rera',F,rows[0]),colName=k=>F.fields.find(f=>f.k===k).col;
 const C={id:idx.code,name:idx.title,cat:idx.cat,cost:idx.cost,area:idx.area,blocks:idx.blocks,state:idx.state,district:idx.district,city:idx.city,address:idx.address,pin:idx.pincode,start:idx.start,approved:idx.approved,end:idx.end,company:idx.company,ptype:idx.ptype,web:idx.web,office:idx.office,p1:idx.p1,role:idx.role,ph1:idx.ph1,em1:idx.em1,p2:idx.p2,ph2:idx.ph2,ph3:idx.ph3,em2:idx.em2};
 if(C.id<0||C.name<0||C.state<0)throw new Error(`This does not look like a RERA file. It needs the columns “${colName('code')}”, “${colName('title')}” and “${colName('state')}”. Use the headings of the RERA example file.`);
 const out=[],skipped=[],seen=new Map();
 rows.slice(1).forEach((r,i)=>{if(!r.some(x=>String(x??'').trim()))return;
  const g=k=>C[k]<0?'':(r[C[k]]??''),t=k=>{const v=fixText(g(k));return v==='-'?'':v};
  const code=t('id');if(!code){skipped.push(i+2);return}
  const phones=(...k)=>[...new Set(k.flatMap(x=>list(g(x),/[,;\/|\n]+/)))],mails=k=>list(g(k),/[,;\/|\s]+/);
  const contacts=[{n:1,name:t('p1'),role:t('role'),phones:phones('ph1'),emails:mails('em1')},{n:2,name:t('p2'),role:'',phones:phones('ph2','ph3'),emails:mails('em2')}].filter(c=>c.name||c.phones.length||c.emails.length);
  const start=parseDate(g('start')),end=parseDate(g('end')),approved=parseDate(g('approved')),cat=catOf(t('cat'));
  const rera={category:t('cat'),area:num(g('area')),blocks:t('blocks'),district:t('district'),pincode:t('pin'),start,end,approved,address:t('address'),promoter:{name:t('company'),type:t('ptype'),website:t('web'),office:t('office')},contacts};
  const l={src:'rera',id:idOf(code),code,title:t('name')||rera.promoter.name||'Project '+code,cost:Math.round(num(g('cost'))*100)/100,state:t('state'),city:t('city')||rera.district,country:'India',place:rera.address,
   contact:contacts.map(c=>[c.name+(c.role?' ('+c.role+')':''),c.phones.join(', '),c.emails.join(', ')].filter(Boolean).join('\n')).join('\n\n'),
   cats:cat?[cat]:[],category:cat,industry:'',product:'',cap:'',contractor:'',constr:'',architect:'',details:rera.promoter.name?'Promoter: '+rera.promoter.name:'',
   status:statusOf(start,end,today),close:end,upd:approved||today,rera,x:AWFormat.extras('rera',F,idx,r,{fixText,parseDate})};
  if(seen.has(l.id))out[seen.get(l.id)]=l;else{seen.set(l.id,out.length);out.push(l)}});
 return{out,skipped,missing:Object.keys(idx).filter(k=>idx[k]<0),missingCols:AWFormat.missingCols('rera',F,idx)}}

// ---- detail view ----
const P={doc:'M6 3h9l4 4v14H6zM14 3v5h5M9 13h6M9 17h6',bag:'M3 8h18v12H3zM8 8V5h8v3M3 13h18',ph:'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z',mail:'M3 5h18v14H3zM3 7l9 6 9-6',chat:'M4 20l1.5-4.5A8 8 0 1 1 8.5 18.5z',copy:'M9 9h11v11H9zM5 15H4V4h11v1',map:'M3 7l6-3 6 3 6-3v13l-6 3-6-3-6 3zM9 4v13M15 7v13',pin:'M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11zM12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',star:'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',l:'M14 6l-6 6 6 6',r:'M10 6l6 6-6 6',x:'M6 6l12 12M18 6L6 18'};
const ic=n=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`;
const day=s=>s?new Date(s+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):'';
const span=(a,b)=>{const x=new Date(a),y=new Date(b);let m=(y.getUTCFullYear()-x.getUTCFullYear())*12+y.getUTCMonth()-x.getUTCMonth();if(y.getUTCDate()<x.getUTCDate())m--;if(m<1)return'under a month';const Y=Math.floor(m/12),M=m%12;return[Y?Y+(Y>1?' years':' year'):'',M?M+(M>1?' months':' month'):''].filter(Boolean).join(' ')};
const val=(l,v,cls='')=>`<div class="rr-f ${cls}"><small>${l}</small>${v?`<b>${esc(v)}</b>`:'<b class="rr-nil">Not given</b>'}</div>`;
const copyBtn=(text,label)=>`<button type="button" class="rr-ib" data-rr="copy" data-v="${esc(text)}" aria-label="Copy ${esc(label)}">${ic('copy')}</button>`;
function phone(p,i,label){const d=p.replace(/\D/g,''),ten=d.length>=10?d.slice(-10):'',mob=/^[6-9]/.test(ten)&&(d.length===10||(d.length===12&&d.startsWith('91'))||(d.length===11&&d[0]==='0'));
 return`<div class="rr-box"><div class="rr-row"><span class="rr-num">${esc(mob?ten.slice(0,5)+' '+ten.slice(5):p)}</span><small>${label?esc(label):'Phone '+(i+1)}${mob?', mobile':''}</small></div><div class="rr-row rr-acts"><a class="rr-pill dark" href="tel:${mob?'+91'+ten:esc(p.replace(/[^\d+]/g,''))}">${ic('ph')}Call</a>${mob?`<a class="rr-pill" href="https://wa.me/91${ten}" target="_blank" rel="noopener">${ic('chat')}WhatsApp</a>`:''}${copyBtn(p,'phone number')}</div></div>`}
const email=(m,i,label)=>`<div class="rr-box"><div class="rr-row"><span class="rr-mail">${esc(m)}</span><small>${label?esc(label):'Email '+(i+1)}</small></div><div class="rr-row rr-acts">${/^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(m)?`<a class="rr-pill" href="mailto:${esc(m)}">${ic('mail')}Write email</a>`:''}${copyBtn(m,'email')}</div></div>`;
/* opts: {pos:'3 of 556', prev, next, star: true|false|null, locked, format} */
const ICON={details:'doc',promoter:'bag',contacts:'ph'};
/* the contacts as the format allows them to be seen */
function seenContacts(r,show){return(r.contacts||[]).map((c,i)=>{const two=(c.n||i+1)===2,on=k=>show[k]!==0;
 return{name:on(two?'p2':'p1')?c.name:'',role:!two&&on('role')?c.role:'',phones:two?(on('ph2')||on('ph3')?c.phones:[]):(on('ph1')?c.phones:[]),emails:on(two?'em2':'em1')?c.emails:[]}}).filter(c=>c.name||c.phones.length||c.emails.length)}
const contactText=list=>list.map(c=>[c.name+(c.role?' ('+c.role+')':''),(c.phones||[]).join(', '),(c.emails||[]).join(', ')].filter(Boolean).join('\n')).join('\n\n');
function detail(p,opts={}){const r=p.rera||{},pr=r.promoter||{},F=opts.format||AWFormat.get('rera'),where=[...new Set([p.city,r.district,p.state].filter(Boolean))].join(', ');
 const nav=(opts.pos?`<span class="rr-pos">${esc(opts.pos)}</span><button type="button" class="rr-nb" data-rr="prev" aria-label="Previous project" ${opts.prev?'':'disabled'}>${ic('l')}</button><button type="button" class="rr-nb" data-rr="next" aria-label="Next project" ${opts.next?'':'disabled'}>${ic('r')}</button>`:'')+(opts.star==null?'':`<button type="button" class="rr-nb${opts.star?' on':''}" data-rr="star" aria-pressed="${!!opts.star}" aria-label="Shortlist this project">${ic('star')}</button>`)+`<button type="button" class="rr-nb dark" data-rr="close" aria-label="Close">${ic('x')}</button>`;
 const head=`<header class="rr-head"><div><h2>${esc(p.title)}</h2><p>${ic('pin')}${esc(where||'–')}</p></div><nav>${nav}</nav></header>`;
 if(opts.locked)return`<div class="rr">${head}<div class="rr-card rr-lock"><h3>This project is locked</h3><p>Opening it uses one of your free trial opens.</p><button type="button" class="rr-pill dark" data-rr="open">Open this project</button></div></div>`;
 const today=new Date().toISOString().slice(0,10),{start:s,end:e}=r,show={};F.fields.forEach(f=>show[f.k]=f.show);
 const site=[r.address,p.city,r.district,p.state,r.pincode].filter(Boolean).join(', '),contacts=seenContacts(r,show);
 let pn=0,en=0,timeDone=0,whoDone=0;
 const who=(name,role)=>`<div class="rr-box rr-who"><span class="rr-av">${esc(name.split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase())}</span><div><b>${esc(name)}</b>${role?`<small>${esc(role)}</small>`:''}</div></div>`;
 const people=()=>contacts.map(c=>`${c.name?who(c.name,c.role):''}<div class="rr-grid2">${c.phones.map(x=>phone(x,pn++)).join('')}${c.emails.map(x=>email(x,en++)).join('')}</div>`).join('');
 const time=()=>{const a=show.start?s:'',b=show.end?e:'';if(!a&&!b)return'';const w=a&&b&&b>a?Math.max(0,Math.min(100,(Date.parse(today)-Date.parse(a))/(Date.parse(b)-Date.parse(a))*100)):0;
  const note=a&&b&&b>a?`${span(a,b)} in total. ${b<today?'The end date has passed.':a>today?'Not started yet.':span(today,b)+' left.'}`:'',lab=k=>F.fields.find(f=>f.k===k).label;
  return`<div class="rr-time"><div class="rr-row"><span>${show.start?(a?esc(lab('start'))+' '+day(a):'Start date not given'):''}</span><span>${show.end?(b?esc(lab('end'))+' '+day(b):'End date not given'):''}</span></div><div class="rr-bar"><i style="width:${a&&b?Math.max(5,w):0}%"></i></div>${note?`<small>${note}</small>`:''}</div>`};
 const stat=(l,v,sub)=>`<div class="rr-stat"><small>${esc(l)}</small>${v?`<b>${esc(v)}</b>`:'<b class="rr-nil">Not given</b>'}${sub?`<span>${esc(sub)}</span>`:''}</div>`;
 const link=(l,w)=>{const u=/^https?:\/\//i.test(w)?w:/^www\./i.test(w)?'https://'+w:'';return u?`<div class="rr-f"><small>${esc(l)}</small><b><a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(w)}</a></b></div>`:val(esc(l),w)};
 /* one detail as [group, html]; neighbours of the same group share a grid */
 const part=f=>{const l=f.label,k=f.k;
  if(k==='title')return null;
  if(k==='cost')return['stats',stat(l,p.cost?'₹'+p.cost.toLocaleString('en-IN')+' Cr':'',p.cost?'₹'+Math.round(p.cost*1e7).toLocaleString('en-IN'):'')];
  if(k==='area')return['stats',stat(l,r.area?r.area.toLocaleString('en-IN')+' sq m':'',r.area?(Math.round(r.area/4046.86*10)/10).toLocaleString('en-IN')+' acre':'')];
  if(k==='blocks')return['stats',stat(l,r.blocks,'')];
  if(k==='start'||k==='end'){if(timeDone)return null;timeDone=1;return['time',time()]}
  if(k==='code')return['rows',val(esc(l),p.code,'wide')];
  if(k==='cat')return['rows',val(esc(l),r.category)];
  if(k==='approved')return['rows',val(esc(l),day(r.approved))];
  if(k==='district')return['rows',val(esc(l),r.district)];
  if(k==='city')return['rows',val(esc(l),p.city)];
  if(k==='state')return['rows',val(esc(l),p.state)];
  if(k==='pincode')return['rows',val(esc(l),r.pincode)];
  if(k==='address')return['wide',`<div class="rr-f"><small>${esc(l)}</small><b>${esc(r.address||'Not given')}${r.address?` <a class="rr-pill" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(site)}" target="_blank" rel="noopener noreferrer">${ic('map')}Map</a>`:''}</b></div>`];
  if(k==='company')return['wide',`<p class="rr-co">${esc(pr.name||'Not given')}</p>`];
  if(k==='ptype')return['rows',val(esc(l),pr.type)];
  if(k==='web')return['rows',link(l,pr.website||'')];
  if(k==='office')return['wide',val(esc(l),pr.office)];
  if(!AWFormat.isCustom('rera',k)){if(whoDone)return null;whoDone=1;return['people',people()]}
  const v=(p.x||{})[k]??'',t=AWFormat.show(f,v),many=String(v).split(f.look==='phone'?/[,;\/|\n]+/:/[,;\/|\s]+/).map(x=>x.trim()).filter(Boolean);
  if(f.look==='tile'||f.look==='money')return['stats',stat(l,t,'')];
  if(f.look==='long')return['wide',val(esc(l),t,'rr-pre')];
  if(f.look==='link')return['rows',link(l,t)];
  if(f.look==='phone')return many.length?['cards',many.map(x=>phone(x,pn++,l)).join('')]:['rows',val(esc(l),'')];
  if(f.look==='email')return many.length?['cards',many.map(x=>email(x,en++,l)).join('')]:['rows',val(esc(l),'')];
  if(f.look==='person')return t?['wide',who(t,l)]:['rows',val(esc(l),'')];
  return['rows',val(esc(l),t)]};
 const box=b=>{const groups=[];F.fields.filter(f=>f.box===b.id&&f.show).forEach(f=>{const x=part(f);if(!x||!x[1])return;const g=groups[groups.length-1];if(g&&g[0]===x[0])g[1]+=x[1];else groups.push([x[0],x[1]])});
  if(!groups.length&&!(b.id==='contacts'&&show.p1))return'';
  const body=groups.map(([g,h])=>g==='stats'?`<div class="rr-stats">${h}</div>`:g==='rows'?`<div class="rr-fields${b.side==='full'?'':b.side==='right'?' two':''}">${h}</div>`:g==='cards'?`<div class="rr-grid2">${h}</div>`:h).join('');
  const copy=groups.some(g=>g[0]==='people')&&contacts.length?copyBtn(contactText(contacts),'all contact details'):'';
  return`<section class="rr-card${b.gold?' rr-contact':''}"><h3><span class="rr-hi">${ic(ICON[b.id]||'doc')}</span>${esc(b.title||'Details')}${copy}</h3>${body||'<p>No details were given for this project.</p>'}</section>`};
 const side=x=>F.boxes.filter(b=>b.side===x).map(box).join('');
 const left=side('left'),right=side('right'),full=side('full');
 return`<div class="rr">${head}${left||right?`<div class="rr-cols${left&&right?'':' one'}">${left?`<div class="rr-side">${left}</div>`:''}${right?`<div class="rr-side">${right}</div>`:''}</div>`:''}${full?`<div class="rr-side rr-full">${full}</div>`:''}</div>`}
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
.rr-cols.one{grid-template-columns:minmax(0,1fr)!important}.rr-full{margin-top:14px}.rr-pre b{white-space:pre-line}.rr-side>.rr-card:last-child{flex:1}.rr-full>.rr-card{flex:none!important}.rr-cols{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);gap:14px;align-items:stretch}.rr-side{display:flex;flex-direction:column;gap:14px}
.rr-card{background:var(--rr-card);border-radius:20px;padding:18px;min-width:0}
.rr h3{display:flex;gap:12px;align-items:center;margin:0 0 12px;font-size:19px;font-weight:500;color:inherit}
.rr-hi{width:38px;height:38px;border-radius:10px;background:#fff;color:var(--rr-ink);display:grid;place-items:center}
.rr-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-bottom:12px}
.rr-stat{background:#fff;border-radius:14px;padding:12px;min-width:0}.rr-stat small,.rr-f small{display:block;color:var(--rr-mute);font-size:13px}
.rr-stat b{display:block;font-size:19px;font-weight:500;overflow-wrap:anywhere}.rr-stat span{font-size:12.5px;color:var(--rr-mute)}
.rr .rr-nil{color:#a29fae;font-weight:400}
.rr-row{display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap}
.rr-time small{color:var(--rr-mute)}.rr-bar{height:9px;border-radius:9px;background:#fff;margin:6px 0;overflow:hidden}.rr-bar i{display:block;height:100%;background:var(--rr-dark);border-radius:9px}
.rr-fields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));column-gap:16px}.rr-fields.two{grid-template-columns:repeat(2,minmax(0,1fr))}.rr-fields .wide{grid-column:1/-1}
.rr-f{border-top:1px solid #e0d8c8;padding:8px 0;min-width:0}.rr-f b{font-weight:400;overflow-wrap:anywhere}.rr-f a:not(.rr-pill){color:var(--rr-dark)}
.rr-co{margin:0 0 8px;font-size:21px}
.rr-contact{background:var(--rr-gold);color:#fff}.rr-contact>.rr-fields .rr-f,.rr-contact>.rr-f{border-color:rgba(255,255,255,.35)}.rr-contact>.rr-fields small,.rr-contact>.rr-f small{color:#fbeeda}.rr-contact>.rr-fields a,.rr-contact>.rr-f a:not(.rr-pill){color:#fff}.rr-contact>.rr-stats{color:var(--rr-ink)}.rr-contact .rr-nil{color:#f3e3c8}.rr-contact .rr-stat .rr-nil{color:#a29fae}.rr-contact h3 .rr-ib{margin-left:auto;background:#fff}.rr-contact .rr-hi{color:var(--rr-gold)}
.rr-grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:8px;margin-bottom:8px}
.rr-box{background:#fff;color:var(--rr-ink);border-radius:16px;padding:12px 14px;min-width:0}.rr-box small{color:var(--rr-mute);font-size:13px}
.rr-who{display:flex;gap:14px;align-items:center;margin-bottom:8px}.rr-who b,.rr-who small{display:block;font-weight:500}.rr-who small{font-weight:400}
.rr-av{width:44px;height:44px;border-radius:12px;background:var(--rr-dark);color:#e3bd85;display:grid;place-items:center;font-weight:600;flex:none}
.rr-num{font-size:24px}.rr-mail{overflow-wrap:anywhere;min-width:0}.rr-acts{justify-content:flex-start;margin-top:8px}
.rr .rr-pill{display:inline-flex;gap:6px;align-items:center;border:0;border-radius:999px;padding:9px 15px;background:#f2ece0;color:var(--rr-ink);font:inherit;font-size:14px;text-decoration:none;cursor:pointer}
.rr .rr-pill.dark{background:var(--rr-dark);color:#fff}.rr-f .rr-pill{background:#fff;padding:5px 12px;margin-left:6px}
.rr-ib{width:36px;height:36px;border:0;border-radius:10px;background:transparent;color:var(--rr-ink);display:grid;place-items:center;cursor:pointer;padding:0}.rr-ib.done{background:#cfe8d0}
.rr-lock{text-align:center;padding:36px 18px}.rr-lock h3{justify-content:center}
dialog.rr-wide{width:min(1240px,96vw);max-width:96vw;padding:0;background:#faf7f2;border:0;border-radius:22px}dialog.rr-wide>.in{padding:0}.tile .cell.val b{font-size:15px}
@media(max-width:860px){.rr{padding:12px}.rr h2{font-size:22px}.rr-cols{grid-template-columns:minmax(0,1fr)}.rr-stats{gap:6px}.rr-stat{padding:9px}.rr-stat b{font-size:16px}.rr-fields{grid-template-columns:repeat(2,minmax(0,1fr))}}`;
if(typeof document!=='undefined'){const s=document.createElement('style');s.textContent=css;document.head.append(s)}
window.AWRera={HEAD,parse,detail,bind,catOf,statusOf,seenContacts,contactText};
})();

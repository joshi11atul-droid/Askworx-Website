/* Lead format: which Excel columns each import reads and how the customer popup is laid out.
   Changed by the admin in Settings > Lead format. Shared by the admin panel and the customer portal.
   A format is {boxes:[{id,title,side,gold}], fields:[{k,col,label,box,look,show,width}]}.
   "fields" is in popup order. Built-in details keep their key; details added by the admin are c1, c2 … and are stored in project.x */
(()=>{'use strict';
const norm=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');
/* k, Excel column, popup name, box, look, width (normal popup), locked (cannot be hidden) */
const B={
 rera:[['code','Project ID','Project ID','details','text',3,1],['title','Project Name','Project name','top','title',3,1],['cat','Category','Category','details','text',1,1],['cost','Cost (Cr)','Cost','details','money',1,1],['area','Area','Area','details','area',1],['blocks','Blocks','Blocks','details','tile',1],['state','State','State','details','text',1,1],['district','District','District','details','text',1],['city','City/Town','City or town','details','text',1,1],['address','Address','Site address','details','address',3],['pincode','Pincode','Pin code','details','text',1],['start','Start date','Starts','details','date',1],['approved','Approved Date','Approved on','details','date',1],['end','End Date','Ends','details','date',1],
  ['company','Company Name','Company name','promoter','company',3],['ptype','Promoter Type','Promoter type','promoter','text',1],['web','Website','Website','promoter','link',1],['office','Address','Office address','promoter','long',3],
  ['p1','Contact Person','Contact person','contacts','person',1],['role','Designation','Designation','contacts','role',1],['ph1','Phone','Phone','contacts','phone',1],['em1','Email','Email','contacts','email',1],['p2','Contact Person','Second contact person','contacts','person',1],['ph2','Phone','Second contact phone','contacts','phone',1],['ph3','Phone','Second contact other phone','contacts','phone',1],['em2','Email','Second contact email','contacts','email',1]],
 projects:[['code','Code','Project Code','top','text',1,1],['title','Project Title','Title','main','title',3,1],['cost','Project Value','Project Value','main','money',1,1],['industry','Industry','Industry','main','text',3],['status','Status','Status','top','text',1],['product','Product','Product','main','text',1],['country','Country','Country','main','text',1],['state','State','State','main','text',1,1],['city','City','City','main','text',1,1],['cap','Capacity','Capacity','main','text',1],['place','Place Of Work','Place of Work','main','text',3],['details','Project Details','Project Details','main','long',3],['contact','Contact Details','Contact Details','main','long',3],['contractor','Contractor','Contractor','main','text',1],['constr','Constructor','Constructor','main','text',1],['architect','Architect','Architect','main','text',1],['upd','Updated Date','Updated Date','top','date',1],['close','Closure Date','Expected date of Closure','main','date',1],['category','Category','Category','main','text',2]]};
/* popup order of the built-in details (the Excel column order stays as listed above) */
const ORDER={rera:['title','cost','area','blocks','start','end','code','cat','approved','district','city','state','pincode','address','company','ptype','web','office','p1','role','ph1','em1','p2','ph2','ph3','em2'],
 projects:['code','status','upd','title','industry','cost','product','cap','country','state','city','place','contact','contractor','constr','architect','close','category','details']};
const BOXES={rera:[{id:'details',title:'Project details',side:'left',gold:0},{id:'promoter',title:'Promoter details',side:'right',gold:0},{id:'contacts',title:'Contact details',side:'right',gold:1}],projects:[{id:'main',title:'',side:'full',gold:0}]};
/* looks an added detail can have */
const LOOKS={rera:[['text','Text'],['long','Long text'],['tile','Big number box'],['money','Amount (₹ crore)'],['date','Date'],['phone','Phone number'],['email','Email'],['link','Web link'],['person','Person name']],
 projects:[['text','Text'],['long','Long text'],['money','Amount (₹ crore)'],['date','Date'],['phone','Phone number'],['email','Email'],['link','Web link']]};
const builtin=(type,k)=>B[type].find(x=>x[0]===k);
const rank=(type,k)=>{const i=B[type].findIndex(x=>x[0]===k);return i>=0?i:1000+(+String(k).slice(1)||0)};
const locked=(type,k)=>!!(builtin(type,k)||[])[6];
const isCustom=(type,k)=>!builtin(type,k);
const fresh=(type,k)=>{const b=builtin(type,k);return{k,col:b[1],label:b[2],box:b[3],look:b[4],width:b[5],show:1}};
const defaults=type=>({boxes:BOXES[type].map(b=>({...b})),fields:ORDER[type].map(k=>fresh(type,k))});
/* a saved format made safe to use: unknown values are dropped, built-ins added later are put back */
function clean(type,saved){const d=defaults(type);if(!saved||!Array.isArray(saved.fields)||!Array.isArray(saved.boxes))return d;
 const boxes=saved.boxes.filter(b=>b&&/^[a-z0-9]+$/i.test(b.id)).map(b=>({id:b.id,title:String(b.title||'').slice(0,60),side:['left','right','full'].includes(b.side)?b.side:'full',gold:b.gold?1:0}));
 if(!boxes.length)boxes.push(...d.boxes);
 const seen=new Set(),fields=[];
 for(const f of saved.fields){if(!f||seen.has(f.k))continue;const b=builtin(type,f.k);if(!b&&!/^c\d+$/.test(f.k))continue;seen.add(f.k);
  const look=b?b[4]:(LOOKS[type].some(l=>l[0]===f.look)?f.look:'text');
  fields.push({k:f.k,col:String(f.col||(b?b[1]:'')).trim(),label:String(f.label||(b?b[2]:f.col)||'').trim(),box:b&&b[3]==='top'?'top':(boxes.some(x=>x.id===f.box)?f.box:boxes[0].id),look,width:[1,2,3].includes(+f.width)?+f.width:1,show:b&&b[6]?1:(f.show?1:0)})}
 for(const x of d.fields)if(!seen.has(x.k))fields.push({...x,box:x.box==='top'||boxes.some(b=>b.id===x.box)?x.box:boxes[0].id});
 return{boxes,fields}}
const isDefault=(type,fmt)=>JSON.stringify(clean(type,fmt))===JSON.stringify(defaults(type));
/* Excel columns: built-ins in their usual order, then added ones */
const columns=(type,fmt)=>fmt.fields.filter(f=>f.show||locked(type,f.k)).sort((a,b)=>rank(type,a.k)-rank(type,b.k));
/* Problems that must be fixed before saving, or '' */
function check(type,fmt){const seen=new Map();
 for(const f of fmt.fields){if(!norm(f.col))return'Every detail needs an Excel column name (letters or numbers).';if(!String(f.label).trim())return'Every detail needs a popup name.'}
 for(const f of[...fmt.fields].sort((a,b)=>rank(type,a.k)-rank(type,b.k))){const n=norm(f.col),other=seen.get(n);
  if(other){const a=builtin(type,f.k),b=builtin(type,other.k);if(!(a&&b&&norm(a[1])===n&&norm(b[1])===n))return`Two details use the Excel column “${f.col}”. Give each one its own column name.`}
  seen.set(n,f)}
 return''}
/* where each detail is in an uploaded sheet; -1 when the column is not there. Repeated headings are taken in order.
   "aliases" lists other accepted headings for built-ins that still have their usual name. */
function match(type,fmt,headRow,aliases){const head=(headRow||[]).map(norm),used=new Set(),idx={};
 for(const f of[...fmt.fields].sort((a,b)=>rank(type,a.k)-rank(type,b.k))){const b=builtin(type,f.k),names=[norm(f.col)];
  if(aliases&&b&&norm(f.col)===norm(b[1])&&aliases[f.k])names.push(...aliases[f.k].split(' '));
  idx[f.k]=head.findIndex((h,i)=>h&&!used.has(i)&&names.includes(h));if(idx[f.k]>=0)used.add(idx[f.k])}
 return idx}
/* added details of one row, typed by their look. A column that is not in the file is left out, so old values are kept. */
function extras(type,fmt,idx,row,{fixText,parseDate}){const x={};
 for(const f of fmt.fields){if(!isCustom(type,f.k)||idx[f.k]<0)continue;const raw=row[idx[f.k]]??'';let v=fixText(raw);if(v==='-')v='';
  if(v&&f.look==='date')v=parseDate(raw)||v;x[f.k]=v}
 return x}
const missingCols=(type,fmt,idx)=>columns(type,fmt).filter(f=>idx[f.k]<0&&!(f.k==='ptype')).map(f=>f.col);
const day=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)?new Date(s+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):s;
/* text shown for an added detail */
function show(f,v){if(v==null||v==='')return'';if(f.look==='date')return day(String(v));
 if(f.look==='money'){const n=parseFloat(String(v).replace(/,/g,''));return /^[\d.,\s]+$/.test(String(v))&&isFinite(n)?'₹'+n.toLocaleString('en-IN')+' Cr':String(v)}return String(v)}
/* added details as label/value pairs, for the Excel export */
const extraValues=(fmt,p)=>fmt.fields.filter(f=>/^c\d+$/.test(f.k)&&f.show).map(f=>[f.label,f.look==='date'?day(String((p.x||{})[f.k]||'')):String((p.x||{})[f.k]??'')]);
/* a made-up row for the sample Excel and the popup preview */
const SAMPLE={code:'ABC/12345',title:'Sample Heights residential project',cat:'Residential',cost:125.5,area:18500,blocks:'4',state:'Gujarat',district:'Ahmedabad',city:'Ahmedabad',address:'Survey No. 12, S.G. Highway, Ahmedabad',pincode:'380054',start:'2027-01-15',approved:'2026-11-30',end:'2029-12-31',company:'Sample Developers LLP',ptype:'Partnership',web:'www.example.com',office:'21 Business Park, Ahmedabad',p1:'Asha Patel',role:'Director',ph1:'9800000000',em1:'asha@example.com',p2:'Ravi Shah',ph2:'9800000001',ph3:'07900000000',em2:'ravi@example.com',
 industry:'Manufacturing > Metal',status:'Planning',product:'Rolling mill',country:'India',cap:'30,000 TPA',place:'Charoda, Raipur',details:'Short description of the project.',contact:'Sample Developers, Ahmedabad\nMobile: 9800000000',contractor:'Not decided',constr:'Sample Constructions',architect:'Sample Architects',upd:'2026-12-01',close:'2028-06-30',category:'Industrial'};
const EXTRA={text:'Sample text',long:'A longer sample description.',tile:'12',money:'45.5',date:'2027-03-31',phone:'9800000002',email:'name@example.com',link:'www.example.com',person:'Meera Joshi'};
const sampleValue=(type,f)=>isCustom(type,f.k)?EXTRA[f.look]:f.k==='code'&&type==='projects'?'AW-1001':SAMPLE[f.k];
/* the normal project popup: boxes of cards. pc(label,value,icon,class) draws one card in the page's own style. */
const ICONS={title:'hash',industry:'bld',cost:'inr',product:'box',cap:'box',country:'map',state:'map',city:'pin',place:'pin',details:'doc',contact:'ph',contractor:'bld',constr:'bld',architect:'usr',close:'cal',category:'hash'};
const LOOKICON={text:'box',long:'doc',money:'inr',date:'cal',phone:'ph',email:'doc',link:'map'};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function normalBody(fmt,p,{pc,cost,date,grid,title,full,highlight,big,long}){
 const value=f=>{const k=f.k;if(isCustom('projects',k))return show(f,(p.x||{})[k]);if(k==='cost')return p.cost?cost(p.cost):'';if(k==='close')return p.close?date(p.close):'';if(k==='category')return(p.cats||[]).join(', ')||p.category||'';return p[k]||''};
 const cls=f=>[f.width===3?full:f.width===2?'s2':'',f.k==='title'?title:'',f.look==='money'?highlight:'',f.look==='long'?long:''].filter(Boolean).join(' ');
 return fmt.boxes.map(b=>{const items=fmt.fields.filter(f=>f.box===b.id&&f.show);if(!items.length)return'';
  return`${b.title?`<h3 class="lfh">${esc(b.title)}</h3>`:''}<div class="${grid}">${items.map(f=>pc(esc(f.label),value(f),ICONS[f.k]||LOOKICON[f.look]||'box',cls(f))).join('')}</div>`}).join('')}
/* saved formats; {} until the database has them */
let saved={};
const get=type=>clean(type,saved[type]);
const set=rows=>{saved={};for(const r of rows||[])saved[r.id]=r.data};
window.AWFormat={normalBody,norm,defaults,clean,get,set,isDefault,columns,check,match,extras,missingCols,show,day,extraValues,sampleValue,locked,isCustom,rank,LOOKS};
})();

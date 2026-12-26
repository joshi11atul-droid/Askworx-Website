/* Lead format: which Excel columns each import reads and how the customer popup is laid out.
   Changed by the admin in Settings > Lead format. Shared by the admin panel and the customer portal.
   A format is {boxes:[{id,title,side,gold}], fields:[{k,col,label,box,look,show,width}]}.
   "fields" is in popup order. Built-in details keep their key; details added by the admin are c1, c2 … and are stored in project.x */
(()=>{'use strict';
const norm=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');
/* k, Excel column, popup name, box, look, width (normal popup), locked (cannot be hidden) */
const B={
 rera:[['code','Project Id','Project ID','details','text',3,1],['title','Project Title','Project name','top','title',3,1],['sector','Srctor','Sector','details','text',1],['cat','Project Type','Project type','details','text',1,1],['state','Project State','State','details','text',1,1],['district','Project District','District','details','text',1],['city','Project City/Town','City or town','details','text',1,1],['address','Project Address','Site address','details','address',3],['pincode','Project Postal Code','Pin code','details','text',1],['cost','Project Cost (Cr)','Cost','details','money',1,1],['area','Project Area (SqM)','Area','details','area',1],['start','Project Start Date','Starts','details','date',1],['approved','Project Approval Date','Approved on','details','date',1],['end','Project End Date','Ends','details','date',1],['blocks','Blocks/Units/Flats','Blocks, units, flats','details','text',3],['units','Total Units','Total units','details','tile',1],
  ['company','Promoroe Company name','Company name','promoter','company',3],['ptype','Promotor Type','Promoter type','promoter','text',1],['web','Promotor Website','Website','promoter','link',1],['office','Promotor Address','Office address','promoter','long',3],
  ['p1','Promotor Name','Contact person','contacts','person',1],['ph1','Mobile 1','Mobile 1','contacts','phone',1],['mb2','Mobile 2','Mobile 2','contacts','phone',1],['mb3','Mobile 3','Mobile 3','contacts','phone',1],['mb4','Mobile 4','Mobile 4','contacts','phone',1],['em1','Email','Email','contacts','email',1],['em1b','Email 2','Email 2','contacts','email',1],
  ['role','Contact Designation','Designation','contacts','role',1],['p2','Second Contact Person','Second contact person','contacts','person',1],['ph2','Second Contact Phone','Second contact phone','contacts','phone',1],['ph3','Second Contact Phone 2','Second contact other phone','contacts','phone',1],['em2','Second Contact Email','Second contact email','contacts','email',1],
  ['pt1n','Partner name','Partner 1','contacts','person',1],['pt1m','Mobile','Partner 1 mobile','contacts','phone',1],['pt1e','Email','Partner 1 email','contacts','email',1],['pt2n','Partner 2 name','Partner 2','contacts','person',1],['pt2m','Partner 2 Mobile','Partner 2 mobile','contacts','phone',1],['pt2e','Partner 2 Email','Partner 2 email','contacts','email',1],['pt3n','Partner 3 name','Partner 3','contacts','person',1],['pt3m','Partner 3 Mobile','Partner 3 mobile','contacts','phone',1],['pt3e','Partner 3 Email','Partner 3 email','contacts','email',1],['pt4n','Partner 4 name','Partner 4','contacts','person',1],['pt4m','Partner 4 Mobile','Partner 4 mobile','contacts','phone',1],['pt4e','Partner 4 Email','Partner 4 email','contacts','email',1],['pt5n','Partner 5 name','Partner 5','contacts','person',1],['pt5m','Partner 5 Mobile','Partner 5 mobile','contacts','phone',1],['pt5e','Partner 5 Email','Partner 5 email','contacts','email',1],['others','Other Partners','Other partners','contacts','text',3],
  ['arco','Architect Company Name','Architect firm','engineers','text',1],['arn','Architech Name','Architect','engineers','person',1],['arph','Architect Phone','Architect phone','engineers','phone',1],['arem','Architect Email','Architect email','engineers','email',1],['arad','Architect Address','Architect address','engineers','text',3],['arlic','Architect Licence No','Architect licence no.','engineers','text',1],['sen','Structural Engineer Name','Structural engineer','engineers','person',1],['seph','Structural Engineer Phone','Structural engineer phone','engineers','phone',1],['seem','Structural Engineer Email','Structural engineer email','engineers','email',1],['con','Contractor Name','Contractor','engineers','person',1],['coph','Contractor Phone','Contractor phone','engineers','phone',1],['coem','Contractor Email','Contractor email','engineers','email',1]],
 projects:[['code','Code','Project Code','top','text',1,1],['title','Project Title','Title','main','title',3,1],['cost','Project Value','Project Value','main','money',1,1],['industry','Industry','Industry','main','text',3],['status','Status','Status','top','text',1],['product','Product','Product','main','text',1],['country','Country','Country','main','text',1],['state','State','State','main','text',1,1],['city','City','City','main','text',1,1],['cap','Capacity','Capacity','main','text',1],['place','Place Of Work','Place of Work','main','text',3],['details','Project Details','Project Details','main','long',3],['contact','Contact Details','Contact Details','main','long',3],['contractor','Contractor','Contractor','main','text',1],['constr','Constructor','Constructor','main','text',1],['architect','Architect','Architect','main','text',1],['upd','Updated Date','Updated Date','top','date',1],['close','Closure Date','Expected date of Closure','main','date',1],['category','Category','Category','main','text',2]]};
/* popup order of the built-in details (the Excel column order stays as listed above) */
const PT=[1,2,3,4,5].flatMap(n=>['pt'+n+'n','pt'+n+'m','pt'+n+'e']);
const ENG=['arco','arn','arph','arem','arad','arlic','sen','seph','seem','con','coph','coem'];
/* the second contact of the older 25-column files: not part of the current sample */
const LEGACY=['role','p2','ph2','ph3','em2'];
/* other headings accepted for a detail that still has its usual column name (the older 25-column files among them) */
const RERA_ALIAS={title:'projectname',cat:'category',state:'state',district:'district',city:'citytown',address:'address',pincode:'pincode',cost:'costcr projectcost',area:'area projectarea',start:'startdate',approved:'approveddate',end:'enddate',blocks:'blocks',company:'companyname promotercompanyname promotorcompanyname',ptype:'promotertype',web:'website promoterwebsite',office:'address promoteraddress',p1:'contactperson promotername',ph1:'phone',em1:'email',role:'designation',sector:'sector',arn:'architectname'};
const LEGACY_ALIAS={p2:'contactperson',ph2:'phone',ph3:'phone',em2:'email'};
const OPTIONAL=new Set(['ptype','sector','units','mb2','mb3','mb4','em1b','others',...LEGACY,...PT,...ENG]);
const ORDER={rera:['title','cost','area','units','start','end','code','sector','cat','approved','blocks','district','city','state','pincode','address','company','ptype','web','office',...ENG,'p1','role','ph1','mb2','mb3','mb4','em1','em1b','p2','ph2','ph3','em2',...PT,'others'],
 projects:['code','status','upd','title','industry','cost','product','cap','country','state','city','place','contact','contractor','constr','architect','close','category','details']};
const BOXES={rera:[{id:'details',title:'Project details',side:'left',gold:0},{id:'promoter',title:'Promoter details',side:'middle',gold:0},{id:'engineers',title:'Engineer details',side:'middle',gold:0},{id:'contacts',title:'Contact details',side:'right',gold:1}],projects:[{id:'main',title:'',side:'full',gold:0}]};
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
 const boxes=saved.boxes.filter(b=>b&&/^[a-z0-9]+$/i.test(b.id)).map(b=>({id:b.id,title:String(b.title||'').slice(0,60),side:['left','middle','right','full'].includes(b.side)?b.side:'full',gold:b.gold?1:0}));
 if(!boxes.length)boxes.push(...d.boxes);
 /* a box that newer built-in details belong to */
 for(const b of d.boxes)if(b.id==='engineers'&&!boxes.some(x=>x.id===b.id)&&!saved.fields.some(f=>f&&ENG.includes(f.k)))boxes.push({...b});
 const seen=new Set(),fields=[];
 for(const f of saved.fields){if(!f||seen.has(f.k))continue;const b=builtin(type,f.k);if(!b&&!/^c\d+$/.test(f.k))continue;seen.add(f.k);
  const look=b?b[4]:(LOOKS[type].some(l=>l[0]===f.look)?f.look:'text');
  fields.push({k:f.k,col:String(f.col||(b?b[1]:'')).trim(),label:String(f.label||(b?b[2]:f.col)||'').trim(),box:b&&b[3]==='top'?'top':(boxes.some(x=>x.id===f.box)?f.box:boxes[0].id),look,width:[1,2,3].includes(+f.width)?+f.width:1,show:b&&b[6]?1:(f.show?1:0)})}
 for(const x of d.fields)if(!seen.has(x.k))fields.push({...x,box:x.box==='top'||boxes.some(b=>b.id===x.box)?x.box:boxes[0].id});
 return{boxes,fields}}
const isDefault=(type,fmt)=>JSON.stringify(clean(type,fmt))===JSON.stringify(defaults(type));
/* Excel columns: built-ins in their usual order, then added ones */
const columns=(type,fmt)=>fmt.fields.filter(f=>(f.show||locked(type,f.k))&&!(type==='rera'&&LEGACY.includes(f.k)&&f.col===builtin(type,f.k)[1])).sort((a,b)=>rank(type,a.k)-rank(type,b.k));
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
 if(type==='rera'&&!aliases)aliases=head.filter(h=>h==='contactperson').length>1?{...RERA_ALIAS,...LEGACY_ALIAS}:RERA_ALIAS;
 for(const f of[...fmt.fields].sort((a,b)=>rank(type,a.k)-rank(type,b.k))){const b=builtin(type,f.k),names=[norm(f.col)];
  if(aliases&&b&&norm(f.col)===norm(b[1])&&aliases[f.k])names.push(...aliases[f.k].split(' '));
  idx[f.k]=head.findIndex((h,i)=>h&&!used.has(i)&&names.includes(h));if(idx[f.k]>=0)used.add(idx[f.k])}
 return idx}
/* added details of one row, typed by their look. A column that is not in the file is left out, so old values are kept. */
function extras(type,fmt,idx,row,{fixText,parseDate}){const x={};
 for(const f of fmt.fields){if(!isCustom(type,f.k)||idx[f.k]<0)continue;const raw=row[idx[f.k]]??'';let v=fixText(raw);if(v==='-')v='';
  if(v&&f.look==='date')v=parseDate(raw)||v;x[f.k]=v}
 return x}
const missingCols=(type,fmt,idx)=>columns(type,fmt).filter(f=>idx[f.k]<0&&!(type==='rera'&&OPTIONAL.has(f.k))).map(f=>f.col);
const day=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)?new Date(s+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):s;
/* text shown for an added detail */
function show(f,v){if(v==null||v==='')return'';if(f.look==='date')return day(String(v));
 if(f.look==='money'){const n=parseFloat(String(v).replace(/,/g,''));return /^[\d.,\s]+$/.test(String(v))&&isFinite(n)?'₹'+n.toLocaleString('en-IN')+' Cr':String(v)}return String(v)}
/* added details as label/value pairs, for the Excel export */
const extraValues=(fmt,p)=>fmt.fields.filter(f=>/^c\d+$/.test(f.k)&&f.show).map(f=>[f.label,f.look==='date'?day(String((p.x||{})[f.k]||'')):String((p.x||{})[f.k]??'')]);
/* a made-up row for the sample Excel and the popup preview */
const SAMPLE={sector:'Residential',units:120,mb2:'9800000003',mb3:'',mb4:'',em1b:'office@example.com',others:'Kiran Desai; Neel Trivedi',arco:'Sample Design Studio',arn:'Meera Joshi',arph:'9800000004',arem:'architect@example.com',arad:'5 Design House, Ahmedabad',arlic:'CA/0000/00000',sen:'Vivek Rao',seph:'9800000005',seem:'engineer@example.com',con:'Sample Buildcon',coph:'9800000006',coem:'contractor@example.com',pt1n:'Ravi Shah',pt1m:'9800000001',pt1e:'ravi@example.com',pt2n:'Nita Shah',pt2m:'9800000007',pt2e:'nita@example.com',pt3n:'',pt3m:'',pt3e:'',pt4n:'',pt4m:'',pt4e:'',pt5n:'',pt5m:'',pt5e:'',code:'ABC/12345',title:'Sample Heights residential project',cat:'Residential',cost:125.5,area:18500,blocks:'4',state:'Gujarat',district:'Ahmedabad',city:'Ahmedabad',address:'Survey No. 12, S.G. Highway, Ahmedabad',pincode:'380054',start:'2027-01-15',approved:'2026-11-30',end:'2029-12-31',company:'Sample Developers LLP',ptype:'Partnership',web:'www.example.com',office:'21 Business Park, Ahmedabad',p1:'Asha Patel',role:'Director',ph1:'9800000000',em1:'asha@example.com',p2:'Ravi Shah',ph2:'9800000001',ph3:'07900000000',em2:'ravi@example.com',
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
window.AWFormat={ENG,PT,normalBody,norm,defaults,clean,get,set,isDefault,columns,check,match,extras,missingCols,show,day,extraValues,sampleValue,locked,isCustom,rank,LOOKS};
})();

/* Reads the one "Contact Details" text of a project into people (name, designation, phone, email), company numbers and address.
   The stored text is never changed: this only decides how it is shown and exported. Shared by the portal and the admin panel. */
(()=>{'use strict';
const FIX=[[/â€“|â€”/g,'–'],[/â€™|â€˜/g,'’'],[/â€œ|â€\u009d|â€/g,'"'],[/Â/g,'']];
const ROLEW='Director|Manager|Partner|Proprietor|Propritor|Owner|Engineer|Eng\\.|Officer|Commissioner|Head|President|Chairman|Chairperson|Secretary|CEO|CFO|COO|CGM|DGM|AGM|GM|MD|Executive|Consultant|Architect|Agent|Incharge|In-charge|Superintendent|Superintend\\w+|Collector|Registrar|Dean|Principal|Trustee|Founder|Promoter|PA|IAS|HOD|Member|Presidents|Advisor|Adviser|Accountant|Representative|Supervisor|Coordinator';
const PRE='(?:(?:Vice[- ]|Chief|Senior|Sr\\.?|Junior|Jr\\.?|Assistant|Asst\\.?|Deputy|Dy\\.?|Joint|Addl\\.?|Additional|General|Regional|Executive|Managing|Whole[- ]?time|Plant|Project|Projects|Finance|Financial|Marketing|Markrting|Sales|Purchase|Procurement|Global|Technical|Environment|Works|Municipal|Site|Associate|Contracts?|Vice|Co[- ]|Area|Zonal|District|Divisional)\\s+){0,4}';
const ROLE=`${PRE}(?:${ROLEW})s?\\b(?:\\s*(?:&|and|cum|/)\\s*${PRE}(?:${ROLEW})\\b)*(?:\\s*\\([^)\\n]{1,40}\\)|\\s*\\[[^\\]\\n]{1,40}\\]|\\s+(?:of\\s+)?(?:Projects?|Sales|Marketing|Finance|Works|Operations?|Procurement|Contracts?|Administration|\\(?[TP]\\)))*`;
/* a name never runs on into the job title that follows it */
const STOP=`(?!(?:${ROLEW}|HOD|Member|Chief|Senior|Sr|Junior|Jr|Assistant|Asst|Associate|Deputy|Dy|Joint|Addl|Additional|General|Regional|Executive|Managing|Plant|Project|Projects|Finance|Marketing|Sales|Purchase|Procurement|Technical|Environment|Vice|Site|Works|Contract|Contracts|Presidents|Directors|Managers)\\b)`;
const WORD=`(?:${STOP}(?:[A-Z][A-Za-z’'\`]*\\.?|[a-z]{3,}))`;
const NAME=`${STOP}(?:[A-Z][A-Za-z’'\`]*\\.?)(?:[ \\t]*${WORD}){0,4}`;
const NOTNAME=/\b(road|rd|nagar|limited|ltd|llp|pvt|private|floor|estate|building|bldg|industrial|industries|office|email|mail|phone|mobile|web|dist|district|village|government|govt|corporation|authority|board|department|division|near|opp|plot|sector|street|marg|park|complex|house|tower|taluka|tehsil|colony|society|soc|contact|contect|address|india|enterprises?|group|company|solutions|infra|developers|builders|works|unit|mill|mills|power|steel|municipality|mumbai|delhi|pune|chennai|hyderabad|kolkata|ahmedabad|surat|bangalore|gujarat|maharashtra|registered|corporate|head|bhawan|bhavan|sadan|chowk|circle|bus|stand|station|hotel|hospital|website|fax|tel|number|no|team|site|plant|name|pradesh|bengal|nadu|kerala|karnataka|telangana|rajasthan|punjab|haryana|bihar|odisha|assam|jharkhand|chhattisgarh|uttarakhand|kashmir|goa)\b/i;
const BLOCK=/^\s*(?:registered|corporate|head|regd\.?|branch|site|plant|admin\w*)\s*(?:office|add|address|plot)?\b.{0,20}[:;]|\b(?:limited|ltd\.?)[,\s]*$/i;
const clean=t=>{let s=String(t||'').replace(/\r/g,'');for(const[a,b]of FIX)s=s.replace(a,b);return s.replace(/\\t|\t/g,' ').replace(/\[dot\]/gi,'.').replace(/\[at\]/gi,'@').replace(/[ \u00a0]+/g,' ')};
const uniq=(a,id=x=>x.toLowerCase())=>{const s=new Set();return a.filter(x=>!s.has(id(x))&&s.add(id(x)))};
const digits=p=>p.replace(/\D/g,'');
const samePhone=p=>digits(p).slice(-10);

function split(text){
 let s=clean(text).replace(/\+91\.(\d+)\./g,'+91-$1-');const none={company:'',people:[],phones:[],emails:[],fax:[],web:[],address:[]};if(!s.trim())return none;
 const out={...none,people:[],phones:[],emails:[],fax:[],web:[],address:[]};
 /* the list repeats the company first: "Short name,Full company name" */
 const head=s.match(/^([^\n,]{2,90}?)\s*,+\s*((?:M\/s\.? )?[^\n,]{2,100}?)(?=,|\n|$)/);
 if(head){const k=x=>x.toLowerCase().replace(/[^a-z]/g,'').slice(0,5);if(k(head[1])===k(head[2].replace(/^M\/s\.? /i,''))){out.company=head[2].trim();s=s.slice(head[0].length).replace(/^[\s,.]+/,'')}}
 const tok=[];const put=(type,v)=>{tok.push({type,v:v.trim()});return` \u0001${tok.length-1}\u0002 `};
 /* e-mail, web, fax */
 s=s.replace(/(?:(?:general|official|partnership|commissioner)\s+)?(?:\\?\b(?:e ?-? ?mail(?:\s*id)?)\s*[:;.\-]*\s*)?\b([\w.+\-]+@ ?[\w\-]+(?:\.[\w\-]+)+)/gi,(m,e)=>put('email',e.replace(/ /g,'')));
 s=s.replace(/(?:\b(?:group )?web(?:site)?\s*[:;.\-]*\s*)?\b((?:https?:\/\/|www\.)[^\s,|]+)/gi,(m,w)=>put('web',w.replace(/\.$/,'')));
 s=s.replace(/\b(?:fax|facsimile)\b(?:\s*no\b)?[\s.:;\-]*((?:[+(]? ?\d[\d ()+\-]{4,}\d)(?:\s*[\/,]\s*\d[\d \-]{4,}\d)*)/gi,(m,n)=>put('fax',n));
 /* phone numbers: labelled ones, then anything shaped like a mobile or an STD number */
 const NUM='[+(]{0,2} ?\\d[\\d ()+\\-]{4,}\\d(?![\\d)])',MORE=`(?:[ \\t]*[\\/,&][ \\t]*(?:${NUM}|\\d{2,4}(?!\\d))|,[ \\t]*\\n[ \\t]*\\d{6,8}(?!\\d))*`;
 const phones=m=>{const parts=m.split(/[\/,&]/).map(x=>x.trim()).flatMap(x=>digits(x).length>15?x.split(/\s+(?=\d{6})/):[x]).filter(x=>digits(x).length>=6);return parts.map(p=>put('phone',p)).join(' ')};
 s=s.replace(/\(M\)(?=[ \t]*\d)/g,'Mobile ').replace(/\bF:[ \t]*(\d[\d \-]{5,}\d)/g,(m,n)=>put('fax',n));
 s=s.replace(new RegExp(`\\b(?:(?:tele)?phone(?: number)?|mobile|mob|direct|tel|telephone|contact|cont|call|land ?line|cell|addl\\.? nos?\\.?|t(?=:)|\\(m\\)|m)(?![a-z])\\.?(?:[ \\t]*(?:no|number)\\b\\.?)?[ \\t]*[:;.\\-]*[ \\t,]*\\n?[ \\t]*(${NUM}${MORE})(?:[ \\t]*\\(\\d+ lines?\\))?`,'gi'),(m,n)=>phones(n));
 s=s.replace(new RegExp(`(?<![\\w\\/.\\-])((?:\\+ ?91[\\- ]*)?(?:[6-9]\\d{4}[ \\-]?\\d{5}|0[6-9]\\d{9}|0[\\- ]\\d{5} ?\\d{5}|0\\d{2,4}[\\- ]\\d{6,8}|\\(0\\d{2,4}\\) ?-? ?\\d{6,8}|\\+ ?91[\\d \\-]{8,14}\\d)${MORE})(?![\\w])`,'g'),(m,n)=>phones(n));
 /* labels that are left empty once their number or address is taken out */
 s=s.replace(/\b(?:(?:tele)?phone|mobile|mob(?: ?no)?|direct(?: no)?|tel|telephone|contact no|e ?-? ?mail|fax|web(?:site)?)\b\.?[ \t]*[:;]+[ \t,]*(?=\u0001|\n|$)/gi,' ').replace(/\b(?:phone|mobile|e-?mail)[ \t]*:[ \t]*,/gi,' ');

 /* people */
 const found=[];const add=(i,len,name,role)=>{name=(name||'').replace(/^(?:Mr|Mrs|Ms|Miss|Shri|Smt)\b\.?\s*/i,'').replace(/[ ,.]+$/,'').replace(/\s+/g,' ').trim();role=(role||'').replace(/\s+/g,' ').trim();
  if(!name||name.length<3||NOTNAME.test(name.replace(/^(sales|marketing) team$/i,'x'))||/^[A-Z]{3,}$/.test(name)||new RegExp(`^(?:${ROLE})$`).test(name))return;
  if(found.some(f=>i<f.i+f.len&&f.i<i+len))return;found.push({i,len,name,role})};
 const each=(re,fn)=>{let m;while((m=re.exec(s))){fn(m);if(!m[0])re.lastIndex++}};
 const gap='[ \\t]*(?:[,\\-–|:(\\[]|\\n)?[ \\t]*\\n?[ \\t]*[(\\[]?[ \\t]*';
 const LABEL='(?:C[Oo][Nn][Tt][EeAa][Cc][Tt]|Contcet)(?:[ \\t]+(?:[Pp]erson|[Ii]nformation))?[ \\t]*(?:\\d\\))?[ \\t]*[:;.\\-]*[ \\t]*\\n?[ \\t]*';
 const TITLE='(?:(?:Mr|Mrs|Ms|Miss|Dr|Shri|Smt|Col|Er|Prof)\\b\\.?[ \\t]*)';
 /* "Name, Designation" and "Name ( Designation )" */
 each(new RegExp(`(?:${LABEL})?(${TITLE}?${NAME})${gap}(${ROLE})[ \\t]*[)\\]]?`,'g'),m=>add(m.index,m[0].length,m[1],m[2]));
 /* "Mr Name ( whatever is in the brackets )" */
 each(new RegExp(`(${TITLE}${NAME})[ \\t]*\\(([^)\\n]{2,50})\\)`,'g'),m=>add(m.index,m[0].length,m[1],m[2].trim()));
 /* after "Contact" or "Contact Person" */
 each(new RegExp(`${LABEL}(${TITLE}?${NAME})(?=[ \\t]*(?:,|\\n|\\(|\\u0001|$))`,'g'),m=>add(m.index,m[0].length,m[1],''));
 /* "Mr. Somebody" anywhere */
 each(new RegExp(`(?<![A-Za-z])(?:Mr|Mrs|Ms|Miss|Dr|Shri|Smt|Col)\\b\\.?[ \\t]*(${NAME})`,'g'),m=>{if(!/^(?:Dr\b.{0,3}(?:Ambedkar|[A-Z]\.))/.test(m[0]))add(m.index,m[0].length,m[1],'')});
 /* a name on its own line with the number or e-mail right under it */
 each(new RegExp(`(?:^|\\n)[ \\t]*(${NAME})[ \\t,]*(?=\\n?[ \\t]*\\u0001(\\d+)\\u0002)`,'g'),m=>{if(/^(phone|email)$/.test(tok[+m[2]].type)&&/[ .]/.test(m[1].trim()))add(m.index,m[0].length,m[1],'')});
 found.sort((a,b)=>a.i-b.i);

 /* hand every number and e-mail to the person written before it; a new office or company block starts again */
 const marks=[...found.map(f=>({i:f.i,f}))];each(/\u0001(\d+)\u0002/g,m=>marks.push({i:m.index,t:tok[+m[1]]}));marks.sort((a,b)=>a.i-b.i);
 let cur=null,last=0;const by=new Map();
 for(const m of marks){
  if(s.slice(last,m.i).split('\n').some(l=>BLOCK.test(l.replace(/\u0001\d+\u0002/g,''))))cur=null;last=m.i;
  if(m.f){const key=m.f.name.toLowerCase().replace(/[^a-z]/g,'');let p=by.get(key);if(!p){p={name:m.f.name,designation:m.f.role,phones:[],emails:[]};by.set(key,p);out.people.push(p)}else if(!p.designation)p.designation=m.f.role;cur=p;continue}
  const{type,v}=m.t,to=type==='phone'||type==='email'?(cur||out):out;to[type==='phone'?'phones':type==='email'?'emails':type].push(v)}
 for(const o of[out,...out.people]){o.phones=uniq(o.phones,samePhone);o.emails=uniq(o.emails)}
 out.web=uniq(out.web);out.fax=uniq(out.fax);

 /* what remains is the address (and any note) */
 let rest=s;for(const f of[...found].reverse())rest=rest.slice(0,f.i)+'\n'+rest.slice(f.i+f.len);
 rest=rest.replace(/\u0001\d+\u0002/g,' ').replace(/\b(?:sales team|contact information)\b/gi,' ');
 out.address=uniq(rest.split(/\n[ \t]*\n/).map(b=>b.split('\n').map(l=>l.replace(/^[\s,;:.|\/\-–)\]]+|[\s,;:|\/\-–(\[]+$/g,'')
   .replace(/^(?:contact(?: person| no)?|address|add|email|phone|mobile|web|direct no|mob ?no|cont|pa|e- ?mail|director|and|or|\d\))\s*[:;.]*$/i,'').trim()).map(l=>l.replace(/,?\s*\b(?:e ?-? ?mail|pa|cont)\b[.:; ]*$/i,'')).filter(l=>/[A-Za-z0-9]{2}/.test(l)).join(', ').replace(/\s*,(\s*,)+/g,',').replace(/\s{2,}/g,' ')).filter(b=>b.length>3));
 return out}

/* RERA projects already keep their contacts one by one */
function reraColumns(r){const who=r.contacts||[],line=f=>who.map(f).filter(Boolean).join('; ');
 return[line(p=>p.name||'-'),who.some(p=>p.role)?line(p=>p.role||'-'):'',uniq(who.flatMap(p=>p.phones||[]),samePhone).join(', '),uniq(who.flatMap(p=>p.emails||[])).join(', '),r.address||'']}

/* flat columns for Excel */
function columns(text){const c=split(text),who=c.people,line=f=>who.map(f).join('; ');
 const all=(k)=>uniq([...who.flatMap(p=>p[k]),...c[k]],k==='phones'?samePhone:undefined).join(', ');
 return[line(p=>p.name),who.some(p=>p.designation)?line(p=>p.designation||'-'):'',all('phones'),all('emails'),c.address.join(' | ')]}
const HEAD=['Contact Person','Designation','Phone','Email','Address'];

/* the contact list starts "Short name,Full company name"; the short name is the company */
function company(text){const line=clean(text).trim().split('\n')[0].trim(),key=x=>x.toLowerCase().replace(/^m\/s\.?\s*/,'').replace(/[^a-z]/g,'').slice(0,5);
 for(let i=line.indexOf(',');i>0;i=line.indexOf(',',i+1)){const a=line.slice(0,i).replace(/[\s,.]+$/,''),b=line.slice(i+1).replace(/^[\s,.]+/,'');if(a&&key(a)===key(b))return a}
 const c=split(text).company;if(c)return c;
 const first=line.split(',')[0].trim();return /@|\d{5}|^(contact|address|email|phone|mobile)\b/i.test(first)||first.length>90?'':first}
/* one number for the list card: a mobile if there is one, a person's before the office's */
function phone(text){const c=split(text),all=[...c.people.flatMap(p=>p.phones),...c.phones],ten=p=>p.replace(/\D/g,'').replace(/^(91|0)(?=\d{10}$)/,'');
 return all.find(p=>/^[6-9]\d{9}$/.test(ten(p)))||all[0]||''}

window.AWContacts={company,phone,split,columns,reraColumns,clean,HEAD};
})();

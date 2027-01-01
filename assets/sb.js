/* Askworx – tiny Supabase client (no library needed). Only the PUBLIC key lives here; it is safe in a browser because
   Row Level Security in the database decides what each signed-in person can read or change. */
/* Sessions live in localStorage so every tab and window of the site shares ONE sign-in (the CRM opens in its own window without asking again).
   A session ends when its token cannot be refreshed, when the person logs out in any tab, or after a long idle period (admin 8 h, customers 30 days). */
(function(){
 const idleFor=k=>k==='aw_sb_admin'?8*3600e3:30*864e5;
 const read=k=>{let r=null;try{r=localStorage.getItem(k);if(!r){const o=sessionStorage.getItem(k);if(o){localStorage.setItem(k,o);sessionStorage.removeItem(k);r=o}}}catch(e){}
  let j=null;try{j=JSON.parse(r||'null')}catch(e){}
  if(j&&j.act&&Date.now()-j.act>idleFor(k)){try{localStorage.removeItem(k)}catch(e){}j=null}return j};
 window.AWSB=function(storeKey){
 const URL_='https://yihunhyxgrfaqbzelxmo.supabase.co',KEY='sb_publishable_DlrCcSC4GMXQ9hMwXhfUAA_cMvUbBxP';
 let ses=read(storeKey),lastAct=0;
 const save=()=>{try{ses?localStorage.setItem(storeKey,JSON.stringify(ses)):localStorage.removeItem(storeKey);sessionStorage.removeItem(storeKey)}catch(e){}};
 const touch=()=>{if(ses&&Date.now()-(ses.act||0)>60000){ses.act=Date.now();save()}};
 const fail=async r=>{let j={};try{j=await r.json()}catch(e){}const m=j.msg||j.error_description||j.message||j.error||('Request failed ('+r.status+')');return Object.assign(new Error(m),{status:r.status,code:j.error_code||j.code})};
 const setSes=j=>{ses={access_token:j.access_token,refresh_token:j.refresh_token,exp:Date.now()+(j.expires_in||3600)*1000,user:j.user||ses?.user,act:Date.now()};save()};
 /* another tab signed in, refreshed or signed out: follow it */
 addEventListener('storage',e=>{if(e.key!==storeKey)return;ses=read(storeKey);if(!ses)dispatchEvent(new CustomEvent('aw-signout',{detail:storeKey}))});
 async function refresh(){
  const run=async()=>{ses=read(storeKey)||ses;if(ses&&ses.exp-60000>=Date.now())return; /* a sibling tab already refreshed it */
   const r=await fetch(URL_+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:ses.refresh_token})});
   if(!r.ok){const again=read(storeKey);if(again&&again.exp-60000>=Date.now()){ses=again;return}ses=null;save();throw await fail(r)}setSes(await r.json())};
  return navigator.locks?navigator.locks.request('aw-refresh-'+storeKey,run):run()}
 async function token(){ses=read(storeKey)||ses;if(!ses)throw new Error('Not signed in');
  if(ses.exp-60000<Date.now())await refresh();else touch();
  return ses.access_token}
 const H=async()=>({apikey:KEY,Authorization:'Bearer '+await token(),'Content-Type':'application/json'});
 return{
  session:()=>ses,
  user:()=>ses&&ses.user,
  isAdmin:()=>!!(ses&&ses.user&&ses.user.app_metadata&&ses.user.app_metadata.role==='admin'),
  isManager:()=>!!(ses&&ses.user&&ses.user.app_metadata&&ses.user.app_metadata.role==='manager'),
  isStaff:()=>!!(ses&&ses.user&&ses.user.app_metadata&&['admin','manager'].includes(ses.user.app_metadata.role)),
  async signIn(email,password){const r=await fetch(URL_+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({email,password})});if(!r.ok)throw await fail(r);setSes(await r.json());return ses},
  /* customers sign in through the server, which counts wrong tries */
  async signInCustomer(email,password){const r=await fetch(URL_+'/functions/v1/customer-login',{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({email,password})});if(!r.ok)throw await fail(r);setSes(await r.json());return ses},
  async setCustomerPassword(password){const r=await fetch(URL_+'/functions/v1/customer-login',{method:'POST',headers:await H(),body:JSON.stringify({action:'set_password',password})});if(!r.ok)throw await fail(r)},
  out(){ses=null;save()},
  async recover(email,redirectTo){const r=await fetch(URL_+'/auth/v1/recover?redirect_to='+encodeURIComponent(redirectTo||location.href),{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({email})});if(!r.ok)throw await fail(r)},
  useToken(access_token,refresh_token,expires_in){setSes({access_token,refresh_token,expires_in});},
  async setPassword(password){const r=await fetch(URL_+'/auth/v1/user',{method:'PUT',headers:await H(),body:JSON.stringify({password})});if(!r.ok)throw await fail(r)},
  async rest(path,o={}){const h=await H();if(o.prefer)h.Prefer=o.prefer;const r=await fetch(URL_+'/rest/v1/'+path,{method:o.method||'GET',headers:h,body:o.body===undefined?undefined:JSON.stringify(o.body),signal:o.signal});if(!r.ok)throw await fail(r);const t=await r.text();return t?JSON.parse(t):null},
  /* every row of a table/view: the first 1000 rows also report the total, the remaining pages then download side by side */
  async all(path){const get=async(from)=>{const h=await H();h['Range-Unit']='items';h.Range=from+'-'+(from+999);if(!from)h.Prefer='count=exact';const r=await fetch(URL_+'/rest/v1/'+path,{headers:h});if(!r.ok)throw await fail(r);return{rows:await r.json(),range:r.headers.get('Content-Range')||''}};
   const f=await get(0);if(f.rows.length<1000)return f.rows;
   const m=/\/(\d+)$/.exec(f.range),total=m?+m[1]:0,out=f.rows;
   if(!total){for(let i=1000;;i+=1000){const j=(await get(i)).rows;out.push(...j);if(j.length<1000)break}return out}
   const starts=[];for(let i=1000;i<total;i+=1000)starts.push(i);const pages=new Array(starts.length);let k=0;
   await Promise.all(Array.from({length:Math.min(5,starts.length)},async()=>{while(k<starts.length){const x=k++;pages[x]=(await get(starts[x])).rows}}));
   return out.concat(...pages)},
  /* big tables: first block alone (refreshes the token once), the rest several at a time */
  async allPar(path,total,onStep,conc){const blk=async k=>{const h=await H();h['Range-Unit']='items';h.Range=(k*1000)+'-'+(k*1000+999);const r=await fetch(URL_+'/rest/v1/'+path,{headers:h});if(!r.ok)throw await fail(r);const j=await r.json();onStep&&onStep();return j};
   const first=await blk(0);if(first.length<1000)return first;const n=Math.max(1,Math.ceil((total||0)/1000)),parts=[first];let next=1,last=first;
   const w=async()=>{for(;;){const k=next++;if(k>=n)return;parts[k]=await blk(k)}};await Promise.all(Array.from({length:conc||6},w));
   last=parts[parts.length-1]||[];let k=n;while(last.length===1000){last=await blk(k);parts[k]=last;k++}
   return parts.flat()},
  /* one page of a table, with the total number of matching rows */
  async page(path,from,size){const h=await H();h['Range-Unit']='items';h.Range=from+'-'+(from+size-1);h.Prefer='count=exact';const r=await fetch(URL_+'/rest/v1/'+path,{headers:h});
   const m=/\/(\d+)$/.exec(r.headers.get('Content-Range')||''),total=m?+m[1]:0;if(r.status===416)return{rows:[],total};if(!r.ok)throw await fail(r);return{rows:await r.json(),total}},
  url:URL_,
  async fn(body){const r=await fetch(URL_+'/functions/v1/admin-customers',{method:'POST',headers:await H(),body:JSON.stringify(body)});if(!r.ok)throw await fail(r);return r.json()}
 }};
 /* signed-in check for pages that do not make requests (menu label, login page) */
 window.AWSB.peek=k=>{const j=read(k);return j&&j.access_token?j:null};
})();
/* Public (signed-out) access: read published plans/content and submit the demo and contact forms.
   Row Level Security only lets visitors INSERT form rows and READ plans/content – nothing else. */
window.AWPUB=(function(){
 const URL_='https://yihunhyxgrfaqbzelxmo.supabase.co',KEY='sb_publishable_DlrCcSC4GMXQ9hMwXhfUAA_cMvUbBxP',H={apikey:KEY,'Content-Type':'application/json'};
 const tmo=(ms)=>{const c=new AbortController();setTimeout(()=>c.abort(),ms);return c.signal};
 async function fail(r){let j={};try{j=await r.json()}catch(e){}return Object.assign(new Error(j.message||j.msg||('Request failed ('+r.status+')')),{status:r.status})}
 return{
  async get(path){const r=await fetch(URL_+'/rest/v1/'+path,{headers:H,signal:tmo(10000)});if(!r.ok)throw await fail(r);return r.json()},
  async fn(name,body){const r=await fetch(URL_+'/functions/v1/'+name,{method:'POST',headers:H,body:JSON.stringify(body),signal:tmo(45000)});let j={};try{j=await r.json()}catch(e){}return{ok:r.ok,status:r.status,data:j}},
  async insert(table,row){const r=await fetch(URL_+'/rest/v1/'+table,{method:'POST',headers:{...H,Prefer:'return=minimal'},body:JSON.stringify(row),signal:tmo(15000)});if(!r.ok)throw await fail(r);return true}
 }})();

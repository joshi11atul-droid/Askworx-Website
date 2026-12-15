/* Askworx – tiny Supabase client (no library needed). Only the PUBLIC key lives here; it is safe in a browser because
   Row Level Security in the database decides what each signed-in person can read or change. */
window.AWSB=function(storeKey){
 const URL_='https://yihunhyxgrfaqbzelxmo.supabase.co',KEY='sb_publishable_DlrCcSC4GMXQ9hMwXhfUAA_cMvUbBxP';
 let ses=null;try{ses=JSON.parse(sessionStorage.getItem(storeKey)||'null')}catch(e){}
 const save=()=>{try{ses?sessionStorage.setItem(storeKey,JSON.stringify(ses)):sessionStorage.removeItem(storeKey)}catch(e){}};
 const fail=async r=>{let j={};try{j=await r.json()}catch(e){}const m=j.msg||j.error_description||j.message||j.error||('Request failed ('+r.status+')');return Object.assign(new Error(m),{status:r.status,code:j.error_code||j.code})};
 const setSes=j=>{ses={access_token:j.access_token,refresh_token:j.refresh_token,exp:Date.now()+(j.expires_in||3600)*1000,user:j.user||ses?.user};save()};
 async function token(){if(!ses)throw new Error('Not signed in');
  try{const st=JSON.parse(sessionStorage.getItem(storeKey)||'null');if(st&&(!ses||st.exp>ses.exp))ses=st}catch(e){} /* another frame (admin panel + CRM) may have refreshed the shared session */
  if(ses.exp-60000<Date.now()){const r=await fetch(URL_+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:ses.refresh_token})});if(!r.ok){ses=null;save();throw await fail(r)}setSes(await r.json())}
  return ses.access_token}
 const H=async()=>({apikey:KEY,Authorization:'Bearer '+await token(),'Content-Type':'application/json'});
 return{
  session:()=>ses,
  user:()=>ses&&ses.user,
  isAdmin:()=>!!(ses&&ses.user&&ses.user.app_metadata&&ses.user.app_metadata.role==='admin'),
  async signIn(email,password){const r=await fetch(URL_+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({email,password})});if(!r.ok)throw await fail(r);setSes(await r.json());return ses},
  out(){ses=null;save()},
  async recover(email,redirectTo){const r=await fetch(URL_+'/auth/v1/recover?redirect_to='+encodeURIComponent(redirectTo||location.href),{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify({email})});if(!r.ok)throw await fail(r)},
  useToken(access_token,refresh_token,expires_in){setSes({access_token,refresh_token,expires_in});},
  async setPassword(password){const r=await fetch(URL_+'/auth/v1/user',{method:'PUT',headers:await H(),body:JSON.stringify({password})});if(!r.ok)throw await fail(r)},
  async rest(path,o={}){const h=await H();if(o.prefer)h.Prefer=o.prefer;const r=await fetch(URL_+'/rest/v1/'+path,{method:o.method||'GET',headers:h,body:o.body===undefined?undefined:JSON.stringify(o.body)});if(!r.ok)throw await fail(r);const t=await r.text();return t?JSON.parse(t):null},
  async all(path){let out=[],i=0;for(;;){const h=await H();h['Range-Unit']='items';h.Range=i+'-'+(i+999);const r=await fetch(URL_+'/rest/v1/'+path,{headers:h});if(!r.ok)throw await fail(r);const j=await r.json();out=out.concat(j);if(j.length<1000)break;i+=1000}return out},
  /* big tables: first block alone (refreshes the token once), the rest several at a time */
  async allPar(path,total,onStep,conc){const blk=async k=>{const h=await H();h['Range-Unit']='items';h.Range=(k*1000)+'-'+(k*1000+999);const r=await fetch(URL_+'/rest/v1/'+path,{headers:h});if(!r.ok)throw await fail(r);const j=await r.json();onStep&&onStep();return j};
   const first=await blk(0);if(first.length<1000)return first;const n=Math.max(1,Math.ceil((total||0)/1000)),parts=[first];let next=1,last=first;
   const w=async()=>{for(;;){const k=next++;if(k>=n)return;parts[k]=await blk(k)}};await Promise.all(Array.from({length:conc||6},w));
   last=parts[parts.length-1]||[];let k=n;while(last.length===1000){last=await blk(k);parts[k]=last;k++}
   return parts.flat()},
  url:URL_,
  async fn(body){const r=await fetch(URL_+'/functions/v1/admin-customers',{method:'POST',headers:await H(),body:JSON.stringify(body)});if(!r.ok)throw await fail(r);return r.json()}
 }};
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

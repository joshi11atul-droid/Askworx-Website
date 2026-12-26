/* Askworx customer dashboard: everything on it comes from portal_dashboard(), which only counts the
   projects in the signed-in customer's own plan. Uses the portal page's helpers (sess, CS, esc, dt, makeXlsx …). */
window.AWDash=(function(){
 const {TYPES,COL,num,money,short,none,card,stacked,bars,donut,columns}=AWChart;
 const STAGES=["Upcoming","Planning","Under Construction","Completed"],STC=["#5546A0","#C08627","#8C7BD6","#8A4B16"];
 const BANDS=["Under 10","10–50","50–100","100–500","500–1,000","1,000+","Not given"];
 const MON=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
 const cache=new Map();let pick="",group="all",data=null,seq=0,owner=null;
 const el=id=>document.getElementById(id);
 const act=o=>Object.entries(o).filter(([,v])=>v).map(([k,v])=>`data-d-${k}="${esc(String(v))}"`).join(" ");
 const main=types=>TYPES.slice(0,5).reduce((a,t)=>(+types[t]||0)>(+types[a]||0)?t:a,"Industrial");

 function leads(rows,right){
  if(!rows.length)return none;
  return `<div class="dx-leads">${rows.map(r=>`<button type="button" data-open="${esc(r.id)}" data-code="${esc(r.code)}"><i style="background:${COL[r.type]}"></i><span><b>${esc(r.title||r.code)}</b><small>${esc([r.code,r.city,r.state,r.type].filter(Boolean).join(" · "))}</small></span><em>${right(r)}</em></button>`).join("")}</div>`}
 function table(d){
  const used=TYPES.filter(t=>d.areas.some(a=>a.types[t])),T=d.areas.reduce((a,r)=>a+r.total,0)||1;
  const head=[d.by_city?"City":"State",...used,"Total leads","Share","Value (₹ Cr)"];
  const rows=d.areas.map(a=>[a.name,...used.map(t=>a.types[t]||0),a.total,Math.round(a.total/T*1000)/10+"%",a.value]);
  return{head,rows,used}}

 function tiles(d){
  const pl=sess.plan||{},end=pl.end||sess.end,lt=end?leftText(end):null;
  const T=[["all",num(d.total),"Project leads",pick?"in "+pick:"in your plan"],
   ["time",num(d.added30),"New leads","added in the last 30 days"],
   ["val",short(d.value),"Total project value",num(d.value_count)+" leads with a value"],
   ["val",d.typical?money(d.typical):"–","Typical project value","half are above, half below"],
   ["Commercial",num(d.by_city?d.cities:d.states),d.by_city?"Cities and towns":"States","with leads for you"]];
  if(lt)T.push(["time",lt[1]<0?"Expired":lt[0].replace(/ left$/,"").replace(/(months?) \d+ days?$/,"$1"),"Plan time left","valid till "+dt(end)]);
  const k=el("kpis");k.hidden=false;
  k.innerHTML=T.map(([i,v,l,s],n)=>`<div class="kpi dx-kpi" style="--i:${n}"><span class="kpi-i"><svg viewBox="0 0 24 24" aria-hidden="true">${KIC[i]}</svg></span><b class="kpi-n">${esc(v)}</b><span class="kpi-l">${l}</span><small>${esc(s)}</small></div>`).join("")}

 function paint(){
  const d=data,box=el("dx");
  const pl=sess.plan||{},cats=(pl.cats||[]).filter(Boolean),states=d.plan_states||[],area=d.by_city?"city":"state";
  const whole=/india/i.test(pl.cov||""),covered=whole?"All India":((pl.states||[]).join(", ")||states.join(", "));
  const top=d.areas.slice(0,10),types=TYPES.filter(t=>d.types[t]);
  const stage=STAGES.map((s,i)=>{const t=d.status[s]||{};return[s,Object.values(t).reduce((a,b)=>a+b,0),STC[i],act({kind:"status",value:s,type:main(t)})]});
  const now=new Date(),months=[];
  for(let i=11;i>=0;i--){const m=new Date(now.getFullYear(),now.getMonth()-i,1);months.push([MON[m.getMonth()]+" "+String(m.getFullYear()).slice(2),+d.months[m.getFullYear()+"-"+String(m.getMonth()+1).padStart(2,"0")]||0])}
  const yr=now.getFullYear(),done=Array.from({length:7},(_,i)=>[i===6?(yr+6)+" or later":String(yr+i),+d.completion[yr+i]||0]);
  const t=table(d);
  box.innerHTML=
  `<div class="dx-plan"><div><small>Your subscription covers</small><div class="dx-tags"><span>${esc(covered||"–")}</span>${(cats.length?cats:["All project types"]).map(c=>`<span class="alt">${esc(c)}</span>`).join("")}</div></div>
   ${states.length>1?`<label>Show dashboard for <select id="dx-state"><option value="">All my states (${states.length})</option>${states.map(s=>`<option${s===pick?" selected":""}>${esc(s)}</option>`).join("")}</select></label>`:""}</div>`+
  (!d.total?`<div class="dx-card"><h3>No project leads yet</h3><p>Leads that match your subscription will appear here.</p></div>`:
  `<div class="dx-head"><div><h2>Reports &amp; charts</h2><p>${num(d.total)} project leads${pick?" in "+esc(pick):" in your plan"}. Tap a bar, slice or project to open it.</p></div><button type="button" class="btn" id="dx-print">Print / Save as PDF</button></div>
  <div class="dx-chips" role="group" aria-label="Choose reports">${[["all","All"],["loc","Location"],["cat","Project type"],["status","Stage"],["value","Value"],["time","Time"],["rep","Summary report"]].map(([g,l])=>`<button type="button" data-g="${g}"${g===group?' class="on"':""}>${l}</button>`).join("")}</div>
  <div class="dx-grid">`+
  card(`Leads by ${area}`,`Top ${top.length} of ${num(d.areas.length)}${d.areas.length===100?"+":""}, split by project type`+(d.area_missing?` · ${num(d.area_missing)} leads have no ${area} recorded`:""),stacked(top,(r,x)=>x==="Not classified"?"":act({kind:area,value:r.name,type:x||main(r.types)})),"loc",2)+
  card("By project type","Share of your leads",donut(types.map(x=>[x,d.types[x].n,COL[x],x==="Not classified"?"":act({kind:"type",value:x,type:x})])),"cat")+
  card("By project stage","Where the projects stand today",donut(stage),"status")+
  card(`Project value by ${area}`,"Total ₹ Cr, biggest first",bars([...d.areas].sort((a,b)=>b.value-a.value).filter(a=>a.value).slice(0,8).map(a=>[a.name,a.value,act({kind:area,value:a.name,type:main(a.types)})]),money,"#5546A0"),"loc value")+
  card("Project stage by type","Which kind of project is at which stage",stacked(STAGES.filter(s=>d.status[s]).map(s=>({name:s,types:d.status[s],total:Object.values(d.status[s]).reduce((a,b)=>a+b,0)})),(r,x)=>x==="Not classified"?"":act({kind:"status",value:r.name,type:x||main(r.types)})),"status cat")+
  card("Project value ranges","Number of projects in each size (₹ Cr)",columns(BANDS.map(b=>[b,+d.bands[b]||0]),"#5546A0"),"value",2)+
  card("Value by project type","Total ₹ Cr",bars(types.filter(x=>d.types[x].value).map(x=>[x,d.types[x].value]),money,"#C08627"),"value cat")+
  card("Leads added each month","New leads in your plan, last 12 months",columns(months,"#C08627"),"time",2)+
  card("Expected completion","Projects by the year they are due",columns(done,"#8C7BD6"),"time")+
  (d.industries.length?card("Top industries","Industries with the most leads",bars(d.industries.map(([n,v])=>[n.split("›").pop().trim(),v,act({kind:"industry",value:n,type:"Industrial"})]),num,"#5546A0"),"cat",d.promoters.length?"h":3):"")+
  (d.promoters.length?card("Most active developers","Developers with the most projects",bars(d.promoters,num,"#8A4B16"),"cat",d.industries.length?"h":3):"")+
  card("Latest project leads","Newest first",leads(d.latest,r=>r.added?dt(r.added):""),"time loc","h")+
  card("Biggest projects","Highest project value",leads(d.biggest,r=>money(r.value)),"value","h")+
  card(`Summary report by ${area}`,"Leads and value for each "+area+(d.value_skipped?` · ${d.value_skipped} project value(s) look wrong and are left out of value totals`:""),
   t.rows.length?`<div class="dx-tbar"><button type="button" class="btn gold" id="dx-xlsx">Download Excel</button></div><div class="dx-tw"><table><thead><tr>${t.head.map(h=>`<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${t.rows.map(r=>`<tr>${r.map((v,i)=>`<td>${i&&typeof v==="number"?num(v):esc(String(v))}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`:none,"rep loc cat",3)+
  `</div>`);
  filter()}
 function filter(){el("dx").querySelectorAll(".dx-card[data-grp]").forEach(c=>{c.hidden=group!=="all"&&!c.dataset.grp.split(" ").includes(group)})}

 async function show(){
  if(document.body.dataset.view!=="dash"||!sess)return;
  if(owner!==sess.id){cache.clear();owner=sess.id;pick="";data=null}
  el("rsec").hidden=true;const box=el("dx");box.hidden=false;
  const my=++seq,key=pick;
  if(!cache.has(key)){
   if(!data)box.innerHTML='<div class="dx-card" role="status"><h3>Preparing your dashboard…</h3></div>';else box.classList.add("busy");
   const p=CS.rest("rpc/portal_dashboard",{method:"POST",body:{p:{state:key}}});cache.set(key,p);p.catch(()=>cache.delete(key))}
  else if(data===await cache.get(key).catch(()=>null))return;
  let d;try{d=await cache.get(key)}catch(x){if(my!==seq)return;box.classList.remove("busy");if(x&&x.status===401)return srvFail(x);
   data=null;el("kpis").hidden=true;box.innerHTML='<div class="dx-card" role="alert"><h3>We could not load your dashboard</h3><p>Please check your internet connection.</p><button type="button" class="btn gold" id="dx-retry">Try again</button></div>';return}
  if(my!==seq)return;
  box.classList.remove("busy");
  data={...d,areas:d.areas||[],types:d.types||{},status:d.status||{},bands:d.bands||{},months:d.months||{},completion:d.completion||{},industries:d.industries||[],promoters:d.promoters||[],latest:d.latest||[],biggest:d.biggest||[]};
  cache.set(key,Promise.resolve(data));
  tiles(data);paint()}

 /* open My Leads showing what was tapped */
 function open(o){
  CFG.forEach(([k])=>SEL[k].clear());el("q").value="";lastQ="";
  if(pick)SEL.state.add(pick);
  if(o.kind!=="type"){SEL[o.kind].clear();SEL[o.kind].add(o.value)}
  const t=o.type==="Residential + Commercial"?"Residential":o.type;
  if(PCAT[t])PT=t;else if(t){PT=null;SEL.category.add(t)}
  document.querySelectorAll("#filters input").forEach(i=>{i.checked=!!SEL[i.dataset.k]&&SEL[i.dataset.k].has(i.value.replace(/&amp;/g,"&"))});
  PG=1;setView("leads");render()}
 async function openProject(id,code){
  try{if(!LK(id)){const r=await rpc({...BASE,q:String(code||"").toLowerCase(),mode:"rows",offset:0,limit:50});r.rows.map(normRow).forEach(y=>SRV.byId.set(y.id,y))}}catch(x){}
  if(!LK(id)){awToast("Could not open that project. Please try again.","err");return}
  NAV.rows=[];openLead(id)}

 document.addEventListener("click",e=>{const box=el("dx");if(!box||!box.contains(e.target))return;let b;
  if(b=e.target.closest("[data-open]"))return void openProject(b.dataset.open,b.dataset.code);
  if(b=e.target.closest("[data-d-kind]"))return open({kind:b.dataset.dKind,value:b.dataset.dValue,type:b.dataset.dType});
  if(b=e.target.closest(".dx-chips [data-g]")){group=b.dataset.g;box.querySelectorAll(".dx-chips button").forEach(x=>x.classList.toggle("on",x===b));return filter()}
  if(e.target.closest("#dx-print"))return window.print();
  if(e.target.closest("#dx-retry"))return void show();
  if(e.target.closest("#dx-xlsx")){const t=table(data),a=document.createElement("a");
   a.href=URL.createObjectURL(makeXlsx(t.head,t.rows,t.head.map((h,i)=>i?18:28)));a.download="askworx-summary-report-"+new Date().toISOString().slice(0,10)+".xlsx";document.body.append(a);a.click();a.remove()}});
 document.addEventListener("change",e=>{if(e.target.id==="dx-state"){pick=e.target.value;show()}});
 return{show}
})();

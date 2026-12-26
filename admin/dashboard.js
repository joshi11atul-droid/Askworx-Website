/* Askworx admin dashboard reports. Customers and CRM come from what the panel has already loaded,
   orders from the orders table, and project totals from admin_dashboard(). */
window.AWAdminDash=(function(){
 const {TYPES,COL,HUES,num,money,short,none,card,stacked,bars,donut,columns,table}=AWChart;
 const MON=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
 const STAGES=["Upcoming","Planning","Under Construction","Completed"],CRM=["Leads","Demo","Prospect","Follow-up","Won","Lost","Archive"];
 const BANDS=["Under 10","10–50","50–100","100–500","500–1,000","1,000+","Not given"];
 const $=(s,r=document)=>r.querySelector(s);
 let group="all",ctx=null,data={p:null,o:null},seq=0,sheets={};
 const count=(list,key)=>list.reduce((m,x)=>{for(const k of [].concat(key(x)))if(k)m[k]=(m[k]||0)+1;return m},{});
 const sorted=(o,n)=>Object.entries(o).sort((a,b)=>b[1]-a[1]).slice(0,n);
 /* 12 calendar months ending this month (dir -1) or starting with it (dir 1) */
 const months=dir=>{const now=new Date();return Array.from({length:12},(_,i)=>{const d=new Date(now.getFullYear(),now.getMonth()+(dir>0?i:i-11),1);return[d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0"),MON[d.getMonth()]+" "+String(d.getFullYear()).slice(2)]})};
 const perMonth=(list,date,dir=-1,amount=()=>1)=>{const m={};list.forEach(x=>{const k=String(date(x)||"").slice(0,7);if(k)m[k]=(m[k]||0)+amount(x)});return months(dir).map(([k,l])=>[l,m[k]||0])};
 const go=hash=>`data-go="${hash}"`;
 const head=(title,note)=>`<h2 class="dx-sec" data-sec="${title[0]}">${title[1]}<small>${note}</small></h2>`;

 function customers(){
  const {users,sub,days,expiryDays}=ctx,U=users.filter(u=>u.status!=="Draft"),st=count(U,sub);
  const states=count(U.filter(u=>u.coverage!=="Pan India"),u=>u.states||[]),cov=count(U,u=>u.coverage);
  const cats=count(U,u=>u.categories&&u.categories.length?u.categories:["All types"]);
  const trial=U.filter(u=>u.type!=="Paid").length,paid=U.length-trial,lapsed=U.filter(u=>u.type!=="Paid"&&days(u.end)<0).length;
  return head(["cust","Customers"],num(U.length)+" accounts")+
  card("New accounts by month","Last 12 months",columns(perMonth(U,u=>u.created),HUES[0]),"cust",2)+
  card("Subscription status","Tap to see those customers",donut([["Active",st.Active||0,HUES[0]],["Trial",st.Trial||0,HUES[2]],["Expiring",st.Expiring||0,HUES[1]],["Expired",st.Expired||0,HUES[3]]].map(([l,n,c])=>[l,n,c,go("#/users?sub="+l)]),"accounts"),"cust")+
  card("Subscriptions ending each month","Next 12 months: who needs a renewal call",columns(perMonth(U.filter(u=>u.end&&days(u.end)>=0),u=>u.end,1),HUES[1]),"cust",2)+
  card("Paid and trial","How many accounts pay",donut([["Paid",paid,HUES[0]],["Trial running",trial-lapsed,HUES[2]],["Trial ended, not paid",lapsed,HUES[3]]],"accounts"),"cust")+
  card("Plan coverage","State, multi-state or all India",bars(sorted(cov,5),num,HUES[0]),"cust")+
  card("States customers subscribe to","Not counting all-India plans",bars(sorted(states,10),num,HUES[1]),"cust")+
  card("Project types chosen","Accounts per type",bars(sorted(cats,6),num,HUES[2]),"cust")}

 function revenue(){
  const o=data.o;if(!o)return"";
  const amt=x=>+x.amount||0,paid=o.filter(x=>x.status==="Paid"),open=o.filter(x=>x.status!=="Paid"),total=paid.reduce((a,x)=>a+amt(x),0),tax=paid.reduce((a,x)=>a+(+x.tax_amount||0),0);
  const inr=v=>"₹"+num(v),by={};paid.forEach(x=>{const k=x.coverage+" · "+x.duration;by[k]=(by[k]||0)+amt(x)});
  return head(["rev","Money"],"online orders")+
  card("Money received by month","Paid online orders, GST included",columns(perMonth(paid,x=>x.paid_at||x.created_at,-1,amt),HUES[0],v=>v>=1e5?"₹"+(v/1e5).toFixed(1)+"L":v>=1e3?"₹"+Math.round(v/1e3)+"k":"₹"+num(v)),"rev",2)+
  card("Orders","Paid and not completed",donut([["Paid",paid.length,HUES[0],go("#/orders")],["Not completed",open.filter(x=>x.status!=="Failed").length,HUES[1],go("#/orders")],["Failed",open.filter(x=>x.status==="Failed").length,HUES[3],go("#/orders")]],"orders"),"rev")+
  card("Money received by plan","Coverage and duration",bars(sorted(by,8),inr,HUES[1]),"rev","h")+
  card("Money summary","All paid online orders",`<div class="dx-facts">${[["Received",inr(total)],["of which GST",inr(tax)],["Paid orders",num(paid.length)],["Average order",paid.length?inr(total/paid.length):"–"],["Orders not completed",num(open.length)],["Value of those",inr(open.reduce((a,x)=>a+amt(x),0))]].map(([l,v])=>`<div><small>${l}</small><b>${v}</b></div>`).join("")}</div>`,"rev","h")}

 function crm(){
  const {crmLeads:L,convs,days}=ctx;if(!ctx.crmOk)return"";
  const open=x=>!["Won","Lost","Archive"].includes(x.stage),st=count(L,x=>x.stage),src=count(L,x=>x.source||"Not recorded");
  const due={"Overdue":0,"Today":0,"Next 7 days":0,"Later":0,"No date set":0};
  L.filter(open).forEach(x=>{if(!x.next_fu)return due["No date set"]++;const d=days(x.next_fu);due[d<0?"Overdue":d===0?"Today":d<=7?"Next 7 days":"Later"]++});
  const who={};L.forEach(x=>{const k=x.creator||"Not recorded",w=who[k]||(who[k]={total:0,over:0});w.total++;w[x.stage]=(w[x.stage]||0)+1;if(open(x)&&x.next_fu&&days(x.next_fu)<0)w.over++});
  const rows=Object.entries(who).sort((a,b)=>b[1].total-a[1].total).map(([k,w])=>[k,...CRM.slice(0,6).map(s=>w[s]||0),w.total,w.over]);
  sheets.crm={name:"askworx-crm-team",head:["Added by",...CRM.slice(0,6),"All leads","Overdue follow-ups"],rows};
  return head(["crm","CRM"],num(L.length)+" leads")+
  card("Sales stages","Where every lead stands",bars(CRM.filter(s=>st[s]).map(s=>[s,st[s],go("crm")]),num,HUES[0]),"crm")+
  card("Follow-ups","Open leads by next follow-up date",donut([["Overdue",due.Overdue,HUES[3]],["Today",due.Today,HUES[1]],["Next 7 days",due["Next 7 days"],HUES[2]],["Later",due.Later,HUES[0]],["No date set",due["No date set"],HUES[5]]].map(x=>[...x,go("crm")])),"crm")+
  card("Where leads come from","Source recorded on the lead",bars(sorted(src,8),num,HUES[1]),"crm")+
  card("Leads added each month","Last 12 months",columns(perMonth(L,x=>x.created_at),HUES[0]),"crm","h")+
  card("Conversations each month","Calls and notes logged, last 12 months",columns(perMonth(convs,x=>x.at),HUES[1]),"crm","h")+
  card("Team report","Leads by the person who added them",`<div class="dx-tbar"><button type="button" class="btn" data-xl="crm">Download Excel</button></div>`+table(sheets.crm.head,rows),"crm rep",3)}

 function projects(){
  const p=data.p;if(!p)return"";
  const used=TYPES.filter(t=>p.areas.some(a=>a.types[t])),top=p.areas.slice(0,10);
  const cover=count(ctx.users.filter(u=>u.status!=="Draft"&&ctx.days(u.end)>=0&&u.coverage!=="Pan India"),u=>u.states||[]);
  const rows=p.areas.map(a=>[a.name,...used.map(t=>a.types[t]||0),a.total,a.value,cover[a.name]||0]);
  sheets.states={name:"askworx-state-report",head:["State",...used,"Projects","Value (₹ Cr)","Current state-plan customers"],rows};
  const given=ctx.users.filter(u=>u.status!=="Draft"&&u.pcount&&ctx.days(u.end)>=0).sort((a,b)=>b.pcount-a.pcount).slice(0,10);
  const m=p.missing;
  return head(["proj","Projects"],num(p.total)+" projects · "+num(p.added30)+" added in 30 days · "+short(p.value)+" total value"+(p.hidden?" · "+num(p.hidden)+" hidden":""))+
  card("Projects by state",`Top ${top.length} of ${p.areas.length}, split by project type`,stacked(top,(r,x)=>go("#/projects?state="+encodeURIComponent(r.name))),"proj",2)+
  card("By project type","All projects",donut(TYPES.filter(t=>p.types[t]).map(t=>[t,p.types[t],COL[t]]),"projects"),"proj")+
  card("By project stage","Tap to see those projects",donut(STAGES.map((s,i)=>[s,p.status[s]||0,HUES[i],go("#/projects?status="+encodeURIComponent(s))]),"projects"),"proj")+
  card("Projects and RERA","The two products you sell",donut([["Projects",p.sources.Projects||0,HUES[0]],["RERA",p.sources.RERA||0,HUES[1]]],"projects"),"proj")+
  card("Project value ranges","Number of projects in each size (₹ Cr)",columns(BANDS.map(b=>[b,+p.bands[b]||0]),HUES[0]),"proj")+
  card("Projects added each month","Last 12 months",columns(perMonth(Object.entries(p.months),x=>x[0],-1,x=>x[1]),HUES[1]),"proj",2)+
  card("Top industries","Where industry is recorded",bars(p.industries.map(([n,v])=>[n.split("›").pop().trim(),v]),num,HUES[2]),"proj")+
  card("Leads given to customers","Current customers with the most leads",bars(given.map(u=>[u.company,u.pcount,`data-a="uview" data-id="${u.id}"`]),num,HUES[0]),"proj cust","h")+
  card("Value by state","Total ₹ Cr, biggest first",bars([...p.areas].sort((a,b)=>b.value-a.value).slice(0,10).map(a=>[a.name,a.value]),money,HUES[3]),"proj","h")+
  card("State report","Projects and current customers for each state",`<div class="dx-tbar"><button type="button" class="btn" data-xl="states">Download Excel</button></div>`+table(sheets.states.head,rows),"proj rep",3)+
  head(["check","Data check"],"things worth fixing")+
  card("Missing details","Projects with a blank field",bars([["No contact",m.contact],["No project value",m.value],["No city",m.city],["No state",m.state],["No project type",m.type]],num,HUES[3]),"check","h")+
  card("Values that look wrong",`${num(p.wrong_count)} project(s) above ₹1,00,000 Cr are left out of value totals. Tap one to open and correct it.`,p.wrong.length?`<div class="dx-leads dx-scroll">${p.wrong.map(r=>`<button type="button" data-fix="${ctx.esc(r.id)}"><i style="background:${HUES[3]}"></i><span><b>${ctx.esc(r.title||r.code)}</b><small>${ctx.esc(r.code)}</small></span><em>${money(r.value)}</em></button>`).join("")}</div>`:'<div class="dx-none">None found.</div>',"check","h")}

 const CHIPS=[["all","All"],["cust","Customers"],["rev","Money"],["crm","CRM"],["proj","Projects"],["check","Data check"],["rep","Excel reports"]];
 function paint(){
  const box=$("#adx");if(!box||!ctx)return;sheets={};
  const body=customers()+revenue()+crm()+(data.p?projects():data.p===false?card("Project reports","Could not load the project totals. Refresh the page to try again.","","proj check rep",3):card("Project reports","Counting projects…","","proj check rep",3));
  box.innerHTML=`<div class="dx-head"><div><h2>Reports &amp; charts</h2><p>Tap a bar, slice or name to open it.</p></div><button type="button" class="btn" data-print>Print / Save as PDF</button></div>
  <div class="dx-chips">${CHIPS.filter(c=>(c[0]!=="rev"||data.o)&&(c[0]!=="crm"||ctx.crmOk)).map(([g,l])=>`<button type="button" data-g="${g}"${g===group?' class="on"':""}>${l}</button>`).join("")}</div><div class="dx-grid">${body}</div>`;
  filter()}
 function filter(){const box=$("#adx");box.querySelectorAll(".dx-card[data-grp]").forEach(c=>{c.hidden=group!=="all"&&!c.dataset.grp.split(" ").includes(group)});box.querySelectorAll(".dx-sec").forEach(h=>{h.hidden=group!=="all"&&group!==h.dataset.sec})}

 /* c: what the admin panel already knows; db: the Supabase client */
 async function show(c,db){
  ctx=c;const my=++seq;paint();
  const [p,o]=await Promise.all([
   db.rest("rpc/admin_dashboard",{method:"POST",body:{}}).catch(()=>false),
   c.ordersOk?db.all("orders?select=status,amount,tax_amount,coverage,duration,paid_at,created_at&order=created_at.desc").catch(()=>null):null]);
  if(my!==seq)return;data={p,o};paint()}

 document.addEventListener("click",e=>{const box=$("#adx");if(!box||!box.contains(e.target))return;let b;
  if(b=e.target.closest("[data-fix]"))return void ctx.open(b.dataset.fix);
  if(b=e.target.closest("[data-go]")){const h=b.dataset.go;if(h==="crm")window.open("crm/index.html","askworx-crm");else location.hash=h;return}
  if(b=e.target.closest(".dx-chips [data-g]")){group=b.dataset.g;box.querySelectorAll(".dx-chips button").forEach(x=>x.classList.toggle("on",x===b));return filter()}
  if(e.target.closest("[data-print]"))return window.print();
  if(b=e.target.closest("[data-xl]")){const s=sheets[b.dataset.xl];if(!s)return;const a=document.createElement("a");a.href=URL.createObjectURL(AWXLSX.write(s.head,s.rows,s.head.map((h,i)=>i?20:28),"Report"));a.download=s.name+"-"+new Date().toISOString().slice(0,10)+".xlsx";document.body.append(a);a.click();a.remove()}});
 return{show}
})();

/* Small chart pieces shared by the customer and admin dashboards (styles in dashboard.css).
   "act" is a ready-made HTML attribute string that makes a mark clickable. */
window.AWChart=(function(){
 const TYPES=["Industrial","Residential","Residential + Commercial","Commercial","Government","Not classified"];
 const COL={"Industrial":"#5546A0","Residential":"#C08627","Residential + Commercial":"#8C7BD6","Commercial":"#8A4B16","Government":"#C9A45C","Not classified":"#B9B4C6"};
 const HUES=["#5546A0","#C08627","#8C7BD6","#8A4B16","#C9A45C","#B9B4C6"];
 const e=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const num=v=>Number(v||0).toLocaleString("en-IN",{maximumFractionDigits:0});
 const money=v=>"₹"+Number(v||0).toLocaleString("en-IN",{maximumFractionDigits:Number(v)<100?2:0})+" Cr";
 const short=v=>v>=1e5?"₹"+(v/1e5).toLocaleString("en-IN",{maximumFractionDigits:2})+" lakh Cr":money(v);
 const none='<div class="dx-none">No data yet.</div>';
 const card=(title,sub,body,grp,wide)=>`<section class="dx-card${wide?" w"+wide:""}" data-grp="${grp}"><h3>${title}</h3><p>${sub}</p>${body}</section>`;
 const tag=(act,cls,inner,title)=>act?`<button type="button" class="${cls}"${title?` title="${e(title)}"`:""} ${act}>${inner}</button>`:`<span class="${cls}"${title?` title="${e(title)}"`:""}>${inner}</span>`;
 /* rows: {name,types:{type:count},total}; act(row,type) */
 function stacked(rows,act=()=>""){
  if(!rows.length)return none;
  const max=Math.max(1,...rows.map(r=>r.total)),used=TYPES.filter(t=>rows.some(r=>r.types[t]));
  return `<div class="dx-leg">${used.map(k=>`<span><i style="background:${COL[k]}"></i>${e(k)}</span>`).join("")}</div><div class="dx-rows">${rows.map(r=>{const t=Object.values(r.types).reduce((a,b)=>a+b,0);
   return `<div class="dx-row">${tag(act(r),"dx-name",e(r.name),r.name)}<span class="dx-track"><span class="dx-stack" style="width:${Math.max(2,t/max*100).toFixed(1)}%">${used.filter(x=>r.types[x]).map(x=>`<button type="button" aria-label="${e(r.name+", "+x+": "+r.types[x])}" data-tip="${e(r.name+" · "+x+": "+num(r.types[x]))}" style="flex:${r.types[x]};background:${COL[x]}" ${act(r,x)}></button>`).join("")}</span></span><b>${num(r.total)}</b></div>`}).join("")}</div>`}
 /* rows: [name,value,act] */
 function bars(rows,fv=num,col=HUES[0]){
  if(!rows.length)return none;
  const max=Math.max(1,...rows.map(r=>r[1]));
  return `<div class="dx-rows">${rows.map(([name,v,act])=>`<div class="dx-row">${tag(act,"dx-name",e(name),name)}<span class="dx-track"><i style="width:${v?Math.max(2,v/max*100).toFixed(1):0}%;background:${col}" data-tip="${e(name+": "+fv(v))}"></i></span><b>${fv(v)}</b></div>`).join("")}</div>`}
 /* items: [label,count,colour,act] */
 function donut(items,unit="leads"){
  items=items.filter(x=>x[1]);if(!items.length)return none;
  const T=items.reduce((a,x)=>a+x[1],0);let at=0;
  const stops=items.map(([,n,c])=>{const s=at;at+=n/T*100;return `${c} ${s.toFixed(2)}% ${Math.max(s,at-.5).toFixed(2)}%,#fff ${Math.max(s,at-.5).toFixed(2)}% ${at.toFixed(2)}%`}).join(",");
  return `<div class="dx-donut"><div class="dx-ring" style="background:conic-gradient(${stops})"><b>${num(T)}<small>${unit}</small></b></div><div class="dx-list">${items.map(([l,n,c,act])=>`<${act?'button type="button" '+act:"div"}><i style="background:${c}"></i><span>${e(l)}</span><em>${num(n)}</em><small>${Math.round(n/T*100)}%</small></${act?"button":"div"}>`).join("")}</div></div>`}
 /* items: [label,value] */
 function columns(items,col=HUES[0],fv=num){
  if(!items.some(x=>x[1]))return none;
  const max=Math.max(1,...items.map(x=>x[1]));
  return `<div class="dx-cols">${items.map(([l,n])=>`<div data-tip="${e(l+": "+fv(n))}"><b>${n?fv(n):""}</b><span><i style="height:${n?Math.max(2,n/max*100).toFixed(1):0}%;background:${col}"></i></span><small>${e(l)}</small></div>`).join("")}</div>`}
 const table=(head,rows)=>rows.length?`<div class="dx-tw"><table><thead><tr>${head.map(h=>`<th>${e(h)}</th>`).join("")}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map((v,i)=>`<td>${i&&typeof v==="number"?num(v):e(v)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`:none;
 /* hover and keyboard read-out for every mark that carries data-tip */
 const tip=(ev,on)=>{let t=document.getElementById("dx-tip");const s=on&&ev.target.closest&&ev.target.closest("[data-tip]");
  if(!s){if(t)t.hidden=true;return}
  if(!t){t=document.createElement("div");t.id="dx-tip";document.body.append(t)}
  t.textContent=s.dataset.tip;t.hidden=false;const r=s.getBoundingClientRect();
  t.style.left=Math.max(8,Math.min(innerWidth-t.offsetWidth-8,r.left+r.width/2-t.offsetWidth/2))+"px";t.style.top=Math.max(8,r.top-t.offsetHeight-8)+"px"};
 document.addEventListener("pointerover",ev=>tip(ev,true));document.addEventListener("focusin",ev=>tip(ev,true));
 addEventListener("scroll",()=>{const t=document.getElementById("dx-tip");if(t)t.hidden=true},{passive:true});
 return{TYPES,COL,HUES,num,money,short,none,card,stacked,bars,donut,columns,table}
})();

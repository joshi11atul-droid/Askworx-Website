/* AskWorx motion – word-by-word headline reveals, scroll reveals, opening dark panels, hero drift and a progress line.
   Works on the website and the customer portal; does nothing for visitors who prefer reduced motion. */
(function(){
'use strict';
const D=document,H=D.documentElement;
if(matchMedia('(prefers-reduced-motion: reduce)').matches||!('IntersectionObserver' in window)){H.classList.remove('aw-m');return}
H.classList.add('aw-m');
const $$=(s,r=D)=>[...r.querySelectorAll(s)];

/* ---- split a heading into words (keeps inner tags such as <em> or <br> whole) ---- */
function split(el){if(el.dataset.awText===el.textContent&&el.querySelector('.aw-w'))return false;
 const frag=D.createDocumentFragment();let i=0;
 [...el.childNodes].forEach(n=>{
  if(n.nodeType===3){n.textContent.split(/(\s+)/).forEach(t=>{if(!t)return;if(/^\s+$/.test(t)){frag.append(D.createTextNode(t));return}const s=D.createElement('span');s.className='aw-w';s.style.setProperty('--i',i++);s.textContent=t;frag.append(s)})}
  else if(n.nodeName==='BR'){frag.append(n)}
  else{const s=D.createElement('span');s.className='aw-w';s.style.setProperty('--i',i++);s.append(n);frag.append(s)}});
 el.textContent='';el.append(frag);el.classList.add('aw-split');el.dataset.awText=el.textContent;return true}
/* content managed in the admin panel can replace a heading's text later: split it again and replay */
const mo=new MutationObserver(ms=>ms.forEach(m=>{const el=m.target.closest&&m.target.closest('.aw-split')||m.target;if(el.classList&&el.classList.contains('aw-split')&&split(el)){el.classList.remove('aw-in');void el.offsetWidth;el.classList.add('aw-in')}}));
const watch=el=>mo.observe(el,{childList:true,characterData:true,subtree:true});

/* ---- page intro: hero headline ---- */
$$('.hero>.w>.reveal>h1,.phero>.w>h1,.hero.pt>.w>h1').forEach(h=>{split(h);h.style.setProperty('--d0','.18s');h.classList.add('aw-in');watch(h)});

/* ---- scroll reveals ---- */
const io=new IntersectionObserver(es=>es.forEach(en=>{if(!en.isIntersecting)return;en.target.classList.add(en.target.classList.contains('aw-split')?'aw-in':'in');io.unobserve(en.target)}),{rootMargin:'0px 0px -10% 0px',threshold:.12});
$$('main h2, section h2, .band h2').forEach(h=>{if(h.closest('dialog,.doc,.cx,.cx-inline,.formcard,#demoform,#trialform'))return;split(h);watch(h);io.observe(h)});
/* siblings that reveal together come in one after another */
const groups=new Map();$$('.reveal').forEach(el=>{if(el.style.getPropertyValue('--d'))return;const p=el.parentNode;const n=groups.get(p)||0;groups.set(p,n+1);if(n)el.style.setProperty('--d',Math.min(n*.08,.48).toFixed(2)+'s')});
/* blocks that had no animation yet: footer columns, cards in portal and legal pages */
$$('footer.site .cols>div, footer.site .legal, .doc>section, .doc>h2, .doc>p, .state-box').forEach((el,k)=>{if(el.classList.contains('reveal'))return;el.classList.add('aw-r');const p=el.parentNode,n=[...p.children].indexOf(el);el.style.setProperty('--d',Math.min(n*.07,.35).toFixed(2)+'s');io.observe(el)});

/* ---- dark panels open out, hero drifts, progress line ---- */
const grow=$$('section.dark, .band, footer.site');grow.forEach(el=>el.classList.add('aw-grow'));
const bar=D.createElement('div');bar.className='aw-prog';bar.setAttribute('aria-hidden','true');D.body.append(bar);
let ticking=false;
function frame(){ticking=false;const vh=innerHeight,y=scrollY,max=Math.max(1,D.documentElement.scrollHeight-vh);
 H.style.setProperty('--sy',Math.min(y,1200).toFixed(1));bar.style.setProperty('--p',(y/max).toFixed(4));
 grow.forEach(el=>{const t=el.getBoundingClientRect().top,g=Math.max(0,Math.min(1,(vh-t)/(vh*.55)));el.style.setProperty('--g',g.toFixed(3))})}
addEventListener('scroll',()=>{if(!ticking){ticking=true;requestAnimationFrame(frame)}},{passive:true});
addEventListener('resize',frame,{passive:true});frame();
})();

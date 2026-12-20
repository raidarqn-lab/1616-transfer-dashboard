import {readTech,branchView} from './alliance-tech-core.mjs?v=1';
import {serverDay} from './member-absences-core.mjs?v=server-utc2-1';
import {scoreWeekLabel,scoreWeekStart} from './score-week-navigation.mjs?v=dashboard-1';

const paths={
 tree:'M9 3h6v5H9zM3 16h6v5H3zM15 16h6v5h-6zM12 8v4M6 16v-4h12v4',
 list:'M3 6h2m4 0h12M3 12h2m4 0h12M3 18h2m4 0h12',
 refresh:'M20 11a8 8 0 1 0-2 6M20 4v7h-7',
 check:'m5 12 4 4 10-10',
 Development:'M12 21V10M12 14C6 14 3 10 3 5c6 0 9 3 9 9Zm0-3c0-6 4-9 9-9 0 6-3 9-9 9ZM5 21h14',
 War:'M12 2 3 6v5q0 7 9 11 9-4 9-11V6ZM12 6v12M7 10h10',
 close:'m6 6 12 12M6 18 18 6'
};
const symbol=key=>'<svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[key]+'"/></svg>';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const locale=()=>document.documentElement.lang||'en';
const count=n=>n==null?'—':n.toLocaleString(locale());
const pct=f=>f==null?'—':f.toLocaleString(locale(),{style:'percent',maximumFractionDigits:2});
const observed=ms=>new Date(ms).toLocaleString(locale(),{timeZone:'UTC',year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})+' UTC';
const art=n=>'<span class="at-art">'+symbol(n.branch)+'<img src="'+n.icon+'" alt="" referrerpolicy="no-referrer" loading="lazy" decoding="async"></span>';
const level=n=>'<bdi translate="no">'+n.level+' / '+n.cap+'</bdi>';
const bar=n=>'<progress max="1" value="'+(n.max?1:n.share??0)+'" aria-label="Research progress"></progress>';
const progress=n=>n.max?'<span class="at-max">'+symbol('check')+'<span>Max level</span></span>':'<bdi>'+pct(n.share)+'</bdi>';
const amount=n=>n.max||!n.target?'—':count(n.points)+' / '+count(n.target);
function bridge(tier,nodes,selection){
 // Normalized coordinates keep lines attached when labels wrap or the panel resizes.
 const lines=tier.flatMap(n=>n.links.map(id=>{
  const x=(n.lane-1)*100,y=(nodes.find(t=>t.id===id).lane-1)*100;
  return '<path class="'+([n.id,id].includes(selection)?'at-trace':'')+'" d="M'+x+' 0 V6 Q'+x+' 16 '+(x+y)/2+' 16 T'+y+' 26 V32"/>';
 }));
 return lines.length?'<svg class="at-bridge" aria-hidden="true" viewBox="0 0 600 32" preserveAspectRatio="none">'+lines.join('')+'</svg>':'';
}
function tree(view,selection){
 return '<div class="at-tree">'+view.tiers.map(tier=>
  '<div class="at-tier">'+tier.map(n=>
   '<button type="button" data-node="'+n.id+'" data-lane="'+n.lane+'" class="at-node'+(n.max?' is-max':'')+'" aria-pressed="'+(n.id===selection)+'">'+
   art(n)+'<span class="at-caption"><strong>'+n.name+'</strong><span class="at-numbers">'+level(n)+progress(n)+'</span></span>'+
   (n.max||n.share===null?'':bar(n))+'</button>'
  ).join('')+'</div>'+bridge(tier,view.nodes,selection)).join('')+'</div>';
}
function list(view,selection){
 return '<div class="at-list"><div class="at-line at-headings"><span>Technology</span><span>Level</span><span>Points donated</span><span>Points left</span></div>'+
 view.nodes.map(n=>'<button type="button" data-node="'+n.id+'" aria-pressed="'+(n.id===selection)+'" class="at-line">'+
 '<span class="at-id">'+art(n)+'<strong>'+n.name+'</strong></span>'+level(n)+
 '<span class="at-pool"><bdi>'+amount(n)+'</bdi>'+(n.share!==null?bar(n):'')+'</span>'+
 '<span class="at-left">'+(n.left===null?progress(n):'<span>'+count(n.left)+'</span><small>'+pct(n.share)+'</small>')+'</span></button>').join('')+'</div>';
}
const pair=(label,value)=>'<div><dt>'+label+'</dt><dd>'+value+'</dd></div>';
function detail(n,view,reading){
 const bonus=l=>pct(n.bonus*l/100);
 const before=view.tiers[n.tier-2]||[];
 const prior=reading.previous&&n.change!=null?pair('Points gained','<bdi>+'+count(n.change)+'</bdi>'):'';
 return '<div class="at-identity">'+art(n)+'<div><span class="at-hint"><span>Level</span> '+level(n)+'</span><h3>'+n.name+'</h3></div></div>'+
 '<div class="at-percent"><span>Research progress</span>'+progress(n)+'</div>'+
 (n.max||n.share!==null?bar(n):'')+
 '<dl>'+(!n.max?pair('Points donated',count(n.points))+pair('Point target',n.target?count(n.target):'—')+pair('Points left',count(n.left)):'')+
 (n.bonus?pair('Current effect',bonus(n.level))+(n.max?'':pair('Next level',bonus(n.level+1))):'')+
 prior+'</dl>'+(prior?'<small><span>Since</span> '+observed(reading.previous)+'</small>':'')+
 (before.length?'<h4>Requires level 1</h4><ul>'+before.map(p=>'<li>'+(p.level>0?symbol('check'):'<span>○</span>')+'<span>'+p.name+'</span></li>').join('')+'</ul>':'');
}
function donors(rows,week){
 const top=rows.filter(p=>p.total!=null).sort((a,b)=>b.total-a.total);
 return '<h3>Weekly donations</h3><small>'+scoreWeekLabel(week,locale())+'</small>'+
 (top.length?'<div class="at-sum"><strong>'+count(top.reduce((s,p)=>s+p.total,0))+'</strong> <span>points</span></div>'+
 '<small><bdi>'+top.length+' / '+rows.length+'</bdi> <span>members recorded</span></small>'+
 '<ol>'+top.slice(0,5).map((p,i)=>'<li><small>'+(i+1)+'</small><bdi translate="no">'+esc(p.name)+'</bdi><strong>'+count(p.total)+'</strong></li>').join('')+'</ol>':
 '<p>No donation scores yet.</p>')+
 '<button type="button" data-action="donations">Alliance Donations</button>';
}
const control=(key,active,label=key)=>'<button type="button" data-action="'+key+'" aria-pressed="'+active+'">'+symbol(key)+'<span>'+label+'</span></button>';
const reload='<button type="button" data-action="refresh">'+symbol('refresh')+'<span>Refresh</span></button>';

export function setupAllianceTech({root,call,openDonations}){
 let reading,active='Development',mode='tree',selection,request=0,weekly,week,boardError;
 const at=s=>root.querySelector(s);
 const small=()=>root.clientWidth<800;
 function draw(){
  const view=branchView(reading,active);
  const selected=view.nodes.find(n=>n.id===selection)??view.funded[0]??view.nodes[0];
  selection=selected.id;
  root.innerHTML='<div class="at-page"><header class="at-top"><div><span class="at-kicker" translate="no">NvSP · 1616</span><h2>Alliance Tech</h2></div>'+
   '<div class="at-stamp"><small><span>Observed</span> <bdi>'+observed(reading.time)+'</bdi></small>'+reload+'</div></header>'+
   '<div class="at-tools"><div class="at-pick">'+['Development','War'].map(b=>control(b,b===active)).join('')+'</div>'+
   '<div class="at-pick at-switch">'+control('tree',mode==='tree','Tree')+control('list',mode==='list','List')+'</div></div>'+
   '<div class="at-body"><div class="at-map"><div class="at-summary"><span>'+symbol('check')+'<bdi>'+view.complete+' / '+view.nodes.length+'</bdi> <span>Max level</span></span>'+
   (view.funded.length?'<button type="button" data-action="closest"><span>Closest to target</span> <strong>'+view.funded[0].name+'</strong> <bdi>'+pct(view.funded[0].share)+'</bdi></button>':'')+'</div>'+
   (mode==='tree'?tree(view,selection):list(view,selection))+'</div>'+
   '<aside class="at-side"><div class="at-info">'+detail(selected,view,reading)+'</div><div class="at-donors"></div></aside></div>'+
   '<dialog aria-label="Technology"><button type="button" data-action="close" aria-label="Close">'+symbol('close')+'</button><div class="at-info"></div></dialog></div>';
  drawDonors();
 }
 function drawDonors(){
  const box=at('.at-donors');
  if(!box)return;
  box.innerHTML=weekly?donors(weekly,week):'<h3>Weekly donations</h3>'+(boardError?
   '<p>Weekly donations are unavailable.</p><button type="button" data-action="donations">Alliance Donations</button>':'<p role="status">Loading…</p>');
 }
 async function load(){
  const ticket=++request;
  reading=weekly=null;boardError=false;
  root.innerHTML='<div class="at-page" role="status"><h2>Alliance Tech</h2><p>Loading…</p></div>';
  try{
   const data=await call({action:'hub-content-list',kind:'nvsp-alliance-tech'});
   if(ticket!==request||root.hidden)return;
   reading=readTech(data);
   if(!reading){
    root.innerHTML='<div class="at-page"><h2>Alliance Tech</h2><p>No readings yet</p>'+reload+'</div>';return;
   }
   draw();
  }catch{
   if(ticket===request)root.innerHTML='<div class="at-page" role="alert"><h2>Alliance Tech</h2><p>Alliance Tech is unavailable.</p>'+reload+'</div>';
   return;
  }
  const today=serverDay();
  week=scoreWeekStart(today);
  try{
   const {scoreReader}=await import('./hub-overview-scores.mjs?v=1');
   if(ticket!==request)return;
   const board=await scoreReader({call,today,force:true}).donations(week);
   if(ticket!==request)return;
   weekly=board.rows;
  }catch{
   if(ticket!==request)return;
   boardError=true;
  }
  drawDonors();
 }
 root.addEventListener('error',event=>{
  if(event.target.matches?.('.at-art img'))event.target.remove();
 },true);
 root.addEventListener('click',e=>{
  const button=e.target.closest('button');
  if(!button)return;
  const key=button.dataset.action;
  if(key==='refresh')return load();
  if(key==='donations')return openDonations();
  if(key==='close')return at('dialog').close();
  if(!reading)return;
  if(key==='tree'||key==='list')mode=key;
  else if(key==='Development'||key==='War')active=key;
  else if(key==='closest')selection=branchView(reading,active).funded[0].id;
  else if(button.dataset.node)selection=Number(button.dataset.node);
  else return;
  draw();
  if(button.dataset.node||key==='closest'){
   const target=at('[data-node="'+selection+'"]');
   target.focus({preventScroll:true});
   if(key==='closest')target.scrollIntoView({block:'center'});
   if(small()){
    const modal=at('dialog');
    modal.querySelector('.at-info').innerHTML=at('.at-side .at-info').innerHTML;
    modal.showModal();
   }
  }else at('[data-action="'+key+'"]').focus({preventScroll:true});
 });
 window.addEventListener('nova-alliance-tech-open',load);
 window.addEventListener('nova-alliance-tech-close',()=>{
  request++;at('dialog[open]')?.close();reading=weekly=null;root.replaceChildren();
 });
 window.addEventListener('nova-language-change',()=>{
  if(reading&&!root.hidden&&!at('dialog[open]'))draw();
 });
}

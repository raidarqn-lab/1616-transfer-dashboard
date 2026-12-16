import {serverDay,validDate} from './member-absences-core.mjs?v=server-utc2-1';

const escape = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function absenceFlag(key,from=serverDay(),to=from){
  if(!key||!validDate(from)||!validDate(to)||from>to)return '';
  return `<span class="member-away-flag" data-absence-player="${escape(key)}" data-absence-from="${escape(from)}" data-absence-to="${escape(to)}" hidden></span>`;
}
export function appendAbsenceFlag(target,key,from,to){target.insertAdjacentHTML('beforeend',absenceFlag(key,from,to));}

// Explicit player/date placeholders only. This layer never writes attendance or scores.
export function installAbsenceFlags(store,root=document.body){
  let queued=false,lastRead=0,disposed=false;
  // A flag itself starts hidden. Only the surrounding panel determines demand.
  const active=node=>!node.parentElement?.closest('[hidden],dialog:not([open])');
  function refresh(){
    if(disposed||document.visibilityState!=='visible'||store.loading)return;
    if((store.ready||store.error)&&Date.now()-lastRead<60000)return;
    const targets=root.querySelectorAll('[data-absence-player],.member-absence-control,.member-absence-dialog[open]');
    if(!Array.from(targets).some(node=>active(node)&&(!node.matches('.member-absence-control')||!node.hidden)))return;
    lastRead=Date.now();
    void (store.ready||store.error?store.refresh():store.load()).catch(()=>{});
  }
  function update(){
    queued=false;
    if(disposed||document.visibilityState!=='visible')return;
    refresh();
    const flags=root.querySelectorAll('[data-absence-player]');
    for(const node of flags){
      if(!active(node))continue;
      const {absencePlayer:key,absenceFrom:from,absenceTo:to}=node.dataset;
      const matches=(store.records||[]).filter(r=>!r.cancelled&&String(r.playerKey)===key&&r.start<=to&&r.end>=from);
      const problem=!!store.error;
      const text=problem?'Away status unavailable':matches.length?'Away':'';
      const title=problem?'Away records could not be refreshed. Attendance decisions remain manual.':matches.map(r=>`${r.start} – ${r.end}`).join('; ')+(matches.length?' · Attendance decisions remain manual.':'');
      if(node.textContent!==text)node.textContent=text;
      if(node.title!==title)node.title=title;
      const hidden=!text;if(node.hidden!==hidden)node.hidden=hidden;
      if(node.classList.contains('is-unavailable')!==problem)node.classList.toggle('is-unavailable',problem);
    }
  }
  const schedule=()=>{if(!queued){queued=true;queueMicrotask(update);}};
  const observer=new MutationObserver(changes=>{
    if(changes.some(change=>change.type==='attributes'||[...change.addedNodes].some(node=>
      node.nodeType===1&&(node.matches('[data-absence-player],.member-absence-control')||
      node.querySelector('[data-absence-player],.member-absence-control')))))schedule();
  });
  observer.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','open']});
  const unsubscribe=store.subscribe(()=>{if(store.loading)lastRead=Date.now();schedule();});
  window.addEventListener('focus',refresh);
  document.addEventListener('visibilitychange',schedule);
  const timer=setInterval(refresh,15000);
  update();
  return()=>{
    disposed=true;observer.disconnect();unsubscribe();clearInterval(timer);
    window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',schedule);
  };
}

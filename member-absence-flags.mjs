import {serverDay,validDate} from './member-absences-core.mjs?v=server-utc2-1';

const escape = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function absenceFlag(key,from=serverDay(),to=from){
  if(!key||!validDate(from)||!validDate(to)||from>to)return '';
  return `<span class="member-away-flag" data-absence-player="${escape(key)}" data-absence-from="${escape(from)}" data-absence-to="${escape(to)}" hidden></span>`;
}
export function appendAbsenceFlag(target,key,from,to){target.insertAdjacentHTML('beforeend',absenceFlag(key,from,to));}

// Explicit player/date placeholders only. This layer never writes attendance or scores.
export function installAbsenceFlags(store,root=document.body){
  let queued=false;
  function update(){
    queued=false;
    const flags=root.querySelectorAll('[data-absence-player]');
    // Roster controls request the same shared store themselves. Other pages
    // need it only when their first dated player flag actually appears.
    if(flags.length&&!store.ready&&!store.loading&&!store.error)void store.load();
    for(const node of flags){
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
  const observer=new MutationObserver(schedule);observer.observe(root,{childList:true,subtree:true});
  const unsubscribe=store.subscribe(schedule);
  const refresh=()=>{if(store.ready||store.error)store.refresh().catch(()=>{});};
  const onVisibility=()=>{if(document.visibilityState==='visible')refresh();};
  window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',onVisibility);
  const timer=setInterval(()=>{if(document.visibilityState==='visible')refresh();},60000);
  update();
  return()=>{observer.disconnect();unsubscribe();clearInterval(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',onVisibility);};
}

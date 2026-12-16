// Lazy initialization is shared across rapid clicks; failed downloads can retry.
export function createFeatureLoader(load,initialize){
 let pending=null,ready=false;
 const open=async()=>{
  if(ready)return;
  if(!pending)pending=Promise.resolve().then(load).then(initialize).then(()=>{ready=true;}).catch(error=>{pending=null;throw error;});
  return pending;
 };
 open.ready=()=>ready;
 return open;
}

// Existing link positions preserve the cascade; unused sections don't block paint.
const styles=new WeakMap();
export function loadSectionStyles(document,view){
 return Promise.all([...document.querySelectorAll('[data-hub-style~="'+view+'"]')].map(link=>{
  if(styles.has(link))return styles.get(link);
  const pending=new Promise((resolve,reject)=>{
   const finish=error=>{clearTimeout(timer);link.removeEventListener('load',onLoad);link.removeEventListener('error',onError);if(error){styles.delete(link);link.removeAttribute('href');reject(error);}else resolve();};
   const onLoad=()=>finish(),onError=()=>finish(Error('This section could not be opened.'));
   const timer=setTimeout(onError,30000);
   link.addEventListener('load',onLoad,{once:true});link.addEventListener('error',onError,{once:true});link.href=link.dataset.href;
  });styles.set(link,pending);return pending;
 }));
}

// Preload only static files for an explicitly opened menu. Nothing here runs
// feature code, installs a stylesheet, or reads a player's data.
export function canPrepare(connection){
 return !connection?.saveData&&!['slow-2g','2g'].includes(connection?.effectiveType);
}
export function createPageHints(doc,sources,{connection,resolve=url=>url}={}){
 const hinted=new Set();
 function hint(rel,href){
  if(hinted.has(href))return;
  const link=doc.createElement('link');
  link.rel=rel;link.href=href;link.fetchPriority='low';
  if(rel==='preload')link.as='style';
  link.onerror=()=>{hinted.delete(href);link.remove();};
  hinted.add(href);
  doc.head.append(link);
 }
 return (view,{dependenciesOnly=false}={})=>{
  if(!canPrepare(connection))return;
  const feature=featureFor(view),source=sources.get(feature);
  if(!source)return;
  if(dependenciesOnly){
   // Flatten the longest static import chains only for a selected section.
   // Use the import map so a version alias never downloads a second copy.
   for(const url of selectedDependencies[feature]||[])hint('modulepreload',resolve(url));
   return;
  }
  hint('modulepreload',resolve(source));
  for(const link of doc.querySelectorAll('[data-hub-style~="'+feature+'"]')){
   if(!link.hasAttribute('href'))hint('preload',link.dataset.href);
  }
 };
}
const members=['./alliance-members.mjs?v=directory-ranks-1','./nvsp-roster-refresh.mjs?v=snapshot-4'];
const selectedDependencies={
 records:[...members,'./train-schedule.mjs?v=golden-hammer-1','./dated-toolkit-rosters.js?v=dated-20261004'],
 coupons:members,
 trains:['./alliance-stars.mjs?v=1','./train-passenger-history.mjs?v=passengers-1','./score-service.mjs?v=1']
};
export function featureFor(view){
 return ['roster','vs','donations','admin'].includes(view)?'records':view;
}

// A short head start on the first list read. Never reuse it for a refresh,
// a contact search, or any mutation. Discard unclaimed results promptly.
export function createFirstRead(read,{ttl=15000}={}){
 let pending;
 function prepare(){
  if(pending)return;
  const job=Promise.resolve().then(read);
  pending=job;
  const discard=()=>{if(pending===job)pending=null;};
  job.then(()=>{if(pending===job)setTimeout(discard,ttl);},discard);
 }
 function take(){
  const job=pending;
  pending=null;
  return job||read();
 }
 return {prepare,take};
}

import {renderScreenshotLaneEvidence} from './screenshot-lanes.js?v=lanes-20261004';
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
// One image request per source page, shared by all visible crops. No cross-page fallback.
export function createScoreEvidenceDeck({loadUrl}){
 let currentBatch='',generation=0,observer,dialog,live=0;const cache=new Map(),queue=[];
 function pump(){while(live<3&&queue.length){const task=queue.shift();live++;Promise.resolve().then(task.work).then(task.resolve,task.reject).finally(()=>{live--;pump();});}}
 function reset(batch){if(batch===currentBatch)return;generation++;currentBatch=batch;cache.clear();observer?.disconnect();dialog?.close();}
 function imageFor(page,batch=currentBatch){
  const key=batch+':'+page;if(cache.has(key))return cache.get(key);
  const promise=new Promise((resolve,reject)=>{queue.push({resolve,reject,work:async()=>{const url=await loadUrl(page,batch);return new Promise((yes,no)=>{const image=new Image();image.crossOrigin='anonymous';image.onload=()=>yes(image);image.onerror=()=>no(Error('Screenshot unavailable. Retry.'));image.src=url;});}});pump();});
  cache.set(key,promise);promise.catch(()=>{if(cache.get(key)===promise)cache.delete(key);});return promise;
 }
 async function open(row){
  const batch=currentBatch,ticket=generation;
  if(!dialog){dialog=el('dialog');dialog.className='score-evidence-dialog';document.body.append(dialog);}
  const head=el('header'),title=el('div'),close=el('button','Close');title.append(el('small','ORIGINAL SCREENSHOT '+row.page),el('h2',row.playerName||row.name||'Screenshot Evidence'));close.type='button';close.onclick=()=>dialog.close();head.append(title,close);const body=el('div');body.className='score-evidence-body';body.textContent='Loading original screenshot…';dialog.replaceChildren(head,body);dialog.showModal();
  try{const image=await imageFor(row.page,batch);if(ticket!==generation||!dialog.open)return;const full=image.cloneNode();full.alt='Original uploaded screenshot '+row.page;body.replaceChildren(full);}catch(e){if(ticket===generation&&dialog.open)body.textContent=e.message;}
 }
 function observe({batchId,holders,getRow,getPageRows}){
  reset(batchId);observer?.disconnect();const ticket=generation;
  const draw=async holder=>{const row=getRow(holder);if(!row)return;const label=el('small','Screenshot '+row.page+(row.rank?' · #'+row.rank:''));label.className='score-source-label';
   const wait=el('button','Load Screenshot '+row.page);wait.type='button';wait.className='r4-lane-image';wait.onclick=()=>open(row);holder.replaceChildren(wait,label);
   try{const image=await imageFor(row.page,batchId);if(ticket!==generation||!holder.isConnected)return;renderScreenshotLaneEvidence({container:holder,row,rows:getPageRows(row.page),image,onOpen:()=>open(row)});holder.append(label);}catch(e){if(ticket!==generation||!holder.isConnected)return;wait.textContent='Retry Screenshot '+row.page;wait.title=e.message;wait.onclick=()=>draw(holder);}
  };
  observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){observer.unobserve(entry.target);draw(entry.target);}},{rootMargin:'500px'});
  for(const holder of holders){const row=getRow(holder);if(!row)continue;holder.textContent='Screenshot '+row.page;observer.observe(holder);}
 }
 return {observe,open,reset};
}

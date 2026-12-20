// Keep the current owner's status separate from a previous owner's departure.
const labels={
 stale:'Retired – Stale',sold:'Retired – Sold account',deleted:'Retired – Deleted',quit:'Retired',
 passed:'Account transferred',sold_passed:'Account transferred',same:'Name changed',returned:'Returned to game'
};
const tr=s=>window.NovaHubI18n?.t(s)||s;
export function statusLabel(status,decision){
 return labels[status]||labels[decision]||'';
}
export function paintStatus(node,row){
 const label=statusLabel(row.status,row.decision);
 node.dataset.retired=String(row.status!=='current');
 node.replaceChildren();
 if(label){
  const mark=document.createElement('strong');
  mark.textContent=tr(label);node.append(mark);
  if(row.ownerName&&row.name&&row.ownerName!==row.name){
   const alias=document.createElement('bdi');alias.translate=false;alias.textContent=row.ownerName;
   node.append(alias);
  }
 }
 node.hidden=!label;
}
// Only rendered rows receive an update. Late list responses cannot undo a save.
const visible=new WeakMap();
function paintDirectoryStatus(ref,row){
 const showOwner=['deleted','stale','quit'].includes(row.status)&&row.ownerName&&row.name&&row.ownerName!==row.name;
 const name=ref.node.parentElement?.querySelector('.roster-identity-name');
 if(name&&(showOwner||ref.retiredName)&&row.name){
  name.textContent=showOwner?row.ownerName:row.name;
  name.closest('button')?.setAttribute('aria-label',tr('Open profile')+' · '+name.textContent);
  ref.retiredName=showOwner?row.ownerName:null;
 }
 paintStatus(ref.node,showOwner?{...row,name:row.ownerName,ownerName:row.name}:row);
}
export function syncStatus(row){
 for(const node of document.querySelectorAll('.record-status')){
  const ref=visible.get(node);
  if(ref?.key!==row.key)continue;
  ref.updated=true;paintDirectoryStatus(ref,row);
 }
}
export async function loadStatuses(call,players,tbody){
 if(!call||!players.length)return;
 const rows=new Map();
 for(const [i,p] of players.entries()){
  if(!p.key)continue;
  const node=document.createElement('span');node.className='record-status';node.hidden=true;
  const ref={key:p.key,node,retiredName:p.retiredName};visible.set(node,ref);rows.set(p.key,ref);
  tbody.rows[i].cells[0].append(node);
 }
 if(!rows.size)return;
 try{
  const result=await call({action:'hub-content-list',kind:'account-ownership',playerKeys:[...rows.keys()]});
  if(!tbody.isConnected)return;
  for(const item of result.statuses||[]){
   const ref=rows.get(item.key);
   if(ref&&!ref.updated)paintDirectoryStatus(ref,item);
  }
 }catch{/* The directory remains usable if history is unavailable. */}
}

// Never show a partial directory as a complete search result. A changing
// revision invalidates the whole batch, including pages already downloaded.
export async function fetchContacts(api, snapshot, progress, active) {
 const {revision,role}=snapshot;
 const byId=new Map();
 let cursor='';
 for(let page=0;page<1000;page++){
  if(!active())return null;
  const batch=await api('live.contacts',{cursor,revision});
  if(!active())return null;
  if(batch.retry) return {retry:true};
  if(batch.revision!==revision||batch.role!==role||!Array.isArray(batch.players))
   throw Error('The directory changed. Please refresh and retry.');
  for(const p of batch.players){
   const key=String(p.id);
   // Keep legacy keys as strings, including unlinked manual profiles.
   const valid=typeof p.id==='string'?key.trim()!==''&&key.length<=200:Number.isSafeInteger(p.id)&&p.id>0;
   if(!p.general||!valid||byId.has(key))throw Error('Invalid contact page.');
   byId.set(key,p);
  }
  progress(byId.size);
  if(batch.next===null)return {contacts:[...byId.values()]};
  if(typeof batch.next!=='string'||!batch.next||batch.next===cursor)throw Error('Incomplete contact page.');
  cursor=batch.next;
 }
 throw Error('Directory too large. Please refresh.');
}

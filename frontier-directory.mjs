// An older server just returns a single key. A pair is a hint about the next
// two pages, never permission to skip the intermediate response.
function cursors(next) {
 if(next===null)return [];
 if(typeof next!=='string'||!next||next.length>200)throw Error('Incomplete contact page.');
 return /^fd2:\["[0-9]{1,32}", ?"[0-9]{1,32}"\]$/.test(next)?JSON.parse(next.slice(4)):[next];
}

// Keep uncommitted pages local to this request. A role or revision change
// invalidates every page, including a faster response from the second read.
export async function fetchContacts(api, snapshot, progress, active) {
 const {revision,role}=snapshot;
 const byId=new Map(),requested=new Set();
 let keys=[''];
 while(keys.length){
  if(!active())return null;
  for(const key of keys){
   if(requested.has(key))throw Error('Incomplete contact page.');
   requested.add(key);
  }
  if(requested.size>1000)throw Error('Directory too large. Please refresh.');
  const replies=await Promise.allSettled(keys.map(cursor=>api('live.contacts',{cursor,revision})));
  if(!active())return null;
  const pages=replies.map(reply=>{
   if(reply.status==='rejected')throw reply.reason;
   const page=reply.value;
   if(!page.retry&&(page.revision!==revision||page.role!==role||!Array.isArray(page.players)))
    throw Error('The directory changed. Please refresh and retry.');
   return page;
  });
  if(pages.some(page=>page.retry))return {retry:true};
  if(pages.length===2&&cursors(pages[0].next)[0]!==keys[1])throw Error('Incomplete contact page.');
  for(const batch of pages){
   for(const p of batch.players){
    const key=String(p.id);
    // Keep legacy keys as strings, including unlinked manual profiles.
    const valid=typeof p.id==='string'?key.trim()!==''&&key.length<=200:Number.isSafeInteger(p.id)&&p.id>0;
    if(!p.general||!valid||byId.has(key))throw Error('Invalid contact page.');
    byId.set(key,p);
   }
   progress(byId.size);
  }
  keys=cursors(pages.at(-1).next);
 }
 return {contacts:[...byId.values()]};
}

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
  const pages=await Promise.all(keys.map(async cursor=>{
   const page=await api('live.contacts',{cursor,revision});
   if(!page.retry&&(page.revision!==revision||page.role!==role||!Array.isArray(page.players)))
    throw Error('The directory changed. Please refresh and retry.');
   return page;
  }));
  if(!active())return null;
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
   await progress(byId.size,batch.players);
   if(!active())return null;
  }
  keys=cursors(pages.at(-1).next);
 }
 return {contacts:[...byId.values()]};
}

// Yield to input and paint while building comparison baselines on slow devices.
function yieldForInput(){
 return globalThis.scheduler?.yield?.()??new Promise(resolve=>setTimeout(resolve,0));
}
export async function prepareDirectory(records,active,visit){
 let start=performance.now();
 for(let i=0;i<records.length;i++){
  if(i%64===0){
   if(performance.now()-start>=8){await yieldForInput();start=performance.now();}
   if(!active())return;
  }
  visit(records[i]);
 }
}

// Prepare the default name ordering in short runs. Match compareRoster's
// missing-last rule and preserve input order when two names collate equally.
export async function rankDirectory(players,collator,active){
 const compare=(a,b)=>a.missing!==b.missing?(a.missing?1:-1):a.missing?0:collator.compare(a.name,b.name);
 let runs=[],start=performance.now();
 for(let i=0;i<players.length;i+=512){
  if(!active())return null;
  runs.push(players.slice(i,i+512).map(player=>{
   const name=String(player.name||'Unknown');
   return {player,name,missing:name==='Unknown'};
  }).sort(compare));
  if(performance.now()-start>=8){await yieldForInput();start=performance.now();}
 }
 while(runs.length>1){
  const next=[];
  for(let i=0;i<runs.length;i+=2){
   const a=runs[i],b=runs[i+1];
   if(!b){next.push(a);break;}
   const out=[];
   let x=0,y=0;
   while(x<a.length&&y<b.length){
    out.push(compare(a[x],b[y])<=0?a[x++]:b[y++]);
    if(out.length%512===0&&performance.now()-start>=8){
     await yieldForInput();
     if(!active())return null;
     start=performance.now();
    }
   }
   next.push(out.concat(a.slice(x),b.slice(y)));
  }
  runs=next;
 }
 return new Map((runs[0]||[]).map(({player},i)=>[player,i]));
}

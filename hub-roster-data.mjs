// One short-lived, memory-only roster shared by the roster and Coupons.
export function createRosterLoader({ttl=30000, now=Date.now}={}) {
  let saved=null, pending=null, generation=0;
  return {
    invalidate(){generation++;saved=null;pending=null;},
    async load(call,{force=false}={}) {
      if(!force&&saved&&now()-saved.at<ttl)return saved.rows;
      if(pending)return pending;
      const version=generation;
      const job=(async()=>{
        const request={action:'player-search',query:'',browse:true,page:0,alliance:'NvSP',server:'1616',sort:'name',passportSummaries:true,rosterBatch:true};
        const first=await call(request);
        if(!Array.isArray(first))throw Error('The NvSP roster could not be loaded.');
        if(!first.length){if(version===generation)saved={rows:[],at:now()};return [];}
        const total=Number(first[0].totalCount),size=first.length;
        if(!Number.isSafeInteger(total)||total<size||total>3000)throw Error('The NvSP roster response was incomplete.');
        const rows=[...first],pages=Math.ceil(total/size);
        for(let page=1;page<pages;page+=3){
          const rest=await Promise.all(Array.from({length:Math.min(3,pages-page)},(_,i)=>call({...request,page:page+i})));
          for(const items of rest){if(!Array.isArray(items)||!items.length||items.some(p=>Number(p.totalCount)!==total))throw Error('The NvSP roster changed while loading. Refresh to retry.');rows.push(...items);}
        }
        const unique=[...new Map(rows.map(p=>[String(p.key),p])).values()];
        if(unique.length!==total)throw Error('The NvSP roster changed while loading. Refresh to retry.');
        if(version===generation)saved={rows:unique,at:now()};
        return unique;
      })();
      pending=job;
      try{return await job;}finally{if(pending===job)pending=null;}
    }
  };
}
const roster=createRosterLoader();
export const loadCurrentRoster=(call,options)=>roster.load(call,options);
export const invalidateCurrentRoster=()=>roster.invalidate();
if(typeof window!=='undefined')for(const event of ['nova-roster-imported','nova-passport-saved'])window.addEventListener(event,invalidateCurrentRoster,true);
export function passportSummary(member){
  const summary=member?.passportSummary;
  return summary?.version===1&&Object.hasOwn(summary,'current')&&Object.hasOwn(summary,'prefill')?summary:null;
}

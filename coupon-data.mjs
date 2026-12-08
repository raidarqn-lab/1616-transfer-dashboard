export function couponCount(value){
 if(!['number','string'].includes(typeof value)||!/^\d+$/.test(String(value)))return null;
 const n=Number(value);return Number.isSafeInteger(n)&&n>=0?n:null;
}
export function couponBalance(record){
 const current=couponCount(record?.current?.coupons);if(current!==null)return {value:current,source:'member'};
 const prefill=couponCount(record?.prefill?.coupons);return {value:prefill,source:prefill===null?'unreported':'prefill'};
}
export function premiumGiftAvailability(record){
 const p=record?.current?.planning;
 if(p?.hasGifts==='no')return {count:0,state:'none',label:'None Available'};
 if(p?.hasGifts!=='yes')return {count:null,state:'unreported',label:'Not Reported'};
 if(p.willing!==true&&p.willing!=='yes')return {count:null,state:'not-offered',label:'Not Offered'};
 const count=couponCount(p.giftCount);
 return count===null?{count:null,state:'unreported',label:'Count Needed'}:{count,state:'offered',label:'Willing to Distribute'};
}
// A read-only roster projection; saved balances and submission dates stay unchanged.
export function rosterPassportCurrent(record){
 const balance=couponBalance(record);
 if(!record?.current&&balance.value===null)return null;
 return {...record?.current,coupons:balance.value,couponsPrefilled:balance.source==='prefill'};
}
export function couponRow(member,record,status='ready'){
 const balance=status==='ready'?couponBalance(record):{value:null,source:'unreported'};
 const gifts=status==='ready'?premiumGiftAvailability(record):{count:null,state:status,label:status==='loading'?'Loading…':'Unavailable'};
 return {member,key:String(member.key),status,coupons:balance.value,couponSource:balance.source,gifts:gifts.count,giftState:gifts.state,giftLabel:gifts.label,updatedAt:record?.current?.updatedAt||null};
}
export function summarizeCoupons(rows){
 const unique=[...new Map(rows.map(row=>[row.key,row])).values()],ready=unique.filter(r=>r.status==='ready');
 return {members:unique.length,loaded:ready.length,loading:unique.filter(r=>r.status==='loading').length,errors:unique.filter(r=>r.status==='error').length,
  gifts:ready.reduce((sum,r)=>sum+(r.gifts??0),0),contributors:ready.filter(r=>r.giftState==='offered'&&r.gifts>0).length,
  giftReports:ready.filter(r=>['offered','none'].includes(r.giftState)).length,notOffered:ready.filter(r=>r.giftState==='not-offered').length,
  unreported:ready.filter(r=>r.giftState==='unreported').length,coupons:ready.reduce((sum,r)=>sum+(r.coupons??0),0),couponReports:ready.filter(r=>r.coupons!==null).length};
}
export function sortCouponRows(rows,field='gifts',direction='desc'){
 const value=row=>field==='name'?String(row.member.name||''):field==='updated'?Number.isFinite(Date.parse(row.updatedAt))?Date.parse(row.updatedAt):null:field==='status'?row.giftLabel:row[field];
 return [...rows].sort((a,b)=>{const av=value(a),bv=value(b);if(av==null&&bv!=null)return 1;if(bv==null&&av!=null)return -1;const result=av==null?0:typeof av==='string'?av.localeCompare(bv):av-bv;return result*(direction==='asc'?1:-1)||String(a.member.name||'').localeCompare(String(b.member.name||''));});
}
// Share short-lived Passport reads across the roster and Coupons without persistent storage.
export function createPassportReader(read,{concurrency=4,ttl=30000,now=Date.now}={}){
 const cache=new Map(),pending=new Map(),queue=[];let active=0;
 const pump=()=>{while(active<concurrency&&queue.length){const job=queue.shift();active++;const finish=()=>{active--;pending.delete(job.key);pump();};Promise.resolve().then(()=>read(job.key)).then(value=>{cache.set(job.key,{value,at:now()});finish();job.resolve(value);},error=>{finish();job.reject(error);});}};
 return {read(key,{force=false}={}){key=String(key);const saved=cache.get(key);if(!force&&saved&&now()-saved.at<ttl)return Promise.resolve(saved.value);if(pending.has(key))return pending.get(key);const promise=new Promise((resolve,reject)=>queue.push({key,resolve,reject}));pending.set(key,promise);pump();return promise;}};
}
export async function loadCouponMembers(call){
 const members=[];
 for(let page=0;page<100;page++){
  const rows=await call({action:'player-search',query:'',browse:true,page,alliance:'NvSP',server:'1616',sort:'name'});
  if(!Array.isArray(rows))throw Error('The NvSP roster could not be loaded.');
  if(!rows.length){if(!page)return [];throw Error('The NvSP roster response was incomplete.');}
  const total=Number(rows[0].totalCount);if(!Number.isSafeInteger(total)||total<rows.length)throw Error('The NvSP roster response was incomplete.');
  members.push(...rows);if(members.length>=total)return [...new Map(members.map(p=>[String(p.key),p])).values()];
 }
 throw Error('The NvSP roster response was incomplete.');
}

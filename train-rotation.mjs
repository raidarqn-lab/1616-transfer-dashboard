import {isGoldenHammer} from './train-schedule.mjs?v=golden-hammer-1';
import {inLeadershipRotation} from './train-awards-plan.mjs?v=rotation-vip-1';
const dayAfter=(week,day)=>new Date(Date.parse(week+'T00:00:00Z')+day*86400000).toISOString().slice(0,10);
export function withDefaultVips(rows,defaultVip,enabled=true){
 return rows.map(row=>enabled&&!Object.hasOwn(row,'vipPlayerKey')?{...row,vipPlayerKey:defaultVip||'',vipName:null}:{...row});
}
// Stable player IDs keep renames from creating extra turns. Only conductors move the queue.
export function rotationQueue({players=[],order=[],history=[],startDate='2026-12-07',asOf='9999-12-31',rows,week}={}){
 const eligible=new Map(players.filter(p=>!inLeadershipRotation(p)).map(p=>[String(p.key),p]));
 const queue=[...new Set(order.map(String))].filter(key=>eligible.has(key));
 const additions=[...eligible.values()].filter(p=>!queue.includes(String(p.key))).sort((a,b)=>a.name.localeCompare(b.name,'en',{sensitivity:'base'}));
 queue.push(...additions.map(p=>String(p.key)));
 const rides=history.filter(r=>!(rows&&week&&(r.week===week||(r.date>=week&&r.date<=dayAfter(week,6)))));
 if(rows&&week)rides.push(...rows.map(r=>({...r,date:dayAfter(week,r.day)})));
 const seen=new Set();
 for(const ride of rides.filter(r=>Number(r.slot)===2&&!isGoldenHammer(r)&&r.trainType!=='purchased'&&r.date>=startDate&&r.date<asOf&&['scheduled','completed','recorded'].includes(r.status)).sort((a,b)=>a.date.localeCompare(b.date))){
  const key=String(ride.playerKey||''),identity=ride.date+':'+key;
  if(seen.has(identity))continue;seen.add(identity);
  const i=queue.indexOf(key);if(i>=0){queue.splice(i,1);queue.push(key);}
 }
 return queue.map(key=>eligible.get(key));
}
export function fillRotation(rows,context){
 const result=rows.map(r=>({...r}));
 for(const row of result.filter(r=>Number(r.slot)===2&&!isGoldenHammer(r)).sort((a,b)=>a.day-b.day)){
  if(row.playerKey)continue;
  const queue=rotationQueue({...context,rows:result,asOf:dayAfter(context.week,row.day)});
  // Preserve later reservations when filling gaps earlier in the same week.
  const reserved=new Set(result.filter(r=>Number(r.slot)===2&&r.day>row.day&&r.playerKey&&['scheduled','completed'].includes(r.status)).map(r=>String(r.playerKey)));
  const player=queue.find(p=>!reserved.has(String(p.key)));
  if(player)Object.assign(row,{playerKey:player.key,name:player.name,reason:'Alliance member rotation.'});
 }
 return result;
}

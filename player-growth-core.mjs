export const growthRank=member=>member?.allianceRank==='R3'&&member?.r3Plus===true?'R3+':member?.allianceRank||'';
const number=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0?value:null;
export function growthValue(data,metric='squads'){
 if(metric==='kills')return number(data?.kills);
 if(metric==='total-power')return number(data?.individualPower);
 if(/^s[1-4]$/.test(metric))return number(data?.squads?.[Number(metric[1])-1]?.power);
 const squads=data?.squads;
 if(!Array.isArray(squads)||squads.length<3||squads.slice(0,3).some(s=>number(s?.power)===null))return null;
 if(squads[3]!=null&&number(squads[3]?.power)===null)return null;
 return squads.reduce((sum,s)=>sum+(number(s?.power)??0),0);
}
// Scout reports raw cumulative kills and whole individual power. Only a
// dated Scout reading can supply individual power. Passport power is THP.
export function intelReadings(record,metric,now=Date.now()){
 const kills=metric==='kills';
 const source=kills?record?.scoutStats?.kills:record?.scoutStats?.powerHistory;
 const timeline=new Map();
 for(const item of Array.isArray(source)?source:[]){
  const at=Date.parse(item?.observedAt);
  if(Number.isFinite(at)&&at<=now&&Number.isSafeInteger(item.value)&&item.value>=(kills?0:1)){
   timeline.set(at,{at,value:item.value,source:'Scout',rank:Number.isInteger(item.rank)?item.rank:null});
  }
 }
 // Never let a later unrelated Passport save repeat a stale counter on top of Scout.
 if(kills){
  const first=timeline.size?Math.min(...timeline.keys()):Infinity;
  const add=(stamp,data)=>{
   const at=Date.parse(stamp);
   if(Number.isFinite(at)&&at<=now&&at<first)timeline.set(at,{at,value:number(data?.kills),source:'Passport'});
  };
  for(const h of record?.history||[])add(h.savedAt,h.data);
  if(record?.current)add(record.current.updatedAt,record.current);
 }
 const sorted=[...timeline.values()].sort((a,b)=>a.at-b.at);
 const points=sorted.filter((r,i)=>r.value!==null||i===sorted.length-1);
 return points.map((point,i)=>{
  const prev=points[i-1];
  const change=prev&&point.value!==null?point.value-prev.value:null;
  const reset=kills&&change<0&&point.source==='Scout';
  return {...point,change:reset?null:change,reset};
 });
}
export function intelWindow(series,days,now=Date.now()){
 if(!days)return series;
 const start=now-days*86400000;
 const first=series.findIndex(r=>r.at>start);
 if(first<0)return [];
 return series.slice(Math.max(0,first-1));
}
export function playerGrowth(member,record,{metric='squads',days=0,now=Date.now(),status='ready'}={}){
 const intel=metric==='kills'||metric==='total-power';
 const snapshots=intel?intelReadings(record,metric,now).map(r=>({...r,data:{[metric==='kills'?'kills':'individualPower']:r.value}})):
  (record?.history||[]).map(h=>({at:Date.parse(h.savedAt),data:h.data}));
 if(!intel&&record?.current)snapshots.push({at:Date.parse(record.current.updatedAt),data:record.current});
 const valid=snapshots.filter(s=>Number.isFinite(s.at)&&s.at<=now).sort((a,b)=>a.at-b.at);
 const latest=valid.at(-1),cutoff=days?now-days*86400000:null;
 const earlier=latest?valid.filter(s=>s.at<latest.at&&growthValue(s.data,metric)!==null):[];
 const baseline=days?earlier.filter(s=>s.at<=cutoff).at(-1):earlier[0];
 const current=latest?growthValue(latest.data,metric):null,before=baseline?growthValue(baseline.data,metric):null;
 // No fresh observation means no claimed growth for the chosen period.
 const reset=baseline&&valid.some(s=>s.at>baseline.at&&s.reset);
 const comparable=!reset&&status==='ready'&&current!==null&&!!baseline&&(!days||latest.at>cutoff);
 const delta=comparable?current-before:null;
 const span=comparable?(latest.at-baseline.at)/86400000:null;
 return {member,status,current,source:latest?.source,before:comparable?before:null,delta,percent:delta!==null&&before>0?delta/before*100:null,perDay:span?delta/span:null,
  from:comparable?new Date(baseline.at).toISOString():null,to:latest?new Date(latest.at).toISOString():null,
  state:status!=='ready'?status:current===null?'missing':reset?'reset':!comparable?'baseline':delta>0?'growing':delta<0?'declining':'unchanged'};
}
export function summarizeGrowth(rows){
 const comparable=rows.filter(r=>r.delta!==null),ordered=[...comparable].sort((a,b)=>b.delta-a.delta||String(a.member.name).localeCompare(String(b.member.name)));
 return {count:rows.length,comparable:comparable.length,delta:comparable.length?comparable.reduce((sum,r)=>sum+r.delta,0):null,most:ordered[0]||null,least:ordered.at(-1)||null};
}
export function sortGrowth(rows,field='delta',direction='desc'){
 const value=row=>field==='name'?String(row.member.name||''):field==='rank'?(growthRank(row.member)==='R3+'?3.5:Number(growthRank(row.member).slice(1))||null):field==='updated'?Date.parse(row.to)||null:row[field];
 return [...rows].sort((a,b)=>{const av=value(a),bv=value(b);if(av==null&&bv!=null)return 1;if(bv==null&&av!=null)return -1;const result=av==null?0:typeof av==='string'?av.localeCompare(bv):av-bv;return result*(direction==='asc'?1:-1)||String(a.member.name||'').localeCompare(String(b.member.name||''));});
}

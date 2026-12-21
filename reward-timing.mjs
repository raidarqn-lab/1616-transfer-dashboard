// Only compare clocks from the same event. Observation time can be hours later.
export function claimTiming(category,row){
 if(category==='fireworks'&&Number.isFinite(row.observerMs)&&row.observerMs>=0&&row.observerMs<=900000)
  return {ms:row.observerMs,basis:'Observer delay',observers:row.observerCount??1,spread:row.observerSpread??null};
 const valid=n=>Number.isSafeInteger(n)&&n>=0&&n<1500000000;
 if(valid(row.elapsedMs)){
  if(row.clock==='elapsedMs')return {ms:row.elapsedMs,basis:'Reported duration'};
  if(row.clock==='costTime'&&category==='gift')return {ms:row.elapsedMs,basis:'Estimated duration'};
  if(row.time>=1500000000000&&row.time<4102444800000&&Number.isSafeInteger(row.time)){
   if(category==='gift'&&row.clock==='sendTime')return {ms:row.elapsedMs,basis:'From send'};
   if(category==='fireworks'&&row.clock==='waveStartTime')return {ms:row.elapsedMs,basis:'From wave start'};
   if(['gift','fireworks'].includes(category)&&row.clock==='launchTime')return {ms:row.elapsedMs,basis:'From launch'};
  }
 }
 if(valid(row.time)){
  if(category==='party'||category==='dig')return {ms:row.time,basis:'Reported duration'};
  if(category==='fireworks')return {ms:row.time,basis:'Estimated duration'};
 }
 return {ms:null,basis:'Unavailable'};
}
export function timingStats(records){
 const times=records.map(r=>r.ms).filter(t=>Number.isFinite(t)&&t>=0).sort((a,b)=>a-b);
 const n=times.length,i=Math.floor(n/2);
 return {samples:n,fastest:times[0]??null,range:n>=2?times[n-1]-times[0]:null,median:n?(times[i]+times[(n-1)>>1])/2:null,
  estimated:records.some(r=>r.basis==='Estimated duration')};
}
export function msText({ms,basis}){
 return ms==null?'—':(basis==='Estimated duration'?'≈ ':'')+ms.toLocaleString()+' ms';
}
export function timeOrder(rows,category){
 for(const r of rows)Object.assign(r,claimTiming(category,r));
 if(rows.every(r=>r.ms!=null)&&new Set(rows.map(r=>r.basis)).size===1)return r=>r.ms;
 if(!rows.every(r=>Number.isSafeInteger(r.time)))return null;
 if(category==='fireworks'&&rows.some(r=>r.time<15e11)&&rows.some(r=>r.time>=15e11))return null;
 return r=>r.time;
}
export const isObservation=list=>list.label==='Fireworks observations';
export const averageLabel=(stats,key)=>msText({ms:stats[key],basis:stats.estimated?'Estimated duration':''});
export const timingNote=observer=>observer?
 'Delay from the first zero-claim announcement to receipt of a collection. Spread is the difference between Scouts. Late starts stay unknown.':
 '≈ marks estimates. Game timers may start before a reward becomes visible. A dash means no usable time.';

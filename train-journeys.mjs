export function seat(t, uid) {
  if (uid === t.ownerUid) return {role:'conductor',car:0};
  if (uid && uid === t.vipUid) return {role:'vip',car:null};
  const rider = t.riders.find(p => p.uid === uid);
  return rider ? {role:'passenger',car:rider.carriage} : null;
}

export function selectTrips(trips,{from,through,player,role,fare,outcome,includeMissing=false}) {
  return trips.filter(t => {
    if ((!t.cargo && (!includeMissing || fare || outcome)) || from && t.date < from || through && t.date > through) return false;
    if (fare && t.cargo.paid !== (fare==='paid')) return false;
    if (outcome && !!t.cargo.robberies !== (outcome==='robbed')) return false;
    const place = player && seat(t,player);
    return !player || !!place && (!role || place.role===role);
  });
}

// Only totals combine stacks by ID. Each carriage retains its original slots.
export function summarizeCargo(trips,player) {
  const items = new Map(), days = new Set();
  const counts = {conductor:0,vip:0,passenger:0,robbed:0,paid:0,losses:0,cars:0};
  for (const t of trips) {
    const place = player && seat(t,player);
    if (player && !place) continue;
    days.add(t.date);
    if (place) counts[place.role]++;
    else {
      counts.conductor++;
      if (t.vipUid) counts.vip++;
      counts.passenger+=t.riders.length;
    }
    if (t.cargo.robberies) counts.robbed++;
    if (t.cargo.paid) counts.paid++;
    t.cargo.cars.forEach((slots,i)=>{
      if (place && !(place.role==='vip' ? t.cargo.vipCars?.includes(i) : place.car===i)) return;
      counts.cars++;
      if (slots.some(s=>s[2])) counts.losses++;
      for (const [id,n,lost,kept] of slots) {
        const row=items.get(id) || [id,0,0,0];
        row[1]+=n; row[2]+=lost; row[3]+=kept;
        items.set(id,row);
      }
    });
  }
  return {...counts,days:days.size,rows:[...items.values()]};
}

export const people = t => [{uid:t.ownerUid,key:t.ownerKey,name:t.ownerName || t.conductor},
  ...(t.vipUid ? [{uid:t.vipUid,key:t.vipKey,name:t.vip}] : []),...t.riders];

// A VIP's entitlement covers the confirmed picks. It does not establish
// physical seating for shared-carriage counts.
export function journey(trip,uid){
 const place=seat(trip,uid);
 if(!place)return null;
 const cargo=trip.cargo, picks=cargo?.vipCars;
 const cars=place.role!=='vip'?[place.car]:
  Array.isArray(picks)&&picks.length===2&&picks[0]!==picks[1]&&picks.every(i=>Number.isInteger(i)&&i>0&&cargo.cars[i])?picks:[];
 const known=cars.length>0&&cars.every(i=>cargo?.cars[i]?.length);
 const losses=known?cars.filter(i=>cargo.cars[i].some(s=>s[2]>0)):[];
 const robbed=cargo?cargo.robberies>0:null;
 const hit=known?losses.length>0:robbed===false?false:null;
 return {trip,role:place.role,cars,known,losses,robbed,hit};
}

export function travelRecord(trips,uid,days,today){
 const from=days?new Date(Date.parse(today+'T00:00Z')-(days-1)*86400000).toISOString().slice(0,10):'';
 const period=trips.filter(t=>!days||(t.date>=from&&t.date<=today));
 const cohort=new Map(),shared=new Map(),rides=[];
 for(const t of period){
  for(const p of people(t)){
   const r=cohort.get(p.uid)||{rides:0,vip:0,hits:0,safe:0,known:0};
   cohort.set(p.uid,r);
   const j=journey(t,p.uid);
   r.rides++;
   if(j.role==='vip')r.vip++;
   if(j.hit)r.hits++;
   if(j.robbed!==null)r.known++;
   if(j.robbed===false)r.safe++;
   if(p.uid!==uid)continue;
   rides.push(j);
   if(j.role==='passenger')for(const mate of t.riders){
    if(mate.uid===uid||mate.carriage!==j.cars[0])continue;
    const pair=shared.get(mate.uid)||{...mate,count:0};
    pair.count++;
    shared.set(mate.uid,pair);
   }
  }
 }
 rides.sort((a,b)=>b.trip.date.localeCompare(a.trip.date)||b.trip.time.localeCompare(a.trip.time));
 const score=cohort.get(uid);
 if(!score)return {rides};
 const leaders=[];
 for(const [title,value] of [
  ['Lucky Traveller',r=>r.known?r.safe/r.known:0],
  ['Robber Magnet',r=>r.hits],
  ['Frequent Traveller',r=>r.rides],
  ['VIP Regular',r=>r.vip]
 ]){
  const mine=value(score);
  if(mine>0&&![...cohort.values()].some(r=>value(r)>mine))leaders.push(title);
 }
 const verified=rides.filter(x=>x.known).map(x=>x.trip);
 const rewards=summarizeCargo(verified,uid).rows;
 const passengers=rides.filter(x=>x.role==='passenger').length;
 const paid=rides.filter(x=>x.trip.cargo?.paid).length;
 let streak=0;
 for(const j of rides){if(j.robbed!==false)break;streak++;}
 return {rides,leaders,rewards,streak,passengers,paid,free:score.known-paid,
  vip:score.vip,conductors:rides.length-passengers-score.vip,safe:score.safe,known:score.known,
  hits:score.hits,losses:rides.reduce((n,j)=>n+j.losses.length,0),
  safeRate:score.known?Math.round(100*score.safe/score.known)+'%':'—',
  buddies:[...shared.values()].sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name)).slice(0,3),
  missing:rides.length-verified.length};
}

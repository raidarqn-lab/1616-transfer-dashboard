// Receipt gaps stay on the observing Mac. A dispatch is never a claim.
const fastLimit=1000;
const median=values=>{
 const sorted=[...values].sort((a,b)=>a-b),i=Math.floor(sorted.length/2);
 return sorted.length%2?sorted[i]:(sorted[i-1]+sorted[i])/2;
};

// Wilson score interval for a descriptive proportion under an independent
// events model. It cannot measure intent, lost opportunities or automation.
export function rateInterval(count,n){
 if(!Number.isSafeInteger(n)||n<=0||!Number.isSafeInteger(count)||count<0||count>n)return null;
 const z=1.95996398454,p=count/n,scale=1+z*z/n;
 const center=p+z*z/(2*n),radius=z*Math.sqrt((p*(1-p)+z*z/(4*n))/n);
 return [Math.max(0,(center-radius)/scale),Math.min(1,(center+radius)/scale)];
}

export function dispatches(list){
 const actors=new Map();
 if(!list.senderUid||list.category!=='dig')return [];
 for(const t of list.digTraces||[]){
  if(!Number.isSafeInteger(t.mapMs))continue;
  const first=Math.min(...t.shares.map(s=>s.atMs));
  const seen=new Set();
  for(const s of t.squads){
   const ms=s.atMs-t.mapMs;
   if(!s.uid||s.uid===list.senderUid||seen.has(s.uid)||!Number.isSafeInteger(ms)||ms<0||ms>3600000||
      (t.endMs!=null&&s.atMs>t.endMs))continue;
   seen.add(s.uid);
   const actor=actors.get(s.uid)||{uid:s.uid,name:s.name,gaps:[],states:new Set()};
   actor.gaps.push(ms);
   actor.states.add(!Number.isFinite(first)?'missing':s.atMs===first?'tie':s.atMs<first?'before':'after');
   actors.set(s.uid,actor);
  }
 }
 return [...actors.values()].map(({uid,name,gaps,states})=>{
  const order=states.size===1?[...states][0]:'mixed';
  return {uid,name,order,ms:median(gaps),observers:gaps.length,
   fast:order==='before'&&gaps.every(ms=>ms<=fastLimit)};
 });
}

export function dronePatterns(lists){
 const players=new Map(),seen=new Set();
 for(const list of lists){
  if(list.label!=='Drone dig'||!list.ref||seen.has(list.ref))continue;
  seen.add(list.ref);
  const recipients=new Set(list.claims.map(r=>r.uid));
  for(const r of dispatches(list)){
   const p=players.get(r.uid)||{uid:r.uid,name:r.name,gaps:[],comparable:0,before:0,fast:0,
     missing:0,uncertain:0,rewarded:0,empty:0,knownPool:0};
   p.gaps.push(r.ms);
   if(r.order==='missing')p.missing++;
   else if(r.order==='tie'||r.order==='mixed')p.uncertain++;
   else{
    p.comparable++;
    if(r.order==='before')p.before++;
    if(r.fast){
     p.fast++;
     if(recipients.has(r.uid)){
      p.rewarded++;
      if(Number.isInteger(list.remaining)){
       p.knownPool++;
       if(list.remaining===0)p.empty++;
      }
     }
    }
   }
   players.set(r.uid,p);
  }
 }
 return [...players.values()].map(({gaps,...p})=>({...p,total:gaps.length,ms:median(gaps),
  interval:rateInterval(p.fast,p.comparable)}));
}

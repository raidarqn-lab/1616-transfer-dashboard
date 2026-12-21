import {isObservation,timingStats} from './reward-timing.mjs?v=1';
import {validRecord} from './reward-items.mjs?v=1';

// A share or offer without observed recipients cannot establish a missed claim.
// Treat unresolved ties as unknown and never order distinct records within a second.
export function positions(history,source){
 const bins=new Map();
 let previous=null,run=0,known=0;
 for(const hit of history){
  const place=source==='rank'?(hit.tied?null:hit.rank):hit.position;
  if(!place){previous=null;continue;}
  known++;
  run=previous&&previous.place===place&&previous.index+1===hit.index&&
   previous.observed!==hit.observed&&!previous.ambiguous&&!hit.ambiguous?run+1:1;
  const b=bins.get(place)||{place,count:0,longest:0};
  b.count++;b.longest=Math.max(b.longest,run);bins.set(place,b);
  previous={...hit,place};
 }
 const sorted=[...bins.values()].sort((a,b)=>b.count-a.count||a.place-b.place);
 return {known,bins,sorted};
}

// Recompute denominators for the selected category and date window only.
// Never let the search string, sorting, or the selected position change them.
export function participation(lists,roster,order){
 const records=[...new Map(lists.map(l=>[l.ref,l])).values()].filter(l=>l.claims.length).sort((a,b)=>b.observed-a.observed);
 const all=new Map();
 for(const member of roster)all.set(member.uid,{...member,member:true,history:[]});
 for(const [index,list] of records.entries()){
  const ambiguous=[records[index-1],records[index+1]].some(o=>o?.observed===list.observed);
  for(const r of order(list)){
   const player=all.get(r.uid)||{uid:r.uid,name:r.name,member:false,history:[]};
   if(!player.name)player.name=r.name;
   player.history.push({index,observed:list.observed,list,ambiguous,ms:r.ms,basis:r.basis,spread:r.spread,observers:r.observers,rank:r.rank,tied:r.tied,position:r.position});
   all.set(r.uid,player);
  }
 }
 const players=[...all.values()];
 const members=players.filter(p=>p.member);
 const claims=members.reduce((n,p)=>n+p.history.length,0);
 const total=players.reduce((n,p)=>n+p.history.length,0);
 for(const p of players){
  p.total=p.history.length;
  p.timing=timingStats(p.history);
  p.rate=records.length?p.total/records.length:null;
  p.share=p.member&&claims?p.total/claims:null;
  p.rank=positions(p.history,'rank');
  p.position=positions(p.history,'position');
 }
 return {players,members:members.length,records:records.length,claims,total,
  average:members.length&&records.length?claims/members.length:null};
}

// This uses only the authenticated portal archive. The first response includes
// the authorized roster. Stop at the window boundary and discard stale results.
export async function periodData({category,days,call,current,analysis=true,now=Date.now()/1000}){
 const after=days?now-days*86400:0;
 const records=new Map(),seen=new Set();
 let screens=[];
 let before,roster;
 const profiles={};
 while(current()){
  const page=await call({action:'hub-content-list',kind:'nvsp-rewards',category,...(before?{before}:analysis?{analysis:true}:{})});
  if(!current())return;
  if(page?.allowed!==true)return {denied:true};
  if(!before){roster=analysis?page.roster:[];screens=page.screens;}
  if(!Array.isArray(roster)||page.category!==category||!Array.isArray(page.lists)||
    page.lists.some(l=>!validRecord(l,category)||!l.ref||!Number.isSafeInteger(l.observed)))throw Error();
  Object.assign(profiles,page.profiles);
  for(const l of page.lists)if(l.observed>=after){
   const lookup=uid=>uid&&page.names?.[uid]||'';
   records.set(l.ref,{...l,sender:l.sender||lookup(l.senderUid),
    ...(l.sharedByUid?{sharedBy:l.sharedBy||lookup(l.sharedByUid)}:{})});
  }
  if(!page.more||page.lists.at(-1)?.observed<after)break;
  before=page.lists.at(-1)?.ref;
  if(!before||seen.has(before))throw Error();
  seen.add(before);
 }
 if(current()){
  const all=[...records.values()];
  return {lists:all.filter(l=>!isObservation(l)),observations:all.filter(isObservation),roster,profiles,screens};
 }
}

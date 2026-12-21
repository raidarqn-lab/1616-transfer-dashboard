// One row per UID and reward category. A prompt to inspect the underlying
// records carries no probability estimate or persistent label on a player.
import {participation,periodData,positions} from './reward-frequency.mjs?v=3';

export const defaults=Object.freeze({minimum:10,participation:90,frequency:40,streak:4,source:'auto',place:0,excludeSelf:true});

export async function loadPatterns({call,types,days,current,now=Date.now()/1000}){
 let allowed=true;
 const active=()=>allowed&&current();
 const pages=await Promise.all(Object.keys(types).map(async category=>{
  const page=await periodData({category,days,call,current:active,now});
  if(page?.denied)allowed=false;
  return [category,page];
 }));
 if(!current())return;
 if(!allowed)return {denied:true};
 const archive=new Map(pages),fire=archive.get('fireworks');
 if(fire?.observations.length)archive.set('observer',{...fire,lists:fire.observations});
 return {pages:archive};
}

export function indexPatterns(pages,order){
 const groups=new Map(),people=new Map(),profiles={};
 const roster=new Map();
 let records=0,claims=0,maxPlace=2;
 for(const page of pages.values()){
  Object.assign(profiles,page.profiles);
  for(const member of page.roster)roster.set(member.uid,member);
 }
 for(const [category,page] of pages){
  const lists=[...new Map(page.lists.filter(l=>!l.day&&l.claims.length).map(l=>[l.ref,l])).values()];
  for(const list of lists)maxPlace=Math.max(maxPlace,list.claims.length);
  const data=participation(lists,[],order);
  const timed=data.players.some(p=>p.rank.known);
  const listed=lists.filter(l=>l.senderUid&&!l.fragments);
  const senderFirst=listed.filter(l=>l.senderUid===l.claims[0]?.uid).length;
  const group={category,records:data.records,claims:data.total,timed,senderFirst,listed:listed.length,
   players:new Map(data.players.map(p=>[p.uid,p]))};
  groups.set(category,group);
  if(category!=='observer'){records+=group.records;claims+=group.claims;}
  for(const p of data.players){
   const member=roster.get(p.uid);
   const person=people.get(p.uid)??{uid:p.uid,name:member?.name||p.name,member:!!member,key:member?.key||profiles[p.uid],names:new Set()};
   if(!person.name&&p.name)person.name=p.name;
   if(p.name)person.names.add(p.name);
   people.set(p.uid,person);
  }
 }
 return {groups,people,profiles,records,claims,maxPlace};
}

export function placeOf(hit,source){
 return source==='rank'?(hit.tied?null:hit.rank):hit.position;
}
export function ownList(uid,list){
 return uid===list.senderUid||uid===list.sharedByUid;
}
// Keep the alternative basis visible alongside the selected position,
// including explicit zero hits when the other order is known.
function placeTotals(history,source,place){
 let known=0,hits=0;
 for(const h of history){
  const value=placeOf(h,source);
  if(value){known++;if(value===place)hits++;}
 }
 return {known,hits:known&&place?hits:null};
}
export function streakHistory(row){
 if(!row.longest)return [];
 let run=[];
 for(const h of row.eligible){
  if(placeOf(h,row.source)!==row.streakPlace){run=[];continue;}
  if(h.ambiguous||run.at(-1)?.index!==h.index-1)run=[];
  run.push(h);
  if(run.length===row.longest)return run;
  if(h.ambiguous)run=[];
 }
 return [];
}
export function assessPatterns(index,settings=defaults){
 const opts={...defaults,...settings};
 const rows=[];
 for(const group of index.groups.values()){
  // Select a single basis for the category. Missing ranks never fall back
  // to response positions within a timed series.
  const source=opts.source==='auto'?(group.timed?'rank':'position'):opts.source;
  for(const player of group.players.values()){
   const {uid,total,rate,history}=player;
   const person=index.people.get(uid);
   const eligible=opts.excludeSelf?history.filter(h=>!ownList(uid,h.list)):history;
   const bins=opts.excludeSelf?positions(eligible,source):player[source];
   const best=bins.sorted.slice().sort((a,b)=>b.count-a.count||b.longest-a.longest||a.place-b.place)[0];
   const place=opts.place||best?.place||null,bin=bins.bins.get(place);
   const streak=opts.place?bin:bins.sorted.reduce((top,b)=>!top||b.longest>top.longest?b:top,best);
   const known=bins.known,hits=bin?.count||0,longest=streak?.longest||0,streakPlace=streak?.place??null;
   const senders=new Set(eligible.filter(h=>place&&placeOf(h,source)===place).map(h=>h.list.senderUid).filter(Boolean)).size;
   const frequency=known?hits/known:null;
   const reasons=[];
   if(total>=opts.minimum&&total*100>=group.records*opts.participation)reasons.push('High participation');
   if(known>=opts.minimum&&hits>=2&&hits*100>=known*opts.frequency)reasons.push('Repeated position');
   if(known>=opts.minimum&&longest>=opts.streak)reasons.push('Position streak');
   rows.push({person,group,player,uid,total,rate,source,place,hits,frequency,longest,streakPlace,senders,known,reasons,
    bins,eligible,excluded:history.length-eligible.length,
    rank:placeTotals(eligible,'rank',place),position:placeTotals(eligible,'position',place)});
  }
 }
 return rows;
}

// Compare the same position within the same category, never pooled across
// types or compared to a uniform-random assumption about game ordering.
export function peers(rows,selected,minimum){
 if(!selected.place)return null;
 const rates=rows.filter(r=>r.group===selected.group&&r.uid!==selected.uid&&r.known>=minimum)
  .map(r=>(r.bins.bins.get(selected.place)?.count||0)/r.known).sort((a,b)=>a-b);
 if(!rates.length)return null;
 const mid=Math.floor(rates.length/2);
 return {count:rates.length,median:rates.length%2?rates[mid]:(rates[mid-1]+rates[mid])/2};
}

export function filterPatterns(rows,{term='',category='',scope='',sort='review',criteria=defaults}={}){
 const q=term.trim().normalize('NFKC').toLowerCase();
 const match=name=>name?.normalize('NFKC').toLowerCase().includes(q);
 const priority=(a,b)=>b.reasons.length-a.reasons.length||
  (b.reasons.includes('Repeated position')-a.reasons.includes('Repeated position'))||
  b.hits-a.hits||b.longest-a.longest||b.total-a.total;
 const metric=r=>sort==='range'?-(r.player.timing.range??Infinity):sort==='median'?-(r.player.timing.median??Infinity):sort==='fastest'?-(r.player.timing.fastest??Infinity):sort==='frequency'?r.frequency??-1:sort==='streak'?r.longest:sort==='rate'?r.rate:r.total;
 return rows.filter(r=>(sort!=='range'||r.player.timing.samples>=(criteria.minimum??defaults.minimum))&&
  (category?r.group.category===category:r.group.category!=='observer')&&
  (!q||r.uid.includes(q)||match(r.person.name)||[...r.person.names].some(match))&&
  (!scope||(scope==='timed'?r.player.timing.samples>0:scope==='review'?r.reasons.length:scope==='multiple'?r.reasons.length>=2:
   scope==='member'?r.person.member:scope==='other'?!r.person.member:r.reasons.includes(scope))))
  .sort((a,b)=>(sort==='name'?0:sort==='review'?priority(a,b):metric(b)-metric(a)||priority(a,b))||
   (a.person.name||a.uid).localeCompare(b.person.name||b.uid)||a.uid.localeCompare(b.uid)||a.group.category.localeCompare(b.group.category));
}

import {createReadCache} from './hub-read-cache.mjs?v=1';

// Short-lived, memory-only cache; explicit Search always refreshes live data.
const directoryCache=createReadCache();
export function clearDirectoryCache(){
 directoryCache.clear();
 if(typeof window!=='undefined')window.dispatchEvent(new Event('nova-scores-changed'));
 discardDuelHeader();
}
export async function readDirectory(call,request,force=false){
 let owner=false;
 const load=async()=>{
  owner=true;
  const first=await call(request);
  if(request.alliance!=='NvSP')return first;
  if(!Array.isArray(first))throw Error('Incomplete roster');
  const players=[...first],total=Number(first[0]?.totalCount??players.length);
  if(!Number.isSafeInteger(total)||total<players.length||total>3000)throw Error('Incomplete roster');
  const pages=Math.ceil(total/30);
  for(let page=1;page<pages;page+=3){
   const rest=await Promise.all(Array.from({length:Math.min(3,pages-page)},(_,i)=>call({...request,page:page+i})));
   for(const part of rest){
    if(!Array.isArray(part))throw Error('Incomplete roster');
    players.push(...part);
   }
  }
  // Validate before memoization. An incomplete response must not poison a
  // manual retry or a quick move between Overview and Alliance Duel.
  if(players.length!==total||new Set(players.map(p=>p?.key)).size!==total||
    players.some(p=>!p?.key||p.totalCount!=null&&Number(p.totalCount)!==total||
     request.duelView&&p.daily?.vs?.week&&p.daily.vs.week!==request.week))throw Error('Incomplete roster');
  return players;
 };
 const key=JSON.stringify(request);
 try{return await directoryCache.load(key,load,{force});}
 catch(error){
  if(owner&&[401,403].includes(error.status))clearDirectoryCache();
  // The old overview's queue can close while the new page is waiting on it.
  // Only the joining page can take over, once, and only on cancellation.
  if(owner||error.name!=='AbortError')throw error;
  return directoryCache.load(key,load,{force:true});
 }
}

export function mondayOf(value=new Date()){const d=new Date(value);d.setUTCHours(0,0,0,0);d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return d.toISOString().slice(0,10);}

export const playerViewKey=(user,metric)=>'nova-roster-view-v1:'+String(user?.uid||user?.email||'signed-out')+':'+metric;
// Old saved views can contain S4-only rules that no longer have editor controls.
export function withoutPlanFilters(group){
 return {...group,children:group.children.flatMap(child=>{
  if(['hardSave','anticipatedExit'].includes(child.field))return [];
  if(!Array.isArray(child.children))return [child];
  const next=withoutPlanFilters(child);
  return next.children.length?[next]:[];
 })};
}
export function readPreferences(user){const fallback={hidden:[],filter:{mode:'all',children:[]},pageSize:25,sort:'name'};try{const v=JSON.parse(localStorage.getItem(playerViewKey(user,'all-players')));return v&&Array.isArray(v.hidden)&&Array.isArray(v.filter?.children)?{...fallback,...v,filter:withoutPlanFilters(v.filter),pageSize:[25,50,100].includes(v.pageSize)?v.pageSize:25,sort:['name','server','alliance','profileFlag','allianceRank'].includes(v.sort)?v.sort:'name',direction:v.direction==='desc'?'desc':'asc'}:fallback;}catch{return fallback;}}

// Both the fast first read and subsequent searches use the same cache key.
export function directoryRequest({prefs,query='',page=0,week=mondayOf(),rosterOnly=false,duelOnly=false,donationsOnly=false}){
 return {
  action:'player-search',query:duelOnly||donationsOnly?'':query,browse:true,page,
  alliance:rosterOnly?'NvSP':null,server:rosterOnly&&!duelOnly?'1616':'',
  sort:rosterOnly?'name':prefs.sort,week,duelView:duelOnly,
  ...(!rosterOnly?{directoryView:true,pageSize:prefs.pageSize,filter:prefs.filter,...(['profileFlag','allianceRank'].includes(prefs.sort)?{direction:prefs.direction==='desc'?'desc':'asc'}:{})}:{})
 };
}

export function startDirectoryRead(call,view,user,week=mondayOf()){
 const request=directoryRequest({prefs:readPreferences(user),week,rosterOnly:view!=='records',
  duelOnly:view==='vs',donationsOnly:view==='donations'});
 return readDirectory(call,request);
}

// One short-lived, single-use handoff from the Performance menu to the
// selected week. Never persist a roster, plan or leadership note.
let preview;
export function discardDuelHeader(){
 clearTimeout(preview?.timer);
 preview=undefined;
}
function readHeader(call,week){
 const opponent=call({action:'hub-content-list',kind:'vs-opponents',week});
 const strategy=call({action:'profile',profileOperation:'week-get',week});
 // Navigation may be cancelled before the view takes ownership.
 strategy.catch(()=>{});opponent.catch(()=>{});
 return {week,strategy,opponent};
}
export function prepareDuelHeader(call,week=mondayOf()){
 if(preview?.week===week)return;
 discardDuelHeader();
 const header=preview=readHeader(call,week);
 const discard=()=>{if(preview===header)discardDuelHeader();};
 header.timer=setTimeout(discard,15000);
 header.strategy.catch(discard);
 header.opponent.catch(discard);
}
export function startDuelHeader(call,week,force=false){
 const header=!force&&preview?.week===week?preview:null;
 discardDuelHeader();
 return header||readHeader(call,week);
}

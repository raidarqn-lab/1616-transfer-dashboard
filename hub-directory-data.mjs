import {createReadCache} from './hub-read-cache.mjs?v=1';

// Short-lived, memory-only cache; explicit Search always refreshes live data.
const directoryCache=createReadCache();
export const clearDirectoryCache=()=>directoryCache.clear();
export function readDirectory(call,request,force=false){
 return directoryCache.load(JSON.stringify(request),async()=>{
  const players=await call(request);
  if(request.alliance==='NvSP'){
   const pages=Math.ceil((players[0]?.totalCount||players.length)/30);
   for(let page=1;page<pages;page+=3){
    const rest=await Promise.all(Array.from({length:Math.min(3,pages-page)},(_,i)=>call({...request,page:page+i})));
    players.push(...rest.flat());
   }
  }
  return players;
 },{force});
}

export function mondayOf(value=new Date()){const d=new Date(value);d.setUTCHours(0,0,0,0);d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return d.toISOString().slice(0,10);}

export const playerViewKey=(user,metric)=>'nova-roster-view-v1:'+String(user?.uid||user?.email||'signed-out')+':'+metric;
export function readPreferences(user){const fallback={hidden:['Hard save','Anticipated leaving 1616'],filter:{mode:'all',children:[]},pageSize:25,sort:'name'};try{const v=JSON.parse(localStorage.getItem(playerViewKey(user,'all-players')));return v&&Array.isArray(v.hidden)&&Array.isArray(v.filter?.children)?{...fallback,...v,pageSize:[25,50,100].includes(v.pageSize)?v.pageSize:25}:fallback;}catch{return fallback;}}

// Both the fast first read and subsequent searches use the same cache key.
export function directoryRequest({prefs,query='',page=0,week=mondayOf(),rosterOnly=false,duelOnly=false,donationsOnly=false}){
 return {
  action:'player-search',query:duelOnly||donationsOnly?'':query,browse:true,page,
  alliance:rosterOnly?'NvSP':null,server:rosterOnly&&!duelOnly?'1616':'',
  sort:rosterOnly?'name':prefs.sort,week,duelView:duelOnly,
  ...(!rosterOnly?{directoryView:true,pageSize:prefs.pageSize,filter:prefs.filter}:{})
 };
}

export function startDirectoryRead(call,view,user,week=mondayOf()){
 const request=directoryRequest({prefs:readPreferences(user),week,rosterOnly:view!=='records',
  duelOnly:view==='vs',donationsOnly:view==='donations'});
 return readDirectory(call,request);
}

// These reads are only for an actual Duel open. They can finish while the
// paginated scores are arriving. Consumers own errors, even on a superseded view.
export function startDuelHeader(call,week){
 const strategy=call({action:'profile',profileOperation:'week-get',week});
 const opponent=call({action:'hub-content-list',kind:'vs-opponents',week});
 strategy.catch(()=>{});opponent.catch(()=>{});
 return {week,strategy,opponent};
}

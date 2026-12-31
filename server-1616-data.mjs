// This leadership view uses the same scoped readers as Server Top 100 and All Players.
import {movement,measured} from './standings-model.mjs?v=1';
import {directoryRequest} from './hub-directory-data.mjs?v=1';

const server=1616;
const value=n=>measured(n)?n:null;
// The Hub accepts a restricted character set for deep links.
const tagId=tag=>'tag-'+encodeURIComponent(tag).replace(/[!'()*~]/g,c=>'%'+c.charCodeAt(0).toString(16));
const validTime=t=>typeof t==='string'&&Number.isFinite(Date.parse(t));
const text=s=>typeof s==='string'?s.trim():'';
const trend=(at,n,prior,before)=>[
 ...(prior&&measured(before)?[{at:prior,value:before}]:[]),
 ...(at&&measured(n)?[{at,value:n}]:[])
];
function checkAccess(data){
 if(data?.allowed===false)throw Object.assign(Error('Leader access required'),{status:403});
}
async function standings(call,board,allianceId,capturedAt){
 const data=await call({action:'player-search',operation:'server-standings',server,board,
  ...(allianceId?{allianceId}:{}),...(board==='members'&&!capturedAt?{linkProfiles:true}:{}),...(capturedAt?{capturedAt}:{})});
 checkAccess(data);
 if(data?.allowed!==true||data.server!==server||data.board!==board||
    (allianceId&&data.allianceId!==allianceId)||!Array.isArray(data.results)||
    (capturedAt&&Date.parse(data.observedAt)!==Date.parse(capturedAt))||
    (data.results.length&&!validTime(data.observedAt))||
    (data.previousAt!=null&&!(Date.parse(data.previousAt)<Date.parse(data.observedAt)))||
    data.results.some((r,i)=>r?.rank!==i+1)){
  throw Error('Could not load standings.');
 }
 return data;
}
function row(r,observedAt,previousAt){
 const power=value(r.score),previousPower=previousAt?value(r.previousScore):null;
 return {name:text(r.name),rank:r.rank,power,previousPower,
  previousRank:previousAt?value(r.previousRank):null,change:previousAt?movement(r):null,
  rankChange:previousAt?movement(r,'rank'):null,trend:trend(observedAt,power,previousAt,previousPower)};
}

export async function loadBoard(call){
 const {observedAt=null,previousAt=null,results}=await standings(call,'alliance_power');
 const alliances=results.map(r=>{
  const tag=text(r.tag),rosterId=text(r.rosterId)||null;
  const id=rosterId||(tag?tagId(tag):'rank-'+r.rank);
  return {...row(r,observedAt,previousAt),tag,id,rosterId};
 });
 // Distinct alliances can share display text. Never collapse them into one menu entry.
 const ids=new Set();
 for(const team of alliances){
  if(ids.has(team.id)){
   if(team.rosterId)throw Error('Could not load standings.');
   team.id='rank-'+team.rank;
  }
  ids.add(team.id);
 }
 return {observedAt,previousAt,alliances};
}

function membersOf({results,observedAt,previousAt}){
 return results.map(r=>({...row(r,observedAt,previousAt),key:text(r.key)||null,rosterTimezone:text(r.rosterTimezone)||null,rosterEstimatedTimezone:text(r.key)?text(r.rosterEstimatedTimezone)||null:null,
  thp:measured(r.thp)&&r.thp>=0?r.thp:null,professionType:value(r.professionType),professionLevel:value(r.professionLevel),
  role:value(r.role),previousRole:previousAt?value(r.previousRole):null,
  roleChange:previousAt?movement(r,'role'):null,kills:value(r.kills),hq:value(r.hq)}));
}

// previousRank comes from the server's UID join. A name, power or position
// alone cannot identify a player across captures. Never infer a destination.
function compare(team,prior){
 const before=membersOf(prior);
 if(!before.length)return team;
 const matched=new Set(),joined=[];
 for(const m of team.members){
  if(m.previousRank===null){
   if(m.previousRole!==null||m.previousPower!==null)return team;
   joined.push(m);
   continue;
  }
  const old=before[m.previousRank-1];
  if(!old||matched.has(old.rank)||old.power!==m.previousPower||
     old.role!==m.previousRole||(old.key&&m.key&&old.key!==m.key))return team;
  matched.add(old.rank);
 }
 return {...team,joined,departed:before.filter(m=>!matched.has(m.rank)),
  countTrend:trend(team.observedAt,team.members.length,prior.observedAt,before.length)};
}

export async function loadTeam(call,allianceId){
 if(!text(allianceId)||/^(tag|rank)-/.test(allianceId))throw Error('No member lists captured yet.');
 const data=await standings(call,'members',allianceId);
 const {observedAt=null,previousAt=null}=data;
 const info=data.alliances?.find(a=>a.id===allianceId);
 const members=membersOf(data);
 const team={id:allianceId,tag:text(info?.tag),name:text(info?.name),observedAt,previousAt,members,
  leaders:members.filter(m=>m.role===5||m.role===4).sort((a,b)=>b.role-a.role),
  movements:members.filter(m=>m.roleChange||m.rankChange),
  joined:null,departed:null,countTrend:members.length?[{at:observedAt,value:members.length}]:[]};
 // Newer reads provide both lists from the same transaction. Retain the
 // previous exact-capture path for servers still returning a single list.
 if(Object.hasOwn(data,'priorResults')){
  const rows=data.priorResults;
  const result=previousAt&&members.length&&Array.isArray(rows)&&rows.every((r,i)=>r?.rank===i+1)
   ?compare(team,{observedAt:previousAt,results:rows}):team;
  return {...team,compare:async()=>result};
 }
 let pending;
 return {...team,compare(){
  if(!previousAt||!members.length)return Promise.resolve(team);
  return pending??=standings(call,'members',allianceId,previousAt)
   .then(prior=>compare(team,prior)).finally(()=>{pending=null;});
 }};
}

export async function loadPlayers(call,{query='',page=0,alliance='',sort='name'}={}){
 const tag=text(alliance),pageSize=tag?100:25;
 if(!Number.isSafeInteger(page)||page<0||page>100000||!['name','alliance','allianceRank'].includes(sort))
  throw Error('Invalid directory request');
 const children=[{field:'server',op:'eq',value:String(server)}];
 if(tag)children.push({field:'alliance',op:'eq',value:tag});
 // The reader tests the search text before evaluating recursive filters.
 // Narrow blank searches first, keeping the exact server restriction for all searches.
 const request=directoryRequest({query:text(query)||String(server),page,
  prefs:{pageSize,sort,direction:'desc',filter:{mode:'all',children}}});
 const data=await call(request);
 checkAccess(data);
 const {players,totalCount}=data||{};
 if(!Array.isArray(players)||!Number.isSafeInteger(totalCount)||totalCount<0||
    players.length>pageSize||players.length>totalCount||
    players.some(p=>!text(p?.key)||String(p.server)!==String(server)||
      tag&&text(p.alliance).toLowerCase()!==tag.toLowerCase())||
    new Set(players.map(p=>p.key)).size!==players.length)throw Error('Invalid directory response');
 return {players,totalCount,page,pageSize};
}

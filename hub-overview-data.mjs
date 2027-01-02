import {instant} from './chat-deadline.mjs?v=1';
import {createReadQueue,recoverRead} from './hub-read-queue.mjs?v=1';
import {serverDay,validDate} from './member-absences-core.mjs?v=server-utc2-1';
import {day,teams,conflictIds} from './battle-core.mjs';
import {scoreWeekStart} from './score-week-navigation.mjs?v=dashboard-1';
import {normalizeTrainRows,trainLabel} from './train-schedule.mjs?v=golden-hammer-1';
import {byDeparture,departureIndex,departureTime,trainToday} from './train-departures.mjs?v=times-1';
import {conductorKey} from './train-gifts.mjs?v=1';
import {selectAnnouncements} from './r4-announcements.mjs?v=entry-1';

export const widgetNames={
 shields:'Upcoming shield expiries',chatBans:'Recent bans',moves:'Alliance moves',names:'Recent name changes',vs:'Weekly VS',targets:'VS by player',donations:'Weekly donations',discord:'Discord arrivals',
 trains:'Next trains',week:'Weekly trains',canyon:'Canyon Storm',desert:'Desert Storm',
 bans:'On ban',meteorite:'Meteorite standings',events:'Upcoming events',news:'R4 announcements',
 absences:'Absences',penalties:'Recent penalties',conduct:'Conduct notes'
};
export function catalogue(access,canReview=false){
 const owner=access.role==='master'&&access.accountsManage===true;
 const nvsp=access.role==='master'||access.alliances?.includes('NvSP')===true;
 const shields=nvsp&&['master','r4','alliance_admin'].includes(access.role);
 const available=nvsp?Object.keys(widgetNames).filter(id=>(shields||!['shields','moves','names','chatBans'].includes(id))&&(owner||id!=='discord')&&(canReview||!['penalties','conduct'].includes(id))):['events'];
 const defaults=nvsp?['vs',owner?'discord':'absences','trains','canyon','desert','meteorite']:['events'];
 if(shields){defaults.unshift('shields');defaults.splice(4,0,'moves','names');defaults.splice(1,0,'chatBans');}
 return {available,defaults:defaults.map(id=>({id,size:['shields','moves','names','chatBans'].includes(id)?3:1})),nvsp,owner};
}
export function starterLayout(name,catalog){
 const ids={
  lead:['shields','chatBans','discord','absences','conduct','moves','names','penalties','bans','targets','donations','vs','news'],
  trains:['week','trains','targets','vs','absences'],
  storms:['canyon','desert','bans','shields','events','absences']
 }[name];
 if(!catalog.nvsp||!Array.isArray(ids))return layoutFor(null,catalog);
 return ids.filter(id=>catalog.available.includes(id)).map(id=>({id,size:['shields','moves','names','chatBans'].includes(id)?3:['week','events'].includes(id)?2:1}));
}
export function layoutFor(raw,{available,defaults}){
 try{
  const seen=new Set(),result=[];
  const saved=JSON.parse(raw),legacy=Array.isArray(saved);
  for(const item of legacy?saved:[2,3,4,5].includes(saved?.version)?saved.widgets:[]){
   if(!available.includes(item?.id)||seen.has(item.id))continue;
   seen.add(item.id);result.push({id:item.id,size:[1,2,3].includes(item.size)?item.size:1});
  }
  // Layouts saved before shields were configurable had the full-width panel.
  if(legacy&&result.length&&available.includes('shields')&&!seen.has('shields'))result.unshift({id:'shields',size:3});
  // Upgrade only untouched earlier defaults. Unpinning in the new layout is permanent.
  if([2,3,4].includes(saved?.version)&&available.includes('names')){
   const old=defaults.filter(item=>item.id!=='names'&&(saved.version>=4||item.id!=='chatBans')&&(saved.version>=3||item.id!=='moves'));
   if(old.length===saved.widgets.length&&old.every(({id,size},i)=>saved.widgets[i]?.id===id&&saved.widgets[i]?.size===size))
    return defaults.map(item=>({...item}));
  }
  if(result.length)return result;
 }catch{}
 return defaults.map(item=>({...item}));
}
export const serverInstant=(date,time)=>Date.parse(date+'T'+time+':00-02:00');
export function trainWeek(data,week){
 if(!Array.isArray(data.players)||!validDate(data.trainToday))throw Error('Missing schedule');
 const people=new Map(data.players.map(p=>[p.key,p.name]));
 const rows=data.published?.rows;
 if(!rows)return {trips:[],draft:!!data.draft};
 const trips=normalizeTrainRows(rows).sort(byDeparture).map((row,i)=>{
  if(departureIndex(row)!==i)throw Error('Incomplete timetable');
  const date=day(week,Math.floor(i/2)),time=departureTime(row);
  const key=conductorKey(row);
  const name=key&&(people.get(key)||(row.giftPlayerKey?row.giftName:row.currentName||row.name));
  return {date,time,at:serverInstant(day(date,1),time),name,label:trainLabel(row),status:row.status};
 });
 if(trips.some((t,i)=>i%2&&t.at===trips[i-1].at))throw Error('Duplicate departure time');
 trips.sort((a,b)=>a.at-b.at);
 return {trips};
}
export function discordQueue(data,now){
 if(!data?.allowed||!Array.isArray(data.accounts))throw Error('Discord unavailable');
 const current=data.accounts.filter(a=>!a.quit_game);
 const recent=a=>Date.parse(a.joined_at)>=now-7*86400000&&Date.parse(a.joined_at)<=now;
 const pending=current.filter(a=>a.state==='pending');
 const unmatched=current.filter(a=>a.state==='unmatched'&&recent(a));
 const order=(a,b)=>Date.parse(b.joined_at)-Date.parse(a.joined_at);
 return {pending:pending.length,rows:[...pending.sort(order),...unmatched.sort(order)].map(a=>({
  id:a.id,name:a.display||a.username,username:a.username,joined:a.joined_at,revision:a.revision,
  pending:a.state==='pending',alliance:a.alliance,ign:a.ign
 }))};
}

export function stormSchedule(data){
 if(!data?.players||!data.events||!Number.isSafeInteger(data.revision))throw Error('Missing planner');
 const events=Object.entries(data.events).filter(([,e])=>!e.excluded&&['canyon','desert'].includes(e.mode))
  .map(([id,e])=>({...e,id})).sort((a,b)=>a.date.localeCompare(b.date));
 if(events.some(e=>!validDate(e.date)||!e.times||!e.teams||!e.registrations||!teams(e).length))throw Error('Incomplete planner');
 const conflicts=conflictIds(events);
 return {players:data.players,rules:data.settings?.fairness||{},events:events.filter(e=>!conflicts.has(e.id)),conflicts:conflicts.size};
}

export function nextStorm(schedule,mode,now){
 const name=id=>schedule.players[id]?.name||id;
 for(const event of schedule.events){
  if(event.mode!==mode||!['planning','locked'].includes(event.status))continue;
  const lineups=teams(event).map(team=>{
   const {start,sub}=event.teams[team],time=event.times[team];
   return {team,time,at:serverInstant(event.date,time),start:start.map(name),sub:sub.map(name)};
  }).sort((a,b)=>a.at-b.at);
  const next=lineups.find(slot=>slot.at>=now);
  if(!next)continue;
  const placed=new Set(teams(event).flatMap(t=>[...event.teams[t].start,...event.teams[t].sub]));
  const registrations=Object.keys(event.registrations).filter(id=>event.absences?.[id]?.kind!=='withdrew');
  const blocked=bansFor(schedule,event.date).filter(b=>placed.has(b.id)&&(b.mode==='both'||b.mode===mode));
  return {id:event.id,date:event.date,mode,lineups,next,registered:registrations.length,placed:placed.size,blocked,
   unassigned:registrations.filter(id=>!placed.has(id)).map(name)};
 }
 return null;
}

// Match the bundled NvSP planner's fairness rules, not the legacy battle
// board. Warnings cross modes. Only seated withdrawals can escalate.
// Event-based bans consume scheduled events even without a registration.
export function bansFor({events,players,rules},date){
 const {banScope=0,banUnit=0,banDays=14,banEvents=2,warnEscalate=1,warnDays=60}=rules;
 const warnings=new Map(),bans=new Map();
 function record(id,event,reason){
  const player=players[id];
  if(!player||player.inAlliance===false||player.demo)return;
  const mode=banScope?event.mode:'both';
  const until=banUnit?null:day(event.date,banDays);
  const left=banUnit?banEvents-events.filter(e=>e.date>event.date&&e.date<date&&(!banScope||e.mode===mode)).length:null;
  if(banUnit?left<=0:until<=date)return;
  bans.set(id+':'+mode,{id,name:player.name||id,mode,until,left,reason,cause:event.mode,date:event.date});
 }
 for(const event of events){
  if(event.date>=date||event.status==='planning')continue;
  const missed=new Set(event.noShows);
  for(const id of missed)record(id,event,'No-show');
  for(const [id,absence] of Object.entries(event.absences||{})){
   if(missed.has(id)||absence.kind!=='withdrew'||!teams(event).some(t=>event.teams[t].start.includes(id)||event.teams[t].sub.includes(id)))continue;
   if(warnEscalate&&warnings.get(id)>event.date){
    record(id,event,'Repeated withdrawal');warnings.delete(id);
   }else warnings.set(id,day(event.date,warnDays));
  }
 }
 return [...bans.values()].sort((a,b)=>a.name.localeCompare(b.name));
}

// Only completed score projections may follow a quick trip to another section.
// Queues, live operations, permissions and private reports stay with the open view.
export function recentScores(clock=Date.now){
 const saved=new Map();
 let generation=0;
 return {
  clear(){generation++;saved.clear();},
  async read(id,start,today,load){
   if(!['vs','targets','donations','meteorite'].includes(id))return load();
   const key=[id,start,today].join('/'),hit=saved.get(key);
   if(hit&&clock()-hit.at<20000)return hit.value;
   const version=generation,value=await load();
   if(generation===version){
    if(saved.size>=8&&!saved.has(key))saved.delete(saved.keys().next().value);
    saved.set(key,{at:clock(),value});
   }
   return value;
  }
 };
}

// The reader has already established identity and confirmed departures.
// Never interpret a missing tag or a missing roster entry as a move.
function confirmedMoves(data){
 const end=Date.parse(data.asOf),seen=new Set();
 const text=value=>typeof value==='string'&&value.trim();
 if(data.allowed!==true||data.server!==1616||data.board!=='server_moves'||!Number.isFinite(end)||
    !Array.isArray(data.results)||data.results.length>10)throw Error('Unavailable');
 const rows=data.results.map(({moveId,key,name,before,after,observed})=>{
  const at=Date.parse(observed);
  if(!text(moveId)||!/^(move-[1-9]\d*|exit-[a-f0-9]{32})$/.test(moveId)||seen.has(moveId)||
     !text(key)||!text(name)||!text(before)||!(after===null||text(after))||before===after||
     !Number.isFinite(at)||at>end||at<end-14*86400000)throw Error('Unavailable');
  seen.add(moveId);
  return {moveId,key,name,before,after,at};
 });
 return {rows:rows.sort((a,b)=>b.at-a.at),asOf:end};
}

function confirmedNames(data){
 const end=Date.parse(data.asOf),seen=new Set();
 const text=value=>typeof value==='string'&&value.trim();
 if(data.allowed!==true||data.server!==1616||data.board!=='server_moves'||!text(data.asOf)||!Number.isFinite(end)||
    !Array.isArray(data.names)||data.names.length>10)throw Error('Unavailable');
 const rows=data.names.map(({key,before,after,tag,observed})=>{
  const at=Date.parse(observed),id=JSON.stringify([key,at]);
  if(!text(key)||!text(before)||!text(after)||before.trim()===after.trim()||!(tag===null||text(tag))||
     !text(observed)||!Number.isFinite(at)||at>end||at<end-14*86400000||seen.has(id))throw Error('Unavailable');
  seen.add(id);
  return {key,before,after,tag,at};
 });
 return {rows:rows.sort((a,b)=>b.at-a.at),asOf:end};
}

export function activeChatReport({end,clearedAt,revisedAt},now){
 return clearedAt==null&&revisedAt==null&&end>now;
}
function recentChatBans({allowed,rows,asOf}){
 const at=instant(asOf),seen=new Set();
 if(allowed!==true||!(at>0)||!Array.isArray(rows)||rows.length>20)throw Error('Unavailable');
 const text=value=>typeof value==='string'&&value.trim();
 const reports=[];
 for(const item of rows){
  const {key,name,server,alliance,endsAt,observedAt,clearedAt,revisedAt}=item;
  const end=instant(endsAt),observed=instant(observedAt);
  if(!Number.isFinite(end))throw Error('Unavailable');
  if(!activeChatReport({end,clearedAt,revisedAt},at))continue;
  if(!text(key)||!text(name)||seen.has(key)||typeof server!=='string'||!(/^[1-9]\d{0,5}$/).test(server)||
    (alliance!=null&&typeof alliance!=='string')||!(observed>0&&observed<=at))throw Error('Unavailable');
  seen.add(key);
  reports.push({key,name,server,alliance:text(alliance)||null,end,observed});
 }
 return {at,received:Date.now(),rows:reports};
}

// Share the document budget with secondary reads. Closing a view cancels
// its queued reads without freeing slots still occupied by old requests.
export function overviewReader({call,access,events,canReview,now=Date.now(),force=false,recent=recentScores(),
 schedule=createReadQueue(),currentSession=()=>true,onExpired}){
 if(force)recent.clear();
 const today=serverDay(now),week=scoreWeekStart(today);
 const trainDay=trainToday(now),trainMonday=scoreWeekStart(trainDay);
 const reads=new Map(),controller=new AbortController(),{signal}=controller;
 function check(){
  signal.throwIfAborted();
  if(!currentSession())throw Object.assign(Error('Access denied'),{status:401});
 }
 async function run(read,firstPage=false,secondary=false){
  try{
   const data=await recoverRead(()=>schedule(()=>{
    check();
    return read();
   },{signal,firstPage,secondary}),{signal});
   check();
   if(data?.allowed===false)throw Object.assign(Error('Unavailable'),{status:403});
   if(!data||data.error)throw Error('Unavailable');
   return data;
  }catch(error){
   if(!signal.aborted&&(error.status===401||!currentSession())){
    recent.clear();
    onExpired?.();
   }
   throw error;
  }
 }
 const request=body=>run(()=>call(body),body.browse&&body.page===0);
 function once(key,load){
  if(!reads.has(key))reads.set(key,Promise.resolve().then(load).catch(error=>{reads.delete(key);throw error;}));
  return reads.get(key);
 }
 const scores=()=>once('scores',async()=>{
  const {scoreReader}=await import('./hub-overview-scores.mjs?v=1');
  return scoreReader({call:request,once,today,force});
 });
 const draft=()=>once('planner',async()=>stormSchedule(await request({action:'hub-content-list',kind:'nvsp-draft'})));
 async function load(id,start){
  if(id==='chatBans'){
   const data=await request({action:'profile',profileOperation:'overview-chat-bans'});
   return recentChatBans(data);
  }
  if(id==='moves'||id==='names'){
   const shared=once('server_moves',()=>run(()=>call({action:'player-search',operation:'server-standings',server:1616,board:'server_moves'}),false,true));
   const data=await shared;
   try{return id==='names'?confirmedNames(data):confirmedMoves(data);}
   catch(error){
    // A malformed section can be retried independently of the other card.
    if(reads.get('server_moves')===shared)reads.delete('server_moves');
    throw error;
   }
  }
  if(['vs','targets','donations'].includes(id))return (await scores())[id](start);
  if(['discord','absences','conduct'].includes(id)){
   const data=await request({action:'profile',profileOperation:'overview-'+id});
   if(id==='discord')return discordQueue(data,now);
   if(!data.allowed||!Array.isArray(data.rows))throw Error('Unavailable');
   return data.rows;
  }
  if(id==='penalties'){
   const [data,{recentPenalties},{incidentName}]=await Promise.all([
    request({action:'player-search',operation:'avr-history',leadership:true}),
    import('./leadership-penalties.mjs?v=3'),import('./player-penalties.mjs?v=6')
   ]);
   if(!data.allowed||!Array.isArray(data.entries)||!Array.isArray(data.players))throw Error('Unavailable');
   const names=new Map(data.players.map(p=>[p.key,p.name]));
   return recentPenalties(data,'all','').filter(e=>!e.reversed).map(e=>({
    name:names.get(e.playerKey),key:e.playerKey,date:e.day,automatic:e.automatic,reason:incidentName(e.category)
   }));
  }
  if(id==='news'){
   const data=await request({action:'hub-content-list',kind:'r4-announcements',alliance:'NvSP'});
   return selectAnnouncements(data.posts);
  }
  if(id==='events')return (await run(()=>events(force))).filter(e=>e.status==='published'&&Date.parse(e.endsAt||e.startsAt)>=now)
   .sort((a,b)=>Date.parse(a.startsAt)-Date.parse(b.startsAt));
  if(id==='meteorite'){
   const data=await request({action:'player-search',operation:'meteorite'});
   if(!data.allowed||!Array.isArray(data.results)||!Array.isArray(data.dates))throw Error('Missing results');
   return {date:data.dates[0],rows:data.results};
  }
  if(id==='week'||id==='trains'){
   const week=trainMonday;
   const current=await once('train:'+week,async()=>trainWeek(await request({action:'train-load',week}),week));
   if(id==='week')return current;
   let trips=current.trips.filter(t=>t.at>now&&t.status==='scheduled');
   if(!trips.length&&trainDay===day(week,6)&&now>=(current.trips.at(-1)?.at??serverInstant(today,'06:00'))){
    const next=day(week,7);
    trips=trainWeek(await request({action:'train-load',week:next}),next).trips.filter(t=>t.status==='scheduled');
   }
   return {trips:trips.slice(0,3),draft:current.draft};
  }
  const schedule=await draft();
  if(id==='bans')return {schedule,rows:bansFor(schedule,today)};
  const storm=nextStorm(schedule,id,now);
  if(storm&&access.events===true&&scoreWeekStart(storm.date)===week&&storm.placed){
   try{
    const data=await once('published',()=>request({action:'hub-content-list',kind:'passport-lineup'}));
    const saved=data.drafts.find(d=>d.id===storm.id&&d.mode===id);
    if(saved&&data.week===week)storm.published=JSON.stringify(saved.slots)===JSON.stringify(data.published[id]?.slots);
   }catch{/* A separate publication check must never hide the draft. */}
  }
  return {storm,conflicts:schedule.conflicts};
 }
 return {today,week,now,trainDay,trainMonday,signal,
  reviews(countOnly=false){
   const scope=catalogue(access,canReview?.());
   if(!scope.nvsp||!['r4','master','alliance_admin'].includes(access.role))return Promise.reject(Error('Unavailable'));
   return run(()=>call({action:'player-search',operation:'eligibility-queue',countOnly}),false,countOnly);
  },
  get(id,start=week){
   if(signal.aborted||!currentSession()||id==='shields'||!catalogue(access,canReview?.()).available.includes(id))return Promise.reject(Error('Unavailable'));
   return once(id+':'+start,()=>recent.read(id,start,today,async()=>{
    const value=await load(id,start);
    check();
    return value;
   }));
  },
  close(){controller.abort();reads.clear();}
 };
}

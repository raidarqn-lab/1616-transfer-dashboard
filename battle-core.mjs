// Game IDs stay strings. A lineup, a registration and confirmed attendance are distinct.
export const modes={desert:'Desert Storm',canyon:'Canyon Storm'};
export const teams=e=>e.teamIds||['A','B'];
export const capacity={start:20,sub:10};
export const buildings={
  desert:{fh1:'Hospital I',fh2:'Hospital II',fh3:'Hospital III',fh4:'Hospital IV',oil1:'Refinery I',oil2:'Refinery II',science:'Science Hub',info:'Information Center',silo:'Silo',arsenal:'Arsenal',factory:'Factory'},
  canyon:{dc1:'Data Center I',dc2:'Data Center II',sw1:'Switch I',sw2:'Switch II',sw3:'Switch III',sw4:'Switch IV',tower:'Tower'}
};
export const day=(date,delta)=>new Date(Date.parse(date+'T00:00Z')+delta*86400000).toISOString().slice(0,10);
export function newBattle(id,mode,date,times){
  const teamIds=['A','B'].filter(t=>times[t]);
  return {id,mode,date,times,teamIds,status:'planning',registrations:{},teams:{A:{start:[],sub:[]},B:{start:[],sub:[]}},noShows:[],out:[],manual:[],results:{},maps:{},attended:[],scores:{},absences:{},names:{}};
}
export function seat(e,id){
  for(const t of teams(e))for(const lane of ['start','sub'])if(e.teams[t][lane].includes(id))return {team:t,lane};
  return null;
}
export function presence(e,id){
  if(e.noShows.includes(id))return 'No-show';
  if(e.absences?.[id]?.kind==='withdrew')return 'Withdrew';
  if(e.attended?.includes(id))return 'Attended';
  return 'Unconfirmed';
}
export function setPresence(e,id,value){
  e.noShows=e.noShows.filter(x=>x!==id);
  e.attended=(e.attended||[]).filter(x=>x!==id);
  e.absences??={};
  const note=e.absences[id]?.note;
  delete e.absences[id];
  if(value==='Attended')e.attended.push(id);
  if(value==='No-show')e.noShows.push(id);
  if(value==='Withdrew'||value==='No-show')e.absences[id]={kind:value==='Withdrew'?'withdrew':'noShow',...(note?{note}:{})};
}
export function validBattle(e){
  if(!e||typeof e.id!=='string'||!e.id||!Object.hasOwn(modes,e.mode)||!['planning','results','done'].includes(e.status)
    ||!/^\d{4}-\d\d-\d\d$/.test(e.date)||!Number.isFinite(Date.parse(e.date))||day(e.date,0)!==e.date||!e.registrations||!e.teams||!Array.isArray(e.noShows)||!e.times)return false;
  const ids=new Set(),ts=teams(e);
  if(!Array.isArray(ts)||!ts.length||new Set(ts).size!==ts.length)return false;
  for(const t of ts){
    if(!['A','B'].includes(t)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(e.times[t]))return false;
    for(const lane of ['start','sub']){
      const group=e.teams[t]?.[lane];
      if(!Array.isArray(group)||group.length>capacity[lane])return false;
      for(const id of group){
        if(typeof id!=='string'||!id||ids.has(id))return false;
        ids.add(id);
      }
    }
  }
  return true;
}
export function conflictIds(events){
  const slots=new Map(),conflicts=new Set();
  for(const e of events.filter(x=>!x.excluded))for(const t of teams(e)){
    const slot=[e.mode,e.date,t,e.times[t]].join('/');
    if(slots.has(slot)){conflicts.add(slots.get(slot));conflicts.add(e.id);}
    slots.set(slot,e.id);
  }
  return conflicts;
}
export function counted(events){
  const conflicts=conflictIds(events);
  return events.filter(e=>!e.excluded&&!conflicts.has(e.id)&&e.status==='done');
}
export function eventPlayers(e){
  return [...new Set([...Object.keys(e.registrations),...teams(e).flatMap(t=>[...e.teams[t].start,...e.teams[t].sub]),...(e.attended||[]),...e.noShows,...(e.out||[]),...Object.keys(e.absences||{}),...teams(e).flatMap(t=>Object.keys(e.scores?.[t]||{}))])];
}
export function changeSeat(e,id,target){
  const [team,lane]=target.split('-');
  const old=seat(e,id);
  if(old?.team===team&&old?.lane===lane)return true;
  if(target&&(!teams(e).includes(team)||!Object.hasOwn(capacity,lane)||e.teams[team][lane].length>=capacity[lane]))return false;
  if(old&&old.team!==team&&(presence(e,id)!=='Unconfirmed'||e.scores?.[old.team]?.[id]!=null))return false;
  if(old){
    const b=e.teams[old.team];b[old.lane]=b[old.lane].filter(uid=>uid!==id);
    if(old.team!==team){
      const map=e.maps?.[old.team];if(map){assignLocation(map,id,"");delete map.roles?.[id];}
    }
  }
  if(target){
    e.teams[team][lane].push(id);
    if(!Object.hasOwn(e.registrations,id))e.registrations[id]=team;
  }
  e.out=Object.keys(e.registrations).filter(uid=>!seat(e,uid));
  return true;
}
export const defaults={windowWeeks:4,tieWeeks:6,prioOn:1,banUnit:0,banDays:14,banEvents:2,banScope:1,warnDays:60,warnEscalate:1,pointsScope:1};
export function stats(history,id,mode,date,rules={}){
  const r={...defaults,...rules};
  const earlier=history.filter(e=>e.date<date).sort((a,b)=>a.date.localeCompare(b.date));
  let warned='',until='',left=0,attended=0,missed=0,starts=0,subs=0,total=0,recorded=0;
  const ledger=[];
  for(const e of earlier){
    const relevant=!r.banScope||e.mode===mode;
    const blocked=r.banUnit?left>0:e.date<until;
    if(relevant&&left>0)left--;
    const spot=seat(e,id),state=presence(e,id),signed=Object.hasOwn(e.registrations,id);
    if(!spot&&!signed&&state==='Unconfirmed'&&!teams(e).some(t=>Number.isFinite(e.scores?.[t]?.[id])))continue;
    let absent=state==='No-show';
    if(state==='Withdrew'&&relevant){
      if(r.warnEscalate&&warned>e.date){absent=true;warned='';}
      else warned=day(e.date,r.warnDays);
    }
    if(absent&&relevant){until=day(e.date,r.banDays);left=r.banEvents;}
    if(e.mode===mode){
      if(state==='Attended')attended++;
      if(absent)missed++;
      if(spot?.lane==='start')starts++;
      if(spot?.lane==='sub')subs++;
      const score=teams(e).map(t=>e.scores?.[t]?.[id]).find(Number.isFinite);
      if(score!==undefined){total+=score;recorded++;}
    }
    if(r.pointsScope&&e.mode!==mode)continue;
    if(!spot&&blocked&&!absent&&state!=='Withdrew')continue;
    ledger.push({date:e.date,out:!spot&&signed&&!absent&&state==='Unconfirmed'});
  }
  const recent=ledger.filter(a=>a.date>=day(date,-7*r.windowWeeks));
  const tie=ledger.filter(a=>a.out&&a.date>=day(date,-7*Math.max(r.tieWeeks,r.windowWeeks))).length;
  const priority=r.prioOn&&ledger.at(-1)?.out?100:recent.length?Math.round(100*recent.filter(a=>a.out).length/recent.length):0;
  return {attended,missed,starts,subs,priority,tie,average:recorded?Math.round(total/recorded):null,
    warning:warned>date?warned:'',ban:r.banUnit?left||'':until>date?until:''};
}
export function autoDraft(e,players){
  const eligible=players.filter(p=>!p.former&&Object.hasOwn(e.registrations,p.id)&&!seat(e,p.id)&&!p.stats.ban&&presence(e,p.id)==='Unconfirmed');
  eligible.sort((a,b)=>Number(b.seated)-Number(a.seated)||b.stats.priority-a.stats.priority||b.stats.tie-a.stats.tie||b.power-a.power||a.id.localeCompare(b.id));
  for(const lane of ['start','sub'])for(const p of eligible){
    if(seat(e,p.id))continue;
    const options=teams(e).filter(t=>(!e.registrations[p.id]||e.registrations[p.id]===t)&&e.teams[t][lane].length<capacity[lane]);
    options.sort((a,b)=>e.teams[a][lane].length-e.teams[b][lane].length);
    if(options.length)changeSeat(e,p.id,options[0]+'-'+lane);
  }
  e.out=Object.keys(e.registrations).filter(id=>!seat(e,id));
}
export function draft(e,record){
  if(!validBattle(e))throw Error('Invalid event');
  return {action:'hub-content-save',kind:'event',status:'draft',alliance:'NvSP',title:modes[e.mode]+' · '+e.date,
    id:record?.id||'',revision:record?.revision??0,startsAt:'',endsAt:'',body:'NvSP',payload:{pvpEvent:e}};
}

export function directory(roster,config={},events=[]){
  const byKey=new Map(),people=new Map();
  for(const [id,m] of Object.entries(config.members||{})){
    byKey.set(String(m.key),id);
    people.set(id,{id,key:m.key,name:m.name,power:0,former:true});
  }
  for(const e of events)for(const id of eventPlayers(e)){
    if(!people.has(id))people.set(id,{id,key:id.startsWith('key:')?id.slice(4):null,name:e.names?.[id]||id,former:true,power:0});
  }
  const seen=new Set();
  for(const row of roster){
    const key=String(row.key),id=byKey.get(key)||'key:'+key;
    if(seen.has(id)||['__proto__','constructor','prototype'].includes(id))throw Error('Duplicate player');
    seen.add(id);
    people.set(id,{id,key,name:row.name,rank:row.allianceRank,power:Number(row.heroPowerRaw)||Math.round(Number(row.power)*1e6)||0,former:false,aliases:row.aliases,previousGameNames:row.previousGameNames});
  }
  const top=[...people.values()].filter(p=>!p.former&&p.power>0).sort((a,b)=>b.power-a.power);
  for(const [i,p] of top.entries())p.seated=config.members?.[p.id]?.fixed??(i<(config.fixedTopN??10));
  return people;
}
export function outcome(r){
  if(r?.outcome)return r.outcome;
  if(!Number.isFinite(r?.points)||!Number.isFinite(r?.enemyPoints))return '';
  return r.points===r.enemyPoints?'tie':r.points>r.enemyPoints?'win':'loss';
}
export function scoreLines(text){
  const rows=[];
  for(const line of text.split(/\r?\n/)){
    const m=line.trim().match(/^(.+?)\s+([0-9][0-9., ]*)$/u);
    if(!m)continue;
    const points=Number(m[2].replace(/[, .]/g,''));
    if(Number.isSafeInteger(points))rows.push({name:m[1].replace(/^\d+[.)]?\s+/,'').replace(/^\[[^\]]+\]\s*/,''),points});
  }
  return rows;
}

export function assignLocation(map,id,location){
  map.places??={};
  for(const lines of Object.values(map.layout||{})){
    for(const line of lines)if(Array.isArray(line)){
      for(let i=line.length-1;i>=0;i--)if(line[i]===id)line.splice(i,1);
    }
  }
  if(!location){delete map.places[id];return;}
  map.places[id]=location;
  map.layout??={};
  (map.layout[location]??=[]).push([id]);
}

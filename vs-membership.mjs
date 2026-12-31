import {nvspVsStandings} from './vs-week-roster.mjs?v=1';
import {opponentSnapshotUrl} from './vs-opponents.mjs?v=roster-photos-2';
const normalized=value=>String(value||'').toLowerCase().replace(/[^a-z0-9]/g,'');
const same=(a,b)=>normalized(a)===normalized(b)||(normalized(b)==='nvsp'&&['novasapphire','nvspnovasapphire'].includes(normalized(a)));
const needsReview=event=>!event?.confirmed||!event.destination;
function dateSource(event){
 if(event.source==='Alliance roster')return 'Alliance Roster';
 return event.confirmed?'Move date confirmed by leadership':'First observed';
}
export function movementForDay(note,day){
 return (note?.events||[]).map((e,i)=>({...e,i})).filter(e=>e.date<=day).sort((a,b)=>b.date.localeCompare(a.date)||b.i-a.i)[0]||null;
}
export function movementLabel(event,team){
 if(!event?.destination)return 'Left '+team+' · destination needs review';
 if(event.destination==='Unaffiliated')return 'No alliance';
 return (same(event.destination,team)?'Returned to ':'Moved to ')+event.destination+(event.destinationServer?' · #'+event.destinationServer:'');
}
export function detectAllianceMoves(players,snapshot,team,server,notes=[],now=Date.now()){
 const byUid=new Map();for(const p of snapshot||[]){const uid=String(p.uid??'');if(byUid.has(uid))throw Error('Conflicting player IDs in the source snapshot.');byUid.set(uid,p);}
 return players.flatMap(p=>{
  const uid=String(p.sourceUid||p.uid||''),key=p.key||p.contactKey;if(!key||!/^\d{1,30}$/.test(uid))return [];
  const row=byUid.get(uid),seen=typeof row?.lastConfirmedAt?.seconds==='number'?row.lastConfirmedAt.seconds*1000:Date.parse(row?.lastConfirmedAt);
  const fresh=row&&row.snapshotStatus==='present'&&Number.isFinite(seen)&&seen<=now+600000&&seen>=now-3*86400000;
  const previous=notes.find(n=>n.uid===uid),events=p.membershipEvents||[],monday=new Date(now);monday.setUTCDate(monday.getUTCDate()-(monday.getUTCDay()+6)%7);const week=monday.toISOString().slice(0,10);
  const left=events.filter(e=>e.date>=week&&same(e.alliance,team)&&['removed','left','readmitted'].includes(e.type)).sort((a,b)=>String(b.date).localeCompare(String(a.date)))[0];
  // Score-only participants are retained for weekly totals even without a roster.
  const missing=p.rosterMissing===true||(same(team,'NvSP')&&((!same(p.alliance,team)&&p.alliance!==undefined)||(left&&left.type!=='readmitted')));
  const last=previous?.events?.at(-1);
  // Reopening VS can fetch the same public snapshot that a leader just corrected.
  if(fresh&&last?.confirmed&&seen<=Date.parse(last.reviewedAt))return [];
  if(fresh){const destination=String(row.alliance||'').trim()||'Unaffiliated',destinationServer=String(row.warzone||server);if(!same(destination,team)||destinationServer!==String(server)||previous)return [{uid,key,destination,destinationServer}];return [];}
  // Absence from a partial board alone is not evidence that a member has left.
  return missing?[{uid,key,destination:null,destinationServer:null}]:[];
 });
}
export function mountVsMembership(root,{scopeRoot,week,call,ownPlayers,onOpenPlayer,initialMoves,onOwnRoster}){
 const doc=root.ownerDocument,node=(tag,text)=>{const e=doc.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
 const panel=node('details');panel.className='vs-movement-panel';panel.hidden=true;panel.setAttribute('aria-label','Alliance moves and leader follow-up');
 const heading=node('summary'),title=node('strong','Alliance moves'),check=node('button','Check alliance moves');check.type='button';
 const status=node('span','Checking this week’s alliance moves…'),list=node('div');status.setAttribute('role','status');heading.append(title,status);panel.append(heading,list);root.append(panel);
 const history=node('details'),summary=node('summary','Alliance move history'),reviewed=node('div');
 const historyStatus=node('p');historyStatus.setAttribute('role','status');
 history.className='vs-movement-history';history.append(summary,reviewed,historyStatus);
 const teams=new Map(),checking=new Set();
 const current=team=>panel.isConnected&&teams.get(team.tag)===team;
 const request=(team,extra={})=>call({action:'hub-content-list',kind:'vs-membership',week,alliance:team.tag,server:team.server,...extra});
 let roster,historyMounted=false;
 function paint(){
  const home=teams.get('NvSP');
  if(!panel.isConnected||!home?.loaded)return;
  const next=nvspVsStandings(ownPlayers,week,home.notes);
  if(!roster||roster.length!==next.length||next.some((p,i)=>p!==roster[i])){
   roster=next;
   onOwnRoster?.(roster);
  }
  const included=new Set(roster.map(p=>p.key));
  const byTeam=new Map([...teams].map(([tag,team])=>[tag,new Map(team.notes.map(note=>[note.uid,note]))]));
  for(const cell of scopeRoot.querySelectorAll('[data-vs-move-uid]')){
   const {vsMoveTeam:tag,vsMoveUid:uid,vsMoveDay:day}=cell.dataset;
   const note=byTeam.get(tag)?.get(uid);
   if(note||paintedMoves.has(cell))paintMovementCell(cell,note&&movementForDay(note,day),tag);
  }
  // The score tables still need all notes. Keep reviewed moves editable below them.
  if(!historyMounted){scopeRoot.append(history);historyMounted=true;}
  list.replaceChildren();reviewed.replaceChildren();let pending=0,done=0;
  for(const team of teams.values())for(const note of team.notes){
   const latest=note.events.at(-1);
   if(!latest)continue;
   const pendingReview=needsReview(latest);
   if(pendingReview)pending++;else done++;
   const row=node('div');row.className='vs-movement-item';const identity=node('button',note.name);identity.type='button';identity.onclick=()=>onOpenPlayer?.(team.players.find(p=>String(p.sourceUid||p.uid)===note.uid)||{key:note.key,name:note.name});
   const detail=node('span',movementLabel(latest,team.tag));
   const dated=node('small',dateSource(latest));dated.append(' · ',node('bdi',latest.date));
   detail.append(dated);
   if(team===home&&!included.has(note.key)&&ownPlayers.some(p=>p.key===note.key)){
    detail.append(node('strong','Excluded from this VS week'));
   }
   const review=node('button',pendingReview?'Review move':'Edit move');review.type='button';review.onclick=()=>edit(team,note);row.append(identity,detail,review);(pendingReview?list:reviewed).append(row);
  }
  const failed=[...teams.values()].some(t=>t.error);
  panel.hidden=!pending;
  history.hidden=done===0&&pending>0;
  const controls=pending?panel:history;
  if(check.parentNode!==controls)controls.append(check);
  if(!pending&&failed)history.open=true;
  if(!checking.size){
   const error=failed?'Some live lookups were unavailable. Review known departures and retry the check.':'';
   const count=pending+' move'+(pending===1?' needs':'s need')+' R4 / leader review.';
   status.textContent=pending?[count,error].filter(Boolean).join(' '):'';
   historyStatus.textContent=pending?'':error||(done?'':'No alliance changes found.');
  }
 }
 async function refresh(team,initial){
  if(!current(team)||checking.has(team))return;
  const generation=team.generation;
  checking.add(team);check.disabled=true;
  status.textContent=historyStatus.textContent='Checking player IDs against current LWServers snapshots…';
  try{
   let result=await (initial||request(team));
   if(!current(team)||generation!==team.generation)return;
   if(result.error)throw Error(result.error);
   team.today=result.today;team.notes=result.notes||[];team.error='';team.loaded=true;paint();
   if(result.today<week||result.today>new Date(Date.parse(week+'T00:00:00Z')+6*86400000).toISOString().slice(0,10))return;
   let snapshot=[];
   try{
    const response=await fetch(opponentSnapshotUrl(team.server),{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(15000)});
    if(!response.ok)throw Error();
    snapshot=await response.json();if(!Array.isArray(snapshot))throw Error();
   }catch{team.error='lookup';snapshot=[];}
   if(!current(team)||generation!==team.generation)return;
   const changes=detectAllianceMoves(team.players,snapshot,team.tag,team.server,team.notes);
   if(changes.length){
    result=await request(team,{action:'hub-content-save',operation:'observe',players:changes});
    if(!current(team)||generation!==team.generation)return;
    if(result.error)throw Error(result.error);
    team.notes=result.notes||team.notes;
   }
  }catch(error){team.error=error.message||'lookup';}
  finally{team.loaded=true;checking.delete(team);check.disabled=checking.size>0;paint();}
 }
 function refreshAll(){for(const team of teams.values())void refresh(team);}
 // An opponent arriving during the home check must not restart that check.
 function setTeam(tag,server,players){
  const team={tag,server,players,notes:[],error:'',generation:0};
  teams.set(tag,team);void refresh(team,tag==='NvSP'?initialMoves:null);
 }
 function edit(team,note){
  const latest=note.events.at(-1),dialog=node('dialog');dialog.className='opponent-dialog';dialog.setAttribute('aria-label','Review alliance move');const form=node('form'),h=node('h2',note.name+' · Alliance move');
  const description=node('p',dateSource(latest));description.append(' · ',node('bdi',latest.date));
  if(team.tag==='NvSP')description.append(node('br'),node('strong','Players who left NvSP by Monday are excluded from this VS week if they have no points and have not returned.'));
  const allianceLabel=node('label','Destination alliance'),alliance=node('input');alliance.required=true;alliance.maxLength=40;alliance.value=latest.destination||'';alliance.placeholder='Alliance tag, or Unaffiliated';allianceLabel.append(alliance);
  const serverLabel=node('label','Destination server'),server=node('input');server.type='number';server.min=1;server.max=999999;server.required=true;server.value=latest.destinationServer||team.server;serverLabel.append(server);
  const earlier=note.events.slice(0,-1),verified=earlier.findLast(e=>e.confirmed);
  const end=new Date(Date.parse(week+'T00:00:00Z')+6*86400000).toISOString().slice(0,10);
  const today=team.today||new Date().toISOString().slice(0,10);
  const dateLabel=node('label','First affected game day'),date=node('input');
  date.type='date';date.required=true;date.min=verified?.date||'2020-01-01';date.max=today<end?today:end;
  date.value=latest.date;dateLabel.append(date);
  if(verified){
   const limit=node('p','Earliest possible date');
   limit.append(' · ',node('bdi',verified.date),' · ',node('span',movementLabel(verified,team.tag)));
   dateLabel.append(limit);
  }
  const warning=node('div'),conflicts=node('ul'),consent=node('label'),replace=node('input');
  warning.className='vs-move-conflicts';replace.type='checkbox';
  consent.append(replace,node('span','Replace these unconfirmed observations with this move. The originals stay in the audit history.'));
  warning.append(conflicts,consent);
  date.oninput=()=>{
   const displaced=earlier.filter(e=>!e.confirmed&&date.value>=date.min&&e.date>date.value);
   conflicts.replaceChildren(...displaced.map(e=>{
    const item=node('li',movementLabel(e,team.tag));item.append(' · ',node('bdi',e.date));return item;
   }));
   warning.hidden=!displaced.length;replace.checked=false;replace.required=!warning.hidden;
  };
  date.oninput();
  const feedback=node('p'),save=node('button',needsReview(latest)?'Confirm move':'Save changes'),close=node('button','Close');
  feedback.setAttribute('role','alert');save.className='primary';close.type='button';close.onclick=()=>dialog.close();
  form.append(h,description,allianceLabel,serverLabel,dateLabel,warning,feedback,save,close);
  form.onsubmit=async e=>{
   e.preventDefault();
   if(save.disabled)return;
   save.disabled=true;feedback.textContent='';
   try{
    const player={uid:note.uid,key:note.key,destination:alliance.value.trim(),destinationServer:server.value,date:date.value};
    if(!warning.hidden&&replace.checked)player.replaceSightings=true;
    const result=await request(team,{action:'hub-content-save',operation:'confirm',revision:note.revision,players:[player]});
    if(result.error)throw Error(result.error);
    const saved=result.notes?.find(n=>n.uid===note.uid&&n.key===note.key)?.events.at(-1);
    if(needsReview(saved)||saved.date!==player.date||saved.destination!==player.destination||String(saved.destinationServer)!==player.destinationServer)throw Error('Not saved. Reload the roster if another leader changed this week.');
    team.generation++;team.notes=result.notes;paint();dialog.close();
   }catch(error){feedback.textContent=error.message;}
   finally{save.disabled=false;}
  };
  dialog.append(form);dialog.onclose=()=>dialog.remove();doc.body.append(dialog);dialog.showModal();
 }
 check.onclick=refreshAll;setTeam('NvSP',1616,ownPlayers);
 return{paint,setOpponent(data){for(const key of teams.keys())if(key!=='NvSP'&&key!==data?.opponent?.tag)teams.delete(key);if(data?.opponent)setTeam(data.opponent.tag,data.opponent.server,(data.members||[]).map(p=>({...p,key:p.contactKey,sourceUid:p.uid})));else paint();}};
}
export function markMovementCell(cell,player,team,day){cell.dataset.vsMoveUid=String(player.sourceUid||player.uid||'');cell.dataset.vsMoveTeam=team;cell.dataset.vsMoveDay=day;
 cell.dataset.vsScoreMissing=String(cell.textContent.trim()==='—');
 if(!cell.querySelector('.vs-score-cell-button')){const value=cell.ownerDocument.createElement('span');value.className='vs-score-value';value.textContent=cell.textContent;cell.replaceChildren(value);}
}
const paintedMoves=new WeakMap();
export function paintMovementCell(cell,event,team){
 // Most cells never have a movement. Leave score buttons and focus intact.
 if(!event&&!paintedMoves.has(cell))return;
 if(event){
  const signature=JSON.stringify([team,event]);
  if(paintedMoves.get(cell)===signature)return;
  paintedMoves.set(cell,signature);
 }else paintedMoves.delete(cell);
 for(const old of cell.querySelectorAll('.vs-day-movement'))old.remove();
 const value=cell.querySelector('.vs-score-cell-button, .vs-score-value'),missing=cell.dataset.vsScoreMissing==='true';
 if(missing){value.textContent='—';value.removeAttribute('aria-description');}
 if(!event)return;
 const label=cell.ownerDocument.createElement('small');label.textContent=movementLabel(event,team);label.className='vs-day-movement';label.dataset.review=String(needsReview(event));
 label.title=dateSource(event);
 if(missing){value.replaceChildren(label);value.setAttribute('aria-description',label.textContent);}else cell.append(label);
}

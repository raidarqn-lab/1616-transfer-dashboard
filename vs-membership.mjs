import {opponentSnapshotUrl} from './vs-opponents.mjs?v=roster-photos-2';
const normalized=value=>String(value||'').toLowerCase().replace(/[^a-z0-9]/g,'');
const same=(a,b)=>normalized(a)===normalized(b)||(normalized(b)==='nvsp'&&['novasapphire','nvspnovasapphire'].includes(normalized(a)));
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
  const missing=p.rosterMissing||p.retainedForWeek||(!same(p.alliance,team)&&p.alliance!==undefined)||left&&left.type!=='readmitted';
  if(fresh){const destination=String(row.alliance||'').trim()||'Unaffiliated',destinationServer=String(row.warzone||server);if(!same(destination,team)||destinationServer!==String(server)||previous)return [{uid,key,destination,destinationServer}];return [];}
  // Absence from a partial board alone is not evidence that a member has left.
  return missing?[{uid,key,destination:null,destinationServer:null}]:[];
 });
}
export function mountVsMembership(root,{scopeRoot,week,call,ownPlayers,onOpenPlayer}){
 const doc=root.ownerDocument,node=(tag,text)=>{const e=doc.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
 const panel=node('section');panel.className='vs-movement-panel';panel.setAttribute('aria-label','Alliance moves and leader follow-up');
 const heading=node('div'),title=node('strong','Alliance moves'),check=node('button','Check alliance moves');check.type='button';heading.append(title,check);
 const status=node('p','Checking this week’s alliance moves…'),list=node('div');status.setAttribute('role','status');panel.append(heading,status,list);root.append(panel);
 const teams=new Map();let checking=false,pending=false;
 const request=(team,extra={})=>call({action:'hub-content-list',kind:'vs-membership',week,alliance:team.tag,server:team.server,...extra});
 function paint(){
  for(const cell of scopeRoot.querySelectorAll('[data-vs-move-uid]')){
   const team=teams.get(cell.dataset.vsMoveTeam),note=team?.notes.find(n=>n.uid===cell.dataset.vsMoveUid);
   paintMovementCell(cell,movementForDay(note,cell.dataset.vsMoveDay),team?.tag||cell.dataset.vsMoveTeam);
  }
  list.replaceChildren();let count=0,pending=0;
  for(const team of teams.values())for(const note of team.notes){
   count++;const latest=note.events.at(-1),needsReview=!latest?.confirmed||!latest?.destination;if(needsReview)pending++;
   const row=node('div');row.className='vs-movement-item';const identity=node('button',note.name);identity.type='button';identity.onclick=()=>onOpenPlayer?.(team.players.find(p=>String(p.sourceUid||p.uid)===note.uid)||{key:note.key,name:note.name});
   const detail=node('span',movementLabel(latest,team.tag)+' · '+(latest.confirmed?'From '+latest.date:'First observed '+latest.observedOn+' · confirm move date'));
   const review=node('button',needsReview?'Review move':'Edit move');review.type='button';review.onclick=()=>edit(team,note);row.append(identity,detail,review);list.append(row);
  }
  if(!checking){const failed=[...teams.values()].some(t=>t.error);status.textContent=(pending?pending+' move'+(pending===1?' needs':'s need')+' R4 / leader review. ':count?count+' alliance move'+(count===1?'':'s')+' recorded. ':'No alliance changes found. ')+(failed?'Some live lookups were unavailable. Review known departures and retry the check.':'Players stay in this week’s rosters, matching queue, and totals.');}
 }
 async function refresh(team){
  try{let result=await request(team);if(result.error)throw Error(result.error);team.notes=result.notes||[];team.error='';paint();
   if(result.today<week||result.today>new Date(Date.parse(week+'T00:00:00Z')+6*86400000).toISOString().slice(0,10))return;
   let snapshot=[];try{const response=await fetch(opponentSnapshotUrl(team.server),{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(15000)});if(!response.ok)throw Error();snapshot=await response.json();if(!Array.isArray(snapshot))throw Error();}catch{team.error='lookup';snapshot=[];}
   const changes=detectAllianceMoves(team.players,snapshot,team.tag,team.server,team.notes);
   if(changes.length){result=await request(team,{action:'hub-content-save',operation:'observe',players:changes});if(result.error)throw Error(result.error);team.notes=result.notes||team.notes;}
  }catch(error){team.error=error.message||'lookup';}finally{paint();}
 }
 async function refreshAll(){if(checking){pending=true;return;}checking=true;check.disabled=true;status.textContent='Checking player IDs against current LWServers snapshots…';await Promise.all([...teams.values()].map(refresh));checking=false;check.disabled=false;paint();if(pending){pending=false;refreshAll();}}
 function setTeam(tag,server,players){const existing=teams.get(tag);if(existing){existing.players=players;refreshAll();return;}teams.set(tag,{tag,server,players,notes:[],error:''});refreshAll();}
 function edit(team,note){
  const latest=note.events.at(-1),dialog=node('dialog');dialog.className='opponent-dialog';dialog.setAttribute('aria-label','Review alliance move');const form=node('form'),h=node('h2',note.name+' · Alliance move');
  const description=node('p','Confirm the destination and the first game day outside '+team.tag+', including a move before this week. The note will appear on each affected day. Scores and weekly totals are preserved. If the date is uncertain, close this and keep it flagged.');
  const allianceLabel=node('label','Destination alliance'),alliance=node('input');alliance.required=true;alliance.maxLength=40;alliance.value=latest.destination||'';alliance.placeholder='Alliance tag, or Unaffiliated';allianceLabel.append(alliance);
  const serverLabel=node('label','Destination server'),server=node('input');server.type='number';server.min=1;server.max=999999;server.required=true;server.value=latest.destinationServer||team.server;serverLabel.append(server);
  const dateLabel=node('label','First affected game day'),date=node('input');date.type='date';date.required=true;date.min='2020-01-01';date.max=new Date(Math.min(Date.now(),Date.parse(week+'T00:00:00Z')+6*86400000)).toISOString().slice(0,10);date.value=latest.confirmed?latest.date:'';dateLabel.append(date);
  const feedback=node('p'),save=node('button','Confirm move'),close=node('button','Close');save.className='primary';close.type='button';close.onclick=()=>dialog.close();
  form.append(h,description,allianceLabel,serverLabel,dateLabel,feedback,save,close);form.onsubmit=async e=>{e.preventDefault();save.disabled=true;try{const result=await request(team,{action:'hub-content-save',operation:'confirm',revision:note.revision,players:[{uid:note.uid,key:note.key,destination:alliance.value.trim(),destinationServer:server.value,date:date.value}]});if(result.error)throw Error(result.error);team.notes=result.notes;paint();dialog.close();}catch(error){feedback.textContent=error.message;}finally{save.disabled=false;}};
  dialog.append(form);dialog.onclose=()=>dialog.remove();doc.body.append(dialog);dialog.showModal();
 }
 check.onclick=refreshAll;setTeam('NvSP',1616,ownPlayers);
 return{paint,setOpponent(data){for(const key of teams.keys())if(key!=='NvSP'&&key!==data?.opponent?.tag)teams.delete(key);if(data?.opponent)setTeam(data.opponent.tag,data.opponent.server,(data.members||[]).map(p=>({...p,key:p.contactKey,sourceUid:p.uid})));else paint();}};
}
export function markMovementCell(cell,player,team,day){cell.dataset.vsMoveUid=String(player.sourceUid||player.uid||'');cell.dataset.vsMoveTeam=team;cell.dataset.vsMoveDay=day;
 cell.dataset.vsScoreMissing=String(cell.textContent.trim()==='—');
 if(!cell.querySelector('.vs-score-cell-button')){const value=cell.ownerDocument.createElement('span');value.className='vs-score-value';value.textContent=cell.textContent;cell.replaceChildren(value);}
}
export function paintMovementCell(cell,event,team){
 for(const old of cell.querySelectorAll('.vs-day-movement'))old.remove();
 const value=cell.querySelector('.vs-score-cell-button, .vs-score-value'),missing=cell.dataset.vsScoreMissing==='true';
 if(missing){value.textContent='—';value.removeAttribute('aria-description');}
 if(!event)return;
 const label=cell.ownerDocument.createElement('small');label.textContent=movementLabel(event,team);label.className='vs-day-movement';label.dataset.review=String(!event.confirmed||!event.destination);
 label.title=event.confirmed?'Move date confirmed by leadership':'First observed '+event.observedOn+'; exact move date needs confirmation';
 if(missing){value.replaceChildren(label);value.setAttribute('aria-description',label.textContent);}else cell.append(label);
}

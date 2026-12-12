// The Draft reducer replaces changed player/event objects. Do not send the whole roster or login data.
export function delta(previous,next){
 const change={};
 for(const table of ['players','events']){
  const before=previous[table],after=next[table];
  if(before===after)continue;
  const entries=Object.entries(after).filter(([id,value])=>before[id]!==value);
  for(const id of Object.keys(before))if(!Object.hasOwn(after,id))entries.push([id,null]);
  if(entries.length)change[table]=Object.fromEntries(entries);
 }
 if(previous.settings!==next.settings)change.settings=next.settings;
 const known=new Set(previous.audit.map(a=>a.id));
 const added=next.audit.filter(a=>!known.has(a.id));
 if(added.length)change.audit=added;
 // Only an explicit nickname edit can write to the portal profile.
 for(const entry of added){
  if(entry.action!=='player-nick'||!Object.hasOwn(change.players||{},entry.uid))continue;
  const player=previous.players[entry.uid];
  if(player)(change.nicknameBase??={})[entry.uid]=player.nicknames??(player.nickname?[player.nickname]:[]);
 }
 return change;
}
export function notifications(before,after){
 const messages=[];
 for(const table of ['events','players']){
  for(const id of new Set([...Object.keys(before[table]),...Object.keys(after[table])])){
   const data=after[table][id];
   if(JSON.stringify(data)!==JSON.stringify(before[table][id]))messages.push({table,id,data});
  }
 }
 if(JSON.stringify(before.settings)!==JSON.stringify(after.settings))messages.push({table:'settings',data:after.settings});
 const known=new Set(before.audit.map(a=>a.id));
 for(const entry of [...after.audit].reverse())if(!known.has(entry.id))messages.push({table:'audit',entry});
 return messages;
}

export function polledSnapshot(current,data,revision,rosterRevision,defaults){
 if(!data.players||data.revision<revision)return null;
 if(data.revision===revision){
  if(!Number.isSafeInteger(data.rosterRevision)||data.rosterRevision<=rosterRevision)return null;
  return {...current,players:data.players};
 }
 if(!data.events)return null;
 const {revision:_,rosterRevision:ignored,...next}=data;
 return {...next,settings:{...defaults,...next.settings}};
}

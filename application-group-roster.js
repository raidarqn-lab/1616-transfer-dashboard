const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const key = value => String(value ?? '').normalize('NFKC').trim().toLowerCase();
const list = value => Array.isArray(value) ? value : [];
const active = p => p && !p.deleted && !p.mergedInto;
const hasApplication = p => Boolean(p.rawApplication || p.rawApplications?.length);
const serverOf = value => /^[1-9]\d{0,5}$/.test(String(value)) ? String(value) : '';
function submissions(p) {
 // One current copy per application. Edits supersede earlier lists, including removals.
 const latest = new Map();
 for(const raw of [...list(p.rawApplications),p.rawApplication]) {
  if(raw) latest.set(raw.applicationId || raw,raw);
 }
 return [...latest.values()];
}

function identity(p) {
 const records=submissions(p), directory=new Set(), names=new Map();
 // A reviewed link on a profile takes precedence over an applicant's suggestion.
 if(p.sourceUid) directory.add(String(p.sourceUid));
 function add(value,server) {
  const name=key(value);
  if(!name)return;
  if(!names.has(name)) names.set(name,new Set());
  names.get(name).add(serverOf(server));
 }
 for(const name of [p.name,p.translatedName,...list(p.aliases),...list(p.previousGameNames).map(n=>n?.name)]) add(name,p.server);
 for(const raw of records){
  if(!p.sourceUid&&raw.directoryMatch) directory.add(String(raw.directoryMatch));
  add(raw.username,raw.currentServer);
 }
 return {directory,names};
}

function evidence(member, candidate) {
 if(member.directoryMatch && candidate.directory.size)
  return candidate.directory.has(String(member.directoryMatch)) ? 'directory' : '';
 const servers=candidate.names.get(key(member.name));
 if(!servers)return '';
 const server=serverOf(member.server);
 if(!server||servers.has('')&&!servers.has(server))return 'name';
 return servers.has(server)?'server':'';
}

// The transfer desk already receives all applications, even with deferred contacts.
// Index submitted group lists once, without changing a player, allocating a seat,
// or sending information about a second application to the person who listed it.
export function indexGroupMentions(players) {
 const byDirectory=new Map(), byName=new Map();
 const add=(map,id,row)=>{
  if(!map.has(id))map.set(id,[]);
  map.get(id).push(row);
 };
 for(const source of players) {
  if(!active(source)||!hasApplication(source))continue;
  for(const raw of submissions(source)){
   if(raw.transferWithGroup&&raw.transferWithGroup!=='yes'||!Array.isArray(raw.groupMembers))continue;
   for(const member of raw.groupMembers){
    if(!key(member?.name))continue;
    const row={source,member,group:raw.transferGroupName};
    if(member.directoryMatch)add(byDirectory,String(member.directoryMatch),row);
    add(byName,key(member.name),row);
   }
  }
 }
 return p=>{
  if(!active(p)||!hasApplication(p))return [];
  const candidate=identity(p), results=new Map();
  const visit=({source,member,group})=>{
   const id=String(source.id);
   if(id===String(p.id))return;
   const basis=evidence(member,candidate);
   const prior=results.get(id)?.basis;
   if(!basis||prior==='directory'||prior==='server'&&basis==='name')return;
   results.set(id,{source,member,group,basis});
  };
  for(const id of candidate.directory) byDirectory.get(id)?.forEach(visit);
  for(const name of candidate.names.keys()) byName.get(name)?.forEach(visit);
  return [...results.values()];
 };
}

export function applicationCandidates(p,players,findMatches) {
 const suggestion=p.rawApplication?.directoryMatch;
 if(suggestion){
  const exact=players.filter(other=>active(other)&&other.id!==p.id&&String(other.sourceUid)===String(suggestion));
  if(exact.length)return exact.map(other=>({p:other,reason:'Directory match'}));
 }
 return findMatches({name:p.name,server:p.server,alliance:p.alliance})
  .filter(x=>active(x.p)&&x.p.id!==p.id&&x.p.sourceUid).slice(0,5);
}

// A name by itself can prompt review, but never picks a profile. For submitted
// names prefer a separate application to a plain, unreviewed directory contact.
export function applicationGroupRows(members, parent, players, submitted) {
 // A large directory may be resident after a separate review. Select relevant
 // contacts once before comparing names, rather than scanning it for each row.
 const contacts=new Set(members.map(m=>String(m.directoryMatch||'')).filter(Boolean));
 const group=key(parent.group);
 const candidates=[], byId=new Map();
 for(const p of players){
  if(!active(p))continue;
  if(!submitted){byId.set(String(p.id),p);continue;}
  if(String(p.id)===String(parent.id))continue;
  if(hasApplication(p)||contacts.has(String(p.sourceUid))||group&&key(p.group)===group)
   candidates.push({p,id:identity(p)});
 }
 return members.map(member=>{
  let matches;
  if(!submitted){
   const player=byId.get(String(member.id));
   matches=player?[player]:[];
  }else{
   const byDirectory=[],byServer=[];
   for(const {p,id} of candidates){
    const basis=evidence(member,id);
    if(basis==='directory')byDirectory.push(p);
    if(basis==='server'&&(hasApplication(p)||!member.directoryMatch&&group&&key(p.group)===group))byServer.push(p);
   }
   const best=byDirectory.length?byDirectory:byServer;
   const applications=best.filter(hasApplication);
   matches=applications.length?applications:best;
  }
  return {member,player:matches.length===1?matches[0]:null,review:submitted,matchState:matches.length>1?'ambiguous':matches.length===1?'linked':'missing'};
 });
}

export function submittedGroupCount(raw,named) {
 if(raw?.transferWithGroup!=='yes'||!/^\d{1,3}$/.test(String(raw.expectedAdditionalPlayers)))return '';
 const total=Number(raw.expectedAdditionalPlayers);
 if(total<named)return '';
 return '<bdi>'+named+' / '+total+'</bdi> <span>named</span>';
}

export function applicationSubmission(raw) {
 const {directoryMatch,groupMembers,...fields}=raw;
 if(Array.isArray(groupMembers))fields.groupMembers=groupMembers.map(({name,alliance,server})=>({name,alliance,server}));
 return fields;
}

export function applicationContext(p,mentions,links=true) {
 const handles=[...new Set(submissions(p).map(raw=>String(raw.discordHandle||'').trim()).filter(Boolean))];
 if(!mentions.length&&!handles.length)return '';
 const names=mentions.map(({source,group,basis,member})=>{
  const label='<bdi translate="no">'+escape(source.name)+'</bdi>';
  const link=links?'<button type="button" data-group-source="'+escape(source.id)+'">'+label+' <span aria-hidden="true">↗</span></button>':label;
  const reason={directory:'Directory match',server:'Name and server',name:'Name only'}[basis];
  return '<li><span>Listed by</span> '+link+(group?' · <bdi translate="no">'+escape(group)+'</bdi>':'')+
   '<span class="group-match-basis"><span>'+reason+'</span> · <bdi translate="no">'+escape(member.name)+'</bdi></span></li>';
 }).join('');
 return '<div class="application-context">'+(names?'<strong>Possible group match</strong><ul>'+names+'</ul>':'')+
  (handles.length?'<div data-application-discord>Discord '+handles.map(h=>'<bdi translate="no">'+escape(h)+'</bdi>').join(' · ')+'</div>':'')+'</div>';
}

export function groupMemberStat(value, locale = 'en') {
 if(value == null || String(value).trim() === '' || !Number.isFinite(Number(value)) || Number(value) < 0) return '—';
 return Number(value).toLocaleString(locale);
}

export function applicationGroupTable(rows, locale = 'en') {
 if(!rows.length) return '<p>No group members listed.</p>';
 return '<div class="application-group-table-wrap"><table class="application-group-table"><thead><tr><th scope="col">Player</th><th scope="col">HQ</th><th scope="col">Prof. level</th><th scope="col">Kills</th></tr></thead><tbody>'+rows.map(({member,player,matchState,review}) => '<tr><td>'+(player?'<button type="button" class="group-player-link" data-group-player="'+escape(player.id)+'" aria-label="Open player profile: '+escape(player.name)+'"><span translate="no" dir="auto">'+escape(member.name)+'</span><span aria-hidden="true"> ↗</span></button>'+(member.name!==player.name?'<small class="group-current-name">Current name: <span translate="no" dir="auto">'+escape(player.name)+'</span></small>':'')+(review?'<small class="group-match-note">Review match</small>':''):'<span translate="no" dir="auto">'+escape(member.name)+'</span><small class="group-match-note">'+(matchState==='ambiguous'?'Multiple matching records':'No linked player record')+'</small>')+'</td><td>'+groupMemberStat(player?.hqLevel,locale)+'</td><td>'+groupMemberStat(player?.profession,locale)+'</td><td>'+groupMemberStat(player?.kills,locale)+'</td></tr>').join('')+'</tbody></table><p class="group-stats-hint">Saved player details · — means not recorded.</p></div>';
}

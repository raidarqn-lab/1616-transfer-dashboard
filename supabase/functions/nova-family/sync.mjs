import {deliverGameInfo} from './game-info.mjs';
import {guild,welcome,snowflake} from './intake.mjs';
import {roles,leadership,officerPlayer,plan,manualChange,teams,approvedPlan,followsLinks,quitPlan} from '../../../discord-policy.mjs';

// Kick, ban, Administrator, Manage Channels/Guild/Roles/Webhooks, Moderate Members.
const dangerous=2n|4n|8n|16n|32n|268435456n|536870912n|(1n<<40n);
const unsafe=r=>(BigInt(r.permissions)&dangerous)!==0n;
const path='/guilds/'+guild;
// Discord provides hashes on the guild member and global user. Only a
// relative path is passed through the private scan. Never accept remote URLs.
export function memberAvatarPath(m){
 const u=m.user,hash=s=>typeof s==='string'&&/^(a_)?[a-f0-9]{32}$/.test(s);
 if(!snowflake(u?.id))return null;
 if(hash(m.avatar))return 'guilds/'+guild+'/users/'+u.id+'/avatars/'+m.avatar+'.png';
 if(hash(u.avatar))return 'avatars/'+u.id+'/'+u.avatar+'.png';
 const index=/^[0-9]{4}$/.test(u.discriminator)&&Number(u.discriminator)?
  Number(u.discriminator)%5:Number((BigInt(u.id)>>22n)%6n);
 return 'embed/avatars/'+index+'.png';
}

// Only publish a complete, ascending snapshot. Omit reasons and messages.
async function readBans(api){
 const result=[],seen=new Set();
 let after='0';
 for(let page=0;page<10;page++){
  const rows=await api(path+'/bans?limit=1000&after='+after);
  if(!Array.isArray(rows)||rows.length>1000)return null;
  for(const {user:u} of rows){
   if(!snowflake(u?.id)||!u.username||seen.has(u.id)||BigInt(u.id)<=BigInt(after))return null;
   seen.add(u.id);result.push({id:u.id,username:u.username,display:u.global_name||u.username});
  }
  if(rows.length<1000)return result;
  after=rows.at(-1).user.id;
 }
 return null;
}
// Include @everyone, aggregate role overwrites, then the member overwrite.
function channelPermissions(room,catalog,roles,member){
 const held=[guild,...roles];
 let bits=catalog.filter(r=>held.includes(r.id)).reduce((p,r)=>p|BigInt(r.permissions),0n);
 for(const group of [[guild],roles,[member]]){
  let allow=0n,deny=0n;
  for(const o of room.permission_overwrites||[]){
   if(!group.includes(o.id))continue;
   allow|=BigInt(o.allow);deny|=BigInt(o.deny);
  }
  bits=(bits&~deny)|allow;
 }
 return bits;
}
export async function welcomeHealth(api,{room,key,endpoint},catalog,bot){
 try{
  const app=await api('/applications/@me');
  if(app.id!==bot.user.id||app.verify_key!==key)return 'identity';
  if(!app.interactions_endpoint_url)return 'unset';
  if(app.interactions_endpoint_url.replace(/\/$/,'')!==endpoint)return 'endpoint';
  if(room.guild_id!==guild||![0,5].includes(room.type))return 'channel';
  const view=1024n,send=2048n;
  if((channelPermissions(room,catalog,bot.roles,bot.user.id)&(view|send))!==(view|send))return 'permissions';
  return (channelPermissions(room,catalog,[],null)&view)?'ready':'visibility';
 }catch{return 'unknown'}
}
export async function scan({api,rpc,app,channel,ids={},writable=false,approvedCapable=false,inspect},readOnly=false){
 const started=new Date().toISOString();
 const server=await api(path),catalog=await api(path+'/roles'),bot=await api(path+'/members/'+app);
 if(server.id!==guild||bot.user.id!==app||!bot.user.bot)throw Error('Wrong server or bot');
 const byId=new Map(catalog.map(r=>[r.id,r])),position=m=>Math.max(0,...m.roles.map(id=>byId.get(id)?.position??Infinity));
 const ceiling=position(bot);
 if(!Number.isFinite(ceiling)||bot.roles.some(id=>BigInt(byId.get(id).permissions)&8n))throw Error('Check bot hierarchy');
 const canManageRoles=bot.roles.some(id=>(BigInt(byId.get(id).permissions)&268435456n)!==0n);
 const canKick=bot.roles.some(id=>(BigInt(byId.get(id).permissions)&2n)!==0n);
 const canBan=bot.roles.some(id=>(BigInt(byId.get(id).permissions)&4n)!==0n);
 const extra=['Nova Friends','Transfer Applicant','Tank Squad','Air Squad','Missile Squad','Prospector','Archivist'];
 const mapped=[...roles,...extra.filter(name=>Object.hasOwn(ids,name))];
 const officers=['R4s',...Object.values(leadership)];
 const reachable=r=>!unsafe(r)&&r.position<ceiling;
 const staffAbove=catalog.filter(r=>['Admin','Leader'].includes(r.name)).every(r=>r.position>ceiling);
 const safe=staffAbove&&mapped.every(name=>{
  const r=byId.get(ids[name]);
  return snowflake(ids[name])&&r?.name===name&&!r.managed&&catalog.filter(x=>x.name===name).length===1
   &&(name!=='WaE2'||r.permissions==='0')&&(officers.includes(name)||reachable(r));
 });
 // Treat leadership as a unit. A read-only officer role holds promotions,
 // demotions, manual exceptions and nicknames for officers, not ordinary members.
 const leadersReady=safe&&officers.every(name=>reachable(byId.get(ids[name])));
 // The pinned Nova Family R4s role includes moderation. Changes to its
 // permissions or hierarchy require a new review before automatic grants.
 const officerSync=safe&&canManageRoles&&officers.every(name=>{
  const role=byId.get(ids[name]);
  return role.position<ceiling&&role.permissions===(name==='R4s'?'8864262205734855':'0');
 });
 const enabled=safe?mapped.filter(name=>leadersReady||!officers.includes(name)):[];
 const people=new Map(),botCounts=new Map();
 let after='0';
 for(;;){
  const page=await api(path+'/members?limit=1000&after='+after);
  if(!Array.isArray(page))throw Error('Incomplete roster');
  for(const m of page){
   if(m.user?.bot){
    for(const id of m.roles)botCounts.set(id,(botCounts.get(id)||0)+1);
    continue;
   }
   if(!snowflake(m.user?.id)||!m.joined_at||people.has(m.user.id))throw Error('Invalid member');
   const held=m.roles.map(id=>byId.get(id));
   // Only the pinned R4 roles may account for this exception. A second
   // privileged role, Administrator, staff or an unreachable user blocks it.
   const officer=held.some(r=>r&&officers.includes(r.name));
   const staff=m.user.id===server.owner_id||position(m)>=ceiling||
    held.some(r=>!r||['Bots','Admin','Leader','Moderator'].includes(r.name));
   const nickname_only=safe&&officer&&!staff&&held.every(r=>!unsafe(r)||
    (r.name==='R4s'&&ids[r.name]===r.id&&(BigInt(r.permissions)&dangerous&~(2n|4n|268435456n|(1n<<40n)))===0n));
   people.set(m.user.id,{id:m.user.id,username:m.user.username,display:m.nick||m.user.global_name||m.user.username,
    avatar:memberAvatarPath(m),nickname:m.nick||null,global_name:m.user.global_name||null,joined_at:m.joined_at,roles:held.map(r=>r?.name||'Unknown').sort(),
    // Roles are bounded by the target role's position. Nicknames also
    // require the person's highest role to be below the bot.
    role_ids:[...m.roles].sort(),reachable:canManageRoles,
    nickname_only,protected:staff||officer||held.some(r=>unsafe(r))});
  }
  if(page.length<1000)break;
  after=page.at(-1).user.id;
 }
 // A permissions or pagination failure must not erase known bans or interrupt roles.
 const bans=canBan?await readBans(api).catch(()=>null):null;
 const welcomeStatus=inspect&&!readOnly?await welcomeHealth(api,inspect,catalog,bot):undefined;
 const snapshot=await rpc('scan',{welcomeStatus,writable,approvedCapable,canKick,canBan,bans,bansComplete:Array.isArray(bans),members:[...people.values()],started,catalog:catalog.filter(r=>r.id!==guild)
  .map(r=>({id:r.id,name:r.name,count:[...people.values()].filter(m=>m.roles.includes(r.name)).length,
   managed:enabled.includes(r.name),privileged:unsafe(r),aboveBot:r.position>=ceiling,
   permissions:r.permissions,integration:!!r.managed,ownerAssignable:canManageRoles&&!r.managed&&r.position<ceiling,
   botCount:botCounts.get(r.id)||0,accessBot:bot.roles.includes(r.id),position:r.position}))});
 if(!snapshot.ok)throw Error('Roster unavailable');
 if(readOnly)return {snapshot,people,byId,enabled,safe,leadersReady,canManageRoles,ceiling,canKick,canBan,bans};
 const restricted=snapshot.approvedOnly===true;
 if(restricted?!approvedCapable:!writable)return;
 const ordinary=['Member',...Object.values(teams)];
 const {accounts,players,settings,revision:config,nvspRoleIds}=snapshot;
 // Approved NvSP squad/profession roles are independent of membership
 // automation and cannot expand the permissions of a protected staff link.
 const categories=['Tank Squad','Air Squad','Missile Squad','Mixed Squad','Engineer','War Leader'];
 const categoriesReady=restricted&&settings.sync&&canManageRoles&&staffAbove&&nvspRoleIds&&
  Object.keys(nvspRoleIds).length===categories.length&&categories.every(name=>{
   const id=nvspRoleIds[name],role=byId.get(id);
   return snowflake(id)&&role?.name===name&&role.permissions==='0'&&!role.managed&&role.position<ceiling
    &&catalog.filter(r=>r.name===name).length===1;
  });
 // A single category update can use multiple Discord role requests.
 // Bound those requests as well as the number of members in a pass.
 let budget=6,categoryWrites=8,refresh=false;
 for(const a of accounts){
  if(budget<=0)break;
  const live=people.get(a.id);
  if(!live||Date.parse(live.joined_at)!==Date.parse(a.joined_at))continue;
  const player=players.find(p=>p.key===a.player_key);
  const combined=restricted&&followsLinks(a,player);
  const auth={id:a.id,config,revision:a.revision,version:player?.version,player:a.player_key,...(combined?{alts:a.alts}:{})};
  async function run(kind,change,fn){
   if(!(await rpc('claim',{...auth,kind,change,...(kind==='nvsp'?{nvspRoleIds}:{})})).ok)return;
   budget--;
   let managed;
   try{managed=await fn()}
   catch(err){
    await rpc('result',{...auth,change,result:kind+' failed'});
    if(err.status===429)throw err;
    return;
   }
   await rpc('result',{...auth,managed,change,result:kind+' sent'});
  }
  const category=a.nvsp?.change;
  if(categoriesReady&&a.reachable&&category&&category.nick===null&&
    Array.isArray(category.add)&&Array.isArray(category.remove)&&
    (category.add.length||category.remove.length)&&
    category.add.every(n=>categories.includes(n)&&!live.role_ids.includes(nvspRoleIds[n]))&&
    category.remove.every(n=>categories.includes(n)&&live.role_ids.includes(nvspRoleIds[n]))){
   const cost=category.add.length+category.remove.length;
   if(cost>categoryWrites)continue;
   categoryWrites-=cost;
   await run('nvsp',category,()=>applyChange(category,nvspRoleIds));
   // Do not reuse the member snapshot for another change in this pass.
   continue;
  }
  if(a.quit_game){
   if(!a.quit_guest||!settings.sync||!safe||!canManageRoles||!a.reachable)continue;
   const change=quitPlan(a);
   if(!change.add.length&&!change.remove.length)continue;
   if(change.remove.some(name=>officers.includes(name))&&!officerSync)continue;
   if(change.remove.some(name=>!live.role_ids.includes(ids[name])))continue;
   await run('quit_guest',change,()=>applyChange(change));
   continue;
  }
  if(a.profile_only||(a.protected||live.protected)&&!(restricted&&a.nickname_only&&live.nickname_only&&(a.owner_link||a.follow_rank)))continue;
  // A prompt never authorizes a role or nickname. The private claim
  // checks the activation time and atomically consumes this arrival.
  if(settings.welcome===true&&a.newcomer&&!a.prompted&&a.state==='unmatched'&&!a.player_key&&
    !a.protected&&!live.protected&&!Object.keys(a.manual||{}).length&&snowflake(channel)){
   await run('welcome',{channel},async()=>{
    await api('/channels/'+channel+'/messages','POST',{...welcome(a.id),nonce:a.id,enforce_nonce:true});
   });
  }
  if(restricted&&(a.state!=='approved'||!a.player_key||!player?.version||player.departed||
    (!player.contactOnly&&(player.server!=='1616'||!Object.hasOwn(teams,player.alliance)))))continue;
  if(!settings.sync||!safe||budget<=0)continue;
  const namesOnly=restricted&&!combined&&(live.nickname_only||player.contactOnly||officerPlayer(player));
  const allowedRoles=combined&&officerSync?[...ordinary,...officers,'Guest']:enabled;
  if(!namesOnly&&Object.keys(a.manual||{}).some(name=>!allowedRoles.includes(name)))continue;
  const change=restricted?approvedPlan(a,player,settings):plan(a,player,settings);
  if(namesOnly&&(!a.owner_link||!change.nick||change.add.length||change.remove.length))continue;
  if(combined&&(!officerSync&&(change.add.length||change.remove.length)))continue;
  if(restricted&&!combined&&(change.add.some(name=>!ordinary.includes(name))||
    change.remove.some(name=>name!=='Guest'&&!ordinary.includes(name))))continue;
  if(!restricted&&!leadersReady&&officerPlayer(player))continue;
  if([...change.add,...change.remove].some(name=>!allowedRoles.includes(name)))continue;
  if(!change.add.length&&!change.remove.length&&!change.nick)continue;
  await run(combined?'linked':'sync',change,()=>applyChange(change));
  async function applyChange(change,roleMap=ids){
   const member=path+'/members/'+a.id;
   const current=await api(member);
   if(current.user.bot||current.user.id!==a.id||Date.parse(current.joined_at)!==Date.parse(a.joined_at)||
     (change.nick&&(current.nick||null)!==live.nickname)||
     JSON.stringify([...current.roles].sort())!==JSON.stringify(live.role_ids))throw Error('Member changed');
   refresh=restricted||a.quit_game;
   if(change.nick)await api(member,'PATCH',{nick:change.nick});
   for(const name of change.remove)await api(member+'/roles/'+roleMap[name],'DELETE');
   for(const name of change.add)await api(member+'/roles/'+roleMap[name],'PUT');
   if(change.add.includes('R4s'))return true;
   if(change.remove.includes('R4s'))return false;
  }
 }
 if(snapshot.infoPending&&settings.sync&&approvedCapable&&budget>0){
  try{await deliverGameInfo({api,rpc},snapshot,people)}catch{/* Never retry an ambiguous delivery. */}
 }
 if(refresh)await scan({api,rpc,app,channel,ids,writable,approvedCapable},true);
}

// The Hub owner confirmed one operation. A new scan checks Discord hierarchy,
// membership and roles without invoking welcome prompts or scheduled sync.
export async function cleanup(deps,job,allowManual){
 const {api,rpc,ids}=deps;
 const finish=outcome=>rpc('finish',{job:job.job,outcome});
 let started=false;
 try{
  const {snapshot,people,byId,enabled,safe,leadersReady,canManageRoles,ceiling,canKick,canBan,bans}=await scan(deps,true);
  if(job.command==='rescan')return finish('done');
  const a=snapshot.accounts.find(a=>a.id===job.id),live=people.get(job.id);
  if(!allowManual||!live||!a||a.revision!==job.revision||
    snapshot.revision!==job.config||Date.parse(a.joined_at)!==Date.parse(live.joined_at))return finish('stale');
  if(job.command==='kick'||job.command==='ban'){
   const kick=job.command==='kick';
   if(kick?!canKick:!canBan||!bans||bans.some(b=>b.id===live.id))return finish('stale');
   if(live.protected||a.protected||!a.reachable||job.change?.confirmed!==true||
     job.change.id!==live.id||job.change.username!==live.username)return finish('stale');
   const route=path+'/members/'+live.id,current=await api(route);
   if(current.user.bot||current.user.id!==live.id||current.user.username!==live.username||
     Date.parse(current.joined_at)!==Date.parse(live.joined_at)||
     JSON.stringify([...current.roles].sort())!==JSON.stringify(live.role_ids)||
     !(await rpc('authorize',{job:job.job})).ok)return finish('stale');
   started=true;
   if(kick)await api(route,'DELETE');
   else await api(path+'/bans/'+live.id,'PUT',{delete_message_seconds:0});
   const after=await scan(deps,true);
   return finish(!after.people.has(live.id)&&(kick||after.bans?.some(b=>b.id===live.id))?'done':'unconfirmed');
  }
  if(job.command==='set_role'){
   const {roleId,name,permissions,grant,confirmed}=job.change;
   const role=byId.get(roleId);
   const link=snapshot.players.find(p=>p.key===a.player_key);
   const followsRoster=!a.quit_game&&a.state==='approved'&&!live.protected&&link&&!link.contactOnly&&!link.departed&&!officerPlayer(link);
   if(!canManageRoles||!live.reachable||!a.reachable||!role||!snowflake(roleId)||roleId===guild||
    role.managed||role.position>=ceiling||role.name!==name||role.permissions!==permissions||(a.quit_guest&&roles.includes(name))||
    (unsafe(role)&&confirmed!==true)||(followsRoster&&enabled.includes(name))||
    typeof grant!=='boolean'||live.role_ids.includes(roleId)===grant)return finish('stale');
   const route=path+'/members/'+a.id,current=await api(route);
   if(current.user.bot||current.user.id!==a.id||Date.parse(current.joined_at)!==Date.parse(live.joined_at)||
     JSON.stringify([...current.roles].sort())!==JSON.stringify(live.role_ids)||
     !(await rpc('authorize',{job:job.job})).ok)return finish('stale');
   started=true;
   await api(route+'/roles/'+roleId,grant?'PUT':'DELETE');
   const updated=(await scan(deps,true)).people.get(job.id);
   return finish(updated&&updated.joined_at===live.joined_at&&updated.role_ids.includes(roleId)===grant?'done':'unconfirmed');
  }
  if(!safe||live.protected||a.protected||job.command==='apply'&&a.follow_links)return finish('stale');
  const player=snapshot.players.find(p=>p.key===a.player_key);
  if((player?.version??null)!==job.version||(!leadersReady&&officerPlayer(player)))return finish('stale');
  const change=manualChange(job.command,a,player,snapshot.settings);
  if(!change||!job.change||change.nick!==job.change.nick||['add','remove'].some(k=>
    JSON.stringify(change[k])!==JSON.stringify(job.change[k])||change[k].some(name=>!enabled.includes(name))))return finish('stale');
  const member=path+'/members/'+a.id,current=await api(member);
  if(current.user.bot||current.user.id!==a.id||(current.nick||null)!==live.nickname||
    Date.parse(current.joined_at)!==Date.parse(live.joined_at)||
    JSON.stringify(current.roles.map(id=>byId.get(id)?.name).sort())!==JSON.stringify(live.roles)||
    !(await rpc('authorize',{job:job.job})).ok)return finish('stale');
  started=true;
  if(job.command==='apply'){
   for(const name of change.remove)await api(member+'/roles/'+ids[name],'DELETE');
   for(const name of change.add)await api(member+'/roles/'+ids[name],'PUT');
  }else await api(member,'PATCH',{nick:change.nick});
  const after=(await scan(deps,true)).people.get(job.id);
  const verified=after&&after.joined_at===live.joined_at&&(job.command==='apply'?
   change.add.every(name=>after.roles.includes(name))&&change.remove.every(name=>!after.roles.includes(name)):
   after.nickname===change.nick);
  return finish(verified?'done':'unconfirmed');
 }catch{
  if(started)try{await scan(deps,true)}catch{/* A rescan is offered in the Hub. */}
  return finish(started?'unconfirmed':'failed');
 }
}

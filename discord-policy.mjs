// Shared by the owner preview and the scheduled bot. Never infer permission from a name.
export const teams={NvSP:'Nova Sapphire',WaE:'WaE Alliance',BaDa:'BaDa',WaE2:'WaE2'};
export const leadership={NvSP:'R4 Sapphire',WaE:'R4 WaE',BaDa:'R4 BaDa'};
export const roles=['Member',...Object.values(teams),'R4s',...Object.values(leadership),'Guest'];
// The owner may pause automatic changes instead. Never apply the saved
// active-player grants or combine alt roles while the person is away.
export function quitPlan(account){
 const held=account.roles||[];
 if(!account.quit_guest||account.state==='left')return {add:[],remove:[],nick:null};
 return {add:held.includes('Guest')?[]:['Guest'],remove:held.filter(r=>r!=='Guest'&&roles.includes(r)),nick:null};
}
// A Discord submission must not replace the game language of an active NvSP player.
export const canSaveDiscordLanguage=p=>!!p&&!p.contactOnly&&(String(p.server)!=='1616'||
 !['nvsp','novasapphire','nvspnovasapphire'].includes(String(p.alliance||'').toLowerCase().replace(/[^a-z0-9]/g,'')));
export const languages={en:'English',es:'Español',pt:'Português',fr:'Français',de:'Deutsch',ar:'العربية',vi:'Tiếng Việt',id:'Bahasa Indonesia',ko:'한국어','zh-CN':'简体中文','zh-TW':'繁體中文',pl:'Polski'};
// WaE2 contributes membership at every rank. Only alliances with a
// dedicated officer role can contribute the shared moderation role.
export const officerPlayer=p=>Object.hasOwn(leadership,p?.alliance)&&['R4','R5'].includes(p?.rank);
export function defaults(player){
 if(!player||player.server!=='1616'||!Object.hasOwn(teams,player.alliance))return [];
 const list=['Member',teams[player.alliance]];
 if(officerPlayer(player))list.push('R4s',leadership[player.alliance]);
 return list;
}
function baseline(account,player,settings){
 const held=account.roles||[], skipped=note=>({add:[],remove:[],nick:null,note});
 if(account.protected)return skipped('Protected account');
 if(account.state==='guest'||(settings.guest&&account.newcomer&&['unmatched','pending'].includes(account.state))){
  if(held.some(r=>r!=='Guest')&&account.state!=='guest')return skipped('Existing access needs review');
  return {add:held.includes('Guest')?[]:['Guest'],remove:account.state==='guest'?held.filter(r=>roles.includes(r)&&r!=='Guest'):[],nick:null};
 }
 if(account.state!=='approved')return skipped('Awaiting a decision');
 if(player?.departed&&player.key===account.player_key)
  return {add:held.includes('Guest')?[]:['Guest'],remove:held.filter(r=>roles.includes(r)&&r!=='Guest'),nick:null,note:'Transfer recorded outside the synced alliances'};
 if(!player||account.player_key!==player.key||!defaults(player).length)return skipped('Review membership before changing access');
 const desired=new Set(defaults(player));
 // A missing trusted rank cannot establish a promotion or demotion.
 const rankKnown=!Object.hasOwn(leadership,player.alliance)||/^R[1-5]$/.test(player.rank);
 const managed=rankKnown?roles:roles.filter(r=>r!=='R4s'&&r!==leadership[player.alliance]);
 const name=player.name,rename=settings.nicknames&&account.rename&&name!==(Object.hasOwn(account,'nickname')?account.nickname:account.display);
 return {add:[...desired].filter(r=>!held.includes(r)),remove:held.filter(r=>managed.includes(r)&&!desired.has(r)),
  nick:rename&&validName(name)?name:null,note:!rankKnown?'Leadership needs a verified Hub rank. Check the rank before changing officer access.':rename&&!validName(name)?'Check nickname length or characters':null};
}
const validName=n=>n.length>0&&[...n].length<=32&&!/[\x00-\x1f\x7f]/.test(n);
export const clean=s=>String(s||'').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
// Extra profile tags and numeric handle suffixes are clues only. Keep original
// digits for exact comparisons (a number in a player name can be significant).
function variants(value){
 const base=String(value||'').normalize('NFKC').replace(/^[\s\p{So}]*(?:\[[^\]]{1,8}\]|\([^)]{1,8}\)|(?:nvsp|wae2?|bada|nova|1616)\b)[\s|:_-]*/iu,'');
 return [clean(base),clean(base.replace(/[\s._#-]*\d{2,5}$/u,''))].filter(x=>x.length>=3);
}
function near(a,b){
 if(Math.min(a.length,b.length)<5||Math.abs(a.length-b.length)>1)return false;
 if(a.length<b.length)[a,b]=[b,a];
 let i=0;
 while(i<b.length&&a[i]===b[i])i++;
 if(a.length!==b.length)return a.slice(i+1)===b.slice(i);
 return a.slice(i+1)===b.slice(i+1)||(a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2));
}
export function suggestions(account,players){
 const values=[account.ign,account.username,account.display,account.global_name];
 const terms=values.map(clean).filter(Boolean),extra=[...new Set(values.flatMap(variants))];
 return players.flatMap(p=>{
  const exactId=account.game_id&&account.game_id===p.uid;
  const handle=p.handle&&p.handle.replace(/^@/,'').toLowerCase()===account.username?.toLowerCase();
  const name=clean(p.name),alias=(p.aliases||[]).some(a=>terms.includes(clean(a))||extra.includes(clean(a)));
  const reason=exactId?'Player ID':handle?'Passport handle':terms.includes(name)?'Name':alias?'Alias':
   extra.includes(name)?'Profile tag':extra.some(x=>near(x,name))?'Similar spelling':'';
  return reason?[{...p,reason,score:exactId?4:handle?3:reason==='Name'?2:reason==='Similar spelling'?0:1}]:[];
 }).sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name));
}

// A single confirmed action has a smaller scope than scheduled synchronization.
export function manualChange(kind,a,p,settings){
 if(!a||a.protected||a.state==='left')return null;
 if(a.quit_game&&kind==='apply')return null;
 if(kind==='rename'){
  const nick=p?.name;
  if(a.state!=='approved'||!nick||p.key!==a.player_key||!defaults(p).length||!validName(nick)||nick===a.display)return null;
  return {add:[],remove:[],nick};
 }
 if(kind==='clear_nick'&&a.nickname)return {add:[],remove:[],nick:null};
 if(kind!=='apply')return null;
 if(a.state==='approved'&&(!p||p.key!==a.player_key))return null;
 const {add,remove,conflict}=plan(a,p,{...settings,nicknames:false,guest:false});
 if(conflict||!(add.length||remove.length))return null;
 return {add:[...add].sort(),remove:[...remove].sort(),nick:null};
}

export function plan(account,player,settings){
 if(account.quit_game)return quitPlan(account);
 const next=baseline(account,player,settings);
 if(account.protected||account.state==='left')return next;
 for(const [name,rule] of Object.entries(account.manual||{})){
  next.add=next.add.filter(r=>r!==name);next.remove=next.remove.filter(r=>r!==name);
  if(rule==='grant'&&!account.roles.includes(name))next.add.push(name);
  if(rule==='deny'&&account.roles.includes(name))next.remove.push(name);
 }
 const after=new Set([...account.roles.filter(r=>!next.remove.includes(r)),...next.add]);
 if(after.has('Guest')&&roles.some(r=>r!=='Guest'&&after.has(r)))
  return {add:[],remove:[],nick:null,note:'Resolve the Guest and membership role conflict before syncing.',conflict:true};
 return next;
}

// The primary supplies the nickname. Each verified current roster row
// contributes its own roles. Never infer an officer role from a Discord tag.
export function followsLinks(a,p){
 return !a.quit_game&&a.state==='approved'&&!a.profile_only&&(a.owner_link||a.follow_rank)&&Array.isArray(a.alts)&&p?.key===a.player_key&&!p.departed&&
  (a.follow_links||(!p.contactOnly&&(a.nickname_only||officerPlayer(p))));
}
export function linkedPlan(a,p,settings){
 const wanted=new Set(),preserve=new Set(),held=a.roles||[];
 for(const member of [p,...a.alts]){
  if(member.unavailable||member.contactOnly)continue;
  const grants=defaults(member);
  for(const name of grants)wanted.add(name);
  if(grants.length&&Object.hasOwn(leadership,member.alliance)&&!/^R[1-5]$/.test(member.rank)){
   preserve.add('R4s');preserve.add(leadership[member.alliance]);
  }
 }
 if(!wanted.size)preserve.add('Guest');
 for(const role of preserve)if(held.includes(role))wanted.add(role);
 for(const [role,rule] of Object.entries(a.manual||{})){
  if(!roles.includes(role))continue;
  if(rule==='grant')wanted.add(role);
  if(rule==='deny')wanted.delete(role);
 }
 if(wanted.has('Guest')&&wanted.size>1)return {add:[],remove:[],nick:null,note:'Resolve the Guest and membership role conflict before syncing.',conflict:true};
 const rename=settings.nicknames&&a.rename&&p.name!==a.nickname;
 return {add:[...wanted].filter(r=>!held.includes(r)),remove:held.filter(r=>roles.includes(r)&&!wanted.has(r)),
  nick:rename&&validName(p.name)?p.name:null,note:rename&&!validName(p.name)?'Check nickname length or characters':null};
}
// The worker and the confirmation dialog use the same officer policy.
export function approvedPlan(a,p,settings){
 if(a.quit_game)return quitPlan(a);
 const held=note=>({add:[],remove:[],nick:null,note});
 if(a.state!=='approved'||!a.player_key||p?.key!==a.player_key||(!p.contactOnly&&!defaults(p).length)||p.departed)return held('Review membership before changing access');
 if(a.protected&&!a.nickname_only)return held('Protected account');
 if(followsLinks(a,p))return linkedPlan(a,p,settings);
 if(a.nickname_only||p.contactOnly||officerPlayer(p)){
  if(!a.owner_link)return held('Owner approval required');
  const next=held(p.contactOnly?'Outside the current roster. Linking changes the nickname only.':'Nickname only. All roles stay protected.');
  if(settings.nicknames&&a.rename&&p.name!==(Object.hasOwn(a,'nickname')?a.nickname:a.display)){
   if(validName(p.name))next.nick=p.name;
   else next.note='Check nickname length or characters';
  }
  return next;
 }
 return plan(a,p,settings);
}

// Shared by the owner preview and the scheduled bot. Never infer permission from a name.
export const teams={NvSP:'Nova Sapphire',WaE:'WaE Alliance',BaDa:'BaDa'};
export const leadership={NvSP:'R4 Sapphire',WaE:'R4 WaE',BaDa:'R4 BaDa'};
export const roles=['Member',...Object.values(teams),'R4s',...Object.values(leadership),'Guest'];
export const languages={en:'English',es:'Español',pt:'Português',fr:'Français',de:'Deutsch',ar:'العربية',vi:'Tiếng Việt',id:'Bahasa Indonesia',ko:'한국어','zh-CN':'简体中文','zh-TW':'繁體中文'};
export function defaults(player){
 if(!player||player.server!=='1616'||!Object.hasOwn(teams,player.alliance))return [];
 const list=['Member',teams[player.alliance]];
 if(['R4','R5'].includes(player.rank))list.push('R4s',leadership[player.alliance]);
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
  return {add:held.includes('Guest')?[]:['Guest'],remove:held.filter(r=>roles.includes(r)&&r!=='Guest'),nick:null,note:'Transfer recorded outside the three alliances'};
 if(!player||account.player_key!==player.key||!defaults(player).length)return skipped('Review membership before changing access');
 const desired=new Set(defaults(player));
 // A missing trusted rank cannot establish a promotion or demotion.
 const rankKnown=/^R[1-5]$/.test(player.rank);
 const managed=rankKnown?roles:roles.filter(r=>r!=='R4s'&&r!==leadership[player.alliance]);
 const name=player.name.trim(),rename=settings.nicknames&&account.rename&&name!==account.display;
 return {add:[...desired].filter(r=>!held.includes(r)),remove:held.filter(r=>managed.includes(r)&&!desired.has(r)),
  nick:rename&&validName(name)?name:null,note:!rankKnown?'Leadership needs a verified Hub rank. Check the rank before changing officer access.':rename&&!validName(name)?'Check nickname length or characters':null};
}
const validName=n=>n.length>0&&[...n].length<=32&&!/[\x00-\x1f\x7f]/.test(n);
const clean=s=>String(s||'').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
export function suggestions(account,players){
 const terms=[account.ign,account.username,account.display].map(clean).filter(Boolean);
 return players.flatMap(p=>{
  const exactId=account.game_id&&account.game_id===p.uid;
  const handle=p.handle&&p.handle.toLowerCase()===account.username.toLowerCase();
  const alias=(p.aliases||[]).some(a=>terms.includes(clean(a)));
  const reason=exactId?'Player ID':handle?'Passport handle':terms.includes(clean(p.name))?'Name':alias?'Alias':'';
  return reason?[{...p,reason,score:exactId?4:handle?3:reason==='Name'?2:1}]:[];
 }).sort((a,b)=>b.score-a.score);
}

export function plan(account,player,settings){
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

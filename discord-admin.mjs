import {createDirectoryLookup} from './directory-lookup.mjs?v=1';
import {canAskGameInfo,openGameInfo} from './discord-game-info.mjs?v=game-info-1';
import {canSaveDiscordLanguage,languages,teams,officerPlayer,defaults,roles,plan,suggestions,clean,manualChange,approvedPlan,followsLinks,quitPlan} from './discord-policy.mjs?v=wae2-1';
import {icon,ui,div,raw,action,field,toggle,chip,changes,search,modalBox,relative,avatar} from './discord-ui.mjs';
import {playerImage,rosterPhotoUrl} from './roster-photo.mjs?v=profile-flags-1';
const stateLabels={pending:'Pending',approved:'Approved',unmatched:'Unmatched',declined:'Declined',guest:'Guest',quit_game:'Quit game'};
const visibleState=a=>a.quit_game?'quit_game':a.state;
const pendingRequest=a=>visibleState(a)==='pending';
const navItems=[['all','Members','users'],['pending','Requests','inbox'],['roles','Roles & permissions','shield'],['bans','Banned','shield'],['activity','Activity','activity']];
const unlinkResult=playerKey=>playerKey?'Player unlinked.':'Marked as unmatched.';
const teamOf=a=>a.alliance||'';
const readable=t=>new Date(t).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});
const joinText=(...text)=>text.filter(Boolean).join(' · ');
const nameInfo=p=>joinText(p.name,p.alliance,p.server,p.rank,p.uid||p.key);
const searchable=p=>p?[p.name,p.uid,p.key,p.alliance,p.handle,...p.aliases||[]]:[];
function searchFor(query){
 const q=query.trim().toLowerCase(),key=clean(q);
 return values=>!q||values.some(v=>v&&(String(v).toLowerCase().includes(q)||(key&&clean(v).includes(key))));
}
const tools=(...items)=>div('fa-tools',...items);
const hint=t=>ui('small','',t);
const title=t=>ui('h3','',t);
function statusChip(state){
 if(state==='quit_game')return ui('span','fa-chip neutral fa-quit-label','Quit game');
 return chip(stateLabels[state]||state,state==='approved'?'green':state==='pending'?'amber':'neutral');
}
function confirmAction({heading,summary,detail,label,submit,danger,verify}){
 const {d,body,foot}=modalBox(heading);
 body.append(ui('p','',summary),detail);
 const ok=action(label,()=>{d.close();submit()},danger?null:'check',danger?'fa-danger':'primary');
 if(verify){
  const box=ui('input');box.type='checkbox';ok.disabled=true;
  box.onchange=()=>ok.disabled=!box.checked;body.append(ui('label','fa-check',box,typeof verify==='string'?verify:'I verified this player in game.'));
 }
 foot.append(action('Cancel',()=>d.close()),ok);d.showModal();
}
export async function mountDiscord(host,call,accessEditors,profile=null){
 host.classList.add('fa-shell');
 let data,view=host.hasAttribute('data-preview')?'pending':'all',busy=false,focused='',query='',state='',team='',role='',noticeTimer,activeList,queue='';
 let matchesById,linked,resume;
 const notice=div('fa-status'),box=div('fa-box');
 notice.setAttribute('role','status');notice.hidden=true;
 host.replaceChildren(notice,box);
 function toast(message,error=false){
  clearTimeout(noticeTimer);notice.hidden=false;notice.classList.toggle('error',error);
  notice.replaceChildren(icon(error?'activity':'check'),ui('span','',message),action('Dismiss',()=>notice.hidden=true,'close','fa-icon fa-quiet'));
  noticeTimer=setTimeout(()=>notice.hidden=true,error?8000:4200);
 }
 const isLive=()=>data.writable&&data.settings.sync&&data.catalog.some(r=>r.managed);
 const officersPaused=()=>data.approvedOnly||data.catalog.some(r=>r.name==='R4s'&&!r.managed);
 const pausedFor=p=>p?.contactOnly||officersPaused()&&officerPlayer(p);
 const officerNote='R4 and R5 roles sync for owner-approved players in NvSP, WaE and BaDa.';
 const playerFor=a=>data.players.find(p=>p.key===a.player_key)||data.linkedContacts?.find(p=>p.key===a.player_key)||data.departures?.find(p=>p.key===a.player_key);
 const profileOnlyFor=a=>!!(a.profile_only||a.protected&&!a.nickname_only);
 const profileNote='Profile only. Discord roles and nickname stay unchanged.';
 const rosterNote='Only squad and profession roles sync for protected NvSP members.';
 const rosterRoles=['Tank Squad','Air Squad','Missile Squad','Mixed Squad','Engineer','War Leader'];
 const rosterTitle='NvSP squad and profession';
 const rosterRule='Each NvSP player contributes their strongest squad and profession. Leaving NvSP removes those roles unless another link still qualifies.';
 const protectedNote=(a,p)=>a.nvsp?.active||p?.alliance==='NvSP'?rosterNote:profileNote;
 const actualTeam=a=>playerFor(a)?.alliance||teamOf(a);
 const rolesForLinks=name=>roles.includes(name);
 const combined=a=>data.approvedOnly&&followsLinks(a,playerFor(a));
 const rolePlan=(a,p,settings)=>combined(a)?approvedPlan(a,p,settings):plan(a,p,settings);
 const bannedPlayer=key=>!!key&&data.bans?.some(b=>b.players.some(p=>p.key===key));
 const banMarker=()=>ui('strong','fa-banned',icon('shield',18),'Banned');
 const picks=a=>matchesById.get(a.id)||[];
 const passportFor=a=>{
  if(a.quit_game)return null;
  const rows=(data.passportHints||[]).filter(h=>h.id===a.id);
  const verified=rows.filter(h=>h.verified);
  return verified.length===1?verified[0]:rows.length===1?rows[0]:null;
 };
 const heldBy=(a,p)=>p&&linked.get(p.key)?.id!==a.id&&linked.get(p.key);
 const isDemo=host.hasAttribute('data-preview');
 function askInfo(selected){
  openGameInfo({accounts:profile?[selected]:data.accounts,picks,selected,profile:nativeDiscordProfile,
   call:value=>call({action:'player-search',operation:'avr-policy',report:'discord-admin',command:'game_info',value}),
   review:(a,g)=>{
    resume=null;view='all';focused=a.id;query=state=role=team=queue='';render();
    const pane=host.querySelector('[data-reviewing]');
    if(pane?.dataset.reviewing!==a.id)return;
    const input=pane.querySelector('.fa-contact-search input');
    if(input&&g.playing&&a.state==='unmatched'){
     input.value=g.ign;input.dispatchEvent(new Event('input',{bubbles:true}));input.focus({preventScroll:true});
    }
    pane.scrollIntoView({block:'nearest'});
   }
  });
 }
 function memberAvatar(a,discordOnly=false){
  const face=avatar(a);
  const path=(discordOnly||a.quit_game)&&a.discord_avatar;
  const discord=typeof path==='string'&&(/^(?:guilds\/1459979477693239328\/users\/\d{17,20}\/avatars|avatars\/\d{17,20})\/(?:a_)?[0-9a-f]{32}\.png$/.test(path)&&path.split('/').includes(a.id)||/^embed\/avatars\/[0-5]\.png$/.test(path));
  const source=discord?'https://cdn.discordapp.com/'+path+'?size=128':discordOnly?null:rosterPhotoUrl(a.state==='approved'?data.linkedPhotos?.[a.player_key]:passportFor(a)?.photo);
  if(source){
   const photo=playerImage(source);
   photo.addEventListener('load',()=>{delete face.dataset.color;face.replaceChildren(photo)},{once:true});
   photo.onerror=()=>photo.remove();
   face.append(photo);
  }
  return face;
 }
 const approvedNote='Roles sync every minute for approved links to current alliance members.';
 const nicknameNote='Nicknames stay the same until you choose Rename in Discord.';
 const manualNote='Keep current roles. Use Manage roles to make changes while roster sync is paused for this person.';
 const guestNote='Guest replaces Member, alliance and R4 roles. Other roles, links and nicknames stay unchanged.';
 const pendingGuest='Guest change pending. Check Activity or scan Discord.';
 const guestStatus=a=>{
  if(!a?.quit_guest)return 'Manual roles';
  const {add,remove}=quitPlan(a);
  if(!add.length&&!remove.length)return 'Guest confirmed';
  if(!isLive())return 'Sync paused';
  return a.result==='quit_guest failed'?'Guest change failed. Check Activity.':pendingGuest;
 };
 const syncNote=(a)=>{
  if(a?.quit_game)return a.quit_guest?(a.nvsp_following?'Guest also removes NvSP squad and profession roles.':guestNote):manualNote;
  if(a?.profile_only)return protectedNote(a);
  if(isDemo)return 'Preview only. Changes reset on reload.';
  if(!isLive())return 'Saved in the Hub. Confirm Discord changes separately.';
  if(!data.approvedOnly)return 'Discord updates on the next sync.';
  if(a&&(!a.player_key||!playerFor(a)?.name))return 'Saved in the Hub. Confirm Discord changes separately.';
  if(a&&!combined(a)&&(a.nickname_only||pausedFor(playerFor(a))))return data.settings.nicknames&&a.rename?'Only the server nickname will sync.':'Automatic role changes are off for this link.';
  return approvedNote;
 };
 if(!profile)window.addEventListener('nova-discord-linked',()=>{if(host.isConnected)request()});
 async function request(body={}){
  if(busy)return;
  busy=true;box.inert=true;box.setAttribute('aria-busy','true');
  if(profile&&body.command)host.dataset.recordSaving='true';
  if(!data)box.append(div('fa-empty',icon('refresh'),title('Loading Nova Family…')));
  try{
   const previousPlayer=body.command==='protect'&&data.accounts.find(a=>a.id===body.id)?.player_key;
   const send=payload=>call({action:'player-search',operation:'avr-policy',report:'discord-admin',...payload});
   let next=await send(body),outcome,linkMessage,quitUpdate;
   if(next.inProgress){toast('A Discord update is in progress. Try again shortly.',true);return}
   if(next.queued){
    toast('Checking Discord…');
    const until=Date.now()+32000;
    do{
     await new Promise(resolve=>setTimeout(resolve,1500));
     outcome=(await send({command:'progress',value:{job:next.queued}})).outcome;
    }while(outcome==='waiting'&&Date.now()<until);
    next=await send({});
    const ok=outcome==='done';
    if(ok&&body.command==='ban')view='bans';
    const verified={kick:'Member removed from Nova Family.',ban:'Ban verified.',rescan:'Discord members refreshed.'};
    toast(ok?(verified[body.command]||'Discord change verified.'):
     outcome==='stale'?'Member or access changed. Review the latest record.':'Could not confirm the result. Scan Discord before trying again.',!ok);
   }
   if(next.discordBanned){toast('Banned from Discord',true);return}
   if(next.profileConflict){toast('Check Main & alternate accounts in Frontier Desk. A player is unavailable or already linked to a different main. No changes saved.',true);return}
   if(next.conflict||next.duplicate||next.invalid){
    if(body.command==='kick'){toast('Member or access changed. Review the latest record.',true);return}
    toast(next.duplicate?'That player already has a Discord link. Check Members.':next.conflict?'This record changed. Refresh to review the latest version.':'Check the selected player and settings.',true);return;
   }
   if(!next.allowed||!Array.isArray(next.accounts)||!Array.isArray(next.players))throw Error();
   if(body.command==='quit_game'&&body.value.guest&&next.settings.sync&&next.writable&&!isDemo){
    const saved=next.accounts.find(a=>a.id===body.id);
    if(saved?.quit_guest&&(quitPlan(saved).add.length||quitPlan(saved).remove.length)){
     toast('Checking Discord…');
     try{
      for(const delay of [1000,1800,2800]){
       await new Promise(resolve=>setTimeout(resolve,delay));
       const check=await send({command:'quit_status',id:body.id});
       if(check.outcome!=='waiting')break;
      }
      const latest=await send({});
      if(latest.allowed&&Array.isArray(latest.accounts))next=latest;
     }catch{/* The owner preference is saved. A later scan will verify Discord. */}
    }
   }
   if(body.command==='approve'&&body.value?.rename&&!next.accounts.find(a=>a.id===body.id)?.quit_game&&next.approvedOnly&&next.settings.nicknames&&next.settings.sync&&next.writable){
    toast('Player linked. Checking the server nickname…');
    linkMessage='Link saved. Nickname confirmation is pending.';
    try{
     for(const delay of [1100,1700,2500,3200]){
      await new Promise(resolve=>setTimeout(resolve,delay));
      const check=await send({command:'link_status',id:body.id,value:{player:body.value.player}});
      if(check.outcome==='waiting')continue;
      if(check.outcome==='verified')linkMessage='Player linked. Discord nickname verified.';
      if(check.outcome==='failed')linkMessage='Player linked. The nickname change failed. Check Activity.';
      const latest=await send({});
      if(latest.allowed&&Array.isArray(latest.accounts))next=latest;
      break;
     }
    }catch{/* Retain the confirmed link even if the verification read times out. */}
   }
   data=next;
   linked=new Map(data.accounts.filter(a=>a.player_key).map(a=>[a.player_key,a]));
   for(const account of data.accounts)for(const alt of account.alts||[])linked.set(alt.key,account);
   matchesById=new Map(data.accounts.map(a=>{
    if(a.quit_game)return [a.id,[]];
    const match=passportFor(a),rows=suggestions(a,data.players).filter(p=>!bannedPlayer(p.key));
    if(!match||bannedPlayer(match.player.key))return [a.id,rows];
    const hint={...match.player,reason:match.verified?'Verified for Dig alerts':'Passport handle',score:match.verified?5:3};
    return [a.id,[hint,...rows.filter(p=>p.key!==hint.key)].sort((x,y)=>y.score-x.score)];
   }));
   if(!outcome&&body.command==='quit_game'){
    const saved=data.accounts.find(a=>a.id===body.id);
    if(!saved||saved.quit_game!==body.value.quit||saved.quit_guest!==body.value.guest)toast('Member or access changed. Review the latest record.',true);
    else if(!saved.quit_game)toast('Marked as active.');
    else quitUpdate=saved;
   }else if(!outcome&&body.command){
    const msg={roles:'Role preferences saved.',approve:'Player linked.',guest:'Guest access saved.',decline:'Request declined.',protect:unlinkResult(previousPlayer),settings:'Automation settings saved.'};
    msg.nvsp_mode='Role preferences saved.';
    msg.add_alt='Alt linked on both player profiles.';msg.remove_alt='Alt removed.';
    toast(linkMessage||(['add_alt','remove_alt','decline','nvsp_mode','protect'].includes(body.command)?msg[body.command]:msg[body.command]+' '+syncNote(data.accounts.find(a=>a.id===body.id))));
    if(['approve','guest','roles','add_alt','remove_alt'].includes(body.command)){
     if(view==='pending'||queue||state||role||team||query){
      const saved={view,queue,state,role,team,query};
      resume=()=>{
       ({view,queue,state,role,team,query}=saved);resume=null;render();
      };
     }
     if(view==='pending'&&body.command!=='roles')view='all';
     queue=state=role=team=query='';focused=body.id;
    }
   }else if(!outcome&&box.querySelector('.fa-head'))toast(isDemo?'Sample directory refreshed.':'Hub records refreshed.');
   if(profile){
    // Resolve the player again after every read. Unlinking must clear the old account.
    focused='';
    if(body.command)window.dispatchEvent(new Event('nova-discord-linked'));
    profile.updated?.({banned:Array.isArray(data.bans)?bannedPlayer(profile.key):undefined,
     linksChanged:['approve','guest','protect','add_alt','remove_alt','kick','ban'].includes(body.command)});
   }
   render();
   if(quitUpdate){
    // The selected member already shows this result. A second notice can cover Manage roles.
    const pane=box.querySelector('[data-reviewing]');
    const summary=!profile&&pane?.dataset.reviewing===quitUpdate.id&&pane.querySelector('.fa-return');
    if(summary){
     clearTimeout(noticeTimer);
     notice.hidden=true;
     summary.scrollIntoView({block:'nearest'});
    }else toast(quitUpdate.quit_guest?guestStatus(quitUpdate):'Hidden from matching and approval requests.');
   }
  }catch{
   box.replaceChildren(div('fa-empty',title('Discord is unavailable'),hint('Check your Hub connection and owner access.'),action('Retry',()=>request(),'refresh')));
  }finally{box.inert=false;busy=false;box.removeAttribute('aria-busy');delete host.dataset.recordSaving}
 }
 function go(key,roleFilter='',stateFilter=''){
  resume=null;view=key;focused=query=team=queue='';role=roleFilter;state=stateFilter;render();
 }
 function render(){
  activeList=null;
  if(profile)return renderPlayer();
  const live=isLive(),last=data.lastScan;
  const sync=action(live?(data.approvedOnly?'Approved links only':'Sync active'):'Sync paused',settings,live?'check':'pause','fa-sync '+(live?'green':'amber'));
  sync.title='Open automation settings';
  const refresh=action('Scan Discord',()=>request(isDemo?{}:{command:'rescan',value:{config:data.revision}}),'refresh','fa-scan');
  refresh.setAttribute('aria-label','Scan Discord');refresh.title='Scan Discord';
  const head=div('fa-head',div('fa-mark',icon('discord',28)),div('fa-heading',
   tools(ui('h2','','Discord members'),sync),hint('Nova Family  /  '+(last?'Last scan '+readable(data.lastScan):'Awaiting first scan'))),
   tools(refresh,action('Settings',settings,'settings','fa-settings')));
  head.querySelector('.fa-settings').setAttribute('aria-label','Settings');
  const nav=div('fa-tabs');nav.setAttribute('role','navigation');nav.setAttribute('aria-label','Discord management');
  // A request already counted in this open directory should not interrupt
  // another member's review. New requests and revised forms still prompt.
  const requests=data.accounts.filter(pendingRequest);
  nav.dataset.requests=requests.map(a=>a.id+':'+a.revision).join(' ');
  for(const [key,text,symbol] of navItems){
   const b=action(text,()=>go(key),symbol);b.setAttribute('aria-pressed',String(view===key));
   if(key==='bans'){
    if(!Array.isArray(data.bans))continue;
    b.append(ui('span','fa-count',String(data.bans.length)));
    b.classList.toggle('fa-ban-tab',data.bans.length>0);
   }
   if(key==='pending')b.append(ui('span','fa-count',String(requests.length)));
   if(key==='all')b.append(ui('span','fa-count',String(data.accounts.length)));
   nav.append(b);
   if(key==='pending'&&!isDemo)nav.append(action('Ask for game info',()=>askInfo(),'mail','fa-game-open'));
  }
  const content=div('fa-content');box.replaceChildren(head,nav,content);
  if(view==='bans')return banDirectory(content);
  if(view==='activity')return activity(content);
  if(view==='roles')return inventory(content);
  directory(content);
 }
 function renderPlayer(){
  const account=linked.get(profile.key),a=account||data.accounts.find(a=>a.id===focused);
  const bans=data.bans?.filter(b=>b.players.some(p=>p.key===profile.key))||[];
  const scan=action('Scan Discord',()=>request({command:'rescan',value:{config:data.revision}}),'refresh');
  const status=hint(joinText('Nova Family',isLive()?'Sync active':'Sync paused',data.lastScan?'Last scan '+readable(data.lastScan):'Awaiting first scan'));
  box.replaceChildren(div('fa-between fa-record-tools',status,tools(action('Refresh',()=>request(),'refresh','fa-text'),scan)));
  for(const ban of bans)box.append(div('fa-summary',banMarker(),nativeDiscordProfile(ban,ban.display),raw('@'+ban.username+' · '+ban.id)));
  if(!account&&bans.length)return;
  if(!account){
   const [bar,input]=search('Find Discord member','Username, display name or Discord ID');
   const results=div('fa-choices');
   const picker=div('fa-card fa-padding',title('No Discord account linked'),hint('Select a Nova Family member to review the link.'),bar,results);
   box.append(picker);
   function filter(){
    const match=searchFor(input.value);
    const rows=data.accounts.filter(a=>input.value.trim()?match([a.username,'@'+a.username,a.id,a.display,a.global_name,a.nickname,a.ign,a.game_id]):
     picks(a).some(p=>p.key===profile.key));
    results.replaceChildren();
    for(const a of rows){
     const b=action('',()=>{focused=a.id;renderPlayer()},null,'fa-match');
     b.append(div('',raw(a.display,'strong'),raw('@'+a.username+' · '+a.id,'small')),
      a.player_key?chip('Linked · '+(playerFor(a)?.name||a.player_key),'amber'):statusChip(visibleState(a)));
     results.append(b);
    }
    if(!rows.length&&input.value.trim())results.append(hint('No matching accounts'));
    results.hidden=!results.childElementCount;
   }
   input.oninput=filter;
   if(!a){filter();return}
   picker.replaceChildren(div('fa-between',hint('Reviewing a possible match. No link saved.'),action('Change account',()=>{focused='';renderPlayer()},'search','fa-text')));
  }
  const pane=div('fa-pane fa-card');
  pane.dataset.reviewing=a.id;pane.dataset.revision=a.revision;
  box.append(pane);review(pane,a);
  const recent=ui('details','fa-record-history',ui('summary','','Discord activity'));
  box.append(recent);activity(recent,a.id);
 }
 function nativeDiscordProfile(a,label){
  if(isDemo||!/^\d{17,20}$/.test(a.id))return raw(label,'strong');
  const link=ui('a','fa-profile-link',label?raw(label,'strong'):ui('strong','','Open in Discord'),icon('arrow',14));
  link.href='https://discord.com/users/'+a.id;link.target='_blank';link.rel='noopener noreferrer';
  link.title='Open Discord profile';return link;
 }
 function discordProfile(a,label){
  if(isDemo||!/^\d{17,20}$/.test(a.id))return raw(label,'strong');
  const b=action('',()=>openDiscordDrawer(a),null,'fa-profile-link');
  b.title='Open Discord profile';b.setAttribute('aria-haspopup','dialog');
  b.append(raw(label,'strong'),icon('next',14));return b;
 }
 function copyDiscordId(a){
  const copy=action('Copy Discord ID',async()=>{
   try{await navigator.clipboard.writeText(a.id);toast('Discord ID copied.')}catch{toast('Discord ID · '+a.id)}
  },'copy','fa-icon fa-quiet');
  copy.title='Copy Discord ID · '+a.id;return copy;
 }
 function discordFacts(a){
  const fields=ui('dl','fa-discord-facts');
  function fact(label,value,extra){
   fields.append(div('',ui('dt','',label),ui('dd','',value?raw(value,'strong'):ui('strong','','None'),extra)));
  }
  fact('Display name',a.global_name);
  fact('Server nickname',a.nickname);
  if(a.joined_at&&Number.isFinite(Date.parse(a.joined_at))){
   fact('Joined Nova Family',new Date(a.joined_at).toLocaleDateString(document.documentElement.lang||undefined,{dateStyle:'long'}));
  }
  fact('Discord ID',a.id,copyDiscordId(a));
  return fields;
 }
 function openDiscordDrawer(a){
  const {d,body,foot}=modalBox('Discord profile');
  d.classList.add('fa-discord-drawer');
  const hero=div('fa-banner',memberAvatar(a,true),div('fa-profile',raw(a.display,'h3'),raw('@'+a.username)));
  body.append(hero,discordFacts(a),div('fa-discord-section',
   div('fa-section-title',icon('shield'),title('Current roles')),
   a.roles.length?div('fa-flow',...a.roles.map(r=>chip(r,'neutral'))):hint('None')));
  const players=[playerFor(a),...a.alts||[]].filter(p=>p?.name);
  if(players.length)body.append(div('fa-discord-section',div('fa-section-title',icon('users'),title('Linked players')),
   ...players.map(p=>div('fa-between',hubProfile(p),hint(joinText(p.alliance,p.server))))));
  foot.append(nativeDiscordProfile(a));
  d.showModal();
 }
 async function openProfile(member){
  try{
   if(profile){
    host.ownerDocument.querySelector('dialog.fa-discord-drawer[open]')?.close();
    profile.open(member);return;
   }
   await accessEditors.ready();
   window.dispatchEvent(new CustomEvent('nova-search-player-open',{detail:{member:{...member},fromDiscord:true}}));
  }catch{toast('Could not open this player profile. Try again.',true)}
 }
 function hubProfile(member){
  if(!accessEditors||isDemo||member.key===profile?.key)return raw(member.name,'strong');
  const b=action('',()=>openProfile(member),null,'fa-profile-link');
  b.title='Open profile';b.append(raw(member.name,'strong'),icon('next',14));return b;
 }
 function banDirectory(content){
  const [bar,input]=search('Search bans','Discord, in-game name or ID');
  const list=div('fa-ban-list');
  const area=div('fa-card fa-padding',div('fa-between',title('Banned from Discord'),hint(readable(data.bansAt))),bar,list);
  if(!data.canBan)area.prepend(ui('p','fa-error','Ban list unavailable. Showing the last verified list.'));
  content.append(area);
  function draw(){
   list.replaceChildren();
   const match=searchFor(input.value);
   for(const b of data.bans){
    if(!match([b.id,b.username,'@'+b.username,b.display,...b.players.flatMap(p=>[p.name,p.key])]))continue;
    const row=div('fa-ban-row',banMarker(),div('',nativeDiscordProfile(b,b.display),raw('@'+b.username+' · '+b.id,'small')));
    for(const p of b.players)if(p.name)row.append(div('',hint('Hub player'),hubProfile(p)));
    list.append(row);
   }
   if(!list.childElementCount)list.append(div('fa-empty',hint('No matching accounts')));
  }
  input.oninput=draw;draw();
 }
 function removeMember(a,command){
  const kick=command==='kick',label=kick?'Kick from Discord':'Ban from Discord',config=data.revision;
  const {d,body,foot}=modalBox(label);
  const input=ui('input');input.autocomplete='off';input.autocapitalize='none';input.spellcheck=false;input.dir='ltr';
  const confirm=action(label,()=>{
   if(input.value!==a.username||!d.open)return;
   d.close();request({command,id:a.id,revision:a.revision,value:{config,change:{id:a.id,username:a.username,confirmed:true}}});
  },kick?'minus':'shield','fa-danger');
  confirm.disabled=true;input.oninput=()=>confirm.disabled=input.value!==a.username;
  body.append(div('fa-summary',nativeDiscordProfile(a,a.display||a.username),raw('@'+a.username+' · '+a.id,'small')),
   hint(kick?'This removes the member from Nova Family and clears their Discord links. They can rejoin with an invite. Existing messages stay.':
    'This account will be removed from Nova Family and cannot rejoin while banned. Existing messages stay.'),
   ...[playerFor(a),...a.alts||[]].filter(p=>p?.name).map(p=>div('fa-tools',kick?icon('link'):banMarker(),raw(p.name,'strong'))),
   ui('label','fa-ban-check','Type the Discord username to confirm',raw(a.username,'strong'),input));
  foot.append(action('Cancel',()=>d.close()),confirm);d.showModal();input.focus();
 }
 function directory(content){
  const pending=view==='pending',left=div('fa-left fa-card'),right=div('fa-detail fa-card'),list=div('fa-list');
  const needs=a=>!a.quit_game&&!a.player_key&&!['guest','declined'].includes(a.state);
  const groups=[
   ['','Everyone',()=>true],['passport','Passport',a=>needs(a)&&passportFor(a)],['suggested','Suggested',a=>needs(a)&&!passportFor(a)&&picks(a).length],
   ['unknown','No match',a=>needs(a)&&!picks(a).length],['quit','Quit game',a=>a.quit_game],['linked','Linked',a=>a.player_key],
   ['rename','Rename',a=>!a.quit_game&&!pausedFor(playerFor(a))&&manualChange('rename',a,playerFor(a),data.settings)],
   ['custom','Overrides',a=>Object.keys(a.manual||{}).length],['officers','Leadership',a=>a.protected]
  ];
  const group=groups.find(([id])=>queue===id)[2];
  if(!pending){
   const strip=div('fa-queues');
   for(const [id,label,filter] of groups){
    const btn=action(label,()=>{resume=null;queue=id;state=team=role=query=focused='';render()});
    btn.append(ui('span','',String(data.accounts.filter(filter).length)));
    btn.setAttribute('aria-pressed',String(id===queue));strip.append(btn);
   }
   content.append(strip);
  }
  if(resume)content.append(action('Back to results',resume,'prev','fa-text'));
  content.append(div('fa-grid',left,right));
  const [searchBox,input]=search(pending?'Search requests':'Search members','Discord, in-game name or ID');
  input.value=query;
  const count=ui('span','fa-count');
  const reset=action('Clear filters',()=>go(view),null,'fa-text');
  const filters=div('fa-filters');
  const show=action('Filter accounts',()=>{filters.hidden=!filters.hidden;show.setAttribute('aria-expanded',String(!filters.hidden))},'filter','fa-icon fa-quiet');
  filters.hidden=!(state||team||role);show.setAttribute('aria-expanded',String(!filters.hidden));
  function addFilter(name,options,current,fn){
   const el=field(name,[['','All '+name],...options],current);
   el.onchange=()=>{fn(el.value);filter()};filters.append(el);
  }
  if(!pending)addFilter('statuses',Object.entries(stateLabels),state,v=>state=v);
  addFilter('alliances',Object.keys(teams).map(t=>[t,t]),team,v=>team=v);
  addFilter('roles',data.catalog.map(r=>[r.name,r.name]),role,v=>role=v);
  filters.append(reset);
  left.append(div('fa-list-title',title(pending?'Review queue':'Discord members'),count,show),searchBox,filters,list);
  const pager=tools(),before=action('Previous account',()=>step(-1),'prev','fa-icon fa-quiet'),after=action('Next account',()=>step(1),'next','fa-icon fa-quiet');
  const pos=hint('');pager.classList.add('fa-pager');pager.append(pos,before,after);left.append(pager);
  let results=[];
  const expand=action(pending?'Review queue':'Members',()=>{
   const open=left.classList.toggle('fa-open');
   expand.setAttribute('aria-expanded',String(open));
   if(open){const el=list.querySelector('[aria-pressed=true]');if(el)list.scrollTop=el.offsetTop-list.offsetTop;}
  },null,'fa-expand');
  expand.append(icon('down',16));expand.setAttribute('aria-expanded','false');pager.prepend(expand);
  const closeMobile=()=>{left.classList.remove('fa-open');expand.setAttribute('aria-expanded','false')};
  function step(direction){
   const idx=results.findIndex(a=>a.id===focused)+direction;
   if(results[idx])select(results[idx],true);
  }
  function select(a,scroll=false){
   focused=a.id;
   const i=results.indexOf(a);before.disabled=i===0;after.disabled=i===results.length-1;pos.textContent=(i+1)+' of '+results.length;
   for(const b of list.children)b.setAttribute('aria-pressed',String(b===list.children[i]));
   const item=list.children[i];
   if(scroll){
    const diff=item.getBoundingClientRect(),area=list.getBoundingClientRect();
    if(diff.top<area.top||diff.bottom>area.bottom)list.scrollTop+=diff.top-area.top;
   }
   const pane=div('fa-pane');pane.dataset.reviewing=a.id;pane.dataset.revision=a.revision;right.replaceChildren(pane);review(pane,a);
  }
  function filter(){
   const match=searchFor(query);
   results=data.accounts.filter(a=>(pending?pendingRequest(a):group(a))&&(!state||visibleState(a)===state)&&(!role||a.roles.includes(role))&&
    (!team||team===actualTeam(a)||a.alts?.some(p=>p.alliance===team)||(!a.player_key&&picks(a).some(p=>p.alliance===team)))&&
    match([a.display,a.global_name,a.username,'@'+a.username,a.id,a.ign,a.game_id,actualTeam(a),languages[a.lang],...a.roles,
     ...searchable(playerFor(a)),...(a.alts||[]).flatMap(searchable),...picks(a).flatMap(searchable)]));
   if(!pending)results.sort((a,b)=>Number(!!a.quit_game)-Number(!!b.quit_game)||a.display.localeCompare(b.display)||a.id.localeCompare(b.id));
   count.textContent=String(results.length);list.replaceChildren();right.replaceChildren();pager.hidden=!results.length;
   show.classList.toggle('filtered',!!(state||team||role));
   for(const a of results){
    const b=action('',()=>{select(a);closeMobile()},null,'fa-person');
    const age=hint(relative(a.changed));age.title=a.changed?readable(a.changed):'';
    const meta=div('fa-person-meta',raw('@'+a.username),actualTeam(a)?chip(actualTeam(a),'team'):null);
    const p=playerFor(a)||picks(a)[0];
    const tag=a.quit_game||a.player_key?statusChip(visibleState(a)):passportFor(a)?chip('Passport','team'):needs(a)&&p?chip('Suggested','team'):statusChip(a.state);
    const clue=!pending&&p?.name?div('fa-clue',icon(a.player_key?'link':'arrow',14),raw(joinText(p.name,p.alliance))):null;
    if(clue&&a.alts?.length)clue.append(chip('+'+a.alts.length,'team'));
    b.append(memberAvatar(a),div('fa-person-info',div('fa-between',raw(a.display,'strong'),pending?age:tag),meta,clue));list.append(b);
   }
   if(!results.length){
    const filtering=!!(query||state||team||role||queue);
    right.append(div('fa-empty',icon(filtering?'search':'inbox',32),title(filtering?'No matching accounts':pending?'All caught up':'No accounts yet'),
     hint(filtering?'Try another name or clear the filters.':!data.lastScan?'Connect the bot to import members.':'New requests will appear here.'),
     filtering?action('Clear search and filters',()=>go(view)):pending?action('View members',()=>go('all'),'users'):null));
   }else select(results.find(a=>a.id===focused)||results[0],true);
  }
  input.oninput=()=>{query=input.value;filter()};
  list.onkeydown=e=>{
   if(!['ArrowUp','ArrowDown'].includes(e.key))return;
   e.preventDefault();step(e.key==='ArrowUp'?-1:1);list.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
  };
  activeList=input;filter();
 }
 host.onkeydown=e=>{if(activeList&&e.key==='/'&&!e.target.matches('input,select,textarea')){e.preventDefault();activeList.focus()}};
 const setQuit=(a,quit,guest)=>request({command:'quit_game',id:a.id,revision:a.revision,value:{config:data.revision,quit,guest}});
 function guestRule(a){
  const {d,body,foot}=modalBox(a.quit_game?'Edit Guest rule':'Quit game');
  const [control,input]=toggle('Switch to Guest automatically',a.quit_game?!!a.quit_guest:true);
  const preview=div('fa-summary');
  const save=action(a.quit_game?'Save changes':'Quit game',()=>{d.close();setQuit(a,true,input.checked)},'check','primary');
  function draw(){
   const diff=quitPlan({...a,quit_guest:input.checked});
   save.disabled=!!a.quit_game&&input.checked===a.quit_guest;
   preview.replaceChildren(hint(input.checked?(a.nvsp_following?'Guest also removes NvSP squad and profession roles.':guestNote):manualNote));
   if(input.checked){
    if(a.nvsp_following)diff.remove.push(...a.roles.filter(r=>rosterRoles.includes(r)));
    preview.append(changes(diff));
    if(!isLive()&&(diff.add.length||diff.remove.length))preview.append(hint('Sync paused'));
   }
  }
  body.append(raw(joinText(a.display,'@'+a.username),'strong'),hint('Hidden from matching and approval requests.'),control,preview);
  foot.append(action('Cancel',()=>d.close()),save);
  input.onchange=draw;draw();d.showModal();
 }
 function review(root,a){
  const current=playerFor(a),media=div('fa-banner');
  const copy=profile?null:copyDiscordId(a);
  const links=profile?ui('details','fa-record-links',ui('summary','','Player links & access')):null;
  const findPlayer=action(a.player_key?'Edit links':'Link Hub player',()=>{
   if(profile)links.open=true;
   if(a.player_key&&linkedPlayers.isConnected){
    lookup.querySelector('.fa-contact-results:not([hidden]) .fa-icon')?.click();
    linkedPlayers.scrollIntoView({block:'center'});linkedPlayers.querySelector('button')?.focus({preventScroll:true});return;
   }
   const searchField=lookup.querySelector('input');
   if(!searchField.value)lookup.querySelector('.fa-roster-shortcut')?.click();
   searchField.focus({preventScroll:true});lookup.scrollIntoView({block:'center'});
  },'link','fa-find-player');
  const memberActions=div('fa-member-actions',a.quit_game&&!a.player_key?null:findPlayer);
  if(a.reachable||!a.protected)memberActions.append(action('Manage roles',()=>a.reachable?serverRoles(a):roleEditor(a),'shield','fa-manage'));
  media.append(memberAvatar(a,!!profile),div('fa-profile',tools(ui('h3','',discordProfile(a,a.display)),statusChip(visibleState(a))),tools(raw('@'+a.username),copy)),memberActions);
  root.append(media);
  const details=div('fa-body');root.append(details);
  const submitted=div('fa-submitted',div('fa-section-title',icon('discord',19),title('Discord request')));
  if(!a.ign)submitted.querySelector('h3').textContent='Discord profile';
  submitted.append(discordProfile(a,a.ign||a.display),raw(joinText(a.alliance,a.server?'Server '+a.server:'',a.game_id?'ID '+a.game_id:'' )||'No form submitted','small'));
  if(a.lang)submitted.append(tools(icon('globe',15),raw(languages[a.lang]||a.lang)));
  const match=div('fa-match-box'),comparison=div('fa-comparison',submitted,div('fa-bridge',icon('link',16)),match);
  const holder=div('fa-held',hint('Current roles'),...a.roles.map(r=>chip(r,'neutral')));
  if(!a.roles.length)holder.append(hint('None'));
  if(a.reachable&&!a.protected&&!isDemo){
   const kick=action('Kick from Discord',()=>removeMember(a,'kick'),'minus','fa-reject');
   kick.disabled=data.canKick!==true;
   holder.append(kick);
   if(data.canBan)holder.append(action('Ban from Discord',()=>removeMember(a,'ban'),'shield','fa-ban-action'));
   if(kick.disabled)holder.append(hint('Give Nova Family Access the Kick Members permission, then scan Discord.'));
  }
  if(a.global_name&&a.global_name!==a.display)submitted.append(raw(a.global_name,'small'));
  if(!isDemo&&canAskGameInfo(a,picks))submitted.append(action('Ask for game info',()=>askInfo(a),'mail','fa-text fa-game-open'));
  if(profile){
   details.append(discordFacts(a),holder);
   if(a.player_key&&a.player_key!==profile.key&&a.alts?.some(p=>p.key===profile.key))
    details.append(hint('This player is an alternate. Role changes affect the shared Discord account.'));
   if(a.result)details.append(hint('Last attempt · '+a.result));
  }
  if(a.quit_game){
   const restore=()=>{
    const submit=()=>setQuit(a,false,false);
    if(!a.player_key||a.profile_only)return submit();
    const active={...a,quit_game:false,quit_guest:false};
    const diff=data.approvedOnly?approvedPlan(active,current,data.settings):plan(active,current,data.settings);
    const detail=div('fa-confirm',hint(syncNote(active)),changes(diff));
    if(diff.add.includes('R4s'))detail.append(ui('p','fa-error','This role includes moderation or server management permissions.'));
    confirmAction({heading:'Mark active',summary:joinText(a.display,'@'+a.username),detail,label:'Mark active',submit});
   };
   const status=div('',ui('strong','',guestStatus(a)),hint('Hidden from matching and approval requests.'));
   status.setAttribute('role','status');
   details.append(div('fa-summary fa-return',status,
    tools(action('Edit Guest rule',()=>guestRule(a),'settings'),action('Mark active',restore,'check','primary'))));
   if(!a.player_key){details.append(submitted);if(!profile)details.append(holder);return}
  }else{
   holder.append(action('Quit game',()=>guestRule(a),'pause','fa-text fa-quit'));
  }
  const matches=picks(a),best=matches[0];
  let p=current?.departed?null:current;
  const target=profile&&!bannedPlayer(profile.key)&&data.players.find(p=>p.key===profile.key);
  if(profile&&!a.player_key)p=target||null;
  if(!profile&&!p&&!a.player_key&&['pending','unmatched'].includes(a.state)&&!Object.keys(a.manual||{}).length&&best&&!heldBy(a,best)&&best.score>=2&&best.score!==matches[1]?.score&&(!a.game_id||a.game_id===best.uid))p=best;
  const preview=div('fa-preview'),actions=div('fa-actions');
  const [rename,renameInput]=toggle('Sync nickname',a.state!=='approved'||a.rename),[lang,langInput]=toggle('Save language',true);
  const approve=action(a.state==='approved'?'Save link':'Approve & link',()=>decide('approve'),'check','primary');
  const proposed=()=>({...a,state:'approved',player_key:p?.key,rename:renameInput.checked,owner_link:true});
  const proposal=()=>data.approvedOnly?approvedPlan(proposed(),p,data.settings):plan(proposed(),p,data.settings);
  const profileOnly=profileOnlyFor(a);
  const multi=a.state==='approved'&&Array.isArray(a.alts)&&(data.approvedOnly||isDemo);
  const linkNote=a.quit_game?syncNote(a):profileOnly?protectedNote(a,current):'The primary sets the nickname and photo. Discord roles combine across players. Hub access stays separate.';
  let adding=multi;
  const options=div('fa-options',rename,lang);
  const linkedPlayers=div('fa-linked');
  const lookup=contactSearch(a,matches,()=>p,chosen=>{
   if(multi&&adding&&current?.name)return changeAlt('add_alt',chosen);
   p=chosen;renameInput.checked=p.key!==a.player_key||a.rename;paint();
   if(actions.isConnected)actions.scrollIntoView({block:'nearest'});
  },active=>{comparison.hidden=active;preview.hidden=active;actions.hidden=active;options.hidden=active;linkedPlayers.hidden=active});
  function changeAlt(command,player){
   const swap=command==='approve',remove=command==='remove_alt';
   const alts=remove?a.alts.filter(x=>x.key!==player.key):swap?a.alts.map(x=>x.key===player.key?current:x):[...a.alts,player];
   const primary=swap?player:current;
   const next={...a,alts,player_key:primary?.key,owner_link:true,follow_links:true,rename:swap||a.rename};
   const label=remove?'Remove alt':swap?'Make primary':'Add alt';
   const detail=div('fa-confirm',raw('@'+a.username,'strong'),hint('Primary'),raw(primary?.name||a.player_key,'strong'),
    hint(linkNote));
   if(player.alliance==='NvSP'||current?.alliance==='NvSP')detail.append(hint(rosterRule));
   detail.append(hint(remove?'This also removes the automatic profile link unless a manual link depends on it.':
    swap?'This account becomes the main on the linked player profiles.':'Both player profiles will show the main and alt.'));
   if(!profileOnly&&primary?.name){
    const diff=approvedPlan(next,primary,data.settings);
    detail.append(changes(diff));
    if(diff.add.includes('R4s'))detail.append(ui('p','fa-error','This role includes moderation or server management permissions.'));
   }
   if(!isLive())detail.append(hint(syncNote(a)));
   confirmAction({heading:label,summary:player.unavailable?player.key:nameInfo(player),label,detail,danger:remove,verify:!remove,
    submit:()=>request({command,id:a.id,revision:a.revision,value:{config:data.revision,player:player.key,version:player.version,
     primary:a.player_key,primaryVersion:current?.version,profileOnly,...(swap?{swap:true,rename:!profileOnly,saveLanguage:false,contactOnly:!!player.contactOnly}:{})}})});
  }
  if(multi){
   const add=action('Add alt',()=>mode(true),'plus'),replace=action('Replace primary',()=>mode(false),null,'fa-text');
   const prompt=hint('');
   function mode(alt){
    adding=alt;p=current;renameInput.checked=a.rename;paint();
    prompt.textContent=alt?'Add alt':'Replace primary';
    add.setAttribute('aria-pressed',String(alt));replace.setAttribute('aria-pressed',String(!alt));
    lookup.querySelector('input').focus();
   }
   adding=!!current?.name;
   add.disabled=!adding;add.setAttribute('aria-pressed',String(adding));replace.setAttribute('aria-pressed',String(!adding));
   prompt.textContent=adding?'Add alt':'Replace primary';
   lookup.prepend(prompt);
   linkedPlayers.append(div('fa-between',title('Linked players'),tools(replace,add)));
   for(const [index,member] of [current||{key:a.player_key,unavailable:true},...a.alts].entries()){
    const row=div('fa-link-row'),buttons=tools(),name=member.name||member.key;
    const identity=div('fa-link-identity',tools(raw(name,'strong'),ui('span','fa-chip '+(index?'neutral':'team'),index?'Alt':'Primary')),
     raw(joinText(member.alliance,member.server,member.rank,member.uid),'small'));
    if(accessEditors&&member.name&&!isDemo&&member.key!==profile?.key)buttons.append(action('Open profile',()=>openProfile(member),null,'fa-text'));
    if(accessEditors&&member.name)buttons.append(action('Hub access',()=>playerAccess(member),null,'fa-text'));
    if(index){
     if(member.name&&current?.name)buttons.append(action('Make primary',()=>changeAlt('approve',member),null,'fa-text'));
     buttons.append(action('Remove alt',()=>changeAlt('remove_alt',member),'minus','fa-icon fa-quiet'));
    }
    row.append(identity,buttons);linkedPlayers.append(row);
   }
   if(target&&adding&&!linked.has(target.key)){
    const addProfile=action('Add alt',()=>changeAlt('add_alt',target),'plus');
    addProfile.append(raw(target.name));linkedPlayers.append(addProfile);
   }
   linkedPlayers.append(hint(linkNote));
   if(a.nvsp?.active)linkedPlayers.append(rosterSummary(a));
  }
  function paint(){
   const result=matches.find(x=>x.key===p?.key);
   const info=div('fa-section-title',icon('users',18),title('Hub player'));
   match.replaceChildren(info);
   if(p){
    match.append(hubProfile(p),raw(joinText(p.alliance,p.server,p.rank,'ID '+(p.uid||p.key)),'small'));
    info.append(action('Copy game name',async()=>{
     try{await navigator.clipboard.writeText(p.name);toast('Game name copied.')}catch{toast(p.name)}
    },'copy','fa-icon fa-quiet'));
    if(current?.key===p.key)match.append(chip('Linked','green','link'));
    else if(a.game_id&&p.uid!==a.game_id)match.append(chip('Check player ID','amber'));
    else if(result)match.append(chip(result.reason,result.score>=2?'green':'amber'));
    else match.append(chip('Selected manually','neutral'));
   }else{
    match.append(hint(current?.departed?'Transferred to '+current.alliance:best?joinText(best.name,best.alliance,best.reason):'No player selected.'));
    if(heldBy(a,best))match.append(hint('Linked to @'+linked.get(best.key).username));
   }
   approve.disabled=!p;rename.hidden=!p;lang.hidden=!a.lang||a.state!=='pending'||!canSaveDiscordLanguage(p);
   if(a.quit_game){
    approve.hidden=!p||p.key===a.player_key;rename.hidden=lang.hidden=true;preview.replaceChildren(hint(syncNote(a)));return;
   }
   if(profileOnly){
    approve.textContent='Link profile';approve.hidden=!!a.player_key&&p?.key===a.player_key;
    rename.hidden=lang.hidden=true;preview.replaceChildren(hint(protectedNote(a,p)));return;
   }
   rename.hidden||=!data.settings.nicknames||a.player_key!==p?.key;approve.hidden=false;
   preview.replaceChildren(div('fa-section-title',icon('shield',18),title('Access preview')));
   const next=p?proposal():data.approvedOnly&&a.state==='approved'?approvedPlan(a,current,data.settings):plan(a,current,data.settings);
   const hasChanges=!!(next.add.length||next.remove.length||next.nick);
   if(p||hasChanges||current?.departed){
    preview.append(changes(next));approve.disabled||=!!next.conflict;
    if(!data.approvedOnly&&pausedFor(p))preview.append(hint(officerNote));
    if(a.lang)lang.firstElementChild.firstElementChild.textContent='Save '+(languages[a.lang]||a.lang);
   }else preview.append(hint('Select a Hub player to preview membership and nickname changes.'));
   if(a.protected||isDemo)return;
   if(p&&p.key!==a.player_key){
    if(!isLive())preview.append(hint('Link this player first. Then confirm nickname and role changes separately.'));
    else if(!pausedFor(p)){
     preview.append(hint(syncNote()));
     if(!data.settings.nicknames)preview.append(hint(nicknameNote));
    }
    if(a.player_key)return;
   }
   if(a.state==='approved'&&p?.key===a.player_key)approve.hidden=!data.settings.nicknames;
   const direct=tools();
   for(const [kind,label] of [['rename','Rename in Discord'],['clear_nick','Clear nickname'],['apply','Apply roles to Discord']]){
    if(kind==='apply'&&(combined(a)||p&&p.key!==a.player_key))continue;
    if(current?.contactOnly)continue;
    if(kind==='clear_nick'&&isLive()&&data.settings.nicknames&&a.rename&&a.state==='approved')continue;
    const change=manualChange(kind,a,current,data.settings);
    if(!change)continue;
    if(pausedFor(current))continue;
    if([...change.add,...change.remove].some(name=>!data.catalog.some(r=>r.managed&&r.name===name)))continue;
    direct.append(action(label,()=>{
     const detail=div('fa-confirm',raw('@'+a.username+' · '+a.id,'strong'));
     if(kind==='apply')detail.append(changes(change));
     else detail.append(raw(a.display+' → '+(change.nick||a.global_name||a.username),'strong'));
     detail.append(hint('Only this Nova Family account will change. Dig alerts stay as they are.'));
     confirmAction({heading:label,summary:'This sends a change to Discord now.',label,detail,
      submit:()=>request({command:kind,id:a.id,revision:a.revision,value:{config:data.revision,version:current?.version,change}})});
    },kind==='apply'?'shield':'edit',kind==='clear_nick'?'fa-text':'primary'));
   }
   if(direct.childElementCount)preview.append(direct);
  }
  renameInput.onchange=paint;
  const unlinkLabel=a.player_key?'Unlink player':'Mark unmatched';
  function decide(command){
   const yes=command==='approve',guest=command==='guest';
   if(yes&&!p)return;
   const [heading,summary,label]={
    approve:['Confirm player link',p?nameInfo(p):'','Approve link'],
    guest:['Set Guest access?','Clear the link and role overrides. Remove managed membership roles.','Set Guest'],
    decline:['Decline request?','Existing Discord access will stay the same.','Decline'],
    protect:[a.player_key?'Unlink player?':'Mark as unmatched?','The member returns to Unmatched. This clears role overrides and keeps their Discord roles and nickname.',unlinkLabel]
   }[command];
   const detail=div('fa-confirm',raw('@'+a.username+' · '+a.id,'strong'));
   if(command==='protect'&&current?.name)detail.append(raw(nameInfo(current),'strong'));
   if(yes&&!profileOnly||guest)detail.append(changes(yes?proposal():plan({...a,state:'guest',manual:{}},p,data.settings)));
   if(yes&&!profileOnly&&canSaveDiscordLanguage(p)&&a.lang&&a.state==='pending'&&langInput.checked)detail.append(hint('Preferred language · '+(languages[p.lang]||'Unset')+' → '+languages[a.lang]));
   if(yes&&(p?.alliance==='NvSP'||a.nvsp?.active))detail.append(hint(rosterRule));
   if(yes&&a.game_id&&a.game_id!==p.uid)detail.append(ui('p','fa-error','The submitted ID differs from this Hub record.'));
   if(guest&&a.nvsp_following)detail.append(hint('Guest also removes NvSP squad and profession roles.'));
   if(!yes&&a.alts?.length)detail.append(hint('This clears the Discord links. The player profiles stay linked.'));
   if(yes&&a.alts?.length&&a.player_key!==p.key)detail.append(hint('The linked alts will move to this main on their player profiles.'));
   if(yes&&!profileOnly&&proposal().add.includes('R4s'))detail.append(ui('p','fa-error','This role includes moderation or server management permissions.'));
   if(command!=='protect')detail.append(hint(profileOnly?protectedNote(a,p):yes&&p.contactOnly&&!a.alts?.length?'No alliance access will be granted.':syncNote(yes?proposed():{...a,player_key:null})));
   if(yes&&!profileOnly&&isLive()&&proposal().nick)detail.append(hint('Approving this link will update the server nickname automatically.'));
   if(yes&&isLive()&&!data.settings.nicknames)detail.append(hint(nicknameNote));
   confirmAction({heading,summary,detail,label,danger:!yes,verify:yes&&a.player_key!==p.key,submit:()=>request({command,id:a.id,revision:a.revision,
    value:{config:data.revision,...(yes?{player:p.key,version:p.version,contactOnly:!!p.contactOnly,profileOnly:!!profileOnly,rename:!profileOnly&&renameInput.checked,saveLanguage:!profileOnly&&canSaveDiscordLanguage(p)&&!!a.lang&&a.state==='pending'&&langInput.checked}:{})}})});
  }
  const editor=profile?links:details;
  if(profile){
   links.open=!linked.has(profile.key);
   details.append(links);
  }
  if(multi)editor.append(linkedPlayers);
  if(passportFor(a))editor.append(hint(passportFor(a).verified?'Verified for Dig alerts':'Passport handle'));
  editor.append(lookup,comparison);
  if(!profile){
   details.append(holder);
   if(a.result)details.append(hint('Last attempt · '+a.result));
  }
  if(!a.quit_game&&a.nickname_only&&!profileOnly)editor.append(hint(officerNote));
  editor.append(preview,options);paint();
  if(!a.protected&&a.state==='pending')actions.append(action('Decline',()=>decide('decline'),null,'fa-reject'));
  if(['approved','guest'].includes(a.state))actions.append(action(unlinkLabel,()=>decide('protect'),null,'fa-reject'));
  if(!a.quit_game&&!a.protected&&a.state!=='guest')actions.append(action('Set Guest',()=>decide('guest')));
  actions.append(approve);(profile?links:root).append(actions);
 }
 const lookupContacts=createDirectoryLookup();
 function contactSearch(a,matches,selected,choose,setSearching){
  const [bar,input]=search('Search all Hub contacts','Name, former name, ID, server or alliance');
  const list=div('fa-choices'),status=hint(''),pager=tools();
  const close=action('Close',()=>{reset();input.focus()},'close','fa-icon fa-quiet');
  const results=div('fa-contact-results',div('fa-between',status,pager,close),list);
  status.setAttribute('role','status');results.hidden=true;
  const browse=action('Browse all contacts',()=>{input.value='';load(0)},null,'fa-text');
  const quick=action('Suggestions',()=>{input.value='';start();show(matches,'Suggestions')},null,'fa-text');
  const links=tools(browse,matches.length?quick:null);
  // Discord roles are shortcuts for browsing, never evidence of identity.
  const hintedTeams=Object.entries(teams).filter(([tag,name])=>a.roles.includes(name)||a.roles.includes(tag)||a.alliance===tag);
  for(const [tag] of hintedTeams){
   const shortcut=action(tag,()=>{
    input.value='';start();
    const roster=data.players.filter(x=>x.alliance===tag&&x.server==='1616');
    roster.sort((x,y)=>Number(linked.has(x.key))-Number(linked.has(y.key))||x.name.localeCompare(y.name));
    show(roster,'Current rosters');status.append(' · ',raw(tag+' (1616)'));
   },'users','fa-text fa-roster-shortcut');
   links.prepend(shortcut);
  }
  const root=div('fa-contact-search',div('fa-between',title('Search all Hub contacts'),links),bar,
   hint('Includes former members and transfers.'),results);
  let timer,sequence=0;
  function reset(){
   clearTimeout(timer);sequence++;input.value='';list.replaceChildren();pager.replaceChildren();
   results.hidden=true;setSearching(false);
  }
  function start(){
   clearTimeout(timer);sequence++;list.replaceChildren();pager.replaceChildren();
   results.hidden=false;setSearching(true);status.textContent='Searching all contacts…';
   return sequence;
  }
  function show(items,label){
   status.textContent=items.length?label:'No matching players.';
   for(const p of items){
    const b=action('',()=>{reset();choose(p)},null,'fa-match');
    const other=heldBy(a,p);
    const banned=bannedPlayer(p.key);
    b.disabled=banned||!!other||linked.get(p.key)?.id===a.id;
    if(banned)b.classList.add('fa-blocked');
    const badge=other?chip('@'+other.username+' · Linked','amber'):p.contactOnly?ui('span','fa-chip neutral','Contact only'):
     p.reason?chip(p.reason,p.score>=2?'green':'amber'):ui('span','fa-chip team','Current');
    b.append(div('',raw(p.name,'strong'),raw(joinText(p.alliance,p.server,p.rank,p.uid||p.key),'small')),banned?banMarker():b.disabled&&!other?chip('Linked','green'):badge);
    b.setAttribute('aria-pressed',String(p.key===selected()?.key));list.append(b);
   }
   list.scrollTop=0;
  }
  async function load(page){
   if(!root.isConnected)return;
   const id=start(),query=input.value.trim(),match=searchFor(query);
   const local=()=>data.players.filter(p=>match([nameInfo(p),...searchable(p)]));
   if(isDemo){show(local(),'Current rosters');return}
   try{
    const result=await lookupContacts(JSON.stringify([query,page]),()=>id===sequence&&root.isConnected,
     ()=>call({action:'player-search',operation:'avr-policy',report:'discord-admin',command:'contacts',value:{query,page}}));
    if(id!==sequence||!root.isConnected)return;
    if(!result.allowed||!Array.isArray(result.contacts))throw Error();
    const rows=new Map(result.contacts.map(p=>[p.key,p]));
    // Preserve punctuation-insensitive roster matches for stylized in-game names.
    if(query&&page===0&&!result.more)for(const p of local())if(!rows.has(p.key))rows.set(p.key,p);
    show([...rows.values()],'All Hub contacts');
    if(page>0)pager.append(action('Previous',()=>load(page-1),'prev'));
    if(result.more)pager.append(action('Next',()=>load(page+1),'next'));
   }catch{
    if(id!==sequence||!root.isConnected)return;
    status.textContent='Contact search unavailable. Try again.';
    pager.append(action('Retry',()=>load(page),'refresh'));
   }
  }
  input.maxLength=120;
  input.oninput=()=>{
   if(!input.value.trim()){reset();return}
   start();timer=setTimeout(()=>load(0),250);
  };
  root.onkeydown=e=>{
   if(e.key==='Escape'&&!results.hidden){e.preventDefault();reset();input.focus()}
   if(e.key==='Enter'&&e.target===input){e.preventDefault();load(0)}
  };
  return root;
 }
 function roleLimit(r){
  return r.integration?'Managed by Discord':r.aboveBot?'At or above the bot':'Read only';
 }
 async function playerAccess(member){
  const {d,body,foot}=modalBox('Hub access');
  const content=div('fa-confirm',hint('Loading…'));
  body.append(raw(nameInfo(member),'strong'),content);
  foot.append(action('Close',()=>d.close()));d.showModal();
  try{
   const [logins,leaders]=await Promise.all([call({action:'hub-login-search',query:member.name}),
    call({action:'hub-staff-list'}),accessEditors.ready()]);
   if(!d.open)return;
   // Never open a login or leadership editor on a fuzzy name match.
   const accounts=logins.accounts.filter(x=>x.playerKey===member.key&&x.accountType!=='applicant_messenger');
   content.replaceChildren();
   if(!accounts.length)content.append(hint('No matching Hub login. Check Logins & passwords.'));
   for(const account of accounts){
    const leader=account.targetEmail&&leaders.staff.find(x=>x.email===account.targetEmail);
    content.append(div('fa-between',account.username?raw('@'+account.username,'strong'):hint('No password login yet'),
     action('Login & password',()=>{d.close();accessEditors.login(account)})));
    if(leader)content.append(div('fa-between',raw(joinText(leader.displayName,leader.role,leader.status,...leader.alliances||[]),'strong'),
     action('Leadership & Access',()=>{d.close();accessEditors.leadership(leader)})));
   }
  }catch{if(d.open)content.replaceChildren(hint('Could not load Hub access. Try again.'))}
 }
 function rosterSummary(a,dialog){
  const {wanted,change}=a.nvsp;
  const ready=isLive()&&a.reachable&&!a.roles.includes('Guest');
  const state=a.nvsp_manual?'Manual roles':!ready?'Sync paused':change.add.length||change.remove.length?'Pending':'Automatic';
  const heading=div('fa-between',title(rosterTitle),ui('span','fa-chip '+(state==='Automatic'?'green':'neutral'),state));
  const card=div('fa-policy fa-nvsp',heading,div('fa-line',div('fa-flow',...wanted.map(name=>chip(name,'team')))));
  if(!wanted.some(n=>n.endsWith(' Squad'))||!wanted.some(n=>n==='Engineer'||n==='War Leader'))
   card.append(hint('Check missing or tied Passport values.'));
  if(dialog){
   const manual=!a.nvsp_manual;
   const label=manual?'Pause for this member':'Follow roster';
   card.append(hint(rosterRule),action(label,()=>{
    dialog.close();
    request({command:'nvsp_mode',id:a.id,revision:a.revision,value:{config:data.revision,manual}});
   },'settings','fa-text'));
  }
  return card;
 }
 function serverRoles(a){
  const {d,body,foot}=modalBox('Manage roles',true),[bar,input]=search('Search roles');
  const list=div('fa-choices'),p=playerFor(a);
  const follows=!a.quit_game&&!a.profile_only&&(combined(a)||a.state==='approved'&&p?.name&&!a.protected&&!pausedFor(p));
  const has=r=>a.role_ids.includes(r.id);
  const roles=[...data.catalog].sort((x,y)=>Number(y.ownerAssignable)-Number(x.ownerAssignable)||Number(has(y))-Number(has(x))||x.name.localeCompare(y.name));
  function edit(r){
   const grant=!has(r),scheduled=!!(combined(a)?rolesForLinks(r.name):r.managed&&follows),label=grant?'Add role':'Remove role';
   const change={roleId:r.id,name:r.name,permissions:r.permissions,grant,confirmed:!!r.privileged};
   const detail=div('fa-confirm',raw(joinText(a.display,'@'+a.username,a.id),'strong'),changes({add:grant?[r.name]:[],remove:grant?[]:[r.name]}));
   const manual={...a.manual,[r.name]:grant?'grant':'deny'};
   if(scheduled){
    const next=rolePlan({...a,manual},p,{...data.settings,nicknames:false});
    if(next.conflict||grant&&r.name==='Guest'){
     toast('Resolve Guest and membership rules first.',true);
     d.close();return;
    }
    detail.append(hint('This sets a rule until you switch it back to Auto.'),hint(syncNote(a)));
   }else detail.append(hint('Only the selected role will change. The player link stays the same.'));
   if(a.nvsp?.active&&!a.nvsp_manual&&rosterRoles.includes(r.name))
    detail.append(hint('A manual change pauses squad and profession sync for this member.'));
   if(r.privileged)detail.append(ui('p','fa-error','This role includes moderation or server management permissions.'));
   if(r.name==='dig')detail.append(hint('This changes the Discord role only. Passport dig preferences stay unchanged.'));
   confirmAction({heading:label,summary:scheduled?'Update a synced role':'This sends a change to Discord now.',detail,label,
    danger:!grant||r.privileged,verify:r.privileged?'I reviewed the permissions and the selected member.':false,
    submit:()=>{d.close();request({command:scheduled?'roles':'set_role',id:a.id,revision:a.revision,value:{config:data.revision,...(scheduled?{manual,confirmed:!!r.privileged||rolesForLinks(r.name)}:{change})}})}});
  }
  function draw(){
   list.replaceChildren();
   const match=searchFor(input.value);
   for(const r of roles){
    if(!match([r.name,r.id]))continue;
    const held=has(r),text=held?'Remove':'Add';
    const info=div('',raw(r.name,'strong'),hint(held?'Assigned':'Not assigned'));
    if(r.privileged&&r.ownerAssignable)info.append(hint('Elevated permissions'));
    const line=div('fa-role-line',info);
    if(a.quit_guest&&rolesForLinks(r.name))line.append(hint('Automatic'));
    else if(r.ownerAssignable){
     const button=action(text,()=>edit(r),held?'minus':'plus',held?'fa-remove':'');
     button.setAttribute('aria-label',text+' '+r.name);line.append(button);
    }else line.append(hint(roleLimit(r)));
    list.append(line);
   }
   if(!list.children.length)list.append(hint('No matching roles.'));
  }
  body.append(div('fa-owner',memberAvatar(a),div('',raw(a.display,'strong'),raw('@'+a.username,'small'))),
   hint('Choose one role to add or remove. No player link is required.'),bar,list);
  if(a.nvsp?.active)bar.before(rosterSummary(a,d));
  if(a.quit_game)body.prepend(div('fa-summary',hint(syncNote(a)),action('Edit Guest rule',()=>{d.close();guestRule(a)},'settings','fa-text')));
  else if(!a.protected||combined(a))foot.append(action('Automatic role rules',()=>{d.close();roleEditor(a)},'settings','fa-text'));
  foot.append(action('Done',()=>d.close()));
  draw();input.oninput=draw;d.showModal();input.focus();
 }
 function roleEditor(a){
  const {d,body,foot}=modalBox('Automatic role rules',true),[bar,input]=search('Search roles');
  const manual={...a.manual},diff=div('fa-summary'),list=div('fa-choices'),current=playerFor(a);
  const save=action('Save role changes',()=>{
   const changeset=rolePlan({...a,manual},current,data.settings);
   if(changeset.conflict)return;
   const detail=div('fa-confirm',...Object.keys({...a.manual,...manual}).filter(r=>manual[r]!==a.manual[r])
    .map(r=>div('fa-between',raw(r),chip(({grant:'Always grant',deny:'Never grant'})[manual[r]]||'Automatic','neutral'))),changes(changeset),hint(syncNote(a)));
   confirmAction({heading:'Confirm role changes',summary:'@'+a.username+' · Overrides persist through roster updates.',detail,label:'Save changes',
    submit:()=>{d.close();request({command:'roles',id:a.id,revision:a.revision,value:{config:data.revision,manual}})}});
  },null,'primary');
  function update(){
   const change=rolePlan({...a,manual},current,data.settings);
   save.disabled=!!change.conflict||!Object.keys({...a.manual,...manual}).some(r=>manual[r]!==a.manual[r]);
   diff.replaceChildren(changes(change));
  }
  function draw(){
   list.replaceChildren();
   for(const r of data.catalog){
    if(!r.managed||combined(a)&&!rolesForLinks(r.name)||!r.name.toLowerCase().includes(input.value.toLowerCase().trim()))continue;
    const held=a.roles.includes(r.name);
    const line=div('fa-role-line',div('',raw(r.name,'strong'),hint(held?'Assigned':'Not assigned')));
    if(r.managed){
     const segment=div('fa-segment');
     for(const [key,text] of [['','Auto'],['grant','Grant'],['deny','Deny']]){
      const btn=action(text,()=>{
       if(key)manual[r.name]=key;else delete manual[r.name];
       for(const el of segment.children)el.setAttribute('aria-pressed',String(el===btn));
       update();
      });
      btn.dataset.rule=key;btn.setAttribute('aria-label',text+' '+r.name);btn.setAttribute('aria-pressed',String((manual[r.name]||'')===key));segment.append(btn);
     }
     line.append(segment);
    }else line.append(chip('Read only','neutral'));
    list.append(line);
   }
   if(!list.children.length)list.append(hint(data.catalog.length?'No matching roles.':'Role controls are available after the first bot scan.'));
  }
  body.append(div('fa-owner',memberAvatar(a),div('',raw(a.display,'strong'),raw('@'+a.username,'small'))),ui('p','','Auto follows the Hub. Grant and Deny keep your choice across roster changes.'),bar,list);
  for(const r of Object.keys(manual))if(!data.catalog.some(x=>x.name===r&&x.managed)){
   const b=action('Clear inactive override · '+r,()=>{delete manual[r];b.remove();update()},null,'fa-inactive');body.append(b);
  }
  const reset=action('Reset overrides',()=>{
   for(const key of Object.keys(manual))delete manual[key];
   for(const b of body.querySelectorAll('.fa-inactive'))b.remove();
   input.value='';draw();update();
  },'refresh','fa-text');
  input.oninput=draw;draw();update();body.append(diff);foot.append(reset,action('Cancel',()=>d.close()),save);d.showModal();
 }
 function settings(){
  const {d,body,foot}=modalBox('Automation settings');
  const inputs={},options=[
   ['welcome','Welcome prompt','Ask new arrivals to choose a language and submit their game details.'],
   ['sync','Role sync',data.approvedOnly?approvedNote:'Apply approved links and manual overrides to Discord.'],
   ['guest','Guest while waiting','Requires welcome prompts and role sync. Existing unmatched accounts keep their access.'],
   ['nicknames','Nickname sync','Use the in-game name on approved accounts that allow it. Requires role sync.']
  ];
  body.append(ui('p','fa-summary',data.approvedOnly?'Approved links only':syncNote()));
  const health=data.welcomeHealth;
  if(health&&health.status!=='ready'){
   const message=health.status==='visibility'?'Check that new members can see the welcome channel.':
    ['channel','permissions'].includes(health.status)?'Check the welcome channel and the bot’s permission to view and send messages.':
    'Check the Discord app, verification key and interactions endpoint.';
   body.append(ui('p','fa-summary',message));
  }
  const save=action('Save settings',()=>{
   const value=Object.fromEntries(Object.entries(inputs).map(([k,i])=>[k,i.checked]));
   const edits=options.filter(([k])=>value[k]!==data.settings[k]);
   confirmAction({heading:'Review automation',summary:syncNote(),detail:div('fa-confirm',...edits.map(([k,text])=>div('fa-between',text,chip(value[k]?'On':'Off',value[k]?'green':'neutral')))),
    label:'Apply settings',submit:()=>{d.close();request({command:'settings',revision:data.revision,value})}});
  },null,'primary');
  save.disabled=true;
  for(const [key,text,description] of options){
   const [el,input]=toggle(text,data.settings[key],description);inputs[key]=input;body.append(el);
   if(data.approvedOnly&&key==='guest')el.hidden=input.disabled=true;
   input.onchange=()=>save.disabled=!options.some(([k])=>inputs[k].checked!==data.settings[k]);
  }
  foot.append(action('Cancel',()=>d.close()),save);d.showModal();
 }
 function inventory(content){
  const policy=div('fa-card fa-padding',title('Automatic assignments'),hint(officerNote));
  const bots=data.catalog.find(r=>r.name==='Bots');
  if(bots?.botCount!=null)policy.append(div('fa-between',title('Nova Family Access'),chip(bots.accessBot?'In Bots':'Outside Bots',bots.accessBot?'green':'amber')));
  for(const tag of Object.keys(teams)){
   const base=defaults({alliance:tag,server:'1616',rank:'R3'}),leaders=defaults({alliance:tag,server:'1616',rank:'R4'}).slice(2);
   policy.append(div('fa-policy',title(tag),div('fa-line',hint('All members'),div('fa-flow',...base.map(n=>chip(n,'team')))),
    leaders.length?div('fa-line',hint('R4 / R5'),div('fa-flow',...leaders.map(n=>chip(n,'green','plus')))):null));
  }
  if(data.approvedOnly)policy.append(div('fa-policy',title(rosterTitle),hint(rosterRule),
   div('fa-line',div('fa-flow',...rosterRoles.map(name=>chip(name,'team'))))));
  policy.append(ui('p','fa-summary','Guest access is separate. Unverified ranks need review. Individual overrides take priority.'),action('Automation settings',settings,'settings'));
  const [bar,input]=search('Find a role'),items=div('fa-roles');
  function filter(){
   items.replaceChildren();
   for(const r of data.catalog.filter(r=>r.name.toLowerCase().includes(input.value.toLowerCase()))){
    const b=action('',()=>go('all',r.name),null,'fa-role-line');
    b.append(raw(r.name,'strong'),data.approvedOnly&&rosterRoles.includes(r.name)&&r.ownerAssignable?chip('NvSP','green'):chip(r.managed?'Synced':r.ownerAssignable?'Owner only':roleLimit(r),r.managed?'green':r.ownerAssignable?'team':'neutral'));
    if(r.botCount)b.append(hint(r.botCount+' 🤖'));
    if(r.count||!r.botCount)b.append(hint(String(r.count)),icon('next',15));
    else b.disabled=true;
    items.append(b);
   }
   if(!items.children.length)items.append(hint(input.value?'No matching roles.':'Connect the bot to see server roles.'));
  }
  input.oninput=filter;filter();
  content.append(div('fa-columns',policy,div('fa-card fa-padding',title('Discord roles'),hint('Choose a role to see its members. Channel permissions stay in Discord.'),bar,items)));
 }
 function activity(content,subject){
  const [bar,input]=search('Search activity','Search account or action'),list=div('fa-activity');
  content.append(div('fa-card fa-padding',div('fa-between',title('Recent activity'),bar),list));
  const names={set_role:'Owner role change',done:'Verified',failed:'Failed',stale:'Review required',unconfirmed:'Unconfirmed',approve:'Linked player',guest:'Set Guest',roles:'Updated roles',request:'Requested access',decline:'Declined request',settings:'Changed settings',planned:'Planned sync'};
  names.kick='Kick from Discord';names.ban='Ban from Discord';
  names.nvsp_mode='Role preferences saved.';names['nvsp sent']=rosterTitle;names['nvsp failed']='Squad or profession sync failed.';
  names.add_alt='Alt linked.';names.remove_alt='Alt removed.';
  names.quit_game='Quit game';names.quit_guest='Switch to Guest automatically';names.returned='Marked as active.';
  names['quit_guest failed']='Guest change failed. Check Activity.';names['quit_guest sent']='Guest change sent';
  function draw(){
   list.replaceChildren();
   for(const e of data.events||[]){
    if(subject&&e.subject!==subject)continue;
    const a=data.accounts.find(a=>a.id===e.subject),username=e.detail?.change?.username;
    const name=a?.display||(username?'@'+username:e.subject)||'Nova Family',event=e.event==='protect'?unlinkResult(e.detail?.previous):names[e.event]||e.event;
    if(!joinText(name,a?.username,e.actor,event,e.subject).toLowerCase().includes(input.value.trim().toLowerCase()))continue;
    const summary=ui('summary','fa-event',a?memberAvatar(a):icon('settings'),div('',raw(name,'strong'),hint(event)),hint(readable(e.at)),icon('down'));
    list.append(ui('details','',summary,div('fa-summary',raw(e.actor||(e.event==='request'?'Discord member':'Discord bot')),raw(JSON.stringify(e.detail,null,2),'pre'))));
   }
   if(!list.children.length)list.append(div('fa-empty',icon('activity',28),title(input.value?'No results':'No recent activity')));
  }
  input.oninput=draw;draw();
 }
 await request();
 if(profile)return;
 const entry=new URLSearchParams(location.search).get('discordMember');
 if(entry&&!isDemo&&data){
  const member=data.accounts.find(a=>a.id===entry||a.username.toLowerCase()===entry.toLowerCase());
  if(member){
   focused=member.id;render();
   host.querySelector('.fa-find-player')?.click();
  }else{query=entry;render()}
 }
 return async (id,command)=>{
  if(busy||!host.isConnected)return;
  resume=null;view='all';focused=id;query=state=role=team=queue='';
  if(data?.accounts.some(a=>a.id===id))render();else await request();
  const pane=host.querySelector('[data-reviewing]');
  if(pane?.dataset.reviewing!==id){toast('Member or access changed. Review the latest record.',true);return}
  if(command==='quit_game'){pane.querySelector('.fa-quit')?.click();return}
  const input=pane.querySelector('.fa-contact-search input');
  input?.focus({preventScroll:true});input?.scrollIntoView({block:'center'});
 };
}

import {languages,teams,defaults,plan,suggestions} from './discord-policy.mjs';
import {icon,ui,div,raw,action,field,toggle,chip,changes,search,modalBox,relative,avatar} from './discord-ui.mjs';
const stateLabels={pending:'Pending',approved:'Approved',unmatched:'Unmatched',declined:'Declined',guest:'Guest'};
const navItems=[['pending','Requests','inbox'],['all','Members','users'],['roles','Roles & permissions','shield'],['activity','Activity','activity']];
const teamOf=a=>a.alliance||'';
const readable=t=>new Date(t).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});
const joinText=(...text)=>text.filter(Boolean).join(' · ');
const nameInfo=p=>joinText(p.name,p.alliance,p.rank,p.uid||p.key);
const tools=(...items)=>div('fa-tools',...items);
const hint=t=>ui('small','',t);
const title=t=>ui('h3','',t);
function statusChip(state){
 return chip(stateLabels[state]||state,state==='approved'?'green':state==='pending'?'amber':'neutral');
}
function confirmAction({heading,summary,detail,label,submit,danger,verify}){
 const {d,body,foot}=modalBox(heading);
 body.append(ui('p','',summary),detail);
 const ok=action(label,()=>{d.close();submit()},danger?null:'check',danger?'fa-danger':'primary');
 if(verify){
  const box=ui('input');box.type='checkbox';ok.disabled=true;
  box.onchange=()=>ok.disabled=!box.checked;body.append(ui('label','fa-check',box,'I verified this player in game.'));
 }
 foot.append(action('Cancel',()=>d.close()),ok);d.showModal();
}
export async function mountDiscord(host,call){
 host.classList.add('fa-shell');
 let data,view='pending',busy=false,focused='',query='',state='',team='',role='',noticeTimer,activeList;
 const notice=div('fa-status'),box=div('fa-box');
 notice.setAttribute('role','status');notice.hidden=true;
 host.replaceChildren(notice,box);
 function toast(message,error=false){
  clearTimeout(noticeTimer);notice.hidden=false;notice.classList.toggle('error',error);
  notice.replaceChildren(icon(error?'activity':'check'),ui('span','',message),action('Dismiss',()=>notice.hidden=true,'close','fa-icon fa-quiet'));
  noticeTimer=setTimeout(()=>notice.hidden=true,error?8000:4200);
 }
 const isLive=()=>data.writable&&data.settings.sync&&data.catalog.some(r=>r.managed);
 const officersPaused=()=>data.catalog.some(r=>r.name==='R4s'&&!r.managed);
 const officerNote='Leadership sync is paused. Manage R4 and R5 access in Discord.';
 const playerFor=a=>data.players.find(p=>p.key===a.player_key)||data.departures?.find(p=>p.key===a.player_key);
 const actualTeam=a=>playerFor(a)?.alliance||teamOf(a);
 const isDemo=host.hasAttribute('data-preview');
 const syncNote=()=>isDemo?'Preview only. Changes reset on reload.':isLive()?'Discord updates on the next sync.':'Role sync is paused. Changes are saved in the Hub.';
 window.addEventListener('nova-discord-linked',()=>{if(host.isConnected)request()});
 async function request(body={}){
  if(busy)return;
  busy=true;box.inert=true;box.setAttribute('aria-busy','true');
  if(!data)box.append(div('fa-empty',icon('refresh'),title('Loading Nova Family…')));
  try{
   const next=await call({action:'player-search',operation:'avr-policy',report:'discord-admin',...body});
   if(next.conflict||next.duplicate||next.invalid){
    toast(next.duplicate?'That player already has a Discord link. Check Members.':next.conflict?'This record changed. Refresh to review the latest version.':'Check the selected player and settings.',true);return;
   }
   if(!next.allowed||!Array.isArray(next.accounts)||!Array.isArray(next.players))throw Error();
   data=next;
   if(body.command){
    const msg={roles:'Role preferences saved.',approve:'Player linked.',guest:'Guest access saved.',decline:'Request declined.',protect:'Management stopped.',settings:'Automation settings saved.'};
    toast(msg[body.command]+' '+(body.command==='decline'?'':syncNote()));
   }else if(box.querySelector('.fa-head'))toast(isDemo?'Sample directory refreshed.':'Hub records refreshed.');
   render();
  }catch{
   box.replaceChildren(div('fa-empty',title('Discord is unavailable'),hint('Check your Hub connection and owner access.'),action('Retry',()=>request(),'refresh')));
  }finally{box.inert=false;busy=false;box.removeAttribute('aria-busy')}
 }
 function go(key,roleFilter='',stateFilter=''){
  view=key;focused=query=team='';role=roleFilter;state=stateFilter;render();
 }
 function render(){
  activeList=null;
  const live=isLive(),last=data.lastScan?new Date(data.lastScan).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}):'';
  const sync=action(live?'Sync active':'Sync paused',settings,live?'check':'pause','fa-sync '+(live?'green':'amber'));
  sync.title='Open automation settings';
  const refresh=action('Refresh',()=>request(),'refresh','fa-icon');
  const head=div('fa-head',div('fa-mark',icon('discord',28)),div('fa-heading',
   tools(ui('h2','','Discord access'),sync),hint('Nova Family  /  '+(last?'Last scan '+last:'Awaiting first scan'))),
   tools(refresh,action('Settings',settings,'settings','fa-settings')));
  head.querySelector('.fa-settings').setAttribute('aria-label','Settings');
  const nav=div('fa-tabs');nav.setAttribute('role','navigation');nav.setAttribute('aria-label','Discord management');
  for(const [key,text,symbol] of navItems){
   const b=action(text,()=>go(key),symbol);b.setAttribute('aria-pressed',String(view===key));
   if(key==='pending')b.append(ui('span','fa-count',String(data.accounts.filter(a=>a.state===key).length)));
   nav.append(b);
  }
  const content=div('fa-content');box.replaceChildren(head,nav,content);
  if(view==='activity')return activity(content);
  if(view==='roles')return inventory(content);
  directory(content);
 }
 function directory(content){
  const pending=view==='pending',left=div('fa-left fa-card'),right=div('fa-detail fa-card'),list=div('fa-list');
  content.append(div('fa-grid',left,right));
  const [searchBox,input]=search(pending?'Search requests':'Search members','Search name, handle or ID');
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
  left.append(div('fa-list-title',title(pending?'Review queue':'Member directory'),count,show),searchBox,filters,list);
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
   const q=query.toLowerCase().trim();
   results=data.accounts.filter(a=>(!pending||a.state==='pending')&&(!state||a.state===state)&&(!role||a.roles.includes(role))&&(!team||team===actualTeam(a))&&
    (!q||[a.display,a.username,'@'+a.username,a.id,a.ign,a.game_id,playerFor(a)?.name,actualTeam(a),languages[a.lang],...a.roles].some(v=>v&&v.toLowerCase().includes(q))));
   count.textContent=String(results.length);list.replaceChildren();right.replaceChildren();pager.hidden=!results.length;
   show.classList.toggle('filtered',!!(state||team||role));
   for(const a of results){
    const b=action('',()=>{select(a);closeMobile()},null,'fa-person');
    const age=hint(relative(a.changed));age.title=a.changed?readable(a.changed):'';
    const meta=div('fa-person-meta',raw('@'+a.username),actualTeam(a)?chip(actualTeam(a),'team'):null);
    b.append(avatar(a),div('fa-person-info',div('fa-between',raw(a.display,'strong'),pending?age:statusChip(a.state)),meta));list.append(b);
   }
   if(!results.length){
    const filtering=!!(query||state||team||role);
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
 function review(root,a){
  const current=playerFor(a),media=div('fa-banner');
  const copy=action('Copy Discord ID',async()=>{
   try{await navigator.clipboard.writeText(a.id);toast('Discord ID copied.')}catch{toast('Discord ID · '+a.id)}
  },'copy','fa-icon fa-quiet');
  copy.title='Copy Discord ID · '+a.id;
  media.append(avatar(a),div('fa-profile',tools(raw(a.display,'h3'),statusChip(a.state)),tools(raw('@'+a.username),copy)),
   !a.protected?action('Manage roles',()=>roleEditor(a),'shield','fa-manage'):null);
  root.append(media);
  const details=div('fa-body');root.append(details);
  const submitted=div('fa-submitted',div('fa-section-title',icon('discord',19),title('Discord request')));
  if(!a.ign)submitted.querySelector('h3').textContent='Discord profile';
  submitted.append(raw(a.ign||a.display,'strong'),raw(joinText(a.alliance,a.server?'Server '+a.server:'',a.game_id?'ID '+a.game_id:'' )||'No form submitted','small'));
  if(a.lang)submitted.append(tools(icon('globe',15),raw(languages[a.lang]||a.lang)));
  const match=div('fa-match-box'),comparison=div('fa-comparison',submitted,div('fa-bridge',icon('link',16)),match);
  const holder=div('fa-held',hint('Current roles'),...a.roles.map(r=>chip(r,'neutral')));
  if(!a.roles.length)holder.append(hint('None'));
  const matches=suggestions(a,data.players),best=matches[0];
  let p=current?.departed?null:current;
  if(!p&&!a.player_key&&best&&best.score>=2&&best.score!==matches[1]?.score&&(!a.game_id||a.game_id===best.uid))p=best;
  const preview=div('fa-preview'),actions=div('fa-actions');
  const [rename,renameInput]=toggle('Sync nickname',a.rename),[lang,langInput]=toggle('Save language',true);
  const approve=action(a.state==='approved'?'Save link':'Approve & link',()=>decide('approve'),'check','primary');
  const proposed=()=>({...a,state:'approved',player_key:p?.key,rename:renameInput.checked});
  function pick(){
   selectPlayer(a,data.players,matches,p,chosen=>{p=chosen;paint()});
  }
  function paint(){
   const result=matches.find(x=>x.key===p?.key);
   const info=div('fa-section-title',icon('users',18),title('Hub player'));
   if(!a.protected&&p)info.append(action('Change',pick,null,'fa-text'));
   match.replaceChildren(info);
   if(p){
    match.append(raw(p.name,'strong'),raw(joinText(p.alliance,p.rank,'ID '+(p.uid||p.key)),'small'));
    if(current?.key===p.key)match.append(chip('Linked','green','link'));
    else if(a.game_id&&p.uid!==a.game_id)match.append(chip('Check player ID','amber'));
    else if(result)match.append(chip(result.reason+' match','green','check'));
    else match.append(chip('Selected manually','neutral'));
   }else{
    match.append(hint(current?.departed?'Transferred to '+current.alliance:matches.length>1?'Multiple candidates. Check the player ID.':'No unique match. Search the Hub roster.'));
    if(!a.protected)match.append(action(matches.length?'Review suggestions':'Search All Players',pick,'search','fa-match'));
   }
   approve.disabled=!p;rename.hidden=!p;lang.hidden=!a.lang||a.state!=='pending'||!p;
   renameInput.disabled=!data.settings.nicknames;
   preview.replaceChildren(div('fa-section-title',icon('shield',18),title('Access preview')));
   const next=p?plan(proposed(),p,data.settings):plan(a,current,data.settings);
   const hasChanges=!!(next.add.length||next.remove.length||next.nick);
   if(p||hasChanges||current?.departed){
    preview.append(changes(next));approve.disabled||=!!next.conflict;
    if(officersPaused()&&['R4','R5'].includes(p?.rank))preview.append(hint(officerNote));
    if(!data.settings.nicknames)rename.firstElementChild.firstElementChild.textContent='Nickname sync paused';
    if(a.lang)lang.firstElementChild.firstElementChild.textContent='Save '+(languages[a.lang]||a.lang);
   }else preview.append(hint('Select a Hub player to preview membership and nickname changes.'));
  }
  renameInput.onchange=paint;
  function decide(command){
   const yes=command==='approve',guest=command==='guest';
   if(yes&&!p)return;
   const [heading,summary,label]={
    approve:['Confirm player link',p?nameInfo(p):'','Approve link'],
    guest:['Set Guest access?','Clear the link and role overrides. Remove managed membership roles.','Set Guest'],
    decline:['Decline request?','Existing Discord access will stay the same.','Decline'],
    protect:['Stop managing this account?','Clear the link and overrides. Existing Discord roles will stay in place.','Stop managing']
   }[command];
   const detail=div('fa-confirm',raw('@'+a.username+' · '+a.id,'strong'));
   if(yes||guest)detail.append(changes(plan(yes?proposed():{...a,state:'guest',manual:{}},p,data.settings)));
   if(yes&&a.lang&&a.state==='pending'&&langInput.checked)detail.append(hint('Preferred language · '+(languages[p.lang]||'Unset')+' → '+languages[a.lang]));
   if(yes&&a.game_id&&a.game_id!==p.uid)detail.append(ui('p','fa-error','The submitted ID differs from this Hub record.'));
   detail.append(hint(yes&&officersPaused()&&['R4','R5'].includes(p.rank)?officerNote:syncNote()));
   confirmAction({heading,summary,detail,label,danger:!yes,verify:yes&&a.player_key!==p.key,submit:()=>request({command,id:a.id,revision:a.revision,
    value:{config:data.revision,...(yes?{player:p.key,version:p.version,rename:renameInput.checked,saveLanguage:!!a.lang&&a.state==='pending'&&langInput.checked}:{})}})});
  }
  details.append(comparison,holder);
  if(a.result)details.append(hint('Last attempt · '+a.result));
  if(a.protected){details.append(hint('Protected account or awaiting a roster scan. No changes available.'));paint();return}
  details.append(preview,div('fa-options',rename,lang));paint();
  if(a.state==='pending')actions.append(action('Decline',()=>decide('decline'),null,'fa-reject'));
  if(['approved','guest'].includes(a.state))actions.append(action('Stop managing',()=>decide('protect'),null,'fa-reject'));
  if(a.state!=='guest')actions.append(action('Set Guest',()=>decide('guest')));
  actions.append(approve);root.append(actions);
 }
 function selectPlayer(a,players,matches,selected,choose){
  const {d,body,foot}=modalBox('Choose a Hub player'),[bar,input]=search('Search All Players','Name, player ID or alliance'),list=div('fa-choices');
  body.append(raw(joinText(a.ign||a.display,a.game_id,a.alliance),'strong'),bar,list);
  const sorted=[...matches,...players.filter(p=>!matches.some(m=>m.key===p.key))];
  const draw=()=>{
   const q=input.value.trim().toLowerCase();list.replaceChildren();
   for(const p of sorted.filter(p=>[nameInfo(p),p.handle,...p.aliases||[]].some(x=>x?.toLowerCase().includes(q)))){
    const b=action('',()=>{choose(p);d.close()},null,'fa-match');
    b.append(div('',raw(p.name,'strong'),raw(joinText(p.alliance,p.rank,p.uid||p.key),'small')),p.reason?chip(p.reason,'green'):icon('next'));
    b.setAttribute('aria-pressed',String(p.key===selected?.key));list.append(b);
   }
   if(!list.childElementCount)list.append(hint('No matching players.'));
  };
  draw();input.oninput=draw;foot.append(action('Cancel',()=>d.close()));d.showModal();input.focus();
 }
 function roleEditor(a){
  const {d,body,foot}=modalBox('Manage roles',true),[bar,input]=search('Search roles');
  const manual={...a.manual},diff=div('fa-summary'),list=div('fa-choices'),current=playerFor(a);
  const save=action('Save role changes',()=>{
   const changeset=plan({...a,manual},current,data.settings);
   if(changeset.conflict)return;
   const detail=div('fa-confirm',...Object.keys({...a.manual,...manual}).filter(r=>manual[r]!==a.manual[r])
    .map(r=>div('fa-between',raw(r),chip(({grant:'Always grant',deny:'Never grant'})[manual[r]]||'Automatic','neutral'))),changes(changeset),hint(syncNote()));
   confirmAction({heading:'Confirm role changes',summary:'@'+a.username+' · Overrides persist through roster updates.',detail,label:'Save changes',
    submit:()=>{d.close();request({command:'roles',id:a.id,revision:a.revision,value:{config:data.revision,manual}})}});
  },null,'primary');
  function update(){
   const change=plan({...a,manual},current,data.settings);
   save.disabled=!!change.conflict||!Object.keys({...a.manual,...manual}).some(r=>manual[r]!==a.manual[r]);
   diff.replaceChildren(changes(change));
  }
  function draw(){
   list.replaceChildren();
   for(const r of data.catalog){
    if(!r.name.toLowerCase().includes(input.value.toLowerCase().trim()))continue;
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
  body.append(div('fa-owner',avatar(a),div('',raw(a.display,'strong'),raw('@'+a.username,'small'))),ui('p','','Auto follows the Hub. Grant and Deny keep your choice across roster changes.'),bar,list);
  for(const r of Object.keys(manual))if(!data.catalog.some(x=>x.name===r&&x.managed)){
   const b=action('Clear inactive override · '+r,()=>{delete manual[r];b.remove();update()});body.append(b);
  }
  input.oninput=draw;draw();update();body.append(diff);foot.append(action('Cancel',()=>d.close()),save);d.showModal();
 }
 function settings(){
  const {d,body,foot}=modalBox('Automation settings');
  const inputs={},options=[
   ['welcome','Welcome prompt','Ask new arrivals to choose a language and submit their game details.'],
   ['sync','Role sync','Apply approved links and manual overrides to Discord.'],
   ['guest','Guest while waiting','Requires welcome prompts and role sync. Existing unmatched accounts keep their access.'],
   ['nicknames','Nickname sync','Use the in-game name on approved accounts that allow it. Requires role sync.']
  ];
  body.append(ui('p','fa-summary',syncNote()));
  const save=action('Save settings',()=>{
   const value=Object.fromEntries(Object.entries(inputs).map(([k,i])=>[k,i.checked]));
   const edits=options.filter(([k])=>value[k]!==data.settings[k]);
   confirmAction({heading:'Review automation',summary:syncNote(),detail:div('fa-confirm',...edits.map(([k,text])=>div('fa-between',text,chip(value[k]?'On':'Off',value[k]?'green':'neutral')))),
    label:'Apply settings',submit:()=>{d.close();request({command:'settings',revision:data.revision,value})}});
  },null,'primary');
  save.disabled=true;
  for(const [key,text,description] of options){
   const [el,input]=toggle(text,data.settings[key],description);inputs[key]=input;body.append(el);
   input.onchange=()=>save.disabled=!options.some(([k])=>inputs[k].checked!==data.settings[k]);
  }
  foot.append(action('Cancel',()=>d.close()),save);d.showModal();
 }
 function inventory(content){
  const policy=div('fa-card fa-padding',title('Automatic assignments'),hint(officersPaused()?officerNote:'Every alliance member gets Member and their alliance role. R4 and R5 also get both leadership roles.'));
  const bots=data.catalog.find(r=>r.name==='Bots');
  if(bots?.botCount!=null)policy.append(div('fa-between',title('Nova Family Access'),chip(bots.accessBot?'In Bots':'Outside Bots',bots.accessBot?'green':'amber')));
  for(const tag of Object.keys(teams)){
   const base=defaults({alliance:tag,server:'1616',rank:'R3'}),leaders=defaults({alliance:tag,server:'1616',rank:'R4'}).slice(2);
   policy.append(div('fa-policy',title(tag),div('fa-line',hint('All members'),div('fa-flow',...base.map(n=>chip(n,'team')))),
    div('fa-line',hint('R4 / R5'),div('fa-flow',...leaders.map(n=>chip(n,'green','plus'))))));
  }
  policy.append(ui('p','fa-summary','Guest access is separate. Unverified ranks need review. Individual overrides take priority.'),action('Automation settings',settings,'settings'));
  const [bar,input]=search('Find a role'),items=div('fa-roles');
  function filter(){
   items.replaceChildren();
   for(const r of data.catalog.filter(r=>r.name.toLowerCase().includes(input.value.toLowerCase()))){
    const b=action('',()=>go('all',r.name),null,'fa-role-line');
    b.append(raw(r.name,'strong'),chip(r.managed?'Managed':'Read only',r.managed?'green':'neutral'));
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
 function activity(content){
  const [bar,input]=search('Search activity','Search account or action'),list=div('fa-activity');
  content.append(div('fa-card fa-padding',div('fa-between',title('Recent activity'),bar),list));
  const names={approve:'Linked player',guest:'Set Guest',protect:'Stopped managing',roles:'Updated roles',request:'Requested access',decline:'Declined request',settings:'Changed settings',planned:'Planned sync'};
  function draw(){
   list.replaceChildren();
   for(const e of data.events){
    const a=data.accounts.find(a=>a.id===e.subject),name=a?.display||e.subject||'Nova Family',event=names[e.event]||e.event;
    if(!joinText(name,a?.username,e.actor,event,e.subject).toLowerCase().includes(input.value.trim().toLowerCase()))continue;
    const summary=ui('summary','fa-event',a?avatar(a):icon('settings'),div('',raw(name,'strong'),hint(event)),hint(readable(e.at)),icon('down'));
    list.append(ui('details','',summary,div('fa-summary',raw(e.actor||(e.event==='request'?'Discord member':'Discord bot')),raw(JSON.stringify(e.detail,null,2),'pre'))));
   }
   if(!list.children.length)list.append(div('fa-empty',icon('activity',28),title(input.value?'No results':'No recent activity')));
  }
  input.oninput=draw;draw();
 }
 await request();
}

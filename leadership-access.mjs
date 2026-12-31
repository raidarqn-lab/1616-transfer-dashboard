import {adaptGrid,monogram,banner,cell,controls,counterStrip,grid,glyph,locale,reportButton,setView,statusPill,updateCounters} from './admin-directory.mjs?v=1';
import {showPlayerPortrait} from './roster-photo.mjs?v=2';
import {allianceKey,allianceTag} from './alliance-names.mjs?v=1';
import {createReadCache} from './hub-read-cache.mjs?v=1';
import {setupLeaderInvitations} from './leader-invitations.js?v=leadership-1';

const tools = [
 ['bounties','Score Reviews','score'], ['events','Events','calendar'],
 ['announcements','Announcements','megaphone']
];
const roles = {r4:'Alliance leader',alliance_admin:'Alliance manager',master:'Master administrator'};
const fields = {hubAccess:'Alliance Hub',role:'Hub role',alliances:'Alliances',...Object.fromEntries(tools.map(([key,label])=>[key,label])),transferAccess:'Transfer Portal',leadershipAdmin:'Admin'};
const normalize = value=>String(value??'').trim().toLowerCase();
const rosterLogin = email=>normalize(email).endsWith('@members.join1616.invalid');
const nameOf = item=>item.displayName&&item.displayName!=='Leadership'?item.displayName:
 rosterLogin(item.email)?'Roster login':item.email?.split('@')[0]||'Leadership';
const labelTags = tags=>tags.map(allianceTag).join(', ');
const valueLabel = (key,value)=>key==='role'?roles[value]:key==='alliances'?labelTags(value):value?'Enabled':'Disabled';
const isActive = item=>item.status==='active';
const isMaster = item=>item.role==='master';
const isOwner = item=>!!item?.accountsManage;
const enabled = item=>isActive(item)||item.transferAccess;
const matchesFilter = (item,filter)=>filter==='review'?rankWarning(item):filter==='admin'?isActive(item)&&(isMaster(item)||item.leadershipAdmin):
 filter==='transfer'?item.transferAccess:filter==='active'?enabled(item):!enabled(item);

// A player may have several permission records. A matching display name or
// email prefix is never evidence that two people share an identity.
const legacyLogin = email=>normalize(email).endsWith('@leadership.join1616.invalid');
const identityKey = item=>item.playerKey?'player:'+item.playerKey:'login:'+normalize(item.email);
const samePerson = (a,b)=>!!a&&!!b&&identityKey(a)===identityKey(b);
const rankOf = item=>item.rosterRank==='R3'&&item.r3Plus?'R3+':item.rosterRank||'';
const personName = item=>item.playerName||nameOf(item);
const loginOrder = item=>!enabled(item)?8:item.primaryLogin===item.email?-1:isOwner(item)?0:isMaster(item)?1:item.leadershipAdmin?2:
 item.passwordLogin?3:legacyLogin(item.email)?6:rosterLogin(item.email)?5:4;
const rankWarning = item=>isActive(item)&&item.role==='r4'&&
 (!['R3+','R4','R5'].includes(rankOf(item))||!item.alliances?.some(tag=>normalize(tag)===normalize(item.rosterAlliance)));

export function leaderGroups(staff,filter='active',query=''){
 const byPlayer=new Map();
 const term=normalize(query);
 for(const item of staff){
  const key=identityKey(item);
  if(!byPlayer.has(key))byPlayer.set(key,[]);
  byPlayer.get(key).push(item);
 }
 return [...byPlayer.values()].map(rows=>rows.sort((a,b)=>loginOrder(a)-loginOrder(b)))
  .filter(rows=>rows.some(item=>matchesFilter(item,filter)))
  .filter(rows=>!term||rows.some(item=>normalize([
   nameOf(item),item.playerName,item.linkedPassword?'@'+item.linkedPassword.username:'',item.username?'@'+item.username:'',rankOf(item),
   ...(item.alliances||[]).map(allianceTag),rosterLogin(item.email)||legacyLogin(item.email)?'':item.email
  ].join(' ')).includes(term)))
  .map(rows=>({primary:rows.find(item=>matchesFilter(item,filter)),rows}));
}

export function parseAlliances(text){
 const tags=new Map();
 for(const raw of text.split(',')){
  const tag=allianceKey(raw.trim()), key=normalize(tag);
  if(key&&!tags.has(key))tags.set(key,key==='nvsp'?'NvSP':tag);
 }
 return [...tags.values()];
}

// Keep the owner flag out of the editable controls and preserve existing grants.
export function permissions(item){
 return {hubAccess:item.status!=='revoked',leadershipAdmin:!!item.leadershipAdmin,role:item.role,alliances:parseAlliances((item.alliances||[]).join(',')),
  bounties:!!item.bounties,events:!!item.events,announcements:!!item.announcements,
  transferAccess:!!item.transferAccess,accountsManage:!!item.accountsManage};
}
export function changes(before,after){
 return Object.keys(fields).filter(key=>!before||JSON.stringify(before[key])!==JSON.stringify(after[key]));
}

// A name, a transfer login and a member password are different identifiers.
// Only expose member actions for one exact leader AND one current roster player.
export function resolveMember(email,results,roster){
 const candidates=results.filter(a=>!a.accountType&&normalize(a.targetEmail)===normalize(email));
 if(!email||candidates.length!==1)return {message:'Could not verify the linked player.'};
 const [link]=candidates;
 if(!link.playerKey)return {message:'No linked player'};
 const matches=roster.filter(a=>a.playerKey===link.playerKey);
 if(!matches.length)return {message:'Not on the current NvSP roster'};
 const [account]=matches;
 if(matches.length!==1||(link.id||null)!==(account.id||null)||!['needs_setup','active','disabled'].includes(account.state)
  ||!!account.id===(account.state==='needs_setup'))return {message:'Could not verify the linked player.'};
 return {account};
}

const paths={
 shield:'M12 2 3.8 5.5V11c0 5.1 3.8 8.6 8.2 11 4.4-2.4 8.2-5.9 8.2-11V5.5Z M8.5 11.7l2.4 2.4 4.8-5',
 transfer:'M3 7h17l-4-4m4 14H3l4 4M20 7l-4 4M3 17l4-4',
 members:'M3 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm4-3.5a4 4 0 0 1 0 7.2M18 14.5q3 1 3 4V20',
 add:'M15 20v-1a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v1M12.5 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM19 8v6m-3-3h6',
 link:'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.8 1.8M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.8-1.8',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6',
 refresh:'M20.5 10A8.5 8.5 0 0 0 5 7l-2 3m0-6v6h6m-5.5 4A8.5 8.5 0 0 0 19 17l2-3m0 6v-6h-6',
 score:'M8 5H6a2 2 0 0 0-2 2v13a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V7a2 2 0 0 0-2-2h-2M8 3h8v4H8z M8 14l2.5 2.5L16 11',
 calendar:'M4 5h16a1 1 0 0 1 1 1v14H3V6a1 1 0 0 1 1-1ZM3 10h18M8 3v4m8-4v4M8 14h1m3 0h1m3 0h1m-9 3h1m3 0h1',
 megaphone:'M3 9h5l11-5v14L8 14H3ZM8 9v5m-3 0 2 6h3l-2-6m14-5v4',
 lock:'M5 10h14v11H5ZM8 10V7a4 4 0 1 1 8 0v3m-4 5v2',
 close:'M6 6l12 12M6 18 18 6',check:'m5 12 4 4L19 6',
 trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
 edit:'M4 16 16 4a2.8 2.8 0 0 1 4 4L8 20l-5 1zM14 6l4 4',
 chevron:'m6 9 6 6 6-6'
};
const icon = name=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
const emblem = name=>`<span class="la-icon la-${name}">${icon(name)}</span>`;
const control = (id,label)=>`<button type="button" class="la-toggle" role="switch" id="${id}" aria-label="${label}" aria-checked="false"><span></span></button>`;
const $ = id=>document.getElementById(id);
function element(tag,cls,text){
 const node=document.createElement(tag);
 node.className=cls;
 if(text!=null)node.textContent=text;
 return node;
}
function literal(text,cls=''){
 const node=element('span',cls,text);
 node.translate=false;
 node.dir='auto';
 return node;
}
function action(label,fn,cls=''){
 const node=element('button',cls,label);
 node.type='button';
 node.onclick=fn;
 return node;
}
function avatar(item){
 const name=nameOf(item);
 const node=literal(null,'la-avatar');
 showPlayerPortrait(node,{key:item.playerKey});
 monogram(node,personName(item));
 node.dataset.color=String([...name].reduce((sum,c)=>sum+c.codePointAt(0),0)%5);
 return node;
}
const accessFilters=owner=>[
 ['active','Active'],['review','Review'],['transfer','Transfer'],
 ...(owner?[['admin','Admin']]:[]),['revoked','Revoked']
];
export function accessReport(groups,owner,filter){
 // Each metric counts a matching person once even when several logins grant it.
 const count=predicate=>groups.filter(group=>group.rows.some(row=>(!filter||matchesFilter(row,filter))&&predicate(row))).length;
 return {title:'Leadership & Access',total:groups.length,metrics:[
  ['Alliance Hub',count(isActive)],['Transfer Portal',count(row=>row.transferAccess)],
  ...(owner?[['Admin',count(row=>matchesFilter(row,'admin'))]]:[]),
  ['Review',count(rankWarning)],
  ...tools.map(([key,label])=>[label,count(row=>isActive(row)&&row[key])])
 ]};
}
function shell(owner){
 return banner('Leadership &amp; Access',
  '<button type="button" id="la-invite" '+(owner?'':'hidden')+'>'+icon('link')+'Invite by link</button>'+
  '<button type="button" class="primary" id="la-add" '+(owner?'':'hidden')+'>'+icon('add')+'Add leader</button>')+
  counterStrip(accessFilters(owner),'Account status')+
  controls({searchId:'hub-staff-filter',placeholder:'Search username or alliance',refreshId:'la-refresh',
   sorts:[['default','Sort by'],['name','Member A–Z'],['rank','Member Rank'],['alliance','Alliance'],['role','Hub role']],
   views:[['directory','Directory'],['table','Table']]})+
 `<div class="la-notice" role="status" id="la-status"></div>
 <div class="la-layout">
  <section class="la-roster" aria-labelledby="la-directory">
   <div class="la-line la-find"><h2 id="la-directory">Leadership accounts</h2><span id="la-total"></span></div>
   <div id="hub-staff-rows"></div>
   <button type="button" id="la-names" ${owner?'':'hidden'}>${icon('edit')}Entry names &amp; player links</button>
  </section>
  <div id="la-pane"></div>
 </div><div class="hub-directory-grid" id="la-grid" hidden></div>`;
}
function editorMarkup(){
 return `<div class="la-person">
  <div id="la-avatar"></div><div class="la-who"><h2 id="hub-account-email" translate="no" dir="auto"></h2><div id="la-meta"></div></div>
  <button type="button" id="la-close" class="la-quiet" aria-label="Close">${icon('close')}</button>
 </div>
 <div class="la-sections">
  <section id="la-linked" class="la-card" hidden>
   <h3>Linked logins</h3>
   <p id="la-linked-help"></p>
   <div id="la-linked-rows"></div>
  </section>
  <p id="la-rank-warning" hidden>Check this login against the current roster.</p>
  <label id="leader-login-fields">Leader’s portal sign-in email<input id="leader-login-email" type="email" required autocomplete="off" placeholder="Email used to sign in to the portal"></label>
  <section class="la-card la-hub">
   <div class="la-line">${emblem('shield')}<h3>Alliance Hub</h3><div class="la-switch-label"><span id="la-state"></span>${control('hub-enabled','Alliance Hub')}</div></div>
   <div id="la-hub-fields"><div class="la-fields">
    <label class="la-role-field"><span class="la-field-title">Hub role</span><select id="hub-role">${Object.entries(roles).map(([key,label])=>`<option value="${key}">${label}</option>`).join('')}</select></label>
    <div class="la-alliances">
     <span class="la-field-title" id="la-tags-label">Alliances</span>
     <button type="button" id="la-tags" aria-labelledby="la-tags-label la-chips" aria-expanded="false" aria-controls="la-picker"><span id="la-chips"></span>${icon('chevron')}</button>
     <div id="la-picker" hidden>
      <div id="la-choices" role="group" aria-labelledby="la-tags-label"></div>
      <label>Alliance tags<input id="hub-alliances" placeholder="NvSP, BaDa" autocomplete="off" aria-describedby="la-tag-hint"></label>
      <p id="la-tag-hint">Separate alliance tags with commas.</p>
      <button type="button" id="la-done" class="primary">Done</button>
     </div>
    </div>
   </div>
   <div class="la-options">${tools.map(([key,label,symbol])=>`<div class="la-option">${icon(symbol)}<span>${label}</span>${control('hub-'+key,label)}</div>`).join('')}</div></div>
  </section>
  <section class="la-card la-compact la-transfer-card">
   ${emblem('transfer')}<div><h3>Transfer Portal</h3><p>Access to private transfer operations.</p></div>
   <div class="la-switch-label"><span id="la-transfer-state"></span>${control('hub-transfer','Transfer Portal')}</div>
  </section>
  <section class="la-card la-compact" id="la-admin-card">
   ${emblem('lock')}<div><h3>Admin</h3><p id="la-admin-info"></p></div>
   <div class="la-switch-label"><span id="la-admin-state"></span>${control('hub-admin','Admin')}</div>
  </section>
  <section class="la-card la-compact" id="la-member-card">
   ${emblem('members')}<div><h3>Logins &amp; passwords</h3><p id="la-member-info" role="status"></p></div>
   <div class="la-actions" id="la-member-actions"></div>
  </section>
 </div>
 <div class="la-footer">
  <div class="la-actions la-access-actions">
   <button type="button" id="hub-revoke"></button>
   <button type="button" class="la-revoke" id="hub-delete" hidden>${icon('trash')}Delete access</button>
  </div>
  <div class="la-actions"><button type="button" id="la-reset">Discard changes</button><button type="submit" class="primary" id="hub-save-access"></button></div>
 </div>`;
}

function createDialog(id,title){
 const dialog=element('dialog','la-ui la-modal');
 dialog.id=id;
 dialog.setAttribute('aria-label',title);
 dialog.innerHTML=`<div class="la-modal-title"><h2>${title}</h2><button class="la-quiet" type="button" aria-label="Close">${icon('close')}</button></div><div class="la-body"></div>`;
 dialog.querySelector('button').onclick=()=>dialog.close();
 document.body.append(dialog);
 return dialog;
}

export function mountLeadership(panel,{call,members,owner,openProfile}){
 let names,invite;
 if(owner){
  names=createDialog('la-names-dialog','Entry names & player links');
  names.querySelector('.la-body').append($('admin-identities'));
  const invitations=createDialog('la-invite-dialog','Create an access link');
  invite=setupLeaderInvitations({call,host:invitations.querySelector('.la-body')});
 }
 const modal=element('dialog','la-ui la-modal');
 modal.id='admin-leader-dialog';
 modal.setAttribute('aria-labelledby','hub-account-email');
 document.body.append(modal);
 const editor=element('form','la-editor');
 editor.id='hub-account-panel';
 editor.innerHTML=editorMarkup();
 panel.classList.add('la-ui','ad-ui');
 panel.dataset.view='directory';
 panel.innerHTML=shell(owner);
 const list=$('hub-staff-rows'),search=$('hub-staff-filter'),pane=$('la-pane');
 pane.append(editor);
 $('la-linked').after($('la-member-card'));
 editor.hidden=true;
 const role=$('hub-role'),tags=$('hub-alliances'),login=$('leader-login-email');
 const hub=$('hub-enabled'),admin=$('hub-admin');
 $('la-admin-card').hidden=$('la-member-card').hidden=!owner;
 const transfer=$('hub-transfer'),save=$('hub-save-access'),revoke=$('hub-revoke'),remove=$('hub-delete');
 const toggles=[...editor.querySelectorAll('[role=switch]')];
 const checked=node=>node.getAttribute('aria-checked')==='true';
 const setChecked=(node,on)=>node.setAttribute('aria-checked',String(on));
 const filters=[...panel.querySelectorAll('[data-filter]')];
 const picker=$('la-picker'),tagButton=$('la-tags');
 const rosterCache=createReadCache({limit:1,ttl:15000});
 function togglePicker(open){
  picker.hidden=!open;
  tagButton.setAttribute('aria-expanded',String(open));
  if(!open)return;
  const options=parseAlliances(['NvSP','BaDa',...staff.flatMap(s=>s.alliances||[]),...parseAlliances(tags.value)].join(','));
  const choices=options.map(key=>{
   const button=action(allianceTag(key),()=>{
    const values=parseAlliances(tags.value);
    tags.value=labelTags(values.some(v=>normalize(v)===normalize(key))?values.filter(v=>normalize(v)!==normalize(key)):[...values,key]);
    tags.setCustomValidity('');
    sync();
   });
   button.dataset.key=normalize(key);
   button.translate=false;
   return button;
  });
  $('la-choices').replaceChildren(...choices);
  sync();
 }
 tagButton.onclick=()=>togglePicker(picker.hidden);
 $('la-done').onclick=()=>{togglePicker(false);tagButton.focus()};
 picker.onkeydown=event=>{
  if(event.key==='Escape'||(event.target===tags&&event.key==='Enter')){
   event.preventDefault();event.stopPropagation();$('la-done').click();
  }
 };
 document.addEventListener('pointerdown',e=>{
  if(!picker.hidden&&!e.target.closest('.la-alliances'))togglePicker(false);
 });
 picker.parentElement.addEventListener('focusout',e=>{
  if(e.relatedTarget&&!picker.parentElement.contains(e.relatedTarget))togglePicker(false);
 });
 const compact=()=>getComputedStyle(pane).display==='none';
 let staff=[],filter='active',selected=null,editing=null,before=null;
 let dirty=false,loadVersion=0,memberVersion=0,ready=false;
 const status=(message='',error=false)=>{
  const el=$('la-status');
  el.classList.toggle('la-error',error);
  el.textContent=message;
 };
 const openNames=()=>names.showModal();
 $('la-names').onclick=openNames;
 $('la-invite').onclick=invite;

 function review({title,subject,description,rows=[],details,confirmLabel,danger=false,onConfirm}){
  const dialog=createDialog('la-review',title);
  const body=dialog.querySelector('.la-body');
  if(subject)body.append(literal(subject,'la-subject'));
  if(description)body.append(element('p','',description));
  if(details)body.append(details);
  if(rows.length){
   const summary=element('dl','la-summary');
   for(const [key,oldValue,newValue] of rows){
    const values=element('dd','');
    if(oldValue!=null)values.append(element('del','',oldValue));
    values.append(element('strong','',newValue));
    if(key==='alliances')values.translate=false;
    summary.append(element('dt','',fields[key]||key),values);
   }
   body.append(summary);
  }
  const error=element('p','la-error');
  error.setAttribute('role','alert');
  body.append(error);
  const actions=element('div','la-actions');
  const cancel=action('Cancel',()=>dialog.close());
  let busy=false;
  const submit=action(confirmLabel,async()=>{
   if(busy)return;
   busy=true;
   dialog.querySelectorAll('button').forEach(b=>b.disabled=true);
   dialog.setAttribute('aria-busy','true');
   error.textContent='';
   try{
    await onConfirm();
    dialog.close();
   }catch(e){
    busy=false;
    dialog.removeAttribute('aria-busy');
    error.textContent=e.message;
    dialog.querySelectorAll('button').forEach(b=>b.disabled=false);
    cancel.focus();
   }
  },danger?'la-danger':'primary');
  actions.append(cancel,submit);
  dialog.append(actions);
  dialog.oncancel=e=>{if(busy)e.preventDefault()};
  dialog.onclose=()=>dialog.remove();
  dialog.showModal();
  cancel.focus();
 }
 function leave(next){
  if(!dirty)return next();
  review({title:'Discard unsaved changes?',subject:editing?nameOf(editing):login.value,
   confirmLabel:'Discard changes',danger:true,onConfirm:()=>{dirty=false;next()}});
 }
 const sort=panel.querySelector('.ad-sort'),compare=$('la-grid');
 adaptGrid(compare,1000);
 function groups(){
  const rows=leaderGroups(staff,filter,search.value);
  if(sort.value==='default')return rows;
  const collator=new Intl.Collator(locale(),{numeric:true,sensitivity:'base'});
  const field={rank:row=>rankOf(row)||'',role:row=>row.role,alliance:row=>labelTags(row.alliances||[])}[sort.value];
  return rows.sort(({primary:a},{primary:b})=>{
   const x=field?.(a),y=field?.(b);
   const order=!!x!==!!y?x?-1:1:field?collator.compare(x,y)*(sort.value==='rank'?-1:1):0;
   return order||collator.compare(personName(a),personName(b));
  });
 }
 function showTable(items){
  const labels=['Leader','Hub role','Alliances','Score Reviews','Events','Announcements','Transfer Portal','Action'];
  const table=grid(labels,'ad-permissions');
  const flag=on=>{
   const state=statusPill(on?'Enabled':'Disabled',on?'good':'off');
   state.setAttribute('title',window.NovaHubI18n?.t(state.textContent)||state.textContent);
   return state;
  };
  for(const {rows} of items){
   // Keep separate grants separate. Never project one login's rights onto another.
   for(const item of rows.filter(row=>matchesFilter(row,filter))){
    const row=table.tBodies[0].insertRow();
    const edit=()=>leave(()=>choose(item,true));
    const name=action('',edit,'ad-link');
    name.append(literal(personName(item)));
    const identity=cell(row,labels[0],name);
   name.prepend(avatar(item));
    if(rows.length>1)identity.append(loginName(item));
    cell(row,labels[1],element('span','',isActive(item)?roles[item.role]:item.transferAccess?'Transfer only':'Revoked'));
    cell(row,labels[2],literal(isActive(item)?labelTags(item.alliances||[])||'—':'—'));
    tools.forEach(([key],i)=>cell(row,labels[i+3],flag(isActive(item)&&item[key])));
    cell(row,labels[6],flag(item.transferAccess));
    cell(row,labels[7],action('Manage',edit));
   }
  }
  compare.replaceChildren(table);
 }
 sort.onchange=()=>paintList();
 for(const btn of panel.querySelectorAll('[data-ad-view]'))btn.onclick=()=>{
  if(panel.dataset.view===btn.dataset.adView)return;
  leave(()=>{
   if(dirty)showEditor(editing,false);
   setView(panel,btn.dataset.adView);
   compare.hidden=panel.dataset.view!=='table';
   panel.querySelector('.la-layout').hidden=!compare.hidden;
   paintList();
   if(compare.hidden)choose(choice(matching(),selected)||matching()[0]||null);
  });
 };
 reportButton(panel,()=>({...accessReport(groups(),owner,filter),scope:accessFilters(owner).find(([id])=>id===filter)[1]}));
 function matching(){return groups().map(g=>g.primary)}
 function choice(items,item){return items.find(row=>samePerson(row,item))}
 function paintList(){
  updateCounters(filters,filter,key=>leaderGroups(staff,key).length);
  const items=groups();
  panel.querySelector('.ad-export').disabled=!ready||!items.length;
  $('la-total').textContent=items.length.toLocaleString(locale());
  list.replaceChildren();
  compare.replaceChildren();
  if(!compare.hidden&&items.length){showTable(items);return}
  if(!items.length){
   const target=compare.hidden?list:compare;
   target.append(element('p','la-empty','No matching leadership account.'));
   if(search.value)target.append(action('Clear search',()=>{search.value='';search.oninput();search.focus()}));
  }
  for(const {primary:item,rows} of items){
   const btn=action('',()=>{
    if(samePerson(item,selected)&&!compact())return;
    leave(()=>{status();choose(item,compact())});
   },'la-row');
   const info=element('span','la-row-info');
   const tags=[labelTags(item.alliances||[]),rankOf(item),item.username?'@'+item.username:'',item.linkedPassword?'@'+item.linkedPassword.username:''].filter(Boolean);
   info.append(literal(personName(item),'la-name'),isActive(item)?literal(tags.join(' · ')||'—','la-tags'):element('span','la-tags',item.transferAccess?'Transfer only':'Revoked'));
   const badge=element('span','la-rank',isOwner(item)?'Owner':isMaster(item)?'Master':item.leadershipAdmin?'Admin':!isActive(item)?'':rows.some(rankWarning)?'Review':item.role==='r4'?'':'Manager');
   btn.setAttribute('aria-current',String(samePerson(selected,item)));
   btn.append(avatar({...item,displayName:personName(item)}),info);
   if(badge.textContent)btn.append(badge);
   if(rows.some(rankWarning))btn.dataset.review='true';
   list.append(btn);
  }
 }
 function selectFilter(next){
  filter=next;
  list.scrollTop=0;
  paintList();
  choose(matching()[0]||null);
 }
 for(const button of filters)button.onclick=()=>{if(filter!==button.dataset.filter)leave(()=>selectFilter(button.dataset.filter))};
 search.oninput=()=>{
  list.scrollTop=0;
  const items=matching();
  paintList();
  if(!dirty&&!choice(items,selected))choose(items[0]||null);
 };
 search.onkeydown=event=>{
  if(event.key==='Enter'&&matching().length===1){event.preventDefault();(compare.hidden?list:compare).querySelector('.la-row,.ad-link')?.click()}
 };
 function choose(item,inDialog=false){
  selected=item;
  const matches=matching();
  for(const [i,button] of list.querySelectorAll('.la-row').entries()){
   button.setAttribute('aria-current',String(samePerson(matches[i],item)));
  }
  if(!inDialog&&!compare.hidden){memberVersion++;return}
  if(!item){
   $('la-names').disabled=false;
   memberVersion++;
   pane.replaceChildren(element('p','la-empty','No matching leadership account.'));
   return;
  }
  showEditor(item,inDialog);
 }
 function reviewName(item){
  if(staff.filter(row=>samePerson(row,item)).length<2)return nameOf(item);
  return personName(item)+' · '+(rosterLogin(item.email)&&item.username?'@'+item.username:
   legacyLogin(item.email)?nameOf(item):item.email);
 }
 function loginName(item){
  if(rosterLogin(item.email))return item.username?literal('@'+item.username):element('span','','Roster login');
  if(legacyLogin(item.email))return element('span','','Legacy entry');
  return literal(item.email);
 }
 function deletionGroup(item){
  if(!owner||!item||item.primaryLogin&&item.primaryLogin!==item.email)return [];
  const group=staff.filter(row=>samePerson(row,item));
  return group.some(isOwner)||!group.some(row=>row.email===item.email)?[]:group;
 }
 function linkedLogins(item){
  const rows=item?staff.filter(other=>samePerson(other,item)).sort((a,b)=>loginOrder(a)-loginOrder(b)):[];
  const host=$('la-linked-rows');
  $('la-linked').hidden=rows.length<2;
  $('la-rank-warning').hidden=!item||!rankWarning(item);
  host.replaceChildren();
  if(rows.length<2)return;
  $('la-linked-help').textContent=item.primaryLogin?'Linked usernames share the primary login’s permissions.':'Select a login to review its permissions.';
  for(const row of rows){
   const current=row.email===item.email;
   const button=action('',()=>{
    if(!current)leave(()=>choose(row,modal.open));
   },'la-login');
   if(row.primaryLogin===row.email)button.classList.add('la-primary-login');
   button.setAttribute('aria-pressed',String(current));
   const label=loginName(row);
   const kind=!isActive(row)?row.transferAccess?'Transfer only':'Revoked':
    isOwner(row)?'Owner':isMaster(row)?'Master':row.leadershipAdmin?'Admin':roles[row.role];
   const description=element('small','',row.primaryLogin&&row.primaryLogin!==row.email&&isActive(row)?'Linked':kind);
   if(legacyLogin(row.email))label.append(' · ',literal(nameOf(row)));
   else if(!rosterLogin(row.email))label.prepend('Google · ');
   button.append(label,description);
   host.append(button);
  }
 }
 function showEditor(item,inDialog){
  editing=item;
  before=item?permissions(item):null;
  const linked=!!item?.primaryLogin&&item.primaryLogin!==item.email;
  const locked=isOwner(item)||linked;
  const data=before||permissions({role:'r4',alliances:['NvSP']});
  editor.dataset.locked=String(locked);
  (inDialog?modal:pane).replaceChildren(editor);
  editor.hidden=false;
  $('la-close').hidden=!inDialog;
  $('la-avatar').replaceChildren(item?avatar(item):element('span','la-avatar','+'));
  const heading=$('hub-account-email');
  heading.translate=!item;
  heading.textContent=item?personName(item):'Add leader';
  linkedLogins(item);
  const meta=$('la-meta');
  meta.replaceChildren();
  meta.hidden=!item;
  if(item){
   if(isOwner(item))meta.append(element('span','la-rank','Owner'));
   if(!isMaster(item)&&item.leadershipAdmin)meta.append(element('span','la-rank','Admin'));
   if(rankOf(item))meta.append(literal([item.rosterAlliance,rankOf(item)].filter(Boolean).join(' · '),'la-rank'));
   meta.append(loginName(item));
   if(item.playerKey&&openProfile){
    const link=action('Open profile',()=>openProfile({key:item.playerKey,name:personName(item)}),'ad-link');
    link.insertAdjacentHTML('beforeend',glyph('profile'));
    meta.append(link);
   }
  }
  $('leader-login-fields').hidden=!!item;
  login.disabled=!!item;
  login.value='';
  login.setCustomValidity('');
  tags.value=labelTags(data.alliances);
  tags.setCustomValidity('');
  tags.disabled=tagButton.disabled=!!locked;
  togglePicker(false);
  role.value=data.role;
  role.disabled=locked||!!item&&isMaster(item);
  role.querySelector('[value=master]').disabled=!item||!isMaster(item);
  for(const [key] of tools)setChecked($('hub-'+key),data[key]);
  setChecked(hub,data.hubAccess);
  setChecked(transfer,data.transferAccess);
  setChecked(admin,isOwner(item)||data.leadershipAdmin);
  for(const toggle of toggles)toggle.disabled=locked;
  transfer.disabled=locked||rosterLogin(item?.email);
  if(isOwner(item))$('la-admin-info').textContent='Only the owner can appoint or remove Admins.';
  $('la-transfer-state').parentElement.previousElementSibling.querySelector('p').textContent=
   rosterLogin(item?.email)?'Roster logins cannot use the Transfer Portal.':'Access to private transfer operations.';
  const restore=item&&!enabled(item);
  remove.hidden=!deletionGroup(item).length;
  revoke.hidden=!item||locked||!!(restore&&item.transferOnly);
  revoke.className=restore?'primary':'la-revoke';
  revoke.innerHTML=icon(restore?'refresh':'lock');
  revoke.append(restore?'Restore Alliance Hub access':'Revoke access');
  save.hidden=locked;
  save.innerHTML=icon('check');
  save.append(item?'Review changes':'Review & add access');
  sync();
  $('la-hub-fields').closest('section').hidden=linked;
  $('hub-transfer').closest('section').hidden=linked;
  $('la-admin-card').hidden=linked||!owner;
  memberInfo();
  if(inDialog&&!modal.open){
   modal.showModal();
   if(!item)login.focus();
   modal.scrollTop=0;
  }
 }
 function read(){
  const data={...before,hubAccess:checked(hub),leadershipAdmin:before?.role==='master'?before.leadershipAdmin:owner&&!isOwner(editing)&&checked(hub)&&checked(admin),role:role.value,alliances:parseAlliances(tags.value),accountsManage:before?.accountsManage||false,
   transferAccess:checked(transfer)};
  if(!data.hubAccess){
   const original=before||permissions({role:'r4',alliances:['NvSP']});
   return {...original,hubAccess:false,leadershipAdmin:false,transferAccess:data.transferAccess};
  }
  for(const [key] of tools)data[key]=checked($('hub-'+key));
  return data;
 }
 function sync(){
  const data=read();
  $('la-hub-fields').hidden=!data.hubAccess;
  for(const [key] of tools)$('hub-'+key).disabled=!data.hubAccess||isOwner(editing);
  $('la-state').textContent=data.hubAccess?'Enabled':'Disabled';
  const master=data.role==='master';
  if(master)setChecked(admin,data.hubAccess);
  admin.disabled=master||!data.hubAccess||!owner;
  $('la-admin-state').textContent=checked(admin)?'Enabled':'Disabled';
  if(!isOwner(editing))$('la-admin-info').textContent=master?'Admin tools are included with active Master access.':data.hubAccess?
   'Manage Alliance Hub and Transfer access for regular leaders.':'Enable Alliance Hub to grant Admin access.';
  $('la-chips').replaceChildren(...data.alliances.map(key=>literal(allianceTag(key))));
  if(!data.alliances.length)$('la-chips').textContent='No alliance assigned';
  for(const button of $('la-choices').children)button.setAttribute('aria-pressed',String(data.alliances.some(tag=>normalize(tag)===button.dataset.key)));
  dirty=before?!!changes(before,data).length:!!login.value||!!changes(permissions({role:'r4',alliances:['NvSP']}),data).length;
  save.disabled=!!before&&!dirty||!before&&!data.hubAccess&&!data.transferAccess;
  $('la-reset').hidden=!dirty;
  revoke.disabled=remove.disabled=dirty;
  for(const button of $('la-member-actions').children)button.disabled=dirty;
  const otherReset=$('la-extra-password')?.querySelector('button');
  if(otherReset)otherReset.disabled=dirty;
  $('la-names').disabled=dirty;
  $('la-transfer-state').textContent=data.transferAccess?'Enabled':'Disabled';
  editor.classList.toggle('la-dirty',dirty);
 }
 editor.oninput=()=>{
  tags.setCustomValidity('');
  login.setCustomValidity('');
  sync();
 };
 for(const toggle of toggles){
  toggle.onclick=()=>{
   setChecked(toggle,!checked(toggle));
   if(toggle===hub&&!checked(hub))setChecked(admin,false);
   sync();
  };
  if(toggle.closest('.la-option'))toggle.parentElement.onclick=e=>{
   if(!toggle.contains(e.target)&&!toggle.disabled)toggle.click();
  };
 }
 $('la-reset').onclick=()=>showEditor(editing,modal.open);
 $('la-close').onclick=()=>leave(()=>modal.close());
 modal.oncancel=e=>{e.preventDefault();$('la-close').click()};
 modal.onclose=()=>{
  dirty=false;
  $('la-names').disabled=false;
  memberVersion++;
  if(!panel.hidden&&selected&&compare.hidden)showEditor(selected,false);
  else {editor.hidden=true;pane.replaceChildren(editor)}
 };
 window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue=true}});

 async function lookupMember(item,force=false){
  const [logins,roster]=await Promise.all([
   call({action:'hub-login-search',query:item.email}),
   rosterCache.load('members',()=>call({action:'hub-login-roster'}),{force})
  ]);
  const result=resolveMember(item.email,logins.accounts,roster.accounts);
  if(result.account&&item.playerKey&&(result.account.playerKey!==item.playerKey||
    (item.username&&item.username!==result.account.username)))return {message:'Could not verify the linked player.'};
  return result;
 }
 async function memberInfo(){
  if(!owner||!modal.open&&!compare.hidden)return;
  const version=++memberVersion,item=editing;
  const info=$('la-member-info'),actions=$('la-member-actions');
  $('la-extra-password')?.remove();
  actions.replaceChildren();
  if(!item){info.textContent='Link a player after adding the leader.';return}
  if(item.transferOnly){info.textContent='Transfer only';return}
  info.textContent='Loading member access…';
  try{
   const {account,message}=await lookupMember(item);
   if(version!==memberVersion)return;
   if(!account){
    info.textContent=message;
    if(location.hash==='#admin'&&isActive(item)){const link=action('Edit links',openNames);link.disabled=dirty;actions.append(link)}
    else actions.append(action('Refresh',memberInfo));
    return;
   }
   const active=account.state==='active';
   const state=element('span',active?'la-success':'',active?'Password active':account.id?'Password disabled':'No password login yet');
   info.replaceChildren(state,' · ',literal(account.username?'@'+account.username:account.playerName));
   const afterInvite=async()=>{
    rosterCache.clear();
    if(!dirty){
     const popup=modal.open;
     await refresh({prefer:item.email,force:true});
     if(popup&&modal.open&&selected)showEditor(selected,true);
    }else memberInfo();
   };
   const manage=action(account.id?'Manage login':'Create Invitation',()=>{
    if(!account.id)return members.invite(account,afterInvite);
    const dialog=createDialog('la-manage','Member Hub');
    const body=dialog.querySelector('.la-body');
    body.append(literal(account.playerName+' · @'+account.username,'la-subject'));
    body.append(element('p','',account.leadership?'This password may also sign the leader into other portals.':'Google sign-in and leadership permissions are managed separately.'));
    const controls=element('div','la-actions');
    controls.append(action(active?'Reset / Invite':'Restore access & set password',()=>{
     dialog.close();
     members.invite(account,afterInvite);
    },'primary'));
    if(active)controls.append(action('Disable password login',()=>review({
     title:'Disable password login',subject:account.playerName+' · @'+account.username,
     description:'This closes all password sessions for this login. Google sign-in is separate.',
     confirmLabel:'Disable password login',danger:true,
     onConfirm:async()=>{
      const {account:latest}=await lookupMember(item,true);
      if(!latest||latest.id!==account.id||latest.version!==account.version||latest.state!=='active')
       throw Error('This record changed. Refresh before saving.');
      const result=await call({action:'hub-login-disable',accountId:account.id});
      if(!result.ok)throw Error('The save could not be confirmed. Search again before retrying.');
      dialog.close();
      members.refresh();
      if(modal.open)modal.close();
      await refresh({prefer:item.email,force:true,notice:'Password disabled'});
     }
    }),'la-revoke'));
    body.append(controls);
    dialog.onclose=()=>dialog.remove();
    dialog.showModal();
   });
   manage.disabled=dirty;
   if(active&&account.username&&item.username===account.username){
    const reset=action('Reset password',async()=>{
     reset.disabled=true;
     try{
      const {account:fresh}=await lookupMember(item,true);
      if(version!==memberVersion||dirty)return;
      if(!fresh||fresh.id!==account.id||fresh.version!==account.version||fresh.state!=='active')
       throw Error('This record changed. Refresh before saving.');
      members.invite(fresh,afterInvite,{keepUsername:true});
     }catch(e){
      if(version===memberVersion)info.textContent=e.message;
     }finally{reset.disabled=dirty}
    },'primary');
    reset.disabled=dirty;
    actions.append(reset);
   }
   actions.append(manage);
   const tool=item.linkedPassword;
   if(tool?.id&&tool.username&&tool.playerKey===account.playerKey){
    const row=element('div','la-extra-password');
    row.id='la-extra-password';
    const reset=action('Reset password',()=>{
     if(!dirty&&version===memberVersion)members.invite(tool,afterInvite,{keepUsername:true,linked:true});
    },'primary');
    reset.disabled=dirty;
    row.append(literal('@'+tool.username),element('small','',tool.accountType==='leadership_report'?'Leadership report':'Applicant Messenger'),
      tool.active?reset:element('span','','Password disabled'));
    $('la-member-card').append(row);
   }
  }catch{
   if(version!==memberVersion)return;
   info.textContent='Could not load Hub access. Try again.';
   actions.append(action('Try again',memberInfo));
  }
 }


 function existing(email){
  return staff.find(item=>normalize(item.email)===normalize(email));
 }
 async function refresh({prefer=selected?.email,force=false,notice=''}={}){
  const version=++loadVersion;
  rosterCache.clear();
  if(!ready)status('Loading Alliance Hub permissions…');
  $('la-add').disabled=true;
  $('la-refresh').disabled=true;
  try{
   const response=await call({action:'hub-staff-list'});
   if(version!==loadVersion)return;
   if(!Array.isArray(response.staff))throw Error('Could not load Hub access. Try again.');
   staff=response.staff;
   ready=true;
   status(notice);
   $('la-add').disabled=false;
   if((dirty||modal.open)&&!force){paintList();memberInfo();return}
   const preferred=existing(prefer);
   if(force&&preferred){
    if(!matchesFilter(preferred,filter))filter=enabled(preferred)?'active':'revoked';
    if(!choice(matching(),preferred))search.value='';
   }
   paintList();
   choose(choice(matching(),preferred)?preferred:matching()[0]||null);
   if(force)list.querySelector('[aria-current=true]')?.scrollIntoView({block:'nearest'});
  }catch(e){
   if(version!==loadVersion)return;
   ready=false;
   status([notice,e.message].filter(Boolean).join(' '),true);
   if(force||!owner||!dirty){staff=[];paintList();choose(null)}
   else panel.querySelector('.ad-export').disabled=true;
  }finally{
   if(version===loadVersion)$('la-refresh').disabled=false;
  }
 }
 $('la-refresh').onclick=()=>leave(()=>refresh({force:true}));
 $('la-add').disabled=true;
 $('la-add').onclick=()=>leave(()=>showEditor(null,true));

 // Recheck the selected record before writing. An old tab must not undo
 // another administrator's changes to the same leader.
 async function commit(item,request){
  const {staff:latest}=await call({action:'hub-staff-list'});
  const match=latest.find(row=>normalize(row.email)===normalize(request.email));
  if(item?(!match||match.accessVersion!==item.accessVersion||match.status!==item.status||JSON.stringify(permissions(match))!==JSON.stringify(permissions(item))):match)
   throw Error('This record changed. Refresh before saving.');
  const result=await call({...request,expectedVersion:item?.accessVersion??null});
  if(result?.conflict)throw Error('This record changed. Refresh before saving.');
  if(result?.ok!==true)throw Error(result?.error||'The save could not be confirmed. Search again before retrying.');
  dirty=false;
  if(modal.open)modal.close();
  const notice=request.action==='hub-staff-delete'?'Leadership access deleted.':
   request.action==='hub-staff-save'?'Leadership permissions saved and audited.':
   request.action==='hub-staff-restore'?`Restored access for ${nameOf(item)}.`:`Revoked access for ${nameOf(item)}.`;
  if(owner&&location.hash==='#admin')window.dispatchEvent(new Event('nova-initiatives-open'));
  await refresh({prefer:request.email,force:true,notice});
 }
 editor.onsubmit=event=>{
  event.preventDefault();
  const item=editing,data=read(),email=item?.email||normalize(login.value);
  if(item?.primaryLogin&&item.primaryLogin!==item.email)return;
  if(!email||isOwner(item)||(item&&!dirty)||(!item&&(!owner||!data.hubAccess&&!data.transferAccess)))return;
  if(!item&&existing(email)){
   login.setCustomValidity(window.NovaHubI18n?.t('This leader already has an account.')||'This leader already has an account.');
   login.reportValidity();return;
  }
  if(data.hubAccess&&!data.alliances.length){
   togglePicker(true);
   tags.setCustomValidity(window.NovaHubI18n?.t('Enter at least one alliance, such as NvSP.')||'Enter at least one alliance, such as NvSP.');
   tags.reportValidity();return;
  }
  if(!Object.hasOwn(roles,data.role)||isMaster(data)!==(before?.role==='master'))return;
  const rows=changes(before,data).filter(key=>(data.hubAccess||['hubAccess','transferAccess','leadershipAdmin'].includes(key))&&(owner||key!=='leadershipAdmin')).map(key=>[key,before?valueLabel(key,before[key]):null,valueLabel(key,data[key])]);
  review({title:item?'Review changes':'Review & add access',subject:item?reviewName(item):email,
   description:data.leadershipAdmin&&!before?.leadershipAdmin?'Manage Alliance Hub and Transfer access for regular leaders.':'',
   rows,danger:!!item&&!data.transferAccess&&!data.hubAccess,confirmLabel:item?'Save permissions':'Add leader access',
   onConfirm:()=>commit(item,{action:'hub-staff-save',email,...data})});
 };
 remove.onclick=()=>{
  const item=editing,group=deletionGroup(item);
  if(dirty||!group.length)return;
  const details=element('ul','la-delete-logins');
  const usernames=new Set();
  for(const row of group){
   const line=element('li','');
   line.append(loginName(row));
   if(legacyLogin(row.email))line.append(' · ',literal(nameOf(row)));
   details.append(line);
   if(row.passwordLogin&&row.username)usernames.add(row.username);
   if(row.linkedPassword?.username)usernames.add(row.linkedPassword.username);
  }
  for(const row of group)if(rosterLogin(row.email))usernames.delete(row.username);
  for(const username of usernames){
   const line=element('li','');
   line.append(literal('@'+username));
   details.append(line);
  }
  const expectedAccess=Object.fromEntries(group.map(row=>[row.email,{
   version:row.accessVersion,playerKey:row.playerKey??null,primaryLogin:row.primaryLogin??null,
   username:row.username??null,linkedUsername:row.linkedPassword?.username??null
  }]));
  review({title:'Delete leadership access?',subject:personName(item),details,
   description:'This permanently removes Alliance Hub and Transfer Portal access for all listed logins and cancels pending leadership invitations. Member accounts, passwords and history are kept.',
   confirmLabel:'Delete permanently',danger:true,
   onConfirm:()=>commit(item,{action:'hub-staff-delete',email:item.email,confirmed:true,expectedAccess})});
 };
 revoke.onclick=()=>{
  const item=editing;
  if(!item||isOwner(item)||dirty||item.primaryLogin&&item.primaryLogin!==item.email)return;
  const restore=!enabled(item);
  const label=restore?'Restore Alliance Hub access':'Revoke access';
  const rows=[];
  if(restore||isActive(item))rows.push(['hubAccess',restore?'Disabled':'Enabled',restore?'Enabled':'Disabled']);
  if(item.transferAccess)rows.push(['transferAccess','Enabled','Disabled']);
  if(item.leadershipAdmin)rows.push(['leadershipAdmin','Enabled','Disabled']);
  review({title:label,subject:reviewName(item),description:'Member passwords are managed separately.',
   rows,confirmLabel:restore?'Restore':'Revoke',danger:!restore,
   onConfirm:()=>commit(item,{action:restore?'hub-staff-restore':'hub-staff-revoke',email:item.email,revokeTransfer:!restore})});
 };
 return {refresh,open:item=>leave(()=>showEditor(item,true))};
}

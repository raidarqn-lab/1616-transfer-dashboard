const el=(tag,text,cls)=>{
 const n=document.createElement(tag);
 if(text)n.textContent=text;
 if(cls)n.className=cls;
 return n;
};
export function showPlayerDiscord(panel,playerKey,request){
 panel.className='player-discord';
 const status=el('p','Loading…','pd-message'),retry=el('button','Reload');
 status.setAttribute('role','status');
 retry.type='button';
 retry.hidden=true;
 retry.onclick=()=>run('read');

 const form=el('form',null,'pd-contact'),name=el('input'),save=el('button','Save username','primary');
 const field=el('label','Discord username'),editor=el('div',null,'pd-editor'),feedback=el('p',null,'pd-feedback');
 name.id=field.htmlFor='pd-username';
 name.type='text';
 name.placeholder='@nova.sage';
 name.autocomplete='off';
 name.autocapitalize='none';
 name.spellcheck=false;
 name.translate=false;
 name.dir='ltr';
 name.setAttribute('aria-describedby','pd-hint pd-feedback');
 const hint=el('p','Enter the username the member shared, with or without @. This only updates their Passport.');
 hint.id='pd-hint';
 feedback.id='pd-feedback';
 feedback.setAttribute('role','status');
 save.type='submit';
 editor.append(name,save);
 form.append(field,hint,editor,feedback);

 const alerts=el('section',null,'pd-alerts'),bar=el('div',null,'pd-bar');
 const control=el('label',null,'pd-control'),toggle=el('input'),track=el('span',null,'pd-track'),state=el('span');
 toggle.type='checkbox';
 toggle.setAttribute('role','switch');
 toggle.setAttribute('aria-label','Dig alerts');
 toggle.setAttribute('aria-describedby','pd-purpose pd-on pd-off pd-sync');
 track.setAttribute('aria-hidden','true');
 state.setAttribute('aria-hidden','true');
 control.append(toggle,track,state);
 const title=el('h3','Dig alerts'),linked=el('span',null,'pd-linked');
 const heading=el('div',null,'pd-heading');
 heading.append(title,linked);
 bar.append(heading,control);
 const purpose=el('p','One @dig group in Nova Family for regular digs and drone digs.');
 purpose.id='pd-purpose';
 const guide=el('dl');
 for(const [id,term,description] of [
  ['pd-on','On','Adds the linked account to @dig so the member can receive and send alerts in #dig-alerts.'],
  ['pd-off','Off','Removes the @dig role and stops group mentions.']
 ]){
  const row=el('div');
  row.id=id;
  row.append(el('dt',term),el('dd',description));
  guide.append(row);
 }
 const sync=el('p',null,'pd-sync');
 sync.id='pd-sync';
 sync.setAttribute('role','status');
 const note=el('p','Switch only at the member’s request. Changes save immediately and are logged.','pd-note');
 const how=el('p',"Found a dig in the game? In #dig-alerts, type @dig, select the dig app and send just the mention. The bot alerts the group once in 11 languages.",'pd-how');
 alerts.append(bar,purpose,guide,sync,how,note);
 const activity=el('section',null,'pd-activity');
 form.hidden=alerts.hidden=activity.hidden=true;
 panel.append(status,retry,form,alerts,activity);

 function showActivity({total,recent}){
  const heading=el('h3','Dig activity'),count=el('bdi',String(total||0));
  count.translate=false;
  heading.append(count);
  activity.replaceChildren(heading);
  if(!recent?.length){activity.append(el('p','No dig alerts sent yet.'));return;}
  const format=new Intl.DateTimeFormat(document.documentElement.lang||'en',{dateStyle:'medium',timeStyle:'short'});
  activity.append(el('p','Last five alerts in your local time'));
  for(const row of recent){
   if(!/^[0-9]{17,20}$/.test(row.posted))continue;
   const link=el('a',format.format(new Date(row.sentAt)));
   link.href='https://discord.com/channels/1459979477693239328/1581894205918285894/'+row.posted;
   link.target='_blank';
   link.rel='noopener noreferrer';
   link.translate=false;
   activity.append(link);
  }
 }

 let value,busy=false,locked=true,revision,original='',timer;
 const dirty=()=>name.value!==original;
 function controls(){
  form.dataset.recordDirty=String(dirty());
  name.readOnly=busy||locked||!Number.isSafeInteger(revision);
  save.disabled=name.readOnly||!dirty();
  toggle.disabled=busy||locked;
  retry.disabled=busy;
 }
 function showAlerts(){
  const {requested,verified,pending,configured}=value;
  toggle.checked=requested;
  state.textContent=requested?'On':'Off';
  linked.textContent=verified?'Verified for Dig alerts':'Not verified for Dig alerts';
  linked.dataset.linked=String(verified);
  const waiting=!verified||pending||!configured;
  sync.dataset.tone=waiting?'wait':requested?'active':'off';
  sync.textContent=!configured?'Discord setup is pending.':
   pending?'Syncing with Discord. Allow about a minute.':
   !verified?(requested?'Request saved. The member must verify Discord in Passport under Player Details → Dig alerts.':
    'To link Discord for dig alerts, the member must turn on Dig alerts in Passport under Player Details. A username alone cannot grant access.'):
   requested?'Dig alerts are on.':'Dig alerts are off.';
 }
 name.oninput=event=>{
  // This form tracks its own dirty state, including undoing an edit.
  event.stopPropagation();
  name.removeAttribute('aria-invalid');
  feedback.textContent=dirty()?'Unsaved changes':'';
  controls();
 };
 const invalid='Use 2–32 letters (a–z), numbers, underscores or periods. No consecutive periods.';
 form.onsubmit=event=>{
  event.preventDefault();
  if(save.disabled)return;
  const username=name.value.trim();
  if(username&&(!/^@?[a-z0-9_.]{2,32}$/i.test(username)||username.includes('..'))){
   name.setAttribute('aria-invalid','true');
   feedback.textContent=invalid;
   name.focus();
   return;
  }
  run('username');
 };
 toggle.onchange=()=>run(toggle.checked?'enable':'disable');

 // Only refresh while Discord is applying a role change. Never submit or
 // overwrite a draft username during a toggle or a background read.
 function refresh(attempt){
  if(!value.pending||attempt>=6)return;
  timer=setTimeout(()=>{
   if(!panel.isConnected||panel.closest('dialog:not([open])'))return;
   if(form.contains(document.activeElement)){refresh(attempt+1);return;}
   run('read',attempt+1);
  },12000);
 }
 async function run(discordAction,attempt=0){
  if(busy)return;
  clearTimeout(timer);
  const background=attempt>0,editing=discordAction==='username',switching=['enable','disable'].includes(discordAction);
  const preserve=dirty()&&!editing&&!locked;
  const data={discordAction};
  if(editing){
   data.username=name.value.trim();
   data.usernameRevision=revision;
   feedback.textContent='Saving…';
  }else if(switching){
   data.version=value.version;
   state.textContent=toggle.checked?'On':'Off';
   sync.textContent='Saving…';
  }
  busy=true;
  if(!background)form.dataset.recordSaving='true';
  controls();
  retry.hidden=true;
  status.textContent=!value?'Loading…':'';
  try{
   const result=await request(playerKey,data,0);
   if(!result?.discordProfile)throw Error();
   value=result.discordProfile;
   form.hidden=alerts.hidden=activity.hidden=false;
   status.textContent='';
   locked=false;
   if(!preserve){
    revision=value.usernameRevision;
    original=name.value=value.username||'';
    name.removeAttribute('aria-invalid');
    feedback.textContent=editing?'Discord username saved.':'';
   }
   showAlerts();
   showActivity(value);
   retry.hidden=!value.pending;
   if(value.pending)alerts.insertBefore(retry,note);
   refresh(attempt);
  }catch(error){
   if(value)showAlerts();
   if(editing)feedback.textContent='';
   locked=error.code!=='invalid_details'||!value;
   status.textContent=error.code==='invalid_details'?invalid:
    error.code==='access_denied'?'Only Sapphire leadership can view Discord details.':
    error.code==='record_changed'?'The preference changed. Reload before editing.':'Could not load or save Discord details.';
   status.after(retry);
   retry.hidden=error.code==='access_denied';
   if(retry.hidden)form.hidden=alerts.hidden=activity.hidden=true;
  }finally{
   busy=false;
   delete form.dataset.recordSaving;
   controls();
  }
 }
 return run('read');
}

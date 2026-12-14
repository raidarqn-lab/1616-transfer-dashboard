const el=(tag,text,cls)=>{
 const n=document.createElement(tag);
 if(text)n.textContent=text;
 if(cls)n.className=cls;
 return n;
};
export function showPlayerDiscord(panel,playerKey,request){
 panel.className='player-discord';
 const status=el('p','Loading…');
 status.setAttribute('role','status');
 const name=el('input'),card=el('section'),label=el('strong','Dig alerts');
 const field=el('label'),editor=el('div',null,'pd-editor'),save=el('button','Save');
 field.append(el('strong','Discord username'),name);
 name.type='text';
 name.placeholder='@nova.sage';
 name.autocomplete='off';
 name.autocapitalize='none';
 name.spellcheck=false;
 name.translate=false;
 save.type='button';
 editor.append(field,save);
 const hint=el('p','This updates the member’s Passport. It does not verify Discord or change dig alerts.');
 const invalid='Use 2–32 letters (a–z), numbers, underscores or periods. No consecutive periods.';
 name.dir='ltr';
 const toggle=el('button'),copy=el('div'),bar=el('div',null,'pd-bar');
 toggle.type='button';
 toggle.setAttribute('role','switch');
 toggle.setAttribute('aria-label','Dig alerts');
 copy.append(label,el('p','One @dig group for regular digs and drone digs.'));
 bar.append(copy,toggle);
 const help=el('p','Only change this when the member asks. Changes are logged.');
 const retry=el('button','Reload');
 retry.type='button';
 retry.onclick=()=>run('read');
 card.append(editor,hint,bar,help);
 card.hidden=retry.hidden=true;
 const activity=el('section');
 activity.hidden=true;
 panel.append(card,status,retry,activity);
 function showActivity({total,recent}){
  const heading=el('strong','Dig activity');
  const count=el('bdi',String(total||0));
  count.translate=false;
  activity.replaceChildren(heading,count);
  activity.hidden=false;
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
 let value,busy=false,locked=true;
 function controls(){
  const dirty=name.value!==(value?.username||'');
  name.disabled=busy||locked||!Number.isSafeInteger(value?.usernameRevision);
  save.disabled=name.disabled||!dirty;
  toggle.disabled=busy||locked||dirty;
  retry.disabled=busy||(!locked&&dirty);
 }
 name.oninput=()=>{
  name.removeAttribute('aria-invalid');
  status.textContent='';
  controls();
 };
 name.onkeydown=e=>{
  if(e.key==='Enter'&&!e.isComposing){e.preventDefault();save.click();}
 };
 save.onclick=()=>{
  const username=name.value.trim();
  if(username&&(!/^@?[a-z0-9_.]{2,32}$/i.test(username)||username.includes('..'))){
   name.setAttribute('aria-invalid','true');
   status.textContent=invalid;
   name.focus();
   return;
  }
  run('username');
 };
 toggle.onclick=()=>run(value.requested?'disable':'enable');
 async function run(discordAction){
  if(busy)return;
  busy=true;
  controls();
  retry.hidden=true;
  status.textContent=discordAction==='read'?'Loading…':'Saving…';
  try{
   const data={discordAction};
   if(discordAction==='username'){
    data.username=name.value.trim();
    data.usernameRevision=value.usernameRevision;
   }else if(discordAction!=='read')data.version=value.version;
   const result=await request(playerKey,data,0);
   if(!result?.discordProfile)throw Error();
   value=result.discordProfile;
   card.hidden=false;
   showActivity(value);
   locked=false;
   name.value=value.username||'';
   name.removeAttribute('aria-invalid');
   toggle.setAttribute('aria-checked',String(value.requested));
   toggle.textContent=value.requested?'On':'Off';
   status.textContent=discordAction==='username'?'Discord username saved.':
    value.requested&&!value.verified?'Request saved. The member must verify Discord in Passport under My Details → Dig alerts.':
    !value.configured?'Discord setup is pending.':value.pending?'Syncing with Discord…':
    value.requested?'Dig alerts are on.':'Dig alerts are off.';
   retry.hidden=!value.pending;

  }catch(error){
   locked=error.code!=='invalid_details'||!value;
   status.textContent=error.code==='invalid_details'?invalid:
    error.code==='access_denied'?'Only Sapphire leadership can view Discord details.':
    error.code==='record_changed'?'The preference changed. Reload before editing.':'Could not load or save Discord details.';
   retry.hidden=error.code==='access_denied';
   activity.hidden=card.hidden=error.code==='access_denied';
  }finally{busy=false;controls();}
 }
 return run('read');
}

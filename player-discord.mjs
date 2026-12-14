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
 const name=el('bdi'),card=el('section'),label=el('strong','Dig alerts');
 name.translate=false;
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
 card.append(el('strong','Discord username'),name,bar,help);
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
 let value,busy=false;
 toggle.onclick=()=>run(value.requested?'disable':'enable');
 async function run(discordAction){
  if(busy)return;
  busy=toggle.disabled=true;
  retry.hidden=true;
  status.textContent=discordAction==='read'?'Loading…':'Saving…';
  try{
   const data=discordAction==='read'?{discordAction}:{discordAction,version:value.version};
   const result=await request(playerKey,data,0);
   if(!result?.discordProfile)throw Error();
   value=result.discordProfile;
   card.hidden=false;
   showActivity(value);
   name.translate=!value.username;
   name.textContent=value.username?'@'+value.username:'Not provided';
   toggle.setAttribute('aria-checked',String(value.requested));
   toggle.textContent=value.requested?'On':'Off';
   status.textContent=value.requested&&!value.verified?'Request saved. The member must verify Discord in Passport under My Details → Dig alerts.':
    !value.configured?'Discord setup is pending.':value.pending?'Syncing with Discord…':
    value.requested?'Dig alerts are on.':'Dig alerts are off.';
   retry.hidden=!value.pending;
   toggle.disabled=false;
  }catch(error){
   status.textContent=error.code==='access_denied'?'Only Sapphire leadership can view Discord details.':
    error.code==='record_changed'?'The preference changed. Reload before editing.':'Could not load or save Discord details.';
   retry.hidden=error.code==='access_denied';
   activity.hidden=card.hidden=error.code==='access_denied';
  }finally{busy=false;}
 }
 return run('read');
}

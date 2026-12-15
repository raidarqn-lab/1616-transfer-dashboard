// Master controls. Only the switch values are returned to Passport.
export const groups=[
 ['Player details',[
  ['review','30-day profile check','Opens the member’s player details when they have never confirmed their information or 30 days have passed since their last save. Saving unchanged details also restarts the clock. After dismissal it returns the next server day until saved.']
 ]],
 ['Train departures',[
  ['conductor','Upcoming conductor','Shows the assigned conductor the departure date and server time within 48 hours. A gifted train follows the recipient. Drafts and past departures are excluded.'],
  ['vip','Upcoming VIP','Shows the booked VIP their own departure within 48 hours of the published time. Passenger rides never trigger an assignment reminder.'],
  ['soon','Six-hour follow-up','Allows a second reminder in the last six hours before departure for each enabled train role. A member who first checks in during this window sees one reminder.']
 ]],
 ['VS and donations',[
  ['hold','Hold week limit','Alerts members after their VS score exceeds 14,000,000 on two separate days from Monday through Thursday in the same Hold week. Shows both scores and dates. Corrections take effect on refresh.'],
  ['topVS','Top five in VS','On regular weeks, members in the top five, including ties, see their VS score and place once. Congratulations are always paused during Hold weeks and for results earned in a Hold week, even below the limit. The Hold week limit switch controls warnings separately.'],
  ['topDonations','Top five in donations','Congratulates members in the weekly top five for Alliance Donations, including ties. Opens their weekly points and the full rankings.']
 ]],
 ['Event results',[
  ['mg',"Marshall’s Guard",'Opens personal damage and alliance placement in the latest exercise that lists the member.'],
  ['siege','Zombie Siege','Shows the member’s recorded wave and place. Opens their wave history alongside the alliance results.'],
  ['street','Street Rush','Shows the latest alliance distance and rank. Server top 100 results remain a separate comparison.'],
  ['meteorite','Meteorite','Shows a personal result from the latest available round or listed-player report. Only members named in that result receive it.'],
  ['desert','Desert Storm','Opens the latest recorded match score and placement for the player. Sign-ups alone do not trigger a result.'],
  ['canyon','Canyon Storm','Opens the player’s combined points and their calculated place among NvSP players in that match. Ties share a place.'],
  ['boss','Code Boss','Shows damage and place only to the matching player for a recorded personal result. Opens the matching boss code.']
 ]]
];
const drafts={
 trainDraft:['Train reminder','Hi {player}, your train is coming up. Please check My trains in your Passport for the role and server time.'],
 reviewDraft:['Player details','Hi {player}, please take a minute to review your Passport details and save them, even if nothing has changed.'],
 scoreDraft:['Performance','Hi {player}, your latest results are available in Passport Events. Choose the event and tap Show my row to see your placement.'],
 signupDraft:['Storm sign-ups','Hi {player}, please check the Storm sign-up for this week and let us know your availability. Thank you!'],
 customDraft:['Custom message','Hi {player}, ']
};
export const personalize=(text,name)=>text.replaceAll('{player}',()=>name);
function el(tag,text,cls){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n}
function button(label,click){const b=el('button',label);b.type='button';b.onclick=click;return b}
function label(text,control){const l=el('label');l.append(el('strong',text),control);return l}
export async function mountReminders(host,game,call){
 if(host.dataset.ready)return;
 host.dataset.ready='true';host.classList.add('reminder-admin');
 const msg=el('p','Loading…','reminder-status');msg.setAttribute('role','status');host.append(msg);
 const request=body=>call({action:'player-search',operation:'avr-policy',report:'portal-reminders',...body});
 function retry(text){
  msg.replaceChildren(document.createTextNode(text+' '),button('Reload',()=>{host.replaceChildren();delete host.dataset.ready;mountReminders(host,game,call)}));
 }
 let cfg,busy=false;
 try{
  cfg=await request({});
  if(!cfg.allowed||!cfg.settings||!Array.isArray(cfg.players))throw Error();
 }catch{return retry('Unable to load reminder settings.')}
 msg.textContent='';
 const write=async(item,value)=>{
  if(busy)return false;
  busy=true;msg.textContent='Saving…';
  try{
   const next=await request({item,value,revision:cfg.revision});
   if(next.conflict){retry('Settings changed elsewhere. Reload before saving.');return false}
   if(!next.allowed||next.revision!==cfg.revision+1||(next.settings[item]??next.templates[item])!==value)throw Error();
   cfg=next;msg.textContent='Saved.';
   for(const panel of document.querySelectorAll('.reminder-admin'))if(panel!==host)panel.dataset.stale='true';
   return true;
  }catch{retry('Could not confirm this change. Reload to check the saved value.');return false}
  finally{busy=false}
 };
 if(game){composer(host,cfg,write);return}
 const status=el('strong'),intro=el('section',null,'hub-card');
 const count=()=>{const states=Object.values(cfg.settings);status.textContent=states.filter(Boolean).length+' / '+states.length};
 count();intro.append(el('h2','Portal Reminders'),status,el('span',' enabled'),
  el('p','These private pop-ups appear one at a time on Sapphire Home. Changes save immediately and take effect on the next refresh. Members can open a reminder or dismiss it on their device. Nothing is sent to game chat.'));
 const grid=el('div',null,'reminder-groups');host.append(intro,grid);
 for(const [heading,items] of groups){
  const section=el('section',null,'hub-card');section.append(el('h3',heading));
  if(heading==='Event results')section.append(el('p','For each enabled event, members see their most recent result from today or the previous two server days. Each result is shown until opened, dismissed or expired.'));
  for(const [key,title,details] of items){
   const row=el('div',null,'reminder-rule'),toggle=button('',async()=>{
    if(busy)return;
    const switches=grid.querySelectorAll('[role=switch]');
    for(const control of switches)control.disabled=true;
    toggle.setAttribute('aria-busy','true');
    await write(key,!cfg.settings[key]);paint();count();
    toggle.removeAttribute('aria-busy');
    for(const control of switches)control.disabled=false;
   });
   const state=el('span',null,'reminder-state'),track=el('span',null,'reminder-track');
   track.setAttribute('aria-hidden','true');toggle.append(state,track);
   const paint=()=>{toggle.setAttribute('aria-checked',String(cfg.settings[key]));state.textContent=cfg.settings[key]?'On':'Off'};
   const description=el('p',details);description.id='rule-'+key;
   toggle.setAttribute('role','switch');toggle.setAttribute('aria-label',title);toggle.setAttribute('aria-describedby',description.id);paint();
   row.append(el('strong',title),toggle,description);section.append(row);
  }
  grid.append(section);
 }
}
function composer(host,cfg,write){
 const card=el('section',null,'hub-card reminder-compose');
 const category=el('select'),body=el('textarea'),search=el('input'),list=el('div',null,'reminder-recipients'),preview=el('div');
 const selected=new Set(),working={...cfg.templates};
 const notes=el('p');notes.setAttribute('role','status');
 for(const [key,[title]] of Object.entries(drafts))category.add(new Option(title,key));
 body.maxLength=500;body.rows=5;body.translate=false;search.type='search';search.placeholder='Find a player';
 const update=()=>{
  working[category.value]=body.value;
  notes.textContent=selected.size+' · '+body.value.length+' / 500';
  preview.replaceChildren();
  for(const p of selected){
   const text=personalize(body.value,p.name),row=el('section',null,'reminder-draft');
   const copy=button('Copy message',async()=>{
    try{await navigator.clipboard.writeText(text);copy.textContent='Copied'}catch{copy.textContent='Select and copy the text below'}
   });
   copy.disabled=!text.trim()||text.length>500;
   const title=el('bdi',p.name);title.translate=false;
   const content=el('p',text);content.translate=false;
   row.append(title,copy,content);if(text.length>500)row.append(el('small','Please shorten this message.'));preview.append(row);
  }
 };
 const choose=()=>{body.value=working[category.value]??drafts[category.value][1];update()};
 const render=()=>{
  list.replaceChildren();
  for(const p of cfg.players){
   if(!p.name.toLocaleLowerCase().includes(search.value.trim().toLocaleLowerCase()))continue;
   const box=el('input');box.type='checkbox';box.checked=selected.has(p);box.onchange=()=>{box.checked?selected.add(p):selected.delete(p);update()};
   const l=el('label'),name=el('bdi',p.name);name.translate=false;l.append(box,name);list.append(l);
  }
 };
 const save=button('Save template',async()=>{
  if(!body.value.trim())return;
  save.disabled=true;await write(category.value,body.value);save.disabled=false;
 });
 search.oninput=render;category.onchange=choose;body.oninput=update;
 card.append(el('h2','In-Game Reminders'),el('p','Select recipients and review each message before copying it into the matching Last War chat. Sending is manual. Only saved templates are shared with admins. Recipient selections stay on this page.'),
 label('Template',category),label('Message',body),el('p','Use {player} for the recipient’s game name. Each preview shows exactly what will be copied.'),save,
 label('Recipients',search),list,button('Clear selection',()=>{selected.clear();render();update()}),el('h3','Message previews'),notes,preview);
 host.append(card);render();choose();
}

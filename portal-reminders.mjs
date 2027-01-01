import {banner,glyph,monogram,translate} from './admin-directory.mjs?v=1';
const sessions=new WeakMap();
const listeners=new WeakMap();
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
  ['hold','Hold week limit','One isolated VS or donation violation brings a warning. Repeated violations move you to the back of the queue once that week and suspend all Awards Trains for 7, 14 or 21 days from Monday.'],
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
function describeTool(host,description){
 const title=host.querySelector('.hub-directory-heading h1');
 const copy=el('div',null,'reminder-heading');
 title.replaceWith(copy);
 copy.append(title,el('p',description,'ad-caption'));
}
function label(text,control){const l=el('label');l.append(el('strong',text),control);return l}
export async function mountReminders(host,game,call,draft){
 if(host.dataset.ready)return;
 host.dataset.ready='true';host.classList.add('reminder-admin','ad-ui');
 host.innerHTML=banner(game?'In-Game Reminders':'Portal Reminders','');
 let saveDraft=()=>draft,blocked=false;
 listeners.get(host)?.abort();
 const controller=new AbortController();
 listeners.set(host,controller);
 const onLanguageChange=listener=>window.addEventListener('nova-language-change',listener,{signal:controller.signal});
 const msg=el('p','Loading…','reminder-status');msg.setAttribute('role','status');host.append(msg);
 const request=body=>call({action:'player-search',operation:'avr-policy',report:'portal-reminders',...body});
 function retry(text){
  blocked=true;
  msg.replaceChildren(el('span',text),button('Reload',()=>{
   const kept=saveDraft();
   delete host.dataset.ready;
   mountReminders(host,game,call,kept);
  }));
 }
 let cfg,busy=false;
 try{
  cfg=await request({});
  if(!cfg.allowed||!cfg.settings||!Array.isArray(cfg.players))throw Error();
 }catch{return retry('Unable to load reminder settings.')}
 msg.textContent='';
 sessions.set(host,cfg);
 const write=async(item,value)=>{
  if(busy||blocked)return false;
  busy=true;msg.textContent='Saving…';
  try{
   const next=await request({item,value,revision:cfg.revision});
   if(next.conflict){retry('Settings changed elsewhere. Reload before saving.');return false}
   if(!next.allowed||next.revision!==cfg.revision+1||(next.settings[item]??next.templates[item])!==value)throw Error();
   // A switch and a template are independent fields on the same revision.
   // Advance only siblings on that exact revision. Never overwrite a draft.
   for(const panel of document.querySelectorAll('.reminder-admin')){
    const sibling=sessions.get(panel);
    if(panel!==host&&sibling?.revision===cfg.revision)sibling.revision=next.revision;
   }
   cfg=next;sessions.set(host,cfg);msg.textContent='Saved';
   return true;
  }catch{retry('Could not confirm this change. Reload to check the saved value.');return false}
  finally{busy=false}
 };
 if(game){saveDraft=composer(host,cfg,write,draft,onLanguageChange,()=>blocked);return}
 describeTool(host,'Switches save immediately. Members see private reminders on Sapphire Home after refreshing.');
 const bar=el('div',null,'ad-tools'),search=el('input'),find=el('label',null,'ad-search');
 search.type='search';search.placeholder='Search reminders';search.setAttribute('aria-label','Search reminders');
 find.innerHTML=glyph('search');
 find.append(search);
 const states=el('div',null,'ad-states');
 let filter='all';
 for(const [key,text] of [['all','All'],['on','On'],['off','Off']]){
  const chip=button('',()=>{filter=key;count()});
  chip.append(el('span',text),el('bdi'));
  chip.dataset.state=key;
  states.append(chip);
 }
 const compact=button('Compact',()=>{
  const active=compact.getAttribute('aria-pressed')!=='true';
  compact.setAttribute('aria-pressed',String(active));
  host.classList.toggle('is-compact',active);
 });
 compact.setAttribute('aria-pressed',String(host.classList.contains('is-compact')));
 compact.className='reminder-density';
 compact.insertAdjacentHTML('afterbegin',glyph('table'));
 bar.append(find,states,compact);
 const grid=el('div',null,'reminder-groups'),empty=el('p','No results','ad-caption');
 const rules=[],categories=el('div',null,'rule-categories'),layout=el('div',null,'rule-layout');
 categories.setAttribute('role','group');categories.setAttribute('aria-label','Categories');
 let group='';
 const symbols=['all','active','transfer','submitted','review'];
 for(const [index,heading] of ['',...groups.map(([name])=>name)].entries()){
  const choice=button('',()=>{group=heading;count()});
  choice.dataset.group=heading;
  choice.innerHTML=glyph(symbols[index]);
  choice.append(el('span',heading||'All categories'),el('bdi'));
  categories.append(choice);
 }
 const clearFilters=button('Clear filters',()=>{search.value='';filter='all';group='';count();search.focus()});
 const count=()=>{
  const term=search.value.toLowerCase().trim();
  const found=rules.filter(({text})=>!term||text.some(value=>translate(value).toLowerCase().includes(term)));
  const matches=(item,key)=>key==='all'||!!cfg.settings[item.key]===(key==='on');
  const filtered=found.filter(rule=>!group||rule.group===group);
  for(const choice of categories.children){
   const category=choice.dataset.group;
   choice.setAttribute('aria-pressed',String(group===category));
   choice.lastChild.textContent=found.filter(rule=>(!category||category===rule.group)&&matches(rule,filter)).length;
  }
  for(const chip of states.children){
   chip.setAttribute('aria-pressed',String(chip.dataset.state===filter));
   chip.lastChild.textContent=filtered.filter(item=>matches(item,chip.dataset.state)).length;
  }
  for(const item of rules)item.row.hidden=!filtered.includes(item)||!matches(item,filter);
  for(const section of grid.querySelectorAll('section.hub-card'))section.hidden=!section.querySelector('.reminder-rule:not([hidden])');
  clearFilters.hidden=empty.hidden=rules.some(item=>!item.row.hidden);
 };
 search.oninput=count;
 onLanguageChange(count);
 layout.append(categories,grid);
 grid.append(empty,clearFilters);
 host.append(bar,layout);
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
    for(const control of switches)control.disabled=blocked;
   });
   const state=el('span',null,'reminder-state'),track=el('span',null,'reminder-track');
   track.setAttribute('aria-hidden','true');toggle.append(state,track);
   const paint=()=>{toggle.setAttribute('aria-checked',String(!!cfg.settings[key]));state.textContent=cfg.settings[key]?'On':'Off'};
   const description=el('p',details);description.id='rule-'+key;
   toggle.setAttribute('role','switch');toggle.setAttribute('aria-label',title);toggle.setAttribute('aria-describedby',description.id);paint();
   row.append(el('strong',title),toggle,description);section.append(row);
   rules.push({key,row,group:heading,text:[heading,title,details]});
  }
  grid.append(section);
 }
 count();
}
function composer(host,cfg,write,kept,onLanguageChange,blocked){
 const form=el('section',null,'hub-card reminder-compose');
 const category=el('select'),body=el('textarea'),search=el('input'),list=el('div',null,'reminder-recipients'),preview=el('div');
 const audience=el('section',null,'hub-card reminder-audience'),review=el('section',null,'hub-card reminder-review');
 const selected=new Set(cfg.players.filter(p=>kept?.keys.has(p.key)));
 const working={...cfg.templates,...kept?.edits},edits=new Set(Object.keys(kept?.edits||{}));
 const notes=el('bdi'),total=el('bdi'),saved=el('span');
 let selectedOnly=false;
 const subset=button('',()=>{selectedOnly=!selectedOnly;render()});
 subset.className='reminder-selected';
 subset.append(el('span','Selected'),el('bdi'));
 total.setAttribute('role','status');
 for(const [key,[title]] of Object.entries(drafts))category.add(new Option(title,key));
 if(kept)category.value=kept.category;
 body.maxLength=500;body.rows=6;body.translate=false;search.type='search';search.placeholder='Find a player';
 const update=()=>{
  notes.textContent=body.value.length+' / 500';
  total.textContent=subset.lastChild.textContent=String(selected.size);
  subset.disabled=!selected.size&&!selectedOnly;
  clear.disabled=!selected.size;
  save.disabled=blocked()||body.disabled||!body.value.trim()||body.value.length>500;
  saved.textContent=edits.has(category.value)?'Unsaved changes':'';
  preview.replaceChildren();
  if(!selected.size)preview.append(el('p','Choose recipients to preview each message.'));
  for(const p of selected){
   const text=personalize(body.value,p.name),row=el('section',null,'reminder-draft');
   const copy=button('Copy message',async()=>{
    try{await navigator.clipboard.writeText(text);copy.textContent='Copied'}catch{copy.textContent='Select and copy the text below'}
   });
   copy.disabled=!text.trim()||text.length>500;
   const title=el('bdi',p.name);title.translate=false;
   const content=el('p',text);content.translate=false;
   const envelope=el('span',null,'draft-address');
   const seal=el('span',null,'recipient-face');seal.setAttribute('aria-hidden','true');monogram(seal,p.name);
   envelope.append(seal,title);
   row.append(envelope,copy,content,el('bdi',text.length+' / 500'));
   if(text.length>500)row.append(el('small','Please shorten this message.'));
   preview.append(row);
  }
 };
 const choose=()=>{body.value=working[category.value]??translate(drafts[category.value][1]);update()};
 const render=()=>{
  list.replaceChildren();
  subset.setAttribute('aria-pressed',String(selectedOnly));
  for(const p of cfg.players){
   if(selectedOnly&&!selected.has(p))continue;
   if(!p.name.toLowerCase().includes(search.value.trim().toLowerCase()))continue;
   const box=el('input');box.type='checkbox';box.checked=selected.has(p);
   box.onchange=()=>{
    box.checked?selected.add(p):selected.delete(p);
    if(selectedOnly){if(!selected.size)selectedOnly=false;render();(list.querySelector('input')||search).focus()}
    update();
   };
   const l=el('label'),name=el('bdi',p.name);name.translate=false;
   const face=el('span',null,'recipient-face');face.setAttribute('aria-hidden','true');monogram(face,p.name);
   l.append(face,name,box);list.append(l);
  }
  if(!list.childElementCount)list.append(el('p','No results'));
 };
 const clear=button('Clear selection',()=>{selected.clear();selectedOnly=false;render();update()});
 const save=button('Save template',async()=>{
  if(!body.value.trim()||body.value.length>500)return;
  save.disabled=body.disabled=category.disabled=true;
  if(await write(category.value,body.value)){working[category.value]=body.value;edits.delete(category.value)}
  body.disabled=category.disabled=false;update();
 });
 save.className='primary';
 search.oninput=render;category.onchange=choose;
 body.oninput=()=>{working[category.value]=body.value;edits.add(category.value);update()};
 const tools=el('div',null,'ad-actions');
 tools.append(save,saved,notes);
 form.append(label('Template',category),label('Message',body),el('p','Use {player} for the recipient’s game name. Each preview shows exactly what will be copied.'),tools);
 const selection=el('div',null,'ad-actions');
 selection.append(subset,clear);
 audience.append(label('Recipients',search),selection,list);
 const title=el('h3','Message previews');title.append(total);
 review.append(title,preview);
 const grid=el('div',null,'ad-compose');
 grid.append(audience,form,review);
 onLanguageChange(()=>{if(!Object.hasOwn(working,category.value))choose()});
 describeTool(host,'Copy each message to the matching chat. Only saved templates are shared with admins.');
 host.append(grid);
 render();choose();
 return ()=>({category:category.value,keys:new Set([...selected].map(p=>p.key)),
  edits:Object.fromEntries([...edits].map(key=>[key,working[key]]))});
}

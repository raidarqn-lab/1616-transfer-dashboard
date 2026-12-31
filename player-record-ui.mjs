import {matchesReading,readingServer} from './player-reading-scope.mjs?v=1';
import {PLAYER_LANGUAGES} from './passport-edit-core.mjs?v=zh-1';
import {explainProfileSection} from './profile-guidance.mjs?v=scout-rank-1';
import {revealAlert} from './profile-alerts.mjs?v=1';
import {getAbsenceStore,openAbsenceEditor,absenceRange,absenceStatus,statusLabels,calendarIcon} from './member-absences.mjs?v=self-absence-2';
const el=(tag,text,className)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(className)n.className=className;return n;};
export const fullNumber=value=>value===null||value===undefined||value===''||!Number.isFinite(Number(value))?'—':Math.round(Number(value)).toLocaleString();
function recordDialog(root,title,backLabel,confirmLabel,cls){
 const dialog=el('dialog',null,'record-prompt '+cls);
 dialog.setAttribute('aria-label',title);
 const content=el('div',null,'record-prompt-content'),footer=el('div',null,'record-prompt-actions');
 const back=el('button',backLabel),yes=el('button',confirmLabel,'primary record-save');
 back.type=yes.type='button';
 back.onclick=()=>dialog.close();
 yes.onclick=()=>dialog.close('confirmed');
 footer.append(back,yes);
 dialog.append(el('h2',title),content,footer);
 (root.closest('dialog')||root).append(dialog);
 return {content,open:()=>new Promise(resolve=>{
  dialog.onclose=()=>{dialog.remove();resolve(dialog.returnValue==='confirmed');};
  dialog.showModal();
 })};
}
export function confirmPlayerChanges(root,name,lines){
 const {content,open}=recordDialog(root,'Review changes','Back to editing','Confirm & save','overview-confirm');
 const who=el('strong',name);who.translate=false;
 content.append(who,el('p','These changes will update the same player record used by the Alliance Hub and Transfer Hub.'));
 for(const {label,before,after} of lines){
  const row=el('div',null,'record-change'),old=el('bdi',before||'Not recorded'),next=el('bdi',after||'Not recorded');
  if(before)old.translate=false;
  if(after)next.translate=false;
  row.append(el('strong',label),old,el('span','→'),next);
  content.append(row);
 }
 return open();
}
export function canLeaveRecord(root,proceed){
 if(root.querySelector('[data-record-saving="true"]'))return false;
 if(!root.querySelector('form[data-record-dirty="true"]'))return true;
 const {content,open}=recordDialog(root,'Discard unsaved changes?','Keep Editing','Discard Changes','record-discard');
 content.append(el('p','You have unsaved changes.'));
 open().then(discard=>{
  if(!discard)return;
  root.querySelectorAll('form[data-record-dirty]').forEach(f=>delete f.dataset.recordDirty);
  proceed?.();
 });
 return false;
}

// Keep the original alliance text until a selection is made. Creating a new
// alliance requires choosing the explicit option, even for a unique search.
export function alliancePicker(input,names){
 const normalize=value=>value.normalize('NFKC').toLocaleLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
 const alliances=[...new Set([...(names||[]),input.value].filter(Boolean))].sort((a,b)=>a.localeCompare(b));
 const existing=()=>alliances.find(name=>normalize(name)===normalize(input.value));
 const wrap=el('div',null,'record-alliance'),list=el('div',null,'record-options');
 const field=input.parentElement;
 field.className='record-alliance-field';
 input.id='record-alliance-input';field.htmlFor=input.id;
 input.autocomplete='off';input.placeholder='Search existing alliances';input.spellcheck=false;
 list.id='player-alliance-options';list.hidden=true;list.setAttribute('role','listbox');
 list.setAttribute('aria-label','Search existing alliances');
 input.setAttribute('role','combobox');input.setAttribute('aria-autocomplete','list');
 input.setAttribute('aria-controls',list.id);
 field.after(wrap);wrap.append(field,list);
 let active=-1,added='';
 function close(){
  list.hidden=true;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');active=-1;
 }
 function choose(option){
  if(!option||option.getAttribute('aria-disabled')==='true')return;
  input.value=option.dataset.value;
  added=option.dataset.new==='true'?input.value:'';
  input.setCustomValidity('');
  input.dispatchEvent(new Event('input',{bubbles:true}));
  close();input.focus();
 }
 function highlight(index){
  list.children[active]?.setAttribute('aria-selected','false');
  active=index;
  const item=list.children[active];
  if(!item)return;
  item.setAttribute('aria-selected','true');input.setAttribute('aria-activedescendant',item.id);
  item.scrollIntoView({block:'nearest'});
 }
 function show(all=false){
  list.replaceChildren();active=-1;input.removeAttribute('aria-activedescendant');
  const text=input.value.trim(),query=all?'':normalize(text);
  function option(label,value,isNew=false){
   const row=el('div',label);row.id=list.id+'-'+list.children.length;
   row.setAttribute('role','option');row.setAttribute('aria-selected','false');
   row.dataset.value=value;row.dataset.new=String(isNew);
   if(value)row.translate=false;
   row.onclick=()=>choose(row);list.append(row);return row;
  }
  if(!query)option('No alliance','');
  for(const name of alliances)if(normalize(name).includes(query))option(name,name);
  if(!all&&text&&!existing()){
   if(query.length>=2&&text.length<=40){
    const add=option('',text,true);
    add.translate=true;
    const name=el('bdi',text);name.translate=false;
    add.append(el('span','Add new alliance'),' · ',name);
   }
   else option('Use 2–40 characters for the alliance name.','').setAttribute('aria-disabled','true');
  }
  const rect=input.getBoundingClientRect(),body=input.closest('.player-body');
  const bottom=input.closest('.pr-editor')?body.getBoundingClientRect().bottom:body.querySelector('.record-save-bar').getBoundingClientRect().top;
  const below=bottom-rect.bottom;
  const above=rect.top-body.getBoundingClientRect().top;
  const up=below<170&&above>below;
  list.classList.toggle('above',up);
  list.style.maxHeight=Math.max(80,Math.min(240,(up?above:below)-10))+'px';
  list.hidden=false;list.scrollTop=0;input.setAttribute('aria-expanded','true');
  if(all&&input.value)highlight([...list.children].findIndex(item=>item.dataset.value===input.value));
 }
 list.onmousedown=event=>event.preventDefault();
 input.onclick=()=>{if(list.hidden){input.select();show(true);}else close();};
 input.onblur=close;
 input.addEventListener('input',event=>{
  if(!event.isTrusted)return;
  added='';input.setCustomValidity('');show();
 });
 input.onkeydown=event=>{
  if(event.isComposing)return;
  if(event.key==='Escape'&&!list.hidden){event.preventDefault();event.stopPropagation();close();return;}
  if(event.key==='Enter'&&!list.hidden&&active>=0&&!event.repeat){event.preventDefault();choose(list.children[active]);return;}
  if(!['ArrowDown','ArrowUp'].includes(event.key))return;
  event.preventDefault();
  if(list.hidden)show(true);
  const n=list.children.length;
  highlight(event.key==='ArrowDown'?(active+1)%n:active<=0?n-1:active-1);
 };
 close();
 return ()=>{
  const name=existing(),value=input.value.trim();
  if(name)input.value=name;
  else if(value&&added!==value){
   const message='Choose an existing alliance or select Add new alliance first.';
   input.setCustomValidity(window.NovaHubI18n?.t(message)||message);
   input.reportValidity();show();return null;
  }
  close();return !!value&&!name;
 };
}
export function renderRecordAbsences(root,member,alertId){
 const store=getAbsenceStore();
 const bar=el('div',null,'record-section-heading record-absence-heading');
 bar.append(el('h2','Absences'));
 explainProfileSection(bar.firstChild,'absences','Absences');
 const list=el('section',null,'record-absences');
 root.replaceChildren(...root.querySelectorAll(':scope > .pr-log-tabs'),bar,list);
 if(!store||store.error){
  list.append(el('h3','Availability Unavailable'));
  if(store){
   const retry=el('button','Try Again');retry.type='button';retry.onclick=()=>store.refresh();
   list.append(retry);
  }
  return;
 }
 if(!store.ready){list.append(el('p','Loading availability…'));return;}
 function control(label,initialId){
  const button=el('button',label);button.type='button';button.setAttribute('aria-haspopup','dialog');
  button.onclick=()=>openAbsenceEditor({member,store,initialId});
  return button;
 }
 if(store.canEdit){
  const add=control('Add Absence',null);add.className='primary';add.prepend(calendarIcon());bar.append(add);
 }else list.append(el('p','Your leadership access allows viewing only.'));
 const history=store.history(member.key);
 list.append(el('h3','Saved Absences ('+history.length+')'));
 if(!history.length)list.append(el('p','No absences recorded for this member.'));
 for(const record of history){
  const row=el('article'),line=el('div'),state=absenceStatus(record);
  const tag=el('span',statusLabels[state]);tag.dataset.state=state;
  line.append(tag,el('strong',absenceRange(record)));
  if(store.canEdit&&!record.cancelled)line.append(control('Edit',record.id));
  row.append(line,el('p',record.reason));
  if(record.notes){
   const notes=el('p',record.notes,'record-absence-notes');notes.translate=false;row.append(notes);
  }
  const recorder=el('small','Recorded By '),name=el('bdi',record.recorderName||store.recorders.find(p=>String(p.key)===String(record.recorderKey))?.name||'Leadership');
  name.translate=false;recorder.append(name);row.append(recorder);list.append(row);
  if(alertId&&alertId===record.id)revealAlert(row);
 }
 list.append(el('small','Shows an Away flag across attendance views. Attendance and penalty decisions stay manual.'));
}
export function recordIcon(key){
 if(key==='absences')return calendarIcon();
 const paths={
  all:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  moon:'M20.8 14A9 9 0 0 1 10 3.2 9 9 0 1 0 20.8 14Z',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4',
  search:'M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-2 6 6 6',
  log:'M5 3h15v18H5z M3 7h4m-4 5h4m-4 5h4M10 8h6m-6 4h6m-6 4h4',
  folder:'M3 6a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z M3 10h18',
  more:'M5 12h.01M12 12h.01M19 12h.01',chevron:'M6 9l6 6 6-6',
  minus:'M5 12h14',plus:'M5 12h14M12 5v14',check:'M4 12l5 5L20 6',
  refresh:'M3 12a9 9 0 0 1 15-6l3 3m0-6v6h-6M21 12a9 9 0 0 1-15 6l-3-3m0 6v-6h6',
  download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  trash:'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  tags:'M3 4h9l9 9-8 8-10-10z M9 8a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
  edit:'m15 5 4 4M4 16 17 3q1-1 2 0l2 2q1 1 0 2L8 20l-5 1z',
  close:'m6 6 12 12 M6 18 18 6',arrow:'M4 12h16m-6-6 6 6-6 6',
  chart:'M4 4v16h17 M9 15v-5m5 5V4m5 11V8',table:'M3 4h18v16H3z M3 9h18M3 14h18M10 9v11',
  power:'M14 2 4 14h7l-1 8 10-13h-7z',gamePower:'M12 2 3 6v6c0 5 5 8 9 10 4-2 9-5 9-10V6L12 2Z M8 13l4-4 4 4',
  kills:'m4 3 4 1 11 12-3 3L4 7z M14 20l6-6m-2 4 3 3M14 7l2-3 5-1-1 4-3 3M4 14l6 6m-4-2-3 3m5-5 2-2',
  hqLevel:'M3 21V7h4v4h3V7h4v4h3V7h4v14z M10 21v-5h4v5 M12 7V2l5 2-5 1',
  giftLevel:'M4 10v11h16V10M2.5 6.5h19V10h-19zM12 6.5V21M12 6.5C12 4 10 2 8 2a2.25 2.25 0 0 0 0 4.5h8A2.25 2.25 0 0 0 16 2c-2 0-4 2-4 4.5Z',
  likes:'M7.5 10 12 5.5V2a3 3 0 0 1 3 3v4h4.2a2 2 0 0 1 2 2.5l-1.7 7A3.3 3.3 0 0 1 16 21H7.5M2.5 10h5v11h-5z',
  meteorite:'M4 12a5.7 5.7 0 1 0 8 8L22 4l-7 4 2-6Z M10 15a2 2 0 1 0-4 0 2 2 0 1 0 4 0',
  discord:'M3 4h18v13H9l-6 4Z M7 9h10m-10 4h6',
  stars:'M12 2l3 6.3 7 .9-5 4.9 1.2 7L12 18l-6.2 3.1 1.2-7-5-4.9 7-.9Z',ranking:'M3 20h18M5 16v-4h3v4M11 16V4h3v12M17 16V8h3v8',penalties:'M12 2 3 6v6c0 5 5 8 9 10 4-2 9-5 9-10V6L12 2Z M12 7v5 M12 16h.01',squads:'M3 4h18v16H3z M7 8h4v5H7z M14 8h4 M14 12h4 M7 16h11',vs:'m4 3 16 18 M20 3 4 21 M3 15l6 6 M15 21l6-6',donations:'M4 8h16v13H4z M3 5h18v4H3z M12 5v16 M12 5C3-3 1 8 12 5 M12 5c9-8 11 3 0 0',desert_storm:'M3 6h18 M5 10h14 M8 14h10 M10 18h4',canyon_storm:'m2 18 6-12 4 7 4-10 6 15H2',bounties:'M12 2v4 M12 18v4 M2 12h4 M18 12h4 M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14 M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',trains:'M6 3h12v14H6z M6 10h12 M12 3v7 M8 17l-3 4 M16 17l3 4 M8 14h1 M15 14h1',season:'M5 22V3h14l-3 5 3 5H5',contributions:'M3 21h18 M5 21V12h4v9 M10 21V7h4v14 M15 21V3h4v18',hr:'M8 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6 M2 21v-4a6 6 0 0 1 12 0v4 M16 5a3 3 0 0 1 0 6 M17 14a5 5 0 0 1 5 5v2',server_plans:'M4 3h16v18H4z M8 7h8 M8 12h8 M8 17h4',reports:'M4 3v18h18 M8 16l4-6 4 3 5-7'};
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');for(const [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.6','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(k,v);const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',paths[key]||paths.all);svg.append(path);return svg;
}
const profileReadings=[['giftLevel','Gift level'],['likes','Likes']];
export function profileValue(key,reading,now=Date.now()){
 const at=Date.parse(reading?.observedAt),n=reading?.value;
 if(!Number.isSafeInteger(n)||typeof reading?.observedAt!=='string'||!Number.isFinite(at)||at>now||
   !(key==='giftLevel'?n>=1&&n<=1000:key==='likes'&&n>=0&&n<1e12))return null;
 return {at,value:n};
}
export function recordMetrics(profile,showScout){
 const row=el('div',null,'record-metrics');
 if(showScout)row.classList.add('has-scout');
 for(const [key,label,value] of [
  ['power','Total Hero Power',profile.power==null||profile.power===''?null:Number(profile.power)*1e6],
  ['gamePower','Total Individual Power',profile.gamePower],['kills','Kills',profile.kills],['hqLevel','Headquarters',profile.hqLevel],
  ...(showScout?profileReadings:[])
 ]){
  const card=el('div',null,'record-metric'),caption=el('span',label);
  card.dataset.metric=key;
  caption.prepend(recordIcon(key));
  const total=el('strong',fullNumber(value));
  card.append(caption,total,recordIcon(key));
  if(profileReadings.some(([field])=>field===key)){
   const source=el('small','Loading…','record-observed');
   card.append(source);card.setAttribute('aria-busy','true');
  }
  row.append(card);
 }
 return row;
}
const scoutFields=[
 ['name','Player name'],['tag','Alliance'],['role','Member Rank'],['sourceServer','Source server'],
 ['professionType','Profession'],['professionLevel','Profession level'],['armyPower','Army power'],
 ['buildingPower','Building power'],['sciencePower','Research power'],
 ['squadEquipPower','Squad equipment power'],['dominatorPower','Overlord power'],
 ['peakPower','Peak power'],['wins','Wins'],['losses','Losses'],['troopLosses','Troops lost']
];
function observedTime(at){
 const when=new Date(at),locale=document.documentElement.lang||undefined;
 const stamp=el('time',when.toLocaleString(locale,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',
   year:when.getFullYear()===new Date().getFullYear()?undefined:'numeric'}));
 stamp.dateTime=when.toISOString();stamp.title=when.toLocaleString(locale);
 return stamp;
}
function scoutReading(item){
 const at=Date.parse(item?.observedAt),value=item?.value;
 if(!Number.isFinite(at)||at>Date.now()||!Number.isSafeInteger(value)||value<0||value>=1e12)return null;
 return {at,value};
}
function scoutDetail(key,item){
 if(key==='name'||key==='tag'){
  const at=Date.parse(item?.observedAt);
  return Number.isFinite(at)&&at<=Date.now()&&typeof item.value==='string'&&item.value.trim()?{at,text:item.value}:null;
 }
 const reading=scoutReading(item);
 if(!reading)return null;
 const {at,value}=reading;
 const text=key==='professionType'?({101:'Engineer',102:'War Leader'})[value]:
  key==='role'?'R'+value:key==='sourceServer'?String(value):fullNumber(value);
 return text?{at,text}:null;
}
// Server boards are sampled independently. A stage identifier is never power.
export function profileRankings(boards,server){
 const entries=[];
 const zone=readingServer(server);if(!zone)return entries;
 for(const [key,label] of [['thp','Total Hero Power'],['hero_power','Strongest Hero Power'],['overlord','Overlord rank'],['hq','Headquarters Level']]){
  const item=boards?.[key],rank=item?.rank;
  if(!matchesReading(item,zone,true)||!Number.isInteger(rank)||rank<1||rank>100)continue;
  const reading=scoutReading({value:key==='overlord'?rank:item.value,observedAt:item.observedAt});
  if(!reading||!reading.value||(key==='hq'&&reading.value>100))continue;
  const previous=scoutReading({value:item.previousValue,observedAt:item.previousAt});
  const compare=['hq','thp'].includes(key)&&previous?.value>0&&previous.at<reading.at&&(key!=='hq'||previous.value<=100);
  entries.push({key,label,rank,server:zone,...reading,previous:compare?previous:null});
 }
 return entries;
}
function rankLabel(board){
 const badge=el('bdi','S'+board.server+' · #'+board.rank,'board-rank');
 badge.dataset.board=board.key;
 return badge;
}
function metricReading(total,latest,board,directory){
 const old=total.parentElement.querySelector('.metric-reading');
 if(!latest){old?.remove();return;}
 const prior=latest===board?board.previous:null;
 const different=directory!=null&&directory!==''&&Number(directory)!==latest.value;
 const expandable=different||Boolean(prior);
 const tag=expandable?'details':'small';
 const note=old?.localName===tag?old:el(tag,null,'metric-reading');
 const line=expandable?(note.querySelector('summary')||el('summary')):note;
 line.replaceChildren();
 if(latest===board)line.append(rankLabel(board));
 if(prior&&prior.value!==latest.value){
  const delta=latest.value-prior.value;
  line.append(el('bdi',(delta>0?'+':'')+fullNumber(delta),delta>0?'gain':'drop'));
 }
 if(!line.childElementCount)line.append(observedTime(latest.at));
 if(expandable){
  if(!line.parentElement)note.append(line);
  note.querySelector('.metric-context')?.remove();
  const context=el('div',null,'metric-context');
  if(latest===board)context.append(observedTime(latest.at));
  if(prior)context.append(el('span','Previous reading'),el('bdi',fullNumber(prior.value)),observedTime(prior.at));
  if(different)context.append(el('span','Directory'),el('bdi',fullNumber(directory)));
  note.append(context);
 }
 if(note!==old){old?.remove();total.after(note);}
}
const factLabels={name:'Player name',tag:'Alliance',role:'Member Rank',sourceServer:'Home server',
 professionType:'Profession',professionLevel:'Profession level',hero_power:'Strongest hero power'};
function observedFact(body,key,detail,board,sharedTime){
 const pair=body.querySelector('[data-fact="'+factLabels[key]+'"]');
 if(!pair)return;
 const value=pair.querySelector('dd');
 const missing=pair.classList.contains('record-unreported');
 const current=(value.querySelector('span')||value).textContent.trim();
 const note=el(missing?'span':'dd',null,'profile-reading');
 if(missing||current!==detail.text){
  // Keep the shared value and editor intact, even for a conflicting observation.
  const reading=el('bdi',detail.text);
  if(['name','tag','sourceServer'].includes(key))reading.translate=false;
  note.append(reading);
 }
 if(board)note.append(rankLabel(board));
 if(!note.childElementCount)return;
 if(!missing||detail.at!==sharedTime)note.append(observedTime(detail.at));
 pair.dataset.observation=key;
 if(missing){
  // Keep the editable field and its placeholder for a later empty or denied read.
  if(!value.querySelector('.pr-pencil,.fact-fallback')){
   const fallback=el('span',null,'fact-fallback');fallback.append(...value.childNodes);value.append(fallback);
  }
  value.prepend(note);
 }else pair.append(note);
}
const powerKeys=['armyPower','buildingPower','sciencePower','squadEquipPower','dominatorPower'];
function renderPower(list,parts){
 list.replaceChildren();
 parts.sort((a,b)=>b.value-a.value);
 const top=parts[0]?.value;
 for(const {cell,value} of parts){
  if(top>0&&parts.length>1){
   const track=el('div',null,'power-track'),bar=el('i');
   track.setAttribute('aria-hidden','true');
   bar.style.width=100*value/top+'%';
   track.append(bar);cell.append(track);
  }
  list.append(cell);
 }
}
// The game setting is read-only and independent of the chosen contact language.
function renderGameLanguage(panel,item,server){
 panel.querySelector('[data-game-language]')?.remove();
 if(!matchesReading(item,server)||typeof item.value!=='string'||typeof item.observedAt!=='string')return;
 const code=item.value.replace('_','-'),at=Date.parse(item.observedAt);
 if(!Object.hasOwn(PLAYER_LANGUAGES,code)||!(at>0&&at<=Date.now()))return;
 const pair=el('div'),value=el('dd'),label=el('bdi',PLAYER_LANGUAGES[code]);
 pair.dataset.gameLanguage=code;
 label.translate=false;label.lang=code;
 value.append(label);
 pair.append(el('dt','Game language'),value,observedTime(at));
 panel.querySelector('dl').append(pair);
}
export function attachScoutProfile(body,profile,read){
 const row=body.querySelector('.record-metrics');
 const panel=body.querySelector('[data-fact="Player UID"]').closest('.player-info-card');
 const heading=panel.querySelector('h3'),tools=el('div',null,'stat-tools');
 const summary=el('small','Loading…'),refresh=el('button','Refresh','stat-refresh');
 const power=el('dl',null,'stat-power'),combat=el('dl',null,'stat-combat');
 const notice=el('small',null,'stat-warning');
 const breakdown=el('details',null,'player-info-card combat-readings');
 const toggle=el('summary'),content=el('div',null,'combat-grid');
 toggle.append(el('span','Combat & growth'));
 content.append(power,combat);breakdown.append(toggle,content);breakdown.hidden=true;
 panel.after(breakdown);
 refresh.type='button';refresh.prepend(recordIcon('refresh'));
 heading.before(tools);tools.append(heading,refresh,notice);
 tools.append(summary);
 let hasReading=false;
 const render=stats=>{
  notice.textContent='';
  const saved=stats?.profile;
  const fields=matchesReading(saved,profile.server)&&(!profile.sourceUid||saved.uid===profile.sourceUid)?saved.fields:null;
  renderGameLanguage(panel,stats?.gameLanguage,profile.server);
  const boards=new Map(profileRankings(stats?.boards,profile.server).map(b=>[b.key,b]));
  const captured=scoutReading(fields?.power);
  hasReading=Boolean(captured||panel.querySelector('[data-game-language]')||boards.size||stats?.totalPower||stats?.likes||stats?.giftLevel);
  summary.replaceChildren();
  if(captured)summary.append(el('bdi','S'+saved.server),observedTime(captured.at));
  for(const pair of body.querySelectorAll('[data-observation]')){
   pair.querySelector('.profile-reading')?.remove();delete pair.dataset.observation;
  }
  const hero=boards.get('hero_power');
  if(hero)observedFact(body,'hero_power',{text:fullNumber(hero.value),at:hero.at},hero,captured?.at);
  for(const [key] of profileReadings){
   const card=row.querySelector('[data-metric="'+key+'"]'),reading=profileValue(key,stats?.[key]);
   card.querySelector('strong').textContent=reading?fullNumber(reading.value):'—';
   const source=card.querySelector('small');
   if(reading)source.replaceChildren(observedTime(reading.at));
   else source.textContent=stats&&!stats[key]?'No readings yet':'Unavailable';
   card.removeAttribute('aria-busy');
  }
  for(const [key,item] of [['power',null],['gamePower',stats?.totalPower],['kills',stats?.kills?.at(-1)],['hqLevel',fields?.hq]]){
   const card=row.querySelector('[data-metric="'+key+'"]'),total=card.querySelector('strong');
   const board=boards.get(key==='power'?'thp':key==='hqLevel'?'hq':'');
   const reading=scoutReading(item);
   const latest=board&&(!reading||board.at>=reading.at)?board:reading;
   const directory=key==='power'&&profile.power!=null&&profile.power!==''?Number(profile.power)*1e6:profile[key];
   total.textContent=fullNumber(latest?.value??directory);
   metricReading(total,latest,board,directory);
  }
  combat.replaceChildren();power.replaceChildren();
  const overlord=boards.get('overlord');
  if(overlord){
   const pair=el('div'),value=el('dd','#'+overlord.rank);
   pair.dataset.board='overlord';
   pair.append(el('dt','Overlord rank'),value);
   if(overlord.at!==captured?.at)pair.append(observedTime(overlord.at));
   combat.append(pair);
  }
  if(!captured){breakdown.hidden=!combat.childElementCount;return;}
  const parts=[];
  for(const [key,label] of scoutFields){
   const detail=scoutDetail(key,fields[key]);if(!detail)continue;
   if(factLabels[key]){observedFact(body,key,detail,null,key==='professionLevel'||key==='professionType'||key==='sourceServer'?captured.at:null);continue;}
   if(powerKeys.includes(key)&&key!=='armyPower'&&!fields[key].value)continue;
   const cell=el('div');
   cell.dataset.stat=key;
   cell.append(el('dt',label),el('dd',detail.text));
   if(detail.at!==captured.at)cell.append(observedTime(detail.at));
   if(powerKeys.includes(key))parts.push({cell,value:fields[key].value});
   else combat.append(cell);
  }
  renderPower(power,parts);
  breakdown.hidden=!parts.length&&!combat.childElementCount;
 };
 // Refresh only the visible Hub overview. Never touch an edit or another player.
 const current=()=>panel.isConnected&&body.closest('dialog')?.open;
 let timer;
 async function load(force){
  clearTimeout(timer);
  if(!current())return;
  if(!force||(!document.hidden&&!body.querySelector('form'))){
   refresh.disabled=true;
   try{
    const {scoutStats}=await read(force);
    if(current())render(scoutStats);
   }catch(error){
    if(current()){
     if(hasReading&&(error?.status>=500||error?.name==='TimeoutError'||(!error?.status&&error?.name==='TypeError')))notice.textContent='Scores could not refresh.';
     else render(null);
    }
   }
   finally{refresh.disabled=false;}
  }
  if(current())timer=setTimeout(()=>load(true),30000);
 }
 refresh.onclick=()=>load(true);
 load(false);
}
function linkedAccounts(root,profile,accounts){
 if(!Array.isArray(accounts)||accounts.length<2||!accounts.some(p=>p.key===profile.key))return;
 const section=el('section',null,'record-linked-accounts');
 section.append(el('h3','Main & alternate accounts'));
 const list=el('div');
 for(const member of accounts){
  const current=member.key===profile.key;
  const item=el(current?'div':'button'),name=el('strong',member.name);
  name.translate=false;
  const role=el('span',member.main?'Main':'Alt');
  const meta=el('small',[member.alliance,member.server&&'WZ '+member.server].filter(Boolean).join(' · '));
  meta.translate=false;
  const info=el('span');info.append(name,meta);
  item.append(role,info);
  if(current){
   item.setAttribute('aria-current','true');item.append(el('small','This profile'));
  }else{
   item.type='button';
   const arrow=el('span','→');arrow.setAttribute('aria-hidden','true');item.append(arrow);
   item.onclick=()=>{
    const open=()=>window.dispatchEvent(new CustomEvent('nova-search-player-open',{detail:{member:{...member}}}));
    if(canLeaveRecord(root,open))open();
   };
  }
  list.append(item);
 }
 section.append(list);return section;
}
export function refineRecordOverview(root,profile,full){
 const heading=root.querySelector(':scope > h2'),edit=root.querySelector('.overview-edit'),toolbar=el('div',null,'record-section-heading');heading.before(toolbar);edit.prepend(recordIcon('edit'));edit.classList.add('primary');toolbar.append(heading,edit);
 const grid=root.querySelector('.player-info-grid');grid.classList.add('record-facts');
 // Key statistics are shown once, in the visual summary above.
 for(const pair of grid.querySelectorAll('dl>div')){const label=pair.querySelector('dt')?.textContent;if(['Hero power (M)','Kills','HQ','Game power'].includes(label))pair.remove();if(pair.querySelector('dd')?.textContent==='Not recorded')pair.classList.add('record-unreported');}
 const related=linkedAccounts(root,profile,full.linkedAccounts);if(related)grid.before(related);
 const access=el('details',null,'record-access');access.append(el('summary','Account Access'));const p=full.portalAccess;access.append(el('p',`Alliance Hub: ${p?.linked?p.allianceHub:'Not linked'} · Transfer Portal: ${p?.linked?p.transferPortal:'Not linked'}`));root.append(access);
}

// Build results only from tabs available to this viewer. Field names and routes
// are stable even when the Hub translates the rendered labels.
const synonyms={
 all:'overview stats statistics',squads:'squad tank missile aircraft base skins turkey coupons gifts',
 discord:'username roles family account links',absences:'away availability leave vacation sick holiday palm',
 vs:'vs scores duel radar training health protection target points',donations:'weekly donate minimum',
 pvp:'pvp canyon desert storm attendance enrollment no show member reply training',trains:'train conductor rotation history',
 ranking:'avr rank loyalty',penalties:'flag yield discipline warnings deductions strikes shield violations',hr:'notes hr flag yield reminders follow up overdue',
 kills:'kills history cumulative change growth', 'total-power':'total individual power troops game power change history',
 tags:'membership plans transfer hard save leaving departure labels folders notes',reports:'participation export download',stars:'awards'
};
const destinations=[
 ['all','Edit Player Details','edit','edit save change'],
 ['all','Player name','name'],['all','Translated name','translatedName'],
 ['all','Nicknames / aliases','aliases','nickname alias'],['all','Alliance','alliance','tag'],
 ['all','Server','server','warzone wz'],['all','Member Rank','allianceRank','alliance rank membership rank r1 r2 r3 r3+ r4 r5'],
 ['all','Hero power (M)','power','thp total hero power'],['all','Profession level','profession'],['all','Kills','kills'],
 ['all','Game Power','gamePower'],['all','Headquarters','hqLevel','hq'],
 ['all','Account Access','access','login portal'],['squads','Growth Journal','growth'],
 ['squads','Planning & Alts','planning','alternate accounts'],
 ['all','Preferred language','preferredLanguage','language spoken'],['all','Home server','homeServer'],
 ['all','VIP','vipLevel'],['all','Profession','professionType','engineer war leader'],['all','Strongest hero power','strongestHeroPower'],
 ...['Player UID','Membership history','Previous in-game names'].map(k=>['all',k,'fact'])
];
const normalize=value=>value.toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}+]+/gu,' ').trim();
export function profileMatches(choices,query,t=s=>s){
 const term=normalize(query),words=term.split(' '),tabs=new Map(choices);
 const items=choices.map(([key,label])=>[key,label,'',synonyms[key]]);
 if(term){
  items.push(...destinations.filter(([key])=>tabs.has(key)));
  if(tabs.has('all')&&tabs.has('total-power'))items.push(...profileReadings.map(([field,label])=>['all',label,field,'']));
 }
 return items.map(([key,label,target,aliases=''])=>{
  const name=normalize(t(label)),text=normalize([name,label,aliases,t(tabs.get(key)),editableTargets.has(target)?'edit':''].join(' '));
  return {key,label,target,rank:name===term?0:name.startsWith(term)?1:name.includes(term)?2:3,text};
 }).filter(item=>words.every(word=>item.text.includes(word))).sort((a,b)=>a.rank-b.rank);
}
export function profileSearch(dialog,tabs,choices,groups,go,logTabs){
 const visible=key=>[tabs,logTabs].some(bar=>bar?.querySelector('[data-key="'+key+'"]:not([hidden])'));
 const category=new Map();
 let group;
 for(const [key] of choices){
  if(groups[key])group=groups[key];
  category.set(key,['hr','absences','penalties'].includes(key)?'Member Log':group);
 }
 const wrap=el('div',null,'record-search'),input=el('input'),list=el('div',null,'record-results');
 input.type='search';input.placeholder='Search this profile';input.autocomplete='off';
 list.id='profile-destinations';list.setAttribute('role','listbox');
 for(const [key,value] of Object.entries({role:'combobox','aria-label':input.placeholder,'aria-controls':list.id,'aria-autocomplete':'list','aria-keyshortcuts':'/'}))input.setAttribute(key,value);
 const browse=el('button','Sections','record-browse');
 browse.type='button';browse.setAttribute('aria-haspopup','listbox');browse.setAttribute('aria-controls',list.id);
 browse.prepend(recordIcon('all'));
 wrap.append(recordIcon('search'),input,el('kbd','/'),browse,list);
 dialog.querySelector('.record-window-actions').before(wrap);
 let active=0;
 function close(){
  list.hidden=true;input.setAttribute('aria-expanded','false');browse.setAttribute('aria-expanded','false');
  input.removeAttribute('aria-activedescendant');
 }
 function select(i){
  const options=list.querySelectorAll('[role=option]');
  if(!options.length)return;
  options[active]?.setAttribute('aria-selected','false');
  active=(i+options.length)%options.length;
  const row=options[active];row.setAttribute('aria-selected','true');
  input.setAttribute('aria-activedescendant',row.id);
  row.scrollIntoView({block:'nearest'});
 }
 function show(){
  const allowed=choices.filter(([key])=>visible(key));
  const results=profileMatches(allowed,input.value,s=>window.NovaHubI18n?.t(s)||s);
  list.replaceChildren();input.removeAttribute('aria-activedescendant');
  results.forEach(({key,label,target},index)=>{
   const row=el('div');row.id='profile-result-'+index;row.setAttribute('role','option');
   row.append(recordIcon(editableTargets.has(target)?'edit':key),el('span',label));
   row.append(el('small',!target?category.get(key):key==='squads'?'Passport':editableTargets.has(target)?'Edit Player Details':'Overview'));
   row.onclick=()=>{
    close();input.value='';input.blur();
    if(visible(key))go(key,{target,label});
   };
   list.append(row);
  });
  if(!results.length){const empty=el('p','No results');empty.setAttribute('role','status');list.append(empty);}
  list.hidden=false;list.scrollTop=0;input.setAttribute('aria-expanded','true');
  browse.setAttribute('aria-expanded',String(document.activeElement===browse));select(0);
 }
 close();
 list.onmousedown=e=>e.preventDefault();
 input.onfocus=input.oninput=show;input.onclick=()=>{if(list.hidden)show();};
 input.onblur=browse.onblur=close;
 browse.onclick=()=>{
  if(!list.hidden){close();return;}
  browse.focus();input.value='';show();
 };
 input.onkeydown=browse.onkeydown=e=>{
  if(e.isComposing)return;
  if(e.key==='Escape'&&!list.hidden){e.preventDefault();e.stopPropagation();close();input.value='';return;}
  if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();if(list.hidden)show();else select(active+(e.key==='ArrowDown'?1:-1));}
  if(e.key==='Enter'&&!list.hidden){e.preventDefault();list.querySelector('[aria-selected=true]')?.click();}
 };
 dialog.onkeydown=e=>{
  if(e.key==='/'&&e.target.closest('dialog')===dialog&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.target.closest('input,select,textarea,[contenteditable],dialog.record-prompt')){
   e.preventDefault();input.focus();input.select();show();
  }
 };
}
export const editableTargets=new Set(['edit','name','translatedName','aliases','server','alliance','allianceRank','power','profession','kills','preferredLanguage','homeServer','vipLevel','professionType','strongestHeroPower','gamePower','hqLevel']);
export function locateField(body,{target,label}){
 if(editableTargets.has(target)){
  if(!body.dataset.editing){
   if(target!=='edit'&&!body.querySelector('[data-edit="'+target+'"]'))return locateField(body,{target:'fact',label});
   body.querySelector('.overview-edit').click();
  }
  const field=body.querySelector('[data-field="'+(target==='edit'?'name':target)+'"]');
  field?.focus();field?.scrollIntoView({block:'center'});return;
 }
 let node;
 if(target==='access'){node=body.querySelector('.record-access');node.open=true;}
 else if(target==='fact')node=[...body.querySelectorAll('[data-fact]')].find(n=>n.dataset.fact===label);
 else node=body.querySelector('[data-metric="'+target+'"]');
 if(!node)return;
 node.tabIndex=-1;node.focus({preventScroll:true});node.scrollIntoView({block:'center'});
}

// Use the Hub's own theme action so persistence and other open tabs stay in sync.
export function profileActions(close){
 const actions=el('div',null,'record-window-actions');
 const toggle=document.getElementById('hub-theme-toggle');
 if(toggle){
  for(const [mode,icon] of [['dark','moon'],['light','sun']]){
   const button=el('button',null,'record-theme');
   button.type='button';button.dataset.mode=mode;
   button.title='Switch to '+mode+' mode';button.setAttribute('aria-label',button.title);
   button.append(recordIcon(icon));
   button.onclick=()=>toggle.click();
   actions.append(button);
  }
 }
 actions.append(close);
 return actions;
}

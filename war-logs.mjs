// One read model for the Alliance Hub and its existing player profile dialog.
// Keep view.alliance.log names intact. params carries target before origin.
const limit=25;
let eventSequence=0;
export function locationText(raw){
 const [server,point]=String(raw).split('|');
 if(!/^\d+\|\d+$/.test(raw)||point<1||point>1000000)return '—';
 return '#'+server+' ('+((point-1)%1000)+','+Math.floor((point-1)/1000)+')';
}
export function warRequest({playerKey,offset,sort,descending,query,attacker,defender,location,type,hitKind,direction,period,startMs,endMs,outcome,opponent,repeat,playerName,playerTag}){
 const input={action:'hub-content-list',kind:'nvsp-war-logs',alliance:'NvSP',limit,offset,sort,descending};
 if(playerKey!==undefined){
  if(typeof playerKey!=='string'||!playerKey.trim())throw Error('Missing player key');
  input.playerKey=playerKey;
 }
 for(const [key,value] of Object.entries({query,attacker,defender,location,type,hitKind,direction,period,outcome,opponent,repeat})){
  if(value?.trim())input[key]=key==='type'?Number(value):value.trim();
 }
 if(period==='custom'){
  if(!Number.isSafeInteger(startMs)||!Number.isSafeInteger(endMs)||startMs>=endMs)throw Error('Invalid range');
  Object.assign(input,{startMs,endMs});
 }
 if(playerName&&typeof playerTag==='string'){
  delete input.query;input.playerName=playerName;input.playerTag=playerTag;
 }
 return input;
}
// alliance_record_tips_{type}. Results are always from NvSP's perspective.
const hits={
 60:['base','Victory'],61:['base','Defeat'],68:['base','Heavy losses'],69:['base','Defense held'],
 72:['rally','Heavy losses'],73:['rally','Defense held'],76:['tile','Victory'],77:['tile','Defeat'],
 78:['tile','Heavy losses'],79:['tile','Defense held']
};
const tiles={100281:'Iron Mine',100317:'Farmland',129027:'Gold Mine'};
export function describeHit(log){
 const [kind,outcome]=hits[log.type]||['unknown','Unknown result'];
 const label=kind==='tile'?tiles[log.params[4]]||'Resource tile':
  kind==='rally'?'Base rally':kind==='base'?'Base attack':'Unknown hit';
 return {kind,label,outcome,incoming:log.params[2]==='NvSP',positive:outcome==='Victory'||outcome==='Defense held'};
}
// The map point is where the hit occurred, never the player's primary server.
export function playerOrigin(log,defender){
 const data=log[defender?'defenderOrigin':'attackerOrigin'];
 const recorded=log.params[defender?2:0];
 const tag=recorded||data?.tag||'';
 const server=String(data?.server??'');
 const valid=/^[1-9][0-9]{0,5}$/.test(server)&&
  (['profile','name'].includes(data?.source)||(recorded&&['tag','alliance'].includes(data?.source)));
 const alliance=typeof data?.allianceName==='string'&&(!recorded||!data.tag||data.tag===recorded)?data.allianceName.trim():'';
 const estimate=data?.source==='alliance'?'Likely':data?.source==='profile'?'':'Possible';
 return {server:valid?server:'',estimate:valid?estimate:'',tag,alliance,recorded,
  current:recorded&&data?.currentTag&&data.currentTag!==recorded?data.currentTag:''};
}
const houseLabels={home:'Same server · 1616',away:'Other server',duel:'Saturday duel opponent',unknown:'Server unknown'};
export function houseKind(log,defender){
 const data=log[defender?'defenderOrigin':'attackerOrigin'];
 const {server}=playerOrigin(log,defender);
 if(!server)return 'unknown';
 if(data.duel===true&&data.source==='profile')return 'duel';
 return server==='1616'?'home':'away';
}
function house(kind){
 const icon=el('i',undefined,'war-house war-house-'+kind);
 icon.setAttribute('role','img');icon.setAttribute('aria-label',houseLabels[kind]);
 icon.title=houseLabels[kind];

 return icon;
}
function houseKey(logs){
 const key=el('div',undefined,'war-house-key');
 const kinds=['home','away'];
 if(logs.some(row=>[false,true].some(side=>houseKind(row,side)==='duel')))kinds.push('duel');
 for(const kind of kinds){
  const item=el('span'),icon=house(kind);icon.setAttribute('aria-hidden','true');
  item.append(icon,el('span',houseLabels[kind]));key.append(item);
 }
 return key;
}
export function eventSides({params,attackerKey,defenderKey}){
 const [from,name,to,target]=params;
 return [[from,name,locationText(params.at(-1)),attackerKey],[to,target,locationText(params.at(-2)),defenderKey]];
}
export const el=(tag,text,style)=>{
 const node=document.createElement(tag);
 if(text!==undefined)node.textContent=text;
 if(style)node.className=style;
 return node;
};
export function button(label,run){
 const node=el('button',label);node.type='button';node.onclick=run;
 return node;
}
export function literal(tag,text,style){
 const node=el(tag,text,style);node.translate=false;node.dir='auto';return node;
}
// The search is scoped to observed names, including players without a directory key.
function participantSearch(host,{call,playerKey,active,submit,dirty,denied}){
 const box=el('div',undefined,'war-finder'),input=el('input'),label=el('label','Player or alliance');
 const menu=el('div',undefined,'war-suggestions'),id='war-names-'+(++eventSequence);
 const clear=button('×',()=>{reset();input.focus();return submit();});
 clear.className='war-clear';clear.setAttribute('aria-label','Clear player');clear.hidden=true;
 input.type='search';input.autocomplete='off';input.maxLength=160;input.placeholder='Find a player or alliance';
 input.id=id;label.setAttribute('for',id);input.setAttribute('role','combobox');
 input.setAttribute('aria-autocomplete','list');input.setAttribute('aria-expanded','false');
 menu.id=id+'-list';menu.setAttribute('role','listbox');menu.setAttribute('aria-label','Players in War logs');
 input.setAttribute('aria-controls',menu.id);menu.hidden=true;
 box.append(label,input,clear,menu);host.append(box);
 let seq=0,timer,choice=null,highlight=-1,options=[];
 function dismiss(){
  ++seq;clearTimeout(timer);options=[];highlight=-1;
  input.removeAttribute('aria-activedescendant');input.setAttribute('aria-expanded','false');
  menu.hidden=true;menu.replaceChildren();
 }
 function reset(){dismiss();choice=null;input.value='';clear.hidden=true;}
 function choose(person){
  choice=person;input.value=(person.alliance?'['+person.alliance+'] ':'')+person.name;
  clear.hidden=false;dismiss();input.focus();return submit();
 }
 async function find(query,ticket){
  const current=()=>seq===ticket&&active()&&query===input.value.trim();
  if(!current())return;
  try{
   const result=await call({action:'hub-content-list',kind:'nvsp-war-logs',alliance:'NvSP',operation:'participants',query,...(playerKey?{playerKey}:{})});
   if(!current())return;
   if(result?.allowed===false){dismiss();denied();return;}
   if(result?.allowed!==true||!Array.isArray(result.players))return;
   options=result.players.slice(0,8).map((person,i)=>{
    const item=button('',()=>choose(person));item.id=menu.id+'-'+i;item.tabIndex=-1;
    item.setAttribute('role','option');item.setAttribute('aria-selected','false');
    item.append(literal('bdi',person.name),literal('small',person.alliance?'['+person.alliance+']':'—'));
    item.onmousedown=e=>e.preventDefault();return item;
   });
   if(!options.length){menu.append(el('div','No matching players'));}else menu.append(...options);
   menu.hidden=false;input.setAttribute('aria-expanded','true');
  }catch(error){
   if(current()&&([401,403].includes(error?.status)||/denied|unauthorized|forbidden/i.test(error?.message)))denied();
  }
 }
 input.oninput=e=>{
  choice=null;dismiss();dirty();clear.hidden=!input.value;
  if(e.isComposing)return;
  const q=input.value.trim(),ticket=seq;
  if(!q)return submit();
  timer=setTimeout(()=>find(q,ticket),200);
 };
 input.onfocus=()=>{if(!choice&&input.value.trim()&&menu.hidden){dismiss();const ticket=seq;timer=setTimeout(()=>find(input.value.trim(),ticket),200);}};
 input.onkeydown=e=>{
  if(e.isComposing)return;
  if(e.key==='Escape'&&!menu.hidden){e.preventDefault();e.stopPropagation?.();dismiss();return;}
  if(e.key==='Enter'){e.preventDefault();return highlight<0?submit():options[highlight].onclick();}
  if(!options.length||!['ArrowDown','ArrowUp'].includes(e.key))return;
  e.preventDefault();
  highlight=e.key==='ArrowDown'?(highlight+1)%options.length:highlight<=0?options.length-1:highlight-1;
  options.forEach((item,i)=>item.setAttribute('aria-selected',String(i===highlight)));
  input.setAttribute('aria-activedescendant',options[highlight].id);
  options[highlight].scrollIntoView?.({block:'nearest'});
 };
 box.onfocusout=e=>{
  if(box.contains(e.relatedTarget))return;
  dismiss();
  if(!e.relatedTarget&&input.value.trim()&&!choice&&active())submit();
 };
 return {reset,dismiss,selection:()=>choice?{playerName:choice.name,playerTag:choice.alliance}:{query:input.value.trim()}};
}

// Server time is fixed at UTC−2, independent of the viewer's time zone and DST.
export function customRange(period,markDirty,submit){
 const row=el('div',undefined,'war-range'),zone=el('span','Server time','war-zone');
 const error=el('span',undefined,'war-error'),apply=button('Apply range',submit);
 zone.append(literal('bdi',' UTC−2'));row.append(zone);
 error.setAttribute('role','alert');error.hidden=true;
 apply.className='war-primary';row.hidden=true;
 const controls=['Start date','Start time','End date','End time'].map((name,i)=>{
  const label=el('label'),input=el('input');
  input.type=i%2?'time':'date';input.required=true;
  if(input.type==='time')input.step='1';
  if(input.type==='date'){input.min='2002-01-01';input.max='2285-12-31';}
  input.oninput=()=>{error.hidden=true;markDirty();};
  input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();submit();}};
  label.append(el('span',name),input);row.append(label);return input;
 });
 row.append(apply,error);
 const [from,start,to,end]=controls;
 let previousDay='',linked=true,exactEnd=false;
 end.addEventListener?.('input',()=>{exactEnd=true;});
 function reset(){
  row.hidden=error.hidden=true;linked=true;previousDay='';exactEnd=false;
  for(const input of controls)input.value='';
 }
 from.onchange=()=>{
  if(from.value&&linked&&to.value===previousDay)to.value=from.value;
  previousDay=from.value;
 };
 to.onchange=()=>{linked=to.value===from.value;};
 period.onchange=()=>{
  error.hidden=true;
  row.hidden=period.value!=='custom';
  if(row.hidden)return submit();
  if(!previousDay){
   previousDay=new Date(Date.now()-7200000).toISOString().slice(0,10);
   from.value=to.value=previousDay;start.value='00:00';end.value='23:59';exactEnd=false;
  }
  markDirty();
 };
 function read(){
  if(period.value!=='custom')return {};
  const invalid=controls.find(input=>!input.value||input.validity?.valid===false);
  const parse=(date,time)=>Date.parse(date.value+'T'+time.value+'-02:00');
  const startMs=parse(from,start),endMs=parse(to,end)+(exactEnd||end.value.length>5?1000:60000); // Include the selected second or full minute.
  if(invalid||!Number.isFinite(startMs)||!Number.isFinite(endMs)||endMs<=startMs){
   error.textContent=invalid?'Enter both dates and times.':'End must be at or after start.';
   error.hidden=false;(invalid||end).focus?.();return null;
  }
  error.hidden=true;return {startMs,endMs};
 }
 function preset(first,last){
  const stamp=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/;
  if(!stamp.test(first)||!stamp.test(last))return false;
  [from.value,start.value]=first.split('T');[to.value,end.value]=last.split('T');
  exactEnd=true;previousDay=from.value;linked=from.value===to.value;row.hidden=false;period.value='custom';
  return true;
 }
 return {row,read,reset,preset};
}

export function mountWarLogs(root,{call,openPlayer,playerKey}){
 let revision=0,offset=0,more=false;
 let disposeReport;
 let reportMode=false,reportRows=null,reportScope='',reportOrder=null;
 const switcher=el('div',undefined,'war-views'),modes=el('div',undefined,'war-mode');
 const ledgerButton=button('Battle log',()=>switchMode(false)),reportButton=button('Report',()=>switchMode(true));
 modes.setAttribute('role','group');modes.setAttribute('aria-label','War logs');
 modes.append(ledgerButton,reportButton);
 const options=el('div',undefined,'war-options');
 const refine=button('Filters',()=>{options.hidden=!options.hidden;refine.setAttribute('aria-expanded',String(!options.hidden));});
 const download=button('Save PNG',async()=>{
  if(!reportRows?.length)return;
  const rows=reportRows;
  download.disabled=true;
  try{
   const {saveWarReport}=await import('./war-report-export.mjs?v=5');
   if(rows===reportRows&&activePane())await saveWarReport(rows,reportScope,reportOrder);
  }catch{status.textContent='Could not save report.';}
  finally{download.disabled=!reportRows?.length;}
 });
 const chart=el('div',undefined,'war-charts'),drill=el('div',undefined,'war-drill');
 switcher.append(modes,refine,download);
 function clearReport(){
  disposeReport?.();disposeReport=null;
  reportRows=reportOrder=null;download.disabled=true;chart.replaceChildren();drill.replaceChildren();chart.hidden=false;
 }
 function switchMode(report){
  reportMode=report;offset=0;clearReport();list.replaceChildren();page.textContent='';
  setMode();
  return dirty?submit():load(0);
 }
 function setMode(){
  ledgerButton.setAttribute('aria-pressed',String(!reportMode));reportButton.setAttribute('aria-pressed',String(reportMode));
  options.hidden=reportMode&&!dirty;refine.hidden=download.hidden=!reportMode;
  refine.setAttribute('aria-expanded',String(!options.hidden));
  back.hidden=next.hidden=list.hidden=reportMode;
  if(!reportMode)clearReport();
  if(!playerKey&&switcher.insertBefore){
   if(reportMode)switcher.insertBefore(opponentField,refine);
   else extra.prepend(opponentField);
  }
 }
 function scopeText(){
  const stamp=ms=>new Date(ms-7200000).toISOString().slice(0,19).replace('T',' ');
  const a=applied;
  const scope=['NvSP × '+(a.opponent||filters.opponent.children[0].textContent)];
  if(a.period==='custom'){
   const start=stamp(a.startMs),end=stamp(a.endMs-1);
   scope.push(start+' – '+(start.slice(0,10)===end.slice(0,10)?end.slice(11):end)+' ST');
  }else scope.push(Array.from(filters.period.children).find(o=>o.value===a.period)?.textContent||'All dates');
  for(const key of ['direction','outcome','repeat','hitKind']){
   if(!a[key])continue;
   const item=Array.from(filters[key].children).find(o=>o.value===a[key])||buttons.get(a[key]);
   scope.push(item?.textContent||a[key]);
  }
  for(const key of ['attacker','defender','location'])if(a[key])scope.push(labels[key]+' '+a[key]);
  if(a.playerName)scope.push((a.playerTag?'['+a.playerTag+'] ':'')+a.playerName);
  if(a.query)scope.push(a.query);
  return scope.join('  ·  ');
 }
 function showHits(rows,title,origin){
  if(!reportRows||!rows.length)return;
  // Some browsers do not focus clicked buttons. Restore the actual trigger and
  // its position even after the hit list changed the document height.
  const top=origin.getBoundingClientRect?.().top;
  const items=el('div',undefined,'war-list');
  const close=button('Back to report',()=>{
   drill.replaceChildren();chart.hidden=false;download.hidden=false;origin.focus({preventScroll:true});
   if(top!==undefined){
    const delta=origin.getBoundingClientRect().top-top;
    if(delta)window.scrollBy({top:delta,behavior:'instant'});
   }
  });
  const header=el('div',undefined,'war-drill-head');
  header.append(close,literal('strong',title),literal('bdi',String(rows.length)));
  let cursor=0;
  const moreHits=button('Show more',appendHits);
  function appendHits(){
   const part=rows.slice(cursor,cursor+limit);
   for(const row of part)items.append(entry(row,true));
   cursor+=part.length;moreHits.hidden=cursor>=rows.length;
  }
  appendHits();drill.replaceChildren(header,items,moreHits);chart.hidden=true;download.hidden=true;
  close.focus?.();header.scrollIntoView?.({block:'nearest'});
 }
 const pane=el('div',undefined,'war-ledger'),fields=el('div',undefined,'war-fields'),filters={};
 const status=el('span'),page=el('span'),list=el('div',undefined,'war-list'),bar=el('div',undefined,'war-bar');
 status.setAttribute('role','status');
 const defaults={query:'',attacker:'',defender:'',location:'',hitKind:'',direction:'',period:'',outcome:'',opponent:'',repeat:'',sort:'time',descending:true};
 let applied={...defaults},timer,dirty=false;
 const search=button('Search',submit),reset=button('Reset',resetAll),retry=button('Try Again',()=>load(offset));
 const back=button('Previous',()=>load(Math.max(0,offset-limit))),next=button('Next',()=>load(offset+limit));
 const order=button('↓',()=>{applied.descending=!applied.descending;setOrder();submit();});
 function setOrder(){
  order.textContent=applied.descending?'↓':'↑';
  order.title=applied.descending?'Ascending':'Descending';
  order.setAttribute('aria-label',order.title);
 }
 const extra=el('div',undefined,'war-extra'),toggle=button('',()=>{
  extra.hidden=!extra.hidden;toggle.setAttribute('aria-expanded',String(!extra.hidden));
 });
 toggle.append(el('span','More filters'));toggle.setAttribute('aria-expanded','false');extra.hidden=true;
 const shortcuts=el('div',undefined,'war-shortcuts'),criteria=el('div',undefined,'war-criteria');
 shortcuts.append(el('span','Quick filters'));
 const shortcutsState=[],labels={};
 let opponentsReady=false;
 function setOpponents(tags){
  const selected=filters.opponent.value;
  const options=new Set(tags.filter(tag=>typeof tag==='string'&&tag&&tag!=='NvSP'));
  if(selected)options.add(selected);
  filters.opponent.replaceChildren(el('option','All alliances'),...[...options].map(tag=>{
   const item=literal('option',tag);item.value=tag;return item;
  }));
  filters.opponent.children[0].value='';
  filters.opponent.value=selected;
 }
 const badge=literal('b','');toggle.append(badge);
 function field(host,name,label,choices){
  const control=el(choices?'select':'input'),wrap=el('label',undefined,'war-'+name);
  const caption=el('span',label);
  if(name==='period')caption.append(literal('small',' UTC−2'));
  labels[name]=label;wrap.append(caption,control);host.append(wrap);filters[name]=control;
  if(choices){
   for(const [value,title] of choices){
    const option=el('option',title);option.value=value;control.append(option);
   }
   control.value=defaults[name];control.onchange=submit;
  }else{
   control.type='search';control.maxLength=80;control.autocomplete='off';
   control.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)submit();};
   control.oninput=e=>{markDirty();if(!e.isComposing)timer=setTimeout(submit,350);};
  }
  return wrap;
 }
 const categories=el('div',undefined,'war-categories'),buttons=new Map();
 categories.setAttribute('role','group');categories.setAttribute('aria-label','Hit type');
 const activePane=()=>pane.isConnected&&(!playerKey||pane.closest('dialog')?.open);
 function markDirty(){
  clearTimeout(timer);dirty=true;revision++;next.disabled=back.disabled=true;
  list.removeAttribute('aria-busy');status.textContent=list.children.length?'Showing previous results.':'';
  retry.hidden=true;
 }
 function deny(){
  clearReport();clearTimeout(timer);revision++;finder.reset();range.reset();dirty=false;applied={...defaults};offset=0;
  for(const [key,control] of Object.entries(filters))control.value=defaults[key];
  selectKind('');setOrder();setOpponents([]);opponentsReady=false;showFilters();retry.hidden=true;next.disabled=back.disabled=true;
  list.removeAttribute('aria-busy');list.replaceChildren();page.textContent='';status.textContent='NvSP leadership access is required.';
 }
 const finder=participantSearch(fields,{call,playerKey,active:activePane,submit,
  dirty:markDirty,denied:deny
 });
 const subtype=el('div',undefined,'war-subtype');
 field(subtype,'hitKind','Tile type',[['tile','All resource tiles'],...Object.entries(tiles)]);
 fields.append(subtype);
 let category='';
 function selectKind(value){
  category=value;subtype.hidden=value!=='tile';filters.hitKind.value='tile';
  for(const [key,btn] of buttons)btn.setAttribute('aria-pressed',String(value===key));
 }
 for(const [value,label] of [['','All hits'],['base','Base attack'],['tile','Tile hits'],['rally','Base rally']]){
  const btn=button(label,()=>{selectKind(value);return submit();});
  buttons.set(value,btn);categories.append(btn);
 }
 selectKind('');
 field(fields,'direction','NvSP role',[['','Both'],['incoming','Defend'],['outgoing','Attack']]);
 field(fields,'period','Period',[['','All dates'],['custom','Custom range'],['today','Today'],['yesterday','Yesterday'],['24h','Last 24 hours'],['week','This week'],['7d','Last 7 days'],['30d','Last 30 days']]);
 const range=customRange(filters.period,markDirty,submit);
 field(fields,'outcome','Outcome',[['','All results'],['positive','Won or held'],['negative','Lost or heavy losses']]);
 const actions=el('div',undefined,'war-actions');actions.append(search,toggle,reset);fields.append(actions);
 const opponentField=field(extra,'opponent','Opposing alliance',[['','All alliances']]);
 field(extra,'attacker','Attacker');field(extra,'defender','Defender');field(extra,'location','Location');
 filters.location.placeholder='1616 / 503,427';
 field(extra,'repeat','Frequency',[['','Any frequency'],['pair','Same attacker and defender twice or more']]);
 field(extra,'sort','Sort by',Object.entries({time:'Server time',attacker:'Attacker',defender:'Defender',atkTag:'Attacking alliance',defTag:'Defending alliance',origin:'Origin',target:'Target'}));
 setOrder();extra.append(order);search.className='war-primary';
 retry.hidden=true;next.disabled=back.disabled=true;
 bar.append(status,retry,page,back,next);root.replaceChildren();
 if(!playerKey){
  const mast=el('header',undefined,'war-mast');
  mast.append(el('h1','War logs'),el('span','Only observed battles are shown.'));pane.append(mast);
 }
 // Each shortcut changes only its own dimensions, keeping the incident scope intact.
 for(const [title,values] of [
  ['Defend tiles',{hitKind:'tile',direction:'incoming'}],
  ['Defend against rallies',{hitKind:'rally',direction:'incoming'}],
  ['Our losses',{outcome:'negative'}],['Repeat hits',{repeat:'pair'}]
 ]){
  const matches=()=>Object.entries(values).every(([k,v])=>(k==='hitKind'?category:filters[k].value)===v);
  const btn=button(title,()=>{
   const remove=matches();
   for(const [key,value] of Object.entries(values)){
    if(key==='hitKind'){if(remove||category!==value)selectKind(remove?'':value);}
    else filters[key].value=remove?'':value;
   }
   return submit();
  });
  shortcutsState.push({btn,matches});shortcuts.append(btn);
 }
 function showFilters(){
  for(const {btn,matches} of shortcutsState)btn.setAttribute('aria-pressed',String(matches()));
  criteria.replaceChildren();
  for(const key of ['opponent','attacker','defender','location','repeat','sort']){
   const value=applied[key];
   if(value===defaults[key]&&!(key==='sort'&&!applied.descending))continue;
   const chip=button('',()=>{
    filters[key].value=defaults[key];
    if(key==='sort'){applied.descending=true;setOrder();}
    toggle.focus?.();return submit();
   });
   const option=Array.from(filters[key].children).find(o=>o.value===value);
   const caption=option&&key!=='opponent'?el('bdi',option.textContent):literal('bdi',value);
   chip.append(el('span',labels[key]),caption);
   if(key==='sort')chip.append(literal('bdi',applied.descending?'↓':'↑'));
   chip.append(el('span','×'));chip.title='Remove filter';criteria.append(chip);
  }
  badge.textContent=String(criteria.children.length||'');
 }
 showFilters();
 options.append(shortcuts,categories,fields,range.row,extra,criteria);
 if(!playerKey){
  pane.append(switcher);
  const query=new URLSearchParams(globalThis.location?.search||'');
  if(query.get('warView')==='report'){
   reportMode=true;
   if((query.has('warFrom')||query.has('warTo'))&&!range.preset(query.get('warFrom'),query.get('warTo'))){
    filters.period.value='custom';range.row.hidden=false;dirty=true;
   }else if(filters.period.value==='custom'){
    const opponent=query.get('warOpponent');
    if(opponent&&/^[^\s<>]{1,32}$/u.test(opponent)){setOpponents([opponent]);filters.opponent.value=opponent;}
    const bounds=range.read();
    if(bounds)applied={...defaults,...bounds,opponent:filters.opponent.value,period:'custom'};
    else dirty=true;
   }
  }
 }
 pane.append(options,bar,chart,drill,list);root.append(pane);
 setMode();download.disabled=true;showFilters();
 function submit(){
  const bounds=range.read();
  if(!bounds){options.hidden=false;refine.setAttribute("aria-expanded","true");markDirty();return;}
  clearTimeout(timer);dirty=false;finder.dismiss();
  applied={...defaults,descending:applied.descending,...finder.selection(),...bounds};
  for(const [key,control] of Object.entries(filters))applied[key]=control.value;
  if(category!=='tile')applied.hitKind=category;
  offset=0;showFilters();
  return load(0);
 }
 function resetAll(){
  applied={...defaults};
  for(const [key,control] of Object.entries(filters))control.value=defaults[key];
  finder.reset();range.reset();selectKind('');setOrder();return submit();
 }
 function entry(log,compact=false){
  const {kind,label,outcome,incoming,positive}=describeHit(log);
  const row=el('article',undefined,'war-event war-'+kind);
  const stamp=new Date(Number(log.time)-7200000).toISOString();
  const title=el('div',undefined,'war-hit'),copy=el('div');
  if(kind==='tile')row.setAttribute('data-resource',log.params[4]);
  copy.append(el('strong',label));
  const description=el('small');
  if(kind==='tile')description.append(el('span','Tile hit'),literal('span',' · '));
  description.append(literal('span','NvSP · '),el('span',incoming?'Defend':'Attack'));copy.append(description);
  if(applied.repeat==='pair'&&Number.isSafeInteger(log.pairCount)&&log.pairCount>=2){
   const count=el('small');
   count.append(el('span','Hits by this pair'),literal('bdi',' ×'+log.pairCount.toLocaleString()));
   copy.append(count);
  }
  const mark=el('i',undefined,'war-mark');mark.setAttribute('aria-hidden','true');
  title.append(mark,copy);row.append(title);
  const details=el('div',undefined,'war-details');details.hidden=true;
  const sides=eventSides(log),pair=el('div',undefined,'war-pair');
  row.append(pair);
  for(const [i,[alliance,name,position,key]] of sides.entries()){
   const side=el('div',undefined,i?'war-to':'war-from'),identity=literal('bdi',(alliance?'['+alliance+'] ':'')+name);
   const home=playerOrigin(log,i===1),kind=houseKind(log,i===1);
   const role=el('small',undefined,'war-role');
   role.append(el('span',i?'Defender':'Attacker'));
   const badge=el('span',undefined,'war-server');
   if(home.estimate)badge.append(el('span',home.estimate));
   badge.append(home.server?literal('bdi','#'+home.server):el('span','Server unknown'));
   if(!compact)role.append(badge);
   if(kind==='duel'){
    const duel=literal('span','VS','war-vs');duel.title=houseLabels.duel;
    duel.setAttribute('aria-label',houseLabels.duel);role.append(duel);
   }
   if(!compact)side.append(house(kind));side.append(role);
   if(key&&key!==playerKey){
    const link=button('',()=>openPlayer({key,name,alliance}));
    link.className='war-player';link.append(identity);side.append(link);
   }else side.append(identity);
   if(home.alliance||!home.recorded||home.current){
    const origin=el('small',undefined,'war-origin');
    if(home.alliance&&home.recorded)origin.append(literal('bdi',home.alliance));
    if(!home.recorded&&!home.tag)origin.append(el('span','No tag recorded'));
    if(!home.recorded&&home.tag||home.current){
     if(origin.children.length)origin.append(literal('span',' · '));
     origin.append(el('span','Directory'),literal('bdi',' ['+(home.current||home.tag)+']'+(!home.recorded&&home.alliance?' '+home.alliance:'')));
    }
    side.append(origin);
   }
   const pos=literal('span',(i?'Hit at ':'Launched from ')+position);pos.dir='ltr';pos.className='war-point';side.append(pos);pair.append(side);
  }
  const result=el('div',undefined,'war-result');
  result.append(literal('small','NvSP'),el('span',outcome==='Defeat'?'Battle lost':outcome,positive?'war-win':kind==='unknown'?'':'war-loss'));
  const time=literal('time',stamp.slice(11,19));time.dir='ltr';
  const date=el('div',undefined,'war-time');date.append(el('small','Server time'),time);
  const expand=button('',()=>{
   details.hidden=!details.hidden;
   expand.setAttribute('aria-expanded',String(!details.hidden));
   if(!details.hidden&&!details.children.length){
    const timestamp=literal('time',stamp.slice(0,23).replace('T',' '));
    timestamp.dir='ltr';
    details.append(timestamp,el('span','Profile links are inferred from a unique name and alliance tag.'));
   }
  });
  expand.className='war-expand';expand.setAttribute('aria-label','Battle details');expand.setAttribute('aria-expanded','false');
  const id='war-event-'+(++eventSequence);
  details.id=id;row.id=id+'-row';time.id=id+'-time';copy.id=id+'-kind';
  expand.setAttribute('aria-controls',id);
  expand.setAttribute('aria-describedby',copy.id+' '+time.id);
  row.append(result,date,expand,details);return row;
 }
 async function load(start){
  const seq=++revision;
  if(reportMode){clearReport();download.hidden=false;page.textContent='';}
  next.disabled=back.disabled=true;retry.hidden=true;retry.onclick=()=>load(start);status.textContent='Loading…';list.setAttribute('aria-busy','true');
  const active=()=>seq===revision&&activePane();
  try{
   if(!active())return;
   const request=warRequest({...applied,playerKey,offset:start});
   if(!opponentsReady)request.includeOpponents=true;
   if(reportMode)request.report=true;
   const data=await call(request);
   if(!active())return;
   if(data?.allowed===false)throw Error('Access denied');
   if(reportMode){
    if(data?.allowed!==true||!Array.isArray(data.report)||data.report.length!==data.total)throw Error();
    if(Array.isArray(data.opponentTags)){setOpponents(data.opponentTags);opponentsReady=true;}
    if(!data.total){status.textContent='No results';options.hidden=false;refine.setAttribute('aria-expanded','true');return;}
    const {renderWarReport}=await import('./war-report.mjs?v=5');
    if(!active())return;
    reportScope=scopeText();reportRows=data.report;
    disposeReport=renderWarReport(chart,reportRows,{openPlayer,scope:reportScope,showHits,onChange:(_,title,state)=>{reportOrder=state;}}).disconnect;
    download.disabled=false;status.textContent='';return;
   }
   if(data?.allowed!==true||!Array.isArray(data?.logs)||typeof data.hasMore!=='boolean')throw Error();
   // Never display another profile's rows if an older endpoint ignores playerKey.
   if(playerKey&&data.logs.some(row=>![row.attackerKey,row.defenderKey].includes(playerKey)))throw Error('Profile mismatch');
   if(Array.isArray(data.opponentTags)){setOpponents(data.opponentTags);opponentsReady=true;}
   const rows=[];
   let previous='';
   for(const log of data.logs){
    const day=new Date(Number(log.time)-7200000).toISOString().slice(0,10);
    if(previous!==day)rows.push(literal('div',day,'war-day'));
    previous=day;rows.push(entry(log));
   }
   if(rows.length)rows.unshift(houseKey(data.logs));
   list.replaceChildren(...rows);more=data.hasMore;offset=start;
   page.textContent=rows.length?(offset+1)+'–'+(offset+data.logs.length):'';
   if(rows.length&&Number.isSafeInteger(data.total))page.append(literal('span',' '),el('span','of'),literal('bdi',' '+data.total.toLocaleString()));
   status.textContent=rows.length?'':'No results';
   back.disabled=!offset;next.disabled=!more;
  }catch(error){
   if(!active())return;
   clearReport();
   const prior=list.children.length>0;
   const denied=[401,403].includes(error?.status)||/forbidden|denied|unauthorized|permission/i.test(error?.message);
   if(denied){deny();return;}
   if(!prior||error?.message==='Profile mismatch'){
    list.replaceChildren();page.textContent='';offset=start;
   }else{
    status.textContent='Showing previous results.';retry.hidden=false;retry.onclick=()=>load(start);return;
   }
   status.textContent='Could not load war logs.';
   retry.hidden=!!denied;
  }finally{if(active())list.removeAttribute('aria-busy');}
 }
 return {open:()=>dirty?submit():load(offset),close(){clearReport();opponentsReady=false;finder.dismiss();clearTimeout(timer);revision++;list.replaceChildren();page.textContent='';status.textContent='';}};
}

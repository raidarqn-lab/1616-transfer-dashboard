// The two Intel panels share a report reader and independent, ephemeral filter state.
import {boards,boardName,allianceLabel,columnsFor,displayRows,defaultDirection,
 measured,modes,professions,readMode,rememberMode} from './standings-model.mjs?v=1';
import {icon,landscape,crest} from './standings-art.mjs?v=1';
import {node,literal,button,renderOverview,renderResults,number} from './standings-results.mjs?v=1';
export {boards,allianceLabel,selectRankings,movement} from './standings-model.mjs?v=1';

const timeFormat=new Intl.DateTimeFormat(undefined,{timeZone:'Etc/GMT+2',year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
const stamp=t=>timeFormat.format(new Date(t));
const option=(text,key,fixed=false)=>{const el=(fixed?literal:node)('option',text);el.value=key;return el;};
function label(text,input){
 const wrap=node('label');wrap.append(node('span',text),input);return wrap;
}
function select(title,options=[]){
 const el=node('select');el.setAttribute('aria-label',title);
 el.append(...options.map(([value,name,fixed])=>option(name,value,fixed)));return el;
}
function setOptions(el,items,value){
 // Don't replace a live native menu during an identical background refresh.
 const signature=JSON.stringify(items);
 if(el._signature!==signature){
  el.replaceChildren(...items.map(([v,t,fixed])=>option(t,v,fixed)));el._signature=signature;
 }
 el.value=String(value);
}
function press(group,key,value){
 for(const tab of group.children)tab.setAttribute('aria-pressed',String(tab.dataset[key]===value));
}

export function setupServerStandings({view,root,call,openPlayer,openRoster,returnToBoard}){
 const members=view==='alliance-members';
 let board=members?'members':'kills',server=1616,team='',data=null,request=0,busy=false,timer;
 let loadedAt=0;
 let mode=readMode(view),direction=1;
 const shell=node('div',null,'sr-shell'+(members?' sr-members':' sr-rankings'));
 const hero=node('div',null,'sr-heading'),picker=node('div',null,'sr-picker');
 const servers=select('Server'),dates=select('Capture');
 const refresh=button('Refresh',()=>load(dates.value),'sr-refresh');
 refresh.prepend(icon('reload'));
 picker.append(label('Server',servers),label('Capture',dates),refresh);
 hero.append(node('h1',members?'Alliance members':'Server Top 100'),picker);
 const back=button('Server Top 100',returnToBoard,'sr-return');
 back.prepend(icon('arrow'));back.hidden=true;
 const nav=node('div',null,'sr-nav');
 const compact=select('Ranking',boards),mobile=label('Ranking',compact);
 mobile.className='sr-board-picker';
 const switchBoard=key=>{if(board!==key){board=key;reset();load();}};
 compact.onchange=()=>switchBoard(compact.value);
 if(!members)for(const [key,text]of boards){
  const tab=button(text,()=>switchBoard(key));
  tab.dataset.board=key;nav.append(tab);
 }
 const panel=node('div',null,'sr-panel'),banner=node('div',null,'sr-banner'),copy=node('div',null,'sr-copy');
 const choice=node('div',null,'sr-choice'),teams=select('Alliance');
 const teamName=literal('bdi','','sr-alliance-name'),badge=literal('bdi','','sr-alliance-tag');
 const status=node('div',null,'sr-status'),message=node('div',null,'sr-message');
 message.setAttribute('role','status');
 const summary=node('div',null,'sr-summary'),shortcuts=node('div',null,'sr-shortcuts');
 if(members)choice.append(teams,badge,teamName,icon('down'));
 else choice.append(node('span'));
 copy.append(choice,status);banner.append(landscape(),crest(members),copy);
 panel.append(banner,summary);
 const tools=node('div',null,'sr-tools'),content=node('div',null,'sr-content');
 const search=node('input'),field=node('div',null,'sr-search'),count=literal('span','','sr-count');
 search.id=members?'sr-members-search':'sr-top-search';search.type='search';
 search.placeholder=members?'Search members':'Search';
 search.setAttribute('aria-label',members?'Search members':'Search players or alliances');search.oninput=draw;
 field.append(icon('search'),search);
 count.setAttribute('role','status');
 const layouts=node('div',null,'sr-modes');layouts.setAttribute('role','group');layouts.setAttribute('aria-label','View');
 for(const name of modes){
  const tab=button(name,()=>{
   if(mode===name)return;
   mode=name;rememberMode(view,mode);draw();
  });
  tab.dataset.mode=name;tab.prepend(icon(name));layouts.append(tab);
 }
 const sort=select('Sort by'),reverse=button(null,()=>{direction*=-1;draw();},'sr-reverse');
 reverse.setAttribute('aria-label','Sort');
 const order=node('div',null,'sr-sort');order.append(sort,reverse);
 const filterToggle=button(null,()=>setFilters(filters.hidden),'sr-filter');
 const filterTitle=node('span','Filter'),filterCount=literal('b','','sr-filter-count');
 filterToggle.append(icon('filter'),filterTitle,filterCount);
 const filters=node('div',null,'sr-filters');
 filters.id='sr-filters-'+view;filterToggle.setAttribute('aria-controls',filters.id);
 const role=select('Member Rank',[['','All member ranks'],...[5,4,3,2,1].map(n=>[n,'R'+n,true])]);
 const profession=select('Profession',[['','All'],...professions,['missing','Unknown']]);
 const hq=select('HQ'),change=select('Change',[['','All'],['up','Growing'],['down','Declining'],['same','Unchanged'],['missing','Missing']]);
 const clear=button('Clear filters',()=>{reset();draw();search.focus();},'sr-clear');
 if(members)filters.append(label('Member Rank',role),label('Profession',profession),label('HQ',hq));
 const changeLabel=label('Change',change);
 filters.append(changeLabel,clear);
 const chartMetric=select('Metric',[['score','Individual Power'],['kills','Kills'],['hq','HQ']]);
 const chartLabel=label('Metric',chartMetric);
 const caption=node('div',null,'sr-caption'),title=node('h2');
 const fieldName=node('span',null,'sr-current-field');
 caption.append(title,count,fieldName,chartLabel);
 const list=node('div',null,'sr-list');
 const resetEmpty=button('Clear filters',()=>{reset();draw();search.focus();},'sr-clear');
 tools.append(field,filterToggle,order,layouts);
 content.append(tools,filters,caption,list,resetEmpty);
 if(members)shell.append(back);
 shell.append(hero);if(!members)shell.append(nav,mobile);
 shell.append(panel,shortcuts,message,content);root.replaceChildren(shell);
 panel.hidden=content.hidden=shortcuts.hidden=true;

 function setFilters(open){
  filters.hidden=!open;
  filterToggle.setAttribute('aria-expanded',String(open));
 }
 function reset(){
  search.value=role.value=profession.value=change.value=hq.value='';
  chartMetric.value='score';direction=1;
  changeLabel.firstChild.textContent=board==='overlord'?'Rank change':'Change';
  if(members)changeLabel.firstChild.append(' · ',node('span','Power'));
  const fields=columnsFor(board).map(([key,text])=>[key,key==='professionLevel'?'Profession level':text]);
  setOptions(sort,fields,'rank');
 }
 function sortBy(key){
  direction=key===sort.value?-direction:defaultDirection(key);
  sort.value=key;draw();
 }
 setFilters(false);reset();
 sort.onchange=()=>{direction=defaultDirection(sort.value);draw();};
 for(const control of [role,profession,hq,change,chartMetric])control.onchange=draw;
 servers.onchange=()=>{server=Number(servers.value);team='';reset();load();};
 dates.onchange=()=>load(dates.value);
 teams.onchange=()=>{team=teams.value;reset();load();};
 function showTeams(alliances){
  const active=alliances.find(a=>a.id===team);
  setOptions(teams,alliances.map(a=>[a.id,allianceLabel(a),true]),team);
  choice.hidden=!active;
  badge.textContent=active?.tag?'['+active.tag+']':'';
  teamName.textContent=active?.name||(!active?.tag&&active?allianceLabel(active):'');
  const tags=alliances.filter(a=>a.tag).sort((a,b)=>a.tag.localeCompare(b.tag));
  shortcuts.hidden=tags.length<2||tags.length>12||tags.length!==alliances.length||new Set(tags.map(a=>a.tag)).size!==tags.length;
  if(shortcuts.hidden){shortcuts.replaceChildren();return;}
  if(!tags.every((a,i)=>shortcuts.children[i]?.value===a.id&&shortcuts.children[i].textContent===a.tag)||
     tags.length!==shortcuts.children.length){
   shortcuts.replaceChildren(...tags.map(a=>{
    const tab=button(a.tag,()=>{if(team!==a.id){teams.value=a.id;teams.onchange();}},'sr-team');
    tab.translate=false;tab.value=a.id;return tab;
   }));
  }
  for(const [i,tab] of Array.from(shortcuts.children).entries()){
   tab.title=allianceLabel(tags[i]);tab.setAttribute('aria-pressed',String(tab.value===team));
  }
 }
 function actions(){
  return {mode,board,sort:sort.value,direction,sortBy,hasPrior:Boolean(data.previousAt),
   profile:(row,metric)=>openPlayer({key:row.key,name:row.name},metric),
   roster:id=>openRoster({server,allianceId:id}),home:r=>server===1616&&r.tag==='NvSP'};
 }
 function draw(){
  if(!data)return;
  const options=actions();
  const values={query:search.value,role:role.value,profession:profession.value,hq:hq.value,change:change.value};
  const rows=displayRows(data.results,{...options,...values});
  const n=[role,profession,hq,change].filter(el=>el.value).length;
  filterCount.textContent=n||'';
  reverse.replaceChildren(icon(direction>0?'asc':'desc'));
  reverse.setAttribute('aria-label','Sort by '+sort.selectedOptions[0].textContent+(direction>0?', descending':', ascending'));
  press(layouts,'mode',mode);
  chartLabel.hidden=!members||mode!=='Chart';
  title.textContent=members?'Members':board==='overlord'&&mode==='Chart'?'Rank':boardName(board);
  fieldName.hidden=mode!=='Table'||!members&&board!=='overlord';
  fieldName.textContent=members?'Individual Power':'Stage ID';
  count.textContent=number(rows.length)+(rows.length===data.results.length?'':' / '+number(data.results.length));
  resetEmpty.hidden=Boolean(rows.length);
  const chartKey=members?chartMetric.value:'score';
  const max=board==='overlord'?data.results.length:Math.max(0,...data.results.map(r=>r[chartKey]??0));
  renderResults(list,rows,{...options,chartKey,max,size:data.results.length});
 }
 function present(next,auto){
  setOptions(servers,next.servers.map(n=>[n,String(n),true]),server);
  if(members){
   team=next.allianceId||'';showTeams(next.alliances||[]);
   const levels=[...new Set(next.results.map(r=>r.hq).filter(measured))].sort((a,b)=>b-a);
   setOptions(hq,[['','All'],...levels.map(n=>[n,String(n),true]),['missing','Unknown']],hq.value);
   if(hq.selectedIndex<0)hq.value='';
  }else choice.firstChild.textContent=boardName(board);
  const same=auto&&data&&data.observedAt===next.observedAt&&data.previousAt===next.previousAt&&
   JSON.stringify(data.results)===JSON.stringify(next.results);
  data=next;panel.hidden=content.hidden=!data.results.length;
  if(content.hidden){
   message.replaceChildren(node('p',members?'No member lists captured yet.':'Waiting for a complete Top 100 ranking.','sr-empty'));
   return;
  }
  message.replaceChildren();
  if(same)return;
  status.replaceChildren(icon('clock'),node('span','Server time'),literal('time',stamp(next.observedAt)));
  if(next.previousAt)status.append(node('span','Compared with'),literal('time',stamp(next.previousAt)));
  renderOverview(summary,data,actions());draw();
 }
 function forget(){
  data=null;panel.hidden=shortcuts.hidden=content.hidden=true;
  list.replaceChildren();summary.replaceChildren();shortcuts.replaceChildren();
  teamName.textContent=badge.textContent='';status.replaceChildren();
  for(const control of [servers,teams,dates,hq])setOptions(control,[],'');
  team='';reset();
 }
 async function load(at='',auto=false){
  const ticket=++request;
  clearTimeout(timer);busy=true;press(nav,'board',board);compact.value=board;
  if(!auto){
   data=null;content.hidden=panel.hidden=shortcuts.hidden=true;setFilters(false);
   message.replaceChildren(node('span','Loading…'));dates.disabled=true;
  }
  try{
   const next=await call({action:'player-search',operation:'server-standings',server,board,allianceId:team||undefined,capturedAt:at||undefined});
   if(ticket!==request)return;
   if(next?.allowed===false){
    forget();picker.hidden=true;message.replaceChildren(node('p','Leader access required','sr-empty'));return;
   }
   if(!next?.allowed||next.board!==board||next.server!==server||!Array.isArray(next.results)||!Array.isArray(next.captures)||
      !Array.isArray(next.servers)||!next.servers.includes(server)||!next.servers.every(n=>Number.isSafeInteger(n)&&n>0&&n<1000000)||
      (members&&team&&next.allianceId!==team))throw Error();
   setOptions(dates,[['','Latest'],...next.captures.map(t=>[t,stamp(t),true])],at);
   dates.disabled=!next.captures.length;picker.hidden=false;
   present(next,auto);loadedAt=Date.now();
  }catch{
   if(ticket===request){
    loadedAt=0;picker.hidden=false;
    message.replaceChildren(node('span','Could not load standings.'),button('Try again',()=>load(at)));
   }
  }finally{
   if(ticket===request){
    busy=false;
    if(!at&&!root.hidden&&!picker.hidden)timer=setTimeout(check,30000);
   }
  }
 }
 function check(){
  if(!busy&&!document.hidden&&!root.hidden&&!dates.value&&shell.isConnected)load('',true);
 }
 document.addEventListener('visibilitychange',check);
 window.addEventListener('nova-'+view+'-open',event=>{
  back.hidden=!members||!event.detail?.allianceId;
  if(!back.hidden){
   server=event.detail.server;team=event.detail.allianceId;reset();
  }
  const at=!members&&event.detail?.resume?dates.value:'';
  if(!event.detail?.allianceId&&dates.value===at){
   if(busy)return;
   const age=Date.now()-loadedAt;
   if(data&&age>=0&&age<30000){
    clearTimeout(timer);
    if(!at)timer=setTimeout(check,30000-age);
    return;
   }
  }
  load(at);
 });
}

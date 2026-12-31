import {openSnapshot,closeSnapshot} from './server-1616-profile.mjs?v=1';
import {createReadCache} from './hub-read-cache.mjs?v=1';
import {setup1616Menu} from './server-1616-menu.mjs?v=1';
import {loadBoard,loadTeam,loadPlayers} from './server-1616-data.mjs?v=3';
import {rosterTimeCell} from './roster-time.mjs?v=1';

function el(tag,text,cls){
 const node=document.createElement(tag);
 if(cls)node.className=cls;
 if(text!=null)node.textContent=text;
 return node;
}
function literal(tag,text,cls){
 const node=el(tag,text,cls);node.translate=false;return node;
}
function button(text,click,cls){
 const b=el('button',text,cls);b.type='button';b.onclick=click;return b;
}
const lang=()=>document.documentElement.lang||'en';
// Share the locale formatters across the whole roster, including repeat sorts.
let formats;
function formatters(){
 const locale=lang();
 if(formats?.locale!==locale)formats={
  locale,number:new Intl.NumberFormat(locale,{maximumFractionDigits:2}),
  compact:new Intl.NumberFormat(locale,{notation:'compact',maximumFractionDigits:2})
 };
 return formats;
}
const number=n=>n==null||n===''||!Number.isFinite(+n)?'—':formatters().number.format(+n);
const compact=n=>Number.isFinite(n)?formatters().compact.format(n):'—';
const stamp=t=>t?new Date(Date.parse(t)-7200000).toLocaleString(lang(),{timeZone:'UTC',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}):'—';
const label=t=>[t?.tag?'['+t.tag+']':'',t?.name].filter(Boolean).join(' ')||'—';
function localized(tag,format,cls){
 const node=literal(tag,format(),cls);
 node.dataset.s16Format='';
 node.reformat=()=>{node.textContent=format();};
 return node;
}
function period(before,now){
 const line=el('small');
 line.append(el('span','Server time'),localized('span',()=>' · '+(before?stamp(before)+' → ':'')+stamp(now)));
 return line;
}
function metric(n){
 const cell=localized('span',()=>compact(n));cell.title=number(n);return cell;
}
function delta(n){
 const change=localized('span',()=>n==null?'—':(n>0?'+':'')+compact(n),n>0?'s16-up':n<0?'s16-down':'');
 change.title=number(n);return change;
}
function waiting(target){
 target.setAttribute('aria-busy','true');
 if(!target.childElementCount)target.append(el('p','Loading…','s16-wait'));
}
function done(target,...items){
 target.replaceChildren(...items);target.removeAttribute('aria-busy');
}

export function setupServer1616(root,{call,board,menu,openTeam,deny,openPlayer,prepareProfile}){
 let generation=0,active='',listRequest=0,boardData,team,selected;
 const views=new Map();
 window.addEventListener('nova-language-change',()=>{
  root.querySelectorAll('[data-s16-format]').forEach(node=>node.reformat());
 });
 let state,body,side,heading,caption,search,form,results,status,prev,next,pager;
 function denyView(){
  closeSnapshot();
  generation++;listRequest++;views.clear();boardData=team=selected=null;
  root.replaceChildren(el('p','Leader access required','s16-error'));
 }
 function failed(error,target,retry){
  if([401,403].includes(error.status)){deny();return;}
  const msg=el('div',null,'s16-error');msg.setAttribute('role','alert');
  msg.append(el('span','Unavailable'),button('Try Again',retry));done(target,msg);
 }
 function person(p,departed=false){
  const b=button(p.name||'—',async()=>{
   b.focus({preventScroll:true});
   if(!p.key){
    openSnapshot(p,{alliance:label(selected),observedAt:departed?team.previousAt:team.observedAt,
     previousAt:departed?null:team.previousAt});
    return;
   }
   if(b.hasAttribute('aria-busy'))return;
   b.setAttribute('aria-busy','true');
   try{await openPlayer({key:p.key,name:p.name});}
   finally{b.removeAttribute('aria-busy');}
  },'s16-person');
  if(p.key)b.onpointerenter=b.onfocus=prepareProfile;
  b.translate=false;b.dataset.s16Player=p.key||'';return b;
 }
 function clickable(row,name){
  row.onclick=e=>{if(!e.target.closest('button')&&!window.getSelection()?.toString())name.click();};
 }
 function renderList(rows,total,size,local){
  const table=el('table',null,'s16-list'),head=table.createTHead().insertRow(),tbody=table.createTBody();
  table.classList.toggle('s16-roster',local);
  const labels=local?['Player name','Power','THP','Member Rank','Change','HQ','Local time','Kills']:['Player name','Member Rank','Alliance','THP','Local time','Kills'];
  for(const word of labels){const th=el('th',word);th.scope='col';if(word==='THP')th.title='Total Hero Power';head.append(th);}
  for(const p of rows){
   const row=tbody.insertRow(),name=person(p);
   const cell=row.insertCell();
   if(local)cell.append(literal('span',p.rank,'s16-place'));
   cell.append(name);
   clickable(row,name);
   const role=local?(p.role?'R'+p.role:''):(p.directoryAllianceRank||p.allianceRank);
   if(local){
    row.insertCell().append(metric(p.power));
    const hero=row.insertCell();
    hero.append(metric(p.thp));hero.title=p.thp==null?'Not recorded':'Shared player record';
   }
   row.insertCell().append(literal('span',role||'—',role==='R5'||role==='R4'?'s16-officer':''));
   if(local){
    row.insertCell().append(delta(p.change));
    row.insertCell().append(localized('span',()=>number(p.hq)));
   }else{
    row.insertCell().append(literal('span',p.alliance||'—'));
    row.insertCell().append(localized('span',()=>p.power!=null&&p.power!==''?number(p.power)+'M':'—'));
   }
   row.append(rosterTimeCell(el,{server:'1616',rosterTimezone:p.rosterTimezone,rosterEstimatedTimezone:p.rosterEstimatedTimezone}));
   row.insertCell().append(metric(p.kills==null||p.kills===''?null:Number(p.kills)));
  }
  const pages=active?1:Math.max(1,Math.ceil(total/size));
  status.replaceChildren(localized('span',()=>number(total)));
  pager.hidden=pages===1;
  prev.disabled=state.page===0;next.disabled=state.page+1>=pages;
  const page=state.page+1;
  pager.children[1].replaceChildren(localized('span',()=>number(page)+' / '+number(pages)));
  done(results,rows.length?table:el('p','No players found','s16-error'));
 }
 async function list(){
  const ticket=++listRequest;
  waiting(results);prev.disabled=next.disabled=true;
  try{
   if(team){
    const filter=state.query.toLocaleLowerCase();
    const members=team.members.filter(p=>p.name.toLocaleLowerCase().includes(filter));
    if(state.sort==='thp')members.sort((a,b)=>(b.thp??-1)-(a.thp??-1));
    if(state.sort==='name')members.sort((a,b)=>a.name.localeCompare(b.name));
    if(state.sort==='allianceRank')members.sort((a,b)=>(b.role||0)-(a.role||0));
    renderList(members,members.length,null,true);
   }else{
    const request={...state,alliance:selected?.tag||''};
    const data=await loadPlayers(call,request);
    if(ticket!==listRequest)return;
    if(request.alliance){
     // Uncaptured alliances use the directory. Keep one list even when
     // older directory records take it past the backend's maximum page size.
     const keys=new Set(data.players.map(p=>p.key));
     for(let page=1;page*data.pageSize<data.totalCount;page++){
      const batch=await loadPlayers(call,{...request,page});
      if(ticket!==listRequest)return;
      if(batch.totalCount!==data.totalCount||!batch.players.length)throw Error();
      for(const p of batch.players){keys.add(p.key);data.players.push(p);}
     }
     if(keys.size!==data.totalCount||keys.size!==data.players.length)throw Error();
    }
    if(!data.players.length&&state.page&&state.page*data.pageSize>=data.totalCount){
     state.page=0;return list();
    }
    renderList(data.players,data.totalCount,data.pageSize,false);
   }
  }catch(e){
   if(ticket!==listRequest)return;
   status.textContent='—';pager.hidden=true;failed(e,results,list);
  }
 }
 function directory(){
  const title=el('h2',team?'Members':'Player directory');
  status=literal('span','—','s16-total');status.setAttribute('aria-live','polite');title.append(status);
  form=el('form',null,'s16-form');
  search=el('input');search.type='search';search.maxLength=100;search.id='s16-query';
  search.placeholder=team?'Search players':'Search by name or alliance';search.setAttribute('aria-label',search.placeholder);search.value=state.draft??state.query;
  search.oninput=()=>state.draft=search.value;
  const submit=el('button','Search');submit.type='submit';
  form.onsubmit=e=>{e.preventDefault();state.query=search.value.trim();state.page=0;list();};
  const sort=el('select');sort.setAttribute('aria-label','Sort by');
  for(const [key,name] of team?[['power','Power'],['thp','THP'],['name','Player name'],['allianceRank','Member Rank']]:[['name','Player name'],['alliance','Alliance'],['allianceRank','Member Rank']]){
   sort.add(new Option(name,key));
  }
  sort.value=state.sort;
  sort.onchange=()=>{state.sort=sort.value;state.page=0;list();};
  form.append(search,submit,sort,button('Reset',()=>{
   state.draft=state.query=search.value='';state.page=0;state.sort=sort.value=team?'power':'name';list();
  }));
  results=el('div',null,'s16-results');
  pager=el('div',null,'s16-pager');pager.hidden=true;
  function move(step){state.page+=step;list();title.tabIndex=-1;title.focus({preventScroll:true});title.scrollIntoView({block:'nearest'});}
  prev=button('Previous',()=>move(-1));prev.dataset.s16Prev='';
  next=button('Next',()=>move(1));next.dataset.s16Next='';
  pager.append(prev,literal('span',''),next);
  done(body,title,form,results,...(active?[]:[pager]));list();
 }
 function showBoard(){
  const {alliances,observedAt}=boardData;
  const title=el('h2','Alliance Power');
  const stampLine=period(null,observedAt);
  const wrap=el('div',null,'s16-board');
  const max=Math.max(1,...alliances.map(a=>a.power||0));
  for(const a of alliances){
   const link=a.rosterId||a.id.startsWith('tag-');
   const row=link?button(null,()=>openTeam(a.id),'s16-team'):el('div',null,'s16-team');
   if(link)row.dataset.s16Team=a.id;
   const name=literal('span',label(a));name.title=label(a);
   row.append(literal('span',a.rank,'s16-place'),name,metric(a.power));
   if(a.power!=null){
    const bar=el('i');bar.style.width=(100*a.power/max)+'%';row.append(bar);
   }
   wrap.append(row);
  }
  const more=button('All alliances',()=>{
   state.more=!state.more;expand();
  });
  function expand(){
   wrap.classList.toggle('expanded',!!state.more);
   more.textContent=state.more?'Show less':'All alliances';more.setAttribute('aria-expanded',String(!!state.more));
  }
  more.hidden=alliances.length<=6;expand();
  done(side,title,stampLine,alliances.length?wrap:el('p','No data available'),more);
 }
 function changes(target,comparison){
  const section=el('div',null,'s16-moves');
  section.append(el('h3','Roster changes'));
  if(!comparison.joined){section.append(el('small','No comparison available'));done(target,section);return;}
  section.append(period(comparison.previousAt,comparison.observedAt));
  const [before,now]=comparison.countTrend;
  section.append(localized('strong',()=>number(before.value)+' → '+number(now.value)));
  for(const [key,title] of [['joined','Joined'],['departed','Departed']]){
   const rows=comparison[key],details=el('details'),summary=el('summary',title);
   summary.append(localized('span',()=>number(rows.length)));details.append(summary);
   for(const p of rows)details.append(person(p,key==='departed'));
   if(!rows.length)details.append(el('small','None'));
   section.append(details);
  }
  done(target,section);
 }
 function teamSummary(ticket){
  const box=el('div',null,'s16-summary');
  if(selected){
   const power=el('div',null,'s16-metric');
   power.append(el('h2','Alliance Power'),literal('strong','#'+selected.rank),metric(selected.power),delta(selected.change));
   power.append(period(boardData.previousAt,boardData.observedAt));
   box.append(power);
  }
  if(!team){box.append(el('p','No member lists captured yet.'));done(side,box);return;}
  for(const [title,rows] of [['Leadership',team.leaders],['Strongest players',team.members.slice(0,3)]]){
   box.append(el('h3',title));
   if(!rows.length)box.append(el('small','No data available'));
   for(const p of rows){
    const line=el('div',null,'s16-mini');
    const name=person(p);clickable(line,name);
    line.append(name,title==='Leadership'?literal('span','R'+p.role,'s16-officer'):metric(p.power));box.append(line);
   }
  }
  const comparison=el('div');box.append(comparison);done(side,box);
  const source=team;
  async function compare(){
   waiting(comparison);
   try{const result=await source.compare();if(ticket===generation)changes(comparison,result);}
   catch(e){if(ticket===generation)failed(e,comparison,compare);}
  }
  compare();
 }
 function close(){
  closeSnapshot();
  generation++;listRequest++;menu.select(null);
  if(state&&root.childElementCount&&!root.hidden)state.scroll=window.scrollY;
  root.replaceChildren();boardData=team=selected=null;
 }
 async function open(id='',force=false){
  const old=active;
  close();active=id;menu.select(id);
  const ticket=generation;
  if(!views.has(id))views.set(id,{query:'',page:0,sort:id&&!id.startsWith('tag-')?'power':'name'});
  state=views.get(id);
  const shell=el('div',null,'s16'),mast=el('div',null,'s16-mast'),grid=el('div',null,'s16-grid');
  heading=el('h1','Server 1616');heading.tabIndex=-1;
  caption=el('span',id?'Alliance members':'All 1616 Players');
  if(id){
   const back=button('All 1616 Players',()=>openTeam(''));back.dataset.s16Back='';mast.append(back);
  }
  mast.append(heading,caption);
  body=el('div',null,'s16-card');side=el('aside',null,'s16-card');
  grid.append(body,side);shell.append(mast,grid);root.replaceChildren(shell);
  waiting(side);waiting(body);
  if(old!==id){
   heading.focus({preventScroll:true});
   window.scrollTo(0,0);
   if(state.scroll){
    const watch=new ResizeObserver(()=>{
     if(ticket!==generation||window.scrollY>=state.scroll-1)return stop();
     window.scrollTo(0,state.scroll);
    });
    const cancel=new AbortController();
    function stop(){watch.disconnect();cancel.abort();}
    watch.observe(shell);
    for(const event of ['wheel','touchstart','keydown','pointerdown'])
     window.addEventListener(event,stop,{signal:cancel.signal,passive:true});
    setTimeout(stop,2500);
   }
  }
  if(!id)directory();
  // Roster IDs are scoped to this server by the reader. Tag-only links need
  // the board first. Never fetch every roster when the menu opens.
  const roster=id&&!/^(tag|rank)-/.test(id)?loadTeam(call,id):null;
  roster?.catch(()=>{});
  try{
   const fresh=await board(force);
   if(ticket!==generation)return;
   boardData=fresh;
   menu.update(boardData.alliances);menu.select(id);
   if(!id){showBoard();return;}
   selected=boardData.alliances.find(a=>a.id===id);
   if(!selected||(!selected.rosterId&&!selected.tag))throw Error();
   heading.replaceChildren(literal('bdi',label(selected)));
   if(!selected.rosterId){teamSummary(ticket);directory();return;}
   const snapshot=await roster;
   if(ticket!==generation)return;
   team=snapshot;caption.replaceChildren(el('span','Server time'),localized('span',()=>' · '+stamp(snapshot.observedAt)));
   directory();teamSummary(ticket);
  }catch(e){
   if(ticket!==generation)return;
   if(id)done(body,el('p','Unavailable'));
   failed(e,side,()=>open(id,true));
  }
 }
 return {open,close,deny:denyView};
}

export function mountServer({hubCall,currentSession,dashboardReads,allowed,openTeam,openPlayer,prepareProfile}){
 const boardCache=createReadCache({limit:1});
 function checkServerSession(){
  if(!allowed()||!currentSession())throw Object.assign(Error('Access denied'),{status:403});
 }
 async function serverRead(body){
  return dashboardReads(async()=>{
   checkServerSession();
   const result=await hubCall(body);
   checkServerSession();
   return result;
  });
 }
 async function serverBoard(force=false){
  checkServerSession();
  return boardCache.load('1616',async()=>{
   return loadBoard(serverRead);
  },{force});
 }
 function serverDenied(){
  boardCache.clear();serverMenu.clear(true);page.deny();
 }
 const serverMenu=setup1616Menu({
  loadBoard:async()=>{
   try{return (await serverBoard()).alliances;}
   catch(error){if([401,403].includes(error.status))serverDenied();throw error;}
  },openTeam
 });
 const page=setupServer1616(document.querySelector('[data-section="server-1616"]'),{
  call:serverRead,board:serverBoard,menu:serverMenu,openTeam,deny:serverDenied,openPlayer,prepareProfile
 });
 return page;
}

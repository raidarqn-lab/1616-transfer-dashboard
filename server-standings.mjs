// Server positions come from the observed order. Search and filtering preserve them.
export const boards=[
 ['alliance_power','Alliance Power'],['alliance_kills','Alliance Kills'],
 ['total_power','Individual Power'],['hq','Headquarters Level'],['kills','Individual Kills'],
 ['thp','Total Hero Power'],['hero_power','Strongest Hero Power'],['overlord','Overlord Stage']
];
const node=(tag,text,cls)=>{
 const el=document.createElement(tag);
 if(text!=null)el.textContent=text;
 if(cls)el.className=cls;
 return el;
};
const literal=(tag,text,cls)=>{const el=node(tag,text,cls);el.translate=false;return el;};
const button=(text,run,cls)=>{const el=node('button',text,cls);el.type='button';el.onclick=run;return el;};
const label=(text,input)=>{const wrap=node('label');wrap.append(node('span',text),input);return wrap;};
const option=(text,key,fixed=false)=>{const el=(fixed?literal:node)('option',text);el.value=key;return el;};
const num=new Intl.NumberFormat();
const stamp=t=>new Date(t).toLocaleString(undefined,{month:'short',day:'numeric',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'});
const normalize=text=>String(text||'').normalize('NFKC').toLocaleLowerCase().trim();
export function selectRankings(rows,query='',role=''){
 const q=normalize(query);
 return rows.filter(r=>(!role||String(r.role)===role)&&(!q||[r.name,r.tag,r.tag&&'['+r.tag+']','#'+r.rank].some(v=>normalize(v).includes(q))));
}
export function movement(row,field='score'){
 const previous=row['previous'+field[0].toUpperCase()+field.slice(1)];
 if(!Number.isSafeInteger(previous)||!Number.isSafeInteger(row[field]))return null;
 return (row[field]-previous)*(field==='rank'?-1:1);
}
function trend(value,places=false){
 if(value==null)return literal('span','—','sr-shift');
 if(!value)return literal('span',places?'–':'0','sr-shift');
 return literal('span',(places?(value>0?'▲ ':'▼ '):(value>0?'+':'−'))+num.format(Math.abs(value)),'sr-shift '+(value>0?'sr-up':'sr-down'));
}
// Keep opaque IDs only as selection keys. Tag casing and names are game data.
export function allianceLabel(a){
 const parts=[a.tag?'['+a.tag+']':'',a.name].filter(Boolean);
 if(parts.length)return parts.join(' ');
 return [a.leader?'R5 · '+a.leader:a.first,a.count].filter(Boolean).join(' · ')||'—';
}
function glyph(path,cls){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 const line=document.createElementNS(svg.namespaceURI,'path');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
 svg.setAttribute('class',cls);line.setAttribute('d',path);svg.append(line);return svg;
}
export function setupServerStandings({view,root,call,openPlayer}){
 const members=view==='alliance-members';
 let board=members?'members':'kills',server=1616,team='',data=null,request=0,busy=false,timer;
 const shell=node('div',null,'sr-shell'),hero=node('div',null,'sr-heading'),heading=node('div');
 const kicker=literal('small','','sr-kicker');
 heading.append(kicker,node('h1',members?'Alliance members':'Server Top 100'));
 const refresh=button('Refresh',()=>load(dates.value),'sr-refresh');
 refresh.prepend(glyph('M20 10a8 8 0 1 0-.6 6M20 4v6h-6','sr-glyph'));
 hero.append(heading);
 const nav=node('div',null,'sr-nav');
 if(!members)for(const [key,text]of boards){
  const tab=button(text,()=>{
   if(board===key)return;
   board=key;search.value='';load();
  });
  tab.dataset.board=key;nav.append(tab);
 }
 const picker=node('div',null,'sr-picker'),servers=node('select'),teams=node('select'),dates=node('select');
 servers.onchange=()=>{
   server=Number(servers.value);team='';teams.replaceChildren();dates.replaceChildren();
   search.value='';role.value='';load();
 };
 picker.append(label('Server',servers));
 dates.onchange=()=>load(dates.value);
 teams.onchange=()=>{team=teams.value;search.value='';role.value='';load();};
 const banner=node('div',null,'sr-banner'),choice=label('Alliance',teams);
 const teamName=literal('bdi','','sr-alliance-name'),badge=literal('bdi','','sr-alliance-tag');
 const shortcuts=node('div',null,'sr-shortcuts');
 choice.className='sr-choice';
 choice.append(glyph('M12 2L21 5V11C21 16 17 20 12 22C7 20 3 16 3 11V5Z M12 6L13.4 10.6L18 12L13.4 13.4L12 18L10.6 13.4L6 12L10.6 10.6Z','sr-glyph sr-crest'),
    badge,teamName,glyph('M6 9L12 15L18 9','sr-glyph sr-chevron'));
 teams.setAttribute('aria-label','Alliance');
 choice.hidden=banner.hidden=shortcuts.hidden=true;
 picker.append(label('Capture',dates),refresh);
 const status=node('div',null,'sr-status');status.setAttribute('role','status');
 const summary=node('div',null,'sr-summary'),tools=node('div',null,'sr-tools'),search=node('input'),role=node('select');
 const count=literal('span','','sr-count'),title=node('h2');
 role.append(option('All ranks',''));
 for(let i=5;i>=1;i--)role.append(option('R'+i,String(i),true));
 role.setAttribute('aria-label','Alliance rank');role.onchange=draw;
 search.id=members?'sr-members-search':'sr-top-search';search.type='search';search.placeholder=members?'Search members':'Search players or alliances';search.setAttribute('aria-label',search.placeholder);
 search.oninput=draw;
 const field=node('div',null,'sr-search');
 field.append(glyph('M17 10A7 7 0 1 1 3 10A7 7 0 1 1 17 10M15 15L21 21','sr-glyph'),search);
 tools.append(title,count);if(members)tools.append(role);tools.append(field);
 const tableWrap=node('div',null,'sr-list'),content=node('div',null,'sr-content');
 shell.append(hero,picker);
 if(members){
   // The server and capture controls share a row with the heading. The
   // alliance switcher, timestamps and summary share the banner below.
   shell.classList.add('sr-members');
   banner.append(choice,status,summary);
   shell.append(banner,shortcuts);
 }else{
   shell.append(nav,status);
   content.append(summary);
 }
 content.append(tools,tableWrap);shell.append(content);root.replaceChildren(shell);
 function showTeams(alliances){
   const active=alliances.find(a=>a.id===team);
   teams.replaceChildren(...alliances.map(a=>option(allianceLabel(a),a.id,true)));
   teams.value=team;teams.disabled=choice.hidden=!active;
   badge.textContent=active?.tag?'['+active.tag+']':'';
   teamName.textContent=active?.name||(!active?.tag&&active?allianceLabel(active):'');
   const tags=alliances.filter(a=>a.tag).sort((a,b)=>a.tag.localeCompare(b.tag));
   shortcuts.hidden=tags.length<2||tags.length>12||tags.length!==alliances.length||
     new Set(tags.map(a=>a.tag)).size!==tags.length;
   if(shortcuts.hidden){shortcuts.replaceChildren();return;}
   // Keep focus on a shortcut across background refreshes.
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
 const identity=r=>{
  const el=node('div',null,'sr-person');
  const name=r.key?button(r.name,()=>openPlayer({key:r.key,name:r.name},board==='kills'?'kills':['members','total_power'].includes(board)?'total-power':undefined),'sr-link'):literal('bdi',r.name);
  name.translate=false;name.dir='auto';
  el.append(name);
  if(r.tag)el.append(literal('small','['+r.tag+']','sr-tag'));
  return el;
 };
 function overview(){
  summary.replaceChildren();
  const results=data.results;
  if(members){
   const highest=results.reduce((v,r)=>Math.max(v,r.hq||0),0);
   const leader=results.find(r=>r.role===5);
   const total=results.every(r=>Number.isSafeInteger(r.score))?num.format(results.reduce((t,r)=>t+r.score,0)):'—';
   for(const [text,value] of [['Members',num.format(results.length)],['Total Individual Power',total],['Highest HQ',highest||'—'],['R5',leader?.name||'—']]){
    const item=node('div');item.append((text==='R5'?literal:node)('small',text),literal('strong',value));summary.append(item);
   }
  }else for(const r of results.slice(0,3)){
   const card=node('article',null,'sr-podium'),info=node('div');
   const ribbon=literal('span',r.rank,'sr-medal');
   info.append(identity(r),literal('strong',num.format(r.score)));
   if(data.previousAt)info.append(trend(movement(r)));
   card.append(ribbon,info);summary.append(card);
  }
 }
 function draw(){
  if(!data)return;
  const rows=selectRankings(data.results,search.value,role.value);
  count.textContent=num.format(rows.length)+(rows.length===data.results.length?'':' / '+num.format(data.results.length));
  const alliance=board.startsWith('alliance_');
  const table=node('table'),head=node('thead'),line=node('tr'),body=node('tbody');
  const columns=members?['#','Player','Alliance rank','HQ','Individual Power','Change']:['Rank',alliance?'Alliance':'Player','Rank change',board==='overlord'?'Stage ID':'Score','Change'];
  for(const col of columns){const th=node('th',col);th.scope='col';line.append(th);}
  head.append(line);table.append(head,body);
  for(const r of rows){
   const tr=node('tr'),pos=literal('td','#'+r.rank),who=node('td'),value=literal('td',Number.isSafeInteger(r.score)?num.format(r.score):'—','sr-number');
   if(server===1616&&r.tag==='NvSP')tr.className='sr-home';
   who.append(identity(r));tr.append(pos,who);
   if(members){
    for(const [curr,prev,prefix] of [[r.role,r.previousRole,'R'],[r.hq,r.previousHQ,'']]){
     const cell=node('td');
     if(prefix)cell.append(literal('span',prefix+curr,'sr-role sr-r'+curr));
     else cell.append(literal('span',curr||'—'));
     if(prev&&curr&&prev!==curr)cell.append(trend(curr-prev));
     tr.append(cell);
    }
   }else{
    const move=node('td');move.append(data.previousAt&&!r.previousRank?node('span','New','sr-shift'):trend(movement(r,'rank'),true));tr.append(move);
   }
   const delta=node('td');delta.append(trend(movement(r)));tr.append(value,delta);
   body.append(tr);
  }
  tableWrap.replaceChildren(rows.length?table:node('p','No results','sr-empty'));
 }
 async function load(at='',auto=false){
  const ticket=++request;
  clearTimeout(timer);busy=true;
  kicker.textContent='NOVA SCOUT';
  for(const t of nav.children)t.setAttribute('aria-pressed',String(t.dataset.board===board));
  if(!auto){
   if(members){
     banner.hidden=false;summary.hidden=true;choice.hidden=true;shortcuts.hidden=true;
   }
   data=null;content.hidden=true;status.replaceChildren(node('span','Loading…'));dates.disabled=teams.disabled=true;
  }
  try{
   const next=await call({action:'player-search',operation:'server-standings',server,board,allianceId:team||undefined,capturedAt:at||undefined});
   if(ticket!==request)return;
   if(next?.allowed===false){
    if(members)banner.hidden=false;
    data=null;picker.hidden=content.hidden=choice.hidden=shortcuts.hidden=true;summary.hidden=members;status.replaceChildren(node('p','Leader access required','sr-empty'));return;
   }
   if(!next?.allowed||next.board!==board||next.server!==server||!Array.isArray(next.results)||!Array.isArray(next.captures)||
      !Array.isArray(next.servers)||!next.servers.includes(server)||!next.servers.every(n=>Number.isSafeInteger(n)&&n>0&&n<1000000))throw Error();
   servers.replaceChildren(...next.servers.map(n=>option(String(n),String(n),true)));
   servers.value=String(server);
   if(members){
    banner.hidden=false;team=next.allianceId||'';
    showTeams(next.alliances||[]);
   }
   const same=auto&&data&&next.observedAt===data.observedAt&&data.previousAt===next.previousAt;
   data=next;
   dates.replaceChildren(option('Latest',''),...next.captures.map(t=>option(stamp(t),t,true)));
   dates.value=at;dates.disabled=!data.captures.length;
   picker.hidden=false;
   status.replaceChildren();
   summary.hidden=content.hidden=!data.results.length;
   if(content.hidden){
    status.append(node('p',members?'No member lists captured yet.':'Waiting for a complete Top 100 ranking.','sr-empty'));return;
   }
   status.append(node('span','Observed'),literal('time',stamp(data.observedAt)));
   if(data.previousAt)status.append(node('span','Compared with'),literal('time',stamp(data.previousAt)));
   if(!same){
    title.textContent=members?'Members':boards.find(([k])=>k===board)[1];
    overview();draw();
   }
  }catch{
   if(ticket===request){
    status.replaceChildren(node('span','Could not load standings.'),button('Try again',()=>load(at)));
    if(!auto){picker.hidden=false;summary.hidden=members;if(members)banner.hidden=false;}
   }
  }finally{
   if(ticket===request){
    busy=false;
    if(!at&&!root.hidden)timer=setTimeout(check,30000);
   }
  }
 }
 function check(){
  if(!busy&&!document.hidden&&!root.hidden&&!dates.value&&shell.isConnected)load('',true);
 }
 document.addEventListener('visibilitychange',check);
 window.addEventListener('nova-'+view+'-open',()=>load());
}

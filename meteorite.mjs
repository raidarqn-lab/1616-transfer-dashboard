import {node as el,literal,action as button,bar,heading,icon,finder,switcher} from './hub-reports.mjs?v=1';
import {eventHistory} from './report-events.mjs?v=1';

const read=(call,params)=>call({action:'player-search',operation:'meteorite',...params});
export function selectStandings(rows,round,board,query=''){
 const search=query.trim().toLowerCase().replace(/^#/,'');
 return rows.filter(r=>r.round===round&&r.board===board&&
  [r.tag,r.name,r.server].some(value=>String(value||'').toLowerCase().includes(search))).sort((a,b)=>a.rank-b.rank);
}
export function missingRanks(rows){
 const places=new Set(rows.map(r=>r.rank));
 return Array.from({length:Math.max(0,...places)},(_,i)=>i+1).filter(rank=>!places.has(rank));
}
// Bar lengths are relative to the highest recorded score in the same
// board and round. Never add rounded individual scores or re-rank a search.
export function scoreValue(score){
 const match=/^(\d+(?:\.\d+)?)([KM])?$/.exec(score);
 return match?Number(match[1])*({K:1e3,M:1e6}[match[2]]||1):0;
}
const homeRow=r=>r.tag==='NvSP';
const dateLabel=({id})=>literal('span',new Intl.DateTimeFormat(document.documentElement.lang||'en',{
 month:'short',day:'numeric',year:'numeric',timeZone:'UTC'
}).format(new Date(id+'T00:00:00Z')));
const points=r=>r.board==='player'?r.score:BigInt(r.score).toLocaleString(document.documentElement.lang||'en');
function rounds(events,round,change){
 const group=el('div',null,'meteor-rounds');
 for(const n of [1,2]){
  const pick=button(null,()=>{
   for(const other of group.children)other.setAttribute('aria-pressed',String(other===pick));
   change(n);
  });
  const results=events.map(e=>selectStandings(e.rows,n,'alliance').find(homeRow)).filter(Boolean);
  const title=el('span',null,'round-title');
  title.append(el('span',n===1?'Round 1':'Round 2'),icon('check'));
  pick.setAttribute('aria-pressed',String(n===round));
  const line=el('span',null,'round-data');
  line.append(literal('b','NvSP'));
  if(events.length===1){
   const r=results[0];
   line.append(literal('strong',r?'#'+r.rank:'—'),literal('span',r?points(r):'—'),el('small','Points'));
  }else{
   line.append(literal('strong',results.length?'#'+Math.min(...results.map(r=>r.rank)):'—'),el('small','Best rank'),
    literal('span',results.length+' / '+events.length),el('small','Events'));
  }
  pick.append(title,line);group.append(pick);
 }
 return group;
}
function standings(rows,{board,round,query,home,openPlayer}){
 const alliance=board==='alliance',all=selectStandings(rows,round,board);
 const visible=selectStandings(rows,round,board,query).filter(r=>!home||homeRow(r));
 const missing=missingRanks(all),max=Math.max(0,...all.map(r=>scoreValue(r.score)));
 const fragment=document.createDocumentFragment();
 if(missing.length){
  const note=el('p',null,'report-note');
  note.append(el('span','Ranks missing from the upload'),literal('b',' · '+missing.join(', ')));fragment.append(note);
 }
 if(!visible.length){
  fragment.append(el('p',all.length?'No results':'No confirmed activity yet','report-empty'));
  return fragment;
 }
 fragment.append(scoreTable(visible,{alliance,max,openPlayer}));return fragment;
}
export function scoreTable(visible,{alliance=false,archive=false,max,openPlayer}){
 const table=el('table',null,'report-table'),thead=table.createTHead(),head=thead.insertRow(),body=table.createTBody();
 for(const label of ['Rank',alliance?'Alliance':'Player','Score']){
  const th=el('th',label);th.scope='col';head.append(th);
 }
 for(const r of visible){
  const row=body.insertRow(),rank=row.insertCell(),identity=row.insertCell(),score=row.insertCell();
  row.classList.toggle('meteor-home',!archive&&homeRow(r));
  const place=literal('span','#'+r.rank,'meteor-rank');place.dataset.place=r.rank;rank.append(place);
  const name=r.key?button(r.name,()=>openPlayer({key:r.key,name:r.name}),'report-link'):literal('strong',r.name);
  name.translate=false;
  identity.append(name);
  if(archive){
   name.title=r.uid;
   if(r.previous)identity.append(literal('small',r.previous));
   if(r.mvp)identity.append(el('small','MVP','meteor-mvp'));
  }else identity.append(literal('small','['+r.tag+']'+(r.server?'  ·  #'+r.server:'')));
  const value=el('div',null,'meteor-score');
  value.append(bar(scoreValue(r.score),max),literal('bdi',points(r)));score.append(value);
 }
 return table;
}
export function setupMeteorite({call,openPlayer,onTabChange}){
 const root=document.querySelector('[data-section="meteorite"]'),panel=el('div',null,'hub-report meteor-board');
 const control=el('div'),body=el('div');
 panel.append(heading('meteor','PvP','Meteorite Iron War',control),body);root.replaceChildren(panel);
 let round=1,board='alliance',query='',home=false,observer;
 const load=eventHistory({
  control,body,label:'Server date',read:eventDay=>read(call,{eventDay}),describe:dateLabel,
  options:data=>data.dates.map(id=>({id})),
  render(events){
   const card=el('div',null,'report-card'),tools=el('div',null,'report-tools'),results=el('div');
   function draw(){
    results.replaceChildren();
    if(board==='player')results.append(el('p','Scores use the precision shown in game. Select a linked name to open its profile.','report-note'));
    // With several days selected, align NvSP's scores on a common scale.
    // Expand any date for its board. Searching exposes all matching entries.
    const days=events.map(event=>({...event,homeRow:selectStandings(event.rows,round,'alliance').find(homeRow)}));
    const max=Math.max(0,...days.map(e=>scoreValue(e.homeRow?.score)));
    for(const event of days){
     const comparing=days.length>1;
     const group=el(comparing?'details':'section',null,'meteor-day');
     if(comparing){
      const label=el('summary'),r=event.homeRow;
      label.append(icon('down'),dateLabel(event),literal('b',r?'NvSP  #'+r.rank:'NvSP  —'),
       bar(scoreValue(r?.score),max),literal('bdi',r?points(r):'—'));
      group.append(label);
      group.open=Boolean(query.trim()||home);
     }
     group.append(standings(event.rows,{round,board,query,home,openPlayer}));results.append(group);
    }

   }
   const toggle=switcher([['alliance','Alliance standings','alliance'],['player','Individual standings','player']],board,next=>{
    board=next;onTabChange?.(board);draw();
   });
   const field=finder('Search players or alliances',value=>{query=value;draw();});
   const search=field.querySelector('input');
   search.value=query;
   const fitSearch=()=>{search.placeholder=field.clientWidth<290?'Search':'Search players or alliances';};
   observer?.disconnect();observer=new ResizeObserver(fitSearch);observer.observe(field);
   const only=el('label',null,'meteor-only'),box=el('input');box.type='checkbox';box.checked=home;box.setAttribute('aria-label','NvSP only');
   box.onchange=()=>{home=box.checked;draw();};only.append(box,literal('span','NvSP'));
   tools.append(toggle,only,field);card.append(tools,results);
   body.replaceChildren(rounds(events,round,n=>{round=n;draw();}),card);draw();
  }
 });
 window.addEventListener('nova-meteorite-open',({detail})=>{
  if(['player','alliance'].includes(detail?.tab))board=detail.tab;
  onTabChange?.(board);load();
 });
}
export async function renderMeteoriteHistory(body,call,playerKey){
  const panel=el('section');panel.className='player-info-card';panel.append(el('p','Loading…'));body.append(panel);
  try{
    const {allowed,results}=await read(call,{playerKey});if(!allowed||!Array.isArray(results))throw Error();if(!panel.isConnected)return;
    panel.replaceChildren();
    if(!results.length){panel.append(el('p','No confirmed activity yet'));return;}
    panel.append(el('h3','Meteorite Iron War'));
    const list=el('dl');
    for(const r of results){
      const entry=el('div'),title=el('dt');title.append(literal('span',r.date+' · '),el('span',r.round===1?'Round 1':'Round 2'));
      entry.append(title,literal('dd','#'+r.rank+' · '+r.score+' · ['+r.tag+']'));list.append(entry);
    }
    panel.append(list);
  }catch{panel.replaceChildren(button('Try Again',()=>{panel.remove();renderMeteoriteHistory(body,call,playerKey);}));}
}

import {sections,mountStandings} from './event-standings.mjs?v=event-menus-1';
// The mail history is read-only. The independently reviewed AVR reports keep their own route.
import {mountSiege} from './zombie-siege.mjs?v=2';

const labels={mg:"Marshall's Guard (MG)",siege:'Zombie Siege'};
const locale=()=>document.documentElement.lang||'en';
const fmt=n=>n==null?'—':n.toLocaleString(locale());
const percent=(n,total)=>total?(n/total).toLocaleString(locale(),{style:'percent',maximumFractionDigits:2}):'—';
const stamp=d=>new Date(d+'T00:00Z').toLocaleDateString(locale(),{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const normalized=s=>String(s).normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().trim();
const el=(tag,text,cls)=>{
 const node=document.createElement(tag);
 if(text!=null)node.textContent=text;
 if(cls)node.className=cls;
 return node;
};
const button=(text,click)=>{
 const node=el('button',text);node.type='button';node.onclick=click;return node;
};
const identity=text=>{
 const node=el('bdi',text);node.setAttribute('translate','no');return node;
};
export function byPlayer(events){
 const players=new Map();
 for(const event of events){
  for(const row of event.rows){
   let p=players.get(row.uid);
   if(!p){
    p={uid:row.uid,name:row.currentName||row.name,key:row.key,aliases:new Set(),history:[],
     damage:0,attacks:0,waves:0,passed:0,best:row.rank};
    players.set(row.uid,p);
   }
   p.aliases.add(row.name);
   p.history.push({event,row});
   p.damage+=row.damage??0;p.attacks+=row.attacks??0;p.waves+=row.wave??0;
   p.passed+=Number(row.wave===20);p.best=Math.min(p.best,row.rank);
  }
 }
 for(const p of players.values())p.search=normalized([p.uid,p.name,...p.aliases].join(' '));
 return players;
}
export function matches(player,query){return player.search.includes(normalized(query));}

function stats(items){
 const grid=el('div',null,'siege-stats');
 for(const [label,value] of items){
  const item=el('div');item.append(el('small',label),el('bdi',value));grid.append(item);
 }
 return grid;
}
function grid(headers,rows){
 const wrap=el('div',null,'siege-scroll history-grid'),table=el('table');
 const tr=el('tr'),head=el('thead'),body=el('tbody');
 for(const title of headers){const th=el('th',title);th.scope='col';tr.append(th);}
 head.append(tr);
 for(const cells of rows){
  const row=el('tr');
  for(const cell of cells){const td=el('td');td.append(cell);row.append(td);}
  body.append(row);
 }
 if(!rows.length){
  const line=el('tr'),cell=el('td','No matching entries.');cell.colSpan=headers.length;line.append(cell);body.append(line);
 }
 table.append(head,body);wrap.append(table);wrap.tabIndex=0;return wrap;
}
function wave(row){
 const n=el('bdi',fmt(row.wave)+' / 20',row.wave===20?'history-pass':'history-low');
 if(row.excused)n.append(el('small','Excused'));
 return n;
}
function mountKind(box,kind,events,openPlayer,combinedView,onChange){
 const mg=kind==='mg',players=byPlayer(events);
 const summary=el('summary'),body=el('div');
 const art=el('img',null,'event-art');art.alt='';art.src='./event-art/'+(mg?'marshals-guard':'zombie-siege')+'-small.webp';
 art.decoding='async';art.onerror=()=>art.remove();
 summary.append(art,el('strong',labels[kind]),el('span',stamp(events[0].day)),el('small','Leadership only'));
 const controls=el('div',null,'siege-filters'),picker=el('select'),query=el('input');
 const all=button('Player history',()=>{picker.value='all';show();});
 picker.setAttribute('aria-label','Event date');
 picker.add(new Option('All events','all'));
 for(const [i,e] of events.entries())picker.add(new Option(stamp(e.day)+' · '+e.time,String(i)));
 picker.value=combinedView?'all':'0';
 query.type='search';query.placeholder='Find a player';query.setAttribute('aria-label','Find a player');
 controls.append(picker,query,all);
 const low=button('Below wave 20',()=>{
  low.setAttribute('aria-pressed',String(low.getAttribute('aria-pressed')!=='true'));list();
 });
 low.setAttribute('aria-pressed','false');if(!mg)controls.append(low);
 const meter=el('div'),table=el('div'),detail=el('div',null,'history-detail');
 const hint=el('small','Select a player to see their history. Times are mail receipt times on the server.');
 const timelineHead=mg?['Rank','Player','Damage','Attacks','Share']:['Rank','Player','Power','Wave'];
 const cells=(r,e)=>mg?[fmt(r.damage),fmt(r.attacks),percent(r.damage,e.total)]:[fmt(r.power),wave(r)];
 function focusPlayer(p,origin){
  const title=el('div',null,'history-title'),name=el('strong'),id=el('small');
  name.append(identity(p.name));id.append(identity(p.uid));title.append(name,id);
  if(p.key)title.append(button('View profile',()=>openPlayer({key:p.key,name:p.name,alliance:'NvSP',server:'1616'})));
  const close=button('Close',()=>{detail.replaceChildren();origin.focus();});title.append(close);
  const n=p.history.length;
  const values=mg?[['Total damage',fmt(p.damage)],['Average damage',fmt(Math.round(p.damage/n))],
    ['Attacks',fmt(p.attacks)],['Best rank',fmt(p.best)]]:
    [['Waves defended',fmt(p.waves)],['Passed',fmt(p.passed)+' / '+fmt(n)],['Below wave 20',fmt(n-p.passed)]];
  const rows=p.history.map(({event:e,row:r})=>[
   stamp(e.day)+' · '+e.time,identity(r.name),fmt(r.rank),...cells(r,e)
  ]);
  detail.replaceChildren(title,stats([['Reports',fmt(n)],...values]),
   grid(['Event date','Player','Rank',...timelineHead.slice(2)],rows));
  close.focus({preventScroll:true});detail.scrollIntoView({block:'nearest'});
 }
 function name(p,label,mvp){
  const link=button(null,()=>focusPlayer(p,link));link.append(identity(label));
  if(mvp)link.append(el('small','MVP'));
  return link;
 }
 function list(){
  detail.replaceChildren();
  const missed=low.getAttribute('aria-pressed')==='true';
  if(picker.value==='all'){
   const rows=[...players.values()].filter(p=>matches(p,query.value)&&(!missed||p.passed<p.history.length))
    .sort((a,b)=>mg?b.damage-a.damage:b.passed-a.passed||b.waves-a.waves)
    .map(p=>[fmt(p.history.length),name(p,p.name),...(mg?
     [fmt(p.damage),fmt(p.attacks),fmt(p.best)]:[fmt(p.waves),fmt(p.passed)+' / '+fmt(p.history.length)])]);
   table.replaceChildren(grid(mg?['Reports','Player','Total damage','Attacks','Best rank']:
    ['Reports','Player','Waves defended','Passed'],rows));
  }else{
   const e=events[Number(picker.value)];
   const rows=e.rows.filter(r=>matches(players.get(r.uid),query.value)&&(!missed||r.wave<20))
    .map(r=>[fmt(r.rank),name(players.get(r.uid),r.name,r.mvp),...cells(r,e)]);
   table.replaceChildren(grid(timelineHead,rows));
  }
 }
 function show(){
  const combined=picker.value==='all';onChange(combined?kind+'-all':kind);all.setAttribute('aria-pressed',String(combined));
  all.textContent=combined?'Latest':'Player history';
  all.onclick=()=>{picker.value=combined?'0':'all';show();};
  const selected=combined?events:[events[Number(picker.value)]],e=selected[0];
  const rows=selected.flatMap(x=>x.rows),passed=rows.filter(r=>r.wave===20).length;
  const items=combined?[['Reports',fmt(selected.length)],['Players',fmt(players.size)]]:
   [['Mail time',e.time],...(e.start?[['Server time',e.start]]:[]),['Players',fmt(rows.length)]];
  if(mg)items.push(['Total damage',fmt(selected.reduce((s,x)=>s+x.total,0))],['Attacks',fmt(rows.reduce((s,r)=>s+r.attacks,0))]);
  else{
   if(!combined)items.push(['Stronghold',fmt(e.stronghold)]);
   items.push(['Waves defended',fmt(selected.reduce((s,x)=>s+x.total,0))],
     ['Passed',fmt(passed)+' / '+fmt(rows.length)],['Below wave 20',fmt(rows.length-passed)]);
  }
  meter.replaceChildren(stats(items));list();
 }
 picker.onchange=show;query.oninput=list;
 box.ontoggle=()=>{if(box.open&&!body.childElementCount){body.append(controls,hint,meter,detail,table);show();}};
 box.replaceChildren(summary,body);
 if(box.open)box.ontoggle();
}

export function eventSection(requested){
 if(requested==='history')return 'mg';
 if(['mg-all','siege-all','desert-roster','street-server','boss-39','boss-64','boss-87'].includes(requested))return requested;
 return sections.some(([id])=>id===requested)?requested:'schedule';
}
export async function mountEventHistory(root,call,openPlayer,requested,onChange=()=>{}){
 const panel=el('div'),nav=el('nav',null,'standings-nav');
 nav.setAttribute('aria-label','Event history');
 const cache=new Map();
 let generation=0;
 async function mailReports(){
  const events=[];
  let beforeTime;
  for(;;){
   const data=await call({action:'player-search',operation:'avr-policy',report:'event-history',beforeTime});
   if(!data?.allowed||!Array.isArray(data.reports))throw Error();
   events.push(...data.reports);
   if(!data.more)return events;
   const next=data.reports.at(-1)?.received;
   if(!next||next===beforeTime)throw Error();
   beforeTime=next;
  }
 }
 async function activate(route){
  const [kind,filter]=route.split('-');
  const current=++generation;
  onChange(route);
  for(const tab of nav.children)tab.setAttribute('aria-pressed',String(tab.dataset.kind===kind));
  panel.hidden=kind==='schedule';
  if(panel.hidden){panel.replaceChildren();return}
  panel.replaceChildren(el('p','Loading…'));
  const mail=Object.hasOwn(labels,kind),key=mail?'history':kind;
  try{
   if(!cache.has(key))cache.set(key,mail?mailReports():call({action:'player-search',operation:'avr-policy',report:'standings-'+kind}));
   const data=await cache.get(key);
   if(!panel.isConnected||current!==generation)return;
   if(!mail){
    if(data?.allowed!==true||!Array.isArray(data.reports))throw Error();
    mountStandings(panel,kind,data,{el,grid,stats,fmt,button,identity,openPlayer},filter,onChange);
    return;
   }
   const reports=data.filter(e=>e.kind===kind);
   panel.replaceChildren();
   if(reports.length){
    const box=el('details',null,'hub-card siege-report event-history');
    panel.append(box);box.open=true;mountKind(box,kind,reports,openPlayer,filter==='all',onChange);
   }else panel.append(el('p','No results yet.'));
   if(kind==='siege'){
    const legacy=el('div');panel.append(legacy);
    mountSiege(legacy,call,openPlayer,new Set(reports.map(e=>e.day)));
   }
  }catch{
   cache.delete(key);
   if(!panel.isConnected||current!==generation)return;
   panel.replaceChildren(el('p','Could not load the report.'),button('Try Again',()=>activate(route)));
   if(kind==='siege'){const legacy=el('div');panel.append(legacy);mountSiege(legacy,call,openPlayer)}
  }
 }
 for(const [kind,name] of sections){
  const tab=button(name,()=>activate(kind));
  tab.dataset.kind=kind;
  nav.append(tab);
 }
 root.replaceChildren(nav,panel);
 await activate(eventSection(requested));
}

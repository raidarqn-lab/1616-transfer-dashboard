import {node as el,literal,action,icon} from './hub-reports.mjs?v=1';
import {averageLabel,msText,timingNote} from './reward-timing.mjs?v=1';
import {loadPatterns,indexPatterns,assessPatterns,filterPatterns,peers,placeOf,streakHistory,ownList,defaults} from './reward-patterns.mjs?v=2';

const box=cls=>el('div',null,cls);
const rate=n=>n==null?'—':n.toLocaleString(document.documentElement.lang||'en',{style:'percent',maximumFractionDigits:1});
const stamp=n=>new Date(n*1000).toLocaleString(document.documentElement.lang||'en',{dateStyle:'short',timeStyle:'medium'});
const ratio=(n,d)=>d?n+' / '+d:'—';
const basis=s=>s==='rank'?'Claim order':'List position';
const marker=n=>n?'#'+n:'—';
const distinct=rows=>new Set(rows.map(r=>r.uid)).size;
const numberLabel=(key,value)=>{
 const pair=el('span',null,'rp-pair');
 pair.append(el('small',key),literal('bdi',value));
 return pair;
};
function picker(label,options,value,change){
 const select=el('select');
 select.setAttribute('aria-label',label);select.title=label;
 for(const [key,text] of options){
  const option=typeof text==='string'&&!text.startsWith('#')?el('option',text):literal('option',text);
  option.value=key;select.append(option);
 }
 select.value=String(value);
 select.onchange=()=>change(select.value);
 return select;
}
function button(label,glyph,run,cls){
 const b=action(null,run,cls);b.append(icon(glyph),el('span',label));return b;
}
function meter(value,title){
 const bar=el('meter');bar.max=1;bar.value=value;bar.setAttribute('aria-label',title);return bar;
}
function thresholds(opts,change){
 const rules=el('details',null,'rp-rules'),heading=el('summary'),summary=box('rp-summary'),controls=box('rp-settings');
 const fields=[
  ['minimum','Minimum claims',[5,10,15,20,30,50]],
  ['participation','High participation',[70,80,90,95,100]],
  ['frequency','Repeated position',[20,30,40,50,60,75,90,100]],
  ['streak','Position streak',[3,4,5,6,8,10]]
 ];
 const caption=(key,value)=>['participation','frequency'].includes(key)?rate(value/100):String(value);
 function draw(){
  summary.replaceChildren(...fields.map(([key,name])=>numberLabel(name,'≥ '+caption(key,opts[key]))));
 }
 for(const [key,label,choices] of fields){
  const field=el('label');
  field.append(el('small',label),picker(label,choices.map(n=>[n,caption(key,n)]),opts[key],raw=>{
   opts[key]=Number(raw);draw();change();
  }));
  controls.append(field);
 }
 const omit=el('label',null,'rp-check'),check=el('input');check.type='checkbox';check.checked=opts.excludeSelf;
 check.onchange=()=>{opts.excludeSelf=check.checked;change();};
 omit.append(check,el('span','Exclude own shares from positions'));controls.append(omit);
 heading.append(el('b','Review criteria'),icon('down'));
 rules.append(heading,controls,
  el('p','Participation uses all recorded lists with recipients. Position checks require the minimum number of usable positions.'),
  el('p','Automatic uses untied ranks where available in a category. Otherwise it uses list positions.'),
  el('p','Streaks follow consecutive lists in capture order. A missed list, tie or missing time breaks a timed streak.'),
  el('p','Peer median compares the same position among other players with enough observations.'));
 draw();return {rules,summary};
}

export async function reviewPatterns({types,call,current,days,changeDays,order,openPlayer,inspect,settings,metricsFor}){
 const result=await loadPatterns({types,call,current,days});
 if(!current()||result?.denied)return result;
 const index=indexPatterns(result.pages,order),opts=settings.criteria??={...defaults};
 if(index.groups.has('observer')){
  types={...types,observer:'Fireworks observations'};
  if(!index.records)settings.category='observer';
 }else if(settings.category==='observer')settings.category='';
 const panel=box('rp-panel'),heading=box('rc-heading'),actions=box('rc-actions');
 const grid=box('rp-grid'),ledger=box('rc-ledger rp-ledger'),detail=box('rc-spotlight rp-detail');
 const search=el('input'),tools=box('rc-tools rp-tools'),status=el('small');
 let rows=[],shown=[],selected=null;
 const download=button('Excel','down',async()=>{
  if(!selected)return;
  const snapshot={types,days,rows:shown,selected,opts:{...opts},benchmarks:shown.map(r=>peers(rows,r,opts.minimum))};
  download.disabled=true;status.textContent='Preparing…';
  try{
   const {downloadPatterns}=await import('./reward-export.mjs?v=4');
   if(current())await downloadPatterns(snapshot);
   status.textContent='';
  }catch{status.textContent='Export failed.';}
  finally{download.disabled=!selected;}
 },'rp-download');
 status.setAttribute('role','status');
 const period=picker('Filter',[[0,'All time'],[1,'Last 24 hours'],[7,'Last 7 days'],[30,'Last 30 days']],days,n=>changeDays(Number(n)));
 const {rules,summary}=thresholds(opts,recompute);
 actions.append(status,period,download);
 heading.append(el('h3','Claim patterns'),actions);
 const settingsBar=box('rp-rulebar');
 settingsBar.append(summary,rules);
 const rangeHelp=el('p','Time range is the slowest minus the fastest claim for this player. Sorting by range requires the minimum number of timed claims.','rc-note');
 rangeHelp.hidden=settings.sort!=='range';
 const hint=el('p','Activity and eligibility are unknown. Repeated positions alone do not prove automation.','rc-note');
 panel.append(heading,settingsBar,hint,tools,rangeHelp,grid);
 if(!index.records&&!index.groups.has('observer')){
  tools.hidden=true;settingsBar.hidden=true;download.disabled=true;
  grid.append(el('p','No rewards received from Scout yet.','rc-empty'));
  return {panel,index};
 }
 search.type='search';search.placeholder='Search players';search.value=settings.term||'';search.setAttribute('aria-label','Search players');
 search.oninput=()=>{settings.term=search.value;render();};
 const finder=box('rc-search');finder.append(icon('search'),search);
 const category=picker('Reward',[['','All rewards'],...Object.entries(types)],settings.category||'',v=>{settings.category=v;render();});
 const scope=picker('Filter',[['','All players'],['review','For review'],['timed','Timed claims'],['multiple','Multiple criteria'],
  ...['High participation','Repeated position','Position streak'].map(s=>[s,s]),['member','NvSP Roster'],['other','Other recipients']],
  settings.scope||'',v=>{settings.scope=v;render();});
 const sort=picker('Sort by',[['review','Review first'],['total','Claims'],['rate','Participation'],['frequency','Position frequency'],
  ['streak','Longest streak'],['median','Median (ms)'],['fastest','Fastest (ms)'],['range','Time range (ms)'],['name','Name']],settings.sort||'review',v=>{settings.sort=v;render();});
 const source=picker('View',[['auto','Automatic'],['rank','Claim order'],['position','List position']],opts.source,v=>{opts.source=v;recompute();});
 const limit=Math.max(index.maxPlace,opts.place);
 const target=picker('Position',[[0,'Most frequent'],...Array.from({length:limit},(_,i)=>[i+1,marker(i+1)])],opts.place,v=>{opts.place=Number(v);recompute();});
 tools.append(finder,category,scope,source,target,sort);
 function recompute(){
  rows=assessPatterns(index,opts);render();
 }
 function reset(){
  settings.sort=sort.value='review';settings.term='';settings.scope='';settings.focus='';
  search.value='';category.value=settings.category=index.records?'':'observer';scope.value='';render();
 }
 function choose(row,scroll=false){
  selected=row;settings.focus=row.uid+'-'+row.group.category;
  for(const b of ledger.querySelectorAll('.rc-pick'))b.setAttribute('aria-pressed',String(b.dataset.key===settings.focus));
  describe(row);
  if(scroll&&window.innerWidth<1200)detail.scrollIntoView({block:'start'});
 }
 function render(){
  rangeHelp.hidden=settings.sort!=='range';
  const clockKey=['fastest','range'].includes(settings.sort)?settings.sort:'median';
  const clockLabel={fastest:'Fastest (ms)',range:'Time range (ms)',median:'Median (ms)'}[clockKey];
  const subset=index.groups.get(settings.category);
  metricsFor(subset?{records:subset.records,claims:subset.claims,players:subset.players.size}:
   {records:index.records,claims:index.claims,players:distinct(rows.filter(r=>r.group.category!=='observer'))});
  shown=filterPatterns(rows,settings);
  const counts=box('rc-scope rp-tally');
  counts.append(numberLabel('Players',distinct(shown)),numberLabel('For review',distinct(shown.filter(r=>r.reasons.length))),
   numberLabel('Multiple criteria',distinct(shown.filter(r=>r.reasons.length>=2))));
  download.disabled=!shown.length;
  if(!shown.length){
   selected=null;const empty=box('rc-empty');
   empty.append(el('p','No matching players'),action('Reset',reset));grid.replaceChildren(empty);return;
  }
  const table=el('table'),head=table.createTHead().insertRow(),body=table.createTBody();
  for(const text of ['Player','Claimed / recorded','Position frequency','Longest streak',clockLabel]){
   const th=el('th',text);th.scope='col';head.append(th);
  }
  for(const row of shown){
   const tr=body.insertRow();
   const pick=action(null,()=>choose(row,true),'rc-pick');pick.dataset.key=row.uid+'-'+row.group.category;
   pick.append(literal('bdi',row.person.name||row.uid),el('small',types[row.group.category]));
   tr.insertCell().append(pick);
   const n=tr.insertCell(),p=tr.insertCell(),streak=tr.insertCell();
   n.append(literal('b',ratio(row.total,row.group.records)),literal('small',rate(row.rate)),meter(row.rate,'Participation'));
   p.append(literal('b',marker(row.place)+'  '+rate(row.frequency)),literal('small',ratio(row.hits,row.known)),el('small',row.group.category==='observer'?'Receipt order':basis(row.source)));
   streak.append(literal('b',row.known?row.longest:'—'),literal('small',marker(row.streakPlace)));
   const time=tr.insertCell(),stats=row.player.timing;
   time.append(literal('bdi',averageLabel(stats,clockKey),'rc-clock'),literal('small',ratio(stats.samples,row.total)));
   for(const [i,reason] of ['High participation','Repeated position','Position streak'].entries())if(row.reasons.includes(reason)){
    const cell=[n,p,streak][i];cell.classList.add('rp-hit');cell.title=reason;
    cell.append(el('span',reason,'rp-reader'));
   }
  }
  const wrap=box('rc-scroll');wrap.append(table);ledger.replaceChildren(counts,wrap);
  grid.replaceChildren(ledger,detail);
  choose(shown.find(r=>r.uid+'-'+r.group.category===settings.focus)||shown[0]);
 }
 function describe(row){
  const {person,group,player}=row;
  const top=box('rc-heading'),identity=box('rc-person'),badges=box('rp-badges'),categories=box('rp-categories');
  identity.append(literal('bdi',person.name||person.uid),literal('small',person.uid));top.append(identity);
  if(person.key&&openPlayer)top.append(action('Player profile',()=>openPlayer({key:person.key,name:person.name||person.uid}),'rc-link'));
  for(const reason of row.reasons)badges.append(el('span',reason));
  if(!row.reasons.length)badges.append(el('small',row.total<opts.minimum?'Small sample':'No criteria met'));
  for(const [id,g] of index.groups){
   const match=rows.find(r=>r.uid===row.uid&&r.group===g);
   const jump=action(null,()=>{
    if(!match)return;
    settings.focus=match.uid+'-'+id;
    if(!shown.includes(match)){
     if(settings.sort==='range'&&match.player.timing.samples<opts.minimum)settings.sort=sort.value='review';
     settings.scope=scope.value='';category.value=settings.category=id;render();
    }
    else choose(match);
    if(window.innerWidth>=1200)ledger.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'});
   });
   jump.disabled=!match;jump.setAttribute('aria-pressed',String(g===group));
   jump.append(el('small',types[id]),literal('bdi',ratio(match?.total||0,g.records)),literal('span',rate(g.records?(match?.total||0)/g.records:null)));
   categories.append(jump);
  }
  const basisLine=box('rc-scope');
  basisLine.append(el('span',group.category==='observer'?'Receipt order':basis(row.source)),literal('b',marker(row.place)),literal('strong',ratio(row.hits,row.known)),literal('span',rate(row.frequency)));
  detail.replaceChildren(top,badges,categories,basisLine);
  if(row.place){
   const other=row.source==='rank'?'position':'rank';
   if(row[other].known){
    const compare=box('rc-scope rp-alternative');
    compare.append(el('span',basis(other)),literal('b',marker(row.place)),literal('strong',ratio(row[other].hits,row[other].known)),
     literal('span',rate(row[other].hits/row[other].known)));
    detail.append(compare);
   }
  }
  const clocks=box('rp-context rp-clocks');
  clocks.append(numberLabel('Median (ms)',averageLabel(player.timing,'median')),numberLabel('Fastest (ms)',averageLabel(player.timing,'fastest')),
   numberLabel('Time range (ms)',averageLabel(player.timing,'range')),numberLabel('Timed claims',ratio(player.timing.samples,row.total)));
  detail.append(clocks,el('p',timingNote(group.category==='observer'),'rc-note'));
  const peer=peers(rows,row,opts.minimum);
  const meta=box('rp-context');
  if(peer)meta.append(numberLabel('Peer median',rate(peer.median)+' ('+peer.count+')'));
  if(row.senders)meta.append(numberLabel('Distinct senders',row.senders));
  if(group.listed)meta.append(numberLabel('Sender listed first',ratio(group.senderFirst,group.listed)));
  if(row.excluded)meta.append(numberLabel('Own shares excluded',row.excluded));
  if(meta.childElementCount)detail.append(meta);
  if(row.source==='position')detail.append(el('p','List positions do not confirm claim order.','rc-note'));
  else detail.append(el('p','Ties and missing times excluded.','rc-note'));
  if(row.bins.sorted.length){
   const chart=box('rc-dist');
   for(const bin of row.bins.sorted){
    const b=action(null,()=>{
     opts.place=bin.place;target.value=String(opts.place);settings.scope='';scope.value='';recompute();
    });
    b.setAttribute('aria-pressed',String(bin.place===row.place));
    b.append(literal('b',marker(bin.place)),meter(bin.count/row.known,'Position frequency'),
     literal('span',ratio(bin.count,row.known)),literal('b',rate(bin.count/row.known)));
    chart.append(b);
   }
   detail.append(chart);
  }
  const events=box('rc-trail'),controls=box('rc-heading');
  const modes=[['all','All records'],['match','Matching positions']];
  if(row.longest>1)modes.push(['streak','Longest streak']);
  const preferRun=row.reasons.includes('Position streak')&&row.streakPlace!==row.place;
  const mode=picker('History',modes,group.category==='observer'?'all':preferRun?'streak':row.hits?'match':'all',showEvents);
  controls.append(el('h3','History'),mode);detail.append(controls,events);
  function showEvents(){
   events.replaceChildren();
   for(const h of mode.value==='streak'?streakHistory(row):player.history){
    const place=placeOf(h,row.source),excluded=opts.excludeSelf&&ownList(row.uid,h.list);
    if(mode.value==='match'&&(excluded||!place||place!==row.place))continue;
    const entry=action(null,()=>inspect(h.list,group,index.profiles,row.uid));
    const owner=box('rc-person');
    owner.append(h.list.sender||h.list.senderUid?literal('bdi',h.list.sender||h.list.senderUid):el('span','Unknown'),literal('time',stamp(h.observed)));
    owner.append(literal('bdi',msText(h),'rc-clock'));
    if(h.observers){
     const report=box('rp-context');
     report.append(numberLabel('Scouts',h.observers),numberLabel('Spread (ms)',h.observers>1?h.spread:'—'));
     owner.append(report);
    }
    entry.append(owner);
    if(excluded)entry.append(el('small','Own share'));
    if(row.source==='rank'&&h.tied)entry.append(el('small','Tied'));
    entry.append(literal('strong',marker(place)),icon('next'));events.append(entry);
   }
  }
  showEvents();
 }
 recompute();
 return {panel,index};
}

import {node as el,literal,action,icon} from './hub-reports.mjs?v=1';
import {averageLabel,msText,timingNote} from './reward-timing.mjs?v=1';
import {participation} from './reward-frequency.mjs?v=3';

const box=cls=>el('div',null,cls);
const percent=value=>value==null?'—':value.toLocaleString(document.documentElement.lang||'en',{style:'percent',maximumFractionDigits:1});
const field=(label,value)=>{
 const cell=box('rc-stat');cell.append(el('small',label),literal('strong',value));return cell;
};
function select(label,items,change){
 const node=el('select');node.setAttribute('aria-label',label);
 for(const [id,text] of items){
  const opt=typeof text==='string'&&text.startsWith('#')?literal('option',text):el('option',text);
  opt.value=id;node.append(opt);
 }
 node.onchange=()=>change(node.value);return node;
}
export function compareRewards({category,label,records,roster,profiles,order,days,changeDays,openPlayer,inspect,focus,changeFocus}){
 const data=participation(records,roster,order);
 const panel=box('rc-compare'),controls=box('rc-tools'),stats=box('rc-facts'),area=box('rc-compare-body');
 const heading=box('rc-heading'),menu=box('rc-actions'),search=el('input'),note=el('small');
 const download=action(null,async()=>{
  if(!selected)return;
  download.disabled=true;note.textContent='Preparing…';
  try{
   const model={category,label,days,players:shown,selected,source:basis.value,place:Number(target.value),data};
   const {downloadComparison}=await import('./reward-export.mjs?v=4');
   await downloadComparison(model);
   note.textContent='';
  }catch{note.textContent='Export failed.';}
  finally{download.disabled=false;}
 });
 download.append(icon('down'),literal('span','Excel'));
 const period=select('Filter',[['7','Last 7 days'],['30','Last 30 days'],['0','All time']],v=>changeDays(Number(v)));
 period.value=String(days);menu.append(note,period,download);
 heading.append(el('h3','Fair share'),menu);
 stats.append(field('Members',data.members),field('Equal share',data.members&&data.claims?percent(1/data.members):'—'),
  field('Average per player',data.average==null?'—':Number(data.average.toFixed(2)).toLocaleString()),
  field('No claims',data.records?data.players.filter(p=>p.member&&!p.total).length:'—'));
 search.type='search';search.placeholder='Search players';search.setAttribute('aria-label','Search players');
 const basis=select('View',[['rank','Claim order'],['position','List position']],render);
 const target=select('Position',Array.from({length:Math.max(2,...records.map(l=>l.claims.length))},(_,i)=>[i+1,'#'+(i+1)]),()=>{sort.value='hits';render();});
 if(data.total&&!data.players.some(p=>p.rank.known))basis.value='position';
 target.value='2';
 const group=select('Members',[['members','NvSP Roster'],['zero','No claims'],['other','Other recipients']],render);
 if(focus&&data.players.some(p=>p.uid===focus&&!p.member))group.value='other';
 // An explicit drill-down must never present a different player when the
 // roster or the available records changed between reads.
 if(focus&&!data.players.some(p=>p.uid===focus))search.value=focus;
 const sort=select('Sort by',[['total','Claims'],['hits','Position frequency'],['run','Longest streak'],['name','Name']],render);
 const filters=box('rc-criteria');
 filters.append(basis,target,sort);
 controls.append(search,group,filters);
 const guide=el('details',null,'rc-help');
 guide.append(el('summary','How it works'),
  el('p','The average divides claims by current NvSP members across the full matched roster. Other recipients are excluded.'),
  el('p','Activity and eligibility are unknown. Repeated positions alone do not prove automation.'),
  el('p','Streaks follow consecutive lists in capture order. A missed list, tie or missing time breaks a timed streak.'),
  el('p','Each player counts once per record. Each fireworks wave is a separate record.'));
 panel.append(heading,stats,el('p','Current roster · Observed claims only','rc-note'),controls,area,guide);
 const ledger=box('rc-ledger'),detail=box('rc-spotlight');
 let selected=null,shown=[];
 function render(){
  if(!data.records){
   area.replaceChildren(el('p','No rewards received from Scout yet.','rc-empty'));download.disabled=true;controls.hidden=true;return;
  }
  const q=search.value.trim().toLowerCase(),mode=basis.value,at=Number(target.value);
  const bin=p=>p[mode].bins.get(at);
  shown=data.players.filter(p=>(group.value==='other'?!p.member:p.member&&(group.value!=='zero'||!p.total))&&
    (q&&q===focus?p.uid===focus:!q||p.uid.includes(q)||p.name.toLowerCase().includes(q)));
  shown.sort((a,b)=>{
   if(sort.value==='name')return a.name.localeCompare(b.name);
   const metric=p=>sort.value==='hits'?bin(p)?.count||0:sort.value==='run'?bin(p)?.longest||0:p.total;
   return metric(b)-metric(a)||b.total-a.total||a.name.localeCompare(b.name);
  });
  selected=shown.find(p=>p.uid===focus)||shown[0];
  download.disabled=!selected;
  if(!selected){area.replaceChildren(el('p','No matching players','rc-empty'));return;}
  const table=el('table'),thead=table.createTHead().insertRow(),tbody=table.createTBody();
  for(const text of ['Player','Claimed / recorded','Participation',group.value==='other'?null:'Share of claims','#'+at,'Longest streak'].filter(Boolean)){
   const th=el('th',text);th.scope='col';thead.append(th);
  }
  const max=data.records;
  for(const p of shown){
   const tr=tbody.insertRow(),player=action(null,()=>{
    focus=p.uid;selected=p;changeFocus(p.uid);
    for(const node of tbody.querySelectorAll('button'))node.setAttribute('aria-pressed',String(node===player));
    describe(p);
    if(window.innerWidth<1200)detail.scrollIntoView({block:'start'});
   },'rc-pick');
   player.setAttribute('aria-pressed',String(p===selected));
   player.append(literal('bdi',p.name||p.uid),literal('small',p.uid));
   tr.insertCell().append(player);
   const meter=el('meter');meter.max=max;meter.value=p.total;meter.setAttribute('aria-label','Claims');
   tr.insertCell().append(literal('b',p.total+' / '+data.records),meter);
   tr.insertCell().append(literal('span',percent(p.rate)));
   if(p.member)tr.insertCell().append(literal('span',percent(p.share)));
   const n=p[mode].known,hits=bin(p)?.count||0;
   tr.insertCell().append(literal('b',n?hits+' / '+n:'—'));
   tr.insertCell().append(literal('span',n?bin(p)?.longest||0:'—'));
  }
  const wrap=box('rc-scroll');wrap.append(table);
  const scope=box('rc-scope');scope.append(el('span',mode==='rank'?'Claim order':'List position'),literal('b','#'+at),
    el('span',mode==='rank'?'Ties and missing times excluded.':'List positions do not confirm claim order.'));
  ledger.replaceChildren(scope,wrap);
  area.replaceChildren(ledger,detail);describe(selected);
 }
 function describe(p){
  const mode=basis.value,at=Number(target.value),{known,bins,sorted}=p[mode],hits=bins.get(at)?.count||0;
  const person=box('rc-heading'),title=box('rc-person'),facts=box('rc-facts');
  title.append(literal('bdi',p.name||p.uid),literal('small',p.uid));person.append(title);
  const key=p.key||profiles[p.uid];
  if(key&&openPlayer)person.append(action('Player profile',()=>openPlayer({key,name:p.name}),'rc-link'));
  facts.append(field('Claimed / recorded',p.total+' / '+data.records),field('Position frequency',known?percent(hits/known):'—'),
   field('Longest streak',known?bins.get(at)?.longest||0:'—'));
  const titleRow=box('rc-scope');
  titleRow.append(el('span',mode==='rank'?'Claim order':'List position'),literal('b','#'+at),literal('strong',known?hits+' / '+known:'—'));
  facts.append(field('Median (ms)',averageLabel(p.timing,'median')),field('Fastest (ms)',averageLabel(p.timing,'fastest')),
   field('Timed claims',p.timing.samples+' / '+p.total));
  detail.replaceChildren(person,titleRow,facts,el('p',timingNote(label==='Fireworks observations'),'rc-note'));
  if(!p.total){detail.append(el('p','No claims','rc-note'));return;}
  if(!known){
   detail.append(el('p',mode==='rank'?'No individual ranks. Check list positions.':'Partial records combined. Order unknown.','rc-note'));
  }else{
   const bars=box('rc-dist');
   for(const row of sorted){
    const button=action(null,()=>{focus=p.uid;changeFocus(p.uid);target.value=String(row.place);sort.value='hits';render();});
    const bar=el('meter');bar.max=known;bar.value=row.count;bar.setAttribute('aria-label','Claims');
    button.setAttribute('aria-pressed',String(row.place===at));
    button.append(literal('b','#'+row.place),bar,literal('span',row.count+' / '+known),literal('b',percent(row.count/known)));
    bars.append(button);
   }
   detail.append(el('h3','Distribution'),bars);
  }
  const events=box('rc-trail');
  for(const h of p.history){
   const item=action(null,()=>inspect(h.list)),value=mode==='rank'?h.rank:h.position;
   const stamp=new Date(h.observed*1000).toLocaleString(document.documentElement.lang||'en',{dateStyle:'short',timeStyle:'short'});
   const who=box('rc-person');
   who.append(h.list.sender?literal('bdi',h.list.sender):el('span','Unknown'),literal('time',stamp));
   who.append(literal('bdi',msText(h),'rc-clock'));
   item.append(who,literal('strong',value?'#'+value:'—'));
   if(mode==='rank'&&h.tied)item.append(el('small','Tied'));
   item.append(icon('next'));events.append(item);
  }
  detail.append(el('h3','History'),events);
 }
 search.oninput=render;render();
 return {panel,data};
}

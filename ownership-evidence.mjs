// Read-only presentation. Keep unknown values distinct from zero, and never
// infer an owner or a stat from a neighboring observation.
import {matchingCopy,displayCopy} from './player-photos.mjs?v=1';
import {icon} from './hub-reports.mjs?v=1';

export const tr=s=>window.NovaHubI18n?.t(s)||s;
export function el(tag,cls,text){
 const node=document.createElement(tag);
 if(cls)node.className=cls;
 if(text)node.textContent=tr(text);
 return node;
}
export function raw(value,cls,tag='bdi'){
 const node=el(tag,cls);node.translate=false;node.textContent=value??'—';return node;
}
export function btn(label,fn,cls,symbol){
 const node=el('button',cls);node.type='button';node.onclick=fn;
 if(symbol)node.append(icon(symbol));
 node.append(el('span','',label));return node;
}
export const number=n=>Number(n||0).toLocaleString(document.documentElement.lang||'en');
export const dates=(value,short=false)=>value&&Number.isFinite(Date.parse(value))?
 new Date(Date.parse(value)-7200000).toLocaleString(document.documentElement.lang||'en',
 {dateStyle:'medium',...(short?{}:{timeStyle:'short'}),timeZone:'UTC'}):tr('Not recorded');
export const sources={
 'scout-profile':'Nova Scout profile','scout-map':'Nova Scout map',merge:'Duplicate merge',
 'lwservers-roster':'LWServers roster import',application:'Application review',roster:'Season roster import',
 Hub:'Alliance Hub','manual-order':'Manual order',history:'Previous in-game names',directory:'Player profile',scout:'Nova Scout',Scout:'Nova Scout',archive:'Archive',duplicate:'Shared player ID','confirmed-pair':'Shared player ID'};
export const labels={same:'Same user with new name',passed:'New user with different name',sold_passed:'Sold to a new owner',later:'Review later',separate:'Keep records separate'};
export const decisionLabel=(d,choice)=>d.previous===d.following&&choice==='same'?'Same player':d.previous===d.following&&choice==='passed'?'New owner':labels[choice];

export function identity(name,cls){
 const face=raw(Array.from(name||'?')[0].toUpperCase(),'rc-face'+(cls?' '+cls:''),'span');
 face.setAttribute('aria-hidden','true');return face;
}
export function names(a,b){
 const line=el('span','rc-names');line.append(raw(a));
 if(b&&a!==b)line.append(icon('next'),raw(b));
 return line;
}

const fields=[['HQ','hq'],['Power','power'],['Kills','kills']];
const viewKey='hub-ownership-view-v1';
const modes=[['cards','Cards','players'],['table','Table','columns'],['chart','Chart','chart']];
const has=v=>['string','number'].includes(typeof v)&&String(v).trim()!==''&&Number.isFinite(Number(v))&&Number(v)>=0;
const value=v=>has(v)?number(v):'—';
const location=info=>[info.alliance,info.server?'#'+info.server:''].filter(Boolean).join(' · ');
function profile(name,info,stage,photos,until,showPhoto){
 const card=el('section','rc-person'),face=identity(name),identityLine=el('div','rc-person-line'),caption=el('div');
 const subtitle=location(info);
 caption.append(raw(name,'rc-player','strong'),subtitle?raw(subtitle,'rc-place'):el('span','rc-place','Not recorded'));
 identityLine.append(face,caption);
 card.append(el('span','rc-stage',stage),identityLine);
 if(showPhoto)photos.then(rows=>{
  if(face.isConnected)displayCopy(face,matchingCopy(rows,name,until));
 });
 return card;
}
function renderCards(data,people){
 const panel=el('div','rc-evidence-grid');
 data.forEach((info,index)=>{
  const card=people[index];card.classList.add('rc-evidence');
  const metrics=el('dl','rc-facts');
  if(fields.some(([,k])=>has(info[k]))){
   for(const [label,k] of fields){
    const cell=el('div');cell.append(el('dt','',label),raw(value(info[k]),'','dd'));metrics.append(cell);
   }
   card.append(metrics);
  }else{
   const hint=el('div','rc-absent');hint.append(icon('player'),el('span','','No stats in this capture'));card.append(hint);
  }
  const meta=el('div','rc-meta');
  if(info.source)meta.append(el('span','rc-source',sources[info.source]||info.source));
  if(info.observed)meta.append(raw(dates(info.observed),'','time'));
  card.append(meta);
  panel.append(card);
 });
 return panel;
}
function renderTable(data,people){
 const table=el('table','rc-matrix');table.setAttribute('aria-label',tr('Compare'));
 const header=table.createTHead().insertRow();header.append(el('th','','Details'));
 for(const person of people){const th=el('th');th.scope='col';th.append(person);header.append(th);}
 const body=table.createTBody();
 for(const [label,k] of [...fields,['Source','source'],['Recorded','observed']]){
  const row=body.insertRow(),th=el('th','',label);th.scope='row';row.append(th);
  for(const obj of data){
   const v=obj[k];
   const text=k==='observed'?dates(v):k==='source'?(v?tr(sources[v]||v):'—'):value(v);
   row.append(raw(text,'','td'));
  }
 }
 return table;
}
function renderChart(data,people){
 const chart=el('div','rc-chart'),key=el('div','rc-evidence-grid');
 key.append(...people);chart.append(key);
 for(const [label,k] of fields){
  const section=el('section','rc-bars'),values=data.map(r=>r[k]);
  const peak=Math.max(...values.map(v=>has(v)?Number(v):0),1);
  section.append(el('h4','',label));
  values.forEach((v,i)=>{
   const row=el('div','rc-bar-line'),bar=el('span','rc-bar'),fill=el('span');
   bar.setAttribute('aria-hidden','true');
   if(has(v)){fill.style.width=100*Number(v)/peak+'%';bar.append(fill);}
   else bar.classList.add('rc-missing');
   row.append(el('span','',people[i].dataset.label),bar,raw(value(v)));section.append(row);
  });
  chart.append(section);
 }
 return chart;
}
export function comparison(d,photos){
 const box=el('section','rc-compare'),tools=el('div','rc-view-tools'),switcher=el('div','rc-mode'),
 content=el('div','rc-presentation'),data=[d.previousFacts||{},d.nextFacts||{}];
 switcher.setAttribute('role','group');switcher.setAttribute('aria-label',tr('View'));
 const hasNumbers=fields.some(([,k])=>data.some(info=>has(info[k])));
 const names=[d.previous,d.following];
 const current=d.steps?.findIndex(s=>s.current)??-1;
 const recorded=current<0?[]:d.recordings?.slice(current,current+2)||[];
 for(const [i,record] of recorded.entries()){
  if(record?.name===names[i]&&!data[i].source)data[i]={...data[i],source:record.source,observed:record.observed};
 }
 const latest=current<0?d.latest===d.following:current===d.steps.length-1;
 const stages=['Earlier',latest&&!d.conflict?'Latest':'Next'];
 let mode;
 try{mode=localStorage.getItem(viewKey);}catch{}
 if(!modes.some(([key])=>mode===key)||mode==='chart'&&!hasNumbers)mode='cards';
 function draw(){
  const people=data.map((info,i)=>{
   const repeated=d.recordings?.filter(r=>r.name===names[i]).length>1;
   const until=repeated?recorded[i]?.observed:i?null:d.seen;
   const card=profile(names[i],info,stages[i],photos,until,names[0]!==names[1]&&!!(until||i&&!repeated));
   card.dataset.label=stages[i];return card;
  });
  for(const b of switcher.children)b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
  content.replaceChildren(({cards:renderCards,table:renderTable,chart:renderChart})[mode](data,people));
 }
 for(const [key,label,symbol] of modes){
  const b=btn(label,()=>{mode=key;try{localStorage.setItem(viewKey,key);}catch{}draw();},'rc-mode-btn',symbol==='chart'?null:symbol);
  if(symbol==='chart'){
   const chart=el('i','rc-chart-icon');chart.setAttribute('aria-hidden','true');b.prepend(chart);
  }
  b.dataset.mode=key;
  if(key==='chart'&&!hasNumbers){b.disabled=true;b.title=tr('No stats in this capture');}
  switcher.append(b);
 }
 const change=el('div','rc-observation');
 change.append(el('span','rc-source',sources[d.origin]||d.origin));
 const stamp=d.origin==='manual-order'?d.orderedAt:d.seen||recorded[0]?.observed;
 if(stamp||d.origin!=='manual-order')change.append(raw(dates(stamp),'','time'),el('small','','Server time'));
 tools.append(change,switcher);box.append(tools);
 // Only compare values recorded on both sides of this exact transition.
 const difference=el('dl','rc-difference');
 for(const [label,key] of fields){
  const pair=data.map(info=>info[key]);
  if(!pair.every(has))continue;
  const delta=Number(pair[1])-Number(pair[0]);
  const metric=el('div'),value=raw(new Intl.NumberFormat(document.documentElement.lang||'en',{signDisplay:'exceptZero'}).format(delta),'','dd');
  metric.append(el('dt','',label),value);
  difference.append(metric);
 }
 if(difference.childElementCount){
  const strip=el('div','rc-delta');
  strip.append(el('span','','Changes'),difference);
  box.append(strip);
 }
 box.append(content);draw();return box;
}

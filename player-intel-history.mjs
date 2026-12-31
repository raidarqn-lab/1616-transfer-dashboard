import {intelReadings,intelWindow} from './player-growth-core.mjs?v=intel-1';
import {recordIcon} from './player-record-ui.mjs?v=1';

const el=(tag,text,css)=>{
 const node=document.createElement(tag);
 if(css)node.className=css;
 if(text!=null)node.textContent=text;
 return node;
};
const button=(title,click)=>{
 const b=el('button',title);b.type='button';b.onclick=click;return b;
};
const fmt=n=>n==null?'—':n.toLocaleString();
const sign=n=>n==null?'—':(n>0?'+':'')+fmt(n);
const tr=s=>window.NovaHubI18n?.t(s)||s;
const day=t=>new Date(t).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});
const time=t=>new Date(t).toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit',second:'2-digit'});
const stamp=t=>day(t)+' · '+time(t);
const svg=(tag,attrs)=>{
 const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
 for(const [name,value] of Object.entries(attrs))node.setAttribute(name,value);
 return node;
};
let chartId=0;
function chart(rows){
 const frame=el('div',null,'ih-chart'),surface=el('div',null,'ih-surface');
 const plot=svg('svg',{viewBox:'0 0 800 152',preserveAspectRatio:'none','aria-hidden':'true'});
 const id='intel-fill-'+(++chartId);
 const gradient=svg('linearGradient',{id,x1:0,x2:0,y1:0,y2:1});
 gradient.append(svg('stop',{offset:'0%','stop-color':'currentColor','stop-opacity':.23}),
   svg('stop',{offset:'100%','stop-color':'currentColor','stop-opacity':.015}));
 const defs=svg('defs',{});defs.append(gradient);plot.append(defs);
 const first=rows[0],last=rows.at(-1);
 const values=rows.map(r=>r.value);
 let lo=Math.min(...values),hi=Math.max(...values);
 if(lo===hi){lo=Math.max(0,lo-1);hi+=1;}
 const x=r=>800*(r.at-first.at)/(last.at-first.at);
 const y=r=>8+136*(hi-r.value)/(hi-lo);
 const coord=r=>x(r).toFixed(2)+','+y(r).toFixed(2);
 const path='M'+rows.map(coord).join(' L');
 plot.append(svg('path',{d:path+' L800,152 L0,152 Z',stroke:'none',fill:'url(#'+id+')'}));
 const line=(d,stroke)=>svg('path',{d,stroke,fill:'none','stroke-width':2.5,'stroke-linecap':'round','stroke-linejoin':'round','vector-effect':'non-scaling-stroke'});
 plot.append(line(path,'currentColor'));
 const cursor=el('span',null,'ih-cursor'),marker=el('span',null,'ih-marker');
 const readout=el('div',null,'ih-readout');
 for(const [i,row] of rows.entries()){
  if(row.change<0||row.reset)plot.append(line('M'+coord(rows[i-1])+' L'+coord(row),'var(--portal-danger)'));
  if(rows.length<=45){
   const dot=el('span',null,'ih-dot');dot.style.left=x(row)/8+'%';dot.style.top=y(row)/1.52+'%';
   surface.append(dot);
  }
 }
 surface.append(plot,cursor,marker);
 surface.tabIndex=0;surface.setAttribute('role','slider');
 surface.setAttribute('aria-label',tr('Reading'));surface.setAttribute('aria-valuemin','1');
 surface.setAttribute('aria-valuemax',String(rows.length));
 let selected=0;
 function show(index){
  selected=Math.min(rows.length-1,Math.max(0,index));
  const row=rows[selected];
  marker.style.left=cursor.style.left=x(row)/8+'%';marker.style.top=y(row)/1.52+'%';
  surface.setAttribute('aria-valuenow',String(selected+1));
  surface.setAttribute('aria-valuetext',stamp(row.at)+' · '+fmt(row.value));
  readout.replaceChildren(el('span',stamp(row.at)),el('strong',fmt(row.value)),el('span',row.source==='Scout'?'In-game':row.source));
 }
 surface.onkeydown=e=>{
  const target={ArrowLeft:selected-1,ArrowDown:selected-1,ArrowRight:selected+1,ArrowUp:selected+1,Home:0,End:rows.length-1}[e.key];
  if(typeof target==='number'){e.preventDefault();show(target);}
 };
 surface.onpointermove=surface.onpointerdown=e=>{
  const box=surface.getBoundingClientRect(),pos=(e.clientX-box.left)*800/box.width;
  let a=0,b=rows.length-1;
  while(a<b){const mid=(a+b)>>1;if(x(rows[mid])<pos)a=mid+1;else b=mid;}
  show(a>0&&pos-x(rows[a-1])<x(rows[a])-pos?a-1:a);
 };
 surface.onpointerleave=()=>{if(document.activeElement!==surface)show(rows.length-1);};
 show(rows.length-1);
 const axis=el('div',null,'ih-axis');
 for(const n of [hi,Math.round((hi+lo)/2),lo])axis.append(el('span',fmt(n)));
 const dates=el('div',null,'ih-dates'),label=day(first.at)===day(last.at)?time:day;
 dates.append(el('span',label(first.at)),el('span',label(last.at)));
 frame.append(axis,surface,dates,readout);
 return frame;
}
function log(rows){
 const panel=el('section',null,'ih-log'),bar=el('div',null,'ih-head'),pager=el('div',null,'ih-pager');
 const table=el('table'),header=table.createTHead().insertRow(),body=table.createTBody();
 table.setAttribute('aria-label',tr('Reading history'));
 for(const label of ['Observed','Total','Change','Source']){
  const th=el('th',label);th.scope='col';header.append(th);
 }
 const newest=rows.slice().reverse(),size=8;
 let page=0;
 const count=el('span'),back=button('‹',()=>paint(page-1)),next=button('›',()=>paint(page+1));
 back.setAttribute('aria-label',tr('Previous page'));next.setAttribute('aria-label',tr('Next page'));
 pager.append(back,count,next);pager.hidden=rows.length<=size;
 bar.append(el('h3','Reading history'),pager);
 function paint(n){
  page=n;back.disabled=!page;next.disabled=(page+1)*size>=rows.length;
  count.textContent=(page+1)+' / '+Math.ceil(rows.length/size);
  body.replaceChildren();
  for(const r of newest.slice(page*size,(page+1)*size)){
   const row=body.insertRow(),when=el('th',day(r.at));when.scope='row';
   const instant=el('time',time(r.at));instant.dateTime=new Date(r.at).toISOString();when.append(instant);
   const delta=el('td',r.reset?'Counter decreased':sign(r.change));
   delta.dataset.trend=r.reset||r.change<0?'down':r.change>0?'up':'flat';
   const source=el('td');source.append(el('span',r.source==='Scout'?'In-game':r.source,'ih-source'));
   row.append(when,el('td',fmt(r.value)),delta,source);
  }
 }
 paint(0);panel.append(bar,table);return panel;
}
export function renderIntelHistory(root,record,metric,refresh){
 const power=metric==='total-power',now=Date.now();
 const series=intelReadings(record,metric,now).filter(r=>r.value!==null);
 const card=el('section',null,'ih-card'),head=el('div',null,'ih-head'),controls=el('div',null,'po-toggle');
 const reload=button('Refresh',refresh);reload.className='po-link';reload.prepend(recordIcon('refresh'));
 const content=el('div'),details=el('div');
 root.dataset.metric=metric;
 head.append(controls,reload);card.append(head,content);root.replaceChildren(card,details);
 const ranges=[[7,'7d'],[30,'30d'],[90,'90d'],[0,'All']];
 function render(days){
  const rows=intelWindow(series,days,now).map((row,i)=>i?row:{...row,reset:false,change:null});
  for(const [i,b] of [...controls.children].entries())b.setAttribute('aria-pressed',String(days===ranges[i][0]));
  content.replaceChildren();details.replaceChildren();
  if(!rows.length){
   const note=el('div',null,'ih-empty');
   note.append(recordIcon(power?'gamePower':'kills'),el('strong',series.length?'No readings in this period':'No readings yet'),
    el('span',series.length?'Choose a longer range.':'History starts with the first recorded total.'));
   content.append(note);return;
  }
  const last=rows.at(-1),first=rows[0],reset=rows.slice(1).some(r=>r.reset);
  const change=rows.length<2||reset?null:last.value-first.value;
  const delta=rows.slice(1).map(r=>r.change).filter(n=>n!=null);
  const stats=el('div',null,'ih-stats');
  const stat=(title,value,trend,note)=>{
   const box=el('div'),total=el('strong',value);
   if(trend)total.dataset.trend=trend>0?'up':'down';
   box.append(el('small',title),total);
   if(note)box.append(el('small',note,'ih-period'));
   stats.append(box);
  };
  const interval=(a,b)=>{
   const same=day(a)===day(b),years=new Date(a).getFullYear()!==new Date(b).getFullYear();
   return new Intl.DateTimeFormat(undefined,same?{hour:'2-digit',minute:'2-digit'}:
     {month:'short',day:'numeric',year:years?'numeric':undefined}).formatRange(a,b);
  };
  stat(power?'Latest power':'Total kills',fmt(last.value),0,day(last.at));
  stat('Net change',sign(change),change,rows.length>1?interval(first.at,last.at):null);
  const extreme=power?Math.min(0,...delta):Math.max(0,...delta);
  const idx=rows.findIndex(r=>r.change===extreme);
  stat(power?'Largest drop':'Largest gain',delta.length?sign(extreme):'—',extreme,
       extreme&&idx>0?interval(rows[idx-1].at,rows[idx].at):null);
  content.append(stats);
  if(rows.length>1)content.append(chart(rows));
  else content.append(el('p','First reading saved. A second reading will start the graph.','ih-note'));
  if(reset)content.append(el('p','Counter decreased. Net change is unavailable across this interval.','ih-note'));
  if(days&&first.at<now-days*86400000)content.append(el('p','Includes the last reading before the selected period.','ih-note'));
  details.append(log(rows));
 }
 for(const [days,label] of ranges)controls.append(button(label,()=>render(days)));
 render(0);
}

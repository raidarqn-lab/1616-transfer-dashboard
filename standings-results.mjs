import {icon} from './standings-art.mjs?v=1';
import {columnsFor,measured,movement,professions,rosterOverview} from './standings-model.mjs?v=1';

export function node(tag,text,cls){
 const el=document.createElement(tag);
 if(text!=null)el.textContent=text;
 if(cls)el.className=cls;
 return el;
}
export function literal(tag,text,cls){
 const el=node(tag,text,cls);
 el.translate=false;
 return el;
}
export function button(text,run,cls){
 const el=node('button',text,cls);el.type='button';el.onclick=run;return el;
}
const formatter=new Intl.NumberFormat();
export const number=value=>measured(value)?formatter.format(value):'—';
function trend(delta,places=false){
 const label=!measured(delta)?'—':!delta?'0':(places?(delta>0?'▲ ':'▼ '):(delta>0?'+':'−'))+number(Math.abs(delta));
 return literal('span',label,'sr-shift'+(delta>0?' sr-up':delta<0?' sr-down':''));
}
function role(r){return literal('span',r.role?'R'+r.role:'—','sr-role sr-r'+r.role);}
function career(r){
 const group=node('span',null,'sr-career'),name=professions.get(r.professionType);
 if(name)group.append(icon(r.professionType===101?'engineer':'kills'),node('span',name));
 if(measured(r.professionLevel)){
  if(!name)group.append(node('span','Level'));
  group.append(literal('b',r.professionLevel));
  if(movement(r,'professionLevel'))group.append(trend(movement(r,'professionLevel')));
 }
 if(!group.childElementCount)group.textContent='—';
 return group;
}
function taggedName(r,actions,withTag=true){
 const el=node('span',null,'sr-person');
 const go=r.rosterId?()=>actions.roster(r.rosterId):r.key?()=>actions.profile(r):null;
 const name=go?button(r.name,go,'sr-link'):literal('bdi',r.name);
 name.translate=false;name.dir='auto';
 if(withTag&&r.tag)el.append(literal('span','['+r.tag+']','sr-tag'));
 el.append(name);
 if(r.rosterId)name.append(icon('arrow'));
 return el;
}
function valueLink(r,key,actions){
 const text=number(r[key]),metric=key==='kills'?'kills':'total-power';
 if(!r.key||!measured(r[key])||!['kills','score'].includes(key)||key==='score'&&!['members','total_power','kills'].includes(actions.board))
  return literal('span',text,'sr-number');
 const link=button(text,()=>actions.profile(r,actions.board==='kills'?'kills':metric),'sr-link sr-number');
 link.translate=false;return link;
}
function position(r,board){
 return literal('span',board==='members'&&!measured(r.score)?'—':'#'+r.rank,'sr-place');
}
function rankChange(r,hasPrior){
 return hasPrior&&!r.previousRank?node('span','New','sr-shift'):trend(movement(r,'rank'),true);
}
function metric(title,value,symbol){
 const item=node('div',null,'sr-stat'),caption=node('div'),strong=literal('strong',null);
 caption.append(icon(symbol),title==='R5'?literal('span',title):node('span',title));
 strong.append(value);item.append(caption,strong);return item;
}
export function renderOverview(summary,data,actions){
 const rows=data.results;
 if(data.board==='members'){
  const {total,highest,leader}=rosterOverview(rows);
  const lead=metric('R5',leader?taggedName(leader,actions,false):'—','crown');
  summary.replaceChildren(metric('Members',number(rows.length),'members'),metric('Total Individual Power',number(total),'power'),metric('Highest HQ',number(highest),'hq'),lead);
 }else{
  const podium=rows.slice(0,3).map(r=>{
   const item=node('div',null,'sr-podium');
   const badge=literal('span',r.rank,'sr-medal');badge.prepend(icon('medal'));
   item.append(badge,taggedName(r,actions),valueLink(r,'score',actions));
   return item;
  });
  summary.replaceChildren(...podium);
 }
}
function cellContents(key,r,actions){
 switch(key){
  case 'rank':return position(r,actions.board);
  case 'name':return taggedName(r,actions);
  case 'role':return role(r);
  case 'professionLevel':return career(r);
  case 'places':return rankChange(r,actions.hasPrior);
  case 'change':return trend(movement(r));
  default:return valueLink(r,key,actions);
 }
}
function table(rows,actions){
 const {board,sort,direction}=actions,columns=columnsFor(board);
 const table=node('table'),head=table.createTHead().insertRow(),body=table.createTBody();
 for(const [key,title]of columns){
  const th=node('th');th.scope='col';th.dataset.column=key;
  const control=button(key==='rank'?'#':title,()=>actions.sortBy(key),'sr-sort-column');
  if(key==='rank')control.setAttribute('aria-label',title);
  if(key===sort){
   th.setAttribute('aria-sort',direction===1?'ascending':'descending');
   control.append(icon(direction===1?'asc':'desc'));
  }
  th.append(control);head.append(th);
 }
 for(const r of rows){
  const tr=body.insertRow();tr.className=actions.home(r)?'sr-home':'';
  for(const [key,title]of columns){
   const cell=tr.insertCell();cell.dataset.column=key;
   if(key==='kills'||key==='hq'||key==='score')cell.append(node('span',title,'sr-mobile-label'));
   cell.append(cellContents(key,r,actions));
   if((key==='role'||key==='hq')&&movement(r,key))cell.append(trend(movement(r,key)));
  }
 }
 return table;
}
function chart(rows,actions){
 // One scale per complete capture. Filtering never changes the baseline.
 const key=actions.chartKey,byPosition=actions.board==='overlord';
 const chart=node('ol',null,'sr-chart');
 const amount=r=>byPosition?actions.size+1-r.rank:r[key];
 for(const r of rows){
  const line=node('li',null,'sr-chart-line'+(actions.home(r)?' sr-home':''));
  const value=amount(r),track=node('div',null,'sr-track');
  if(measured(value)){
   const fill=node('div');
   fill.style.inlineSize=(100*value/Math.max(1,actions.max))+'%';track.append(fill);
  }else track.classList.add('sr-missing');
  track.setAttribute('aria-hidden','true');
  const who=node('div',null,'sr-chart-person');
  who.append(taggedName(r,actions));
  if(r.role)who.append(role(r));
  const end=node('div',null,'sr-chart-value');
  end.append(valueLink(r,key,actions),byPosition?rankChange(r,actions.hasPrior):trend(movement(r,key)));
  line.append(position(r,actions.board),who,track,end);chart.append(line);
 }
 return chart;
}
function visual(rows,actions){
 const list=node('ol',null,'sr-visual');
 for(const r of rows){
  const tile=node('li',null,'sr-tile'+(actions.home(r)?' sr-home':''));
  const top=node('div',null,'sr-tile-top');
  const mark=position(r,actions.board);mark.prepend(icon(r.rank<=3&&actions.board!=='members'?'medal':r.role===5?'crown':r.role?'members':'hero'));
  top.append(mark,taggedName(r,actions));if(r.role)top.append(role(r));
  const stats=node('dl');
  function add(label,value,extra){
   const pair=node('div'),dd=node('dd'),dt=node('dt',label);
   const symbol={'Individual Power':'power',Kills:'kills',HQ:'hq',Profession:'engineer','Rank change':'sort',Score:'medal','Stage ID':'hero'}[label];
   dt.prepend(icon(symbol));dd.append(value);if(extra)dd.append(extra);
   pair.append(dt,dd);stats.append(pair);
  }
  const stage=actions.board==='overlord';
  add(stage?'Stage ID':actions.board==='members'?'Individual Power':'Score',valueLink(r,'score',actions),stage?null:trend(movement(r)));
  if(actions.board==='members'){
   add('Kills',valueLink(r,'kills',actions),trend(movement(r,'kills')));
   add('HQ',number(r.hq),movement(r,'hq')?trend(movement(r,'hq')):null);
   add('Profession',career(r));
  }else add('Rank change',rankChange(r,actions.hasPrior));
  tile.append(top,stats);list.append(tile);
 }
 return list;
}
export function renderResults(root,rows,actions){
 const focus=root.querySelector('th:focus-within')?.dataset.column;
 const render={Table:table,Chart:chart,Visual:visual}[actions.mode];
 root.replaceChildren(rows.length?render(rows,actions):node('p','No results','sr-empty'));
 if(focus)root.querySelector('th[data-column="'+focus+'"] button')?.focus({preventScroll:true});
}

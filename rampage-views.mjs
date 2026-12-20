import {node as el,literal,action,icon,bar} from './hub-reports.mjs?v=1';
import {rankLabel,lineupFor,rankingInfo,scopeId,timeST,band,tierFor,itemLabel} from './rampage-model.mjs?v=1';

const locale=()=>document.documentElement.lang||'en';
export const exact=n=>n.toLocaleString(locale());
const short=n=>new Intl.NumberFormat(locale(),{notation:'compact',maximumFractionDigits:2}).format(n);
export function box(cls,...children){
 const node=el('div',null,cls);node.append(...children);return node;
}
export function button(label,run,glyph,cls='rp-action'){
 const node=action(null,run,cls);node.setAttribute('aria-label',label);
 if(glyph)node.append(icon(glyph));
 node.append(el('span',label));return node;
}
export function select(label,options,current,change){
 const field=el('select');field.setAttribute('aria-label',label);
 if(label==='History')field.className='rp-history';
 for(const [id,text,preserve] of options){
  const option=(preserve?literal:el)('option',text);
  option.value=id;field.append(option);
 }
 field.value=current;field.onchange=()=>change(field.value);
 if(label==='History'&&current)field.dir='ltr';
 return field;
}
function medal(rank){
 const place=literal('span',rank,'rp-place');if(rank<=3)place.dataset.place=rank;return place;
}
function metric(label,value,run){
 const node=run?action(null,run,'rp-metric'):box('rp-metric');
 node.append(el('span',label),literal('strong',value));return node;
}
export function schedule(data,boards,choose,active){
 const strip=el('ol',null,'rp-schedule');
 strip.setAttribute('aria-label','Boss schedule');
 const ranked=boards.filter(s=>s.boss!=null&&scopeId(s)!=='0').map(s=>({reading:s,monster:rankingInfo(s,data).boss?.monster}));
 const showCoverage=ranked.length&&ranked.every(r=>r.monster&&r.reading.period==='player');
 for(const {time,name,heroes,monster} of lineupFor(data).encounters){
  const item=el('li');
  const clock=literal('time',time+' ST');clock.dateTime=time;clock.dir='ltr';
  const recommendation=el('span',heroes);
  recommendation.title='Use these heroes';
  const matched=ranked.filter(r=>r.monster===monster).map(r=>r.reading);
  if(matched.some(s=>scopeId(s)===active))item.className='rp-current';
  const title=matched.length===1?action(name,()=>choose(scopeId(matched[0])),'rp-jump'):el('b',name);
  item.append(clock,title,recommendation);
  if(showCoverage){
   const info=el('small',null,'rp-saved');
   if(matched.length){
    const at=Math.max(...matched.map(s=>s.observed));
    info.append(el('span','Snapshot'),literal('time',timeST(at)));
   }else info.append(el('span','No saved ranking'));
   item.append(info);
  }
  strip.append(item);
 }
 return strip;
}

// A separate control for real observations. A UUID alone cannot identify a monster.
export function boardPicker(ids,active,boards,data,choose,identify){
 const {encounters}=lineupFor(data);
 const group=box('rp-boards');
 group.setAttribute('role','group');group.setAttribute('aria-label','Recorded rankings');
 const available=new Set(boards.map(scopeId));
 const scoped=boards.filter(s=>s.boss!=null&&scopeId(s)!=='0');
 const distinct=new Set(scoped.map(s=>scopeId(s)));
 const n=Math.min(distinct.size,encounters.length);
 const coverage=box('rp-coverage',el('span','Saved boss rankings'),literal('b',n+' / '+encounters.length));
 const guide=box('rp-guide',
  el('p','The schedule shows server time and recommended heroes. Select an underlined boss to see its ranking.'),
  el('p','Schedule estimates use the first sighting. You can change an unconfirmed boss for this view. The event board covers no specific boss.'),
  el('p','Rewards use total damage across all three bosses. A single ranking shows the reward bands for reference.'));
 guide.hidden=true;
 const help=action('?',()=>{
  guide.hidden=!guide.hidden;
  help.setAttribute('aria-expanded',String(!guide.hidden));
 },'rp-guide-toggle');
 help.title='Ranking guide';
 help.setAttribute('aria-label','Ranking guide');help.setAttribute('aria-expanded','false');
 coverage.append(help);
 group.append(coverage);
 for(const id of ids){
  const reading=boards.find(s=>scopeId(s)===id);
  const {label,source}=rankingInfo(reading??(id==='event'?{}:{boss:id,period:boards[0]?.period}),data);
  const control=action(null,()=>{if(id!==active)choose(id);},'rp-board');
  control.append(el('span',label));
  if(source)control.append(el('small',source,'rp-origin'));
  if(reading&&source!==undefined&&boards.some(s=>s!==reading&&rankingInfo(s,data).label===label)){
   control.append(literal('small',timeST(reading.observed)));
  }
  control.dataset.board=id;
  control.setAttribute('aria-pressed',String(id===active));
  if(reading&&id!=='event')control.title=timeST(reading.observed);
  if(!available.has(id)){
   control.disabled=true;
   control.append(el('small','No snapshot'));
  }
  group.append(control);
 }
 const selected=boards.find(s=>scopeId(s)===active);
 if(selected&&rankingInfo(selected,data).editable){
  const options=[['','Automatic'],...encounters.map(b=>['m'+b.monster,b.name+' · '+b.heroes])];
  const manual=data.bossLabels?.get(active);
  const field=select('Boss type',options,manual?'m'+manual:'',v=>identify(active,Number(v.slice(1))));
  field.className='rp-identify';
  const label=el('label',null,'rp-identity');
  label.append(el('span','Boss type'),field);
  // Keep the correction available in the guide when the schedule is unambiguous.
  if(rankingInfo(selected,data).source==='Estimated from schedule')guide.children[1].append(label);
  else group.append(label);
 }
 group.append(guide);
 return group;
}
export function mast(data,player,team,change,filter,boards,choose,active){
 const lineup=lineupFor(data);
 const title=el('h2','Rampage Bosses'),eyebrow=box('report-label',icon('alliance'),literal('span','PvE · 1616'),el('span',lineup.label,'rp-season'));
 const copy=box('rp-copy',eyebrow,title);
 const art=el('img',null,'rp-art');art.alt='';art.src=lineup.key==='plague'?
  new URL('./event-art/rampage-plague.webp',import.meta.url):new URL('./event-art/rampage-onis.webp',import.meta.url);
 const masthead=box('rp-mast',copy,box('rp-scene',art));
 const home=team?.rows.find(row=>row.tag==='NvSP');
 if(home||player){
  const metrics=box('rp-metrics');
  if(home){
   const damage=metric('Alliance damage',short(home.score),()=>change('alliance'));
   damage.title=exact(home.score)+' · '+timeST(team.observed);
   metrics.append(metric('NvSP rank','#'+home.rank,()=>change('alliance')),damage);
  }
  if(player){
   const count=player.rows.filter(row=>row.tag==='NvSP').length;
   metrics.append(metric('NvSP players',count+' / '+player.rows.length,count?()=>filter('NvSP'):null));
  }
  masthead.append(metrics);
 }else copy.append(el('p','Damage Ranking'));
 masthead.append(schedule(data,boards,choose,active));
 return masthead;
}
export function message(text,retry){
 const panel=box('report-card rp-note',icon('medal'),el('p',text));
 if(retry)panel.append(button('Retry',retry,'reset'));
 return panel;
}
export function allianceTag(value,run){
 const tag=run?action(value,run,'rp-tag'):literal('span',value,'rp-tag');
 tag.translate=false;tag.dir='auto';tag.dataset.alliance=value;
 return tag;
}
function person(row,{openPlayer,filter,playerTags,player}){
 const name=row.key&&player&&openPlayer?action(row.name,()=>openPlayer({key:row.key,name:row.name}),'rp-link'):literal('bdi',row.name);
 name.translate=false;name.dir='auto';
 const item=box('rp-person',name);
 if(row.tag){
  const tag=allianceTag(row.tag,playerTags.has(row.tag)?()=>filter(row.tag):null);
  if(row.allianceName)tag.title=row.allianceName;
  item.append(tag);
 }
 return item;
}
function cell(node,cls){
 const td=el('td',null,cls);
 td.append(node);return td;
}
function rewardLink(row,config){
 const tier=tierFor(config.tiers,row.rank);
 if(!tier)return literal('span','—');
 const link=button(band(tier),()=>config.showTier(tier),'medal','rp-band');link.translate=false;
 return link;
}
// The ranking and the disclosure have independent layouts. The same fields
// flow into a narrow card or a row spanning the entire leaderboard.
function facts(row,config){
 const panel=box('rp-facts'),stats=el('dl',null,'rp-stats'),ids=el('dl',null,'rp-ids');
 function field(list,label,value,cls=''){
  if(value==null||value==='')return;
  const dd=el('dd');
  dd.append(value instanceof Node?value:literal('bdi',value));
  list.append(box(cls,el('dt',label),dd));
 }
 if(config.player){
  field(stats,'Power',row.power==null?null:exact(row.power));
  const role=({101:'Engineer',102:'War Leader'})[row.careerType];
  field(stats,'Profession',role&&el('span',role));
  field(stats,'Level',row.careerLevel);
  field(stats,'Alliance',row.allianceName);
  if(config.tiers.length)field(stats,'Rank band',rewardLink(row,config),'rp-extra-band');
  field(ids,'Player ID',row.uid);
  field(ids,'Alliance ID',row.allianceId);
 }else field(ids,'Alliance ID',row.uid);
 if(stats.childElementCount)panel.append(stats);
 if(ids.childElementCount)panel.append(ids);
 return panel;
}
function cardDetails(row,config){
 const detail=el('details',null,'rp-details'),summary=el('summary');
 summary.append(el('span','Details'),icon('down'));
 detail.append(summary,facts(row,config));
 return detail;
}
function table(rows,config){
 const t=el('table',null,'rp-table');t.setAttribute('aria-label','Damage Ranking');
 const head=t.createTHead().insertRow(),body=t.createTBody();
 const rewards=config.player&&config.tiers.length;
 const columns=[['Rank',''],[config.player?'Player':'Alliance',''],['Damage','rp-end'],...(rewards?[['Rank band','rp-wide']]:[]),['Details','rp-more']];
 for(const [text,cls] of columns){
  const th=text==='Rank'?literal('th',rankLabel()):el('th',text,cls);
  th.scope='col';head.append(th);
 }
 for(const row of rows){
  const tr=body.insertRow();if(row.tag==='NvSP')tr.className='rp-home';
  const id=cell(person(row,config));
  id.id='rp-name-'+row.rank;
  const dmg=cell(box('rp-amount',literal('strong',exact(row.score)),bar(row.score,config.max)),'rp-end');
  tr.append(cell(medal(row.rank)),id,dmg);
  if(rewards)tr.append(cell(rewardLink(row,config),'rp-wide'));
  let detail;
  const expand=button('Details',()=>{
   if(detail){
    detail.remove();detail=null;
    expand.removeAttribute('aria-controls');
   }else{
    detail=el('tr',null,'rp-detail-row');detail.id='rp-details-'+row.rank;
    const td=cell(facts(row,config));td.colSpan=columns.length;
    detail.append(td);tr.after(detail);
    expand.setAttribute('aria-controls',detail.id);
   }
   tr.classList.toggle('rp-expanded',Boolean(detail));
   expand.setAttribute('aria-expanded',String(Boolean(detail)));
  },'down','rp-expand');
  expand.setAttribute('aria-describedby',id.id);
  expand.setAttribute('aria-expanded','false');
  tr.append(cell(expand,'rp-more'));
 }
 return t;
}
function chart(rows,config){
 const list=el('ol',null,'rp-chart');
 for(const row of rows){
  const line=el('li');
  if(row.tag==='NvSP')line.className='rp-home';
  line.append(medal(row.rank),person(row,config),bar(row.score,config.max),literal('strong',exact(row.score)));list.append(line);
 }
 return list;
}
function cards(rows,config){
 const list=box('rp-grid');
 for(const row of rows){
  const tile=el('article',null,'rp-tile');
  const ratio=config.max>0?100*row.score/config.max:0;
  if(row.tag==='NvSP')tile.classList.add('rp-home');
  const ring=box('rp-ring',medal(row.rank));ring.style.setProperty('--rp-ratio',ratio+'%');
  tile.append(ring,person(row,config),literal('strong',exact(row.score)),box('rp-fraction',literal('b',ratio.toFixed(1)+'%'),el('span','of leading damage')),cardDetails(row,config));
  list.append(tile);
 }
 return list;
}
export function leaderboard(rows,config){
 return ({table,chart,cards})[config.mode](rows,config);
}
export function rewardsPanel(tiers,chosen,showPlayers,hasPlayer){
 const list=box('rp-prizes');
 for(const tier of tiers){
  const badge=box('rp-tier',icon('medal'),literal('b',band(tier)));
  const prizes=box('rp-items');
  for(const item of tier.items){
   const label=itemLabel(item),qty=literal('strong','×'+exact(item.num));
   const prize=box('rp-item',box('rp-award',qty,el('span',label)));
   const art=({'7:230006':'ticket','7:520018':'ssr','7:520023':'sr','7:200221':'speed','27:7005':'ceramic'})[item.type+':'+item.id];
   if(art){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),use=document.createElementNS(svg.namespaceURI,'use');
    svg.setAttribute('aria-hidden','true');svg.setAttribute('viewBox','0 0 48 48');
    use.setAttribute('href',new URL('./event-art/rampage-prizes.svg?v=1#'+art,import.meta.url));
    svg.append(use);prize.prepend(svg);prize.dataset.art=art;
   }
   prize.title='#'+item.type+(item.id?' / '+item.id:'');prizes.append(prize);
  }
  const row=box('rp-prize',badge,prizes);
  if(chosen===tier.low)row.dataset.chosen='true';
  if(hasPlayer)row.append(button('Players',()=>showPlayers(tier),'players'));
  list.append(row);
 }
 return list;
}
export function detailPanel(data,player){
 const detail=player&&readDetail(data,player);
 if(!detail)return null;
 const list=el('details',null,'rp-podium');
 const summary=el('summary');summary.append(icon('trophy'),el('span','Boss leaders'),literal('small',timeST(detail.observed)),icon('down'));
 list.append(summary);
 for(const row of detail.rows)list.append(box('rp-leader',medal(row.rank),allianceTag(row.tag),literal('strong',exact(row.score))));
 return list;
}
function readDetail(data,player){
 return data.snapshots.find(s=>s.period==='detail'&&s.boss!=null&&s.boss===player.boss&&s.rows.length);
}

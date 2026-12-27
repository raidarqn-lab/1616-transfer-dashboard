// Same game rules and record objects as the ledger. No transport or contact lookups.
import {describeHit,el,literal,button} from './war-logs.mjs?v=17';

const categories=['Base attack','Base defense','Rally attack','Rally defense','Tile attack','Tile defense','Unknown hit'];
const numeric=new Intl.NumberFormat();
const nameSort=new Intl.Collator(undefined,{numeric:true,sensitivity:'base'});
const colLabel={hits:'Hits',wins:'Wins',losses:'Losses',unknown:'Unknown result',attack:'Attack',defend:'Defend',name:'Player'};
const resultOf=hit=>hit.kind==='unknown'?'unknown':hit.positive?'wins':'losses';
function mixOf(hit){
 const at=['base','rally','tile'].indexOf(hit.kind);
 return at<0?6:2*at+Number(hit.incoming);
}
function totals(){
 return {hits:0,wins:0,losses:0,unknown:0,attack:0,defend:0,mix:categories.map(()=>0)};
}
function add(row,hit){
 row.hits++;row[resultOf(hit)]++;row[hit.incoming?'defend':'attack']++;row.mix[mixOf(hit)]++;
}
function ranked(players,sort){
 const ordered=[...players].sort((a,b)=>(sort==='name'?0:b[sort]-a[sort])||
   (sort==='name'?0:b.hits-a.hits)||nameSort.compare(a.name,b.name));
 let rank=1;
 return ordered.map((row,i)=>{
  if(sort==='name'||i&&ordered[i-1][sort]!==row[sort])rank=i+1;
  return {...row,rank};
 });
}
export function summarizeWarReport(logs){
 const summary=totals(),groups=new Map();
 for(const log of logs){
  const hit=describeHit(log);
  const name=log.params[hit.incoming?3:1];
  const key=(hit.incoming?log.defenderKey:log.attackerKey)||null;
  // Keep unlinked names separate from linked identities (including namesakes).
  const id=key?'key:'+key:'name:'+name;
  if(!groups.has(id))groups.set(id,{...totals(),key,name,logs:[],last:log.time});
  const player=groups.get(id);
  if(log.time>player.last){player.last=log.time;player.name=name;}
  player.logs.push(log);
  add(player,hit);add(summary,hit);
 }
 return {...summary,players:ranked(groups.values(),'hits')};
}
function matches(log,col){
 const hit=describeHit(log);
 if(typeof col==='number')return mixOf(hit)===col;
 if(col==='hits')return true;
 if(col==='attack'||col==='defend')return hit.incoming===(col==='defend');
 return resultOf(hit)===col;
}
function number(value,style){
 return literal('bdi',numeric.format(value),style);
}
function action(style,run,...content){
 const b=button('',run);b.className='wr-button '+style;b.append(...content);return b;
}
function swatch(index){const m=el('i',undefined,'wr-color-'+index);m.setAttribute('aria-hidden','true');return m;}
function stack(row,denominator){
 const track=el('span',undefined,'wr-track'),bar=el('span',undefined,'wr-fill');
 track.setAttribute('aria-hidden','true');
 bar.style.width=100*row.hits/denominator+'%';
 row.mix.forEach((count,i)=>{
  if(!count)return;
  const part=swatch(i);part.style.flexGrow=count;bar.append(part);
 });
 track.append(bar);return track;
}
function linkCount(row,col,logs,showHits){
 const label=typeof col==='number'?categories[col]:colLabel[col];
 const n=typeof col==='number'?row.mix[col]:row[col];
 const b=action('wr-count wr-'+col,event=>showHits(logs.filter(l=>matches(l,col)),[row.name,label].filter(Boolean).join(' · '),event.currentTarget),
  swatch(col),el('span',label),number(n));
 b.disabled=!n;
 return b;
}
function details(player,showHits,openPlayer){
 const box=el('div',undefined,'wr-details'),buttons=el('div',undefined,'wr-links');
 const head=el('div',undefined,'wr-detail-head');
 head.append(literal('strong',player.name));
 buttons.append(action('wr-link',event=>showHits(player.logs,player.name,event.currentTarget),el('span','View hits'),number(player.hits)));
 if(player.key&&openPlayer)buttons.append(action('wr-link',()=>openPlayer({key:player.key,name:player.name,alliance:'NvSP'}),el('span','Open profile')));
 head.append(buttons);box.append(head);
 // Separate resource types without losing their shared Tile grouping.
 const groups=new Map();
 for(const log of player.logs){
  const hit=describeHit(log),index=mixOf(hit),label=hit.kind==='tile'?hit.label:categories[index];
  const id=index+'|'+label;
  if(!groups.has(id))groups.set(id,{label,index,logs:[],...totals()});
  const group=groups.get(id);group.logs.push(log);add(group,hit);
 }
 const header=el('div',undefined,'wr-breakdown wr-table-head');
 header.append(el('span','Hit type'),el('span','Hits'),el('span','Wins'),el('span','Losses'));box.append(header);
 for(const group of [...groups.values()].sort((a,b)=>a.index-b.index||b.hits-a.hits)){
  const title=el('span',undefined,'wr-type'),name=el('span');
  name.append(el('span',group.label));
  if(group.index===4||group.index===5)name.append(literal('span',' · '),el('span',group.index===4?'Attack':'Defend'));
  title.append(swatch(group.index),name);
  const line=action('wr-breakdown',event=>showHits(group.logs,[player.name,group.label,group.index===4?'Attack':group.index===5?'Defend':''].filter(Boolean).join(' · '),event.currentTarget),
   title,number(group.hits),number(group.wins),number(group.losses));
  box.append(line);
 }
 if(player.unknown)box.append(linkCount(player,'unknown',player.logs,showHits));
 return box;
}
function playerLine(player,denominator,showHits,openPlayer){
 // The disclosure owns its state across detail views and browser restores.
 const item=el('details',undefined,'wr-person'),row=el('summary',undefined,'wr-grid wr-player');
 row.append(number(player.rank,'wr-rank'),literal('bdi',player.name,'wr-name'),stack(player,denominator),
   number(player.hits,'wr-score'),number(player.wins,'wr-won'),number(player.losses,'wr-lost'),el('i',undefined,'wr-chevron'));
 item.append(row);
 item.ontoggle=()=>{
  if(item.open&&item.children.length===1)item.append(details(player,showHits,openPlayer));
 };
 return item;
}
// Release each first-view animation immediately and all pending animations on sort or exit.
function animate(root){
 if(!globalThis.IntersectionObserver||globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
 const once=new IntersectionObserver(entries=>{
  for(const {target,isIntersecting} of entries)if(isIntersecting){
   target.classList.add('wr-draw');once.unobserve(target);
  }
 });
 for(const n of root.querySelectorAll('.wr-fill,.wr-ring'))once.observe(n);
 return ()=>once.disconnect();
}
export function renderWarReport(host,logs,{openPlayer,showHits,scope,onChange}){
 const summary=summarizeWarReport(logs),report=el('section',undefined,'war-report');
 let stop;
 summary.disconnect=()=>stop?.();
 if(!summary.hits){report.append(el('p','No results'));host.replaceChildren(report);return summary;}
 const hero=el('div',undefined,'wr-overview');
 const intro=el('div',undefined,'wr-intro');
 // Keep each ISO date and the ST suffix together when the summary wraps on phones.
 if(scope){
  const caption=scope.replace(/\d{4}-\d{2}-\d{2}/g,date=>date.replaceAll('-','\u2011')).replace(' ST','\u00a0ST');
  hero.append(literal('strong',caption,'wr-scope'));
 }
 const outcome=el('div',undefined,'wr-outcome');
 const dial=action('wr-dial',event=>showHits(logs,'Hits',event.currentTarget),number(summary.hits),el('span','Hits'));
 const ring=el('i',undefined,'wr-ring');
 ring.style.setProperty('--wr-win',summary.wins/summary.hits*100+'%');
 ring.style.setProperty('--wr-known',(summary.wins+summary.losses)/summary.hits*100+'%');
 ring.setAttribute('aria-hidden','true');dial.append(ring);
 const counts=el('div',undefined,'wr-counts');
 for(const key of ['wins','losses',...(summary.unknown?['unknown']:[])])counts.append(linkCount(summary,key,logs,showHits));
 outcome.append(dial,counts);intro.append(outcome);hero.append(intro);
 const split=el('div',undefined,'wr-split');
 for(const col of ['attack','defend']){
  const lane=linkCount(summary,col,logs,showHits);
  const band=el('span',undefined,'wr-track'),fill=el('span',undefined,'wr-fill');
  fill.style.width=100*summary[col]/summary.hits+'%';band.append(fill);lane.append(band);
  split.append(lane);
 }
 hero.append(split);report.append(hero);
 const labels=el('div',undefined,'wr-legend');
 // Keep the six categories in the same order as the stacks, even for zero totals.
 categories.forEach((label,i)=>{if(i!==6||summary.mix[i])labels.append(linkCount(summary,i,logs,showHits));});
 const tools=el('div',undefined,'wr-tools'),title=el('div',undefined,'wr-title');
 title.append(el('strong','NvSP players'),number(summary.players.length));
 const select=el('select'),field=el('label'),modes=el('div',undefined,'wr-modes');
 for(const id of ['hits','wins','losses','attack','defend','name']){
  const option=el('option',colLabel[id]);option.value=id;select.append(option);
 }
 select.value='hits';field.append(el('span','Sort by'),select);
 const rows=el('div'),modeButtons=[];
 let mode='volume',first=true;
 for(const [id,label] of [['volume','Volume'],['mix','Mix']]){
  const control=action('wr-mode',()=>{if(mode!==id){mode=id;renderRows();}},el('span',label));
  modes.append(control);modeButtons.push([id,control]);
 }
 tools.append(title,modes,field);
 const header=el('div',undefined,'wr-grid wr-table-head');
 header.append(literal('span','#','wr-rank'),el('span','Player','wr-name'),el('span','Hit mix','wr-mix'),
  el('span','Hits','wr-score'),el('span','Wins','wr-won'),el('span','Losses','wr-lost'),el('i'));
 const hint=el('p',undefined,'wr-hint');
 function renderRows(){
  for(const [id,b] of modeButtons)b.setAttribute('aria-pressed',String(id===mode));
  hint.textContent=mode==='mix'?'Each bar shows one player’s mix. Select a player for the breakdown.':'Bar length shows hits. Select a player for the breakdown.';
  const players=ranked(summary.players,select.value);
  const max=summary.players[0].hits;
  rows.replaceChildren(...players.map(player=>playerLine(player,mode==='mix'?player.hits:max,showHits,openPlayer)));
  if(!first){stop?.();onChange?.(logs,scope,{players,mode,sort:select.value});}
  first=false;
 }
 select.onchange=renderRows;
 report.append(tools,hint,labels,header,rows);renderRows();host.replaceChildren(report);stop=animate(report);
 return summary;
}

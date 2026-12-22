import {dayIndex,dayLimits,vsBand,DEFAULT_MINIMUM} from './vs-daily-limits.mjs?v=1';
import {serverDay} from './member-absences-core.mjs?v=server-utc2-1';
import {saveWeekResult} from './vs-performance.mjs?v=save-award-1';
import {markMovementCell} from './vs-membership.mjs?v=3';
import {inScoreService} from './score-service.mjs?v=1';
import {rosterIdentity} from './roster-photo.mjs?v=2';
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
const score=v=>v===null||v===undefined||v===''||!Number.isFinite(Number(v))||Number(v)<0?null:Number(v);
const format=v=>v===null?'—':v.toLocaleString();
export const weekDays=week=>Array.from({length:6},(_,i)=>{const d=new Date(week+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+i);return d.toISOString().slice(0,10);});
export function playerWeekTotal(player,week){const summary=player.daily?.vs,weekly=score(summary?.weeklyTotal);if(weekly!==null)return{total:weekly,complete:true};const values=weekDays(week).map(d=>score(summary?.days?.[d])).filter(v=>v!==null);return{total:values.length?values.reduce((a,b)=>a+b,0):null,complete:values.length===6};}
// Rank the full roster before search/filtering; tied totals share competition rank.
export function weeklyPodium(players,week,{mode='win',limits,today=new Date(Date.now()-2*3600000).toISOString().slice(0,10)}={}){
 // Save and conserve recognition compares the same elapsed dates for every player. Missing
 // readings, excused days and unmet daily targets cannot earn a podium place.
 const sorted=players.map(player=>{
  if(mode!=='hold'&&mode!=='conserve')return {player,total:playerWeekTotal(player,week).total};
  const result=saveWeekResult(player,week,player.daily?.vs?.days,today,limits,mode);
  return {player,total:result?.[mode==='hold'?'excess':'total']??null};
 }).filter(p=>p.total!==null).sort((a,b)=>mode==='hold'?a.total-b.total:b.total-a.total);
 const ranks=new Map();let rank=0,previous=null;
 sorted.forEach(({player,total},index)=>{if(total!==previous)rank=index+1;if(rank<=3)ranks.set(player,rank);previous=total;});
 return ranks;
}
export function allianceWeekSummary(players,week){const totals=players.map(p=>playerWeekTotal(p,week)),known=totals.filter(p=>p.total!==null);return{count:players.length,recorded:known.length,complete:totals.filter(p=>p.complete).length,total:known.length?known.reduce((a,b)=>a+b.total,0):null,days:weekDays(week).map(date=>{const values=players.map(p=>score(p.daily?.vs?.days?.[date])).filter(v=>v!==null);return{date,recorded:values.length,total:values.length?values.reduce((a,b)=>a+b,0):null};})};}
export function applyDailyFinals(summary,finals,alliance,server){
 const days=summary.days.map(day=>{const entry=finals.find(f=>f.date===day.date&&String(f.server)===String(server)&&String(f.alliance).toLowerCase()===alliance.toLowerCase()),manual=score(entry?.score);return{...day,calculatedTotal:day.total,total:manual??day.total,final:manual!==null,revision:entry?.revision||0};});
 const hasFinals=days.some(d=>d.final),known=days.filter(d=>d.total!==null);
 return{...summary,days,hasFinals,total:hasFinals?(known.length?known.reduce((n,d)=>n+d.total,0):null):summary.total,recordedDays:known.length};
}
export function matchesScoreSearch(player,query){const q=String(query||'').trim().normalize('NFKC').toLocaleLowerCase();if(!q)return true;return[player.name,player.contactName,player.sourceUid,player.uid,player.nickname,...(player.aliases||[]),...(player.previousNames||[]),...(player.previousGameNames||[])].some(v=>String(typeof v==='object'?v?.name||'':v||'').normalize('NFKC').toLocaleLowerCase().includes(q));}
export function opponentScorePlayers(data){return(data?.members||[]).map(p=>({...p,key:p.contactKey||'',sourceUid:p.uid,alliance:data.opponent.tag,server:String(data.opponent.server),daily:p.daily||{vs:{days:{},weeklyTotal:null}}}));}

export function dailyResult(own,opponent,ownCount,opponentCount,today=new Date().toISOString().slice(0,10)){
 if(own.total===null||opponent.total===null||(!ownCount&&!own.final)||(!opponentCount&&!opponent.final))return{state:'awaiting',label:own.date>today?'Upcoming':'Awaiting Result',final:false,delta:null};
 const delta=own.total-opponent.total;
 if(delta===0)return{state:'awaiting',label:'Awaiting Result',final:false,delta:0};
 const final=!!((own.final&&opponent.final)||(own.date<today&&(own.final||own.recorded===ownCount)&&(opponent.final||opponent.recorded===opponentCount)));
 return{state:final?(delta>0?'win':'loss'):(delta>0?'leading':'trailing'),label:final?(delta>0?'WIN':'LOSS'):(delta>0?'Leading':'Trailing'),final,delta};
}
function resultIcon(state){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
 const paths={win:'M8 3h8v6a4 4 0 0 1-8 0V3Zm0 2H4v3a4 4 0 0 0 4 4m8-7h4v3a4 4 0 0 1-4 4m-4 1v7m-4 0h8',loss:'m12 3 8 4v5c0 4-4 7-8 9-4-2-8-5-8-9V7l8-4Zm-3 6 6 6m0-6-6 6',leading:'m6 15 6-6 6 6m-6-6v11M5 4h14',trailing:'m6 9 6 6 6-6m-6 6V4M5 20h14',awaiting:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4v5l3 2'};
 const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',paths[state]);svg.append(path);return svg;
}

// Count each player once. A zero is a result, not a gap. A protected
// score still counts toward the daily minimum, just like in the score grid.
export function rosterDayStats(players,day,minimum=DEFAULT_MINIMUM,maximum=null){
 let total=0,met=0,over=0,below=0,missing=0,excused=0;
 for(const player of players){
  const points=player.daily?.vs?.days?.[day];
  const status=vsBand(points,{min:minimum,max:maximum});
  if(!inScoreService(player,day,{score:points})){excused++;continue;}
  if(status==='missing'){missing++;continue;}
  total+=Number(points);
  if(status==='good')met++;else if(status==='over')over++;else below++;
 }
 const recorded=met+below+over;
 return {day,met,below,missing,excused,recorded,...(maximum==null?{}:{over}),average:recorded?total/recorded:null};
}

function rosterStats(week){
 const root=el('div'),picker=el('select'),strip=el('div'),metrics=el('div');
 root.className='vs-roster-stats';strip.className='vs-stats-strip';metrics.className='vs-stat-values';
 picker.setAttribute('aria-label','Game date');
 metrics.setAttribute('role','status');metrics.setAttribute('aria-atomic','true');
 strip.append(picker,metrics);root.append(strip);
 const dates=weekDays(week);
 let days=[],chosen='';
 function paint(){
  const row=days.find(d=>d.day===picker.value);
  if(!row)return;
  metrics.replaceChildren();
  function add(label,value,tone){
   const stat=el('div'),number=el('strong',value);
   stat.dataset.tone=tone;
   stat.append(el('span',label),number);metrics.append(stat);
   return number;
  }
  const avg=row.average;
  const compact=avg===null?'—':avg>=1e6?(avg/1e6).toLocaleString('en-US',{maximumFractionDigits:2})+'M':format(Math.round(avg));
  const number=add('Average per player',compact,'average');
  if(avg!==null)number.title=format(Math.round(avg))+' · '+row.recorded+' players';
  add(row.over==null?'Target met':'Within limits',row.met,'met');
  add('Below target',row.below,'below');
  if(row.over!=null)add('Above maximum',row.over,'over');
  add('Not recorded',row.missing,'missing');
  if(row.excused)add('Excused',row.excused,'excused');
 }
 picker.onchange=()=>{chosen=picker.value;paint();};
 function update(players,plan){
  const today=serverDay();
  days=players?.length?dates.filter(day=>day<=today).map(day=>{
   const {min,max}=dayLimits(plan?.mode,plan?.limits,dayIndex(day));
   return rosterDayStats(players,day,min,max);
  }):[];
  root.hidden=!days.length;
  if(root.hidden)return;
  const latest=days.findLast(d=>d.recorded)||days.at(-1);
  picker.replaceChildren();
  days.forEach(({day},i)=>{
   const option=el('option',['Mon','Tue','Wed','Thu','Fri','Sat'][i]+' · '+day.slice(5));
   option.value=day;picker.append(option);
  });
  picker.value=days.some(d=>d.day===chosen)?chosen:latest.day;
  paint();
 }
 return {root,update};
}


export function mountVsComparison(root,{ownPlayers,ownPanel,week,plan,query='',activeView='nvsp',onSelect,onStatus,onRosterPaint,onOpenPlayer,onOpenScore,onEditTotal,call}){
 const shell=el('section');shell.className='vs-matchup';shell.setAttribute('aria-label','Weekly alliance comparison');
 const tabs=el('div');tabs.className='vs-roster-tabs';tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Alliance roster view');
 const opponentPanel=el('div'),comparePanel=el('div');const panels={nvsp:ownPanel,opponent:opponentPanel,compare:comparePanel},buttons={};let data=null,opponents=[],selected=activeView,finals=[],finalsReady=!call,finalsError='';
 const id='vs-view-'+week+'-'+Math.random().toString(36).slice(2,8);
 for(const [view,label]of [['nvsp','NvSP'],['opponent','Opponent'],['compare','Compare']]){const b=el('button',label);b.type='button';b.id=id+'-'+view+'-tab';b.setAttribute('role','tab');b.setAttribute('aria-controls',id+'-'+view);panels[view].id=id+'-'+view;panels[view].setAttribute('role','tabpanel');panels[view].setAttribute('aria-labelledby',b.id);b.onclick=()=>select(view);b.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const keys=Object.keys(buttons),at=keys.indexOf(view),next=e.key==='Home'?0:e.key==='End'?2:(at+(e.key==='ArrowRight'?1:2))%3;select(keys[next]);buttons[keys[next]].focus();};tabs.append(b);buttons[view]=b;}
 const stats=rosterStats(week);
 shell.append(tabs,stats.root,ownPanel,opponentPanel,comparePanel);root.append(shell);
 // Keep inactive rosters out of the DOM until the tab is actually used.
 let opponentDirty=true,comparisonDirty=true,loadingFinals=false;
 function select(view){
  selected=view;
  stats.update(view==='nvsp'?ownPlayers:view==='opponent'?opponents:null,view==='nvsp'?plan:null);
  if(view==='opponent'&&opponentDirty){paintOpponent();opponentDirty=false;}
  if(view==='compare'&&comparisonDirty){
   comparisonDirty=false;
   if(call&&!finalsReady&&!loadingFinals&&!finalsError)void loadFinals();
   else paintComparison();
  }
  for(const key of Object.keys(panels)){panels[key].hidden=key!==view;buttons[key].setAttribute('aria-selected',String(key===view));buttons[key].tabIndex=key===view?0:-1;}onSelect?.(view);onStatus?.(view==='nvsp'?ownPlayers.length+' NvSP players':data?.opponent?(view==='compare'?ownPlayers.length+' NvSP players · '+opponents.length+' '+data.opponent.tag+' players':opponents.length+' '+data.opponent.tag+' players · Server '+data.opponent.server):'Set and import this week’s opponent to compare rosters.');}
 function empty(panel){panel.replaceChildren(el('p',data===null?'Loading this week’s opponent…':!data.opponent?'Set this week’s opponent above to open its roster.':'Waiting for the opponent roster.'));}
 function paintOpponent(){opponentPanel.replaceChildren();if(!data?.opponent||!opponents.length){empty(opponentPanel);return;}const ranks=weeklyPodium(opponents,week);const visible=opponents.filter(p=>matchesScoreSearch(p,query));const top=el('div');top.className='vs-roster-heading';top.append(el('strong',data.opponent.tag+' · Server '+data.opponent.server),el('span',visible.length+' of '+opponents.length+' players · Imported '+new Date(data.retrievedAt).toLocaleDateString()));opponentPanel.append(top);if(data.scoresIncluded!==true)opponentPanel.append(el('p','Opponent scores are not available yet. Roster names remain available.'));const table=el('table');table.className='r4-table roster-grid vs-opponent-grid';const head=el('thead'),tr=el('tr'),body=el('tbody'),days=weekDays(week);let order='name',descending=false;
 const fields=[['name','Player'],...days.map((d,i)=>[d,['Mon','Tue','Wed','Thu','Fri','Sat'][i]]),['total','Weekly Total']];
 const value=(p,k)=>k==='name'?p.name:k==='total'?playerWeekTotal(p,week).total:score(p.daily?.vs?.days?.[k]);
 function rows(){body.replaceChildren();const sorted=[...visible].sort((a,b)=>{const av=value(a,order),bv=value(b,order);if(av===null)return bv===null?0:1;if(bv===null)return-1;const cmp=order==='name'?String(av).localeCompare(String(bv),undefined,{numeric:true}):av-bv;return descending?-cmp:cmp;});for(const p of sorted){const row=el('tr'),name=el('td');name.append(rosterIdentity(p,{weeklyRank:ranks.get(p),onOpen:p.key?()=>onOpenPlayer?.(p):undefined}));if(!p.key)name.append(el('small','Contact link needs review'));row.append(name);for(const day of days){const n=score(p.daily?.vs?.days?.[day]),cell=el('td',format(n));cell.className=n===null?'score-missing':'';if(p.key&&onOpenScore){const edit=el('button',format(n));edit.type='button';edit.className='vs-score-cell-button';edit.setAttribute('aria-label','Edit '+p.name+' score for '+day);edit.onclick=()=>onOpenScore(p,day);cell.replaceChildren(edit);}markMovementCell(cell,p,data.opponent.tag,day);row.append(cell);}const t=playerWeekTotal(p,week),total=el('td',format(t.total));if(t.total!==null&&!t.complete)total.append(el('small','Partial'));row.append(total);body.append(row);}for(const h of tr.children)h.removeAttribute('aria-sort');tr.children[fields.findIndex(([k])=>k===order)].setAttribute('aria-sort',descending?'descending':'ascending');onRosterPaint?.();}
 for(const [key,label]of fields){const th=el('th'),button=el('button',label);button.type='button';button.className='score-sort';button.setAttribute('aria-label','Sort opponent by '+label);button.onclick=()=>{descending=order===key?!descending:key!=='name';order=key;rows();};if(days.includes(key))button.append(el('small',key.slice(5)));th.append(button);tr.append(th);}head.append(tr);table.append(head,body);const wrap=el('div');wrap.className='score-table-scroll';wrap.tabIndex=0;wrap.setAttribute('aria-label','Opponent scores; scroll horizontally for more days');wrap.append(table);opponentPanel.append(wrap);rows();if(!visible.length)opponentPanel.append(el('p','No opponent players match this search.'));}
 function paintComparison(){
  comparePanel.replaceChildren();if(!data?.opponent||!opponents.length){empty(comparePanel);return;}
  if(!finalsReady){comparePanel.append(el('p',finalsError||'Loading final daily totals…'));if(finalsError){const retry=el('button','Retry Daily Totals');retry.type='button';retry.onclick=loadFinals;comparePanel.append(retry);}return;}
  const own=applyDailyFinals(allianceWeekSummary(ownPlayers,week),finals,'NvSP','1616'),other=applyDailyFinals(allianceWeekSummary(opponents,week),finals,data.opponent.tag,data.opponent.server);
  const outcomes=own.days.map((day,i)=>dailyResult(day,other.days[i],own.count,other.count));
  const summary=el('div');summary.className='vs-matchup-summary';const title=el('div');title.append(el('h3','Weekly Matchup'),el('small','NvSP results · Final totals and recorded scores'));
  const record=el('div');record.className='vs-week-record';const wins=outcomes.filter(r=>r.state==='win').length,losses=outcomes.filter(r=>r.state==='loss').length;
  const winCount=el('span',wins+(wins===1?' Win':' Wins')),lossCount=el('span',losses+(losses===1?' Loss':' Losses'));winCount.className='vs-record-wins';lossCount.className='vs-record-losses';record.append(winCount,lossCount,el('small',(wins+losses)+' / 6 days settled'));summary.append(title,record);comparePanel.append(summary);
  const cards=el('div');cards.className='vs-compare-cards';for(const [tag,stats,side]of [['NvSP',own,'own'],[data.opponent.tag,other,'opponent']]){
   const card=el('article');card.dataset.side=side;card.append(el('small',tag+' · '+stats.count+' players'),el('strong',format(stats.total)),el('span',stats.hasFinals?'Recorded Daily Totals':'Recorded Weekly Total'),el('p',stats.hasFinals?stats.recordedDays+' / 6 days · Includes final totals':stats.recorded+' / '+stats.count+' players with scores'));cards.append(card);
  }
  comparePanel.append(cards);
  const list=el('div');list.className='vs-day-comparison';for(let i=0;i<6;i++){
   const a=own.days[i],b=other.days[i],result=outcomes[i],row=el('article'),head=el('div'),date=el('strong',['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][i]);
   row.dataset.result=result.state;row.style.setProperty('--day-index',i);head.className='vs-day-heading';date.append(el('small',new Date(a.date+'T00:00:00Z').toLocaleDateString(undefined,{month:'short',day:'numeric',timeZone:'UTC'})));
   const badge=el('span');badge.className='vs-result-badge';badge.append(resultIcon(result.state),el('b',result.label));head.append(date,badge);
   const scores=el('div');scores.className='vs-day-values';for(const [tag,value,count,server]of [['NvSP',a,own.count,'1616'],[data.opponent.tag,b,other.count,data.opponent.server]]){const side=el('div'),number=el(onEditTotal?'button':'b');if(onEditTotal){number.type='button';number.className='vs-daily-total-button';number.setAttribute('aria-label','Edit '+tag+' final total for '+value.date);number.onclick=()=>onEditTotal({date:value.date,alliance:tag,server,calculated:value.calculatedTotal});number.append(el('b',format(value.total)),el('span','Edit'));}else number.textContent=format(value.total);side.append(el('span',tag),number,el('small',value.final?'Final Total':value.recorded+' / '+count+' recorded'));if(value.final){const calculated=el('small','Players: '+format(value.calculatedTotal));calculated.className='vs-calculated-hint';side.append(calculated);}scores.append(side);}
   const bar=el('div');bar.className='vs-day-bar';bar.setAttribute('aria-hidden','true');if(a.total!==null&&b.total!==null&&a.total+b.total>0){const fill=el('span');fill.style.width=(100*a.total/(a.total+b.total))+'%';bar.append(fill);}else bar.classList.add('awaiting');
   const caption=el('small');caption.className='vs-day-caption';caption.textContent=result.final?'NvSP '+(result.delta>0?'won':'lost')+' by '+format(Math.abs(result.delta)):result.delta?'Recorded '+(result.delta>0?'lead':'gap')+': '+format(Math.abs(result.delta))+' · Provisional':a.date>new Date().toISOString().slice(0,10)?'Scores will appear here.':'Waiting for a clear result from both rosters.';
   if(result.state==='win'){const spark=el('span','✦');spark.className='vs-win-spark';spark.setAttribute('aria-hidden','true');badge.append(spark);}
   row.append(head,scores,bar,caption);list.append(row);
  }
  const note=el('p','Select a daily total to enter the final in-game score. Final totals settle the result; otherwise complete past-day rosters determine Win / Loss. Missing scores are never zero.');note.className='vs-comparison-note';
  const help=el('details');help.className='vs-score-explanation';help.append(el('summary','How weekly totals work'),el('p','When final daily totals are entered, the weekly comparison adds the known daily totals, using final totals where available. Otherwise it uses each player’s weekly screenshot or their recorded daily sum. Individual player scores stay separate from final alliance totals.'));
  comparePanel.append(list,note,help);if(query)comparePanel.prepend(el('p','Comparison uses both full rosters. Switch to a roster tab to see your player search.'));
 }

 function setOpponent(value){if(!shell.isConnected)return;data=value;opponents=opponentScorePlayers(value);buttons.nvsp.textContent='NvSP · '+ownPlayers.length;buttons.opponent.textContent=(value.opponent?.tag||'Opponent')+(value.opponent?' · '+opponents.length:'');opponentDirty=comparisonDirty=true;
  opponentPanel.replaceChildren();comparePanel.replaceChildren();
  select(selected);}
 async function loadFinals(){if(!call||loadingFinals)return;loadingFinals=true;finalsReady=false;finalsError='';paintComparison();try{const result=await call({action:'hub-content-list',kind:'vs-score-editor',operation:'week',week});if(result.error)throw Error(result.error);finals=result.finals||[];finalsReady=true;}catch(error){finalsError='Final daily totals could not be loaded. '+error.message;}loadingFinals=false;
  if(shell.isConnected&&selected==='compare')paintComparison();
  else comparisonDirty=true;
 }
 buttons.nvsp.textContent='NvSP · '+ownPlayers.length;
 function setOwnPlayers(players){
  ownPlayers=players;
  buttons.nvsp.textContent='NvSP · '+players.length;
  comparisonDirty=true;
  select(selected);
 }
 select(selected);return{setOpponent,setOwnPlayers,setPlan(next){plan=next;if(selected==='nvsp')stats.update(ownPlayers,plan);}};
}

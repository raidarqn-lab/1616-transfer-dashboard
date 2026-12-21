import {node,literal,action,icon as reportIcon,finder,bar} from './hub-reports.mjs?v=1';
import {icon} from './standings-art.mjs?v=1';
import {standingList,selectStandings} from './sleigh-standings.mjs?v=1';
import './christmas-2026.js?v=items-3';

const event=globalThis.NovaChristmas2026;
export function settlement(points){
 if(!Number.isSafeInteger(points)||points<0||points>999999999)return null;
 const row=event.levels.findLast(r=>points>=r.minimum);
 return {level:row.level,speedups:Math.ceil((points-row.minimum)/event.bonus.perPoints)};
}

export function showChristmas(root,call,openPlayer){
 root.innerHTML=`<article class="winterEvent" data-activity="99210">
  <header class="flightHeader">
   <div class="flightTitle">
    <p><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v20M3 7l18 10m0-10L3 17M9 4l3 3 3-3M9 20l3-3 3 3M4 11l4-1-1-4m10 12-1-4 4-1M7 18l1-4-4-1m16-2-4-1 1-4"/></svg><span>Seasonal Events</span></p>
    <h2>Christmas Celebration 2026</h2>
    <div class="flightMeta"><span>December 21–27</span><i aria-hidden="true"></i><span class="flightServer"><span>Server</span> <b translate="no">1616</b></span></div>
   </div><div class="flightArt" aria-hidden="true"></div>
  </header>
  <div class="flightNavigation">
   <div class="flightChoices" role="group" aria-label="Christmas Celebration 2026">
    <button type="button" data-mode="ranking" aria-pressed="true" aria-controls="flightRanking"><span>Sleigh ranking</span></button>
    <button type="button" data-mode="rewards" aria-pressed="false" aria-controls="flightRewards"><span>Rewards</span></button>
   </div>
   <div class="flightStamp"><span hidden><span>Observed</span> <time translate="no" dir="auto"></time></span>
    <button type="button" data-refresh title="Refresh" aria-label="Refresh"></button>
   </div>
  </div>
  <section id="flightRanking" aria-label="Sleigh ranking">
   <div class="flightFilter" hidden>
    <select data-alliance aria-label="Alliance"></select>
    <div class="flightSort"><select aria-label="Sort by" data-order>
     <option value="rank">Rank</option><option value="popularity">Popularity</option><option value="likes">Likes</option><option value="level">Level</option><option value="name">Player</option>
    </select><button type="button" data-direction aria-label="Reverse order" title="Reverse order"></button></div>
    <button data-clear type="button" aria-label="Reset" title="Reset"><span>Reset</span></button>
   </div>
   <div class="flightStatus" role="status"></div>
   <table class="flightList" aria-label="Sleigh ranking" hidden>
    <thead><tr><th scope="col">Rank</th><th scope="col"><span>Player</span> <span data-count translate="no" dir="ltr"></span></th>
     <th scope="col" class="flightExtra">Alliance</th><th scope="col" class="flightExtra">Level</th>
     <th scope="col" class="flightExtra">Likes</th><th scope="col">Popularity</th></tr></thead><tbody></tbody>
   </table>
  </section>
  <section id="flightRewards" aria-label="Rewards" hidden></section>
 </article>`;
 const find=s=>root.querySelector(s);
 const ranking=find('#flightRanking'),rewards=find('#flightRewards'),stamp=find('.flightStamp');
 const filters=find('.flightFilter'),alliance=find('[data-alliance]'),sort=find('[data-order]');
 const direction=find('[data-direction]'),reset=find('[data-clear]'),refresh=find('[data-refresh]');
 const status=find('.flightStatus'),list=find('.flightList'),body=find('tbody'),count=find('[data-count]');
 const search=finder('Search by name, alliance or UID',draw);
 filters.prepend(search);
 const input=search.querySelector('input');
 input.id='flight-search';input.autocomplete='off';
 let rows=[],observed=null,generation=0,reverse=false,active=false;
 refresh.append(icon('reload'));
 reset.prepend(reportIcon('reset'));
 find('[data-mode="ranking"]').prepend(icon('medal'));
 find('[data-mode="rewards"]').prepend(giftIcon());
 function locale(){return window.NovaHubI18n?.language||'en'}
 function updateStamp(){
  const time=find('time');
  time.parentElement.hidden=!observed;
  if(!observed){time.replaceChildren();time.removeAttribute('datetime');return}
  const date=new Date(observed*1000);
  time.dateTime=date.toISOString();
  time.textContent=new Intl.DateTimeFormat(locale(),{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'Etc/GMT+2'}).format(date)+' UTC−2';
 }
 function draw(){
  if(!rows.length)return;
  const shown=selectStandings(rows,{query:input.value,alliance:alliance.value,sort:sort.value,reverse});
  const ascending=['rank','name'].includes(sort.value)!==reverse;
  direction.replaceChildren(icon(ascending?'asc':'desc'));
  reset.disabled=!(input.value||alliance.value||sort.value!=='rank'||reverse);
  const format=new Intl.NumberFormat(locale()),num=value=>value==null?'—':format.format(value);
  const record=document.createDocumentFragment();
  for(const row of shown){
   const tr=node('tr'),rank=node('td'),member=node('td'),score=node('td');
   const badge=literal('span',num(row.rank),'flightRank');
   if(row.rank<=3)badge.dataset.place=row.rank;
   rank.append(badge);
   const link=typeof row.playerId==='string'&&row.playerId?row.playerId:null;
   const name=link?action(null,()=>openPlayer({key:link,name:row.name}),'flightName'):node('strong',null,'flightName');
   const text=literal('bdi',row.name);text.dir='auto';name.append(text);
   if(link)name.append(icon('arrow'));
   const extra=node('div',null,'flightMobile');
   extra.append(literal('bdi',row.tag||'—'),node('span','Level'),literal('b',num(row.level)),node('span','Likes'),literal('b',num(row.likes)));
   member.append(name,extra);
   const tag=literal('td',row.tag||'—','flightExtra');tag.dir='auto';
   score.append(literal('strong',num(row.popularity)),bar(row.popularity,rows[0].popularity));
   tr.append(rank,member,tag,literal('td',num(row.level),'flightExtra'),literal('td',num(row.likes),'flightExtra'),score);
   record.append(tr);
  }
  body.replaceChildren(record);
  count.textContent=shown.length===rows.length?num(rows.length):num(shown.length)+' / '+num(rows.length);
  status.replaceChildren();
  if(!shown.length)status.append(node('span','No matching players'));
  list.hidden=false;
  ranking.classList.toggle('flightEmpty',!shown.length);
 }
 function clear(){
  rows=[];observed=null;updateStamp();
  body.replaceChildren();count.replaceChildren();list.hidden=true;filters.hidden=true;
  alliance.replaceChildren();status.replaceChildren();ranking.classList.remove('flightEmpty');
 }
 function message(label,tryAgain=false){
  status.replaceChildren(node('span',label));
  if(tryAgain)status.append(action('Try again',load,'flightRetry'));
 }
 async function load(){
  if(!active||refresh.disabled)return;
  const token=++generation;
  refresh.disabled=true;ranking.setAttribute('aria-busy','true');
  const tag=alliance.value;
  clear();
  message('Loading rankings…');
  try{
   const snapshot=await call({action:'hub-content-list',kind:'nvsp-sleigh'});
   if(token!==generation)return;
   if(snapshot?.allowed===false){message('You do not have access to these rankings.');return}
   rows=standingList(snapshot);
   if(!rows.length){message('Waiting for the first Server 1616 ranking from Nova Scout.',true);return}
   observed=snapshot.observed;
   updateStamp();
   const tags=[...new Set(rows.map(r=>r.tag).filter(Boolean))].sort((a,b)=>a==='NvSP'?-1:b==='NvSP'?1:a.localeCompare(b));
   const all=node('option','All alliances');all.value='';alliance.append(all);
   for(const val of tags){
    const option=literal('option',val);option.value=val;alliance.append(option);
   }
   if(tags.includes(tag))alliance.value=tag;
   filters.hidden=false;draw();
  }catch{
   if(token===generation){clear();message('Could not load the sleigh ranking.',true)}
  }finally{
   if(token===generation){refresh.disabled=false;ranking.removeAttribute('aria-busy')}
  }
 }
 alliance.onchange=draw;
 sort.onchange=()=>{reverse=false;draw()};
 direction.onclick=()=>{reverse=!reverse;draw()};
 refresh.onclick=load;
 reset.onclick=()=>{input.value='';alliance.value='';sort.value='rank';reverse=false;draw();input.focus()};
 const choices=root.querySelectorAll('[data-mode]');
 for(const button of choices)button.onclick=()=>{
  for(const other of choices)other.setAttribute('aria-pressed',String(button===other));
  const prizes=button.dataset.mode==='rewards';
  if(prizes&&!rewards.firstChild)showRewards(rewards);
  ranking.hidden=stamp.hidden=prizes;rewards.hidden=!prizes;
 };
 window.addEventListener('nova-language-change',()=>{if(active){updateStamp();draw()}});
 return {
  open(){active=true;return load()},
  close(){active=false;generation++;refresh.disabled=false;clear();ranking.removeAttribute('aria-busy')}
 };
}

function giftIcon(){
 const wrap=node('span');
 wrap.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8h18v4H3zM5 12v9h14v-9m-7-4v13M12 8C1 8 7-3 12 8c5-11 11 0 0 0Z"/></svg>';
 return wrap.firstChild;
}

function showRewards(root){
 root.innerHTML=`  <div class="sleighGrid">
   <section><h3>Sleigh level rewards</h3>
    <p>Each sleigh pays out at its own final popularity level.</p>
    ${event.table()}
    <p class="sleighBonus">${event.speedup()}<span>Every 100 points above the level threshold earns one 5-minute Universal Speedup. Round up partial hundreds.</span></p>
    <div class="sleighCalc">
     <label><span>Popularity of one sleigh</span>
      <input inputmode="numeric" type="text" maxlength="11" autocomplete="off" placeholder="10,000" dir="ltr"></label>
     <output aria-live="polite" hidden><span>Level</span> <b></b> · <span>Bonus speedups</span> <b></b></output>
    </div>
   </section>
   <section><h3 >Sleigh ranking</h3>
    <p>Rankings use total popularity across all settled sleighs. You need 2,000 points to qualify.</p>
    <p>For ties, the first commander to reach the score ranks higher.</p>
    <p>You can like each of the top three commanders once per day.</p>
    <h3>Ranking prizes</h3>
    <p>No separate prizes for placing on the sleigh leaderboard have been verified.</p>
    <h3>Event chests</h3>
    <p>When a sleigh levels up, commanders in the same Warzone can collect Popularity Level Chests nearby.</p>
    <p>Only the commander who cheers receives the Cheer Chest.</p>
   </section>
  </div>
`;
 const field=root.querySelector('input'),result=root.querySelector('output');
 const [level,bonus]=result.querySelectorAll('b');
 field.oninput=()=>{
  const value=field.value.trim();
  const payout=/^(?:\d{1,9}|\d{1,3}(?:,\d{3}){1,2})$/.test(value)?settlement(Number(value.replaceAll(',',''))):null;
  field.setAttribute('aria-invalid',String(Boolean(value&&!payout)));
  result.hidden=!payout;
  if(payout){level.textContent=payout.level;bonus.textContent=payout.speedups.toLocaleString(window.NovaHubI18n?.language);}
  for(const row of root.querySelectorAll('tr')){
   [...row.cells].forEach((cell,i)=>cell.classList.toggle('sleighSelected',i===payout?.level));
  }
 };
}

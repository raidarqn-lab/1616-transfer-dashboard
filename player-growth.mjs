import {loadR3Plus} from './r3-plus.mjs?v=r3-pill-20261206';
import {loadCurrentRoster} from './hub-roster-data.mjs?v=batch-1';
import {currentMembers,knownMemberNames,previousMemberNames,memberIdentity} from './alliance-members.mjs?v=response-1';
import {createPassportReader} from './coupon-data.mjs?v=1';
import {createReadCache} from './hub-read-cache.mjs?v=1';
import {playerGrowth,summarizeGrowth,sortGrowth,growthRank} from './player-growth-core.mjs?v=intel-1';
const el=(tag,text,cls)=>{const node=document.createElement(tag);if(text!=null)node.textContent=text;if(cls)node.className=cls;return node;};
const labels={reset:'Counter decreased',growing:'Growing',declining:'Decreasing',unchanged:'No change',baseline:'Needs baseline',missing:'Not reported',error:'Unavailable',loading:'Loading…'};
const compact=new Intl.NumberFormat(undefined,{maximumFractionDigits:1,notation:'compact'});
const regular=new Intl.NumberFormat(undefined,{maximumFractionDigits:1});
const fmt=value=>value==null?'—':(Math.abs(value)>=1e6?compact:regular).format(value);
const signed=value=>value==null?'—':(value>0?'+':'')+fmt(value);
const date=value=>value?new Date(value).toLocaleDateString(): '—';
// All three metrics use the same history response. Share only their inputs,
// with one short-lived reader per authorized Hub instance.
const readers=new WeakMap();
function growthReader(call){
 if(!readers.has(call)){
  const ranks=createReadCache();
  const histories=createPassportReader(async key=>{
   const data=await call({action:'hub-squad-history',playerKey:key});
   if(!data||data.error||!Array.isArray(data.history))throw Error();
   const fields=row=>row&&({squads:row.squads,kills:row.kills,updatedAt:row.updatedAt});
   return {
    current:fields(data.current),
    history:data.history.map(row=>({savedAt:row.savedAt,data:fields(row.data)})),
    scoutStats:{kills:data.scoutStats?.kills,powerHistory:data.scoutStats?.powerHistory}
   };
  });
  readers.set(call,{ranks,histories});
 }
 return readers.get(call);
}
export function setupPlayerGrowth({call,openPlayer,root,mode='squads'}){
 const power=mode==='total-power',intel=power||mode==='kills';
 const heading=power?'Total Individual Power':mode==='kills'?'Kills':'Squads';
 root.classList.add('player-growth');
 root.dataset.metric=mode;
 const header=el('header',null,'growth-header'),title=el('div');title.append(el('p','NOVA SAPPHIRE · PLAYER INTEL'),el('h1',heading),el('p',power?'Choose a player to see when power dropped or recovered.':intel?'Choose a player to compare kill totals with earlier Passport reports.':'Growth from saved Player Passport history.'));
 const refresh=el('button','Refresh');refresh.type='button';header.append(title,refresh);root.append(header);
 const toolbar=el('div',null,'growth-toolbar');root.append(toolbar);
 const search=el('input');search.type='search';search.placeholder='Name, nickname or previous name';search.setAttribute('aria-label','Search players');toolbar.append(search);
 function select(label,options,value){const wrap=el('label',label),input=el('select');for(const [key,text]of options){const o=el('option',text);o.value=key;input.append(o);}input.value=value;wrap.append(input);toolbar.append(wrap);return input;}
 const metric=select('Metric',intel?[[mode,heading]]:[['squads','Total squad power'],['s1','Squad 1'],['s2','Squad 2'],['s3','Squad 3'],['s4','Squad 4']],mode);
 if(intel)metric.parentElement.hidden=true;
 const period=select('Compare',[[0,'All recorded history'],[7,'Last 7 days'],[30,'Last 30 days'],[90,'Last 90 days']],'0');
 const rank=select('Member Rank',[['','All member ranks'],...['R5','R4','R3+','R3','R2','R1'].map(x=>[x,x])],'');
 const state=select('Show',[['','All Players'],...Object.entries(labels).filter(([key])=>key!=='loading'&&(key!=='reset'||mode==='kills'))],'');
 const sort=select('Sort by',[['delta',power?'Largest gain':'Growth: most first'],['least',power?'Largest drop':'Growth: least first'],['percent','Growth %'],['current','Current value'],['name','Player name'],['rank','Member Rank']],power?'least':'delta');
 const group=select('Group by',[['','No grouping'],['rank','Member Rank'],['state','Growth status']],'');
 const summary=el('div',null,'growth-summary'),status=el('p',null,'growth-status'),results=el('div',null,'growth-results');status.setAttribute('role','status');root.append(summary,status,results);
 root.append(el('p',intel?'Comparisons require two dated readings. Missing values stay blank.':'Only players with two dated reports are compared. Missing values are not zero. Dates show the actual comparison interval; a decrease can reflect a correction or changed squad setup.','growth-note'));
 let source;
 let records=[],loading=false,loadedAt=0,request=0;
 function rows(){const query=search.value.trim().normalize('NFKC').toLocaleLowerCase();return records.map(item=>playerGrowth(item.member,item.record,{metric:metric.value,days:Number(period.value),status:item.status})).filter(row=>{
  const p=row.member;return (!rank.value||growthRank(p)===rank.value)&&(!state.value||row.state===state.value)&&(!query||[p.name,p.sourceUid,...knownMemberNames(p),...previousMemberNames(p)].some(x=>String(x||'').normalize('NFKC').toLocaleLowerCase().includes(query)));
 });}
 function paint(){
  const filtered=rows(),data=summarizeGrowth(filtered);summary.replaceChildren();
  const best=power&&!(data.most?.delta>0)?null:data.most;
  const worst=power&&!(data.least?.delta<0)?null:data.least;
  const cards=[['Compared players',data.comparable,filtered.length+' players selected'],
   [power?'Net change':'Total growth',signed(data.delta),'Compared players only'],
   [power?'Largest gain':'Most growth',best?.member.name||'—',signed(best?.delta)],
   [power?'Largest drop':'Least growth',worst?.member.name||'—',signed(worst?.delta)]];
  for(const [i,[label,value,note]] of cards.entries()){
   const card=el('article'),strong=el('strong',String(value));
   if(i>=2)strong.translate=false;
   card.append(el('span',label),strong,el('small',note));summary.append(card);
  }
  const ordered=sortGrowth(filtered,sort.value==='least'?'delta':sort.value,sort.value==='least'||sort.value==='name'?'asc':'desc');
  const groups=new Map();for(const row of ordered){const key=group.value==='rank'?growthRank(row.member)||'Member Rank not recorded':group.value==='state'?labels[row.state]:'';if(!groups.has(key))groups.set(key,[]);groups.get(key).push(row);}results.replaceChildren();
  for(const [name,items]of groups){const section=el('section');if(name)section.append(el('h2',name));const wrap=el('div',null,'growth-table-wrap'),table=el('table');table.setAttribute('aria-label',power?'Total Individual Power':mode==='kills'?'Kill growth':'Squad growth');wrap.tabIndex=0;wrap.setAttribute('aria-label',power?'Total Individual Power':mode==='kills'?'Kill growth':'Squad growth');const head=el('thead'),tr=el('tr');for(const label of (intel?['Player','Current value','Previous value','Change','Growth %','Compared dates','Source','Status']:['Player','Current value','Previous value','Change','Growth %','Growth per day','Compared dates','Status'])){const th=el('th',label);th.scope='col';tr.append(th);}head.append(tr);const body=el('tbody');
   for(const row of items){const tr=el('tr'),identity=el('td'),button=el('button');button.type='button';button.className='growth-player';button.append(memberIdentity(row.member.name,{key:row.member.key,profileGender:row.member.profileGender,avatarUrl:row.member.avatarUrl,subtitle:growthRank(row.member)||'Member Rank not recorded'}));button.onclick=()=>openPlayer?.(row.member);identity.append(button);tr.append(identity);
    const values=[fmt(row.current),fmt(row.before),signed(row.delta),row.percent==null?'—':signed(row.percent)+'%'];
    if(!intel)values.push(signed(row.perDay));
    values.push(row.from?date(row.from)+' – '+date(row.to):date(row.to));
    if(intel)values.push(row.source==='Scout'?'In-game':row.source||'—');
    values.push(labels[row.state]);
    for(const [index,value] of values.entries()){
     const td=el('td',value);
     const precise=[row.current,row.before,row.delta][index];
     if(intel&&precise!=null)td.title=precise.toLocaleString();
     tr.append(td);
    }
    tr.children[3].dataset.trend=row.delta>0?'up':row.delta<0?'down':'flat';body.append(tr);
   }table.append(head,body);wrap.append(table);section.append(wrap);results.append(section);
  }
  if(!ordered.length)results.append(el('p',loading?'Loading player records…':'No players match these filters.'));
 }
 function stop(){
  ++request;loading=false;refresh.disabled=false;root.removeAttribute('aria-busy');
 }
 async function load(force=false){
  if(loading||root.hidden)return;
  if(force)readers.delete(call);
  const reader=growthReader(call);
  if(source===reader&&loadedAt&&Date.now()-loadedAt<30000)return;
  source=reader;loadedAt=0;loading=true;refresh.disabled=true;root.setAttribute('aria-busy','true');
  const version=++request;
  const current=()=>version===request&&!root.hidden;
  status.textContent='Loading the current NvSP roster…';
  try{
   const [roster,designations]=await Promise.all([
    loadCurrentRoster(call,{force}),reader.ranks.load('ranks',()=>loadR3Plus(call))
   ]);
   if(!current())return;
   const plus=new Map(designations.map(p=>[String(p.key),p.r3Plus===true]));
   records=currentMembers(roster).map(p=>({
    member:{...p,r3Plus:plus.get(String(p.key))===true},record:null,status:'loading'
   }));
   paint();
   let index=0,completed=0,lastPaint=performance.now();
   // Only start work for visible sections. On a quick switch, the next view
   // can join the four active reads without waiting behind an entire roster.
   async function worker(){
    while(current()&&index<records.length){
     const item=records[index++];
     try{item.record=await reader.histories.read(item.member.key);item.status='ready';}
     catch{item.status='error';}
     if(!current())return;
     completed++;
     if(completed%8===0&&performance.now()-lastPaint>200){
      status.textContent=completed+' / '+records.length;paint();lastPaint=performance.now();
     }
    }
   }
   await Promise.all(Array.from({length:Math.min(4,records.length)},worker));
   if(!current())return;
   const errors=records.some(r=>r.status==='error');
   if(!errors)loadedAt=Date.now();
   status.textContent=errors?'Some player reports could not be loaded. Refresh to retry.':'Updated '+new Date(loadedAt).toLocaleTimeString();
  }catch(error){if(current())status.textContent=error.message;}
  finally{if(version===request){stop();if(!root.hidden)paint();}}
 }
 refresh.onclick=()=>load(true);for(const input of [search,metric,period,rank,state,sort,group])input.addEventListener(input===search?'input':'change',paint);
 window.addEventListener('nova-'+mode+'-open',()=>load());
 window.addEventListener('nova-'+mode+'-close',stop);
 for(const event of ['nova-passport-saved','nova-roster-imported'])window.addEventListener(event,()=>{
  if(source===readers.get(call))readers.delete(call);
  stop();loadedAt=0;
  if(!root.hidden)void load();
 });
 return {load};
}

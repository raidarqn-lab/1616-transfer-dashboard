import {loadR3Plus} from './r3-plus.mjs?v=r3-pill-20261206';
import {loadCurrentRoster} from './hub-roster-data.mjs?v=batch-1';
import {currentMembers,knownMemberNames,previousMemberNames,memberIdentity} from './alliance-members.mjs?v=response-1';
import {createPassportReader} from './coupon-data.mjs?v=1';
import {playerGrowth,summarizeGrowth,sortGrowth,growthRank} from './player-growth-core.mjs?v=intel-1';
const el=(tag,text,cls)=>{const node=document.createElement(tag);if(text!=null)node.textContent=text;if(cls)node.className=cls;return node;};
const labels={reset:'Counter decreased',growing:'Growing',declining:'Decreasing',unchanged:'No change',baseline:'Needs baseline',missing:'Not reported',error:'Unavailable',loading:'Loading…'};
const fmt=value=>value==null?'—':new Intl.NumberFormat(undefined,{maximumFractionDigits:1,notation:Math.abs(value)>=1e6?'compact':'standard'}).format(value);
const signed=value=>value==null?'—':(value>0?'+':'')+fmt(value);
const date=value=>value?new Date(value).toLocaleDateString(): '—';
export function setupPlayerGrowth({call,openPlayer,root,mode='squads'}){
 const power=mode==='total-power',intel=power||mode==='kills';
 const heading=power?'Total Individual Power':mode==='kills'?'Kills':'Squads';
 root.classList.add('player-growth');
 root.dataset.metric=mode;
 const header=el('header',null,'growth-header'),title=el('div');title.append(el('p','NOVA SAPPHIRE · PLAYER INTEL'),el('h1',heading),el('p',power?'Compare dated Scout readings. Select a player to see power drops and recoveries.':intel?'Scout readings and earlier Passport reports. Select a player to see kill history.':'Growth from saved Player Passport history.'));
 const refresh=el('button','Refresh');refresh.type='button';header.append(title,refresh);root.append(header);
 const toolbar=el('div',null,'growth-toolbar');root.append(toolbar);
 const search=el('input');search.type='search';search.placeholder='Name, nickname or previous name';search.setAttribute('aria-label','Search players');toolbar.append(search);
 function select(label,options,value){const wrap=el('label',label),input=el('select');for(const [key,text]of options){const o=el('option',text);o.value=key;input.append(o);}input.value=value;wrap.append(input);toolbar.append(wrap);return input;}
 const metric=select('Metric',intel?[[mode,heading]]:[['squads','Total squad power'],['s1','Squad 1'],['s2','Squad 2'],['s3','Squad 3'],['s4','Squad 4']],mode);
 if(intel)metric.parentElement.hidden=true;
 const period=select('Compare',[[0,'All recorded history'],[7,'Last 7 days'],[30,'Last 30 days'],[90,'Last 90 days']],'0');
 const rank=select('Rank',[['','All ranks'],...['R5','R4','R3+','R3','R2','R1'].map(x=>[x,x])],'');
 const state=select('Show',[['','All Players'],...Object.entries(labels).filter(([key])=>key!=='loading'&&(key!=='reset'||mode==='kills'))],'');
 const sort=select('Sort by',[['delta',power?'Largest gain':'Growth: most first'],['least',power?'Largest drop':'Growth: least first'],['percent','Growth %'],['current','Current value'],['name','Player name'],['rank','Rank']],power?'least':'delta');
 const group=select('Group by',[['','No grouping'],['rank','Rank'],['state','Growth status']],'');
 const summary=el('div',null,'growth-summary'),status=el('p',null,'growth-status'),results=el('div',null,'growth-results');status.setAttribute('role','status');root.append(summary,status,results);
 root.append(el('p',intel?'Comparisons require two dated readings. Missing values stay blank.':'Only players with two dated reports are compared. Missing values are not zero. Dates show the actual comparison interval; a decrease can reflect a correction or changed squad setup.','growth-note'));
 const reader=createPassportReader(key=>call({action:'hub-squad-history',playerKey:String(key)}));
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
  const groups=new Map();for(const row of ordered){const key=group.value==='rank'?growthRank(row.member)||'Rank Not Recorded':group.value==='state'?labels[row.state]:'';if(!groups.has(key))groups.set(key,[]);groups.get(key).push(row);}results.replaceChildren();
  for(const [name,items]of groups){const section=el('section');if(name)section.append(el('h2',name));const wrap=el('div',null,'growth-table-wrap'),table=el('table');table.setAttribute('aria-label',power?'Total Individual Power':mode==='kills'?'Kill growth':'Squad growth');wrap.tabIndex=0;wrap.setAttribute('aria-label',power?'Total Individual Power':mode==='kills'?'Kill growth':'Squad growth');const head=el('thead'),tr=el('tr');for(const label of (intel?['Player','Current value','Previous value','Change','Growth %','Compared dates','Source','Status']:['Player','Current value','Previous value','Change','Growth %','Growth per day','Compared dates','Status'])){const th=el('th',label);th.scope='col';tr.append(th);}head.append(tr);const body=el('tbody');
   for(const row of items){const tr=el('tr'),identity=el('td'),button=el('button');button.type='button';button.className='growth-player';button.translate=false;button.append(memberIdentity(row.member.name,{avatarUrl:row.member.avatarUrl,subtitle:growthRank(row.member)||'Rank Not Recorded'}));button.onclick=()=>openPlayer?.(row.member);identity.append(button);tr.append(identity);
    const values=[fmt(row.current),fmt(row.before),signed(row.delta),row.percent==null?'—':signed(row.percent)+'%'];
    if(!intel)values.push(signed(row.perDay));
    values.push(row.from?date(row.from)+' – '+date(row.to):date(row.to));
    if(intel)values.push(row.source||'—');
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
 async function load(force=false){
  if(loading||!force&&Date.now()-loadedAt<30000)return;loading=true;refresh.disabled=true;root.setAttribute('aria-busy','true');const version=++request;status.textContent='Loading the current NvSP roster…';
  try{const [roster,designations]=await Promise.all([loadCurrentRoster(call,{force}),loadR3Plus(call)]);const plus=new Map(designations.map(p=>[String(p.key),p.r3Plus===true]));const members=currentMembers(roster).map(p=>({...p,r3Plus:plus.get(String(p.key))===true}));records=members.map(member=>({member,record:null,status:'loading'}));paint();let completed=0;
   await Promise.allSettled(records.map(async item=>{try{item.record=await reader.read(item.member.key,{force});item.status='ready';}catch{item.status='error';}if(version!==request)return;completed++;status.textContent=completed+' / '+records.length;if(completed%8===0)paint();}));
   loadedAt=Date.now();const errors=records.filter(r=>r.status==='error').length;status.textContent=errors?'Some player reports could not be loaded. Refresh to retry.':'Updated '+new Date(loadedAt).toLocaleTimeString();
  }catch(error){status.textContent=error.message;loadedAt=0;}
  finally{loading=false;refresh.disabled=false;root.removeAttribute('aria-busy');paint();}
 }
 refresh.onclick=()=>load(true);for(const input of [search,metric,period,rank,state,sort,group])input.addEventListener(input===search?'input':'change',paint);
 window.addEventListener('nova-'+mode+'-open',()=>load());
 for(const event of ['nova-passport-saved','nova-roster-imported'])window.addEventListener(event,()=>{loadedAt=0;if(!root.hidden)load(true);});
 return {load};
}

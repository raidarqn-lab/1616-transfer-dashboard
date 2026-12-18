import test from 'node:test';
import assert from 'node:assert/strict';
import {passportFacts} from '../player-passport.mjs';
import {squadSummary} from '../roster-squads.mjs';
import {fullNumber} from '../player-record-ui.mjs';
import {squadSeries} from '../squad-history.js';
test('missing submissions preserve leadership coupons and unknown ownership',()=>{
 const f=passportFacts({prefill:{coupons:600}});assert.equal(f.coupons,600);assert.equal(f.turkey,'Not Reported');assert.equal(f.giftCount,null);assert.deepEqual(f.owned,[]);assert.equal(fullNumber(null),'—');
});
test('reported zero is not replaced by prefill or unknown',()=>{
 const f=passportFacts({prefill:{coupons:600},current:{coupons:0,planning:{hasGifts:'no'},baseCollection:{turkey:'no'}}});assert.equal(f.coupons,0);assert.equal(f.giftCount,0);assert.equal(f.turkey,'Not Owned');assert.equal(fullNumber(0),'0');
});
test('only offered gifts are counted; no willingness is not zero supply',()=>{
 assert.equal(passportFacts({current:{planning:{hasGifts:'yes',willing:false,giftCount:8}}}).giftCount,null);
 assert.equal(passportFacts({current:{planning:{hasGifts:'yes',willing:true,giftCount:8}}}).giftCount,8);
});
test('ownership is deduplicated and unknown base IDs retained',()=>{
 const f=passportFacts({current:{baseCollection:{turkey:'yes',owned:['10011','10014','10014','future']}}});assert.deepEqual(f.owned,['10011','10014','future']);
});
test('squad absence is distinguished from no submission and preserves native type',()=>{
 assert.equal(squadSummary(null,3).state,'missing');assert.equal(squadSummary({squads:[]},3).state,'unused');assert.equal(squadSummary({squads:[{type:'Tank',power:52340000}]},0).label,'52.34M');
});
test('growth retains removal and type change boundaries',()=>{
 const history=[{savedAt:'2026-12-01',data:{squads:[{type:'Tank',power:30e6}]}},{savedAt:'2026-12-02',data:{squads:[null]}},{savedAt:'2026-12-03',data:{squads:[{type:'Aircraft',power:32e6}]}}];assert.deepEqual(squadSeries(history,0).map(x=>x.squad?.type||null),['Tank',null,'Aircraft']);
});

import {buildVsWeeks,summarizeVsWeeks,filterVsWeeks} from '../player-vs-dashboard.mjs';
const vs=(date,score,period='day',extra={})=>({metric:'vs',date,score,period,...extra});
test('VS averages count real zeroes and exclude missing, invalid and unrelated activity',()=>{
 const weeks=buildVsWeeks([vs('2026-12-07',0),vs('2026-12-08','7200000'),vs('2026-12-09',null),vs('2026-12-10',''),vs('2026-12-11',-1),vs('2026-12-12',true),{...vs('2026-12-08',999999),metric:'donations'}]);
 assert.deepEqual(summarizeVsWeeks(weeks),{days:2,average:3600000,best:7200000,met:1,rate:50,weeklyAverage:null,completeWeeks:0});assert.equal(weeks[0].total,7200000);assert.equal(weeks[0].complete,false);
});
test('VS weekly totals are never double counted with daily readings',()=>{
 const data=Array.from({length:6},(_,i)=>vs('2026-12-'+String(7+i).padStart(2,'0'),7200000));
 let weeks=buildVsWeeks([...data,vs('2026-12-07',50000000,'week')]);assert.equal(weeks[0].total,50000000);assert.equal(weeks[0].totalSource,'reported');assert.equal(summarizeVsWeeks(weeks).average,7200000);assert.equal(summarizeVsWeeks(weeks).weeklyAverage,50000000);
 weeks=buildVsWeeks(data);assert.equal(weeks[0].total,43200000);assert.equal(weeks[0].complete,true);assert.equal(weeks[0].totalSource,'daily');
});
test('VS current records win duplicates; unknown daily breakdown is not inferred from a weekly total',()=>{
 const weeks=buildVsWeeks([vs('2026-12-07',0,'week'),vs('2026-12-07',100,'week'),vs('2026-11-30',3),vs('2026-11-30',9)]);
 assert.equal(weeks[0].total,0);assert.equal(weeks[0].recorded,0);assert.equal(weeks[0].complete,true);assert.equal(weeks[1].days[0].score,3);assert.equal(summarizeVsWeeks(weeks).weeklyAverage,0);
});
test('VS week grouping handles year boundaries and rejects invalid dates and Sunday daily records',()=>{
 const weeks=buildVsWeeks([vs('2027-01-01',7),vs('2026-12-28',8),vs('2027-01-03',999),vs('2026-02-30',999),vs('not-a-date',999)]);
 assert.equal(weeks.length,1);assert.equal(weeks[0].start,'2026-12-28');assert.equal(weeks[0].recorded,2);assert.equal(weeks[0].total,15);
});
test('VS range, text and completeness filters work together without changing source records',()=>{
 const activity=[vs('2026-12-07',7000000,'day',{bounty:'VSDMon-20261207'}),vs('2026-07-20',200000000,'week')];
 const before=structuredClone(activity),weeks=buildVsWeeks(activity);
 assert.equal(filterVsWeeks(weeks,{range:'4',today:'2026-12-11'}).length,1);
 assert.equal(filterVsWeeks(weeks,{query:'radar 2026-12-07',status:'below'}).length,1);
 assert.equal(filterVsWeeks(weeks,{query:'VSDMon'}).length,1);
 assert.equal(filterVsWeeks(weeks,{status:'complete'})[0].start,'2026-07-20');
 assert.equal(filterVsWeeks(weeks,{query:'no match'}).length,0);assert.deepEqual(activity,before);
});
test('VS empty history has no invented scores or percentages',()=>{
 assert.deepEqual(summarizeVsWeeks([]),{days:0,average:null,best:null,met:0,rate:null,weeklyAverage:null,completeWeeks:0});
});

import {groupPenaltyWeeks,penaltyState,preparePenaltyTab} from '../player-penalties.mjs';
test('penalty weeks start Monday across year changes, keep corrections and count only active repeats',()=>{
 const input=[{day:'2026-01-05',category:'dm'},{day:'2026-01-04',category:'dm',reversed:true},{day:'2025-12-31',category:'dm'},{day:'2026-01-05',category:'vs',automatic:true,value:0}];
 const result=groupPenaltyWeeks(input);
 assert.deepEqual(result.weeks.map(w=>[w.monday,w.active]),[['2026-01-05',2],['2025-12-29',1]]);
 assert.equal(result.total,3);assert.equal(result.repeated,1);
 assert.equal(result.weeks[0].rows.find(r=>r.category==='dm').occurrence,2);
 assert.equal(result.weeks[0].rows.find(r=>r.category==='vs').value,0);
 assert.ok(result.weeks[1].rows[0].reversed);
 assert.equal(input[0].occurrence,undefined);
});
test('quick entry prevents same day duplicates, dates in the future and accepts shields on any server day',()=>{
 const today='2026-12-12',past='2026-12-11',log=[{category:'dm',day:today}];
 assert.equal(penaltyState('shield',past,today,log),'available');
 assert.equal(penaltyState('shield',today,today,log),'available');
 assert.equal(penaltyState('dm','2026-12-13',today,log),'invalid');
 assert.equal(penaltyState('dm',today,today,log),'recorded');
 assert.equal(penaltyState('dm',past,today,log),'available');
 log[0].reversed=true;
 assert.equal(penaltyState('dm',today,today,log),'available');
});
test('private tab waits for the per-player leadership check and stays hidden on denial',async()=>{
 for(const allowed of [false,true]){
  const calls=[],button={};
  const tab=preparePenaltyTab(async req=>{calls.push(req);return {allowed};},'test');
  tab.gate(button);assert.equal(button.hidden,true);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(button.hidden,!allowed);
  assert.deepEqual(calls,[{action:'player-search',operation:'avr-history',playerKey:'test'}]);
 }
});

import {componentRows,renderRanking,componentLabel} from '../player-ranking.mjs';
test('AVR distinguishes a neutral baseline from measured Storm credit',()=>{
 assert.equal(componentLabel('storm',{parts:{recent:{stormBaseline:true}}}),'Storm · neutral baseline');
 assert.equal(componentLabel('storm',{parts:{recent:{storm:13}}}),'Canyon/Desert Storm');
});
test('weekly point changes reconcile with both scores, including missing categories and the ceiling',()=>{
 const before={recent:80,lifetime:71.1,parts:{recent:{vs:77,loyalty:3},lifetime:{vs:71.06}}};
 const now={recent:100,lifetime:69.2,parts:{recent:{vs:95,storm:6,volunteer:2},lifetime:{storm:67.22,volunteer:2}}};
 const rows=componentRows(now,before);
 assert.equal(rows.find(x=>x.key==='balance').cells[0].points,-3);
 assert.equal(rows.find(x=>x.key==='vs').cells[1].change,-71.06);
 for(const [i,field] of ['recent','lifetime'].entries()){
  assert.equal(rows.reduce((n,r)=>n+Math.round(r.cells[i].change*100),0),Math.round(100*(now[field]-before[field])));
 }
 assert.ok(componentRows(now,null).every(r=>r.cells.every(v=>v.change===null)));
});
test('weekly ranking opens the current week and lazily expands an older one',()=>{
 const prior=globalThis.document;
 class Element{
  constructor(tag){this.tag=tag;this.dataset={};this.children=[]}
  get childElementCount(){return this.children.length}
  append(...items){this.children.push(...items)}
  replaceChildren(...items){this.children=items}
  all(){return [this,...this.children.flatMap(c=>c.all())]}
 }
 try{
  globalThis.document={createElement:t=>new Element(t),documentElement:{lang:'en'}};
  const panel=new Element('section');
  const row={recent:84,lifetime:75,recentRank:2,lifetimeRank:4,loyaltyStart:'2026-12-12',loyaltyDays:3,
   parts:{recent:{vs:82,volunteer:2},lifetime:{vs:73,volunteer:2}},entries:[['2026-12-14','vs',7500000]]};
  renderRanking(panel,{today:'2026-12-15',timeline:[{...row,week:'2026-12-14',through:'2026-12-15'},
    {...row,week:'2026-12-07',through:'2026-12-13',recentRank:3}]});
  const [live,closed]=panel.all().filter(e=>e.tag==='details');
  assert.ok(live.open);assert.equal(live.children.length,2);assert.equal(closed.children.length,1);
  closed.open=true;closed.ontoggle();closed.ontoggle();assert.equal(closed.children.length,2);
  assert.ok(panel.all().some(e=>e.textContent==='Leadership service'));
  assert.ok(panel.all().some(e=>e.textContent==='↑ 1'));
 }finally{globalThis.document=prior}
});

import {setupLeadershipPenalties} from '../leadership-penalties.mjs';
test('both quick-entry views show all 12 reasons on arrival and after player and date changes',async()=>{
 const previous={document:globalThis.document,window:globalThis.window};
 class Element{
  constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.validity={valid:true};this.isConnected=false;}
  append(...nodes){for(const n of nodes)n.isConnected=true;this.children.push(...nodes);}
  replaceChildren(...nodes){this.children=[];this.append(...nodes);}
  setAttribute(){}
  all(){return [this,...this.children.flatMap(n=>n.all())];}
  querySelectorAll(cls){return this.all().filter(n=>n.className===cls.slice(1));}
 }
 try{
  const profile=new Element('section'),desk=new Element('section');
  profile.isConnected=desk.isConnected=true;
  globalThis.window=new EventTarget();
  globalThis.document={createElement:t=>new Element(t),createElementNS:(_,t)=>new Element(t),documentElement:{lang:'en'},
   querySelector:s=>s.includes('data-section')?desk:null};
  const call=async()=>({allowed:true,today:'2026-12-12',players:[{key:'1',name:'A'}],entries:[]});
  setupLeadershipPenalties({call});
  window.dispatchEvent(new Event('nova-penalties-open'));
  await preparePenaltyTab(call,'1').mount(profile);
  const check=(root,cls)=>{
   const [grid]=root.querySelectorAll(cls);
   const visible=grid.children.filter(n=>!n.hidden);
   assert.equal(visible.length,12);
   assert.equal(new Set(visible.map(n=>n.title)).size,12);
   assert.ok(!root.all().some(n=>n.textContent==='All categories'||n.textContent==='Fewer categories'));
   return visible;
  };
  assert.ok(check(desk,'.pen-grid-tiles').every(n=>n.disabled));
  desk.querySelectorAll('.pen-matches')[0].children[0].onclick();
  for(const [root,cls] of [[desk,'.pen-grid-tiles'],[profile,'.penalty-tiles']]){
   assert.ok(check(root,cls).every(n=>!n.disabled));
   const day=root.all().find(n=>n.type==='date');
   day.value='2026-12-11';(day.oninput||day.onchange)();
   assert.ok(check(root,cls).every(n=>!n.disabled));
  }
 }finally{Object.assign(globalThis,previous);}
});

test('VS statistics retain pre-join raw results without treating them as missed days',()=>{
 const weeks=buildVsWeeks([vs('2026-12-14',0),vs('2026-12-15',0),vs('2026-12-16',7500000)],{scoreService:[{start:'2026-12-15'}]});
 assert.equal(weeks[0].below,0);
 assert.equal(weeks[0].days[0].score,0);
 assert.equal(summarizeVsWeeks(weeks).days,1);
});

test('VS uses completed Monday–Saturday weeks and recorded days through server today',()=>{
 const weeks=buildVsWeeks([vs('2026-12-07',45000000,'week'),vs('2026-12-14',51000000,'week'),
  vs('2026-12-14',8000000),vs('2026-12-15',0),vs('2026-12-19',15000000)]);
 const stats=summarizeVsWeeks(weeks,'2026-12-15');
 assert.equal(stats.weeklyAverage,45000000);
 assert.equal(stats.average,4000000);
 assert.equal(stats.rate,50);
 assert.equal(summarizeVsWeeks(weeks,'2026-12-19').completeWeeks,1);
 assert.equal(summarizeVsWeeks(weeks,'2026-12-20').weeklyAverage,48000000);
});

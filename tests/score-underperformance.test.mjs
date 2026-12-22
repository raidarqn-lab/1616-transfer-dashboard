import test from 'node:test';
import {weekLimits} from '../vs-daily-limits.mjs';
import {awardSuggestion} from '../train-awards-plan.mjs';
import {holdOverDates} from '../train-rotation.mjs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {savedPlan,weekObservations,lifetimeObservations,rankUnderperformers} from '../score-underperformance.mjs';
import {workbook,reportData} from '../score-underperformers-export.mjs';
import {serverDay} from '../member-absences-core.mjs';
const week='2026-12-14',today='2026-12-20';
const player=(name,days=[],total=null,scoreService=[])=>({key:name,name,alliance:'NvSP',server:'1616',scoreService,
 daily:{vs:{days:Object.fromEntries(days.map((n,i)=>['2026-12-'+(14+i),n])),weeklyTotal:500},donations:{weeklyTotal:total}}});
const review=(players,mode='hold',cutoff=today)=>rankUnderperformers(weekObservations(players,{week,today:cutoff,metric:'vs',mode}));
test('Default Hold and Win use the same 7.2M floor and only Hold caps Monday through Thursday',()=>{
 const list=[player('A',[7200000,15000000,15000001,7199999,50000000,50000000,1]),player('B',[7200000,7200000,7200000,15000001])];
 const hold=review(list);
 assert.equal(hold.covered,2);
 assert.deepEqual(hold.ranked.map(r=>[r.player.name,r.recorded,r.low,r.high,r.gap]),[['A',6,1,1,2],['B',4,0,1,1]]);
 for(const mode of ['win','unset']){
  const {ranked}=review(list,mode);
  assert.deepEqual(ranked.map(r=>[r.player.name,r.low,r.high,r.gap]),[['A',1,0,1]]);
 }
 assert.throws(()=>savedPlan({error:'permission'}));
 assert.throws(()=>savedPlan({mode:'other'}));
});
test('only eligible recorded days count, including genuine zeros and excluding weekly-only totals',()=>{
 const list=[player('missing',[undefined,NaN,'',null,-4]),player('after',[7200000,7200000,7200000,0]),player('week only'),
  player('joined',[1,0,7200000],null,[{start:'2026-12-15'}]),player('zero',[0,null,1],null,[{end:'2026-12-16'}])];
 const result=review(list,'hold',serverDay(new Date('2026-12-17T01:59:00Z')));
 assert.equal(result.covered,3);assert.equal(result.ranked.length,1);
 assert.equal(result.ranked[0].player.key,'zero');assert.equal(result.ranked[0].recorded,1);
 assert.equal(result.ranked[0].gap,7200000);
});
test('ties share competition rank, above-limit points cannot offset a shortfall',()=>{
 const {ranked}=review([player('A',[7199999,15000001]),player('Z',[0]),player('B',[15000001,7199999])]);
 assert.deepEqual(ranked.map(r=>[r.player.name,r.rank,r.gap]),[['A',1,2],['B',1,2],['Z',3,7200000]]);
});
test('weekly donations use the full 35,000 target, with no penalty for partial service, absent data or future weeks',()=>{
 const players=[player('exact',[],35000),player('short',[],34999),player('zero',[],0),player('partial',[],0,[{end:today}]),player('missing')];
 const run=day=>rankUnderperformers(weekObservations(players,{week,today:day,metric:'donations'}));
 assert.equal(run('2026-12-13').covered,0);
 const {ranked,covered}=run(today);assert.equal(covered,3);
 assert.deepEqual(ranked.map(r=>[r.player.name,r.gap]),[['zero',35000],['short',1]]);
});
test('lifetime scores retain each week’s strategy, ignore weekly duplicates and opponents, and rank by rate',async()=>{
 const roster=[player('A'),player('B'),{...player('C'),alliance:'Rival'}];
 const day=(date,score)=>({date,score,metric:'vs',period:'day'});
 const reads=[];
 const rows=await lifetimeObservations(roster,{today,metric:'vs',call:async req=>{
  if(req.profileOperation){reads.push(req.week);return {mode:req.week===week?'hold':'win'};}
  assert.notEqual(req.playerKey,'C');
  return {key:req.playerKey,activity:[day(week,16000000),day(week,500),day('2026-12-07',16000000),
   {...day('2026-12-08',0),alliance:'Rival'},{...day('2026-12-09',0),server:1620},
   {...day(week,0),period:'week'},day('2026-12-21',0),day(today,0),
   ...(req.playerKey==='A'?[day('2026-12-15',7199999),day('2026-12-16',8000000),day('2026-12-17',8000000)]:[])]};
 }});
 assert.deepEqual(reads.sort(),['2026-12-07',week]);
 const ranks=plan=>rankUnderperformers(rows,{lifetime:true,plan}).ranked.map(r=>[r.player.key,r.count,r.recorded]);
 assert.deepEqual(ranks('all'),[['B',1,2],['A',2,5]]);
 assert.deepEqual(ranks('hold'),[['B',1,1],['A',2,4]]);
 assert.deepEqual(ranks('win'),[]);
});
test('lifetime donations skip the current week, daily imports, duplicate totals, and excused weeks',async()=>{
 const total=(date,score)=>({date,score,metric:'donations',period:'week'});
 const rows=await lifetimeObservations([player('A')],{today,metric:'donations',call:async()=>({
  scoreService:[{start:'2026-11-19'}],activity:[total(week,0),total('2026-12-07',34999),total('2026-12-07',0),
   {...total('2026-12-08',200),period:'day'},total('2026-11-30',35000),total('2026-11-16',0)]})});
 const {ranked}=rankUnderperformers(rows,{lifetime:true});
 assert.equal(ranked[0].recorded,2);assert.equal(ranked[0].gap,1);assert.equal(ranked[0].rate,.5);
});
test('partial or mismatched reads fail closed and navigation cancels queued history reads',async()=>{
 const players=Array.from({length:18},(_,i)=>player('A'+i));
 const load=opts=>lifetimeObservations(players,{today,metric:'vs',...opts});
 await assert.rejects(load({call:async()=>({key:'different',activity:[]})}));
 await assert.rejects(load({call:async()=>({})}));
 await assert.rejects(load({call:async req=>req.week?{error:'offline'}:{activity:[{date:week,metric:'vs',score:1,period:'day'}]}}));
 let calls=0;
 assert.equal(await load({active:()=>calls<4,call:async()=>{calls++;return {activity:[]};}}),undefined);
 assert.equal(calls,4);
});
test('export keeps filtered ranks, numeric scores, literal player text, and dated evidence',async()=>{
 const ExcelJS=createRequire(import.meta.url)('../vendor/exceljs/exceljs-4.4.0.min.js');
 const {ranked}=review([player('B',[0]),player('=SUM(A1:A2)',[16000000])]);
 const spec={rows:ranked.slice(1),metric:'vs',showHigh:true,week,plan:'hold',plans:{hold:'Hold / Save'},locale:'en',rule:'Example',tr:s=>s};
 assert.deepEqual(reportData(spec).values,[[2,'=SUM(A1:A2)',1,1,1,0,1,1000000]]);
 const book=new ExcelJS.Workbook();
 await book.xlsx.load(await workbook(ExcelJS,spec));
 const [summary,detail]=book.worksheets;
 assert.equal(summary.getCell('B5').value,'=SUM(A1:A2)');
 assert.equal(summary.getCell('E5').numFmt,'0.0%');
 assert.equal(detail.getCell('C5').value,week);assert.equal(detail.getCell('E5').value,16000000);
 assert.equal(detail.getCell('G5').value,1000000);
 assert.equal(detail.getCell('H5').value,7200000);
 assert.equal(detail.getCell('I5').value,15000000);
});

test('a saved Hold range changes Underperformers and Monday’s award, and waived caps still affect historical review',()=>{
 const limits=weekLimits(),next='2026-12-21';
 const members=[player('First',Array(6).fill(8000000)),player('Second',Array(6).fill(8500000))];
 const candidates=members.map(p=>({...p,vsDays:p.daily.vs.days}));
 const rankings=()=>rankUnderperformers(weekObservations(members,{metric:'vs',mode:'hold',limits,week,today})).ranked;
 const winner=()=>awardSuggestion(candidates,0,{week:next,mode:'hold',limits}).player?.name;
 const delays=protection=>holdOverDates('hold',week,members[1],today,protection,limits);
 assert.equal(winner(),'First');
 assert.deepEqual(rankings(),[]);
 limits.hold[0].min=8000001;
 assert.equal(winner(),'Second');
 assert.deepEqual(rankings().map(r=>[r.player.name,r.low,r.gap]),[['First',1,1]]);
 limits.hold[0].min=8000000;
 limits.hold[4].max=8500000;
 limits.hold[5].max=8500000;
 assert.equal(winner(),'First');
 assert.deepEqual(rankings(),[]);
 limits.hold[4].max--;
 assert.equal(rankings()[0].high,1);
 assert.deepEqual(delays(),[]);
 limits.hold[5].max--;
 assert.deepEqual(delays(),[],'Dec 14 scores still inform rankings but the train penalty is waived');
 assert.deepEqual(delays(new Map([['2026-12-18',{protected:true}]])),[]);
 assert.deepEqual(rankings().map(r=>[r.player.name,r.high,r.gap]),[['Second',2,2]]);
 limits.hold[4].max=null;
 assert.deepEqual(delays(),[]);
 assert.equal(rankings()[0].high,1);
});
test('an open maximum, zero floor, identical bounds and capped Win days use exact points',()=>{
 const limits=weekLimits();
 limits.win[0]={min:0,max:0};
 limits.win[1]={min:1,max:null};
 limits.win[5]={min:7000000,max:8000000};
 const entries=weekObservations([player('A',[0,50000000,7200000,null,undefined,8000001])],{metric:'vs',week,today,mode:'win',limits});
 const {hasCap,ranked}=rankUnderperformers(entries);
 assert.equal(hasCap,true);
 assert.deepEqual(ranked.map(r=>[r.recorded,r.low,r.high,r.gap]),[[4,0,1,1]]);
 assert.equal(ranked[0].misses[0].max,8000000);
 assert.throws(()=>savedPlan({mode:'hold',limits:{hold:[]}}));
});
test('lifetime compares identical scores to two distinct Hold weeks, including limits-only saves',async()=>{
 const previous='2026-12-07',current=weekLimits(),prior=weekLimits();
 current.hold[0]={min:0,max:7999999};
 prior.hold[0]={min:9000000,max:null};
 const run=async()=>rankUnderperformers(await lifetimeObservations([player('A')],{metric:'vs',today,call:async req=>
  req.week?{mode:'hold',limits:req.week===week?current:prior}:
  {activity:[previous,week].map(date=>({metric:'vs',date,score:8000000,period:'day'}))}
 }),{lifetime:true,plan:'hold'}).ranked[0];
 const first=await run();
 assert.deepEqual([first.low,first.high,first.rate,first.gap],[1,1,1,1000001]);
 current.hold[0].max=8000000;
 const second=await run();
 assert.deepEqual([second.low,second.high,second.rate,second.gap],[1,0,.5,1000000]);
 assert.equal(second.misses[0].date,previous);
 current.hold[0].max=-1;
 await assert.rejects(run(),/Invalid VS limits/);
});

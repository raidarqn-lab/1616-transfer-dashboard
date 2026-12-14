import test from 'node:test';
import assert from 'node:assert/strict';
import {vsScoreStatus,vsWeekPerformance,vsDayLabel,loadVsPerformanceHistory,previousVsWeek,recentVsHistoryWeeks} from '../vs-performance.mjs';
const player=(days={},extras={})=>({key:'p1',name:'Current name',alliance:'NvSP',daily:{vs:{days,weeklyTotal:null}},...extras});
const performance=(days,week='2026-12-07',today='2026-12-12')=>vsWeekPerformance(player(days),week,7200000,today);

test('recorded zero is low, exact minimum is good, invalid and absent scores remain missing',()=>{
 for(const n of [0,'0',7199999])assert.equal(vsScoreStatus(n),'low');
 for(const n of [7200000,'7200000',9000000])assert.equal(vsScoreStatus(n),'good');
 for(const n of [undefined,null,'','  ',NaN,Infinity,-1,false,true,[],{}])assert.equal(vsScoreStatus(n),'missing');
});
test('two low scores in one week trigger, and correcting one clears the flag',()=>{
 const days={'2026-12-07':0,'2026-12-08':7199999,'2026-12-09':7200000};
 let result=performance(days);assert.equal(result.needsRankReview,true);assert.equal(result.belowDays.length,2);assert.equal(result.recorded,3);
 days['2026-12-08']=7200000;assert.equal(performance(days).needsRankReview,false);
});
test('one low score in each of two adjacent weeks triggers',()=>{
 const result=performance({'2026-11-30':7100000,'2026-12-08':0});
 assert.equal(result.needsRankReview,true);assert.deepEqual(result.previousBelowDays,['2026-11-30']);assert.deepEqual(result.belowDays,['2026-12-08']);
});
test('two low days in the previous week still trigger, but older days alone do not',()=>{
 assert.equal(performance({'2026-11-30':0,'2026-12-01':0}).needsRankReview,true);
 const result=performance({'2026-11-23':0,'2026-11-24':0,'2026-12-07':0});
 assert.equal(result.needsRankReview,false);assert.equal(result.recentEntries.length,3);
});
test('missing days, weekly totals, Sundays and future scores never cause a flag',()=>{
 const p=player({'2026-12-06':0,'2026-12-07':null,'2026-12-08':'','2026-12-09':0,'2026-12-10':0});p.daily.vs.weeklyTotal=0;
 const result=vsWeekPerformance(p,'2026-12-07',7200000,'2026-12-08');assert.equal(result.needsRankReview,false);assert.equal(result.recorded,0);assert.deepEqual(result.recentEntries,[]);
});
test('past month uses 30 inclusive days up to today, labels exact dates, and ignores invalid dates',()=>{
 const result=performance({'2026-11-07':0,'2026-11-09':1,'2026-11-30':2,'2026-12-08':3,'2026-12-09':4,'2026-11-31':0},'2026-12-07','2026-12-08');
 assert.equal(result.recentStart,'2026-11-09');assert.deepEqual(result.recentBelowDays,['2026-11-09','2026-11-30','2026-12-08']);
 assert.equal(result.recentEntries.at(-1).label,'Tuesday - Base Expansion (12/08/2026)');
 assert.equal(result.recentEntries.at(-1).score,3);
 assert.equal(vsDayLabel('2026-12-07'),'Monday - Radar Training (12/07/2026)');
 assert.equal(vsDayLabel('2026-12-10'),'Thursday - Train Heroes (12/10/2026)');
 assert.equal(vsDayLabel('2026-12-12'),'Saturday - Enemy Buster (12/12/2026)');
});
test('week and recent-month boundaries cross months and years using UTC dates',()=>{
 assert.equal(previousVsWeek('2027-01-04'),'2026-12-28');
 const result=performance({'2026-12-29':0,'2027-01-04':0},'2027-01-04','2027-01-04');assert.equal(result.needsRankReview,true);
 assert.deepEqual(recentVsHistoryWeeks('2027-01-04'),['2026-12-07','2026-12-14','2026-12-21','2026-12-28','2027-01-04']);
 assert.equal(recentVsHistoryWeeks('2026-03-01')[0],'2026-01-26');
});
test('browsing an old week retains its reason while recent history stays anchored to today',()=>{
 const result=performance({'2026-09-28':0,'2026-09-29':1,'2026-12-08':2},'2026-09-28','2026-12-08');
 assert.equal(result.needsRankReview,true);assert.deepEqual(result.triggerDays,['2026-09-28','2026-09-29']);assert.deepEqual(result.recentBelowDays,['2026-12-08']);
});
test('history joins by stable player key, preserves current membership and totals, and never adds roster rows',async()=>{
 const input=player({'2026-12-07':0});input.daily.vs.weeklyTotal=100;
 const before=JSON.stringify(input),calls=[];
 const result=await loadVsPerformanceHistory([input],['2026-11-30','2026-11-30'],async week=>{calls.push(week);return [player({'2026-11-30':0,'2026-12-07':7200000},{name:'Old name',alliance:'Former'}),player({'2026-12-01':0},{key:'someone-else',name:input.name})];});
 assert.deepEqual(calls,['2026-11-30']);assert.equal(result.length,1);assert.equal(result[0].name,'Current name');assert.equal(result[0].alliance,'NvSP');assert.equal(result[0].daily.vs.weeklyTotal,100);assert.equal(result[0].daily.vs.days['2026-12-07'],0);assert.equal(result[0].daily.vs.days['2026-11-30'],undefined);assert.equal(result[0].vsRankHistory['2026-11-30'],0);assert.deepEqual(result[0].daily,input.daily);assert.equal(vsWeekPerformance(result[0],'2026-12-07',7200000,'2026-12-08').needsRankReview,true);assert.equal(JSON.stringify(input),before);
});
test('failed or malformed history stays an explicit error instead of counting as no low scores',async()=>{
 await assert.rejects(loadVsPerformanceHistory([player()],['2026-11-30'],async()=>{throw Error('Offline');}),/Offline/);
 await assert.rejects(loadVsPerformanceHistory([player()],['2026-11-30'],async()=>({error:'Denied'})),/could not be read/);
});

test('adding the month preserves previous-week evidence without changing the displayed weekly data',async()=>{
 const p=player({'2026-12-07':0});
 const previous=await loadVsPerformanceHistory([p],['2026-11-30'],async()=>[player({'2026-11-30':1})]);
 const recent=await loadVsPerformanceHistory(previous,['2026-11-09'],async()=>[player({'2026-11-10':2})]);
 const result=vsWeekPerformance(recent[0],'2026-12-07',7200000,'2026-12-08');
 assert.equal(result.needsRankReview,true);assert.equal(result.recentEntries.length,3);assert.deepEqual(recent[0].daily,p.daily);
});

test('excuse pre-join and midweek arrival zeros, including gaps before rejoining',()=>{
 const days={'2026-12-14':0,'2026-12-15':0,'2026-12-16':0,'2026-12-17':0,'2026-12-18':0};
 const p=player(days,{scoreService:[{start:null,end:'2026-12-14'},{start:'2026-12-16',end:null}]});
 const result=vsWeekPerformance(p,'2026-12-14',7200000,'2026-12-17');
 assert.deepEqual(result.triggerDays,['2026-12-17']);assert.equal(result.needsRankReview,false);
 assert.equal(result.recorded,1);assert.equal(vsWeekPerformance(p,'2026-12-14',7200000,'2026-12-18').needsRankReview,true);
});

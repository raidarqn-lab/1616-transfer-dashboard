import test from 'node:test';import assert from 'node:assert/strict';
import {donationAverages,donationHistory,DONATION_WEEKLY_MINIMUM,donationWeekPerformance,donationWeekDates,mergeDonationScores} from '../donations-performance.mjs';
import {scoreBatchMatches} from '../score-workspace.mjs';
const player=weeklyTotal=>({key:'one',daily:{donations:{weeklyTotal,days:{'2026-12-07':999999}}}});
test('weekly minimum is 5000 times seven and includes Sunday',()=>{assert.equal(DONATION_WEEKLY_MINIMUM,35000);assert.equal(donationWeekDates('2026-12-07').at(-1),'2026-12-13');});
test('weekly boundary, recorded zero, and missing totals stay distinct',()=>{for(const [total,status] of [[35000,'met'],[34999,'below'],[0,'below'],[null,'missing'],[undefined,'missing']])assert.equal(donationWeekPerformance(player(total),'2026-12-07').status,status);});
test('daily scores never substitute for a weekly total or create demotion flags',()=>{const result=donationWeekPerformance(player(null),'2026-12-07');assert.equal(result.total,null);assert.equal(result.recorded,false);assert.equal(result.needsRankReview,undefined);});
test('merge keeps the weekly total and VS data, without summing daily donations',()=>{const p={key:'one',daily:{vs:{days:{'2026-12-07':7200000}}}};const merged=mergeDonationScores([p],{week:'2026-12-07',today:'2026-12-11',players:[{key:'one',days:{'2026-12-07':999999},weeklyTotal:35000}]}).at(0);assert.equal(merged.daily.vs.days['2026-12-07'],7200000);assert.deepEqual(merged.daily.donations,{weeklyTotal:35000});assert.throws(()=>mergeDonationScores([p],{week:'2026-12-07',today:'2026-12-11',players:[]}));});
test('legacy daily uploads remain visible in review history',()=>{assert.ok(scoreBatchMatches({bounty:'DND-20261206'},'donations'));assert.ok(scoreBatchMatches({bounty:'DNW-20261207'},'donations'));assert.equal(scoreBatchMatches({bounty:'VSDMON-20261207'},'donations'),false);});

test('any partial membership week is excused without losing the recorded total',()=>{
 for(const total of [0,800,3050,null]){
  const p={...player(total),scoreService:[{start:'2026-12-13',end:null}]};
  const partial=donationWeekPerformance(p,'2026-12-07');
  assert.equal(partial.status,'excused');assert.equal(partial.total,total);assert.equal(partial.remaining,null);
  assert.equal(donationWeekPerformance(p,'2026-12-14').status,total===null?'missing':'below');
 }
});

test('profile compares the latest weekly donation records to the roster goal',()=>{
 const record=(date,score)=>({metric:'donations',period:'week',date,score});
 const activity=[
  record('2026-12-13',35000),record('2026-12-07',100),
  record('2026-12-14',0),record('2026-11-30',5000),record('2026-02-30',9000),
  {...record('2026-12-21',35000),metric:'vs'},{...record('2026-12-21',35000),period:'day'}
 ];
 const weeks=donationHistory({activity,scoreService:[{start:'2026-12-04'}]});
 assert.deepEqual(weeks.map(s=>[s.week,s.total,s.status,s.remaining]),[
  ['2026-12-14',0,'below',35000],['2026-12-07',35000,'met',0],['2026-11-30',5000,'excused',null]
 ]);
 assert.equal(weeks[1].record,activity[0]);
 assert.deepEqual(donationHistory({}),[]);
});

test('selected week averages count recorded zeroes and omit missing and partial service',()=>{
 const stats=[35000,42000,0,null].map(n=>donationWeekPerformance(player(n),'2026-12-14'));
 stats.push(donationWeekPerformance({...player(40000),scoreService:[{start:'2026-12-16'}]},'2026-12-14'));
 assert.equal(donationAverages(stats).count,3);
 assert.equal(donationAverages(stats).average,77000/3);
 assert.equal(donationAverages([]).average,null);
});

test('the rolling window uses four closed calendar weeks without backfilling gaps',()=>{
 const rows=[['2027-01-04',90000],['2026-12-28',35000],['2026-12-07',0],['2026-11-30',55000]]
  .map(([week,total])=>donationWeekPerformance(player(total),week));
 assert.deepEqual(donationAverages(rows,{beforeWeek:'2027-01-04'}),
  {average:30000,count:3,met:2,rate:67,recentAverage:17500,recentCount:2});
 assert.deepEqual(donationAverages(rows,{beforeWeek:'2026-11-30'}),
  {average:null,count:0,met:0,rate:null,recentAverage:null,recentCount:0});
});

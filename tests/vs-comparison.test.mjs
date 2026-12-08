import test from 'node:test';import assert from 'node:assert/strict';
import {weekDays,playerWeekTotal,allianceWeekSummary,matchesScoreSearch,opponentScorePlayers,dailyResult} from '../vs-comparison.mjs';
const week='2026-12-07',player=(days={},weeklyTotal=null)=>({daily:{vs:{days,weeklyTotal}}});
test('missing scores stay unknown; confirmed zero remains a score',()=>{assert.equal(playerWeekTotal(player(),week).total,null);assert.equal(playerWeekTotal(player({'2026-12-07':0}),week).total,0);assert.equal(allianceWeekSummary([player(),player()],week).total,null);assert.equal(allianceWeekSummary([player({'2026-12-07':0}),player()],week).recorded,1);});
test('weekly screenshots replace daily sums and incomplete sums remain partial',()=>{const p=player({'2026-12-07':8,'2026-12-08':12},100);assert.deepEqual(playerWeekTotal(p,week),{total:100,complete:true});assert.deepEqual(playerWeekTotal(player(p.daily.vs.days),week),{total:20,complete:false});const all=allianceWeekSummary([p,player({'2026-12-07':5})],week);assert.equal(all.total,105);assert.equal(all.complete,1);assert.equal(all.days[0].total,13);assert.equal(all.days[0].recorded,2);assert.equal(all.days[2].total,null);});
test('only the selected week contributes to day comparisons',()=>{assert.deepEqual(weekDays(week),['2026-12-07','2026-12-08','2026-12-09','2026-12-10','2026-12-11','2026-12-12']);assert.equal(playerWeekTotal(player({'2026-11-30':900}),week).total,null);});
test('opponent identity comes from the saved roster and searchable contact history stays linked',()=>{const data={opponent:{tag:'Ll0N',server:1605},members:[{name:'Current',uid:'123',contactKey:'key-1',contactName:'Old',previousNames:[{name:'Older'}],daily:player({'2026-12-07':7}).daily}]};const p=opponentScorePlayers(data)[0];assert.equal(p.key,'key-1');assert.equal(p.alliance,'Ll0N');assert.equal(p.server,'1605');assert.ok(matchesScoreSearch(p,'older'));assert.ok(matchesScoreSearch(p,'123'));assert.ok(!matchesScoreSearch(p,'unrelated'));});

test('daily results require complete past-day evidence, never infer a loss from missing scores',()=>{
 const day=(total,recorded=2,date='2026-12-07')=>({date,total,recorded});
 assert.equal(dailyResult(day(200),day(100),2,2,'2026-12-08').state,'win');
 assert.equal(dailyResult(day(0),day(100),2,2,'2026-12-08').state,'loss');
 assert.equal(dailyResult(day(200,1),day(100),2,2,'2026-12-08').state,'leading');
 assert.equal(dailyResult(day(100),day(200,1),2,2,'2026-12-08').state,'trailing');
 assert.equal(dailyResult(day(200),day(100),2,2,'2026-12-07').final,false);
 assert.equal(dailyResult(day(null,0),day(100),2,2,'2026-12-08').state,'awaiting');
 assert.equal(dailyResult(day(100),day(100),2,2,'2026-12-08').label,'Awaiting Result');
 assert.equal(dailyResult(day(null,0,'2026-12-12'),day(null,0,'2026-12-12'),2,2,'2026-12-08').label,'Upcoming');
});

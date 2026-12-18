import test from 'node:test';import assert from 'node:assert/strict';
import {rosterDayStats,weekDays,playerWeekTotal,allianceWeekSummary,matchesScoreSearch,opponentScorePlayers,dailyResult} from '../vs-comparison.mjs';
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

test('manual final totals override only their own week, server and alliance; reset returns to calculated totals',async()=>{
 const {applyDailyFinals}=await import('../vs-comparison.mjs');const original=allianceWeekSummary([player({'2026-12-07':10,'2026-12-08':20},300)],week);
 const finals=[{date:'2026-12-07',server:'1616',alliance:'NvSP',score:100,revision:1},{date:'2026-12-08',server:'1605',alliance:'Ll0N',score:900}];
 const patched=applyDailyFinals(original,finals,'NvSP',1616);assert.equal(patched.total,120);assert.equal(patched.days[0].total,100);assert.equal(patched.days[0].calculatedTotal,10);assert.equal(patched.days[1].total,20);assert.equal(patched.days[2].total,null);assert.equal(patched.hasFinals,true);assert.equal(original.total,300);
 const zero=applyDailyFinals(original,[{...finals[0],score:0}],'NvSP','1616');assert.equal(zero.days[0].total,0);assert.equal(zero.days[0].final,true);
 const reset=applyDailyFinals(original,[{...finals[0],score:null}],'NvSP','1616');assert.equal(reset.total,300);assert.equal(reset.hasFinals,false);
 const next=applyDailyFinals(allianceWeekSummary([], '2026-12-14'),finals,'NvSP','1616');assert.equal(next.total,null);
});
test('both declared final totals settle today without a complete player upload',()=>{
 const a={date:'2026-12-08',total:100,recorded:0,final:true},b={...a,total:200};assert.equal(dailyResult(a,b,0,0,'2026-12-08').state,'loss');
 assert.equal(dailyResult({...a,total:0},b,100,100,'2026-12-08').state,'loss');assert.equal(dailyResult(a,{...b,final:false,recorded:99},100,100,'2026-12-09').state,'trailing');
});

// The same totals drive the displayed weekly score and both alliance podiums.
test('weekly podium uses the full selected week, handles ties, and recalculates after edits',async()=>{
 const {weeklyPodium}=await import('../vs-comparison.mjs');const week='2026-12-07';
 const p=(name,days={},weeklyTotal=null)=>({name,daily:{vs:{days,weeklyTotal}}});
 const a=p('A',{'2026-12-07':80,'2026-12-08':30,'2026-11-30':9999}),b=p('B',{},100),c=p('C',{'2026-12-07':100}),d=p('D',{'2026-12-07':0}),missing=p('Unknown');
 const roster=[missing,c,d,a,b],ranks=weeklyPodium(roster,week);
 assert.equal(ranks.get(a),1);assert.equal(ranks.get(b),2);assert.equal(ranks.get(c),2);assert.equal(ranks.has(d),false);assert.equal(ranks.has(missing),false);
 assert.equal(roster.filter(x=>x.name==='C').map(x=>ranks.get(x))[0],2);
 b.daily.vs.weeklyTotal=120;const updated=weeklyPodium(roster,week);assert.equal(updated.get(b),1);assert.equal(updated.get(a),2);assert.equal(updated.get(c),3);
 assert.equal(weeklyPodium([d,missing],week).get(d),1);assert.equal(weeklyPodium([missing],week).size,0);
 assert.equal(weeklyPodium([c],week).get(c),1);assert.equal(weeklyPodium([a], '2026-12-14').size,0);
});

test('NvSP Hold podium rewards target compliance over maximum scores, opponents remain highest-score',async()=>{
 const {weeklyPodium}=await import('../vs-comparison.mjs');
 const week='2026-12-14',today='2026-12-15';
 const make=(name,a,b)=>({name,daily:{vs:{days:{[week]:a,'2026-12-15':b}}}});
 const exact=make('Exact',7200000,7200000),close=make('Close',7300000,7400000),tied=make('Tied',7400000,7300000),
 over=make('Over',14000001,7200000),low=make('Below',7100000,7200000),missing=make('Missing',7200000,null);
 const all=[over,low,missing,close,tied,exact],hold=weeklyPodium(all,week,{mode:'hold',today});
 assert.equal(hold.get(exact),1);assert.equal(hold.get(close),2);assert.equal(hold.get(tied),2);
 for(const p of [over,low,missing])assert.equal(hold.has(p),false);
 assert.equal(weeklyPodium(all,week).get(over),1);
 assert.equal(weeklyPodium(all,week,{mode:'hold',today:'2026-12-13'}).size,0);
 const friday=Object.fromEntries(weekDays(week).slice(0,5).map((d,i)=>[d,i===4?20000000:7200000]));
 const p={daily:{vs:{days:friday}}};assert.equal(weeklyPodium([p],week,{mode:'hold',today:'2026-12-18'}).get(p),1);
});

test('roster stats use the daily minimum and ignore gaps, service exceptions and weekly totals',()=>{
 const rows=[0,7199999,'7200000',18000000,null,undefined,'',-1].map(n=>player({[week]:n},50000000));
 rows.push({...player({[week]:8000000}),scoreService:[{start:'2026-12-08'}]});
 assert.deepEqual(rosterDayStats(rows,week),{day:week,recorded:4,met:2,below:2,missing:4,excused:1,average:8099999.75});
 const missing=rosterDayStats(rows,'2026-12-08');
 assert.equal(missing.average,null);
 assert.equal(missing.missing,9);
});

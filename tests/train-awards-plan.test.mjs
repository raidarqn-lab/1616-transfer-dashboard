import {test} from 'node:test';
import assert from 'node:assert/strict';
import {AWARDS_PLAN,awardSuggestion,fillPerformanceAwards} from '../train-awards-plan.mjs';
import {normalizeTrainRows} from '../train-schedule.mjs';

const player=(key,extra={})=>({key,name:key,rank:'R3',...extra});

test('the immutable seven-day Awards plan follows the agreed weekly categories',()=>{
 assert.deepEqual(AWARDS_PLAN.map(({day,award})=>[day,award]),[
  [0,'Top VS Score'],[1,'Top Donations'],[2,'Alliance Standout'],[3,'Dice Roll'],
  [4,'Alliance Standout'],[5,'R4 Rotation'],[6,'R4 Rotation']
 ]);
 assert.ok(Object.isFrozen(AWARDS_PLAN));assert.ok(AWARDS_PLAN.every(Object.isFrozen));
 assert.match(AWARDS_PLAN[0].description,/previous.week/);assert.match(AWARDS_PLAN[1].description,/previous week/);
});

test('Monday selects highest VS rather than closest to 43.2M and Tuesday top donations',()=>{
 const closest=player('close',{vs:43200001,donations:100});
 const topVs=player('top-vs',{vs:120000000,donations:50});
 const topDonations=player('top-donations',{vs:42000000,donations:500});
 const players=[closest,topVs,topDonations];
 assert.equal(awardSuggestion(players,0).player,topVs);
 assert.equal(awardSuggestion(players,1).player,topDonations);
 assert.equal(awardSuggestion([topDonations],0).player,topDonations);
 assert.equal(awardSuggestion([player('low',{vs:1})],0).player.key,'low');
});

test('a recorded zero remains eligible while null, missing, blank and invalid scores do not',()=>{
 for(const [day,metric] of [[0,'vs'],[1,'donations']]){
  const zero=player('zero',{[metric]:0});
  const invalid=[null,undefined,'','  ','unknown',NaN,Infinity,-1,false,[]].map((value,index)=>player(String(index),{[metric]:value}));
  assert.deepEqual(awardSuggestion(invalid,day),{player:null,tied:false});
  assert.deepEqual(awardSuggestion([...invalid,zero],day),{player:zero,tied:false});
  const numeric=player('numeric',{[metric]:'25'});
  assert.equal(awardSuggestion([zero,numeric],day).player,numeric);
 }
});

test('ties at the highest valid score need manual selection, including numeric-string and zero ties',()=>{
 for(const [day,metric] of [[0,'vs'],[1,'donations']]){
  assert.deepEqual(awardSuggestion([player('a',{[metric]:100}),player('b',{[metric]:'100'}),player('c',{[metric]:50})],day),{player:null,tied:true});
  assert.deepEqual(awardSuggestion([player('a',{[metric]:0}),player('b',{[metric]:'0'})],day),{player:null,tied:true});
  const top=player('winner',{[metric]:101});
  assert.deepEqual(awardSuggestion([player('a',{[metric]:100}),player('b',{[metric]:100}),top],day),{player:top,tied:false});
 }
});

test('weekend rotation is R4 and R3+, oldest first, with deterministic name and key ties',()=>{
 const recent=player('recent',{rank:'R4',lastTrain:'2026-12-01'});
 const oldest=player('oldest',{rank:'R4',lastTrain:'2026-11-01'});
 const r3Plus=player('helper',{rank:'R3',r3Plus:true,lastTrain:'2026-01-01'});
 const r5=player('r5',{rank:'R5',lastTrain:'2026-01-01'});
 for(const day of [5,6]){
  assert.deepEqual(awardSuggestion([recent,r3Plus,r5,oldest],day),{player:r3Plus,tied:false});
  assert.deepEqual(awardSuggestion([{...r3Plus,r3Plus:false},r5],day),{player:null,tied:false});
  const never=player('never',{rank:'R4',lastTrain:null});
  assert.equal(awardSuggestion([oldest,never],day).player,never);
  const alpha=player('alpha',{name:'Alpha',rank:'R4',lastTrain:'2026-11-01'});
  const zulu=player('zulu',{name:'Zulu',rank:'R4',lastTrain:'2026-11-01'});
  assert.equal(awardSuggestion([zulu,alpha],day).player,alpha);
  const sameA=player('a',{name:'Same',rank:'R4'}),sameB=player('b',{name:'Same',rank:'R4'});
  assert.equal(awardSuggestion([sameB,sameA],day).player,sameA);
 }
});

test('standout and dice-roll days remain manual and suggestions never mutate candidates',()=>{
 const players=[player('leader',{rank:'R4',vs:1000000000,donations:1000000}),player('other',{rank:'R4'})];
 const original=structuredClone(players);
 for(const day of [2,3,4,-1,7])assert.deepEqual(awardSuggestion(players,day),{player:null,tied:false});
 for(const day of [0,1,5,6])awardSuggestion(players,day);
 assert.deepEqual(players,original);
 for(const day of [0,1,5,6])assert.deepEqual(awardSuggestion([],day),{player:null,tied:false});
});

test('performance autofill skips recent Awards conductors and takes the next score in each metric',()=>{
 const players=[player('first',{vs:100,donations:500}),player('next-vs',{vs:90,donations:100}),player('next-donations',{vs:80,donations:400})];
 const history=[{slot:1,playerKey:'first',date:'2026-12-02',status:'completed'}];
 const rows=normalizeTrainRows([]),before=structuredClone(rows);
 const result=fillPerformanceAwards(rows,{players,history,week:'2026-12-14'});
 assert.equal(result.rows[0].playerKey,'next-vs');assert.equal(result.rows[2].playerKey,'next-donations');assert.equal(result.filled,2);
 assert.match(result.rows[0].reason,/90 VS points · 2026-12-07 to 2026-12-13/);
 assert.match(result.rows[2].reason,/400 donation points/);assert.deepEqual(rows,before);
});
test('exactly 14 days is eligible, and Rotation or VIP appearances do not start the Awards cooldown',()=>{
 const players=[player('winner',{vs:100,donations:100}),player('second',{vs:90,donations:90})];
 for(const event of [{slot:1,date:'2026-11-30',playerKey:'winner'},{slot:2,date:'2026-12-13',playerKey:'winner'},{slot:2,date:'2026-12-07',playerKey:'winner',award:'Golden Hammer Award'},{slot:1,date:'2026-12-13',playerKey:'else',vipPlayerKey:'winner'}]){
  const result=fillPerformanceAwards(normalizeTrainRows([]),{players,history:[{...event,status:'completed'}],week:'2026-12-14'});
  assert.equal(result.rows[0].playerKey,'winner');assert.equal(result.rows[2].playerKey,'second');
 }
});
test('autofill respects existing assignments, restricted R4 turns and tied or missing data',()=>{
 const rows=normalizeTrainRows([{day:0,slot:1,playerKey:'manual',reason:'Keep this choice'}]);
 const players=[player('vip',{rank:'R4',donations:1000}),player('one',{donations:100}),player('two',{donations:100})];
 const result=fillPerformanceAwards(rows,{players,week:'2026-12-14',r4AwardsOnlyKeys:['vip']});
 assert.equal(result.rows[0].playerKey,'manual');assert.equal(result.rows[0].reason,'Keep this choice');assert.equal(result.rows[2].playerKey,'');assert.match(result.notes[0],/tied/);
 const empty=fillPerformanceAwards(normalizeTrainRows([]),{players:[],week:'2026-12-14'});assert.equal(empty.filled,0);assert.equal(empty.notes.length,2);
});

test('Save Weeks require 7.2M each day, then choose the least overspending after cooldowns',()=>{
 const days=values=>Object.fromEntries(values.map((value,i)=>['2026-12-'+String(7+i).padStart(2,'0'),value]));
 const players=[
  player('below',{vs:43200000,vsDays:days([7100000,7300000,7200000,7200000,7200000,7200000])}),
  player('weekly-only',{vs:43200000}),
  player('recent-perfect',{vs:43200000,vsDays:days(Array(6).fill(7200000))}),
  player('disciplined',{vs:43800000,vsDays:days(Array(6).fill(7300000))}),
  player('spender',{vs:60000000,vsDays:days(Array(6).fill(10000000))})
 ];
 const context={players,history:[{slot:1,playerKey:'recent-perfect',date:'2026-12-10',status:'completed'}],week:'2026-12-14'};
 const saving=fillPerformanceAwards(normalizeTrainRows([]),{...context,mode:'hold'});
 assert.equal(saving.rows[0].playerKey,'disciplined');assert.equal(saving.rows[0].award,'Save Week VS');assert.match(saving.rows[0].reason,/43,800,000/);
 const win=fillPerformanceAwards(normalizeTrainRows([]),{...context,mode:'win'});assert.equal(win.rows[0].playerKey,'spender');
 const tie=awardSuggestion([players[3],{...players[3],key:'same'}],0,{mode:'hold',week:'2026-12-14'});assert.equal(tie.tied,true);
});

import {candidates,previousStars} from '../train-awards-picker.mjs';
const options={
 week:'2026-12-14',row:{day:2},rows:[],mode:'win',players:[
  {key:'a',name:'Aria',vs:80,donations:40},{key:'b',name:'Brook',vs:70,donations:20},
  {key:'c',name:'Cleo',vs:60,donations:50},{key:'d',name:'Dawn',vs:100,donations:80}
 ]
};
test('Awards picker shows actual turns separately from reservations and sorts cooldown last',()=>{
 const history=[
  {playerKey:'a',slot:1,date:'2026-12-07',status:'recorded'},
  {playerKey:'a',slot:1,date:'2026-12-11',status:'excused'},
  {playerKey:'b',slot:2,date:'2026-12-12',status:'completed'},
  {playerKey:'b',slot:1,date:'2026-12-13',status:'completed',trainType:'purchased'},
  {playerKey:'b',slot:1,date:'2026-12-02',status:'completed'},
  {playerKey:'c',slot:1,date:'2026-12-09',status:'no-show'},
  {playerKey:'d',slot:1,date:'2026-12-21',status:'scheduled'}
 ];
 const list=candidates({...options,history});
 assert.deepEqual(list.map(x=>x.player.key),['b','c','d','a']);
 assert.equal(list[0].last,'2026-12-02');assert.equal(list[2].last,null);
 assert.equal(list[2].future,'2026-12-21');assert.equal(list[3].last,'2026-12-07');assert.equal(list[3].until,'2026-12-21');
 assert.equal(candidates({...options,history,cooldownDays:9}).find(x=>x.player.key==='a').until,undefined);
 const rows=[{day:0,slot:1,playerKey:'b',status:'scheduled'}];
 const reserved=candidates({...options,rows,cooldownDays:0}).at(-1);
 assert.equal(reserved.assigned,'2026-12-14');assert.equal(reserved.last,null);assert.ok(!reserved.priority);
});
test('Standout uses previous-week wins by player ID, never runners up, wrong weeks or name matches',async()=>{
 const events=[{event:8,week:'2026-12-14'},{event:7,week:'2026-12-07',inferred:true}];
 const call=async({event=8})=>({allowed:true,event,events,results:[
  {event,award:'duel',slot:1,key:'b',name:'Old name',value:1},
  {event,award:'arena',slot:2,key:'d',value:2},
  {event:6,award:'arena',slot:1,key:'a',value:1}
 ]});
 const ceremony=await previousStars(call,options.week);
 assert.ok(ceremony.inferred);assert.equal(ceremony.wins.size,1);
 assert.equal(ceremony.wins.get('b')[0].title,'Alliance Champion');
 assert.equal(await previousStars(call,'2026-11-30'),null);
 assert.equal(await previousStars(async()=>({allowed:false}),options.week),null);
 const list=candidates({...options,ceremony});
 assert.equal(list[0].metric,'stars');assert.equal(list[0].player.key,'b');
 assert.equal(list[1].metric,'vs');assert.equal(list[2].metric,'donations');
 assert.ok(candidates({...options,row:{day:3},ceremony}).every(x=>!x.priority));
});
test('Save Week picker requires all six targets and prioritizes the lowest qualifying total',()=>{
 const players=options.players.map((p,i)=>({...p,vsDays:Object.fromEntries(Array.from({length:6},(_,d)=>['2026-12-'+String(7+d).padStart(2,'0'),i===0&&!d?7199999:8000000-i]))}));
 const ranked=candidates({...options,players,row:{day:0},mode:'hold'});
 assert.equal(ranked[0].player.key,'d');assert.equal(ranked.at(-1).vs,null);assert.ok(!ranked.at(-1).priority);
 assert.equal(candidates({...options,row:{day:1}})[0].donations,80);
});

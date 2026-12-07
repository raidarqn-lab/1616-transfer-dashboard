import {test} from 'node:test';
import assert from 'node:assert/strict';
import {AWARDS_PLAN,awardSuggestion} from '../train-awards-plan.mjs';

const player=(key,extra={})=>({key,name:key,rank:'R3',...extra});

test('the immutable seven-day Awards plan follows the agreed weekly categories',()=>{
 assert.deepEqual(AWARDS_PLAN.map(({day,award})=>[day,award]),[
  [0,'Top VS Score'],[1,'Top Donations'],[2,'Alliance Standout'],[3,'Dice Roll'],
  [4,'Alliance Standout'],[5,'R4 Rotation'],[6,'R4 Rotation']
 ]);
 assert.ok(Object.isFrozen(AWARDS_PLAN));assert.ok(AWARDS_PLAN.every(Object.isFrozen));
 assert.match(AWARDS_PLAN[0].description,/previous week/);assert.match(AWARDS_PLAN[1].description,/previous week/);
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

test('weekend rotation is strictly R4, oldest first, with deterministic name and key ties',()=>{
 const recent=player('recent',{rank:'R4',lastTrain:'2026-12-01'});
 const oldest=player('oldest',{rank:'R4',lastTrain:'2026-11-01'});
 const r3Plus=player('helper',{rank:'R3',r3Plus:true,lastTrain:'2026-01-01'});
 const r5=player('r5',{rank:'R5',lastTrain:'2026-01-01'});
 for(const day of [5,6]){
  assert.deepEqual(awardSuggestion([recent,r3Plus,r5,oldest],day),{player:oldest,tied:false});
  assert.deepEqual(awardSuggestion([r3Plus,r5],day),{player:null,tied:false});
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

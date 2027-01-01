import {test} from 'node:test';
import assert from 'node:assert/strict';
import {AWARDS_PLAN,awardSuggestion,fillPerformanceAwards,previousVsPlan,trainAwardMode,saveWeekScore} from '../train-awards-plan.mjs';
import {weeklyPodium} from '../vs-comparison.mjs';
import {normalizeTrainRows} from '../train-schedule.mjs';

const days=values=>Object.fromEntries(values.map((value,i)=>['2026-12-'+String(7+i).padStart(2,'0'),value]));
const player=(key,extra={})=>({key,name:key,rank:'R3',...extra});

test('the immutable seven-day Awards plan follows the agreed weekly categories',()=>{
 assert.deepEqual(AWARDS_PLAN.map(({day,award})=>[day,award]),[
  [0,'Top VS Score'],[1,'Top Donations'],[2,'Alliance Standout'],[3,'Dice Roll'],
  [4,'Alliance Standout'],[5,'Leadership Rotation'],[6,'Leadership Rotation']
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
test('weekday autofill includes previously restricted R4s and respects manual assignments and ties',()=>{
 const rows=normalizeTrainRows([{day:0,slot:1,playerKey:'manual',reason:'Keep this choice'}]);
 const players=[player('vip',{rank:'R4',donations:1000}),player('one',{donations:100}),player('two',{donations:100})];
 const result=fillPerformanceAwards(rows,{players,week:'2026-12-14',r4AwardsOnlyKeys:['vip']});
 assert.equal(result.rows[0].playerKey,'manual');assert.equal(result.rows[0].reason,'Keep this choice');assert.equal(result.rows[2].playerKey,'vip');
 const tie=fillPerformanceAwards(rows,{players:players.slice(1),week:'2026-12-14'});
 assert.equal(tie.rows[2].playerKey,'');assert.match(tie.notes[0],/tied/);
 const empty=fillPerformanceAwards(normalizeTrainRows([]),{players:[],week:'2026-12-14'});assert.equal(empty.filled,0);assert.equal(empty.notes.length,2);
});

test('the saved Duel plan belongs to the scoring week, including across New Year',async()=>{
 const read=async req=>{
  assert.deepEqual(req,{action:'profile',profileOperation:'week-get',week:'2026-12-28'});
  return {week:req.week,mode:'hold',note:'private'};
 };
 const plan=await previousVsPlan(read,'2027-01-04');
 assert.equal(trainAwardMode(plan.mode,'win'),'hold');
 assert.equal(trainAwardMode('win','hold'),'win');
 assert.equal(trainAwardMode('unset','hold'),'hold');
 assert.equal(trainAwardMode('unset'),'manual');
 for(const call of [async()=>{throw Error('offline')},async()=>({mode:'win',week:'2027-01-04'}),async()=>({})]){
  const mode=trainAwardMode((await previousVsPlan(call,'2027-01-04'))?.mode,'win');
  const players=[player('raw',{vs:90000000,donations:15})];
  const args={players,mode,week:'2027-01-04',rows:normalizeTrainRows()};
  const result=fillPerformanceAwards(args.rows,args);
  assert.equal(result.rows[0].playerKey,'');assert.equal(result.rows[2].playerKey,'raw');
  assert.equal(candidates({...args,row:args.rows[0]})[0].vs,null);
 }
});

test('Save Week train and podium share the same six-day minimum and Monday–Thursday cap',()=>{
 const week='2026-12-14',make=(name,values,extra={})=>player(name,{vs:123456789,vsDays:days(values),daily:{vs:{days:days(values)}},...extra});
 const base=Array(6).fill(7200000);
 const exact=make('exact',base);
 assert.equal(saveWeekScore(exact,week),43200000);
 for(let i=0;i<6;i++){
  for(const value of [7199999,'',null,false,NaN,Infinity,-1]){
   assert.equal(saveWeekScore(make('miss',base.with(i,value)),week),null);
  }
  assert.equal(saveWeekScore(make('limit',base.with(i,'15000000')),week),51000000);
  assert.equal(saveWeekScore(make('above',base.with(i,15000001)),week),i<4?null:51000001);
 }
 const players=[make('raw',base.with(3,15000001),{vs:200000000}),make('friday',base.with(4,16000000)),
  make('sat',base.with(5,17000000)),make('short',base.slice(0,5)),make('joined',base,{scoreService:[{start:'2026-12-08'}]})];
 const args={players,week,mode:'hold',rows:normalizeTrainRows(),row:{day:0,slot:1}};
 const podium=weeklyPodium(players,'2026-12-07',{mode:'hold',today:'2026-12-13'});
 assert.deepEqual([...podium.keys()].map(p=>p.key),['friday','sat']);
 const ranked=rankSuggestions(candidates(args),args);
 assert.deepEqual(ranked.map(x=>x.player.key),['friday','sat']);
 const award=fillPerformanceAwards(args.rows,args).rows[0];
 assert.equal(award.playerKey,'friday');assert.equal(award.reason,suggestionReason(ranked[0],args.mode,week));
 assert.match(award.reason,/\+8,800,000 above 43.2M/);
 assert.equal(fillPerformanceAwards(args.rows,{...args,mode:'win'}).rows[0].playerKey,'raw');
 const blocked=fillPerformanceAwards(args.rows,{...args,players:[players[0]]});
 assert.equal(blocked.rows[0].playerKey,'');assert.match(blocked.notes[0],/No eligible/);
});

test('Save Weeks require 7.2M each day, then choose the least overspending after cooldowns',()=>{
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

import {candidates,previousStars,rankSuggestions} from '../train-awards-picker.mjs';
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
 assert.deepEqual(ranked.map(x=>x.vsRank),[1,2,3,undefined]);
 assert.equal(ranked[0].player.key,'d');assert.equal(ranked.at(-1).vs,null);assert.ok(!ranked.at(-1).priority);
 assert.equal(candidates({...options,row:{day:1}})[0].donations,80);
});

test('Standout options go past three, with distinct names and independent evidence rankings',()=>{
 const players=Array.from({length:11},(_,i)=>player('p'+i,{vs:90-i,donations:40+i}));
 const wins=new Map(players.slice(0,5).map(p=>[p.key,[{title:'MVP',value:14}]]));
 wins.get('p4').push({title:'Rush Master',value:80});
 const args={...options,players,ceremony:{wins}};
 const input=candidates(args),before=structuredClone(input);
 const ranked=rankSuggestions(input,args);
 const keys=choices=>choices.map(x=>x.player.key);
 assert.equal(input.filter(x=>x.priority).length,3);
 assert.deepEqual(keys(ranked),['p4','p0','p1','p2','p3','p5','p10','p6','p9','p7','p8']);
 assert.deepEqual(keys(rankSuggestions(input,args,'stars')),['p4','p0','p1','p2','p3']);
 assert.deepEqual(keys(rankSuggestions(input,args,'vs')),players.map(p=>p.key));
 assert.deepEqual(keys(rankSuggestions(input,args,'donations')),players.map(p=>p.key).reverse());
 assert.deepEqual(rankSuggestions(input,args,'wait'),[]);
 assert.deepEqual(input,before);
});
test('every view excludes the current selection, cooldowns, inactive members, reservations and future conflicts',()=>{
 const players=Array.from({length:8},(_,i)=>player('p'+i,{active:i!==1,vs:80-i,donations:45+i}));
 const history=['2026-12-09','2026-12-21','2026-11-25','2026-10-21'].map((date,i)=>({
  slot:1,date,playerKey:'p'+(i+2),status:i===1?'scheduled':'completed'
 }));
 const args={...options,row:{day:4,slot:1,playerKey:'p0'},players,history,
  rows:[{day:1,slot:1,playerKey:'p6'},{day:4,slot:2,playerKey:'p7'}],
  ceremony:{wins:new Map(players.map(p=>[p.key,[{title:'Winner'}]]))}};
 const input=candidates(args);
 for(const view of ['suggested','stars','vs','donations']){
  assert.deepEqual(rankSuggestions(input,args,view).map(x=>x.player.key).sort(),['p4','p5','p7']);
 }
 assert.deepEqual(rankSuggestions(input,args,'wait').map(x=>x.player.key),['p5','p4']);
});
test('more choices follow the award day and cannot promote an incomplete Save Week as a VS result',()=>{
 const players=Array.from({length:8},(_,i)=>player('p'+i,{vs:70000000,donations:40000+i,
  vsDays:days(Array(i===7?5:6).fill(8100000-i*100000))}));
 const args={...options,players,mode:'hold'};
 const input=candidates(args);
 const forDay=day=>rankSuggestions(input,{...args,row:{day}});
 assert.deepEqual(forDay(0).map(x=>x.player.key),['p6','p5','p4','p3','p2','p1','p0']);
 assert.deepEqual(rankSuggestions(input,args,'vs'),forDay(0));
 assert.equal(forDay(1)[0].player.key,'p7');
 assert.deepEqual(forDay(3),[]);
 assert.deepEqual(rankSuggestions(input,{...args,row:{day:2,slot:2}}),[]);
 assert.equal(rankSuggestions(input,args,'stars').length,0);
 assert.equal(rankSuggestions(input,args).find(x=>x.player.key==='p7').metric,'donations');
});
test('no double counting when donation and VS order match, or when a member has no data',()=>{
 const players=[...Array.from({length:10},(_,i)=>player('p'+i,{vs:99-i,donations:40000-i})),player('absent')];
 const args={...options,players},ranked=rankSuggestions(candidates(args),args);
 assert.deepEqual(ranked.map(x=>x.player.key),players.slice(0,10).map(p=>p.key));
});

test('weekend previews offer only the leadership rotation, in wait order',()=>{
 const players=[player('regular'),player('r3plus',{r3Plus:true,lastTrain:'2026-11-04'}),
  player('officer',{rank:'R4',lastTrain:'2026-11-10'}),player('on-hold',{rank:'R4'})];
 const args={...options,players,row:{day:5,slot:1},history:[{playerKey:'on-hold',status:'completed',slot:1,date:'2026-12-12'}]};
 const ranked=rankSuggestions(candidates(args),args);
 assert.deepEqual(ranked.map(x=>x.player.key),['r3plus','officer','on-hold']);
});

test('suggestions show the latest recorded regular Rotation turn before the seat without changing Awards priority',()=>{
 const ride=(date,overrides={})=>({playerKey:'a',slot:2,date,status:'completed',...overrides});
 const history=[
  ride('2026-12-15',{vipPlayerKey:'b',backupKey:'c'}),
  ride('2026-12-11',{status:'recorded'}),
  ride('2026-12-16',{playerKey:'b'}),
  ride('2026-12-17',{playerKey:'c'}),
  ride('2026-12-14',{playerKey:'b',day:0}),
  ride('2026-12-07',{playerKey:'b'}),
  ride('2026-12-13',{playerKey:'b',trainType:'purchased'}),
  ride('2026-12-13',{playerKey:'c',status:'scheduled'}),
  ride('2026-12-13',{playerKey:'d',status:'excused'}),
  ride('2026-12-12',{playerKey:'d',status:'no-show'}),
  ride('2026-12-08',{playerKey:'d',status:'recorded'})
 ];
 const args={...options,history,rows:[{slot:2,day:1,playerKey:'b',status:'scheduled'}]};
 const list=candidates(args);
 assert.deepEqual(Object.fromEntries(list.map(x=>[x.player.key,x.lastRotation])),{a:'2026-12-15',b:null,c:null,d:'2026-12-08'});
 assert.deepEqual(list.map(({lastRotation,...rest})=>rest),candidates(options).map(({lastRotation,...rest})=>rest));
 assert.equal(rankSuggestions(list,args)[0].lastRotation,'2026-12-08');
 assert.deepEqual(rankSuggestions(list,args,'wait'),[]);
});

import {suggestionReason,applyAwardReason} from '../train-awards-picker.mjs';

test('the selected evidence supplies a reason without claiming every suggested member won first place',()=>{
 const args={...options,ceremony:{wins:new Map([['a',[{title:'Alliance Champion',unit:'#',value:1},{title:'Rush Master',unit:'m',value:15400}]]])}};
 const list=candidates(args);
 const reason=view=>suggestionReason(rankSuggestions(list,args,view).find(x=>x.player.key==='a'),args.mode,args.week);
 assert.equal(reason('suggested'),'Alliance Champion · #1 · Rush Master · 15,400 m');
 assert.equal(reason('stars'),reason('suggested'));
 assert.equal(reason('vs'),'80 VS points · 2026-12-07 – 2026-12-13');
 assert.equal(reason('donations'),'40 donation points · 2026-12-07 – 2026-12-13');
 assert.equal(suggestionReason(list.find(x=>x.priority===1),args.mode,args.week),reason('stars'));
 assert.equal(suggestionReason({metric:'wait',last:'2026-10-07'}),'Last Awards train · 2026-10-07');
 assert.equal(suggestionReason({metric:'rotation'}),'Leadership Rotation');
 assert.equal(suggestionReason({metric:'vs',vs:43200000},'hold',args.week),'Save Week VS · 6/6 · 43,200,000 VS points · +0 above 43.2M · 2026-12-07 – 2026-12-12');
 assert.equal(suggestionReason({vs:80000000}),'');
 assert.equal(suggestionReason({metric:'vs',vs:null},'hold',args.week),'');
});

test('automatic reasons follow changes of conductor, while manual notes require an explicit replacement',()=>{
 const row={day:2,slot:1,playerKey:'a',vipPlayerKey:'vip',reason:'',status:'scheduled'};
 assert.equal(applyAwardReason(row,'Alliance Champion · #1'),'');
 assert.equal(row.reason,'Alliance Champion · #1');
 const reloaded=normalizeTrainRows(JSON.parse(JSON.stringify([row])))[4];
 applyAwardReason(reloaded,'Rush Master · 450 m');
 assert.equal(reloaded.reason,'Rush Master · 450 m');
 assert.equal(reloaded.vipPlayerKey,'vip');
 applyAwardReason(reloaded);
 assert.equal(reloaded.reason,'');
 assert.ok(!reloaded.selectionSource);
 reloaded.reason='Helped train new members';
 assert.equal(applyAwardReason(reloaded,'Last Awards train · 2026-09-01'),'Last Awards train · 2026-09-01');
 assert.equal(reloaded.reason,'Helped train new members');
 reloaded.selectionSource='previous-week-donations';
 applyAwardReason(reloaded,'50,000 donation points');
 assert.equal(reloaded.reason,'50,000 donation points');
});

import {previousStandouts} from '../train-awards-picker.mjs';
test('only linked NvSP players in the prior server week qualify for Meteorite, once at their best place',async()=>{
 const dates=['2026-12-19','2026-12-12','2026-12-10','2026-12-05'],read=[];
 const entry={round:2,rank:13,score:'1.70M',tag:'NvSP',server:'1616',board:'player',key:'a'};
 const call=async ({eventDay,operation})=>{
  if(operation!=='meteorite')return {allowed:false};
  read.push(eventDay);
  const results=eventDay===dates[1]?[entry,{...entry,key:'b',rank:10},{...entry,key:'c',rank:101},
   {...entry,key:'c',board:'alliance'},{...entry,key:'c',tag:'WaE'},{...entry,key:'c',server:'1606'},
   {...entry,key:'d',rank:100,score:null},{...entry,key:'former',rank:1},{...entry,key:null,rank:2}]:
   eventDay===dates[2]?[{...entry,round:1,rank:5,score:'908.20K'}]:[];
  return {allowed:true,dates,results:results.map(r=>({...r,date:eventDay}))};
 };
 const ceremony=await previousStandouts(call,options.week);
 assert.deepEqual(read,['2026-12-07','2026-12-12','2026-12-10']);
 assert.equal(ceremony.meteorite.size,4);
 const args={...options,ceremony,history:[{slot:1,status:'completed',playerKey:'b',date:'2026-12-11'}]};
 const items=candidates(args),picks=rankSuggestions(items,args,'meteorite');
 assert.deepEqual(picks.map(r=>r.player.key),['a','d']);
 assert.deepEqual(picks[0].meteorite,{rank:5,score:'908.20K',date:'2026-12-10',round:1});
 assert.equal(picks[1].meteorite.score,null);
 assert.equal(suggestionReason(picks[0]),'Meteorite · #5 · Round 1 · 2026-12-10');
 assert.equal(rankSuggestions(items,args)[0].metric,'meteorite');
 assert.equal(rankSuggestions(items,{...args,row:{day:3}}).length,0);
 assert.equal(rankSuggestions(items,{...args,row:{day:0}})[0].metric,'vs');
 ceremony.wins.set('a',[{title:'MVP'}]);
 const mix=rankSuggestions(candidates(args),args);
 assert.equal(mix.filter(x=>x.player.key==='a').length,1);
 assert.equal(mix[0].metric,'stars');
 const none=await previousStandouts(async()=>({allowed:true,events:[],dates:[],results:[]}),options.week);
 assert.deepEqual(candidates({...options,ceremony:none}),candidates(options));
});

test('weekly places include excluded leaders, assigned and cooling members and use competition ties',()=>{
 const players=[player('a',{vs:80,donations:60}),player('b',{vs:'80',donations:50}),
  player('c',{vs:60,donations:50}),player('d',{vs:40,donations:20}),player('missing')];
 const args={...options,players,rankPlayers:[...players,player('leader',{rank:'R4',vs:90,donations:10}),
  player('former',{active:false,vs:200,donations:200})],rows:[{day:0,slot:1,playerKey:'a'}],
  history:[{slot:1,status:'recorded',playerKey:'b',date:'2026-12-11'}]};
 const list=candidates(args);
 const places=key=>list.find(x=>x.player.key===key);
 assert.equal(places('a').vsRank,2);
 assert.equal(places('b').vsRank,2);
 assert.equal(places('missing').vsRank,undefined);
 assert.equal(places('missing').donationsRank,undefined);
 assert.equal(rankSuggestions(list,args,'vs')[0].vsRank,4);
 assert.equal(rankSuggestions(list,args,'donations')[0].donationsRank,2);
 assert.equal(places('d').donationsRank,4);
});

test('R4 and R3+ cannot win a weekday award alongside a weekend turn, in either order',()=>{
 const players=[player('a',{rank:'R4',vs:100}),player('b',{r3Plus:true,donations:200})];
 const rows=normalizeTrainRows([{day:5,slot:1,playerKey:'a'},{day:6,slot:1,playerKey:'b'}]);
 const history=[{date:'2026-12-13',playerKey:'a',slot:1,status:'completed'},{date:'2026-12-26',playerKey:'b',slot:1,status:'scheduled'}];
 const args={...options,players,rows,history,week:'2026-12-14',r4AwardsOnlyKeys:['a','b']};
 const result=fillPerformanceAwards(rows,args);
 assert.deepEqual([result.rows[0].playerKey,result.rows[2].playerKey],['','']);
 for(const item of candidates({...args,row:rows[0]})){
  assert.ok(!item.until&&!item.future&&item.assigned);
 }
 const monday={playerKey:'a',day:0,slot:1};
 const weekend=candidates({...args,rows:[monday,rows[12]],row:{day:5,slot:1},
  history:[{date:'2026-12-10',slot:1,status:'completed',playerKey:'a'}]});
 assert.equal(weekend.find(x=>x.player.key==='b').assigned,'2026-12-20');
 const leader=weekend.find(x=>x.player.key==='a');
 assert.ok(!leader.until&&!leader.future&&leader.assigned);
 assert.equal(leader.priority,undefined);
});

import {weekLimits,vsBand,minimumTotal} from '../vs-daily-limits.mjs';
import {holdOverDates,qualifiedHold} from '../train-rotation.mjs';
import {vsWeekPerformance} from '../vs-performance.mjs';
test('custom daily limits use inclusive exact points and the selected week across all award views',()=>{
 const limits=weekLimits(),week='2026-12-14';
 limits.hold[0]={min:0,max:0};
 limits.hold[4]={min:9300000,max:9400000};
 assert.equal(minimumTotal('hold',limits),38100000);
 assert.equal(minimumTotal('win',limits),43200000);
 assert.equal(vsBand(0,limits.hold[0]),'good');
 assert.equal(vsBand(null,limits.hold[0]),'missing');
 assert.equal(vsBand(1,limits.hold[0]),'over');
 assert.throws(()=>weekLimits({...limits,hold:[{min:10,max:9},...limits.hold.slice(1)]}));
 const roster=[9299999,9400001,9400000,9300000].map((n,i)=>{
  const vsDays=days([0,7200000,7200000,7200000,n,7200000]);
  return player(String(i),{vsDays,daily:{vs:{days:vsDays}}});
 });
 const args={players:roster,mode:'hold',limits,week,row:{day:0,slot:1},rows:normalizeTrainRows()};
 assert.deepEqual([...weeklyPodium(roster,'2026-12-07',{...args,today:'2026-12-12'}).keys()],roster.slice(2).reverse());
 assert.deepEqual(rankSuggestions(candidates(args),args).map(x=>x.player),roster.slice(2).reverse());
 const winner=fillPerformanceAwards(args.rows,args).rows[0];
 assert.equal(winner.playerKey,'3');assert.match(winner.reason,/\+0 above 38.1M/);
 assert.equal(awardSuggestion(roster,0,{mode:'manual',week}).player,null);
 assert.equal(saveWeekScore(roster[3],'invalid',limits),null);
});

test('Hold delays use actual capped days, while each date keeps its own rank review minimum',()=>{
 const limits=weekLimits(),week='2026-12-21',fri='2026-12-25',sat='2026-12-26';
 limits.hold[0].max=null;limits.hold[4].max=8000000;limits.hold[5].max=9000000;
 const p={daily:{vs:{days:{[week]:26000000,[fri]:8000001,[sat]:9000001}}}};
 const dates=(mode,protectedDays)=>holdOverDates(mode,week,p,sat,protectedDays,limits);
 assert.deepEqual(dates('hold'),[fri,sat]);
 assert.deepEqual(dates('hold',new Map([[sat,{protected:true}]])),[]);
 assert.deepEqual(dates('win'),[]);
 const event={week,firstDate:fri,date:sat,firstScore:8000001,score:9000001,firstMax:8000000,max:9000000};
 assert.ok(qualifiedHold(event));assert.ok(!qualifiedHold({...event,max:null}));
 p.vsRankHistory={'2026-12-07':7000000};
 const history=vsWeekPerformance(p,week,7200000,sat,{'2026-12-07':6000000,[fri]:8500000});
 assert.deepEqual(history.triggerDays,[fri]);assert.equal(history.needsRankReview,false);
});

test('Conserve uses the last Save Week among six-day qualifiers, while Push keeps the raw winner',async()=>{
 const week='2026-12-28',prior='2026-12-21';
 const plan=await previousVsPlan(null,week,{week:prior,mode:'conserve'});
 assert.equal(plan.mode,'conserve');
 assert.deepEqual(plan.limits.conserve.map(d=>d.max),[30e6,30e6,30e6,30e6,null,null]);
 const mode=trainAwardMode(plan.mode,'hold');
 assert.equal(mode,'conserve');
 assert.equal(trainAwardMode('unset','conserve'),'conserve');
 const make=(name,values,vs)=>{
  const vsDays=Object.fromEntries(values.map((value,i)=>['2026-12-'+(21+i),value]));
  return player(name,{vs,vsDays,daily:{vs:{days:vsDays,weeklyTotal:vs}}});
 };
 const base=Array(6).fill(7.2e6);
 const players=[make('over',base.with(0,30e6+1),300e6),make('low',base.with(3,7.2e6-1),200e6),
  make('missing',base.slice(0,5),150e6),make('lowest',base,43.2e6),make('winner',base.with(0,30e6).with(5,40e6),80e6)];
 const lastSaveWeek={week:'2026-12-07',limits:structuredClone(plan.limits)};
 lastSaveWeek.limits.hold[0].min=8e6;
 for(const [i,p] of players.entries())p.lastSaveDays=days(base.with(0,8e6+i));
 const args={week,mode,limits:plan.limits,players,lastSaveWeek,rows:normalizeTrainRows(),row:{day:0,slot:1}};
 const rank=()=>rankSuggestions(candidates(args),args).map(x=>x.player.key);
 assert.deepEqual(rank(),['lowest','winner']);
 const first=fillPerformanceAwards(args.rows,args).rows[0];
 assert.equal(first.playerKey,'lowest');assert.equal(first.reason,'Save Week VS · 2026-12-07 – 2026-12-12');
 assert.equal(first.reason,suggestionReason(rankSuggestions(candidates(args),args)[0],mode,week));
 assert.equal(awardSuggestion(players,0,{...args,mode:'win'}).player.key,'over');
 const review=options=>{
  const result=fillPerformanceAwards(options.rows,options);
  assert.equal(result.rows[0].playerKey,'');assert.match(result.notes.join(' '),/manual choice/);
  assert.deepEqual(rankSuggestions(candidates(options),options),[]);
 };
 review({...args,players:[...players,{...players[3],key:'tie'}]});
 for(const off of [0,7_999_999,30_000_001]){
  const outside={...players[3],key:'outside',lastSaveDays:days(base.with(0,off))};
  const mixed={...args,players:[...players,outside]};
  assert.equal(fillPerformanceAwards(args.rows,mixed).rows[0].playerKey,'lowest');
  assert.equal(rankSuggestions(candidates(mixed),mixed)[0].player.key,'lowest');
  assert.equal(fillPerformanceAwards(args.rows,{...args,players:[outside]}).rows[0].playerKey,'');
 }
 review({...args,lastSaveWeek:null});
 review({...args,lastSaveWeek:{...lastSaveWeek,week:prior}});
 review({...args,players:[...players,player('unknown',{vsDays:players[3].vsDays})]});
 const restricted={...args,history:[{slot:1,playerKey:'lowest',date:'2026-12-24',status:'completed'}]};
 assert.equal(fillPerformanceAwards(args.rows,restricted).rows[0].playerKey,'winner');
 assert.equal(rankSuggestions(candidates(restricted),restricted)[0].player.key,'winner');
 const booked=structuredClone(args.rows);booked[2].playerKey='lowest';
 assert.equal(fillPerformanceAwards(booked,args).rows[0].playerKey,'winner');
 booked[0].playerKey='manual';booked[0].reason='Keep me';
 assert.deepEqual(fillPerformanceAwards(booked,args).rows,booked);
 args.limits.conserve[5].max=39e6;
 assert.deepEqual(rank(),['lowest']);
 args.limits.conserve[0].max=null;
 assert.deepEqual(rank(),['over','lowest']);
});

test('Awards restrictions use the seat date, scope and exclusive end, preserve published conductors and keep VIP separate',async()=>{
 const {awardsHolds,blockedAward,weekendSwap}=await import('../train-awards-plan.mjs');
 const {candidates}=await import('../train-awards-picker.mjs');
 const week='2027-01-04',players=[player('A',{vs:10,donations:12}),player('B',{vs:9,donations:10})];
 const awardBans=[{playerKey:'A',start:week,end:'2027-01-11',award:'top-vs'},{playerKey:'B',start:'2027-01-05',end:'2027-01-06'}];
 const ctx={week,players,awardBans};
 const rows=[{day:0,slot:1},{day:1,slot:1}];
 assert.equal(awardSuggestion(players,0,ctx).player.key,'B');
 assert.equal(fillPerformanceAwards(rows,ctx).rows[1].playerKey,'A');
 assert.equal(candidates({...ctx,row:rows[0],rows}).find(x=>x.player.key==='A').awardsHold.restricted,true);
 assert.equal(awardsHolds(ctx,2).size,0);
 const reserved={...rows[0],playerKey:'A',vipPlayerKey:'B'};
 assert.equal(blockedAward(reserved,ctx),true);
 assert.equal(blockedAward(reserved,{...ctx,published:{rows:[reserved]}}),false);
 assert.equal(blockedAward({...reserved,slot:2},ctx),false);
 assert.equal(blockedAward({...rows[0],playerKey:'B',giftPlayerKey:'A'},ctx),true);
 assert.equal(blockedAward({...rows[0],playerKey:'B',vipPlayerKey:'A'},ctx),false);
 assert.deepEqual(fillPerformanceAwards([reserved],ctx).rows,[reserved]);
 const leaders=[player('A',{rank:'R4',weekendPriority:[0,1]}),player('B',{rank:'R4',weekendPriority:[2,3]})];
 const weekend={...ctx,awardBans:[{playerKey:'B',start:week,end:'2027-01-11'}],rows:[reserved],adjacentAwards:[]};
 assert.equal(weekendSwap(leaders,5,weekend).review,true);
 assert.equal(awardSuggestion(leaders,5,weekend).player.key,'A');
});

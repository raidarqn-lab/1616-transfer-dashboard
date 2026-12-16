import test from 'node:test';
import assert from 'node:assert/strict';
import {journey,travelRecord} from '../train-journeys.mjs';
import {powerLabel} from '../train-passport.mjs';

const date='2026-12-15';
const rider=(uid,carriage)=>({uid,name:uid,carriage});
const example=(day=date)=>({
 id:day,date:day,time:'12:00',ownerUid:'driver',vipUid:'vip',
 riders:[rider('A',1),rider('B',1),rider('C',2)],
 cargo:{paid:true,robberies:1,vipCars:[1,2],
  cars:[[[100,4,0,4]],[[200,6,6,0],[200,6,0,6]],[[300,11,0,11]]]}
});
test('a hit elsewhere on the train is separate from personal carriage loss',()=>{
 const trip=example();
 assert.equal(journey(trip,'driver').hit,false);
 assert.equal(journey(trip,'A').hit,true);
 assert.equal(journey(trip,'C').robbed,true);
 assert.equal(journey(trip,'C').hit,false);
 assert.equal(journey(trip,'other'),null);
 assert.deepEqual(travelRecord([trip],'driver',0,date).rewards,[[100,4,0,4]]);
 assert.deepEqual(travelRecord([trip],'A',0,date).rewards,[[200,12,6,6]]);
 assert.deepEqual(travelRecord([trip],'C',0,date).rewards,[[300,11,0,11]]);
});
test('only confirmed VIP picks count, never a guessed seat or the engine',()=>{
 const trip=example();
 const vip=travelRecord([trip],'vip',0,date);
 assert.deepEqual(vip.rewards,[[200,12,6,6],[300,11,0,11]]);
 assert.equal(vip.losses,1);
 assert.deepEqual(vip.buddies,[]);
 for(const v of [undefined,[],[1],[1,1],[0,2],[2,5]]){
  trip.cargo.vipCars=v;
  const r=travelRecord([trip],'vip',0,date);
  assert.deepEqual(r.rewards,[]);
  assert.equal(r.missing,1);
  assert.equal(r.rides[0].hit,null);
 }
});
test('window includes today and counts distinct same-carriage companions by UID',()=>{
 const trips=[example('2026-12-08'),example('2026-12-09'),example(),example('2026-11-15')];
 for(const t of trips)t.riders[2].name='B';
 const r=travelRecord(trips,'A',7,date);
 assert.deepEqual(r.rides.map(x=>x.trip.date),[date,'2026-12-09']);
 assert.equal(r.buddies.length,1);
 assert.equal(r.buddies[0].count,2);
 assert.equal(travelRecord(trips,'A',30,date).rides.length,3);
 assert.equal(travelRecord(trips,'A',0,date).rides.length,4);
 assert.deepEqual(travelRecord(trips,'absent',0,date).rides,[]);
});
test('safe train streaks stop at missing reports and rates exclude unknowns',()=>{
 const missing=example('2026-12-14');missing.cargo=null;
 const safe=example();safe.cargo.robberies=0;safe.cargo.cars[1]=[[200,6,0,6]];safe.cargo.paid=false;
 const result=travelRecord([missing,safe,example('2026-12-13')],'A',0,date);
 assert.deepEqual([result.streak,result.known,result.safeRate,result.free,result.paid,result.hits],[1,2,'50%',1,1,1]);
 assert.equal(travelRecord([missing],'A',0,date).safeRate,'—');
 assert.equal(travelRecord([missing],'A',0,date).leaders.includes('Lucky Traveller'),false);
});
test('rankings allow ties but require positive values',()=>{
 const a=example(),b=example('2026-12-14');
 b.riders=[rider('C',2)];b.cargo.robberies=0;b.cargo.cars[1]=[[200,6,0,6]];
 const winners=id=>travelRecord([a,b],id,0,date).leaders;
 assert.deepEqual(winners('A'),['Robber Magnet']);
 assert.deepEqual(winners('B'),winners('A'));
 assert.deepEqual(winners('C'),['Lucky Traveller','Frequent Traveller']);
 assert.ok(winners('vip').includes('VIP Regular'));
});
test('directory THP is in millions, raw values are whole units, and absence is explicit',()=>{
 assert.equal(powerLabel({power:251}),'251M');
 assert.equal(powerLabel({heroPowerRaw:251000000}),'251M');
 assert.equal(powerLabel({}),'—');
});

test('badge explanations use the same scores and denominators as the passport',async()=>{
 const {badgeInfo}=await import('../train-passport.mjs');
 const r=travelRecord([example()], 'A',0,date);
 assert.deepEqual(Object.entries(badgeInfo).map(([key,[,reason,score]])=>[key,!!reason,score(r)]),[
  ['Lucky Traveller',true,'0% (0 / 1)'],['Robber Magnet',true,1],
  ['Frequent Traveller',true,1],['VIP Regular',true,0]
 ]);
});

test('every train item and badge has a label and explanation in every Hub language',async()=>{
 const {readFileSync}=await import('node:fs');
 const {rewards}=await import('../train-rewards.mjs');
 const {badgeInfo}=await import('../train-passport.mjs');
 const {HUB_LANGUAGES,createTranslator}=await import('../hub-i18n-core.mjs');
 for(const language of Object.keys(HUB_LANGUAGES).filter(l=>l!=='en')){
  const pack=JSON.parse(readFileSync(new URL('../locales/hub/'+language+'.json',import.meta.url),'utf8'));
  const translate=createTranslator(pack,{language});
  for(const [id,item] of Object.entries(rewards)){
   for(const key of ['name','short','detail'])assert.ok(pack[item[key]],language+' '+id+' '+key);
   assert.equal(translate(item.name+' · #'+id),pack[item.name]+' · #'+id);
  }
  for(const [key,[,reason]] of Object.entries(badgeInfo))assert.ok(pack[key]&&pack[reason],language+' '+key);
 }
});

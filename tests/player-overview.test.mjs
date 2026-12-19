import test from 'node:test';
import assert from 'node:assert/strict';
import {profileSeries,scoreSummary} from '../player-overview.mjs';
import {profileMatches,profileValue,editableTargets} from '../player-record-ui.mjs';

test('Gift level and Likes link to read-only profile metrics and require dated Scout data',()=>{
 const base=[['all','Overview']],current=[...base,['total-power','Total Individual Power']];
 const now=Date.parse('2026-12-12T12:00Z'),observedAt=new Date(now).toISOString();
 for(const [key,label,value] of [['likes','Likes',0],['giftLevel','Gift level',12]]){
  assert.equal(profileMatches(base,label).length,0);
  assert.equal(profileMatches(current,label)[0].target,key);
  assert(!editableTargets.has(key));
  assert.deepEqual(profileValue(key,{value,observedAt},now),{value,at:now});
  for(const bad of [null,{value:-1,observedAt},{value:'10',observedAt},{value,observedAt:'bad'},{value}])
   assert.equal(profileValue(key,bad,now),null);
  assert.equal(profileValue(key,{value,observedAt},now-1000),null);
 }
 assert.equal(profileValue('giftLevel',{value:0,observedAt},now),null);
});

test('search routes can only reference visible sections, including translated labels',()=>{
 const choices=[['all','Overview'],['squads','Passport'],['vs','Alliance Duel']];
 assert.equal(profileMatches(choices,'penalty').length,0);
 assert.equal(profileMatches(choices,'avr').length,0);
 assert.equal(profileMatches(choices,'alias')[0].target,'aliases');
 for(const [query,field] of [['language','preferredLanguage'],['edit vip','vipLevel'],['home server','homeServer'],['hq','hqLevel'],['game power','gamePower'],['profession','professionType'],['strongest hero power','strongestHeroPower']]){
  assert.equal(profileMatches(choices,query)[0].target,field);
 }
 assert.equal(profileMatches(choices,'login')[0].target,'access');
 assert.equal(profileMatches(choices,'growth')[0].target,'growth');
 assert.equal(profileMatches(choices,'vs health')[0].key,'vs');
 assert.equal(profileMatches(choices,'heroe',s=>s==='Hero power (M)'?'Poder del héroe':s)[0].target,'power');
 assert.deepEqual(profileMatches(choices,'').map(r=>r.key),['all','squads','vs']);
});
test('Duel summaries count zero, exclude excused and missing scores and never add weekly and daily scores together',()=>{
 const vs=(date,score,period='day')=>({metric:'vs',date,score,period});
 const activity=[vs('2026-12-07',50000000,'week'),vs('2026-12-07',60000000,'week'),
  vs('2026-12-14',0),vs('2026-12-15',7200000),vs('2026-12-16',0),vs('2026-12-17',null)];
 const before=structuredClone(activity);
 const {daily,weekly}=profileSeries(activity,{scoreService:[{start:'2026-12-15'}]});
 assert.equal(weekly.length,1);
 assert.deepEqual(weekly[0],{date:'2026-12-07',score:50000000,excused:true});
 assert.deepEqual(scoreSummary(weekly,43200000),{met:0,count:0,average:null});
 assert.equal(daily.length,1);
 assert.deepEqual(scoreSummary(daily[0].points,7200000),{met:1,count:2,average:3600000});
 assert.deepEqual(activity,before);
});
test('donation weeks are unique and service-aware. Invalid dates and daily donations do not affect the weekly minimum',()=>{
 const record=(date,score,period='week')=>({metric:'donations',date,score,period});
 const {donations}=profileSeries([
  record('2026-12-14','35000'),record('2026-12-14',3000),record('2026-12-07',0),
  record('2026-11-30',50000),record('2026-12-15',5000,'day'),record('2026-12-21',''),
  record('2026-02-30',9000),record('invalid',50000)
 ],{scoreService:[{start:'2026-12-01'}]});
 assert.deepEqual(donations.map(({score})=>score),[null,35000,0,50000]);
 assert.deepEqual(scoreSummary(donations,35000),{met:1,count:2,average:17500});
});

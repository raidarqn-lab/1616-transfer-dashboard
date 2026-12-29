import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeTrainRows,trainKey} from '../train-schedule.mjs';
import {buildTrainMessage} from '../train-messages.mjs';
test('legacy assignments become Train 1 without assigning Train 2 or changing source data',()=>{
 const old=[{day:0,playerKey:'first',backupKey:'cover',reason:'Original reason',status:'excused'}],before=structuredClone(old);
 const rows=normalizeTrainRows(old);
 assert.equal(rows.length,14);assert.equal(new Set(rows.map(trainKey)).size,14);
 assert.equal(rows[0].playerKey,'first');assert.equal(rows[0].reason,'Original reason');assert.equal(rows[0].status,'excused');
 assert.equal(rows[1].playerKey,'');assert.equal(rows[1].award,'Golden Hammer Award');assert.equal(rows[3].award,'Alliance Rotation');assert.deepEqual(old,before);
});
test('both slots survive save/load normalization with independent reasons and attendance',()=>{
 const rows=normalizeTrainRows([{day:2,slot:1,playerKey:'first',reason:'First award',status:'completed'},{day:2,slot:2,playerKey:'second',reason:'Second award',status:'no-show'}]);
 const saved=normalizeTrainRows(JSON.parse(JSON.stringify(rows)));
 assert.equal(saved[4].reason,'First award');assert.equal(saved[5].reason,'Second award');assert.equal(saved[5].status,'no-show');assert.equal(saved[5].playerKey,'second');
});
test('duplicate or purchased slots cannot silently replace alliance assignments',()=>{
 assert.throws(()=>normalizeTrainRows([{day:0},{day:0,slot:1}]),/Duplicate/);
 assert.throws(()=>normalizeTrainRows([{day:0,slot:3}]),/Invalid/);
});
test('daily announcements list both trains and reminders target the requested slot',()=>{
 const args={week:'2026-12-07',players:[{key:'a',name:'Player A'},{key:'b',name:'Player B'}],rows:[{day:0,slot:1,playerKey:'a'},{day:0,slot:2,playerKey:'b'}]};
 const daily=buildTrainMessage({...args,kind:'daily'});
 assert.match(daily,/Alliance Awards Train - Player A/);assert.match(daily,/Alliance Rotation Train - Player B/);assert.doesNotMatch(daily,/Purchased:|VIP:/);
 const reminder=buildTrainMessage({...args,kind:'conductor',slot:2});assert.match(reminder,/Hi Player B/);assert.match(reminder,/Alliance Rotation Train/);assert.doesNotMatch(reminder,/Player A/);
});

import {saveTrainSetting,validDays} from '../train-settings.mjs';
import {readFileSync} from 'node:fs';
test('only Trains offers the cooldown setting, with a direct link and no fixed week',()=>{
 const hub=readFileSync(new URL('../alliance-hub.js',import.meta.url),'utf8');
 const trains=readFileSync(new URL('../train-dashboard.js',import.meta.url),'utf8');
 assert.doesNotMatch(hub,/trainSettingsForm|loadTrainSettings|train-cooldown-days|nova-train-settings|Manage the conductor cooldown/);
 assert.match(trains,/\['Rules','Settings'\]\.includes\(startTab\)/);
 assert.match(trains,/card\('Alliance Awards Train','cooldownDays'/);
});
test('a cooldown save omits VIP and draft data and requires a confirmed revision',async()=>{
 const initial={canConfigure:true,cooldownDays:14,settingsRevision:3,defaultVipPlayerKey:'leader'};
 let count=0;
 const call=async request=>{
  count++;
  assert.deepEqual(request,{action:'train-save',settings:{revision:3,cooldownDays:0}});
  return {cooldownDays:0,settingsRevision:4,defaultVipPlayerKey:'leader'};
 };
 for(const bad of [-1,'',null,NaN,1.5,366])await assert.rejects(saveTrainSetting(call,initial,'cooldownDays',bad),/whole number/);
 assert.equal(validDays(365),true);
 await assert.rejects(saveTrainSetting(call,{...initial,canConfigure:false},'cooldownDays',7),/owner/);
 assert.equal(count,0);
 const saved=await saveTrainSetting(call,initial,'cooldownDays',0);
 assert.deepEqual(saved,{cooldownDays:0,settingsRevision:4});
 const next=await saveTrainSetting(async({settings})=>{
  assert.deepEqual(settings,{revision:4,cooldownDays:0,defaultVipPlayerKey:''});
  return {cooldownDays:0,settingsRevision:5,defaultVipPlayerKey:null};
 },{...initial,...saved},'defaultVipPlayerKey','');
 assert.equal(next.defaultVipPlayerKey,null);
 await assert.rejects(saveTrainSetting(async()=>initial,initial,'cooldownDays',7),/Reload/);
 assert.equal(initial.cooldownDays,14);
});

import {initialSeat,setDraftVip} from '../train-ledger.mjs';
import {withDefaultVips} from '../train-rotation.mjs';

test('preview and review change only the requested day and VIP slot in the private draft',()=>{
 const published=normalizeTrainRows([{day:2,slot:1,playerKey:'a',name:'A',status:'completed',reason:'Top score'},
  {day:2,slot:2,playerKey:'b',name:'B',status:'scheduled'}]);
 const before=structuredClone(published);
 const rows=withDefaultVips(published,'default',true);
 const members=[{key:'one',name:'North'},{key:'two',name:'星星'}];
 assert.equal(initialSeat(published,'2026-12-07','2026-12-09'),'2-1');
 assert.ok(setDraftVip(rows,published[4],'one',members));
 assert.ok(setDraftVip(rows,published[5],'two',members));
 assert.equal(setDraftVip(rows,published[5],'two',members),false);
 assert.deepEqual(published,before);
 assert.deepEqual(rows[4],{...before[4],vipPlayerKey:'one',vipName:'North'});
 assert.deepEqual(rows[5],{...before[5],vipPlayerKey:'two',vipName:'星星'});
 assert.ok(rows.filter(r=>r.day!==2).every(r=>r.vipPlayerKey==='default'));
 assert.ok(setDraftVip(rows,published[4],'',members));
 const reloaded=withDefaultVips(normalizeTrainRows(rows),'another-default',true);
 assert.equal(reloaded[4].vipPlayerKey,'');assert.equal(reloaded[4].vipName,null);
 assert.equal(reloaded[5].vipPlayerKey,'two');
 assert.throws(()=>setDraftVip(rows,published[5],'unknown',members));
 assert.throws(()=>setDraftVip(rows,{day:7,slot:2},'one',members));
});

test('editing a VIP leaves the imported assignment and all other seats intact',()=>{
 const rows=normalizeTrainRows([{day:0,playerKey:'conductor',vipPlayerKey:'legacy',vipName:'Former member',reason:'Imported'}]);
 const before=structuredClone(rows);
 assert.equal(setDraftVip(rows,before[0],'legacy',[]),false);
 assert.deepEqual(rows,before);
 assert.ok(setDraftVip(rows,{day:0},'current',[{key:'current',name:'Member'}]));
 assert.deepEqual(rows.slice(1),before.slice(1));
 assert.equal(rows[0].reason,'Imported');assert.equal(rows[0].playerKey,'conductor');
 assert.ok(setDraftVip(rows,before[0],'legacy',[]));
 assert.deepEqual(rows,before);
});

import {standoutCaption,standoutChoices} from '../train-ledger.mjs';
import {suggestionReason} from '../train-awards-picker.mjs';
test('Wednesday and Friday show brief Standout reasons while retaining full suggestion evidence',()=>{
 const cases=[
  [{metric:'stars',wins:[{title:'Star of Desert Storm',value:123456,unit:'Points'}]},'Desert Storm performance'],
  [{metric:'vs',vs:181380452},'VS performance'],
  [{metric:'stars',wins:[{title:'Alliance Champion',value:1,unit:'#'}]},'VS performance'],
  [{metric:'stars',wins:[{title:'Divine Healer',value:42,unit:'Units'}]},'Divine Healer'],
  [{metric:'donations',donations:40900},'Alliance donations'],
  [{metric:'wait',last:'2026-08-03'},'Time since last award']
 ];
 for(const day of [2,4])for(const [candidate,expected] of cases){
  const reason=suggestionReason(candidate,'win','2026-12-14');
  const row=normalizeTrainRows([{day,slot:1,playerKey:'x',reason,selectionSource:'suggested-award'}])[day*2];
  assert.equal(standoutCaption(row),expected);
  assert.equal(row.reason,reason);
  assert.equal(standoutCaption({...row,playerKey:''}),'');
  assert.equal(standoutCaption({...row,slot:2}),'');
  assert.equal(standoutCaption({...row,day:0}),'');
  assert.equal(standoutCaption({...row,award:'Special award'}),'');
 }
});
test('Standout captions handle personal notes, blank picks and one-tap choices',()=>{
 const show=reason=>standoutCaption({day:2,slot:1,award:'Alliance Standout',playerKey:'x',reason});
 assert.equal(show('   '),'');
 assert.equal(show('DS'),'Desert Storm performance');
 assert.equal(show('Helping new members'),'Helping new members');
 for(const label of standoutChoices)assert.equal(show(label),label);
 assert.equal(show('🌟'.repeat(45)),'🌟'.repeat(37)+'…');
});

import {trainToday,localDeparture,byDeparture,departureDay} from '../train-departures.mjs';
import {awardSuggestion} from '../train-awards-plan.mjs';
import {leadershipRoster} from '../train-settings.mjs';
import {completionControl} from '../train-attendance.mjs';

test('public timings move without changing the reward, VIP or completion identity',()=>{
 const week='2026-12-14';
 const rows=normalizeTrainRows([{day:0,slot:1,playerKey:'a',name:'Alpha',reason:'VS winner',vipPlayerKey:'v',vipName:'VIP',departureIndex:5},
  {day:2,slot:2,playerKey:'b',name:'Beta',departureIndex:0}]);
 const original=structuredClone(rows);
 const reminder=buildTrainMessage({week,rows,kind:'conductor',day:2,slot:2});
 assert.match(reminder,/Hi Alpha.*Awards Train.*Wednesday/);
 assert.match(reminder,/06:00 server time/);assert.match(reminder,/VIP: VIP/);assert.match(reminder,/Reason: VS winner/);
 const all=buildTrainMessage({week,rows});
 assert.match(all,/Monday\n00:00 · Alliance Rotation Train - Beta/);
 assert.match(all,/06:00 · Alliance Awards Train - Alpha/);
 assert.deepEqual(rows,original);
 const moved=[...rows].sort(byDeparture);
 assert.equal(trainKey(moved[0]),'2-2');assert.equal(departureDay(moved[5]),2);
 for(const row of [rows[0],rows[5]])assert.equal(completionControl(row,{published:row,week,today:week,supported:true}).disabled,row===rows[0]);
});
test('local times follow server UTC−2 across date boundaries and seasonal offsets',()=>{
 assert.match(localDeparture('2026-12-14',0,'America/Los_Angeles'),/Mon.*18:00/);
 assert.match(localDeparture('2026-12-14',1,'Asia/Seoul'),/Tue.*17:00/);
 assert.match(localDeparture('2026-07-06',0,'America/Los_Angeles'),/Mon.*19:00/);
 assert.match(localDeparture('2026-12-21',13,'UTC'),/Mon.*08:00/);
 assert.equal(trainToday(Date.parse('2026-12-22T01:59:59Z')),'2026-12-20');
 assert.equal(trainToday(Date.parse('2026-12-22T02:00:00Z')),'2026-12-21');
 assert.equal(trainToday(Date.parse('2026-12-29T01:59:59Z')),'2026-12-27');
 assert.equal(trainToday(Date.parse('2026-12-29T02:00:00Z')),'2026-12-28');
 for(const zone of ['',null,'Unknown'])assert.equal(localDeparture('2026-12-14',0,zone),'—');
});
test('weekend cycle uses the supplied order, wraps to the first name and ignores weekday wins',()=>{
 const order=Array.from({length:14},(_,i)=>String(i+1));
 const roster=order.map(key=>({key,rank:'R4',lastTrain:key==='12'?'2026-12-18':null})).reverse();
 for(const [week,sat,sun] of [['2026-12-14','12','13'],['2026-12-21','14','1'],['2026-12-28','2','3']]){
  const players=leadershipRoster(roster,{},order,week);
  assert.equal(awardSuggestion(players,5).player.key,sat);
  assert.equal(awardSuggestion(players,6).player.key,sun);
 }
});

import {weekendSwap} from '../train-awards-plan.mjs';
test('Sunday swaps wrap the cycle, respect holds and require a consistent saved pair',()=>{
 const order=Array.from({length:14},(_,i)=>String(i+1));
 const roster=order.map(key=>({key,name:key,rank:'R4'}));
 const plan=(week,rows,adjacentAwards,holdOver=[])=>weekendSwap(leadershipRoster(roster,{},order,week),6,{week,rows,adjacentAwards,holdOver});
 const current='2026-12-14',next='2026-12-21';
 const rows=[{day:4,slot:1,playerKey:'13'}];
 assert.equal(plan(current,rows,[]).player.key,'1');
 assert.ok(plan(current,rows,[],[{week:'2026-12-07',playerKey:'1'}]).review);
 assert.ok(plan(current,rows,[{week:next,day:0,playerKey:'13'}]).review);
 assert.ok(plan(current,rows.concat({day:5,slot:1,playerKey:'1'}),[]).review);
 const saved=[...rows,{day:6,playerKey:'1'}].map(r=>({...r,week:current,published:false}));
 assert.equal(plan(next,[],saved).player.key,'13');
 assert.ok(plan(next,rows,saved).review);
 assert.ok(plan(next,[],saved.concat({...saved[1],published:true})).review);
 assert.equal(plan(next,[],saved.slice(1)),null);
 assert.equal(plan(current,[{day:4,slot:2,playerKey:'13'}],[]),null);
});

import {buildTrainPromo} from '../train-promo-export.mjs';
test('custom clocks follow destinations in a swapped week, reminders, exports and local preview',()=>{
 const week='2026-12-28';
 const rows=normalizeTrainRows([
  {day:0,slot:1,departureIndex:3,departureTime:'23:57',playerKey:'a',name:'Alpha',vipPlayerKey:'v',vipName:'Vera'},
  {day:1,slot:2,departureIndex:0,departureTime:'01:17',playerKey:'b',name:'Bee'}
 ]);
 const before=structuredClone(rows);
 assert.match(buildTrainMessage({week,rows}),/Monday\n01:17 · Alliance Rotation Train - Bee/);
 assert.match(buildTrainMessage({week,rows,kind:'daily',day:1}),/23:57 · Alliance Awards Train - Alpha/);
 const reminder=buildTrainMessage({week,rows,day:1,slot:2,kind:'conductor'});
 assert.match(reminder,/Hi Alpha.*Tuesday[\s\S]*23:57 server time[\s\S]*VIP: Vera/);
 assert.doesNotMatch(reminder,/06:00|reset/);
 assert.equal(localDeparture(week,3,'UTC','en','23:57'),'Thu 01:57');
 assert.deepEqual(buildTrainPromo({week,published:{rows}}).times.slice(0,4),['01:17','06:00','00:00','23:57']);
 assert.deepEqual(rows,before);
});

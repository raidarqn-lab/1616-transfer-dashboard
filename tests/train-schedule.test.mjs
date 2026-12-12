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

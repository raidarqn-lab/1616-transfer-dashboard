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

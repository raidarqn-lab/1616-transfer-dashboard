import assert from 'node:assert/strict';
import test from 'node:test';
import {intelReadings,intelWindow,playerGrowth,summarizeGrowth} from '../player-growth-core.mjs';
const now=Date.parse('2026-12-19T18:00:00Z');
const metric='total-power';
const point=(days,value)=>({value,observedAt:new Date(now-days*86400000).toISOString()});
test('individual power may drop, recover, and change twice in a day without touching THP',()=>{
 const record={current:{totalHeroPower:999999,power:123,updatedAt:point(0).observedAt},
  scoutStats:{powerHistory:[point(0,250000000),point(1,250000000),point(.5,210000000),point(-1,299999999)]}};
 const series=intelReadings(record,metric,now);
 assert.deepEqual(series.map(p=>p.change),[null,-40000000,40000000]);
 assert.equal(playerGrowth({},record,{metric,now}).delta,0);
 assert.equal(playerGrowth({gamePower:333,power:444},{current:record.current},{metric,now}).current,null);
});
test('Scout kills keep prior Passport history, same-time precedence, real zero and a lower counter',()=>{
 const record={history:[{savedAt:point(10).observedAt,data:{kills:0}},{savedAt:point(9).observedAt,data:{kills:19}}],
  current:{updatedAt:point(0).observedAt,kills:190},
  scoutStats:{kills:[point(9,40),point(8,100),point(5,0),point(1,12),point(1,12)]}};
 const points=intelReadings(record,'kills',now);
 assert.deepEqual(points.map(p=>p.value),[0,40,100,0,12]);
 assert.deepEqual(points.map(p=>p.change),[null,40,60,null,12]);
 const row=playerGrowth({},record,{metric:'kills',now});
 assert.equal(row.state,'reset');assert.equal(row.current,12);assert.equal(summarizeGrowth([row]).delta,null);
});
test('window uses the preceding measured baseline, never a future or invented point',()=>{
 const record={scoutStats:{powerHistory:[point(11,240),point(8,256),point(2,239),point(0,212)]}};
 const series=intelReadings(record,metric,now);
 assert.deepEqual(intelWindow(series,7,now).map(p=>p.value),[256,239,212]);
 assert.equal(playerGrowth({},record,{metric,days:7,now}).delta,-44);
 assert.equal(playerGrowth({},record,{metric,days:90,now}).delta,null);
 assert.deepEqual(intelWindow(series,7,now+10*86400000),[]);
});

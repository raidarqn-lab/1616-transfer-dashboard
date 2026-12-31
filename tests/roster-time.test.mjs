import test from 'node:test';
import assert from 'node:assert/strict';
import {localTime,playerClock} from '../roster-time.mjs';
test('local clocks use saved zones, fractional offsets and daylight saving boundaries',()=>{
 const before=new Date('2026-03-08T06:59:00Z'),after=new Date(+before+60000);
 assert.equal(localTime('America/New_York',before),'01:59');
 assert.equal(localTime('America/New_York',after),'03:00');
 assert.equal(localTime('Asia/Kathmandu',after),'12:45');
 assert.equal(localTime('UTC',new Date('2026-01-01T00:00:00Z')),'00:00');
 for(const zone of [undefined,null,'','bad/zone'])assert.equal(localTime(zone),'—');
 const el=(_,textContent)=>({textContent,style:{}});
 assert.equal(playerClock(el,{server:'1615',rosterTimezone:'UTC'}).textContent,'—');
});

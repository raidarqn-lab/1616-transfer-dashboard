import test from 'node:test';
import assert from 'node:assert/strict';
import {bannerAbsences,alertRef} from '../profile-alerts.mjs';
test('The profile includes current absences and starts through the 14th game day, even over New Year',()=>{
 const today='2026-12-25';
 const dates=['2027-01-09','2027-01-08','2026-12-26','2026-12-24'];
 const records=[...dates.map(start=>({start,end:start})),{start:'2026-12-21',end:today},
  {start:today,end:today,cancelled:true},{start:today,end:'bad'},{start:today,end:'2026-12-24'}];
 assert.deepEqual(bannerAbsences(records,today).map(r=>r.start),['2026-12-21','2026-12-26','2027-01-08']);
 assert.deepEqual(bannerAbsences(records,'2027-01-10'),[]);
});
test('Manual and computed flags track the underlying incident without depending on score or sort order',()=>{
 assert.equal(alertRef({id:'123'}),'123');
 const row={automatic:true,day:'2026-12-15',category:'vs',value:99};
 assert.equal(alertRef(row),'auto:2026-12-15:vs');
 assert.equal(alertRef({...row,value:101}),alertRef(row));
 assert.notEqual(alertRef({...row,category:'donations'}),alertRef(row));
});

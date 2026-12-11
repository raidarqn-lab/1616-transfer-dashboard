import test from 'node:test';
import assert from 'node:assert/strict';
import {completionControl,rotationCompletionCandidates} from '../train-attendance.mjs';
const row={day:3,slot:2,playerKey:'member',status:'scheduled'};
const context={week:'2026-12-07',today:'2026-12-10',published:row,supported:true};
test('a published train can be completed on its scheduled game day and undone later',()=>{
 assert.deepEqual(completionControl(row,context),{disabled:false,reason:'',label:'Mark completed',status:'completed'});
 const completed={...row,status:'completed'};
 assert.equal(completionControl(completed,{...context,published:completed}).status,'scheduled');
 assert.equal(completionControl(completed,{...context,published:completed}).disabled,false);
});
test('future, unassigned, unpublished and changed conductors cannot be completed',()=>{
 for(const [candidate,changes] of [[row,{today:'2026-12-09'}],[{...row,playerKey:''},{}],[row,{published:null}],[row,{published:{...row,playerKey:'someone-else'}}]]){
  const result=completionControl(candidate,{...context,...changes});assert.equal(result.disabled,true);assert.ok(result.reason);
 }
});
test('quick attendance waits for edits and never overrides conflicting attendance',()=>{
 for(const changes of [{dirty:true},{supported:false},{published:{...row,status:'no-show'}}])assert.equal(completionControl(row,{...context,...changes}).disabled,true);
 for(const status of ['no-show','excused'])assert.equal(completionControl({...row,status},{...context,published:{...row,status}}).disabled,true);
});
test('confirm all includes only due, published, scheduled Rotation conductors',()=>{
 const rows=[{...row,day:0},{...row,day:1,status:'completed'},{...row,day:2,status:'no-show'},row,{...row,day:4},{...row,day:0,slot:1},{...row,day:2,slot:2,playerKey:''}];
 const bulkContext={...context,published:{rows}};
 assert.deepEqual(rotationCompletionCandidates(rows,bulkContext).map(r=>r.day),[0,3]);
 assert.deepEqual(rotationCompletionCandidates(rows,{...bulkContext,dirty:true}),[]);
 assert.deepEqual(rotationCompletionCandidates(rows,{...bulkContext,published:null}),[]);
});

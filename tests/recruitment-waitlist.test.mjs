import test from 'node:test';
import assert from 'node:assert/strict';
import {entryDraft,entryValues,requestOrder,selectWaitlist,movePriority,mutationSignature,validRequestDate,localRequestDate,snapshotIsValid} from '../recruitment-waitlist-core.mjs';

const entries=[
  {id:'a',name:'First Ask',currentAlliance:'WaE',server:1616,hq:35,power:240000000,requestDate:'2026-11-20',createdAt:'2026-12-01T01:00:00Z',status:'waiting',revision:1,notes:[]},
  {id:'b',name:'Second Ask',currentAlliance:'NvEM',server:1616,requestDate:'2026-11-22',createdAt:'2026-12-01T02:00:00Z',status:'waiting',revision:1,notes:[]},
  {id:'c',name:'Already Joined',currentAlliance:'NvSP',requestDate:'2026-11-01',createdAt:'2026-12-01T00:00:00Z',status:'joined',revision:2,notes:[]}
];
test('custom priority never changes oldest-request order or dates',()=>{
  const priority=['b','a'],reordered=movePriority(priority,'a',0);
  assert.deepEqual(reordered,['a','b']);assert.deepEqual(priority,['b','a']);
  assert.deepEqual(selectWaitlist(entries,priority).map(item=>item.id),['a','b']);
  assert.deepEqual(selectWaitlist(entries,priority,{mode:'priority'}).map(item=>item.id),['b','a']);
  assert.equal(entries[0].requestDate,'2026-11-20');
});
test('corrected request date changes chronological order, preserves priority',()=>{
  const updated=entries.map(entry=>entry.id==='b'?{...entry,requestDate:'2026-11-19'}:entry),priority=['a','b'];
  assert.deepEqual(selectWaitlist(updated,priority).map(item=>item.id),['b','a']);
  assert.deepEqual(selectWaitlist(updated,priority,{mode:'priority'}).map(item=>item.id),['a','b']);
});
test('archives and search do not enter active ranking',()=>{
  assert.deepEqual(selectWaitlist(entries,['b','a'],{archived:true}).map(item=>item.id),['c']);
  assert.deepEqual(selectWaitlist(entries,['b','a'],{query:'nvem'}).map(item=>item.id),['b']);
});
test('request ordering has stable timestamp and ID tie breaks',()=>{
  const tied=entries.slice(0,2).map(entry=>({...entry,requestDate:'2026-11-20'}));
  assert.deepEqual(requestOrder(tied.reverse()).map(item=>item.id),['a','b']);
});
test('power converts between editable millions and absolute storage without dropping optional fields',()=>{
  const draft=entryDraft(entries[0]);assert.equal(draft.power,'240');assert.equal(entryValues(draft).power,240000000);
  const minimal=entryValues({id:'new',revision:0,name:' Player ',currentAlliance:'',server:'',hq:'',power:'',requestDate:'2026-12-07'});
  assert.equal(minimal.name,'Player');assert.equal(minimal.server,null);assert.equal(minimal.hq,null);assert.equal(minimal.power,null);
});
test('invalid dates and fields fail before saving',()=>{
  assert.equal(validRequestDate('2026-02-30'),false);assert.equal(validRequestDate('2028-02-29'),true);
  assert.throws(()=>entryValues({...entryDraft(entries[0]),hq:'35.5'}),/HQ/);
  assert.throws(()=>entryValues({...entryDraft(entries[0]),power:'-1'}),/power/);
  assert.throws(()=>entryValues({...entryDraft(entries[0]),requestDate:'2026-02-30'}),/request date/);
});
test('new request defaults use the browser local calendar date',()=>{
  assert.equal(localRequestDate(new Date(2026,11,7,0,10)),'2026-12-07');
});
test('malformed snapshots cannot replace a verified list',()=>{
  assert.equal(snapshotIsValid({entries,priorityOrder:['a','b'],orderRevision:2}),true);
  assert.equal(snapshotIsValid({entries:[{...entries[0],requestDate:'2026-02-30'}],priorityOrder:['a'],orderRevision:1}),false);
});
test('uncertain writes retry once, but later archive/restore cycles use new intents',()=>{
  const archive={operation:'archive',id:'a',revision:1,status:'joined'};
  assert.equal(mutationSignature(archive),mutationSignature({...archive}));
  assert.notEqual(mutationSignature(archive),mutationSignature({...archive,revision:3}));
  const reorder={operation:'reorder',orderRevision:1,priorityOrder:['b','a']};
  assert.notEqual(mutationSignature(reorder),mutationSignature({...reorder,orderRevision:3}));
  const note={operation:'note',id:'a',revision:1,body:'Follow up tomorrow'};
  assert.equal(mutationSignature(note),mutationSignature({...note,revision:2}));
  assert.notEqual(mutationSignature(note),mutationSignature({...note,body:'Different note'}));
});

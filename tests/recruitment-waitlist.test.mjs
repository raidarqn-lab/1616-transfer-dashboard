import test from 'node:test';
import assert from 'node:assert/strict';
import {entryDraft,entryValues,requestOrder,selectWaitlist,movePriority,mutationSignature,validRequestDate,localRequestDate,snapshotIsValid,playerSummary,contactMatchDetails,duplicateWaitingEntry,contactsResultIsValid,safeAvatarUrl} from '../recruitment-waitlist-core.mjs';

const entries=[
  {id:'a',playerKey:'player-a',name:'First Ask',aliases:['First Alias'],previousNames:['Former First','New Contact'],currentAlliance:'WaE',server:1616,hq:35,power:240000000,requestDate:'2026-11-20',createdAt:'2026-12-01T01:00:00Z',status:'waiting',revision:1,notes:[]},
  {id:'b',playerKey:'player-b',name:'Second Ask',currentAlliance:'NvEM',server:1616,requestDate:'2026-11-22',createdAt:'2026-12-01T02:00:00Z',status:'waiting',revision:1,notes:[]},
  {id:'c',playerKey:'player-c',name:'Already Joined',currentAlliance:'NvSP',requestDate:'2026-11-01',createdAt:'2026-12-01T00:00:00Z',status:'joined',revision:2,notes:[]}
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
test('saves only the stable contact key and request date, not editable profile fields',()=>{
  const draft=entryDraft(entries[0]);
  assert.equal(draft.entryMode,'contact');
  assert.deepEqual(entryValues({...draft,name:'Wrong Player',server:999,power:1,hq:1,currentAlliance:'Other'}),{id:'a',revision:1,entryMode:'contact',playerKey:'player-a',requestDate:'2026-11-20'});
  assert.equal(playerSummary(entries[0]),'[WaE] · HQ 35 · 240M Total Power');
  assert.equal(playerSummary({...entries[0],server:999}),playerSummary(entries[0]));
});
test('a real contact selection and valid date are required before saving',()=>{
  assert.equal(validRequestDate('2026-02-30'),false);assert.equal(validRequestDate('2028-02-29'),true);
  assert.throws(()=>entryValues({...entryDraft(),name:'Manually Typed Name'}),/Choose a player from Contacts/);
  assert.throws(()=>entryValues({...entryDraft(entries[0]),requestDate:'2026-02-30'}),/request date/);
});
test('waitlist filters aliases and historical names, without treating server as search content',()=>{
  assert.deepEqual(selectWaitlist(entries,['a','b'],{query:'first alias'}).map(item=>item.id),['a']);
  assert.deepEqual(selectWaitlist(entries,['a','b'],{query:'former first'}).map(item=>item.id),['a']);
  assert.deepEqual(selectWaitlist(entries,['a','b'],{query:'New Contact'}),[]);
  assert.deepEqual(selectWaitlist(entries,['a','b'],{query:'1616'}),[]);
  assert.equal(contactMatchDetails(entries[0],'first'),'Alias: First Alias · Previous Name: Former First');
  assert.equal(contactMatchDetails(entries[0],'New Contact'),'');
});
test('duplicate guards compare stable player keys, allow an existing request and ignore archives',()=>{
  assert.equal(duplicateWaitingEntry(entries,'player-a').id,'a');
  assert.equal(duplicateWaitingEntry(entries,'player-a','a'),null);
  assert.equal(duplicateWaitingEntry(entries,'player-c'),null);
  assert.equal(duplicateWaitingEntry(entries,''),null);
});
test('contact result validation rejects malformed results and unsafe avatar URLs',()=>{
  assert.equal(contactsResultIsValid({contacts:entries.slice(0,2),page:0,hasMore:false}),true);
  assert.equal(contactsResultIsValid({contacts:[{name:'Manual Name'}],page:0,hasMore:false}),false);
  assert.equal(contactsResultIsValid({contacts:[],page:-1,hasMore:false}),false);
  assert.equal(safeAvatarUrl('https://lastwar-cdn.akamaized.net/avatar.png'),'https://lastwar-cdn.akamaized.net/avatar.png');
  assert.equal(safeAvatarUrl('https://lastwar-cdn.akamaized.net.example.com/avatar.png'),'');
  assert.equal(safeAvatarUrl('javascript:alert(1)'),'');
  assert.equal(safeAvatarUrl('data:image/svg+xml;base64,PHN2Zz4='),'');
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

test('manual names save without a contact key or any retained contact identity',()=>{
  const draft={...entryDraft(),id:'manual',entryMode:'manual',name:' Secret Prospect ',playerKey:'leftover-contact',contact:{name:'Real Contact',avatarUrl:'secret-photo'},currentAlliance:'',hq:'',power:'',aliases:['Real Alias'],requestDate:'2026-12-07'};
  assert.deepEqual(entryValues(draft),{id:'manual',revision:0,entryMode:'manual',requestDate:'2026-12-07',name:'Secret Prospect',currentAlliance:'',hq:null,power:null});
  assert.equal(playerSummary({name:'Secret Prospect',entryMode:'manual'}),'No additional details');
});
test('manual entry validates optional details and stores total power in absolute units',()=>{
  const draft={...entryDraft(),entryMode:'manual',name:'Prospect A',currentAlliance:'WaE',hq:'35',power:'240.5'};
  assert.equal(entryValues(draft).power,240500000);
  assert.equal(entryValues(draft).hq,35);
  assert.throws(()=>entryValues({...draft,name:' '}),/name or confidential label/);
  assert.throws(()=>entryValues({...draft,name:'x'.repeat(121)}),/120/);
  assert.throws(()=>entryValues({...draft,currentAlliance:'x'.repeat(81)}),/80/);
  assert.throws(()=>entryValues({...draft,hq:'35.5'}),/HQ/);
  assert.throws(()=>entryValues({...draft,power:'-1'}),/total power/);
  assert.throws(()=>entryValues({...draft,power:'0.000000001'}),/total power/);
});
test('new requests default to contacts while existing unlinked requests remain editable manually',()=>{
  assert.equal(entryDraft().entryMode,'contact');
  const manual=entryDraft({...entries[0],playerKey:null,name:'Private Label'});
  assert.equal(manual.entryMode,'manual');assert.equal(manual.name,'Private Label');assert.equal(manual.power,'240');
  assert.equal(entryValues(manual).playerKey,undefined);
  const contactPayload=entryValues({...manual,entryMode:'contact',playerKey:'player-a'});
  assert.equal(contactPayload.name,undefined);assert.equal(contactPayload.playerKey,'player-a');
  assert.equal(manual.name,'Private Label'); // Switching the payload mode does not discard the manual draft.
});
test('manual requests never surface unrelated contact aliases in waitlist searches',()=>{
  const manual={...entries[0],playerKey:null,name:'Private Label'};
  assert.deepEqual(selectWaitlist([manual],['a'],{query:'First Alias'}),[]);
  assert.deepEqual(selectWaitlist([manual],['a'],{query:'Former First'}),[]);
  assert.equal(selectWaitlist([manual],['a'],{query:'private label'}).length,1);
});

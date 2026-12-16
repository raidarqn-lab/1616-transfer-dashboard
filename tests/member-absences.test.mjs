import {test} from 'node:test';
import assert from 'node:assert/strict';
import {serverDay,validDate,overlaps,absenceStatus,absencesForDay,validateAbsence} from '../member-absences-core.mjs';

const recorders=[{key:'lead',name:'Example Leader',rank:'R4'}];
const absence=(extra={})=>({id:'a',revision:1,playerKey:'member',start:'2026-12-06',end:'2026-12-09',reason:'Vacation',notes:'Private context',recorderKey:'lead',recorderName:'Example Leader',cancelled:false,...extra});
let moduleId=0;
async function makeStore(call){
 globalThis.window=new EventTarget();
 const module=await import(`../member-absences.mjs?test=${++moduleId}`);
 return module.createAbsenceStore(call);
}
const list=(records=[])=>({records,recorders,canEdit:true});

test('Away flags use inclusive calendar dates and the fixed UTC−2 server rollover year-round',()=>{
 assert.equal(serverDay('2026-12-07T01:59:59Z'),'2026-12-06');
 assert.equal(serverDay('2026-12-07T02:00:00Z'),'2026-12-07');
 assert.equal(serverDay('2026-07-07T01:59:59Z'),'2026-07-06');
 assert.equal(serverDay('2026-07-07T02:00:00Z'),'2026-07-07');
 assert.equal(absenceStatus(absence(),'2026-12-06'),'away');
 assert.equal(absenceStatus(absence(),'2026-12-09'),'away');
 assert.equal(absenceStatus(absence(),'2026-12-05'),'upcoming');
 assert.equal(absenceStatus(absence(),'2026-12-10'),'past');
 assert.equal(absenceStatus(absence({cancelled:true}),'2026-12-07'),'cancelled');
 assert.deepEqual(absencesForDay([absence(),absence({playerKey:'other'})],'member','2026-12-09').map(r=>r.id),['a']);
 assert.deepEqual(absencesForDay([absence({cancelled:true})],'member','2026-12-09'),[]);
});

test('date and overlap validation protects inclusive boundaries, other members, and edited records',()=>{
 assert.equal(validDate('2026-02-30'),false);
 assert.equal(validDate('2028-02-29'),true);
 assert.equal(validDate('2026-2-06'),false);
 const draft=absence({id:null,revision:0,start:'2026-12-09',end:'2026-12-11'});
 assert.equal(overlaps(absence(),draft),true);
 assert.throws(()=>validateAbsence(draft,{recorders,records:[absence()]}),/overlap/);
 assert.doesNotThrow(()=>validateAbsence(draft,{recorders,records:[absence({cancelled:true}),absence({playerKey:'other'})]}));
 assert.doesNotThrow(()=>validateAbsence(absence({end:'2026-12-11'}),{recorders,records:[absence()]}));
 assert.throws(()=>validateAbsence(absence({end:'2026-12-05'}),{recorders}),/on or after/);
 assert.throws(()=>validateAbsence(absence({recorderKey:'former-leader'}),{recorders}),/current leadership/);
 assert.throws(()=>validateAbsence(absence({notes:'x'.repeat(2001)}),{recorders}),/2,000/);
 assert.throws(()=>validateAbsence(absence({revision:-1}),{recorders}),/Reload/);
});

test('list loading coalesces, a synchronous connection error settles, and retry recovers',async()=>{
 let calls=0,release;
 const store=await makeStore(()=>{calls++;return new Promise(resolve=>release=resolve);});
 const first=store.load(),second=store.load();
 await Promise.resolve();assert.equal(calls,1);assert.equal(store.loading,true);
 release(list());await Promise.all([first,second]);assert.equal(store.ready,true);assert.equal(store.loading,false);
 store.setCall(()=>{throw Error('Connection lost');});
 await store.refresh();assert.equal(store.error,'Connection lost');assert.equal(store.loading,false);
 await assert.rejects(store.save(absence({id:null,revision:0})),/Reload availability/);
 store.setCall(()=>list());await store.refresh();assert.equal(store.error,'');assert.equal(store.ready,true);
});

test('save and cancel preserve revision checks and publish only a member/id notification',async()=>{
 const calls=[],events=[];
 const store=await makeStore(async args=>{
  calls.push(args);
  if(args.action==='hub-content-list')return list();
  if(args.operation==='save')return {ok:true,record:absence({...args,id:'a',revision:1})};
  return {ok:true,record:absence({cancelled:true,revision:2})};
 });
 window.addEventListener('nova-member-absences-updated',event=>events.push(event.detail));
 await store.load();let notices=0;store.subscribe(()=>notices++);
 const saved=await store.save(absence({id:null,revision:0}));
 assert.equal(calls[1].revision,0);assert.equal(calls[1].operation,'save');
 assert.equal(store.forPlayer('member','2026-12-06').length,1);assert.equal(saved.revision,1);
 await store.cancel(saved);
 assert.equal(calls[2].revision,1);assert.equal(calls[2].operation,'cancel');
 assert.equal(store.history('member')[0].revision,2);assert.equal(store.history('member')[0].cancelled,true);
 assert.deepEqual(store.forPlayer('member','2026-12-06'),[]);
 assert.deepEqual(events,[{playerKey:'member',id:'a'},{playerKey:'member',id:'a'}]);assert.equal(notices,2);
});

test('a conflicting save/cancel leaves prior records intact and a late list cannot undo a save',async()=>{
 const store=await makeStore(()=>list([absence()]));await store.load();
 store.setCall(()=>({error:'Changed by another leader. Reload before saving.'}));
 await assert.rejects(store.save(absence()),/Changed by another leader/);
 await assert.rejects(store.cancel(absence()),/Changed by another leader/);
 assert.equal(store.history('member')[0].revision,1);
 let release;
 store.setCall(args=>args.action==='hub-content-list'?new Promise(resolve=>release=resolve):({ok:true,record:absence({end:'2026-12-12',revision:2})}));
 const refreshing=store.refresh();await Promise.resolve();
 await store.save(absence({end:'2026-12-12'}));
 release(list([absence()]));await refreshing;
 assert.equal(store.history('member')[0].revision,2);assert.equal(store.history('member')[0].end,'2026-12-12');
 store.clear();assert.equal(store.ready,false);assert.deepEqual(store.records,[]);assert.deepEqual(store.recorders,[]);
});

test('away refreshes follow visible panels and coalesce focus and visibility events',async t=>{
 const {installAbsenceFlags}=await import('../member-absence-flags.mjs');
 t.mock.timers.enable({apis:['Date','setInterval'],now:100000});
 const store=await makeStore(()=>{reads++;return list();});
 let hidden=true,reads=0;
 const control={matches:()=>true,parentElement:{closest:()=>hidden?{}:null}};
 const root={querySelectorAll:selector=>selector.includes('control')?[control]:[]};
 globalThis.document=Object.assign(new EventTarget(),{visibilityState:'visible'});
 globalThis.MutationObserver=class{observe(){}disconnect(){}};
 const dispose=installAbsenceFlags(store,root);
 t.after(()=>{dispose();delete globalThis.document;delete globalThis.MutationObserver;});
 const focus=()=>window.dispatchEvent(new Event('focus'));
 const flush=()=>new Promise(resolve=>setImmediate(resolve));
 focus();await flush();assert.equal(reads,0);
 hidden=false;focus();await flush();assert.equal(reads,1);
 document.dispatchEvent(new Event('visibilitychange'));focus();await flush();assert.equal(reads,1);
 hidden=true;t.mock.timers.tick(90000);await flush();assert.equal(reads,1);
 hidden=false;document.visibilityState='hidden';focus();await flush();assert.equal(reads,1);
 document.visibilityState='visible';document.dispatchEvent(new Event('visibilitychange'));await flush();assert.equal(reads,2);
 dispose();t.mock.timers.tick(90000);focus();await flush();assert.equal(reads,2);
});

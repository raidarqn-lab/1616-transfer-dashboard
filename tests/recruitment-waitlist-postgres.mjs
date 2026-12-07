import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';

const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
try {
 await db.exec(`
  create role anon;create role authenticated;
  create schema nova_evidence_private;
  create table nova_evidence_private.hub_staff(email text primary key,role text,alliances jsonb,status text);
  insert into nova_evidence_private.hub_staff values
   ('owner@test.invalid','master','[]','active'),('leader@test.invalid','r4','["NvSP"]','active'),
   ('other@test.invalid','r4','["NvEM"]','active'),('revoked@test.invalid','master','[]','revoked'),
   ('null@test.invalid',null,null,'active'),('null-alliance@test.invalid','r4',null,'active'),
   ('malformed@test.invalid','r4','{"NvSP":false}','active'),('string@test.invalid','r4','"NvSP"','active');
  create table nova_evidence_private.hub_audit(actor_email text,action text,subject text,detail jsonb);
  create function nova_evidence_private.admin_name(actor text) returns text language sql as
   $$select case when actor='leader@test.invalid' then 'Nikki' else 'Owner' end$$;
  create function public.nova_hub_store(action text,args jsonb) returns jsonb language plpgsql as
   $$begin return '{"existing":true}'::jsonb;end;$$;
  create schema transfer_private;
  create table transfer_private.portal_records(kind text,key text,payload jsonb);
  insert into transfer_private.portal_records values
   ('players','existing','{"name":"Existing member","rank":"R3","alliance":"NvSP"}'),
   ('train-weeks','existing','{"published":true}');
 `);
 const externalBefore=(await db.query('select * from transfer_private.portal_records order by kind,key')).rows;
 const sql=await readFile(new URL('../backend/recruitment-waitlist.sql',import.meta.url),'utf8');
 await db.exec(sql);await db.exec(sql);
 const call=async(action,patch={})=>(await db.query('select public.nova_hub_store($1,$2) result',
  [action,{kind:'recruitment-waitlist',alliance:'NvSP',staffEmail:'owner@test.invalid',...patch}])).rows[0].result;
 const write=patch=>call('hub-content-save',{mutationId:randomUUID(),...patch});
 const create=(patch={})=>write({operation:'save',id:randomUUID(),revision:0,name:'Applicant',
  currentAlliance:'WaE',server:1616,hq:35,power:230000000,requestDate:'2026-12-01',...patch});
 const error=async(promise,re)=>assert.match((await promise).error,re);
 const first=(snapshot,id)=>snapshot.entries.find(e=>e.id===id);

 assert.deepEqual(await call('hub-content-list'),{kind:'recruitment-waitlist',canEdit:true,entries:[],priorityOrder:[],orderRevision:0});
 for(const staffEmail of ['other@test.invalid','revoked@test.invalid','unknown@test.invalid','',
  'null@test.invalid','null-alliance@test.invalid','malformed@test.invalid','string@test.invalid']) {
  await error(call('hub-content-list',{staffEmail}),/leadership/i);
  await error(create({staffEmail}),/leadership/i);
 }
 await error(call('hub-content-list',{alliance:'NvEM'}),/belongs to NvSP/);
 assert.equal((await call('hub-content-list',{staffEmail:'leader@test.invalid'})).canEdit,true);
 const a=randomUUID(),b=randomUUID(),c=randomUUID();
 const createPayload={operation:'save',id:a,revision:0,mutationId:randomUUID(),name:'  CedarFox  ',
  currentAlliance:' NvEM ',server:1616,hq:35,power:238000000,requestDate:'2026-11-25',staffEmail:'LEADER@test.invalid'};
 let result=await write(createPayload);
 assert.equal(result.ok,true);assert.equal(first(result,a).name,'CedarFox');
 assert.equal(first(result,a).currentAlliance,'NvEM');assert.equal(first(result,a).revision,1);
 assert.deepEqual(result.priorityOrder,[a]);assert.equal(result.orderRevision,1);
 result=await write(createPayload);
 assert.equal(result.replayed,true);assert.equal(result.entries.length,1);assert.equal(result.orderRevision,1);
 await error(write({...createPayload,name:'Different'}),/identifier was already used/);
 await error(write({...createPayload,staffEmail:'owner@test.invalid'}),/identifier was already used/);
 await create({id:b,name:'SkyHarbor',requestDate:'2026-11-23',server:null,hq:null,power:null,currentAlliance:''});
 result=await create({id:c,name:'Orbit',requestDate:'2026-11-28'});
 assert.deepEqual(result.entries.map(e=>e.id),[b,a,c]);
 assert.deepEqual(result.priorityOrder,[a,b,c]);
 assert.equal(first(result,b).power,null);assert.equal(first(result,b).hq,null);

 // Invalid input must not mutate the queue or receipts/audit.
 const beforeInvalid=await call('hub-content-list');
 for(const patch of [{name:''},{name:'x'.repeat(121)},{name:{}},{currentAlliance:[]},{currentAlliance:'x'.repeat(81)}])
  await error(create(patch),/name|alliance/i);
 for(const server of [0,-1,100000,1.5,{},'1e4']) await error(create({server}),/server/);
 for(const hq of [0,-1,101,2.5,{},'Infinity']) await error(create({hq}),/HQ/);
 for(const power of [0,-1,1000000000001,{},'NaN','1e20']) await error(create({power}),/power/);
 for(const requestDate of ['2026-02-30','0000-01-01','2026-13-01','infinity','2026-2-01','2026-12-01T00:00:00Z'])
  await error(create({requestDate}),/date/);
 await error(create({mutationId:'bad'}),/Reopen/);
 await error(create({id:'bad'}),/Refresh/);
 await error(create({revision:-1}),/Refresh/);
 await error(write({operation:'delete'}),/valid waitlist action/);
 assert.deepEqual(await call('hub-content-list'),beforeInvalid);

 // Dates and rank are independent, with board-level optimistic concurrency.
 const orderPayload={operation:'reorder',mutationId:randomUUID(),orderRevision:result.orderRevision,priorityOrder:[c,a,b]};
 result=await write(orderPayload);assert.equal(result.ok,true);
 assert.deepEqual(result.priorityOrder,[c,a,b]);assert.deepEqual(result.entries.map(e=>e.id),[b,a,c]);
 assert.equal(result.orderRevision,4);
 assert.equal((await write(orderPayload)).replayed,true);
 await error(write({...orderPayload,mutationId:randomUUID(),priorityOrder:[a,b,c]}),/Another leader/);
 for(const priorityOrder of [[a,a,b],[a,b],[a,b,c,randomUUID()],[a,b,'bad'],{},[a,b,1]])
  await error(write({operation:'reorder',orderRevision:4,priorityOrder}),/Priority|complete|valid players/);
 const editPayload={operation:'save',id:a,revision:1,name:'New Cedar',currentAlliance:'NvEM',server:1616,hq:100,
  power:1000000000000,requestDate:'2026-11-01',mutationId:randomUUID()};
 result=await write(editPayload);assert.equal(result.ok,true);
 assert.equal(first(result,a).revision,2);assert.equal(first(result,a).hq,100);
 assert.deepEqual(result.entries.map(e=>e.id),[a,b,c]);assert.deepEqual(result.priorityOrder,[c,a,b]);
 assert.equal(result.orderRevision,4);
 await error(write({...editPayload,mutationId:randomUUID()}),/Another leader/);

 // Notes use the authenticated author's snapshot and never duplicate on retry.
 const notePayload={operation:'note',id:a,revision:2,body:'  Ready after weekly rewards.  ',
  author:'Forged',staffEmail:'leader@test.invalid',mutationId:randomUUID()};
 result=await write(notePayload);assert.equal(result.ok,true);assert.equal(first(result,a).revision,3);
 assert.equal(first(result,a).notes[0].author,'Nikki');
 assert.equal(first(result,a).notes[0].body,'Ready after weekly rewards.');
 assert.equal(first(result,a).notes[0].id,notePayload.mutationId);
 assert.match(first(result,a).notes[0].createdAt,/^202/);
 assert.equal((await write(notePayload)).replayed,true);
 assert.equal(first(await call('hub-content-list'),a).notes.length,1);
 await error(write({operation:'note',id:a,revision:2,body:'Other note'}),/Another leader/);
 for(const body of ['',{},'x'.repeat(2001)]) await error(write({operation:'note',id:a,revision:3,body}),/note/);

 // Archive retains notes/basic info; restore joins end without altering ask date.
 const archivePayload={operation:'archive',id:a,revision:3,status:'joined',mutationId:randomUUID()};
 result=await write(archivePayload);assert.equal(result.ok,true);
 assert.equal(first(result,a).status,'joined');assert.equal(first(result,a).revision,4);
 assert.equal(first(result,a).notes.length,1);assert.deepEqual(result.priorityOrder,[c,b]);
 assert.equal(result.orderRevision,5);
 assert.equal((await write(archivePayload)).replayed,true);
 await error(write({operation:'reorder',orderRevision:4,priorityOrder:[c,a,b]}),/Another leader/);
 await error(write({operation:'archive',id:b,revision:1,status:'waiting'}),/Joined or Withdrawn/);
 result=await write({operation:'restore',id:a,revision:4});
 assert.equal(first(result,a).status,'waiting');assert.equal(first(result,a).requestDate,'2026-11-01');
 assert.deepEqual(result.priorityOrder,[c,b,a]);assert.equal(result.orderRevision,6);
 await error(write({operation:'restore',id:a,revision:4}),/Another leader/);
 await error(write({operation:'restore',id:a,revision:5}),/already has that status/);
 const withdrawPayload={operation:'archive',id:a,revision:5,status:'withdrawn',mutationId:randomUUID()};
 result=await write(withdrawPayload);assert.equal(first(result,a).status,'withdrawn');
 const afterLaterChange=await write(createPayload);
 assert.equal(afterLaterChange.replayed,true);
 assert.equal(first(afterLaterChange,a).status,'withdrawn'); // current snapshot, not stale create response
 assert.equal(first(afterLaterChange,a).notes.length,1);

 const audit=(await db.query('select * from nova_evidence_private.hub_audit')).rows;
 assert.equal(audit.filter(e=>e.action==='recruitment-waitlist-note').length,1);
 assert.equal(audit.find(e=>e.action==='recruitment-waitlist-note').actor_email,'leader@test.invalid');
 assert.equal(audit[0].detail.previous,null);
 assert.equal(audit.filter(e=>e.action==='recruitment-waitlist-reorder').length,1);
 assert.deepEqual((await db.query('select * from transfer_private.portal_records order by kind,key')).rows,externalBefore);
 for(const role of ['anon','authenticated']) {
  for(const table of ['recruitment_waitlist','recruitment_waitlist_notes','recruitment_waitlist_order','recruitment_waitlist_receipts']) {
   assert.equal((await db.query("select has_table_privilege($1,$2,'select,insert,update,delete') allowed",[role,`nova_evidence_private.${table}`])).rows[0].allowed,false);
   assert.equal((await db.query('select relrowsecurity enabled from pg_class where oid=$1::regclass',[`nova_evidence_private.${table}`])).rows[0].enabled,true);
  }
  for(const fn of ['recruitment_waitlist_snapshot()','recruitment_waitlist_store(text,jsonb)'])
   assert.equal((await db.query("select has_function_privilege($1,$2,'execute') allowed",[role,`nova_evidence_private.${fn}`])).rows[0].allowed,false);
 }
 assert.deepEqual(await call('hub-content-list',{kind:'unrelated'}),{existing:true});
 assert.deepEqual(await call('unrelated-action'),{existing:true});
 // Reapplying the migration must preserve saved requests, custom order and notes.
 const final=await call('hub-content-list');await db.exec(sql);assert.deepEqual(await call('hub-content-list'),final);
 console.log('PASS: waitlist authorization, validation, request/priority independence, revisions, idempotent retries, author attribution, notes, archive/restore, audit, private privileges, migration repeatability and unchanged roster/train data.');
} finally {await db.close();}

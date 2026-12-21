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
 const legacy=randomUUID();
 // Start with the already-published schema: the contact migration must add its columns.
 await db.exec(`create table nova_evidence_private.recruitment_waitlist (
  id uuid primary key,name text not null,current_alliance text not null default '',server integer,hq integer,power numeric,
  request_date date not null,status text not null default 'waiting',revision bigint not null default 1,
  created_at timestamptz not null default clock_timestamp(),created_by text not null,
  updated_at timestamptz not null default clock_timestamp(),updated_by text not null);
  create table nova_evidence_private.recruitment_waitlist_order(singleton boolean primary key default true,priority_order uuid[] not null default '{}',revision bigint not null default 0);`);
 await db.query(`insert into nova_evidence_private.recruitment_waitlist(id,name,current_alliance,server,hq,power,request_date,revision,created_by,updated_by)
  values($1,'Legacy manual','WaE',1616,33,110000000,'2026-10-01',7,'owner@test.invalid','owner@test.invalid')`,[legacy]);
 await db.query('insert into nova_evidence_private.recruitment_waitlist_order values(true,$1,9)',[[legacy]]);
 const fixtures=[
  ['cedar',{name:'CedarFox',alliance:'NvEM',server:1616,hqLevel:35,gamePower:238000000,power:99,
   avatarUrl:'https://lastwar-cdn.akamaized.net/cedar.png',nickname:'Cedar',translatedName:'Cèdre',aliases:['Foxie','FOXIE','CedarFox'],
   previousName:'Old Cedar',previousGameNames:['New Contact',{name:'Past Fox',date:'2026-11-01'},'new contact','Former Cedar']}],
  ['sky',{name:'SkyHarbor',alliance:'',server:'1616',power:87.5,aliases:{broken:true},previousGameNames:null}],
  ['orbit',{name:'Orbit',alliance:'WaE',server:1616,hqLevel:40,gamePower:350000000}],
  ['legacy-link',{name:'Legacy linked',alliance:'WaE',server:1616,hqLevel:34,gamePower:120000000}],
  ['foreign',{name:'Foreign',server:1627,aliases:['Foxie']}],['deleted',{name:'Deleted',server:1616,deleted:true}],
  ['merged',{name:'Merged',server:1616,mergedInto:'cedar'}],['placeholder',{name:'New Contact',server:1616}],
  ['blank',{name:'   ',server:1616}],['bad-numbers',{name:'Odd Numbers',server:1616,hqLevel:'Infinity',gamePower:'NaN',power:100}]
 ];
 for(const [key,payload] of fixtures) await db.query('insert into transfer_private.portal_records values($1,$2,$3)',['players',key,payload]);
 const externalBefore=(await db.query('select * from transfer_private.portal_records order by kind,key')).rows;
 const sql=await readFile(new URL('../backend/recruitment-waitlist.sql',import.meta.url),'utf8');
 await db.exec(sql);await db.exec(sql);
 const call=async(action,patch={})=>(await db.query('select public.nova_hub_store($1,$2) result',
  [action,{kind:'recruitment-waitlist',alliance:'NvSP',staffEmail:'owner@test.invalid',...patch}])).rows[0].result;
 const write=patch=>call('hub-content-save',{mutationId:randomUUID(),...patch});
 const create=(patch={})=>write({operation:'save',id:randomUUID(),revision:0,playerKey:'orbit',requestDate:'2026-12-01',...patch});
 const contacts=(query='',patch={})=>call('hub-content-list',{operation:'contacts',query,...patch});
 const error=async(promise,re)=>assert.match((await promise).error,re);
 const first=(snapshot,id)=>snapshot.entries.find(e=>e.id===id);

 const initial=await call('hub-content-list');
 assert.equal(first(initial,legacy).playerKey,null);assert.equal(first(initial,legacy).contactStatus,'unlinked');
 assert.equal(first(initial,legacy).name,'Legacy manual');assert.equal(first(initial,legacy).revision,7);
 assert.equal(first(initial,legacy).entryMode,'manual');assert.equal(first(initial,legacy).contactReason,'');
 assert.deepEqual(initial.priorityOrder,[legacy]);assert.equal(initial.orderRevision,9);
 // A retry of a pre-contact save keeps its original receipt signature after upgrade.
 const legacyReceipt=randomUUID(),legacyPayload={operation:'save',id:legacy,revision:0,name:'Legacy manual',
  currentAlliance:'WaE',server:1616,hq:33,power:110000000,requestDate:'2026-10-01'};
 const legacyRequest=Object.fromEntries(['operation','id','revision','name','currentAlliance','server','hq','power',
  'requestDate','body','status','orderRevision','priorityOrder'].map(key=>[key,legacyPayload[key]??null]));
 await db.query('insert into nova_evidence_private.recruitment_waitlist_receipts(mutation_id,actor,request) values($1,$2,$3)',
  [legacyReceipt,'owner@test.invalid',legacyRequest]);
 assert.equal((await write({...legacyPayload,mutationId:legacyReceipt})).replayed,true);
 for(const staffEmail of ['other@test.invalid','revoked@test.invalid','unknown@test.invalid','',
  'null@test.invalid','null-alliance@test.invalid','malformed@test.invalid','string@test.invalid']) {
  await error(call('hub-content-list',{staffEmail}),/leadership/i);
  await error(contacts('Cedar',{staffEmail}),/leadership/i);
  await error(create({staffEmail}),/leadership/i);
 }
 await error(call('hub-content-list',{alliance:'NvEM'}),/belongs to NvSP/);
 assert.equal((await call('hub-content-list',{staffEmail:'leader@test.invalid'})).canEdit,true);
 // Current names, aliases, nicknames, translated names and meaningful historical names are searchable.
 for(const query of ['cedarfox','cedar','foxie','cèdre','old cedar','past fox','former cedar'])
  assert.deepEqual((await contacts(query)).contacts.map(c=>c.playerKey),['cedar']);
 assert.deepEqual((await contacts('new contact')).contacts,[]);
 for(const query of ['Foreign','Deleted','Merged','New Contact']) assert.deepEqual((await contacts(query)).contacts,[]);
 let found=(await contacts('CedarFox')).contacts[0];
 assert.equal(found.hq,35);assert.equal(found.power,238000000);assert.equal(found.waitingEntryId,null);
 assert.deepEqual(found.aliases,['Cedar','Cèdre','Foxie']);assert.ok(found.previousNames.includes('Past Fox'));
 assert.equal(found.previousNames.some(n=>/new contact/i.test(n)),false);
 assert.equal((await contacts('SkyHarbor')).contacts[0].power,null); // Never substitute 87.5M hero power.
 assert.equal((await contacts('Odd Numbers')).contacts[0].hq,null);
 for(const patch of [{query:{}},{query:'x'.repeat(121)},{page:-1},{page:0.5},{page:'bad'}]) await error(contacts('',patch),/contacts/);
 // Manual requests survive the schema upgrade and can still take notes/archive before linking.
 await error(write({operation:'save',id:legacy,revision:7,requestDate:'2026-10-02'}),/Select an existing/);
 let legacyResult=await write({operation:'note',id:legacy,revision:7,body:'Existing request retained.'});
 assert.equal(first(legacyResult,legacy).notes.length,1);
 legacyResult=await write({operation:'archive',id:legacy,revision:8,status:'withdrawn'});
 assert.equal(first(legacyResult,legacy).name,'Legacy manual');assert.deepEqual(legacyResult.priorityOrder,[]);
 legacyResult=await write({operation:'save',id:legacy,revision:9,entryMode:'manual',name:'Private legacy label',requestDate:'2026-10-01'});
 assert.equal(first(legacyResult,legacy).playerKey,null);assert.equal(first(legacyResult,legacy).name,'Private legacy label');
 assert.equal(first(legacyResult,legacy).notes.length,1);assert.equal(first(legacyResult,legacy).entryMode,'manual');
 legacyResult=await write({operation:'save',id:legacy,revision:10,playerKey:'legacy-link',requestDate:'2026-10-01'});
 assert.equal(first(legacyResult,legacy).playerKey,'legacy-link');assert.equal(first(legacyResult,legacy).notes.length,1);
 assert.equal(first(legacyResult,legacy).entryMode,'contact');
 const a=randomUUID(),b=randomUUID(),c=randomUUID();
 const createPayload={operation:'save',id:a,revision:0,mutationId:randomUUID(),playerKey:'cedar',name:'Forged name',
  currentAlliance:'Forged alliance',server:9999,hq:100,power:1,requestDate:'2026-11-25',staffEmail:'LEADER@test.invalid'};
 let result=await write(createPayload);
 assert.equal(result.ok,true);assert.equal(first(result,a).name,'CedarFox');
 assert.equal(first(result,a).currentAlliance,'NvEM');assert.equal(first(result,a).revision,1);
 assert.deepEqual(result.priorityOrder,[a]);assert.equal(result.orderRevision,11);
 assert.equal(first(result,a).hq,35);assert.equal(first(result,a).power,238000000);assert.equal(first(result,a).server,1616);
 assert.equal(first(result,a).contactAvailable,true);assert.equal((await contacts('Cedar')).contacts[0].waitingEntryId,a);
 await error(create({playerKey:'cedar'}),/already has an active/);
 result=await write(createPayload);
 assert.equal(result.replayed,true);assert.equal(result.entries.length,2);assert.equal(result.orderRevision,11);
 await error(write({...createPayload,name:'Different'}),/identifier was already used/);
 await error(write({...createPayload,staffEmail:'owner@test.invalid'}),/identifier was already used/);
 await create({id:b,playerKey:'sky',requestDate:'2026-11-23'});
 result=await create({id:c,playerKey:'orbit',requestDate:'2026-11-28'});
 assert.deepEqual(result.entries.filter(e=>e.status==='waiting').map(e=>e.id),[b,a,c]);
 assert.deepEqual(result.priorityOrder,[a,b,c]);
 assert.equal(first(result,b).power,null);assert.equal(first(result,b).hq,null);

 // Invalid input must not mutate the queue or receipts/audit.
 const beforeInvalid=await call('hub-content-list');
 for(const playerKey of [undefined,null,{},'', 'foreign','deleted','merged','placeholder','blank','missing'])
  await error(create({playerKey}),/Select/);
 await error(write({operation:'save',id:a,revision:1,playerKey:'sky',requestDate:'2026-11-25'}),/cannot be changed/);
 for(const requestDate of ['2026-02-30','0000-01-01','2026-13-01','infinity','2026-2-01','2026-12-01T00:00:00Z'])
  await error(create({playerKey:'bad-numbers',requestDate}),/date/);
 await error(create({mutationId:'bad'}),/Reopen/);
 await error(create({id:'bad'}),/Refresh/);
 await error(create({revision:-1}),/Refresh/);
 await error(write({operation:'delete'}),/valid waitlist action/);
 assert.deepEqual(await call('hub-content-list'),beforeInvalid);

 // Dates and rank are independent, with board-level optimistic concurrency.
 const orderPayload={operation:'reorder',mutationId:randomUUID(),orderRevision:result.orderRevision,priorityOrder:[c,a,b]};
 result=await write(orderPayload);assert.equal(result.ok,true);
 assert.deepEqual(result.priorityOrder,[c,a,b]);assert.deepEqual(result.entries.filter(e=>e.status==='waiting').map(e=>e.id),[b,a,c]);
 assert.equal(result.orderRevision,14);
 assert.equal((await write(orderPayload)).replayed,true);
 await error(write({...orderPayload,mutationId:randomUUID(),priorityOrder:[a,b,c]}),/Another leader/);
 for(const priorityOrder of [[a,a,b],[a,b],[a,b,c,randomUUID()],[a,b,'bad'],{},[a,b,1]])
  await error(write({operation:'reorder',orderRevision:14,priorityOrder}),/Priority|complete|valid players/);
 const editPayload={operation:'save',id:a,revision:1,playerKey:'cedar',name:'New Cedar',currentAlliance:'NvEM',server:1616,hq:100,
  power:1000000000000,requestDate:'2026-11-01',mutationId:randomUUID()};
 result=await write(editPayload);assert.equal(result.ok,true);
 assert.equal(first(result,a).revision,2);assert.equal(first(result,a).hq,35);assert.equal(first(result,a).name,'CedarFox');
 assert.deepEqual(result.entries.filter(e=>e.status==='waiting').map(e=>e.id),[a,b,c]);assert.deepEqual(result.priorityOrder,[c,a,b]);
 assert.equal(result.orderRevision,14);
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
 assert.equal(result.orderRevision,15);
 assert.equal((await write(archivePayload)).replayed,true);
 await error(write({operation:'reorder',orderRevision:14,priorityOrder:[c,a,b]}),/Another leader/);
 await error(write({operation:'archive',id:b,revision:1,status:'waiting'}),/Joined or Withdrawn/);
 result=await write({operation:'restore',id:a,revision:4});
 assert.equal(first(result,a).status,'waiting');assert.equal(first(result,a).requestDate,'2026-11-01');
 assert.deepEqual(result.priorityOrder,[c,b,a]);assert.equal(result.orderRevision,16);
 await error(write({operation:'restore',id:a,revision:4}),/Another leader/);
 await error(write({operation:'restore',id:a,revision:5}),/already has that status/);
 const withdrawPayload={operation:'archive',id:a,revision:5,status:'withdrawn',mutationId:randomUUID()};
 result=await write(withdrawPayload);assert.equal(first(result,a).status,'withdrawn');
 const afterLaterChange=await write(createPayload);
 assert.equal(afterLaterChange.replayed,true);
 assert.equal(first(afterLaterChange,a).status,'withdrawn'); // current snapshot, not stale create response
 assert.equal(first(afterLaterChange,a).notes.length,1);

 const audit=(await db.query('select * from nova_evidence_private.hub_audit')).rows;
 assert.equal(audit.filter(e=>e.action==='recruitment-waitlist-note').length,2);
 assert.equal(audit.find(e=>e.action==='recruitment-waitlist-note'&&e.subject===a).actor_email,'leader@test.invalid');
 assert.equal(audit.find(e=>e.subject===a&&e.action==='recruitment-waitlist-save').detail.previous,null);
 assert.equal(audit.filter(e=>e.action==='recruitment-waitlist-reorder').length,1);
 assert.deepEqual((await db.query('select * from transfer_private.portal_records order by kind,key')).rows,externalBefore);
 for(const role of ['anon','authenticated']) {
  for(const table of ['recruitment_waitlist','recruitment_waitlist_notes','recruitment_waitlist_order','recruitment_waitlist_receipts']) {
   assert.equal((await db.query("select has_table_privilege($1,$2,'select,insert,update,delete') allowed",[role,`nova_evidence_private.${table}`])).rows[0].allowed,false);
   assert.equal((await db.query('select relrowsecurity enabled from pg_class where oid=$1::regclass',[`nova_evidence_private.${table}`])).rows[0].enabled,true);
  }
  for(const fn of ['recruitment_waitlist_snapshot()','recruitment_waitlist_store(text,jsonb)','recruitment_waitlist_contact(text,jsonb)','recruitment_waitlist_contacts(text,integer)'])
   assert.equal((await db.query("select has_function_privilege($1,$2,'execute') allowed",[role,`nova_evidence_private.${fn}`])).rows[0].allowed,false);
 }
 assert.deepEqual(await call('hub-content-list',{kind:'unrelated'}),{existing:true});
 assert.deepEqual(await call('unrelated-action'),{existing:true});
 // An archived player may make a fresh request, but restoring the old one must not duplicate the active entry.
 const replacement=randomUUID();result=await create({id:replacement,playerKey:'cedar'});
 await error(write({operation:'restore',id:a,revision:6}),/already has an active/);
 // The stable account key follows name/profile edits. It never jumps to an account that adopts the old name.
 await db.query(`update transfer_private.portal_records set payload=payload||$1 where kind='players' and key='cedar'`,
  [{name:'Renamed Cedar',alliance:'WaE',gamePower:260000000,hqLevel:36}]);
 await db.query(`update transfer_private.portal_records set payload=payload||'{"name":"CedarFox"}'::jsonb where kind='players' and key='sky'`);
 result=await call('hub-content-list');assert.equal(first(result,a).name,'Renamed Cedar');
 assert.equal(first(result,a).playerKey,'cedar');assert.equal(first(result,a).power,260000000);
 assert.equal((await contacts('Renamed Cedar')).contacts[0].waitingEntryId,replacement);
 // Removed/merged/moved contacts retain saved information; notes/archive still work.
 for(const [patch,status] of [[{server:1627},'moved'],[{server:1616,mergedInto:'sky'},'merged'],[{mergedInto:null,deleted:true},'deleted']]) {
  await db.query(`update transfer_private.portal_records set payload=payload||$1 where kind='players' and key='cedar'`,[patch]);
  result=await call('hub-content-list');const saved=first(result,replacement);
  assert.equal(saved.contactAvailable,false);assert.equal(saved.contactStatus,status);
  assert.equal(saved.name,'CedarFox');assert.equal(saved.power,238000000);assert.equal(saved.playerKey,'cedar');
  assert.ok(saved.contactReason.length>20);assert.equal((await contacts('Renamed Cedar')).contacts.length,0);
  await error(write({operation:'save',id:replacement,revision:1,playerKey:'cedar',requestDate:'2026-12-02'}),/current 1616/);
 }
 await db.query(`delete from transfer_private.portal_records where kind='players' and key='cedar'`);
 result=await write({operation:'note',id:replacement,revision:1,body:'Contact removed; keeping the request.'});
 assert.equal(first(result,replacement).contactStatus,'missing');assert.equal(first(result,replacement).notes.length,1);
 result=await write({operation:'archive',id:replacement,revision:2,status:'withdrawn'});assert.equal(result.ok,true);
 // Pagination returns every eligible contact without leaking other-server records.
 for(let i=0;i<55;i++) await db.query('insert into transfer_private.portal_records values($1,$2,$3)',
  ['players',`page-${i}`,{name:`Pagination ${String(i).padStart(2,'0')}`,server:1616}]);
 const page1=await contacts('Pagination'),page2=await contacts('Pagination',{page:1});
 assert.equal(page1.contacts.length,50);assert.equal(page1.hasMore,true);
 assert.equal(page2.contacts.length,5);assert.equal(page2.hasMore,false);
 assert.equal(new Set([...page1.contacts,...page2.contacts].map(c=>c.playerKey)).size,55);

 // Manual entries can use confidential labels, including a name already in Contacts.
 // The backend never matches such names or writes a directory record automatically.
 const beforeManualDirectory=(await db.query('select * from transfer_private.portal_records order by kind,key')).rows;
 const manualId=randomUUID(),manualPayload={operation:'save',entryMode:'manual',id:manualId,revision:0,
  name:'  CedarFox  ',currentAlliance:' WaE ',hq:35,power:250000000,requestDate:'2026-11-20',server:9999,
  avatarUrl:'https://example.invalid/forged.png',aliases:['Secret alias'],previousNames:['Secret past name'],mutationId:randomUUID()};
 result=await write(manualPayload);let manual=first(result,manualId);
 assert.equal(result.ok,true);assert.equal(manual.entryMode,'manual');assert.equal(manual.playerKey,null);
 assert.equal(manual.name,'CedarFox');assert.equal(manual.currentAlliance,'WaE');assert.equal(manual.server,1616);
 assert.equal(manual.hq,35);assert.equal(manual.power,250000000);assert.equal(manual.avatarUrl,null);
 assert.deepEqual(manual.aliases,[]);assert.deepEqual(manual.previousNames,[]);assert.equal(manual.contactReason,'');
 const manualPriority=[...result.priorityOrder];assert.equal(manualPriority.at(-1),manualId);
 assert.equal((await contacts('CedarFox')).contacts[0].playerKey,'sky');
 assert.equal((await write(manualPayload)).replayed,true);
 await error(write({...manualPayload,entryMode:'contact'}),/identifier was already used/);
 for(const entryMode of [null,'',{},'confidential']) await error(create({entryMode}),/Choose Contact or Manual/);
 const createManual=(patch={})=>write({operation:'save',entryMode:'manual',id:randomUUID(),revision:0,
  name:'Private prospect',requestDate:'2026-12-01',...patch});
 const beforeManualInvalid=await call('hub-content-list');
 for(const name of ['', '   ',null,{},'x'.repeat(121)]) await error(createManual({name}),/name or private label/);
 for(const currentAlliance of [{},[],'x'.repeat(81)]) await error(createManual({currentAlliance}),/alliance/);
 for(const hq of [0,-1,101,{},1.5,'1e2','Infinity']) await error(createManual({hq}),/HQ/);
 for(const power of [0,-1,1000000000001,{},'NaN','Infinity','1e10',1.2345]) await error(createManual({power}),/power/);
 for(const playerKey of ['sky',{},[]]) await error(createManual({playerKey}),/cannot include a contact link/);
 for(const requestDate of ['2026-02-30','0000-01-01','2026-13-01','infinity','2026-2-01'])
  await error(createManual({requestDate}),/date/);
 await error(createManual({staffEmail:'other@test.invalid'}),/leadership/);
 await error(write({operation:'save',entryMode:'manual',id:b,revision:1,playerKey:null,name:'Hidden',requestDate:'2026-12-01'}),/cannot become a manual entry/);
 assert.deepEqual(await call('hub-content-list'),beforeManualInvalid);
 // Editing a manual request preserves priority and can clear optional fields.
 result=await write({operation:'save',entryMode:'manual',id:manualId,revision:1,playerKey:null,
  name:'Confidential applicant',currentAlliance:null,hq:'',power:null,requestDate:'2026-11-19'});
 manual=first(result,manualId);assert.equal(manual.name,'Confidential applicant');assert.equal(manual.hq,null);
 assert.equal(manual.power,null);assert.equal(manual.currentAlliance,'');assert.deepEqual(result.priorityOrder,manualPriority);
 assert.equal((await contacts('Confidential applicant')).contacts.length,0);
 result=await write({operation:'note',id:manualId,revision:2,body:'Keep this identity within leadership.',staffEmail:'leader@test.invalid'});
 assert.equal(first(result,manualId).notes[0].author,'Nikki');
 result=await write({operation:'archive',id:manualId,revision:3,status:'withdrawn'});
 assert.equal(first(result,manualId).entryMode,'manual');assert.equal(first(result,manualId).notes.length,1);
 result=await write({operation:'restore',id:manualId,revision:4});
 assert.equal(first(result,manualId).requestDate,'2026-11-19');assert.deepEqual(result.priorityOrder,manualPriority);
 // A later explicit contact selection is allowed, while active contact duplicates remain prohibited.
 await error(write({operation:'save',entryMode:'contact',id:manualId,revision:5,playerKey:'sky',requestDate:'2026-11-19'}),/already has an active/);
 result=await write({operation:'save',entryMode:'contact',id:manualId,revision:5,playerKey:'page-0',
  name:'Forged name',power:1,requestDate:'2026-11-19'});
 manual=first(result,manualId);assert.equal(manual.entryMode,'contact');assert.equal(manual.playerKey,'page-0');
 assert.equal(manual.name,'Pagination 00');assert.equal(manual.power,null);assert.equal(manual.notes.length,1);
 assert.equal(manual.requestDate,'2026-11-19');assert.deepEqual(result.priorityOrder,manualPriority);
 await error(write({operation:'save',entryMode:'manual',id:manualId,revision:6,name:'Hidden again',requestDate:'2026-11-19'}),/cannot become a manual entry/);
 const retainedManual=randomUUID();result=await createManual({id:retainedManual,playerKey:' ',hq:100,power:1000000000000});
 assert.equal(first(result,retainedManual).playerKey,null);assert.equal(first(result,retainedManual).hq,100);
 assert.equal(first(result,retainedManual).power,1000000000000);
 assert.deepEqual((await db.query('select * from transfer_private.portal_records order by kind,key')).rows,beforeManualDirectory);
 // Reapplying the migration must preserve saved requests, custom order and notes.
 const final=await call('hub-content-list');await db.exec(sql);assert.deepEqual(await call('hub-content-list'),final);
 await db.exec(`create table nova_evidence_private.avr_policy(version integer, decided_by text);
  insert into nova_evidence_private.avr_policy values(1,'owner@test.invalid');
  insert into nova_evidence_private.hub_staff values('second@test.invalid','master','[]','active');`);
 const migration=await readFile(new URL('../supabase/migrations/20261213024842_private_waitlist.sql',import.meta.url),'utf8');
 await db.exec(migration);
 const other={staffEmail:'leader@test.invalid',isOwner:true,canManagePrivacy:true};
 const view=()=>call('hub-content-list',other);
 assert.equal((await view()).canManagePrivacy,false);
 assert.deepEqual((await view()).entries,final.entries);
 const privateId=randomUUID(),secret={id:privateId,entryMode:'manual',operation:'save',revision:0,
  mutationId:randomUUID(),name:'Never visible',currentAlliance:'Secret tag',requestDate:'2026-12-12',privateName:true};
 await error(write({...secret,...other}),/unavailable/);
 const ownerView=await write(secret);
 assert.equal(ownerView.canManagePrivacy,true);
 const full=first(ownerView,privateId);
 assert.equal(full.name,secret.name);assert.equal(full.privateName,true);
 assert.match(full.placeholder,/^Nova-[A-F0-9]{10}$/);
 assert.equal((await write(secret)).replayed,true);
 await error(write({...secret,privateName:false}),/identifier/);
 await write({operation:'note',id:privateId,revision:1,body:'Never share this note'});
 const masked=first(await view(),privateId);
 assert.deepEqual(masked,{name:full.placeholder,id:privateId,requestDate:secret.requestDate,
   createdAt:full.createdAt,masked:true,status:'waiting',notes:[]});
 assert.deepEqual(first(await call('hub-content-list',{staffEmail:'second@test.invalid'}),privateId),masked);
 for(const operation of ['save','note','archive','restore','privacy']){
  await error(write({...other,operation,id:privateId,revision:2,body:'test',status:'joined',
   ...(operation==='privacy'?{privateName:false}:{})}),/unavailable/);
 }
 const toggle={operation:'privacy',id:manualId,revision:6,privateName:true,mutationId:randomUUID()};
 const concealed=await write(toggle);
 assert.equal(first(concealed,manualId).name,'Pagination 00');
 assert.equal((await write(toggle)).replayed,true);
 // Compare the optimized lookup with the full projection on the same private queue.
 const searchMigration=await readFile(new URL('../supabase/migrations/20261221094900_recruitment_contact_search.sql',import.meta.url),'utf8');
 const names=[
  {name:'  Frost  ',nickname:'Ice',translatedName:'Étoile',previousName:'Old Star',
   aliases:['Polar',{name:'雪 Fox'},'FROST',null,'New Contact'],previousGameNames:[{name:'Starling'},'Past %_']},
  {name:'Frostfall',aliases:'Invalid',previousGameNames:{name:'Wrong'},nickname:{name:'Wrong'}},
  {name:'Frost'}, {name:'A Frost'}, {name:'Another',aliases:['Frost']},
  {name:'New   Contact',nickname:'Ice'}, {name:'x'.repeat(121),nickname:'Ice'}, {name:123,nickname:'Ice'},
  {name:'Ice',mergedInto:'other'}, {name:'Ice',deleted:true}, {name:'Ice',server:1617}
 ];
 for(const [i,payload] of names.entries())await db.query(
  "insert into transfer_private.portal_records values('players',$1,$2)",['cold-'+i,{server:1616,...payload}]);
 await db.exec(`update transfer_private.portal_records set payload=payload||'{"aliases":["Protected alias"]}' where key='page-0'`);
 const searches=[
  [''],['',{page:1}],['Pagination',other],['Pagination',{...other,page:1}],['Pagination',{page:2}],
  ['Protected alias',other],['Protected alias',{staffEmail:'second@test.invalid'}],['Protected alias'],
  ...['froSt','ICE','étoile','Old Star','polar','雪','Starling','%_','New Contact','Wrong','no match'].map(q=>[q])
 ];
 const original=[];
 for(const args of searches)original.push(await contacts(...args));
 await db.exec(searchMigration);
 for(const [i,args] of searches.entries())assert.deepEqual(await contacts(...args),original[i]);
 assert.deepEqual((await contacts('Frost')).contacts.map(c=>c.playerKey),['cold-0','cold-2','cold-1','cold-3','cold-4']);
 assert.deepEqual((await contacts('Protected alias',other)).contacts,[]);
 await error(contacts('Frost',{staffEmail:'revoked@test.invalid'}),/leadership/);
 await db.exec(`update transfer_private.portal_records set payload=payload||'{"nickname":"Changed"}' where key='cold-0'`);
 assert.equal((await contacts('Changed')).contacts[0].playerKey,'cold-0');
 assert.deepEqual((await contacts('Ice')).contacts,[]);
 assert.equal((await contacts('Pagination 00')).contacts[0].waitingEntryId,manualId);
 assert.deepEqual((await contacts('Pagination 00',other)).contacts,[]);
 await error(create({...other,playerKey:'page-0'}),/unavailable/);
 const afterHide=await view();
 const move={...other,operation:'reorder',mutationId:randomUUID(),priorityOrder:[...afterHide.priorityOrder].reverse(),orderRevision:afterHide.orderRevision};
 for(const response of [afterHide,await write(move),await write(move)]){
  assert.doesNotMatch(JSON.stringify(response),/Pagination 00|page-0"|Never visible|Secret tag|Never share|Keep this identity/);
  assert.equal(first(response,manualId).masked,true);
 }
 await write({operation:'archive',id:manualId,revision:7,status:'withdrawn'});
 assert.equal(first(await view(),manualId).masked,true);
 assert.deepEqual((await contacts('Protected alias',other)).contacts,[]);
 await write({operation:'restore',id:manualId,revision:8});
 await db.exec(migration);
 await db.exec(searchMigration);
 await db.exec(searchMigration);
 assert.deepEqual(first(await view(),privateId),masked);
 assert.equal(first(await view(),manualId).name,first(afterHide,manualId).name);
 await error(write({...toggle,mutationId:randomUUID(),privateName:false}),/changed/);
 await write({operation:'privacy',id:manualId,revision:9,privateName:false});
 assert.equal(first(await view(),manualId).name,'Pagination 00');
 assert.equal(first(await view(),manualId).notes.length,1);
 assert.equal((await db.query(`select count(*)::int n from pg_proc where proname like 'recruitment_waitlist_%' and
   (has_function_privilege('anon',oid,'execute') or has_function_privilege('authenticated',oid,'execute'))`)).rows[0].n,0);
 // Count full profile builds instead of timing CI. The lookahead row only sets hasMore.
 await db.exec(`begin;
  create temporary sequence profile_calls minvalue 0 start 0;
  alter function nova_evidence_private.recruitment_waitlist_contact(text,jsonb) rename to project_contact;
  create function nova_evidence_private.recruitment_waitlist_contact(player_key text,p jsonb)
  returns jsonb language plpgsql as $$
  begin
   perform nextval('pg_temp.profile_calls');
   return nova_evidence_private.project_contact(player_key,p);
  end $$;`);
 for(const [query,page,total] of [['absent',0,0],['Pagination',0,50],['Pagination',1,5],['Pagination',2,0]]){
  await db.exec('alter sequence pg_temp.profile_calls restart with 0');
  assert.equal((await contacts(query,{page})).contacts.length,total);
  assert.equal((await db.query("select nextval('pg_temp.profile_calls')::int n")).rows[0].n,total);
 }
 await db.exec('rollback');
 console.log('PASS: contact search matches full results and builds one profile per returned player.');
 console.log('PASS: owner-only privacy, placeholders, contact lookup, duplicate prevention, archive, retries, stale edits and unmasking.');
 console.log('PASS: manual/confidential creation, edits and validation; no automatic contact links or profile leakage; explicit later linking; contact search and current-1616 access; immutable links and duplicates; legacy migration and receipts; revisions/retries, priority, notes, archive/restore, audit, private privileges and unchanged roster/train data.');
} finally {await db.close();}

import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
try {
 await db.exec(`
  create role anon;create role authenticated;
  create schema nova_evidence_private;create schema transfer_private;
  create table nova_evidence_private.hub_staff(email text primary key,role text,alliances jsonb,status text);
  insert into nova_evidence_private.hub_staff values
   ('owner@test.invalid','master','[]','active'),('leader@test.invalid','r4','["NvSP"]','active'),
   ('other@test.invalid','r4','["Other"]','active'),('inactive@test.invalid','master','[]','inactive');
  create table transfer_private.portal_records(kind text,key text,revision bigint,payload jsonb,primary key(kind,key));
  create table nova_evidence_private.r3_plus(player_key text primary key,enabled boolean,revision bigint,updated_by text);
  create function public.nova_hub_store(action text,args jsonb) returns jsonb language plpgsql as
   $$begin return '{"existing":true}'::jsonb;end;$$;
 `);
 const players=[
  ['member',{name:'Member One',allianceRank:'R3',aliases:['Nickname'],history:[{text:'Existing history'}]}],
  ['member-two',{name:'Member Two',allianceRank:'R2'}],
  ['r4',{name:'Nikki',allianceRank:'R4'}],['r5',{name:'Captain',allianceRank:'R5'}],
  ['r3-plus',{name:'Helper',allianceRank:'R3'}],['r3-plain',{name:'Ordinary',allianceRank:'R3'}],
  ['stale-r3-plus',{name:'Demoted',allianceRank:'R2'}],['disabled-r3-plus',{name:'Disabled',allianceRank:'R3'}],
  ['other-alliance',{name:'Other',allianceRank:'R4',alliance:'Other'}],
  ['other-server',{name:'Other Server',allianceRank:'R5',server:'1617'}],
  ['deleted',{name:'Deleted',allianceRank:'R4',deleted:true}],
  ['merged',{name:'Merged',allianceRank:'R4',mergedInto:'r4'}],
  ['long-alliance',{name:'Full Name',allianceRank:'R4',alliance:'[NvSP] Nova Sapphire'}]
 ];
 for(const [key,patch] of players) await db.query("insert into transfer_private.portal_records values ('players',$1,1,$2)",
  [key,{id:key,server:'1616',alliance:'NvSP',...patch}]);
 await db.exec(`insert into nova_evidence_private.r3_plus values
  ('r3-plus',true,1,'owner@test.invalid'),('stale-r3-plus',true,1,'owner@test.invalid'),
  ('disabled-r3-plus',false,1,'owner@test.invalid');
  insert into transfer_private.portal_records values
  ('attendance','existing',1,'{"status":"no-show","penalty":3,"away":false}'),
  ('events','existing',1,'{"attendance":["member"],"manual":true}');`);
 const rosterBefore=(await db.query('select * from transfer_private.portal_records order by kind,key')).rows;
 const designationsBefore=(await db.query('select * from nova_evidence_private.r3_plus order by player_key')).rows;
 const sql=await fs.readFile(new URL('../backend/member-absences.sql',import.meta.url),'utf8');
 await db.exec(sql);await db.exec(sql);
 const call=async(action,patch={})=>(await db.query('select public.nova_hub_store($1,$2) result',
  [action,{kind:'member-absences',staffEmail:'owner@test.invalid',...patch}])).rows[0].result;
 const save=patch=>call('hub-content-save',{operation:'save',revision:0,playerKey:'member',
  start:'2026-12-10',end:'2026-12-15',reason:'Vacation',notes:'Family trip.',recorderKey:'r4',...patch});
 const expectError=async(promise,pattern)=>assert.match((await promise).error,pattern);

 const empty=await call('hub-content-list');
 assert.equal(empty.canEdit,true);assert.deepEqual(empty.records,[]);
 assert.deepEqual(empty.recorders.map(p=>p.key),['r5','long-alliance','r3-plus','r4']);
 assert.deepEqual(empty.recorders.find(p=>p.key==='r3-plus'),{key:'r3-plus',name:'Helper',rank:'R3',r3Plus:true});
 for(const staffEmail of ['other@test.invalid','inactive@test.invalid','unknown@test.invalid','']) {
  await assert.rejects(call('hub-content-list',{staffEmail}),/Access denied/);
  await assert.rejects(save({staffEmail,recorderKey:'r5'}),/Access denied/);
 }
 assert.equal((await call('hub-content-list',{staffEmail:'leader@test.invalid'})).canEdit,true);

 const first=await save({staffEmail:'LEADER@test.invalid',recorderName:'Forged name',updated_by:'forged@test.invalid'});
 assert.equal(first.ok,true);assert.equal(first.record.revision,1);assert.equal(first.record.cancelled,false);
 assert.match(first.record.id,/^[\da-f-]{36}$/);assert.equal(first.record.recorderName,'Nikki');
 assert.equal(first.record.notes,'Family trip.');assert.equal(first.record.start,'2026-12-10');
 const audit=(await db.query('select * from nova_evidence_private.member_absences_audit')).rows;
 assert.equal(audit.length,1);assert.equal(audit[0].actor,'leader@test.invalid');assert.equal(audit[0].previous,null);
 assert.equal(audit[0].next.updated_by,'leader@test.invalid');assert.equal(audit[0].next.recorder_key,'r4');
 const id=first.record.id;

 for(const patch of [
  {start:'2026-02-30'},{end:'2026-13-01'},{start:'0000-01-01'},{start:'2026-2-01'},
  {start:'2026-12-10T00:00:00Z'},{start:'infinity'},{start:'2026-12-16',end:'2026-12-15'}
 ]) await expectError(save(patch),/date/i);
 for(const playerKey of ['missing','other-alliance','other-server','deleted','merged',''])
  await expectError(save({playerKey}),/NvSP/);
 for(const recorderKey of ['r3-plain','stale-r3-plus','disabled-r3-plus','other-alliance','other-server','deleted','merged','missing'])
  await expectError(save({recorderKey}),/recorder/i);
 await expectError(save({reason:'Excused'}),/Vacation/);
 await expectError(save({notes:'a'.repeat(2001)}),/2,000/);
 await expectError(save({notes:{secret:'bad type'}}),/text/);
 await expectError(save({revision:2}),/new absence/);
 await expectError(save({revision:-1}),/Reload/);
 await expectError(save({id:'not-a-uuid',revision:1}),/existing absence/);
 await expectError(save({id:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',revision:1}),/no longer exists/);
 await expectError(save({operation:'delete'}),/valid absence action/);
 await expectError(call('hub-content-save',{operation:'cancel',revision:1}),/existing absence/);

 // Date ranges include both endpoints; duplicate requests cannot add duplicates.
 for(const patch of [{},{start:'2026-12-15',end:'2026-12-17'},
  {start:'2026-12-08',end:'2026-12-10'},{start:'2026-12-11',end:'2026-12-12'},
  {start:'2026-12-01',end:'2026-12-31'}]) await expectError(save(patch),/overlap/);
 const other=await save({playerKey:'member-two',recorderKey:'r3-plus',notes:'a'.repeat(2000)});
 assert.equal(other.ok,true);assert.equal(other.record.recorderName,'Helper');
 const adjacent=await save({start:'2026-12-16',end:'2026-12-16',reason:'Sick',recorderKey:'r5',notes:null});
 assert.equal(adjacent.ok,true);assert.equal(adjacent.record.notes,'');
 assert.equal((await call('hub-content-list')).records.length,3);

 await expectError(save({id,revision:1,playerKey:'member-two'}),/different member/);
 await expectError(save({id,revision:1,end:'2026-12-16'}),/overlap/);
 const edited=await save({id,revision:1,end:'2026-12-14',reason:'Personal',notes:'Updated note.',recorderKey:'r3-plus'});
 assert.equal(edited.ok,true);assert.equal(edited.record.revision,2);assert.equal(edited.record.recorderName,'Helper');
 assert.equal(edited.record.createdAt,first.record.createdAt);
 await expectError(save({id,revision:1}),/Another leader/);
 await expectError(call('hub-content-save',{operation:'cancel',id,revision:1}),/Another leader/);
 const cancel=await call('hub-content-save',{operation:'cancel',id,revision:2});
 assert.equal(cancel.record.cancelled,true);assert.equal(cancel.record.revision,3);
 assert.equal(cancel.record.notes,'Updated note.');assert.equal(cancel.record.recorderName,'Helper');
 assert.deepEqual(await call('hub-content-save',{operation:'cancel',id,revision:3}),cancel);
 await expectError(save({id,revision:3}),/cancelled/);
 const replacement=await save({end:'2026-12-14'});assert.equal(replacement.ok,true);
 const lastAudit=(await db.query('select * from nova_evidence_private.member_absences_audit where absence_id=$1 order by revision',[id])).rows;
 assert.deepEqual(lastAudit.map(a=>a.operation),['save','save','cancel']);
 assert.equal(lastAudit[1].previous.notes,'Family trip.');assert.equal(lastAudit[1].next.notes,'Updated note.');
 assert.equal(lastAudit[2].previous.cancelled,false);assert.equal(lastAudit[2].next.cancelled,true);

 // All availability writes leave attendance, ranks, roster data and R3+ untouched.
 assert.deepEqual((await db.query('select * from transfer_private.portal_records order by kind,key')).rows,rosterBefore);
 assert.deepEqual((await db.query('select * from nova_evidence_private.r3_plus order by player_key')).rows,designationsBefore);

 // Renames do not rewrite historical recorder snapshots; former members retain history.
 await db.exec(`update transfer_private.portal_records set payload=jsonb_set(payload,'{name}','"New Nikki"') where key='r4';
  update transfer_private.portal_records set payload=jsonb_set(payload,'{alliance}','"Departed"') where key='member';
  update nova_evidence_private.r3_plus set enabled=false where player_key='r3-plus';`);
 const historical=await call('hub-content-list');
 assert.equal(historical.records.find(a=>a.id===replacement.record.id).recorderName,'Nikki');
 assert.equal(historical.recorders.find(p=>p.key==='r4').name,'New Nikki');
 assert.equal(historical.recorders.some(p=>p.key==='r3-plus'),false);
 assert.equal(historical.records.filter(a=>a.playerKey==='member').length,3);
 await expectError(save({start:'2027-01-01',end:'2027-01-02'}),/no longer a current NvSP/);
 await expectError(save({playerKey:'member-two',start:'2027-01-01',end:'2027-01-02',recorderKey:'r3-plus'}),/recorder/);
 assert.equal((await call('hub-content-save',{operation:'cancel',id:replacement.record.id,revision:1})).record.cancelled,true);

 for(const role of ['anon','authenticated']) {
  for(const table of ['member_absences','member_absences_audit']) {
   assert.equal((await db.query("select has_table_privilege($1,$2,'select,insert,update,delete') allowed",
    [role,`nova_evidence_private.${table}`])).rows[0].allowed,false);
   assert.equal((await db.query('select relrowsecurity enabled from pg_class where oid=$1::regclass',
    [`nova_evidence_private.${table}`])).rows[0].enabled,true);
  }
  assert.equal((await db.query("select has_function_privilege($1,'nova_evidence_private.member_absences_store(text,jsonb)','execute') allowed",[role])).rows[0].allowed,false);
  assert.equal((await db.query("select has_function_privilege($1,'nova_evidence_private.member_absence_json(nova_evidence_private.member_absences)','execute') allowed",[role])).rows[0].allowed,false);
 }
 assert.deepEqual(await call('hub-content-list',{kind:'unrelated'}),{existing:true});
 assert.deepEqual(await call('unrelated-action'),{existing:true});
 console.log('PASS: absence authorization, eligible recorder choices, audited actor, date validation, inclusive overlap protection, notes, revisions, cancellation, history, private privileges, migration repeatability and unchanged attendance/ranks.');
} finally { await db.close(); }

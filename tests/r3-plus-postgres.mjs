import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
try {
 await db.exec(`create role anon;create role authenticated;create schema nova_evidence_private;create schema transfer_private;
 create table nova_evidence_private.hub_staff(email text primary key,role text,alliances jsonb,status text);
 insert into nova_evidence_private.hub_staff values ('owner@test.invalid','master','[]','active'),('leader@test.invalid','r4','["NvSP"]','active'),('other@test.invalid','r4','["Other"]','active'),('revoked@test.invalid','r4','["NvSP"]','revoked');
 create table transfer_private.portal_records(kind text,key text,payload jsonb,primary key(kind,key));
 create function public.nova_hub_store(action text,args jsonb) returns jsonb language plpgsql as $$begin return '{"existing":true}'::jsonb;end;$$;`);
 const players=[['r3','R3'],['r4','R4'],['r5','R5'],['r2','R2'],['departed','R3'],['deleted','R3'],['merged','R3'],['foreign','R3']].map(([key,rank])=>({key,payload:{name:key,alliance:key==='departed'?'Other':'NvSP',server:key==='foreign'?1617:1616,allianceRank:rank,...(key==='deleted'?{deleted:true}:{}),...(key==='merged'?{mergedInto:'r3'}:{})}}));
 for(const p of players)await db.query("insert into transfer_private.portal_records values ('players',$1,$2)",[p.key,JSON.stringify(p.payload)]);
 const before=(await db.query('select * from transfer_private.portal_records order by key')).rows;
 const staffBefore=(await db.query('select * from nova_evidence_private.hub_staff order by email')).rows;
 const sql=await fs.readFile(new URL('../backend/r3-plus.sql',import.meta.url),'utf8');await db.exec(sql);await db.exec(sql);
 const call=async(action,patch={})=>(await db.query('select public.nova_hub_store($1,$2) r',[action,JSON.stringify({kind:'r3-plus',staffEmail:'leader@test.invalid',...patch})])).rows[0].r;
 const list=()=>call('hub-content-list');
 assert.deepEqual((await list()).players.map(p=>p.key),['r2','r3','r4','r5']);
 const saved=await call('hub-content-save',{playerKey:'r3',enabled:true,revision:0});assert.equal(saved.player.allianceRank,'R3');assert.equal(saved.player.r3Plus,true);
 assert.equal((await list()).players.find(p=>p.key==='r3').r3Plus,true);
 assert.match((await call('hub-content-save',{playerKey:'r3',enabled:false,revision:0})).error,/Another leader/);
 for(const key of ['r4','r5','r2','departed','deleted','merged','foreign','missing'])assert.ok((await call('hub-content-save',{playerKey:key,enabled:true,revision:0})).error,key);
 for(const staffEmail of ['other@test.invalid','revoked@test.invalid','missing@test.invalid'])for(const action of ['hub-content-list','hub-content-save'])await assert.rejects(call(action,{staffEmail,playerKey:'r3',enabled:true,revision:1}),/Access denied/);
 for(const patch of [{enabled:'true',revision:1},{enabled:true,revision:null}])assert.ok((await call('hub-content-save',{playerKey:'r3',...patch})).error);
 assert.equal((await call('hub-content-save',{playerKey:'r3',enabled:false,revision:1})).player.r3Plus,false);
 assert.equal((await db.query('select count(*)::int n from nova_evidence_private.r3_plus_audit')).rows[0].n,2);
 assert.deepEqual((await db.query('select * from transfer_private.portal_records order by key')).rows,before,'All ranks and player payloads unchanged');
 assert.deepEqual((await db.query('select * from nova_evidence_private.hub_staff order by email')).rows,staffBefore,'No permissions or account changes');
 assert.deepEqual(await call('hub-content-list',{kind:'unrelated'}),{existing:true});
 for(const role of ['anon','authenticated']){assert.equal((await db.query("select has_table_privilege($1,'nova_evidence_private.r3_plus','select') ok",[role])).rows[0].ok,false);assert.equal((await db.query("select has_function_privilege($1,'nova_evidence_private.r3_plus_store(text,jsonb)','execute') ok",[role])).rows[0].ok,false);}
 await db.exec(sql);assert.equal((await list()).players.find(p=>p.key==='r3').revision,2);
 console.log('PASS: independent R3+ designation, unchanged ranks and permissions, authorization, eligible roster, conflict protection, audit, revocation, no public access and idempotent migration.');
} finally {await db.close();}

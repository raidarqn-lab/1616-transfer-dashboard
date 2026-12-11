import assert from 'node:assert/strict';import fs from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');const db=new PGlite();
try{
await db.exec(`create role anon;create role authenticated;create schema nova_evidence_private;create schema transfer_private;
create table nova_evidence_private.hub_staff(email text primary key,role text,alliances jsonb,status text);
insert into nova_evidence_private.hub_staff values('owner@test.invalid','master','[]','active'),('leader@test.invalid','r4','["NvSP"]','active'),('other@test.invalid','r4','["Other"]','active');
create table transfer_private.portal_control(singleton boolean primary key,revision bigint,admin_email text);insert into transfer_private.portal_control values(true,1,'owner@test.invalid');
create table transfer_private.portal_records(kind text,key text,revision bigint,payload jsonb,primary key(kind,key));
create function nova_evidence_private.admin_name(text) returns text language sql as $$select 'Owner'::text$$;
create function public.nova_hub_store(action text,args jsonb) returns jsonb language plpgsql as $$begin return '{"existing":true}'::jsonb;end;$$;
create function public.transfer_portal_commit(actor_email text,expected_revision bigint,transaction_id text,changes jsonb) returns jsonb language plpgsql as $$declare e jsonb;r bigint;begin select revision into r from transfer_private.portal_control where singleton for update;if r<>expected_revision then return '{"retry":true}'::jsonb;end if;for e in select value from jsonb_array_elements(changes) loop insert into transfer_private.portal_records values(e->>'kind',e->>'key',r+1,e->'value') on conflict(kind,key) do update set payload=excluded.payload,revision=excluded.revision;end loop;update transfer_private.portal_control set revision=r+1;return jsonb_build_object('revision',r+1,'events',changes);end;$$;`);
const sql=await fs.readFile(new URL('../backend/nvsp-roster-refresh.sql',import.meta.url),'utf8');await db.exec(sql);await db.exec(sql);
const old={id:'one',name:'Current Name',sourceUid:'1001',server:'1616',alliance:'NvSP',allianceRank:'R4',power:100,hqLevel:34,kills:5000,aliases:['Nick'],previousGameNames:['Old Name'],history:[{text:'Existing history'}],r3Plus:false,assignments:['Train'],avatarUrl:'https://lastwar-cdn.akamaized.net/old.jpg'};
await db.query("insert into transfer_private.portal_records values ('players','one',1,$1),('players','absent',1,$2)",[old,{...old,id:'absent',name:'Missing Member',sourceUid:'1002'}]);
const call=async(action,patch={})=>(await db.query('select public.nova_hub_store($1,$2) r',[action,{kind:'nvsp-roster-refresh',staffEmail:'owner@test.invalid',...patch}])).rows[0].r;
const data={nvspRoster:1,wz:1616,at:new Date().toISOString(),updateNames:false,members:[{uid:'1001',name:'Source Name',avatarUrl:'https://lastwar-cdn.akamaized.net/new.jpg',rank:'R3',level:35,power:200000000,heroPower:110000000,thpSeenAt:new Date().toISOString(),thpIsLegacy:false,kills:4000},{uid:'1003',name:'New Member',rank:'R3',level:30}]};
const preview=await call('hub-content-save',{operation:'preview',import:data});assert.equal(preview.rows[0].state,'update');assert.equal(preview.rows[0].patch.name,undefined);assert.equal(preview.rows[0].patch.allianceRank,undefined);assert.equal(preview.rows[0].patch.kills,undefined);assert.equal(preview.rows[0].patch.power,110);assert.equal(preview.rows[1].state,'new');assert.equal(preview.missing[0].name,'Missing Member');
assert.deepEqual((await db.query("select payload from transfer_private.portal_records where key='one'")).rows[0].payload,old,'Preview does not mutate');
for(const staffEmail of ['leader@test.invalid','other@test.invalid','unknown@test.invalid'])await assert.rejects(call('hub-content-save',{staffEmail,operation:'apply',import:data,expectedDigest:preview.digest,selected:['1001']}));
const request={operation:'apply',import:data,expectedDigest:preview.digest,selected:['1001','1003']};const saved=await call('hub-content-save',request);assert.equal(saved.updated,1);assert.equal(saved.added,1);assert.deepEqual(await call('hub-content-save',request),saved,'Idempotent retry');
const p=(await db.query("select payload from transfer_private.portal_records where key='one'")).rows[0].payload;for(const key of ['name','allianceRank','aliases','previousGameNames','assignments','r3Plus','kills'])assert.deepEqual(p[key],old[key],key);assert.deepEqual(p.history[1],old.history[0]);assert.equal(p.power,110);assert.equal(p.hqLevel,35);assert.equal(p.avatarUrl,data.members[0].avatarUrl);
for(const avatarUrl of [undefined,null,'']){const patch=(await db.query('select nova_evidence_private.nvsp_roster_patch($1,$2,false,now()) patch',[{avatarUrl},old])).rows[0].patch;assert.equal(patch.avatarUrl,undefined,'Missing photos preserve existing photo');}
assert.equal((await db.query("select payload->>'alliance' a from transfer_private.portal_records where key='absent'")).rows[0].a,'NvSP');
const renamed={...data,updateNames:true,at:new Date(Date.now()+1000).toISOString()};const rp=await call('hub-content-save',{operation:'preview',import:renamed});await assert.rejects(call('hub-content-save',{operation:'apply',import:renamed,expectedDigest:'stale',selected:['1001']}),/Records changed/);await call('hub-content-save',{operation:'apply',import:renamed,expectedDigest:rp.digest,selected:['1001']});
const p2=(await db.query("select payload from transfer_private.portal_records where key='one'")).rows[0].payload;assert.equal(p2.name,'Source Name');assert.equal(p2.previousGameNames.at(-1).name,'Current Name');
for(const change of [{wz:999},{members:[]},{members:[data.members[0],data.members[0]]},{members:[{...data.members[0],avatarUrl:'https://evil.invalid/a.jpg'}]},{members:[{...data.members[0],allianceRank:'R5'}]}])await assert.rejects(call('hub-content-save',{operation:'preview',import:{...data,...change}}));
const duplicate=await call('hub-content-save',{operation:'preview',import:{...data,members:[{uid:'999',name:'Source Name'}]}});assert.equal(duplicate.rows[0].state,'blocked');
// A roster refresh updates exact-ID membership and previews the old alliance.
await db.query("insert into transfer_private.portal_records values ('players','7001',1,$1)",[{...old,id:'7001',sourceUid:'7001',name:'Returning Member',alliance:'Other',server:'1615'}]);
const returning={...data,at:new Date().toISOString(),members:[{uid:'7001',name:'Returning Member'}]};
const membership=await call('hub-content-save',{operation:'preview',import:returning});
assert.equal(membership.rows[0].state,'update');assert.equal(membership.rows[0].patch.alliance,'NvSP');assert.equal(membership.rows[0].before.alliance,'Other');assert.equal(membership.rows[0].patch.server,'1616');
await call('hub-content-save',{operation:'apply',import:returning,expectedDigest:membership.digest,selected:['7001']});
const memberRecord=(await db.query("select payload from transfer_private.portal_records where key='7001'")).rows[0].payload;
assert.equal(memberRecord.alliance,'NvSP');assert.equal(memberRecord.allianceRank,'R4');assert.equal(memberRecord.history[0].previousValues.alliance,'Other');
await db.query("update transfer_private.portal_records set payload=$1 where key='7001'",[{...memberRecord,alliance:'Other',rosterRefreshedAt:new Date(Date.now()+1000).toISOString()}]);
assert.equal((await call('hub-content-save',{operation:'preview',import:returning})).rows[0].state,'unchanged','Older export cannot revert newer membership');
await db.query("update transfer_private.portal_records set payload=$1 where key='7001'",[{...memberRecord,deleted:true}]);
assert.equal((await call('hub-content-save',{operation:'preview',import:returning})).rows[0].state,'blocked','Archived record is not reactivated');
// Historical records must not block the uniquely identified current member.
const canonical={...old,id:'9001',name:'Current Member',sourceUid:'9001'};
const historic={...canonical,id:'legacy-9001',name:'Previous Name',alliance:'Other'};
await db.query("insert into transfer_private.portal_records values ('players','9001',1,$1),('players','legacy-9001',1,$2)",[canonical,historic]);
const duplicateInput={...data,at:new Date().toISOString(),members:[{uid:'9001',name:'Current Member',avatarUrl:'https://lastwar-cdn.akamaized.net/current.jpg'}]};
const canonicalPreview=await call('hub-content-save',{operation:'preview',import:duplicateInput});
assert.equal(canonicalPreview.rows[0].state,'update');assert.equal(canonicalPreview.rows[0].key,'9001');
await call('hub-content-save',{operation:'apply',import:duplicateInput,expectedDigest:canonicalPreview.digest,selected:['9001']});
assert.deepEqual((await db.query("select payload from transfer_private.portal_records where key='legacy-9001'")).rows[0].payload,historic,'Historical record stays untouched');
assert.equal((await db.query("select payload->>'avatarUrl' photo from transfer_private.portal_records where key='9001'")).rows[0].photo,duplicateInput.members[0].avatarUrl);
await db.query("update transfer_private.portal_records set payload=$1 where key='legacy-9001'",[{...historic,alliance:'NvSP'}]);
const ambiguous=await call('hub-content-save',{operation:'preview',import:duplicateInput});
assert.equal(ambiguous.rows[0].state,'blocked');assert.equal(ambiguous.rows[0].reviewRecords.length,2);
assert.deepEqual(ambiguous.rows[0].patch,{});await assert.rejects(call('hub-content-save',{operation:'apply',import:duplicateInput,expectedDigest:ambiguous.digest,selected:['9001']}),/not eligible/);
assert.ok(duplicate.rows[0].reviewRecords.some(r=>r.key==='one'),'Name collision exposes records to inspect');
// Do not infer a canonical identity from a name or arbitrary record key.
await db.query("update transfer_private.portal_records set payload=$1 where key='legacy-9001'",[historic]);
await db.query("update transfer_private.portal_records set key='arbitrary' where key='9001'");
assert.equal((await call('hub-content-save',{operation:'preview',import:duplicateInput})).rows[0].state,'blocked');
const migration=await fs.readFile(new URL('../supabase/migrations/20261211063203_nvsp_roster_review_resolution.sql',import.meta.url),'utf8');
await db.exec(migration);await db.exec(migration);
assert.equal((await call('hub-content-save',{operation:'preview',import:duplicateInput})).rows[0].state,'blocked');
for(const role of ['anon','authenticated'])assert.equal((await db.query("select has_function_privilege($1,'nova_evidence_private.nvsp_roster_refresh_store(text,jsonb)','execute') allowed",[role])).rows[0].allowed,false);
assert.deepEqual(await call('hub-content-list',{kind:'other'}),{existing:true});console.log('PASS: preview, protected fields, exact IDs, new-member opt-in, missing-member preservation, rename history, authorization, stale preview, idempotence, validation and migration repeatability.');
}finally{await db.close();}

import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

// Exercise both dispatchers against the real Passport session fixture.
export async function checkEligibility(db, call) {
 const read=file=>fs.readFile(new URL(file,import.meta.url),'utf8');
 const sql=name=>read('../supabase/migrations/'+name+'.sql');
 const migration=await sql('20261231191500_sapphire_eligibility');
 const matching=(await read('fixtures/profile-flag-directory-before.sql')).split('CREATE OR REPLACE FUNCTION public.nova_matching_store')[1];
 const leader=(await sql('20261212225747_roster_avr')).match(/create or replace function nova_evidence_private\.avr_leader[\s\S]*?\$\$;/)[0];
 const author=(await sql('20261213001241_leadership_penalties')).match(/create or replace function nova_evidence_private\.avr_author[\s\S]*?\$\$;/)[0];
 await db.exec(`create or replace function public.nova_matching_store${matching}
 revoke all on function public.nova_matching_store(text,jsonb) from public,anon,authenticated;
 grant execute on function public.nova_matching_store(text,jsonb) to service_role;
 alter table nova_evidence_private.admin_identities add column display_name text;
 ${leader}
 ${author}`);
 await db.exec("create table nova_evidence_private.pvp_workspace(alliance text primary key,players jsonb,events jsonb,settings jsonb);");
 await db.exec(migration.replace(/commit;\s*$/,'rollback;'));
 assert.equal((await db.query("select to_regclass('nova_evidence_private.eligibility') r")).rows[0].r,null);
 await db.exec(migration);await db.exec(migration);
 for(const role of ['anon','authenticated','service_role']){
  const result=(await db.query(`select
    has_table_privilege($1,'nova_evidence_private.eligibility','SELECT,INSERT,UPDATE,DELETE') direct,
    has_table_privilege($1,'nova_evidence_private.eligibility_audit','SELECT,INSERT,UPDATE,DELETE') audit,
    has_function_privilege($1,'nova_evidence_private.eligibility_action(text,jsonb,text,text)','EXECUTE') helper,
    has_function_privilege($1,'public.nova_matching_store(text,jsonb)','EXECUTE') rpc`,[role])).rows[0];
  assert.deepEqual(result,{direct:false,audit:false,helper:false,rpc:role==='service_role'});
 }
 await db.exec(`begin;
 insert into nova_evidence_private.admin_identities values('leader@test','p1','Deputy'),('owner@test','p2','Chief'),('out@test','p1','Out');
 update transfer_private.portal_records set payload=payload||'{"allianceRank":"R4"}' where key='p1';
 update transfer_private.portal_records set payload=payload||'{"allianceRank":"R5"}' where key='p2';`);
 const hub=async(op,extra={})=>(await db.query('select public.nova_matching_store($1,$2) r',[
  ['list','queue'].includes(op)?'player-search':'save-review',
  {staffEmail:'leader@test',playerKey:'p0',operation:'eligibility-'+op,...extra}])).rows[0].r;
 const mine=(action='list',args={})=>call('member-eligibility-'+action,{token:'1'.repeat(64),...args});
 const {today,entries}=await mine();
 assert.deepEqual(entries,[]);
 assert.equal((await mine('list',{token:''})).error,'invalid_session');
 const next=new Date(Date.parse(today)+86400000).toISOString().slice(0,10);
 const save={category:'canyon',eligibleOn:next,incidentOn:today,reason:'no-show',note:'Private note'};
 for(const staffEmail of ['out@test','off@test',null]){
  for(const op of ['queue','list','save'])assert.deepEqual(await hub(op,{...save,staffEmail}),{allowed:false});
 }
 for(const bad of [{reason:'private note'},{eligibleOn:today},{incidentOn:next},{category:'awards'},{position:1},{eligibleOn:'2027-02-30'}])
  assert.equal((await hub('save',{...save,...bad})).error,'invalid_eligibility');
 const row=(await hub('save',save)).entries[0];
 assert.equal(row.recordedBy,'Deputy');
 assert.equal((await hub('save',save)).conflict,true);
 const spoof={token:'2'.repeat(64),playerKey:'p0',staffEmail:'owner@test',accountId:'11111111-1111-4111-8111-111111111111'};
 assert.deepEqual((await mine('list',spoof)).entries,[]);
 const request={id:row.id,version:1,message:'Please check'};
 assert.equal((await mine('review',{...request,...spoof})).conflict,true);
 const response=await mine('review',{...request,playerKey:'p1'});
 assert.deepEqual(response.entries,[{id:row.id,version:2,reason:'no-show',category:'canyon',award:null,
  eligibleOn:next,incidentOn:today,position:null,startsOn:null,reviewStatus:'pending'}]);
 assert.equal((await mine('review',request)).conflict,true);
 assert.deepEqual(await hub('queue',{countOnly:true}),{allowed:true,count:1,names:['Player 0']});
 const queue=await hub('queue',{staffEmail:'owner@test'});
 assert.equal(queue.entries.length,1);
 assert.equal(queue.entries[0].reviewMessage,request.message);
 assert.equal(queue.entries[0].playerKey,'p0');
 assert.equal((await hub('save',{...save,id:row.id,version:2})).conflict,true);
 assert.equal((await hub('resolve',{id:row.id,version:2,outcome:'uphold',playerKey:'p1'})).conflict,true);
 assert.deepEqual((await hub('resolve',{id:row.id,version:2,outcome:'uphold',staffEmail:'owner@test'})).entries,[]);
 assert.equal((await hub('resolve',{id:row.id,version:2,outcome:'revoke'})).conflict,true);
 assert.equal((await mine()).entries[0].reviewStatus,'upheld');
 assert.equal((await hub('list')).entries[0].resolvedBy,'Chief');
 await hub('save',{...save,id:row.id,version:3,category:'desert'});
 assert.equal((await mine()).entries[0].category,'desert');
 await mine('review',{...request,version:4});
 await hub('resolve',{id:row.id,version:5,outcome:'revoke'});
 assert.deepEqual((await mine()).entries,[]);
 assert.equal((await db.query('select count(*)::int n from nova_evidence_private.eligibility_audit')).rows[0].n,6);
 await hub('save',{...save,category:'rotation',position:23,reason:'vs-strategy'});
 await hub('save',{...save,category:'awards',award:'top-vs',reason:'vs-strategy'});
 const rows=(await mine()).entries;
 const award=rows.find(r=>r.category==='awards'), rotation=rows.find(r=>r.category==='rotation');
 assert.equal(award.incidentOn,null);assert.equal(award.award,'top-vs');assert.equal(rotation.position,23);
 await hub('revoke',{id:rotation.id,version:1});
 await db.exec("update nova_evidence_private.eligibility set eligible_on=(now() at time zone 'Etc/GMT+2')::date");
 assert.deepEqual((await mine()).entries,[]);
 assert.equal((await mine('review',{id:award.id,version:1})).conflict,true);
 await db.exec(`update transfer_private.portal_records set payload=payload||'{"sourceUid":"123"}' where key='p0';
  insert into nova_evidence_private.pvp_workspace values('NvSP','{"123":{"name":"Test"}}','{}','{}');
  update nova_evidence_private.hub_staff set role='alliance_admin' where email='leader@test';`);
 const dateAgo=n=>new Date(Date.parse(today)-86400000*n).toISOString().slice(0,10);
 const storm=(days,mode='canyon')=>({date:dateAgo(days),mode,status:'done',times:{A:'10:00'},teamIds:['A'],
  teams:{A:{start:['123'],sub:[]}},registrations:{},noShows:['123']});
 const fixture=async(events,fairness={banScope:1,banDays:14})=>db.query("update nova_evidence_private.pvp_workspace set events=$1,settings=$2",[events,{fairness}]);
 for(const events of [{one:storm(14)},{one:storm(0)},{one:{...storm(2),excluded:true}},
   {one:storm(2),two:storm(2)},{one:{...storm(2),status:'planning'}}]){
  await fixture(events);assert.deepEqual((await mine()).entries,[]);
 }
 await fixture({one:storm(2)},{banUnit:1});assert.deepEqual((await mine()).entries,[]);
 await fixture({one:storm(2)},{banScope:0});
 assert.deepEqual((await mine()).entries.map(e=>e.category).sort(),['canyon','desert']);
 await fixture({one:storm(2)});
 const ban=(await mine()).entries[0];
 assert.equal(ban.eligibleOn,dateAgo(-12));assert.equal(ban.reason,'no-show');
 assert.equal((await hub('list')).entries[0].automatic,true);
 assert.equal((await mine('list',spoof)).entries.length,0);
 assert.equal((await db.query("select count(*)::int n from nova_evidence_private.eligibility where automatic")).rows[0].n,0);
 assert.equal((await mine('review',{id:ban.id,version:1,message:'Check attendance'})).entries[0].reviewStatus,'pending');
 assert.equal((await hub('queue')).entries[0].id,ban.id);
 assert.deepEqual((await hub('resolve',{id:ban.id,version:2,outcome:'revoke'})).entries,[]);
 assert.deepEqual((await mine()).entries,[]);
 const withdrawal=(days,mode)=>({...storm(days,mode),noShows:[],absences:{123:{kind:'withdrew'}}});
 await fixture({x:withdrawal(20),y:withdrawal(3,'desert')});
 const withdrawalBan=(await mine()).entries[0];
 assert.equal(withdrawalBan.reason,'repeated-withdrawal');assert.equal(withdrawalBan.category,'desert');
 await fixture({x:withdrawal(20),y:{...withdrawal(3,'desert'),teams:{A:{start:[],sub:[]}}}});
 assert.deepEqual((await mine()).entries,[]);
 assert.equal((await mine('review',{id:withdrawalBan.id,version:1})).conflict,true);
 await fixture({z:storm(1,'desert')});
 const direct=(await mine()).entries[0];
 await db.exec("update transfer_private.portal_records set payload=payload||'{\"sourceUid\":\"123\"}' where key='p1'");
 assert.deepEqual((await mine()).entries,[]);
 await db.exec("update transfer_private.portal_records set payload=payload-'sourceUid' where key='p1'");
 assert.equal((await hub('revoke',{id:direct.id,version:1})).entries.find(r=>r.id===direct.id).active,false);
 assert.deepEqual((await mine()).entries,[]);
 // The scheduler owns the live calculation. This stub checks that no snapshot
 // can freeze the position or make the Passport expose leadership evidence.
 await db.exec(`create table nova_evidence_private.eligibility_fixture
 (like nova_evidence_private.eligibility including defaults);
 create or replace function nova_evidence_private.eligibility_trains(k text,today date)
 returns setof nova_evidence_private.eligibility language sql stable security invoker set search_path='' as $$
 select * from nova_evidence_private.eligibility_fixture
 $$;
 insert into nova_evidence_private.eligibility_fixture
  (player_key,source_uid,automatic,category,award,reason,recorded_by,incident_on,starts_on,eligible_on,queue_position)
 values ('p0','123',true,'rotation',null,'vs-over','Rotation',current_date-2,null,'infinity',31),
 ('p0','123',true,'awards','all','vs-under','Rotation',current_date-2,current_date+2,current_date+16,null);`);
 const cases=(await mine()).entries;
 assert.equal(cases.length,2);
 assert.ok(cases.every(c=>c.incidentOn===null&&c.reason==='vs-strategy'));
 assert.equal((await mine('list',spoof)).entries.length,0);
 const live=cases.find(c=>c.category==='rotation');
 assert.equal(live.position,31);assert.equal(live.eligibleOn,null);
 assert.ok(cases.find(c=>c.category==='awards').startsOn>today);
 const upcoming=(await hub('list')).entries.find(c=>c.category==='awards');
 assert.equal(upcoming.upcoming,true);assert.equal(upcoming.active,false);
 await mine('review',{id:live.id,version:1});
 await db.exec('update nova_evidence_private.eligibility_fixture set queue_position=26 where category=\'rotation\'');
 const pending=(await hub('queue')).entries;
 assert.equal(pending.length,1);assert.equal(pending[0].position,26);assert.equal(pending[0].reason,'vs-over');
 assert.equal((await mine()).entries.find(c=>c.id===live.id).position,26);
 await hub('resolve',{id:live.id,version:2,outcome:'uphold'});
 await db.exec('update nova_evidence_private.eligibility_fixture set queue_position=18 where category=\'rotation\'');
 const upheld=(await mine()).entries.find(c=>c.id===live.id);
 assert.equal(upheld.position,18);assert.equal(upheld.reviewStatus,'upheld');
 await db.exec('delete from nova_evidence_private.eligibility_fixture');
 assert.deepEqual((await mine()).entries,[]);
 await db.exec("update nova_evidence_private.member_links set active=false where player_key='p0'");
 assert.deepEqual(await mine(),{allowed:false});
 await db.exec("update transfer_private.portal_records set payload=payload||'{\"allianceRank\":\"R3\"}' where key='p1'");
 assert.deepEqual(await hub('queue'),{allowed:false});
 await db.exec('rollback');
 console.log('PASS: eligibility session isolation, leadership gate, review lifecycle, audit, concurrency guards and expiry.');
}

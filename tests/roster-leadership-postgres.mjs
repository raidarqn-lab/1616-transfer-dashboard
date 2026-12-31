import assert from 'node:assert/strict';import fs from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');const db=new PGlite();
try{await db.exec(`create role anon;create role authenticated;create schema nova_evidence_private;create schema transfer_private;
create table transfer_private.portal_records(kind text,key text,payload jsonb,primary key(kind,key));
create table nova_evidence_private.manual_accounts(account_id uuid primary key,player_key text unique,leader_email text,username text,password_hash text,password_salt text,version bigint default 1,active boolean default true,account_type text);
create table nova_evidence_private.member_links(account_id uuid,player_key text,active boolean);
create table nova_evidence_private.r3_plus(player_key text primary key,enabled boolean);
create table nova_evidence_private.hub_staff(email text primary key,role text,alliances jsonb,bounties boolean,events boolean,announcements boolean,accounts_manage boolean,status text,updated_by text,updated_at timestamptz default now());
create table nova_evidence_private.admin_identities(email text primary key,id uuid default gen_random_uuid(),display_name text,player_key text,revision bigint default 1,updated_at timestamptz default now(),updated_by text);
create table nova_evidence_private.hub_audit(actor_email text,action text,subject text,detail jsonb);
create function nova_evidence_private.is_current_nvsp(p jsonb) returns boolean language sql as $$select coalesce(p->>'server'='1616' and p->>'alliance'='NvSP' and coalesce(p->>'deleted','false')<>'true' and coalesce(p->>'status','')<>'deleted' and nullif(p->>'mergedInto','') is null,false)$$;
create function nova_evidence_private.manual_identity(account uuid) returns jsonb language sql stable as $$select jsonb_build_object('id',a.account_id,'username',a.username,'playerRef',a.player_key,'leaderEmail',case when h.status='active' then a.leader_email end,'role',a.account_type) from nova_evidence_private.manual_accounts a left join nova_evidence_private.hub_staff h on h.email=a.leader_email where a.account_id=account and a.active and (h.status='active' or a.account_type in ('applicant_messenger','leadership_report') or exists(select 1 from nova_evidence_private.member_links m join transfer_private.portal_records p on p.key=m.player_key where m.account_id=a.account_id and m.active and nova_evidence_private.is_current_nvsp(p.payload)))$$;
create function nova_evidence_private.member_intake_action(action text,args jsonb) returns jsonb language sql as $$select jsonb_agg(jsonb_build_object('leadership',a1.leader_email is not null)) from nova_evidence_private.manual_accounts a1$$;
insert into nova_evidence_private.hub_staff values('owner@test','master','["NvSP"]',true,true,true,true,'active','owner',now());`);
const ids=Array.from({length:9},(_,i)=>`00000000-0000-4000-8000-${String(i+1).padStart(12,'0')}`);
for(let i=0;i<9;i++){
 await db.query("insert into transfer_private.portal_records values('players',$1,$2)",['p'+i,{name:'Player '+i,alliance:i===5?'WaE':'NvSP',server:i===6?'1605':'1616',allianceRank:i===0?'R4':i===1?'R5':i===2||i===3?'R3':i===4?'R2':'R4'}]);
 await db.query('insert into nova_evidence_private.manual_accounts(account_id,player_key,username,password_hash,password_salt,leader_email,account_type) values($1,$2,$2,$3,$4,$5,$6)',[ids[i],'p'+i,'a'.repeat(64),'b'.repeat(64),i===7?'owner@test':null,i===8?'applicant_messenger':null]);
 await db.query('insert into nova_evidence_private.member_links values($1,$2,true)',[ids[i],'p'+i]);
}
await db.exec("insert into nova_evidence_private.r3_plus values('p2',true),('p4',true)");
const credentials=async()=>(await db.query('select account_id,username,password_hash,password_salt,version,leader_email from nova_evidence_private.manual_accounts order by account_id')).rows;
const before=await credentials();const sql=await fs.readFile(new URL('../backend/roster-leadership-access.sql',import.meta.url),'utf8');await db.exec(sql);await db.exec(sql);
const identity=async i=>(await db.query('select nova_evidence_private.manual_identity($1) r',[ids[i]])).rows[0].r;
for(const i of [0,1,2])assert.match((await identity(i)).leaderEmail,/^roster-/);
for(const i of [3,4,5,6,8])assert.equal((await identity(i))?.leaderEmail??null,null);
assert.equal((await identity(7)).leaderEmail,'owner@test');assert.equal((await identity(8)).role,'applicant_messenger');
assert.deepEqual(await credentials(),before,'credentials and ranks must not change');
assert.equal((await db.query('select count(*) n from nova_evidence_private.roster_leadership_access')).rows[0].n,3);
assert.equal((await db.query("select count(*) n from nova_evidence_private.hub_staff where email like 'roster-%' and (accounts_manage or role='master' or alliances<>'[\"NvSP\"]'::jsonb)")).rows[0].n,0);
// Role and membership changes affect an existing identity immediately.
await db.exec("update nova_evidence_private.r3_plus set enabled=false where player_key='p2'");assert.equal((await identity(2)).leaderEmail,null);
await db.exec("update nova_evidence_private.r3_plus set enabled=true where player_key='p2'");assert.ok((await identity(2)).leaderEmail);
await db.exec("update transfer_private.portal_records set payload=jsonb_set(payload,'{allianceRank}','\"R3\"') where key='p0'");assert.equal((await identity(0)).leaderEmail,null);
await db.exec("update transfer_private.portal_records set payload=jsonb_set(payload,'{allianceRank}','\"R4\"') where key='p0'");assert.ok((await identity(0)).leaderEmail);
await db.exec("update transfer_private.portal_records set payload=jsonb_set(payload,'{alliance}','\"WaE\"') where key='p0'");assert.equal(await identity(0),null);
assert.equal((await db.query("select status from nova_evidence_private.hub_staff h join nova_evidence_private.roster_leadership_access a on a.email=h.email where a.player_key='p0'")).rows[0].status,'revoked');
await db.exec("update nova_evidence_private.manual_accounts set active=false where player_key='p1'");assert.equal(await identity(1),null);
await db.exec("update nova_evidence_private.manual_accounts set active=true where player_key='p1'");assert.ok((await identity(1)).leaderEmail);
await db.exec("update nova_evidence_private.hub_staff set status='revoked' where email=(select email from nova_evidence_private.roster_leadership_access where player_key='p2')");
await db.exec("update transfer_private.portal_records set payload=jsonb_set(payload,'{name}','\"New Name\"') where key='p2'");assert.equal((await identity(2)).leaderEmail,null,'owner revocation survives unrelated profile edits');
await db.exec(sql);assert.equal((await identity(2)).leaderEmail,null,'owner revocation survives migration rerun');
await db.exec("insert into nova_evidence_private.r3_plus values('p3',true)");assert.ok((await identity(3)).leaderEmail,'new R3+ gets same-login access');
await db.exec("delete from nova_evidence_private.r3_plus where player_key='p3'");assert.equal((await identity(3)).leaderEmail,null);
await db.exec("update transfer_private.portal_records set payload=payload||'{\"deleted\":true}' where key='p1'");assert.equal(await identity(1),null);
assert.deepEqual(await credentials(),before);
for(const fn of ['manual_identity(uuid)','roster_leader_eligible(uuid)','sync_roster_leadership(text)'])assert.equal((await db.query("select has_function_privilege('anon',$1,'execute') ok",['nova_evidence_private.'+fn])).rows[0].ok,false);
await db.exec(`alter table nova_evidence_private.manual_accounts add column updated_at timestamptz;
create table nova_evidence_private.manual_sessions(account_id uuid);
update nova_evidence_private.manual_accounts set account_type='standard' where account_type is null;
update transfer_private.portal_records set payload=payload||'{"sourceUid":"12345678"}' where key='p3';
insert into nova_evidence_private.manual_sessions select account_id from nova_evidence_private.manual_accounts where player_key='p3';`);
const baseline=await fs.readFile(new URL('../backend/member-intake.sql',import.meta.url),'utf8');
await db.exec(baseline.slice(baseline.indexOf('create or replace function nova_evidence_private.member_exit_revoke'),baseline.lastIndexOf('commit;')));
const upgrade=await fs.readFile(new URL('../supabase/migrations/20261231230000_sapphire_member_return.sql',import.meta.url),'utf8');
await db.exec(upgrade);
const move=patch=>db.query("update transfer_private.portal_records set payload=payload||$1::jsonb where key='p3'",[patch]);
const state=async()=> (await db.query(`select a.active,l.active linked,a.version,
 (select count(*) from nova_evidence_private.manual_sessions) sessions
 from nova_evidence_private.manual_accounts a join nova_evidence_private.member_links l using(account_id) where a.player_key='p3'`)).rows[0];
await move({alliance:'WaE'});
assert.deepEqual(await state(),{active:false,linked:false,version:2,sessions:0});
assert.equal(await identity(3),null);
await move({alliance:'WaE'});
await db.exec(upgrade);
await move({alliance:'NvSP',name:'Renamed'});
assert.deepEqual(await state(),{active:true,linked:true,version:3,sessions:0});
assert.equal((await identity(3)).leaderEmail,null);
await move({alliance:'NvSP'});
assert.equal((await state()).version,3);
assert.equal((await credentials())[3].password_hash,before[3].password_hash);
for(const scenario of ['before','during','different UID','deleted','merged','server','missing UID']){
 await db.exec('begin');
 const disable="update nova_evidence_private.manual_accounts set active=false,version=version+1 where player_key='p3'";
 if(scenario==='before')await db.exec(disable);
 await move({alliance:'WaE',...({deleted:{deleted:true},merged:{mergedInto:'p2'},server:{server:'1605'},'missing UID':{sourceUid:null}}[scenario])});
 if(scenario==='during')await db.exec(disable);
 await move({alliance:'NvSP',server:'1616',deleted:false,mergedInto:null,sourceUid:scenario==='different UID'?'99999999':'12345678'});
 assert.equal((await state()).active,false,scenario);
 assert.equal((await state()).linked,false,scenario);
 await db.exec('rollback');
}
assert.equal((await db.query("select count(*) n from nova_evidence_private.hub_audit where action='member-login-restored'")).rows[0].n,1);
for(const scenario of ['uid swap','uid reversal','hard delete']){
 await db.exec('begin');
 if(scenario==='uid swap')await move({sourceUid:'55555555'});
 else{
  await move({alliance:'WaE'});
  if(scenario==='hard delete')await db.exec("delete from transfer_private.portal_records where key='p3'");
  else{
   await move({sourceUid:'55555555'});
   await move({sourceUid:'12345678',alliance:'NvSP'});
  }
 }
 assert.equal((await state()).active,false,scenario);
 assert.equal((await db.query("select count(*) n from nova_evidence_private.sapphire_departures")).rows[0].n,0);
 await db.exec('rollback');
}
const permissions=await fs.readFile(new URL('../supabase/migrations/20261220015424_leadership_permissions.sql',import.meta.url),'utf8');
await db.exec('create role service_role;'+permissions.slice(0,permissions.indexOf('create function nova_evidence_private.leadership_directory')));
await move({allianceRank:'R4'});
assert.ok((await identity(3)).leaderEmail);
await db.exec("update nova_evidence_private.hub_staff set access_suspended=true where email=(select email from nova_evidence_private.roster_leadership_access where player_key='p3')");
await move({alliance:'WaE'});
await move({alliance:'NvSP'});
assert.equal((await state()).active,true);
assert.equal((await identity(3)).leaderEmail,null);
console.log('PASS: departure, same-UID return, duplicate, migration replay, sessions, manual holds and identity guards');
console.log('PASS: eligible R4/R5/R3+, no regular-member/other-alliance access, unchanged credentials/ranks, immediate revocation, future designation changes, explicit owner override, existing special/owner roles, idempotency and private functions.');
}finally{await db.close()}

// Runs entirely inside an isolated PostgreSQL instance with synthetic identities.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const {PGlite}=await import(process.env.PGLITE_ENTRY||process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
const file=new URL('../supabase/migrations/20261220015424_leadership_permissions.sql',import.meta.url);
const owner='owner@example.invalid',admin='admin@example.invalid',regular='leader@example.invalid';
const master='master@example.invalid',roster='roster-test@members.join1616.invalid';
const run=async(actor,action,body={})=>(await db.query('select public.nova_hub_store($1,$2) result',[action,{...body,staffEmail:actor}])).rows[0].result;
const list=async actor=>(await run(actor,'hub-staff-list')).staff;
const get=async email=>(await list(owner)).find(x=>x.email===email);
const save=(actor,item,patch={})=>run(actor,'hub-staff-save',{...item,hubAccess:item.status==='active',expectedVersion:item.accessVersion||null,...patch});
const denied=promise=>assert.rejects(promise,{code:'42501'});
const ok=async p=>assert.equal((await p).ok,true);
try{
 await db.exec(`
 create role anon; create role authenticated; create role service_role;
 create schema nova_evidence_private; create schema transfer_private;
 create table transfer_private.portal_control(singleton boolean primary key,admin_email text,revision bigint default 0);
 insert into transfer_private.portal_control values(true,'${owner}',0);
 create table transfer_private.portal_records(kind text,key text,payload jsonb,revision bigint default 1,primary key(kind,key));
 insert into transfer_private.portal_records(kind,key,payload) values('access','${regular}','{"status":"active","role":"support"}');
 create table nova_evidence_private.hub_staff(email text primary key,role text,alliances jsonb default '["NvSP"]',
  bounties boolean default false,events boolean default true,announcements boolean default false,accounts_manage boolean default false,
  status text default 'active',updated_by text,updated_at timestamptz default now(),
  check(not accounts_manage or email='${owner}'),check(role<>'master' or email in ('${owner}','${master}')));
 insert into nova_evidence_private.hub_staff(email,role,accounts_manage) values ('${owner}','master',true),
   ('${master}','master',false),('${admin}','r4',false),('${regular}','r4',false),('${roster}','r4',false);
 create table nova_evidence_private.roster_leadership_access(email text,account_id uuid,eligible boolean);
 insert into nova_evidence_private.roster_leadership_access values ('${roster}',gen_random_uuid(),true);
 create table nova_evidence_private.hub_audit(actor_email text,action text,subject text,detail jsonb);
 create function nova_evidence_private.admin_name(text) returns text language sql as $$select 'Name'::text$$;
 create function nova_evidence_private.roster_leader_eligible(uuid) returns boolean language sql as $$select true$$;
 create function nova_evidence_private.hub_before_custom_recurrence(text,jsonb) returns jsonb language sql as
 $$select jsonb_build_object('role',role,'accountsManage',accounts_manage) from nova_evidence_private.hub_staff where email=$2->>'staffEmail' and status='active'$$;
 create function public.nova_hub_store(action text,args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
 begin
 if action='hub-content-list' and args->>'kind'='nvsp-alliance-tech' then return '[]'; end if;
 return '{"other":true}';
 end $$;
 revoke all on function public.nova_hub_store(text,jsonb) from public;
 grant execute on function public.nova_hub_store(text,jsonb) to service_role;`);
 const {digest}=(await db.query("select md5(prosrc) digest from pg_proc where proname='nova_hub_store'")).rows[0];
 await db.exec(readFileSync(file,'utf8').replace('946bb4b85d660b70382540d66ebc9115',digest));
 assert.deepEqual(await run(regular,'hub-content-list'),{other:true});
 assert.deepEqual(await run(regular,'hub-content-list',{kind:'nvsp-alliance-tech'}),[]);
 for(const role of ['anon','authenticated','service_role']){
  for(const routine of ['leadership_permissions(text,jsonb)','leadership_directory(text,boolean)']){
   assert.equal((await db.query("select has_function_privilege($1,$2,'execute') as allowed",[role,'nova_evidence_private.'+routine])).rows[0].allowed,false);
  }
 }
 await denied(list(admin));
 await denied(list(master));
 await denied(list('unknown@example.invalid'));
 await denied(save(owner,await get(owner),{accountsManage:false}));
 await ok(save(owner,await get(admin),{leadershipAdmin:true}));
 assert.deepEqual(await run(admin,'hub-access'),{role:'r4',accountsManage:false,leadershipAdmin:true});
 assert.deepEqual((await list(admin)).map(x=>x.email),[regular,roster]);
 const before=await get(regular);
 await assert.rejects(run(owner,'hub-staff-revoke',{email:regular}),/Reload the portal/);
 await denied(save(regular,before,{leadershipAdmin:true}));
 await denied(run(master,'hub-staff-revoke',{email:regular,expectedVersion:before.accessVersion}));
 for(const email of [admin,owner,master]){
  const protectedItem=await get(email);
  await denied(save(admin,protectedItem,{accountsManage:false,leadershipAdmin:false}));
  await denied(run(admin,'hub-staff-revoke',{email,expectedVersion:protectedItem.accessVersion}));
 }
 await denied(save(admin,before,{leadershipAdmin:true}));
 await denied(save(admin,before,{accountsManage:true}));
 await denied(save(admin,{...before,email:'new@example.invalid',accessVersion:null}));
 await assert.rejects(save(admin,before,{role:'master'}),/Invalid permissions/);
 await assert.rejects(save(owner,await get(roster),{transferAccess:true}),/Ineligible roster/);
 await assert.rejects(save(admin,before,{alliances:[]}),/Invalid alliances/);
 await ok(save(admin,before,{events:false,alliances:['NvSP','WaE']}));
 assert.equal((await save(owner,before,{transferAccess:false})).conflict,true);
 await ok(save(admin,await get(regular),{hubAccess:false}));
 assert.equal((await get(regular)).status,'revoked');
 assert.equal((await get(regular)).transferAccess,true);
 await ok(save(admin,await get(regular),{transferAccess:false}));
 assert.equal((await get(regular)).status,'revoked');
 assert.equal((await get(regular)).transferAccess,false);
 await ok(save(admin,await get(regular),{transferAccess:true}));
 assert.equal((await db.query("select payload->>'role' as role from transfer_private.portal_records where kind='access'")).rows[0].role,'support');
 await ok(run(admin,'hub-staff-restore',{email:regular,expectedVersion:(await get(regular)).accessVersion}));
 await ok(run(admin,'hub-staff-revoke',{email:regular,expectedVersion:(await get(regular)).accessVersion,revokeTransfer:true}));
 assert.equal((await get(regular)).transferAccess,false);
 await ok(save(owner,await get(roster),{hubAccess:false}));
 await db.query("update nova_evidence_private.hub_staff set status='active' where email=$1",[roster]);
 assert.equal((await get(roster)).status,'revoked');
 await ok(save(owner,await get(master),{transferAccess:true}));
 assert.equal((await get(master)).accountsManage,false);
 const email='new@example.invalid';
 await ok(save(owner,{...before,email,accessVersion:null},{hubAccess:false,transferAccess:true}));
 const independent=await get(email);
 assert(independent.transferOnly&&independent.transferAccess&&independent.status==='revoked');
 await denied(save(admin,independent,{hubAccess:true}));
 await ok(save(owner,independent,{hubAccess:true}));
 assert.equal((await get(email)).status,'active');
 const stale=await get(email);
 await ok(save(owner,stale,{leadershipAdmin:true}));
 await denied(save(admin,stale,{transferAccess:false}));
 await ok(save(owner,await get(admin),{leadershipAdmin:false}));
 await denied(list(admin));
 await denied(save(admin,await get(regular),{hubAccess:true}));
 await ok(run(owner,'hub-staff-revoke',{email,expectedVersion:(await get(email)).accessVersion,revokeTransfer:true}));
 await ok(run(owner,'hub-staff-restore',{email,expectedVersion:(await get(email)).accessVersion}));
 assert.equal((await get(email)).leadershipAdmin,false);
 assert.equal((await db.query("select count(*)::int n from nova_evidence_private.hub_audit where actor_email=$1",[admin])).rows[0].n,6);
 console.log('Leadership permissions passed. Scope, grants, transfers, revocation, audit and stale edits verified.');
}finally{await db.close()}

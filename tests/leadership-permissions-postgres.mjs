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
 await db.exec(`
 create table nova_evidence_private.admin_identities(email text primary key,player_key text);
 create table nova_evidence_private.r3_plus(player_key text primary key,enabled boolean);
 create table nova_evidence_private.manual_accounts(account_id uuid primary key,player_key text unique,username text,account_type text,leader_email text);
 create function nova_evidence_private.is_current_nvsp(jsonb) returns boolean language sql as $$select $1->>'alliance'='NvSP'$$;
 create function nova_evidence_private.manual_identity(uuid) returns jsonb language sql as $$select jsonb_build_object('leaderEmail','${roster}')$$;
 insert into nova_evidence_private.admin_identities values ('${regular}','p'),('${roster}','p'),('${master}','other');
 insert into transfer_private.portal_records(kind,key,payload) values ('players','p','{"name":"Blue","alliance":"NvSP","allianceRank":"R3"}'),
 ('players','other','{"name":"Blue","alliance":"NvSP","allianceRank":"R4"}');
 insert into nova_evidence_private.r3_plus values('p',true);
 insert into nova_evidence_private.manual_accounts values(gen_random_uuid(),'p','blue_login','standard',null),
 (gen_random_uuid(),'other','private_messenger','applicant_messenger',null);`);
 await db.exec(readFileSync(new URL('../supabase/migrations/20261221033702_leadership_login_directory.sql',import.meta.url),'utf8'));
 for(const item of [await get(regular),await get(roster)]){
  assert.equal(item.playerKey,'p');
  assert.equal(item.username,'blue_login');
  assert.equal(item.passwordLogin,item.email===roster);
  assert.equal(item.rosterRank,'R3');
  assert.equal(item.r3Plus,true);
 }
 assert(!('username' in await get(master)));
 assert.deepEqual(await run(regular,'hub-content-list'),{other:true});
 assert.deepEqual(await run(regular,'hub-content-list',{kind:'nvsp-alliance-tech'}),[]);
 for(const role of ['anon','authenticated','service_role']){
  for(const routine of ['leadership_permissions(text,jsonb)','leadership_directory(text,boolean)','leadership_login_directory(text,boolean)']){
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
 for(const row of await list(admin)){
  assert(!('username' in row||'passwordLogin' in row));
  assert.equal(row.playerKey,'p');
 }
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
 // Confirm the same scope for both active credentials without priority by name.
 await db.exec(`
  alter table nova_evidence_private.manual_accounts add column version bigint default 1,
   add column display_name text,add column active boolean default true,add column updated_by text,
   add column password_hash text,add column password_salt text,add column updated_at timestamptz;
  alter table nova_evidence_private.roster_leadership_access add column player_key text;
  update nova_evidence_private.roster_leadership_access set player_key='p',account_id=(select account_id from nova_evidence_private.manual_accounts where player_key='p');
  update nova_evidence_private.hub_staff set status='active',access_suspended=false where email in ('${roster}','${regular}');
  insert into nova_evidence_private.hub_staff(email,role) values('alias@example.invalid','r4');
  insert into nova_evidence_private.admin_identities values ('alias@example.invalid','p');
  update nova_evidence_private.manual_accounts set player_key=null,display_name='Blue' where username='private_messenger';
  create table nova_evidence_private.manual_sessions(account_id uuid);
  insert into nova_evidence_private.manual_sessions select account_id from nova_evidence_private.manual_accounts;
  create function nova_evidence_private.is_raid_owner(text) returns boolean language sql as $$select $1='${owner}'$$;
  drop function nova_evidence_private.manual_identity(uuid);
  create function nova_evidence_private.manual_identity(account uuid) returns jsonb language sql as $$
    select case when account_type='standard' then jsonb_build_object('playerRef',player_key,'leaderEmail',(select email from nova_evidence_private.hub_staff where email='${roster}' and status='active'))
       else jsonb_build_object('role',account_type) end from nova_evidence_private.manual_accounts where account_id=account and active
  $$;
  create function public.nova_manual_accounts(action text,args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
  begin
   if action='applicant-messenger-list' then return '{}'; end if;
   return null;
  end $$;
  revoke all on function public.nova_manual_accounts(text,jsonb) from public;
  grant execute on function public.nova_manual_accounts(text,jsonb) to service_role;`);
 await db.exec(readFileSync(new URL('../supabase/migrations/20261221034611_verified_leader_logins.sql',import.meta.url),'utf8'));
 await db.exec(`insert into nova_evidence_private.verified_leader_logins
  select 'p',a.account_id,'${roster}','${regular}','alias@example.invalid',t.account_id,t.account_type
  from nova_evidence_private.manual_accounts a cross join nova_evidence_private.manual_accounts t
  where a.username='blue_login' and t.username='private_messenger'`);
 const identities=async()=>(await db.query('select nova_evidence_private.manual_identity(account_id) as u from nova_evidence_private.manual_accounts where active')).rows.map(x=>x.u);
 const rpc=async(name,args)=>(await db.query('select public.nova_manual_accounts($1,$2) as r',[name,args])).rows[0].r;
 const google=async verifiedEmail=>(await rpc('verified-google-login',{verifiedEmail})).email;
 assert.equal(await google('alias@example.invalid'),regular);
 assert.equal(await google('other@example.invalid'),'other@example.invalid');
 for(const row of await identities()){
  assert.equal(row.leaderEmail,regular);
  assert.equal(row.role,'applicant_messenger');
 }
 const tool=(await get(regular)).linkedPassword;
 assert.equal(tool.username,'private_messenger');
 assert.equal((await get(roster)).primaryLogin,regular);
 await denied(save(owner,await get(roster)));
 const reset=patch=>rpc('hub-login-linked-reset',{accountId:tool.id,version:1,username:tool.username,playerKey:'p',
   staffEmail:owner,hash:'a'.repeat(64),salt:'b'.repeat(64),...patch});
 assert.equal((await reset({staffEmail:master})).error,'access_denied');
 for(const patch of [{playerKey:'other'},{username:'blue_login'},{version:2}]){
  assert.equal((await reset(patch)).error,'account_changed');
 }
 assert((await reset({})).ok);
 assert.equal((await reset({})).error,'account_changed');
 assert.deepEqual((await db.query('select username,version::int v from nova_evidence_private.manual_sessions join nova_evidence_private.manual_accounts using(account_id)')).rows,[{username:'blue_login',v:1}]);
 await db.exec("update nova_evidence_private.admin_identities set player_key='other' where email='alias@example.invalid'");
 assert.equal(await google('alias@example.invalid'),null);
 await db.exec(`update nova_evidence_private.hub_staff set access_suspended=true where email='${regular}'`);
 for(const row of await identities())assert(!row.leaderEmail);
 assert.equal((await reset({version:2})).error,'account_changed');
 // Deleting leadership grants is a separate owner-only action.
 await db.exec(`
  create table nova_evidence_private.leader_invitations(player_key text primary key,revoked_at timestamptz,
    expires_at timestamptz default now()+interval '1 day',claimed_at timestamptz);
  insert into nova_evidence_private.leader_invitations(player_key) values('p'),('other');
  update nova_evidence_private.admin_identities set player_key='p' where email='alias@example.invalid';
  insert into nova_evidence_private.admin_identities values ('former@example.invalid','p');
  insert into nova_evidence_private.hub_staff(email,role,status) values('former@example.invalid','r4','revoked');
  update nova_evidence_private.hub_staff set leadership_admin=true where email='${admin}';`);
 await db.exec(readFileSync(new URL('../supabase/migrations/20261221041108_delete_leadership_access.sql',import.meta.url),'utf8'));
 for(const role of ['anon','authenticated','service_role']){
  assert.equal((await db.query("select has_function_privilege($1,'nova_evidence_private.delete_leadership_access(jsonb)','execute') as allowed",[role])).rows[0].allowed,false);
 }
 const removal=async target=>{
  const selected=await get(target);
  const group=(await list(owner)).filter(row=>row.email===target||selected.playerKey&&row.playerKey===selected.playerKey);
  return {email:target,confirmed:true,expectedVersion:selected.accessVersion,expectedAccess:Object.fromEntries(
   group.map(row=>[row.email,{version:row.accessVersion,playerKey:row.playerKey,primaryLogin:row.primaryLogin??null,
    username:row.username??null,linkedUsername:row.linkedPassword?.username??null}]))};
 };
 const remove=(body,actor=owner)=>run(actor,'hub-staff-delete',body);
 const draft=await removal(regular);
 for(const actor of [admin,master,regular,'unknown@example.invalid'])await denied(remove(draft,actor));
 await denied(remove(await removal(owner)));
 await denied(remove(await removal(roster)));
 await assert.rejects(remove({...draft,confirmed:false}),/Confirm leadership/);
 await assert.rejects(remove({...draft,expectedVersion:null}),/Confirm leadership/);
 const incomplete=structuredClone(draft);
 delete incomplete.expectedAccess[roster];
 assert((await remove(incomplete)).conflict);
 const injected=structuredClone(draft);
 injected.expectedAccess[master]=(await removal(master)).expectedAccess[master];
 assert((await remove(injected)).conflict);
 await db.exec(`update nova_evidence_private.hub_staff set events=not events where email='${roster}'`);
 assert((await remove(draft)).conflict);
 await db.exec(`insert into nova_evidence_private.admin_identities values ('${owner}','p')`);
 await denied(remove(await removal(regular)));
 await db.exec(`delete from nova_evidence_private.admin_identities where email='${owner}'`);
 const approved=await removal(regular);
 assert.equal(Object.keys(approved.expectedAccess).length,4);
 const revision=async()=>(await db.query('select revision::int n from transfer_private.portal_control')).rows[0].n;
 const rev=await revision();
 await ok(remove(approved));
 assert.equal(await revision(),rev+1);
 assert((await remove(approved)).conflict);
 assert((await run(owner,'hub-staff-restore',{email:regular,expectedVersion:approved.expectedVersion})).conflict);
 for(const login in approved.expectedAccess)assert.equal(await get(login),undefined);
 assert(await get(master)); // same display name, distinct player
 for(const row of await identities())assert(!row.leaderEmail);
 assert.equal((await identities()).length,2);
 assert.equal((await reset({version:2})).error,'account_changed');
 assert.deepEqual((await db.query("select player_key from nova_evidence_private.leader_invitations where revoked_at is not null")).rows,[{player_key:'p'}]);
 assert.equal((await db.query("select jsonb_array_length(detail->'previous') n from nova_evidence_private.hub_audit where action='hub-staff-delete'")).rows[0].n,4);
 assert.equal((await db.query('select count(*)::int n from nova_evidence_private.roster_leadership_access')).rows[0].n,1);
 assert.equal((await db.query("select count(*)::int n from transfer_private.portal_records where kind='players'")).rows[0].n,2);
 assert.equal((await db.query('select count(*)::int n from nova_evidence_private.manual_sessions')).rows[0].n,1);
 await ok(remove(await removal(email))); // unlinked active login
 assert.equal(await get(email),undefined);
 const standalone='standalone@example.invalid';
 await db.exec(`insert into transfer_private.portal_records(kind,key,payload) values('access','${standalone}','{"role":"lead","status":"active"}')`);
 await ok(remove(await removal(standalone)));
 assert.equal(await get(standalone),undefined);
 await ok(save(owner,await get(admin),{leadershipAdmin:false,hubAccess:false}));
 await ok(remove(await removal(admin))); // revoked with no Transfer grant
 assert.equal(await get(admin),undefined);
 assert(await get(owner));
 console.log('Leadership permissions passed. Scope, grants, transfers, revocation, audit and stale edits verified.');
}finally{await db.close()}

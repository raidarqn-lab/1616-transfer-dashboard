// Runs inside the Discord fixture after loading the historical migrations.
// Reuse its isolated role catalog, service tickets and local net.http_post stub.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=file=>readFile(new URL('../'+file,import.meta.url),'utf8');
export async function testMasterTools({db,hub,run,single}){
 await db.exec('begin');
 try{
  await db.exec(`
   alter table transfer_private.portal_control add column admin_email text default 'owner';
   alter table nova_evidence_private.hub_staff add primary key(email),
    add column bounties boolean default true,add column events boolean default true,
    add column announcements boolean default true,add column updated_at timestamptz default now(),add column updated_by text;
   update nova_evidence_private.hub_staff set accounts_manage=false where email='second';
   alter table nova_evidence_private.admin_identities add column display_name text;
   insert into nova_evidence_private.admin_identities values('owner','protected','Raid'),('second','second-player','Raid');
   insert into transfer_private.portal_records values
    ('officer-player','players','{"name":"Officer","server":"1616","alliance":"NvSP","allianceRank":"R4"}',1),
    ('regular','players','{"name":"Regular member","server":"1616","alliance":"NvSP"}',1),
    ('protected','players','{"name":"Protected person","server":"1616","alliance":"NvSP"}',1);
   create table nova_evidence_private.hub_audit(actor_email text,action text,subject text,detail jsonb);
   create table nova_evidence_private.manual_accounts(account_id uuid primary key,player_key text unique,leader_email text,
    username text unique,password_hash text,password_salt text,version bigint default 1,active boolean default true,
    account_type text default 'standard',updated_at timestamptz default now(),updated_by text,display_name text,
    temporary_password boolean default false);
   insert into nova_evidence_private.manual_accounts(account_id,player_key,username)
    values(gen_random_uuid(),'protected','private_user');
   create table nova_evidence_private.member_links(account_id uuid primary key,player_key text,active boolean,historical_until timestamptz);
   create table nova_evidence_private.manual_sessions(account_id uuid);
   create table nova_evidence_private.roster_leadership_access(email text,account_id uuid,player_key text,eligible boolean);
   create function nova_evidence_private.admin_name(text) returns text language sql as $$select 'Raid'::text$$;
   create function nova_evidence_private.hub_before_custom_recurrence(text,jsonb) returns jsonb language sql as
    $$select jsonb_build_object('role',role,'accountsManage',accounts_manage) from nova_evidence_private.hub_staff
      where email=$2->>'staffEmail' and status='active'$$;
   create function public.nova_hub_store(action text,args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
   begin
    if action='hub-content-list' and args->>'kind'='nvsp-alliance-tech' then return '[]'; end if;
    if action='hub-content-list' and args->>'kind'='vs-sync-status' then return '{}'; end if;
    return '{}';
   end $$;
   revoke all on function public.nova_hub_store(text,jsonb) from public;
   grant execute on function public.nova_hub_store(text,jsonb) to service_role;
  `);
  const manual=await source('backend/applicant-messenger.sql');
  const intake=await source('backend/member-intake.sql');
  await db.exec(manual.slice(manual.indexOf('create or replace function public.nova_manual_accounts'),manual.lastIndexOf('commit;')));
  await db.exec(intake.slice(intake.indexOf('create or replace function nova_evidence_private.member_intake_action'),intake.indexOf('do $$declare definition text; injection')));
  await db.exec('revoke all on function public.nova_manual_accounts(text,jsonb) from public;grant execute on function public.nova_manual_accounts(text,jsonb) to service_role;');
  const digest=sig=>run('select md5(prosrc) r from pg_proc where oid=$1::regprocedure',sig);
  const legendSchema=await source('supabase/migrations/20261220004109_lw_field_legend.sql');
  await db.exec(legendSchema.replace('78cd11ecaa4bedee762dd8b394ef7efb',await digest('public.nova_hub_store(text,jsonb)')));
  await db.exec(`insert into nova_evidence_private.lw_field_legend(payload) values
   ('{"fields":[],"codes":[],"meta":{},"sources":[],"suggestions":{},"legend":true}')`);
  const prior=await source('supabase/migrations/20261220015424_leadership_permissions.sql');
  await db.exec(prior.replace('946bb4b85d660b70382540d66ebc9115',await digest('public.nova_hub_store(text,jsonb)')));
  await db.exec("update nova_evidence_private.hub_staff set leadership_admin=true where email='other'");
  let patch=await source('supabase/migrations/20261220045748_master_hub_tools.sql');
  // Substitute fixture signatures for the reduced dispatchers and synthetic owner only.
  for(const sig of ['public.nova_hub_store(text,jsonb)','nova_evidence_private.member_intake_action(text,jsonb)']){
   const prefix="('"+sig+"','",old=patch.split(prefix)[1].slice(0,32);
   patch=patch.replaceAll(prefix+old,prefix+await digest(sig));
  }
  patch=patch.replace('e8378c0f560c7e06c366014a5e0e1c925a1c0831d79957ceca54627b92f4819c',await run("select encode(sha256(convert_to('owner','UTF8')),'hex') r"));
  await db.exec(patch);
  const api=(actor,action,body={})=>run('select public.nova_hub_store($1,$2) r',action,{...body,staffEmail:actor});
  const login=(actor,action,body={})=>run('select public.nova_manual_accounts($1,$2) r',action,{...body,staffEmail:actor});
  const invite=(actor,action,body={})=>run('select nova_evidence_private.member_intake_action($1,$2) r',action,{...body,staffEmail:actor});
  async function denied(request){
   await db.exec('savepoint denied');
   await assert.rejects(request,/Access denied|Protected account|Account not found|Unsupported private operation/);
   await db.exec('rollback to denied;release denied');
  }
  const raid={kind:'raid-only',operation:'index'},legend={kind:'lw-field-legend'};
  assert.equal((await api('owner','hub-access')).raidOnly,true);
  assert.deepEqual(await api('owner','hub-content-list',raid),{allowed:true,tools:[]});
  await denied(()=>api('owner','hub-content-save',raid));
  for(const actor of ['second','other','officer','missing']){
   await denied(()=>api(actor,'hub-content-list',{...raid,raidOnly:true,accountsManage:true}));
   await denied(()=>api(actor,'hub-content-save',raid));
  }
  assert.deepEqual(await api('second','hub-access'),{role:'master',raidOnly:false,accountsManage:false,leadershipAdmin:false});
  assert.equal((await api('second','hub-content-list',legend)).legend,true);
  await denied(()=>api('other','hub-content-list',legend));
  await db.exec(await source('supabase/migrations/20261220215955_leadership_lw_field_legend.sql'));
  await db.exec('savepoint legend_roles');
  await db.exec(`insert into nova_evidence_private.hub_staff(email,role,status,accounts_manage,alliances)
   values('alliance','alliance_admin','active',false,'["NvSP"]'),('member','member','active',false,'[]')`);
  for(const actor of ['owner','second','other','OFFICER','alliance'])
   assert.equal((await api(actor,'hub-content-list',legend)).legend,true);
  for(const actor of ['member','missing',null])
   await denied(()=>api(actor,'hub-content-list',{...legend,role:'master',leadershipAdmin:true}));
  await db.exec("update nova_evidence_private.hub_staff set access_suspended=true where email='alliance'");
  await denied(()=>api('alliance','hub-content-list',legend));
  await denied(()=>api('officer','hub-content-list',raid));
  await denied(()=>api('officer','hub-staff-list'));
  await db.exec('rollback to legend_roles;release legend_roles');
  assert.deepEqual((await api('second','hub-staff-list')).staff.map(s=>s.email),['officer']);
  await denied(()=>api('second','hub-staff-save',{email:'regular@example.invalid',leadershipAdmin:true,expectedVersion:null}));
  const credentials={hash:'a'.repeat(64),salt:'b'.repeat(64),username:'member_test',reason:'Fixture reset'};
  const ownerAccount=await run("select account_id r from nova_evidence_private.manual_accounts where player_key='protected'");
  const roster=actor=>invite(actor,'hub-login-roster');
  assert((await roster('owner')).accounts.some(a=>a.id===ownerAccount));
  assert(!(await roster('second')).accounts.some(a=>a.id===ownerAccount));
  assert.equal((await roster('other')).error,'access_denied');
  await denied(()=>login('second','hub-login-search',{query:'private_user'}));
  await denied(()=>login('second','hub-login-save',{...credentials,playerKey:'protected'}));
  await denied(()=>login('second','hub-login-save',{...credentials,playerKey:'protected',targetEmail:'owner'}));
  await denied(()=>login('second','hub-login-disable',{accountId:ownerAccount}));
  await denied(()=>login('second','hub-login-save',{...credentials,accountType:'applicant_messenger'}));
  assert.equal((await invite('second','hub-login-invite',{...credentials,playerKey:'protected',reset:true,version:1})).error,'access_denied');
  assert.equal((await invite('second','hub-login-invite',{...credentials,playerKey:'officer-player'})).error,'access_denied');
  const created=await invite('second','hub-login-invite',{...credentials,playerKey:'regular'});
  assert.equal(created.ok,true);
  const reset=await invite('second','hub-login-invite',{...credentials,playerKey:'regular',reset:true,version:1});
  assert.equal(reset.ok,true);
  await denied(()=>login('second','hub-login-disable',{accountId:created.id}));
  assert.equal((await hub('owner')).allowed,true);
  for(const actor of ['second','other']){
   assert.equal((await hub(actor)).allowed,false);
   assert.equal((await hub(actor,'set_role',single)).allowed,false);
  }
  await db.exec("update nova_evidence_private.hub_staff set status='revoked' where email='second'");
  assert.equal((await roster('second')).error,'access_denied');
  await denied(()=>api('second','hub-content-list',legend));
  await denied(()=>login('second','hub-login-search',{query:'test'}));
  console.log('Master Admin, protected credentials, isolated Raid tools and owner-only Discord passed');
 }finally{await db.exec('rollback')}
}

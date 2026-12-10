import assert from 'node:assert/strict';import fs from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');const db=new PGlite();
try{await db.exec(`create role anon;create role authenticated;create schema nova_evidence_private;create schema transfer_private;
create table transfer_private.portal_records(kind text,key text,revision bigint,payload jsonb,primary key(kind,key));
create table transfer_private.portal_control(singleton boolean primary key,revision bigint,admin_email text);insert into transfer_private.portal_control values(true,1,'owner@test');
create table transfer_private.portal_transactions(id text primary key,actor text,events jsonb,revision bigint);
create table nova_evidence_private.hub_staff(email text primary key,status text,role text,accounts_manage boolean,alliances jsonb);insert into nova_evidence_private.hub_staff values('owner@test','active','master',true,'[]'),('leader@test','active','r4',false,'["NvSP"]');
create table nova_evidence_private.hub_audit(actor_email text,action text,subject text,detail jsonb);
create table nova_evidence_private.admin_identities(email text,player_key text);
create table nova_evidence_private.manual_accounts(account_id uuid primary key,player_key text unique,leader_email text,username text unique,password_hash text,password_salt text,version bigint default 1,active boolean default true,updated_at timestamptz default now(),updated_by text);
create table nova_evidence_private.member_links(account_id uuid primary key,player_key text,active boolean,historical_until timestamptz);
create table nova_evidence_private.manual_sessions(hash text primary key,account_id uuid,version bigint,expires_at timestamptz);
create function public.nova_manual_accounts(action text,args jsonb) returns jsonb language plpgsql as $$declare u jsonb;begin
 if action='session' then select jsonb_build_object('id',a.account_id,'playerRef',a.player_key,'username',a.username) into u from nova_evidence_private.manual_accounts a join nova_evidence_private.manual_sessions s on s.account_id=a.account_id and s.version=a.version where s.hash=args->>'token' and s.expires_at>now() and a.active;return jsonb_build_object('user',u);end if;return '{}';end$$;
create function public.nova_member_handoff(action text,args jsonb) returns jsonb language sql as $$select '{}'::jsonb$$;`);
const ids=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','33333333-3333-4333-8333-333333333333'];
for(let i=0;i<3;i++){await db.query("insert into transfer_private.portal_records values('players',$1,1,$2)",['p'+i,{name:'Player '+i,server:'1616',alliance:'NvSP',allianceRank:'R3',aliases:['keep'],history:[{text:'keep'}]}]);await db.query("insert into nova_evidence_private.manual_accounts(account_id,player_key,username,password_hash,password_salt,updated_by) values($1,$2,$2,$3,$4,'owner@test')",[ids[i],'p'+i,'a'.repeat(64),'b'.repeat(64)]);await db.query('insert into nova_evidence_private.member_links values($1,$2,true,now())',[ids[i],'p'+i]);await db.query("insert into nova_evidence_private.manual_sessions values($1,$2,1,now()+interval '1 hour')",[String(i+1).repeat(64),ids[i]]);}
await db.exec("create table nova_evidence_private.r3_plus(player_key text,enabled boolean);create function public.nova_hub_store(action text,args jsonb) returns jsonb language plpgsql as $$begin return '{}'::jsonb;end$$;");
for(const file of ['member-absences','member-self-absences']){const sql=await fs.readFile(new URL('../backend/'+file+'.sql',import.meta.url),'utf8');await db.exec(sql);await db.exec(sql);}
for(const file of ['member-intake','win-win'])await db.exec(await fs.readFile(new URL('../backend/'+file+'.sql',import.meta.url),'utf8'));
for(const file of ['member-intake','win-win'])await db.exec(await fs.readFile(new URL('../backend/'+file+'.sql',import.meta.url),'utf8'));
await db.exec(await fs.readFile(new URL('../backend/member-base-collection.sql',import.meta.url),'utf8'));
await db.exec(await fs.readFile(new URL('../backend/member-base-collection.sql',import.meta.url),'utf8'));

const call=async(action,args={})=>(await db.query('select public.nova_manual_accounts($1,$2) r',[action,args])).rows[0].r;
await db.exec(await fs.readFile(new URL('../backend/leader-passport-editing.sql',import.meta.url),'utf8'));
if(process.env.LIVE_INTAKE_SQL)await db.exec(await fs.readFile(process.env.LIVE_INTAKE_SQL,'utf8'));
const data={profession:'Engineer',preferredLanguage:'en',winWinUnlocked:true,totalHeroPower:153385085,coupons:250,squads:[{type:'Tank',power:52000000},{type:'Aircraft',power:42000000},{type:'Missile',power:32000000},null]};
const save=(revision,patch={})=>call('member-intake-save',{token:'1'.repeat(64),revision,data:{...data,...patch}});
const read=()=>call('hub-squad-history',{staffEmail:'leader@test',playerKey:'p0'});
const state=async()=>(await db.query("select payload from transfer_private.portal_records where key='p0'")).rows[0].payload;
await db.exec(`update transfer_private.portal_records set payload=payload||'{"power":120.000001,"profession":100,"kills":25851669,"hqLevel":35}' where key='p0'`);
assert.equal((await save(0)).ok,true);
const priorHistory=(await read()).history;
const migration=await fs.readFile(new URL('../supabase/migrations/20261210233050_passport_shared_player_stats.sql',import.meta.url),'utf8');
await db.exec(migration);
let record=await read(),p=await state();
assert.equal(record.sharedStatsSupported,true);assert.equal(p.power,153.385085);
assert.deepEqual([record.current.professionLevel,record.current.kills,record.current.hqLevel],[100,25851669,35]);
assert.equal(record.current.revision,2);assert.deepEqual(record.history.slice(0,1),priorHistory);
assert.equal(record.history.at(-1).data.updatedByRole,'player_record');
const backup=(await db.query('select before_stats,after_stats from nova_evidence_private.passport_stat_reconciliations')).rows;
assert.equal(backup.length,1);assert.equal(backup[0].before_stats.player.power,120.000001);assert.equal(backup[0].after_stats.player.power,153.385085);
assert.equal((await call('member-intake-get',{token:'2'.repeat(64)})).current,null,'No synthetic Passport for an unsubmitted member');
const backfillRevision=record.playerRevision;await db.exec(migration);assert.equal((await read()).playerRevision,backfillRevision);assert.equal((await read()).history.length,2);
const shared={totalHeroPower:175000001,professionLevel:101,kills:27000000,hqLevel:36};
const result=await save(2,shared);assert.equal(result.ok,true);p=await state();
assert.deepEqual([p.power,p.profession,p.kills,p.hqLevel],[175.000001,101,27000000,36]);
assert.deepEqual((await read()).current,result.current);assert.equal(result.current.revision,3);
assert.equal(p.fieldSources.power.source,'passport');
let events=(await db.query('select events from transfer_private.portal_transactions order by revision desc limit 1')).rows[0].events;
assert.equal(events[0].value.power,175.000001);assert.deepEqual(events[0].value.memberIntake,result.current);
// The old member client omits the three newly added fields; they must survive.
const oldClientSave=await save(3,{totalHeroPower:176000001,coupons:251});
assert.equal(oldClientSave.ok,true);assert.deepEqual([oldClientSave.current.professionLevel,oldClientSave.current.kills,oldClientSave.current.hqLevel],[101,27000000,36]);
// Simulate a main-record edit/import that builds its event from its pre-trigger JSON.
const stale={...(await state()),power:177.000001,profession:102,kills:0,hqLevel:37};
const rev=(await db.query('select revision from transfer_private.portal_control')).rows[0].revision+1;
await db.query("update transfer_private.portal_records set payload=$1,revision=$2 where key='p0'",[stale,rev]);
await db.query('update transfer_private.portal_control set revision=$1',[rev]);
await db.query("insert into transfer_private.portal_transactions values('profile-test','leader:test',$1,$2)",[[{kind:'players',key:'p0',value:{...stale,_rev:rev}}],rev]);
record=await read();assert.equal(record.current.revision,5);
assert.deepEqual([record.current.totalHeroPower,record.current.professionLevel,record.current.kills,record.current.hqLevel],[177000001,102,0,37]);
assert.equal(record.history.at(-1).data.updatedByRole,'player_record');
events=(await db.query("select events from transfer_private.portal_transactions where id='profile-test'")).rows[0].events;
assert.deepEqual(events[0].value.memberIntake,record.current,'Realtime event contains synchronized Passport');
assert.equal((await save(4)).error,'record_changed','Old member form cannot overwrite a main-record edit');
const edit=(data,revision=5)=>call('hub-passport-save',{staffEmail:'leader@test',playerKey:'p0',revision,data});
assert.equal((await edit({coupons:252})).ok,true);p=await state();
assert.deepEqual([p.power,p.profession,p.kills,p.hqLevel],[177.000001,102,0,37],'Coupon edits do not revert shared stats');
for(const invalid of [{professionLevel:-1},{professionLevel:1.5},{professionLevel:1001},{kills:'1'},{kills:1e15+1},{hqLevel:101},{hqLevel:[]},{professionLevel:{}}])assert.equal((await edit(invalid,6)).error,'invalid_details');
const before=await state();assert.equal((await edit({},6)).unchanged,true);assert.deepEqual(await state(),before);
assert.equal((await edit({professionLevel:null,kills:null,hqLevel:null},6)).ok,true);p=await state();
assert.deepEqual([p.profession,p.kills,p.hqLevel],[null,null,null]);
for(const role of ['anon','authenticated'])for(const fn of ['shared_passport_stats(jsonb)','sync_passport_player_stats()','sync_passport_stat_events()'])assert.equal((await db.query("select has_function_privilege($1,$2,'execute') allowed",[role,'nova_evidence_private.'+fn])).rows[0].allowed,false);
console.log('PASS: reconciliation, exact THP units, four shared stats, history, old-client preservation, reverse sync, realtime consistency, revisions, validation and private access.');
}catch(error){console.error(error.message,error.detail||'',(error.where||'').slice(-600),error.position||'',error.actual??'',error.expected??'');process.exitCode=1;}finally{await db.close();}

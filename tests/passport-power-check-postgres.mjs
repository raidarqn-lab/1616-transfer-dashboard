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
// Passport plausibility reference and monthly refresh (backend/passport-power-check.sql).
const data={profession:'Engineer',preferredLanguage:'en',winWinUnlocked:true,totalHeroPower:153385085,coupons:250,squads:[{type:'Tank',power:52000000},{type:'Aircraft',power:42000000},{type:'Missile',power:32000000},null]};
const save=(revision,patch={})=>call('member-intake-save',{token:'1'.repeat(64),revision,data:{...data,...patch}});
const get=()=>call('member-intake-get',{token:'1'.repeat(64)});
await db.exec(await fs.readFile(new URL('../supabase/migrations/20261210233050_passport_shared_player_stats.sql',import.meta.url),'utf8'));
assert.equal((await save(0)).ok,true);
const check=await fs.readFile(new URL('../backend/passport-power-check.sql',import.meta.url),'utf8');
await db.exec(check);await db.exec(check);
const refs=async key=>(await db.query('select thp::text,source from nova_evidence_private.power_reference_history where player_key=$1 order by observed_at',[key])).rows;
// The Passport save wrote power with a passport source: never a reference.
assert.deepEqual(await refs('p0'),[]);
assert.equal((await get()).powerReference,null);
// NOVA Tracker lineup with the observed game value.
const seen=new Date(Date.now()-86400000).toISOString();
await db.query(`update transfer_private.portal_records set payload=payload||$1 where key='p0'`,[{heroPowerRaw:160000000,power:160,fieldSources:{power:{source:'NOVA Tracker / Storm',observedAt:seen,sourceValue:160000000},heroPowerRaw:{source:'NOVA Tracker / Storm',observedAt:seen,sourceValue:160000000}}}]);
assert.deepEqual(await refs('p0'),[{thp:'160000000',source:'NOVA Tracker / Storm'}]);
let ref=(await get()).powerReference;
assert.equal(ref.thp,160000000);assert.equal(ref.source,'NOVA Tracker / Storm');
// Same formula as the LWServers estimate (160M THP -> 56.53M).
assert.equal(ref.firstSquad,Math.round((0.4258*160-0.000453*160*160)*1e6));
assert.equal(Number((await db.query("select nova_evidence_private.estimate_first_squad(300000000) e")).rows[0].e),(Math.round((83.71+20*0.172)*1e6)));
// Evidence that does not match the value (Passport wrote over it) is ignored.
await db.query(`update transfer_private.portal_records set payload=payload||$1 where key='p0'`,[{heroPowerRaw:170000000,power:170}]);
assert.equal((await refs('p0')).length,1);
// Old references are not offered.
await db.exec(`update nova_evidence_private.power_reference_history set observed_at=now()-interval '31 days'`);
assert.equal((await get()).powerReference,null);
// Non-members are not captured; a broken payload never blocks the save.
await db.query(`update transfer_private.portal_records set payload=payload||$1 where key='p1'`,[{alliance:'Other',heroPowerRaw:1,fieldSources:{heroPowerRaw:{source:'LWServers public snapshot'}}}]);
assert.deepEqual(await refs('p1'),[]);
await db.query(`update transfer_private.portal_records set payload=payload||$1 where key='p2'`,[{heroPowerRaw:150000000,fieldSources:{heroPowerRaw:{source:'LWServers public snapshot',observedAt:'not a date'}}}]);
assert.equal((await refs('p2')).length,1);
// The player record sync (170M) changed the Passport THP automatically: that is not an own save.
let cur=(await get()).current,rev=cur.revision;
assert.equal(cur.updatedByRole,'player_record');assert.ok(Date.parse((await get()).ownSavedAt)<Date.parse(cur.updatedAt));assert.equal(cur.totalHeroPower,170000000);
const same={totalHeroPower:cur.totalHeroPower};
// Unchanged details: no new revision while the last own save is recent, a new one once it is older than 30 days.
assert.equal((await save(rev,same)).unchanged,true);
await db.exec(`update nova_evidence_private.member_intake_history set saved_at=now()-interval '31 days' where player_key='p0' and coalesce(data->>'updatedByRole','member')<>'player_record'`);
const renewed=await save(rev,same);
assert.equal(renewed.ok,true);assert.equal(renewed.unchanged,undefined);assert.equal(renewed.current.revision,rev+1);
assert.ok(Date.parse(renewed.current.updatedAt)>Date.now()-60000);
assert.equal(renewed.current.updatedByRole,'member');
assert.ok(Date.parse((await get()).ownSavedAt)>Date.now()-60000);
assert.equal((await save(rev+1,same)).unchanged,true);
console.log('passport power check ok');
}finally{await db.close();}

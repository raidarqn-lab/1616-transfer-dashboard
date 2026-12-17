import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
try{
await db.exec(`
create role anon; create role authenticated; create role service_role;
create schema nova_evidence_private;create schema transfer_private;create schema net;
create function net.http_post(url text,body jsonb,timeout_milliseconds int) returns bigint language sql as $$select 1::bigint$$;
create table transfer_private.portal_records(key text,kind text,payload jsonb,revision bigint);
create table transfer_private.portal_control(singleton boolean,revision bigint);
insert into transfer_private.portal_control values(true,3);
create table transfer_private.portal_transactions(id text,actor text,events jsonb,revision bigint);
create table nova_evidence_private.hub_staff(email text,role text,status text,accounts_manage boolean,alliances jsonb);
insert into nova_evidence_private.hub_staff values('owner','master','active',true,'[]'),('officer','r4','active',false,'["NvSP"]'),('other','r4','active',false,'["WaE"]');
create table nova_evidence_private.admin_identities(email text,player_key text);
insert into nova_evidence_private.admin_identities values('officer','l'),('other','w');
create table nova_evidence_private.passport_discord(player_key text,username text);
create table nova_evidence_private.member_intake_history(player_key text,revision int,actor text,data jsonb);
insert into transfer_private.portal_records values
 ('l','players','{"name":"Sky","server":"1616","alliance":"NvSP","allianceRank":"R4"}',1),
 ('a','players','{"name":"R a í n","server":"1616","alliance":"NvSP","allianceRank":"R2","memberIntake":{"revision":4,"preferredLanguage":"en","profession":"Engineer"}}',2),
 ('w','players','{"name":"Eagle","server":"1616","alliance":"WaE","allianceRank":"R5"}',3);
create function nova_evidence_private.avr_settings(args jsonb) returns jsonb language plpgsql as $$
declare op text:=args->>'operation'; actor text:=args->>'staffEmail';
begin
 if not nova_evidence_private.avr_leader(actor) then return '{}';end if;
 return nova_evidence_private.reminder_settings(args);end $$;
`);
await db.exec(await readFile(new URL('../backend/discord-admin.sql',import.meta.url),'utf8'));
const run=async(sql,...params)=>(await db.query(sql,params)).rows[0].r;
const hub=(staffEmail,command='read',args={},report='discord-admin')=>run('select nova_evidence_private.avr_settings($1) r',{staffEmail,operation:'avr-policy',report,command,...args});
const popup=(who,cmd,body)=>hub(who,cmd,body,'discord-review');
const service=(op,body)=>run('select public.nova_family_service($1,$2) r',op,body);
const id='130000000000000001',joined_at='2026-01-10T00:00:00Z',m={id,joined_at,display:'Raín',username:'rain',roles:[],protected:false},
 submit={...m,interaction:'130000000000000002',lang:'vi',ign:'R a í n',alliance:'NvSP',server:'1616'};
const scan=members=>service('scan',{members,started:new Date(),catalog:[{name:'Member',managed:true}]});
assert.equal(await run("select has_function_privilege('anon','public.nova_family_service(text,jsonb)','execute') r"),false);
assert.equal((await hub('officer')).allowed,false);
assert.equal((await hub('owner')).settings.sync,false);
assert.equal((await service('submit',submit)).ok,true);
const initial=await scan([m]);
assert(!initial.accounts[0].newcomer);
assert.equal((await service('submit',submit)).ok,true);
assert.equal((await popup('other','check')).pending.length,0);
assert.equal((await popup('officer','check')).pending.length,1);
const ready=await popup('officer','review',{id});
assert.equal(ready.players.length,2);
const review={id,revision:ready.account.revision,value:{config:1,player:'a',version:'2',saveLanguage:true,rename:true}};
assert.equal((await popup('other','approve',review)).conflict,true);
assert.equal((await popup('officer','approve',{...review,value:{...review.value,player:'w',version:'3'}})).allowed,false);
assert.equal((await popup('officer','approve',{...review,value:{...review.value,overrides:{R4s:'grant'}}})).conflict,true);
assert.equal((await popup('officer','approve',review)).ok,true);
assert.equal((await popup('owner','approve',review)).conflict,true);
assert.equal((await service('submit',{...submit,interaction:'130000000000000003'})).locked,true);
const p=await run("select payload r from transfer_private.portal_records where key='a'");
assert.equal(p.preferredLanguage,'vi');assert.equal(p.memberIntake.preferredLanguage,'vi');
assert.equal(p.memberIntake.profession,'Engineer');assert.equal(p.memberIntake.revision,5);
assert.equal(await run('select count(*)::int r from transfer_private.portal_transactions'),1);
const current=(await hub('owner')).accounts[0];
const edit={id,revision:current.revision,value:{config:1,manual:{Admin:'grant'}}};
assert.equal((await hub('owner','roles',edit)).invalid,true);
edit.value.manual={Member:'deny'};
assert.equal((await popup('officer','roles',edit)).allowed,false);
assert.equal((await hub('owner','roles',edit)).accounts[0].manual.Member,'deny');
const switches={welcome:true,sync:true,guest:true,nicknames:true};
const cfg=await hub('owner','settings',{revision:1,value:switches});
assert.deepEqual(cfg.settings,switches);
assert.equal((await hub('owner','settings',{revision:1,value:switches})).conflict,true);
const newMember={...m,id:'130000000000000009',joined_at:new Date(Date.now()+60000).toISOString()};
const batch=await scan([m,newMember]);
const first=batch.accounts.find(x=>x.id===newMember.id);
assert.equal(first.newcomer,true);
const job={kind:'welcome',config:2,id:first.id,revision:first.revision,change:{}};
assert.equal((await service('claim',job)).ok,true);
assert.equal((await service('claim',job)).ok,false);
assert.equal((await service('claim',{...job,id:m.id,revision:batch.accounts.find(x=>x.id===id).revision})).ok,false);
await db.exec("update transfer_private.portal_records set payload=payload||'{\"alliance\":\"\"}'::jsonb where key='a'");
assert.deepEqual((await hub('owner')).departures,[]);
await db.exec("update transfer_private.portal_records set payload=payload||'{\"alliance\":\"DRoN\"}'::jsonb where key='a'");
assert.equal((await hub('owner')).departures[0].key,'a');
const repeat=await scan([{...m,joined_at:'2026-12-01T00:00:00Z'}]);
assert.equal(repeat.accounts.find(x=>x.id===id).state,'unmatched');assert.deepEqual(repeat.accounts.find(x=>x.id===id).manual,{});
console.log('Discord PostgreSQL checks passed');
}finally{await db.close()}

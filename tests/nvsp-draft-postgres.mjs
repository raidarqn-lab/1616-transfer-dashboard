// Run in a disposable PostgreSQL database with PGlite or point PGLITE_ENTRY at its installed dist/index.js.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const {PGlite}=await import(process.env.PGLITE_ENTRY||'@electric-sql/pglite');
const db=new PGlite();
await db.exec(`create role anon;create role authenticated;
create schema nova_evidence_private;create schema transfer_private;
create table nova_evidence_private.hub_content(kind text,status text,alliance text,payload jsonb);
create table nova_evidence_private.hub_staff(email text,role text,status text,alliances jsonb,events boolean);
create table nova_evidence_private.hub_audit(actor_email text,action text,subject text,detail jsonb);
create table transfer_private.portal_records(key text,kind text,payload jsonb);
create function nova_evidence_private.admin_name(text) returns text language sql as $$select 'Leader'::text$$;
create function public.nova_hub_store(action text,args jsonb) returns jsonb language plpgsql security definer as $$begin return '{"old":true}'::jsonb; end$$;
insert into nova_evidence_private.hub_staff values('leader','master','active','[]',true),('reader','leader','active','["NvSP"]',false),('other','leader','active','["Other"]',true);
insert into transfer_private.portal_records values('fixture','players','{"name":"Example","sourceUid":"123","alliance":"NvSP","server":"1616","power":105,"email":"private"}');
insert into nova_evidence_private.hub_content values('event','draft','NvSP','{"pvpRoster":{"members":{"123":{"key":"fixture","fixed":false}},"fixedTopN":10}}'),
 ('event','draft','NvSP','{"pvpEvent":{"id":"first","status":"done","mode":"desert","registrations":{"123":"A"},"teams":{}}}');`);
const migration=readFileSync(new URL('../supabase/migrations/20261212061500_nvsp_draft_workspace.sql',import.meta.url),'utf8');
await db.exec(migration);
const run=async(fields={},save=false)=>(await db.query('select public.nova_hub_store($1,$2) as result',[
 save?'hub-content-save':'hub-content-list',JSON.stringify({kind:'nvsp-draft',staffEmail:'leader',...fields})])).rows[0].result;
assert.deepEqual(await run({kind:'event'}),{old:true});
const initial=await run();
assert.equal(initial.revision,1);
assert.equal(initial.players['123'].heroPower,105000000);
assert.equal(initial.players['123'].fixed,false);
assert.equal(initial.players['123'].email,undefined);
assert.equal(initial.events.first.status,'done');
await assert.rejects(run({staffEmail:'other'}),/Access denied/);
await assert.rejects(run({staffEmail:'reader',patch:{},revision:1},true),/Access denied/);
const event={...initial.events.first,maps:{A:{places:{123:'fh1'}}}};
const saved=await run({revision:1,patch:{events:{first:event},settings:{fixedTopN:8},audit:[{action:'map-place',id:'note',user:'forged'}]}},true);
assert.equal(saved.revision,2);
assert.deepEqual(await run({revision:2}),{revision:2});
assert.equal((await run({revision:1,patch:{events:{first:null}}},true)).conflict,true);
assert.equal((await run()).audit[0].user,'Leader');
assert.deepEqual((await run({operation:'profile',playerKey:'fixture'})).events,[event]);
await assert.rejects(run({revision:2,patch:{events:{first:{id:'wrong'}}}},true),/Invalid event/);
assert.equal((await run()).revision,2);
await db.exec(migration);
assert.equal((await run()).settings.fixedTopN,8);
const profileMigration=readFileSync(new URL('../supabase/migrations/20261212063000_nvsp_player_profile.sql',import.meta.url),'utf8');
await db.exec(profileMigration);
await db.exec(profileMigration);
const profile={kind:'nvsp-player',playerKey:'fixture'};
await assert.rejects(run({...profile,staffEmail:'other'}),/Access denied/);
assert.deepEqual(await run({...profile,playerKey:'missing'}),{uid:null,events:[]});
assert.equal((await run({...profile,staffEmail:'reader'})).uid,'123');
assert.deepEqual(await run({kind:'event'}),{old:true});
const match={...event,date:'2026-12-04',times:{A:'15:00'},teamIds:['A'],teams:{A:{start:['123'],sub:[]}},
 attended:['123'],scores:{A:{123:0,456:999}},results:{A:{outcome:'win'}},absences:{456:{note:'private'}}};
const pending={...match,id:'next',date:'2026-12-11',status:'planning',teams:{A:{sub:['123']}},attended:[],scores:{},results:{}};
const overlap={...match,id:'other',registrations:{},teams:{},attended:[],scores:{}};
await db.exec('begin');
await db.query("update nova_evidence_private.pvp_workspace set events=$1",[JSON.stringify({first:match,other:overlap,next:pending})]);
const report=await run(profile);
assert.equal(report.events.length,2);assert.equal(report.events[0].lane,'sub');
assert.deepEqual(report.events[1],{id:'first',date:match.date,time:'15:00',mode:'desert',status:'done',conflict:true,
 team:'A',lane:'start',place:'fh1',score:0,outcome:'win',presence:'attended'});
assert.doesNotMatch(JSON.stringify(report),/456|private|999/);
await db.exec(`update transfer_private.portal_records set payload='{"sourceUid":"alias"}';
 update nova_evidence_private.pvp_workspace set players='{"123":{"altUids":["alias"]}}',
 events=jsonb_set(events,'{other,excluded}','true')`);
assert.equal((await run(profile)).uid,'123');assert.equal((await run(profile)).events[1].conflict,false);
await db.exec(`update nova_evidence_private.pvp_workspace set players=players||'{"456":{"altUids":["alias"]}}'::jsonb`);
assert.equal((await run(profile)).uid,null);
await db.exec('rollback');
// Reuse the portal's membership predicate in this isolated schema.
await db.exec(`create function nova_evidence_private.is_current_nvsp(p jsonb) returns boolean language sql immutable as $$
 select coalesce(p->>'server'='1616' and p->>'alliance'='NvSP' and coalesce(p->>'deleted','false')<>'true'
 and coalesce(p->>'status','')<>'deleted' and nullif(p->>'mergedInto','') is null,false)
$$;`);
await db.exec(`
alter table transfer_private.portal_records add column revision bigint default 1;
create table transfer_private.portal_control(singleton boolean,admin_email text,revision bigint);
insert into transfer_private.portal_control values(true,'leader',1);
create function public.transfer_portal_commit(text,bigint,text,jsonb) returns jsonb language plpgsql as $$
begin
 update transfer_private.portal_records set payload=x->'value',revision=revision+1
 from jsonb_array_elements($4) x where key=x->>'key';
 return jsonb_build_object('events',$4);
end;$$;
create function public.nova_bounty_store(action text,args jsonb) returns jsonb language plpgsql as $$
declare updated jsonb;
begin
 if action<>'profile' or args->>'profileOperation'<>'save' or args->>'staffEmail'<>'leader'
  or args->>'confirmed'<>'true' then raise exception 'Invalid profile request';end if;
 update transfer_private.portal_records set payload=payload||(args->'changes'),revision=revision+1
 where key=args->>'playerKey' and revision=(args->>'expectedRevision')::bigint returning payload into strict updated;
 return jsonb_build_object('details',updated);
end;$$;
update transfer_private.portal_records set payload=payload||'{"aliases":["Ace","Junior"]}';
update nova_evidence_private.pvp_workspace set players=jsonb_set(players,'{123,nicknames}','["Junior","Cliff"]');
`);
const sync=readFileSync(new URL('../supabase/migrations/20261212063001_nvsp_roster_sync.sql',import.meta.url),'utf8');
await db.exec(sync);
const beforeSync=await run();
await db.exec(sync);
assert.deepEqual(await run(),beforeSync);
assert.equal(beforeSync.players['123'].fixed,false);
assert.deepEqual(beforeSync.players['123'].nicknames,['Ace','Junior','Cliff']);
assert.deepEqual(await run({operation:'member',uid:'123'}),{key:'fixture',name:'Example'});
assert.deepEqual(await run({operation:'member',uid:'unknown'}),{});
const editPortal=async fields=>db.query("update transfer_private.portal_records set payload=payload||$1::jsonb where key='fixture'",[JSON.stringify(fields)]);
const poll=({revision,rosterRevision})=>run({revision,rosterRevision});
assert.deepEqual(await poll(beforeSync),{revision:2});
await db.exec(`begin;
 update transfer_private.portal_records set payload=payload||'{"name":"New name","allianceRank":"R4","avatarUrl":"https://lastwar-cdn.akamaized.net/new","hqLevel":36,"gamePower":482000000,"power":222.255,"heroPowerRaw":100,"strongestHeroPower":8500000}';
 insert into transfer_private.portal_records values('other','players','{"sourceUid":"456","name":"New member","server":"1616","alliance":"NvSP","email":"private"}');
 insert into transfer_private.portal_records values('other-server','players','{"sourceUid":"987","name":"Other","server":"1600","alliance":"NvSP"}');
 commit;`);
const rosterOnly=await poll(beforeSync);
assert.equal(rosterOnly.rosterRevision,beforeSync.rosterRevision+1);
assert.equal(rosterOnly.events,undefined);
assert.equal(rosterOnly.players['456'].inAlliance,true);
assert.equal(rosterOnly.players['456'].email,undefined);
assert.equal(rosterOnly.players['987'],undefined);
const live=rosterOnly.players['123'];
assert.equal(live.name,'New name');assert.deepEqual(live.formerNames,['Example']);
assert.equal(live.heroPower,222255000);assert.equal(live.rank,'R4');assert.equal(live.level,36);
assert.equal(live.gamePower,482000000);assert.equal(live.oneHeroPower,8500000);
assert.equal(live.avatarUrl,'https://lastwar-cdn.akamaized.net/new');
assert.deepEqual((await run()).events,beforeSync.events);
await editPortal({email:'changed'});
assert.deepEqual(await poll(rosterOnly),{revision:2});
// A stale viewer may still send a full player with a planning edit.
const stale={...beforeSync.players['123'],inAlliance:false,fixed:true,fsp:84000000,nickname:'Cliff'};
assert.equal((await run({revision:2,patch:{players:{123:stale,456:null}}},true)).revision,3);
const edited=await run();
assert.equal(edited.players['123'].name,'New name');assert.equal(edited.players['123'].inAlliance,true);
assert.equal(edited.players['456'].inAlliance,true);
assert.equal(edited.players['123'].fixed,true);assert.equal(edited.players['123'].fsp,84000000);
assert.deepEqual(edited.players['123'].nicknames,['Ace','Junior','Cliff']);
const editNames={revision:3,patch:{players:{123:{...edited.players['123'],nicknames:['Scout']}},nicknameBase:{123:['Ace','Junior','Cliff']}}};
await editPortal({aliases:['Leader']});
await assert.rejects(run(editNames,true),/Nicknames changed/);
editNames.patch.nicknameBase[123]=['Leader'];
assert.equal((await run(editNames,true)).revision,4);
assert.deepEqual((await db.query("select payload->'aliases' a from transfer_private.portal_records where key='fixture'")).rows[0].a,['Scout']);
assert.deepEqual((await run()).players['123'].nicknames,['Scout']);
await editPortal({aliases:[]});
assert.deepEqual((await run()).players['123'].nicknames,[]);
await editPortal({alliance:'Other'});
const left=await run();
assert.equal(left.players['123'].inAlliance,false);assert.ok(left.players['123'].leftAt);
assert.deepEqual(left.events,beforeSync.events);assert.deepEqual(left.settings,beforeSync.settings);
assert.deepEqual((await run(profile)).events.map(e=>e.id),['first']);
await editPortal({alliance:'NvSP',name:'Returned'});
const returned=await run();
assert.equal(returned.players['123'].leftAt,null);assert.equal(returned.players['123'].inAlliance,true);
assert.equal(returned.players['123'].fixed,true);assert.deepEqual(returned.players['123'].nicknames,[]);
assert.deepEqual(returned.players['123'].formerNames,['Example','New name']);
await db.exec("delete from transfer_private.portal_records where key='other'");
assert.equal((await run()).players['456'].inAlliance,false);
await editPortal({mergedInto:'resolved'});
assert.equal((await run()).players['123'].inAlliance,false);
await assert.rejects(run({staffEmail:'other'}),/Access denied/);
await assert.rejects(run({staffEmail:'reader',patch:{},revision:3},true),/Access denied/);
assert.equal((await run({revision:2,patch:{events:{first:null}}},true)).conflict,true);
assert.equal((await run({revision:4,patch:{events:{first:null}}},true)).revision,5);

assert.deepEqual((await run()).events,{});
await db.close();
console.log('PvP database tests passed');

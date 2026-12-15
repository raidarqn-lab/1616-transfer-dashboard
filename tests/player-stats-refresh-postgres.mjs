import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {planPlayerStatsRefresh,statsRefreshChunkSQL,statsPlanDigest} from '../backend/player-stats-refresh.mjs';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite(),at='2026-12-15T23:00:00.000Z';
try{
 await db.exec(`create schema transfer_private;create schema nova_evidence_private;
 create table nova_evidence_private.manual_accounts(account_id text primary key,enabled boolean);insert into nova_evidence_private.manual_accounts values('owner',true);
 create table nova_evidence_private.hub_staff(id text);create table nova_evidence_private.roster_leadership_access(id text);create table nova_evidence_private.r3_plus(id text);create table nova_evidence_private.admin_identities(id text);
 create function nova_evidence_private.roster_leader_eligible(id text) returns boolean language sql as $$select enabled from nova_evidence_private.manual_accounts where account_id=id$$;
 create table transfer_private.applications(id text,details jsonb);insert into transfer_private.applications values('keep','{"state":"approved"}');
 create table nova_evidence_private.member_intake_history(player_key text,revision bigint,actor text,data jsonb);
 insert into nova_evidence_private.member_intake_history values('passport',1,'member','{"kills":10}');
 create table transfer_private.portal_control(singleton boolean primary key,revision bigint,admin_email text);insert into transfer_private.portal_control values(true,1,'owner@test.invalid');
 create table transfer_private.portal_records(kind text,key text,revision bigint,payload jsonb,primary key(kind,key));
 create table transfer_private.portal_transactions(id text primary key,events jsonb);
 create function public.transfer_portal_commit(actor_email text,expected_revision bigint,transaction_id text,changes jsonb) returns jsonb language plpgsql as $$
 declare e jsonb;r bigint;begin select revision into r from transfer_private.portal_control where singleton for update;if r<>expected_revision then return '{"retry":true}'::jsonb;end if;
 for e in select value from jsonb_array_elements(changes) loop update transfer_private.portal_records set payload=e->'value',revision=r+1 where kind=e->>'kind' and key=e->>'key';end loop;
 update transfer_private.portal_control set revision=r+1;insert into transfer_private.portal_transactions values(transaction_id,changes);return jsonb_build_object('revision',r+1,'events',changes);end;$$;
 create function nova_evidence_private.fixture_shared_stats() returns trigger language plpgsql as $$begin
 if jsonb_typeof(new.payload->'memberIntake')='object' and (new.payload->'power' is distinct from old.payload->'power' or new.payload->'kills' is distinct from old.payload->'kills') then
  new.payload:=jsonb_set(new.payload,'{memberIntake}',new.payload->'memberIntake'||jsonb_build_object('kills',new.payload->'kills','totalHeroPower',(new.payload->>'power')::numeric*1000000,'revision',2));
  insert into nova_evidence_private.member_intake_history values(new.key,2,'player-record',new.payload->'memberIntake');end if;return new;end$$;
 create trigger shared_stats before update on transfer_private.portal_records for each row execute function nova_evidence_private.fixture_shared_stats();`);
 const base=uid=>({sourceUid:uid,server:'1575',alliance:'Tag',source:'LWServers directory import',general:true,sourceFetchedAt:'2026-12-10',updatedAt:'2026-12-10',power:100,heroPowerRaw:100000000,kills:100,history:[{text:'Keep history'}],fieldSources:{avatarUrl:{source:'manual'}},notes:'Keep notes'});
 for(const [key,p]of [['one',base('1')],['two',{...base('2'),power:0,heroPowerRaw:null,kills:0}],['passport',{...base('3'),memberIntake:{revision:1,totalHeroPower:100000000,kills:100}}],['manual',{...base('4'),updatedAt:at,sourceFetchedAt:null}],['manual-raw',{...base('5'),fieldSources:{heroPowerRaw:{source:'manual'}}}]])await db.query("insert into transfer_private.portal_records values('players',$1,1,$2)",[key,p]);
 await db.exec(`insert into transfer_private.portal_records values('settings','keep',1,'{"keep":true}')`);
 const source={server:1575,sourceUrl:'https://lwservers.com/data/snapshots/1573-1700/players/1575.json',responseSha256:'a'.repeat(64),retrievedAt:at};
 const player=uid=>({uid,server:1575,snapshotStatus:'present',heroPower:uid==='2'?null:123456789,rawHeroPower:uid==='2'?null:123456789,thpSeenAt:uid==='2'?null:'2026-12-15',thpQualityFlags:uid==='2'?['THP_UNKNOWN']:[],kills:uid==='2'?null:500,killsObservedAt:null,sourceRecordConfirmedAt:'2026-12-15T08:00:00Z'});
 const rows=async()=>(await db.query("select key,revision,payload from transfer_private.portal_records where kind='players'")).rows;
 const make=async ids=>planPlayerStatsRefresh(await rows(),[{source,players:ids.map(player)}],{minServer:1575,maxServer:1575,now:at});
 const get=async key=>(await db.query('select payload from transfer_private.portal_records where key=$1',[key])).rows[0].payload;
 const all=async()=>(await db.query('select * from transfer_private.portal_records order by kind,key')).rows;
 const projection=(await db.query(readFileSync(new URL('../backend/player-stats-projection.sql',import.meta.url),'utf8'))).rows;
 assert.deepEqual(projection.find(r=>r.key==='one').payload.fieldSources,{});assert.equal(projection.find(r=>r.key==='passport').payload.hasMemberIntake,true);assert.equal(Object.hasOwn(projection.find(r=>r.key==='passport').payload,'memberIntake'),false);assert.equal(Object.hasOwn(projection[0].payload,'notes'),false);
 const before=await all(),p=await make(['1','2','3','4']);assert.equal(p.changes.length,2);
 await db.exec(statsRefreshChunkSQL(p));assert.deepEqual(await all(),before);assert.equal((await db.query('select count(*) n from transfer_private.portal_transactions')).rows[0].n,0);
 await db.exec(statsRefreshChunkSQL(p,0,1,{apply:true}));const saved=await get('one');assert.equal(saved.power,123.456789);assert.equal(saved.heroPowerRaw,123456789);assert.equal(saved.kills,500);assert.equal(saved.fieldSources.kills.observedAt,null);
 for(const key of ['history','notes','sourceFetchedAt','updatedAt'])assert.deepEqual(saved[key],base('1')[key]);assert.deepEqual(saved.fieldSources.avatarUrl,base('1').fieldSources.avatarUrl);
 await db.exec(statsRefreshChunkSQL(p,0,1,{apply:true}));assert.equal((await db.query('select count(*) n from transfer_private.portal_transactions')).rows[0].n,1);
 await assert.rejects(db.exec(statsRefreshChunkSQL(p,0,2,{apply:true})),/Player changed/);await db.exec('rollback');assert.equal((await get('two')).power,0);
 await db.exec(statsRefreshChunkSQL(p,1,1,{apply:true}));assert.equal((await get('two')).power,null);assert.equal((await get('two')).kills,null);assert.equal((await make(['1','2'])).changes.length,0);
 // Execute forged plans to prove SQL independently rejects protected rows and unit mistakes.
 const forge=async(key,uid)=>{const plan=structuredClone(p);plan.changes=[structuredClone(p.changes[0])];Object.assign(plan.changes[0],{key,uid,expectedRevision:(await rows()).find(r=>r.key===key).revision});for(const e of Object.values(plan.changes[0].evidence))e.uid=uid;plan.digest=statsPlanDigest(plan);return plan;};
 for(const [key,uid]of [['passport','3'],['manual','4']]){const forged=await forge(key,uid);await assert.rejects(db.exec(statsRefreshChunkSQL(forged)),/Manual, membership or Passport/);await db.exec('rollback');}
 const raw=await forge('manual-raw','5');delete raw.changes[0].patch.heroPowerRaw;delete raw.changes[0].evidence.heroPowerRaw;raw.digest=statsPlanDigest(raw);await assert.rejects(db.exec(statsRefreshChunkSQL(raw)),/Protected THP pair/);await db.exec('rollback');
 const unit=await forge('one','1');unit.changes[0].patch.power=123456789;unit.changes[0].evidence.power.value=123456789;unit.digest=statsPlanDigest(unit);await assert.rejects(db.exec(statsRefreshChunkSQL(unit)),/THP source units/);await db.exec('rollback');
 for(const change of [e=>delete e.sourceKind,e=>e.sourceUrl='https://example.com',e=>e.sourceValue=999,e=>e.qualityFlags=['ROSTER_SERVER_CONFLICT'],e=>e.qualityFlags=[null]]){const bad=await forge('one','1');change(bad.changes[0].evidence.kills);bad.digest=statsPlanDigest(bad);await assert.rejects(db.exec(statsRefreshChunkSQL(bad)),/Invalid stats evidence|endpoint|Kills source value|kills quality/);await db.exec('rollback');}
 const missingValue=await forge('two','2');missingValue.changes[0].patch={power:null};missingValue.changes[0].evidence={power:{...p.changes[1].evidence.power,qualityFlags:[]}};delete missingValue.changes[0].evidence.power.sourceValue;missingValue.changes[0].evidence.power.uid='2';missingValue.digest=statsPlanDigest(missingValue);
 // Use a fresh zero placeholder to exercise nullable cleanup evidence directly.
 await db.exec("update transfer_private.portal_records set payload=jsonb_set(payload-'fieldSources','{power}','0') where key='two'");
 await assert.rejects(db.exec(statsRefreshChunkSQL(missingValue)),/Known THP cannot be cleared/);await db.exec('rollback');
 const zeroPlan=await forge('two','2');zeroPlan.changes[0].patch={kills:0};zeroPlan.changes[0].evidence={kills:{...zeroPlan.changes[0].evidence.kills,value:0,sourceValue:0,reason:'reported-source-zero'}};zeroPlan.digest=statsPlanDigest(zeroPlan);await db.exec(statsRefreshChunkSQL(zeroPlan,0,500,{apply:true}));assert.equal((await get('two')).kills,0);assert.equal((await get('two')).fieldSources.kills.value,0);
 assert.equal((await db.query('select count(*) n from nova_evidence_private.member_intake_history')).rows[0].n,1);
 // New revisions, duplicate UIDs and changed server are rejected before writes.
 const fresh=await forge('one','1');await db.exec("update transfer_private.portal_records set revision=revision+1 where key='one'");await assert.rejects(db.exec(statsRefreshChunkSQL(fresh)),/Player changed/);await db.exec('rollback');
 const duplicate=await forge('one','1');await db.query("insert into transfer_private.portal_records values('players','duplicate',1,$1)",[base('1')]);await assert.rejects(db.exec(statsRefreshChunkSQL(duplicate)),/identity ambiguous/);await db.exec('rollback');await db.exec("delete from transfer_private.portal_records where key='duplicate'");
 // Deferred side effects on unrelated records and histories are detected before commit.
 const next=await forge('one','1');next.changes[0].patch.kills=600;next.changes[0].evidence.kills.value=600;next.changes[0].evidence.kills.sourceValue=600;next.digest=statsPlanDigest(next);
 await db.exec(`create function public.side_effect() returns trigger language plpgsql as $$begin update transfer_private.portal_records set payload=payload||'{"keep":false}' where kind='settings';return null;end$$;create constraint trigger side_effect after update on transfer_private.portal_records deferrable initially deferred for each row when(new.key='one') execute function public.side_effect();`);
 await assert.rejects(db.exec(statsRefreshChunkSQL(next)),/Protected records changed/);await db.exec('rollback');assert.equal((await get('keep')).keep,true);await db.exec('drop trigger side_effect on transfer_private.portal_records');
 await db.exec(`create function public.history_effect() returns trigger language plpgsql as $$begin insert into nova_evidence_private.member_intake_history values('passport',99,'side-effect','{}');return new;end$$;create trigger history_effect before update on transfer_private.portal_records for each row execute function public.history_effect();`);
 await assert.rejects(db.exec(statsRefreshChunkSQL(next)),/Passport history changed/);await db.exec('rollback');await db.exec('drop trigger history_effect on transfer_private.portal_records');
 await db.exec(`create function public.application_effect() returns trigger language plpgsql as $$begin update transfer_private.applications set details='{"state":"changed"}';return new;end$$;create trigger application_effect before update on transfer_private.portal_records for each row execute function public.application_effect();`);
 await assert.rejects(db.exec(statsRefreshChunkSQL(next)),/Applications changed/);await db.exec('rollback');assert.equal((await db.query('select details from transfer_private.applications')).rows[0].details.state,'approved');
 await db.exec('drop trigger application_effect on transfer_private.portal_records');
 await db.exec(`create function public.access_effect() returns trigger language plpgsql as $$begin update nova_evidence_private.manual_accounts set enabled=false;return new;end$$;create trigger access_effect before update on transfer_private.portal_records for each row execute function public.access_effect();`);
 await assert.rejects(db.exec(statsRefreshChunkSQL(next)),/Access or eligibility changed/);await db.exec('rollback');assert.equal((await db.query('select enabled from nova_evidence_private.manual_accounts')).rows[0].enabled,true);
 console.log('PASS: stats rollback/apply, exact THP units, unknown zero cleanup, unchanged metadata/history, idempotency partitioning, SQL manual/Passport guards, revisions/UID ambiguity, deferred record/application/Passport-history side effects.');
}catch(e){console.error(e.message,e.where||'',e.position||'');process.exitCode=1;}finally{await db.close();}

import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
const read=name=>readFileSync(new URL(name,import.meta.url),'utf8');
const live=read('../supabase/migrations/20261228091100_leadership_vs_scout_live.sql'), rollback=read('vs-scout-rollback.sql');
const status=async(email='leader',week='2026-12-28')=>(await db.query("select nova_evidence_private.vs_sync_status($1::jsonb) result",[JSON.stringify({staffEmail:email,week})])).rows[0].result;
try{
 await db.exec(`
 create schema nova_evidence_private; create schema nova_scout_private;
 create role anon;
 create table nova_evidence_private.hub_staff(email text,status text,role text,alliances jsonb);
 insert into nova_evidence_private.hub_staff values ('leader','active','r4','["NvSP"]'),('master','active','master','[]'),('other','active','r4','["Other"]'),('inactive','inactive','master','[]');
 create table nova_evidence_private.batches(id text,game_date date,notes jsonb);
 create table nova_evidence_private.data_inbox(id uuid,kind text,state text,target jsonb,handled_at timestamptz,payload jsonb,alliance text,source text,game_date date,uploaded_at timestamptz);
 insert into nova_evidence_private.batches values ('tool-vs-day-2026-12-28-NvSP','2026-12-28','{"exportedAt":"2026-12-28T05:00:00Z","inboxId":"00000000-0000-0000-0000-000000000001"}');
 insert into nova_evidence_private.data_inbox values ('00000000-0000-0000-0000-000000000001','daily_rank','applied','{"batchId":"tool-vs-day-2026-12-28-NvSP","alliance":"NvSP","periodStart":"2026-12-28"}','2026-12-28T06:00Z','{"context":{"week_start":"2026-12-28","vs_opponent_tag":"ABC"}}','NvSP','NOVA Tracker VS','2026-12-28','2026-12-28T06:00Z');
 create table nova_scout_private.devices(id bigint,enabled boolean);
 create table nova_scout_private.stats_publishers(device_id bigint,enabled boolean);
 insert into nova_scout_private.devices values (1,true),(2,false),(3,true);
 insert into nova_scout_private.stats_publishers values (1,true),(2,true),(3,false);
 create table nova_scout_private.score_snapshots(metric text, period_type text,period_start date,observed_at timestamptz,received_at timestamptz,device_id bigint,server_id int,standings jsonb,final_duel boolean,receipt jsonb,fingerprint text);
 insert into nova_scout_private.score_snapshots
 select 'vs',period,'2026-12-28',timestamptz '2026-12-28 08:00Z'+minute*interval '1 minute',timestamptz '2026-12-28 08:00Z'+received*interval '1 minute',device,server,
 jsonb_build_array(jsonb_build_object('uid','12345678901234567','score',points,'name','PRIVATE')),false,'{"live":true,"status":200}',minute::text
 from (values ('day',1,20,1,1616,999),('day',2,4,1,1616,0),('week',3,6,1,1616,43),('day',4,7,2,1616,999),('day',5,8,3,1616,999),('week',6,9,1,1666,999)) x(period,minute,received,device,server,points);
 `);
 await db.exec(rollback.slice(rollback.indexOf('CREATE OR REPLACE FUNCTION')));
 await db.exec('revoke execute on function nova_evidence_private.vs_sync_status(jsonb) from public');
 const initial=await status();
 assert.equal(initial.observedOpponent,'ABC');
 await db.exec(live); await db.exec(live);
 assert.equal((await db.query("select has_function_privilege('anon','nova_evidence_private.vs_sync_status(jsonb)','execute') allowed")).rows[0].allowed,false);
 // Set a stable test clock only on the in-memory database after verifying both migration guards.
 await db.exec(rollback);
 assert.deepEqual(await status(),initial);
 const frozen=live.replaceAll("now()","timestamptz '2026-12-28 09:00:00Z'");
 await db.exec(frozen);
 const {scoutLive,...same}=await status();
 assert.deepEqual(same,initial);
 assert.deepEqual(scoutLive.day.scores,{'12345678901234567':0});
 assert.deepEqual(scoutLive.week.scores,{'12345678901234567':43});
 assert.equal(scoutLive.day.date,'2026-12-28');
 assert.equal(Date.parse(scoutLive.day.observedAt),Date.parse('2026-12-28T08:02Z'));
 assert.equal(Date.parse(scoutLive.day.importedAt),Date.parse('2026-12-28T08:04Z'));
 assert.equal(JSON.stringify(scoutLive).includes('PRIVATE'),false);
 assert.deepEqual((await status('master')).scoutLive,scoutLive);
 for (const email of ['other','inactive','unknown'])await assert.rejects(status(email),/Access denied/);
 await assert.rejects(status('leader','2026-12-29'),/Monday/);
 assert.deepEqual((await status('leader','2026-12-21')).scoutLive,{});
 await db.exec("update nova_scout_private.score_snapshots set final_duel=true where fingerprint='2'");
 assert.equal((await status()).scoutLive.day,undefined);
 await db.exec("delete from nova_scout_private.score_snapshots");
 assert.deepEqual((await status()).scoutLive,{});
 console.log('PASS migration, repeat, rollback, live selection, zero, missing, stale, Tracker, authorization, data minimization and grants');
}finally{await db.close()}

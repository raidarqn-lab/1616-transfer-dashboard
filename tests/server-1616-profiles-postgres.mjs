import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadTeam} from '../server-1616-data.mjs';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const id='b'.repeat(32);
const args={staffEmail:'r4@example.invalid',server:1616,board:'members',allianceId:id};
const run=async opts=>(await db.query('select nova_scout_private.server_standings($1) result',[{...args,...opts}])).rows[0].result;
try{
 await db.exec(`
 create role anon;create role authenticated;create role service_role;
 create schema transfer_private;create schema nova_scout_private;create schema nova_evidence_private;
 create table nova_evidence_private.hub_staff(email text,status text,role text,alliances jsonb);
 insert into nova_evidence_private.hub_staff values('r4@example.invalid','active','r4','["NvSP"]'),('other@example.invalid','active','r4','["W"]');
 create table nova_scout_private.score_snapshots(server_id integer,period_type text,metric text,alliance_id text,observed_at timestamptz,received_at timestamptz,fingerprint text,standings jsonb,roster_tag text);
 create table nova_scout_private.alliance_labels(id text,tag text,name text);
 create table transfer_private.portal_records(kind text,key text,payload jsonb,primary key(kind,key));
 create index portal_player_uid on transfer_private.portal_records((payload->>'sourceUid')) where kind='players';
 create function nova_evidence_private.player_status(text,text) returns text language sql stable as $$select case when $1='p4' then 'stale' else 'current' end$$;
 create function nova_evidence_private.is_current_nvsp(jsonb) returns boolean language sql stable as $$select $1->>'alliance'='NvSP'$$;
 create view nova_evidence_private.owner_directory as select key,payload->>'sourceUid' uid,payload->>'server' server from transfer_private.portal_records p
 where kind='players' and payload->>'mergedInto' is null and coalesce(payload->>'deleted','false')<>'true'
 and not exists(select from transfer_private.portal_records d where d.kind='players' and d.key<>p.key and d.payload->>'sourceUid'=p.payload->>'sourceUid');
 insert into transfer_private.portal_records select 'players','p'||i,jsonb_build_object(
 'server',case when i=3 then '1617' else '1616' end,'name','Same','sourceUid',(100000+i)::text,
 'deleted',i=5,'mergedInto',case when i=6 then 'p1' end,'heroPowerRaw',case when i=7 then 45600001 end,
 'power',case when i=1 then 123.456789 when i=8 then 0 when i>=10 then 11 end)
 from generate_series(1,3000)i;
 insert into transfer_private.portal_records values('players','elsewhere','{"server":"1617","sourceUid":"100002"}');
 `);
 await db.exec(read('./fixtures/server-standings-before-profiles.sql'));
 const capture=async(days,offset)=>{
  const rows=Array.from({length:100},(_,i)=>({uid:i===8&&!offset?100009:String(100001+i+offset),name:'Same',score:900000000-i,rank:i+1,role:i===0?5:3,hq:33,kills:0,professionLevel:91,professionType:101}));
  await db.query("insert into nova_scout_private.score_snapshots values(1616,'roster','members',$1,now()-$2::integer*interval '1 day',now(),$3,$4,'WaE')",[id,days,String(days),JSON.stringify(rows)]);
 };
 await capture(1,1);await capture(0,0);
 const before=await run({linkProfiles:true});
 assert.equal(before.results.length,100);assert.ok(before.results.every(r=>!r.key));
 await db.exec(read('../supabase/migrations/20261231072200_server_1616_profiles.sql'));
 assert.deepEqual(await run({}),before);
 assert.deepEqual(await run({linkProfiles:true,staffEmail:'other@example.invalid'}),{allowed:false});
 assert.deepEqual(await run({linkProfiles:true,staffEmail:'nobody'}),{allowed:false});
 assert.equal((await run({linkProfiles:true,server:1617})).results.length,0);
 const linked=await run({linkProfiles:true});
 assert.equal(linked.results.length,100);assert.equal(linked.priorResults.length,100);
 assert.equal(linked.results[0].key,'p1');assert.equal(linked.results[0].thp,123456789);
 for(const index of [1,2,3,4,5,8]){
  assert.equal(linked.results[index].key,undefined);assert.equal(linked.results[index].thp,undefined);
 }
 assert.equal(linked.results[6].thp,45600001);assert.equal(linked.results[7].thp,0);
 assert.equal(linked.results[9].score,899999991);assert.equal(linked.results[9].thp,11000000);
 assert.ok([...linked.results,...linked.priorResults].every(r=>!('uid' in r)&&!('payload' in r)));
 assert.ok(linked.priorResults.every(r=>!('thp' in r)));
 let reads=0;
 const team=await loadTeam(b=>{reads++;return run(b);},id);
 assert.equal(team.members.length,100);assert.equal(team.members[0].thp,123456789);
 assert.equal((await team.compare()).departed.at(-1).key,'p101');assert.equal(reads,1);
 for(const role of ['anon','authenticated','service_role']){
  assert.equal((await db.query("select has_function_privilege($1::name,'nova_scout_private.directory_roster_1616(text)','execute') allowed",[role])).rows[0].allowed,false);
 }
 console.log('100-player roster, identity, THP, previous list, role checks and unchanged legacy route passed');
}finally{await db.close();}

import assert from 'node:assert/strict';
import fs from 'node:fs';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
try{
 await db.exec(`
 create role anon;create role authenticated;create role service_role;
 create schema transfer_private;create schema nova_evidence_private;
 create table transfer_private.portal_records(kind text,key text,revision bigint,payload jsonb,primary key(kind,key));
 create table nova_evidence_private.hub_staff(email text,status text,role text,alliances jsonb);
 create table nova_evidence_private.player_initiatives(id integer,kind text,name text,enabled boolean,start_date date,end_date date);
 create table nova_evidence_private.player_initiative_members(initiative_id integer,player_key text,active boolean);
 insert into nova_evidence_private.hub_staff values('leader@test.invalid','active','master','["NvSP"]');
 create function nova_evidence_private.hub_reviewer(actor text) returns boolean language sql stable as $$select actor='leader@test.invalid'$$;
 create function nova_evidence_private.is_current_nvsp(payload jsonb) returns boolean language sql immutable as $$select payload->>'alliance'='NvSP' and payload->>'server'='1616'$$;
 create function nova_evidence_private.player_plan_flags(player text) returns jsonb language sql as $$select '{"hardSave":false,"anticipatedExit":false}'::jsonb$$;
 create function nova_evidence_private.nova_matching_store_before_initiatives(action text,args jsonb) returns jsonb language sql as $$select coalesce(args->'rosterPages'->coalesce((args->>'page')::integer,0),args->'fixture','[]'::jsonb)$$;
 `);
 await db.exec(`
 create schema nova_scout_private;
 set search_path=nova_scout_private;
 create table devices(id int,enabled boolean);
 create table stats_publishers(device_id int,enabled boolean);
 insert into devices values(1,true); insert into stats_publishers values(1,true);
 create table score_snapshots(device_id int,server_id int,alliance_id text,observed_at int,received_at int,fingerprint text,roster_tag text,standings jsonb,period_type text,metric text);
 create table hub_board_members(fingerprint text,pos int,uid text);
 insert into hub_board_members values('x',0,'1');
 create table alliance_labels(id text,tag text);
 create table profile_readings(device_id int,server int,uid text,stats jsonb,observed_at int,received_at int,fingerprint text);
 insert into profile_readings select 1,1616,i::text,jsonb_build_object('role',1+i%5,'tag','NvSP'),1,1,i::text from generate_series(1,3000)i;
 insert into score_snapshots values(1,1616,'a',2,2,'x','NvSP','[{"uid":"1","role":5}]','roster','members');
 insert into transfer_private.portal_records select 'players',uid,1,jsonb_build_object('sourceUid',uid,'name',uid,'alliance','NvSP','server','1616') from profile_readings;
 create table transfer_private.hub_directory_search as select key,key nm,'' translated,'' alliance,'' server,'' aliases,'' previous_names,payload fields from transfer_private.portal_records;
 set search_path=nova_evidence_private;
 create view owner_directory as select key,payload->>'sourceUid' uid,'1616' server,'NvSP' alliance from transfer_private.portal_records;
 create table owner_history(player_key text,uid text,id int,label text,decision text);
 create table player_alliance_log(player_key text,uid text,server text,uncertain boolean,seen int,after_tag text);
 create function move_tag(text) returns text language sql as $$select $1$$;
 create function move_time(text) returns int language sql as $$select 0$$;
 create function player_status(text,text) returns text language sql as $$select 'current'::text$$;
 create function avr_leader(text) returns boolean language sql as $$select false$$;
 create function directory_alliance_rank(jsonb) returns text language sql as $$select 'R1'::text$$;
 create function directory_filter_match(jsonb,jsonb) returns boolean language sql as $$select $1->>'allianceRank'='R4'$$;
 create function profile_flag_display(jsonb) returns jsonb language sql as $$select '{}'::jsonb$$;
 reset search_path;`);
 const read=path=>fs.readFileSync(new URL(path,import.meta.url),'utf8');
 await db.exec(read('./fixtures/directory-page-before.sql'));
 const run=async opts=>(await db.query("select nova_evidence_private.nova_matching_store_before_bonus('player-search',$1) d",[{staffEmail:'leader@test.invalid',directoryView:true,sort:'name',...opts}])).rows[0].d;
 const cases=[{},{page:2,pageSize:50},{query:'123'},{query:'absent'},{sort:'allianceRank',direction:'desc'},{filter:{children:[{field:'allianceRank'}]}},{}];
 async function sample(){
  const results=[];
  for(const opts of cases){
   const t=performance.now();results.push(await run(opts));console.log(JSON.stringify(opts),Math.round(performance.now()-t));
  }
  return results;
 }
 const original=await sample();
 assert.equal(original[0].players[0].directoryAllianceRank,'R5');
 await db.exec(read('../supabase/migrations/20261231071000_directory_page_ranks.sql'));
 assert.deepEqual(await sample(),original);
 // A normal page must still work if the expensive full-directory reader is unavailable.
 await db.exec(`create or replace function nova_scout_private.contact_scout_ranks(wanted text)
 returns table(player_key text,rank_value text) language plpgsql as $$begin raise exception 'full scan';end$$;`);
 assert.deepEqual(await run({}),original[0]);
 await assert.rejects(run({sort:'allianceRank'}),/full scan/);
 await assert.rejects(run({staffEmail:'other'}),/Access denied/);
}finally{await db.close()}

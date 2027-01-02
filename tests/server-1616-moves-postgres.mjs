import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const args={staffEmail:'r4@example.invalid',server:1616,board:'server_moves'};
const run=async options=>(await db.query('select nova_scout_private.server_standings($1) result',[{...args,...options}])).rows[0].result;
const project=async (key=null,id=null)=>(await db.query(`select * from nova_scout_private.server_moves_1616(
 now()-interval '30 days',now(),$1,$2) order by observed desc,move_id desc`,[key,id])).rows;
try{
 await db.exec(`
 create role anon;create role authenticated;create role service_role;
 create schema transfer_private;create schema nova_scout_private;create schema nova_evidence_private;
 create table nova_evidence_private.hub_staff(email text,status text,role text,alliances jsonb);
 insert into nova_evidence_private.hub_staff values
 ('r4@example.invalid','active','r4','["NvSP"]'),('master','active','master','[]'),
 ('admin','active','alliance_admin','["NvSP"]'),('member','active','member','["NvSP"]'),
 ('paused','inactive','master','["NvSP"]'),('other','active','r4','["W"]');
 create table nova_scout_private.score_snapshots(server_id integer,period_type text,metric text,alliance_id text,observed_at timestamptz,received_at timestamptz,fingerprint text,standings jsonb,roster_tag text);
 create table nova_scout_private.alliance_labels(id text,tag text,name text);
 create table transfer_private.portal_records(kind text,key text,payload jsonb,primary key(kind,key));
 create index portal_player_uid on transfer_private.portal_records((payload->>'sourceUid')) where kind='players';
 create function nova_evidence_private.player_status(text,text) returns text language sql stable as $$select case when $1='p4' then 'stale' else 'current' end$$;
 create function nova_evidence_private.is_current_nvsp(jsonb) returns boolean language sql stable as $$select $1->>'alliance'='NvSP'$$;
 create function nova_evidence_private.move_tag(v text) returns text language sql immutable as $$select case when lower(trim(v)) not in ('unknown','none','?') then trim(v) end$$;
 create view nova_evidence_private.owner_directory as select key,payload->>'sourceUid' uid,payload->>'server' server from transfer_private.portal_records p
 where kind='players' and payload->>'mergedInto' is null and coalesce(payload->>'deleted','false')<>'true'
 and not exists(select from transfer_private.portal_records d where d.kind='players' and d.key<>p.key and d.payload->>'sourceUid'=p.payload->>'sourceUid');
 create table nova_evidence_private.player_alliance_log(id bigint primary key,player_key text,uid text,before_tag text,after_tag text,seen timestamptz,server text,uncertain boolean,source text);
 create index player_alliance_log_order on nova_evidence_private.player_alliance_log(player_key,uid,seen desc nulls last,id desc);
 create table nova_evidence_private.season_roster_imports(digest text primary key,created_at timestamptz,before_data jsonb,result jsonb);
 insert into transfer_private.portal_records select 'players','p'||i,jsonb_build_object(
 'server',case when i=3 then '1617' else '1616' end,'name','Same name','sourceUid',(100000+i)::text,
 'deleted',i=5,'mergedInto',case when i=6 then 'p1' end)
 from generate_series(1,600)i;
 insert into transfer_private.portal_records values('players','elsewhere','{"server":"1617","sourceUid":"100002"}');
 insert into nova_scout_private.alliance_labels values(repeat('a',32),'NvSP','Sample'),(repeat('b',32),'WaE','West'),(repeat('c',32),'Amb','Extra');
 insert into nova_scout_private.score_snapshots values
 (1616,'server','alliance_power',null,now(),now(),'1',jsonb_build_array(
 jsonb_build_object('uid',repeat('a',32),'tag','Old','name','Sample','rank',1,'score',99),
 jsonb_build_object('uid',repeat('b',32),'tag','Amb','name','West','rank',2,'score',75)),null),
 (1617,'server','alliance_power',null,now(),now(),'2',jsonb_build_array(
 jsonb_build_object('uid',repeat('d',32),'tag','Away','rank',1,'score',88)),null);
 `);
 await db.exec(read('./fixtures/server-standings-before-profiles.sql'));
 await db.exec(read('../supabase/migrations/20261231072200_server_1616_profiles.sql'));
 const legacy={board:'members',linkProfiles:true,allianceId:'b'.repeat(32)};
 const before=await run(legacy);
 await db.exec(read('../supabase/migrations/20261231073000_server_1616_moves.sql'));
 await db.exec(`
 create table nova_evidence_private.owner_changes(id bigint primary key,player_key text,uid text,before_name text,after_name text,seen timestamptz,origin text,order_revision bigint);
 insert into nova_evidence_private.owner_changes
 select i,'p'||i,(100000+i)::text,'Old','New',now()-interval '1 hour',
 case when i=2 then 'directory' else 'scout-map' end,null from generate_series(1,4)i;
 insert into nova_evidence_private.owner_changes values
 (5,'p1','100001','X','Y',now()-interval '15 days','scout',null),
 (6,'p1','100002','Y','Z',now(),'scout',null);
 `);
 await db.exec(read('../supabase/migrations/20270102120000_overview_names.sql'));
 await db.exec(read('../supabase/migrations/20270102120100_overview_names_index_order.sql'));
 assert.deepEqual((await run()).names.map(n=>[n.key,n.before,n.after]),[['p1','Old','New']]);
 await db.exec(`
 create table nova_scout_private.devices(id bigint primary key,enabled boolean);
 create table nova_scout_private.sightings(uid text,server int,x int,y int,device_id bigint,observed_us bigint,last_seen_us bigint);
 insert into nova_scout_private.devices values (1,true),(2,false);
 insert into nova_scout_private.sightings values ('100001',1616,0,777,1,1000000,5000000),
 ('100001',1616,2,3,1,3000000,null),('100001',1617,8,7,1,7000000,null),
 ('100007',1616,2,3,2,1000000,null);
 `);
 await db.exec(read('../supabase/migrations/20270102130000_server_name_history.sql'));
 const history=opts=>run({board:'server_names',...opts});
 for(const staffEmail of ['member','paused','other','unknown'])assert.deepEqual(await history({staffEmail}),{allowed:false});
 for(const server of ['1616',1617,undefined])assert.deepEqual(await history({server}),{allowed:false});
 for(const role of ['anon','authenticated','service_role']){
  assert.equal((await db.query("select has_function_privilege($1::name,'nova_scout_private.name_history_1616(jsonb)','execute') ok",[role])).rows[0].ok,false);
 }
 await db.exec(`begin;
 update transfer_private.portal_records set payload=payload||'{"alliance":"NvSP"}' where key='p1';
 insert into nova_evidence_private.owner_changes values(8,'p7','100007','Old','Next',now(),'directory',null),(7,'p1','100001','Unknown','Undated','-infinity','history',null);
 insert into nova_evidence_private.owner_changes select i,'p1','100001','Former'||i,'Later'||i,'2025-01-01 02:00Z','history',null from generate_series(10,114)i;`);
 const a=await history({tag:'nvsp'});assert.equal(a.results.length,50);
 assert.deepEqual(a.results[0].location,{x:0,y:777,observed:'1970-01-01T00:00:05+00:00'});
 assert.deepEqual(Object.keys(a.results[0]).sort(),['after','before','id','key','location','observed','source','tag']);
 const known=(await history({query:'Old'})).results;
 assert.equal(known.find(x=>x.key==='p7').location,null);
 assert.ok(!known.some(x=>['p2','p3'].includes(x.key)));
 await db.exec("insert into nova_evidence_private.owner_changes values(115,'p1','100001','A','B','2024-01-01','history',null)");
 const b=await history({tag:'NvSP',cursor:a.next}),c=await history({tag:'NvSP',cursor:b.next});
 assert.equal(new Set([...a.results,...b.results,...c.results].map(r=>r.id)).size,108);
 assert.equal(c.next,null);assert.equal(c.results.at(-1).observed,null);
 assert.equal((await history({sort:'oldest'})).results[0].id,'115');
 assert.equal((await history({query:'lATER114'})).results[0].before,'Former114');
 assert.equal((await history({query:'former114',from:'2025-01-01',to:'2025-01-01'})).results.length,1);
 assert.equal((await history({query:'former114',to:'2024-12-31'})).results.length,0);
 assert.equal((await history({query:'Undated',to:'2026-01-01'})).results.length,0);
 assert.equal((await history({cursor:'bad'})).allowed,false);
 await db.exec('rollback');
 console.log('Name history passed access, identity, map freshness, search, dates and multi-page checks.');
 assert.deepEqual(await run(legacy),before);
 assert.deepEqual((await run()).results,[]);
 for(const staffEmail of ['paused','member','other','unknown'])assert.deepEqual(await run({staffEmail}),{allowed:false});
 for(const server of [1617,undefined,'1616'])assert.deepEqual(await run({server}),{allowed:false});
 for(const role of ['anon','authenticated','service_role']){
  const result=await db.query("select has_function_privilege($1::name,'nova_scout_private.server_moves_1616(timestamptz,timestamptz,text,text)','execute') allowed",[role]);
  assert.equal(result.rows[0].allowed,false);
 }
 await db.exec(`
 insert into nova_evidence_private.player_alliance_log
 select i,'p'||i,(100000+i)::text,
 case when i=7 then null when i=8 then 'Old' when i=9 then 'Amb' when i=10 then 'Away' else 'NvSP' end,
 case when i=8 then 'NvSP' when i=11 then 'nvsp' else 'WaE' end,
 now()-interval '2 hours',case when i=12 then '1617' else '1616' end,i=13,'Scout'
 from generate_series(1,13)i;
 insert into nova_evidence_private.player_alliance_log values
 (14,'p14','100015','NvSP','WaE',now(),'1616',false,'Hub'),
 (15,'p15','100015','NvSP','WaE',now()-interval '15 days','1616',false,'Hub'),
 (16,'p16','100016','NvSP','WaE',now()+interval '1 day','1616',false,'Scout'),
 (17,'p17','100017',null,'NvSP',now()-interval '3 days','1617',false,'Scout'),
 (18,'p17','100017','NvSP','WaE',now()-interval '1 day','1616',false,'Scout');
 insert into nova_evidence_private.season_roster_imports values ('a',now()-interval '1 hour',
 '[{"key":"p18","payload":{"sourceUid":"100018","server":"1616","alliance":"NvSP"}},
 {"key":"p19","seasonRecord":null,"payload":{"sourceUid":"100019","server":"1616","alliance":"NvSP"}}]',
 '{"departures":1}');
 `);
 const first=await run();
 assert.equal(first.results.length,2);
 const [exit,move]=first.results;
 assert.equal(exit.key,'p18');assert.equal(exit.after,null);assert.match(exit.moveId,/^exit-[a-f0-9]{32}$/);
 assert.equal(move.moveId,'move-1');assert.equal(move.key,'p1');assert.equal(move.before,'NvSP');assert.equal(move.after,'WaE');
 assert.equal(move.source,'Scout');assert.ok(Date.parse(move.observed)<Date.parse(first.asOf));
 assert.deepEqual(Object.keys(move).sort(),['after','before','key','moveId','name','observed','source']);
 for(const staffEmail of ['master','admin'])assert.deepEqual((await run({staffEmail})).results,first.results);
 assert.equal((await project()).length,3);
 assert.equal((await project('p18',exit.moveId)).length,1);
 assert.equal((await project('p1',exit.moveId)).length,0);
 assert.equal((await project('p1',move.moveId)).length,1);
 await db.exec(`insert into nova_evidence_private.player_alliance_log
 select i,'p'||i,(100000+i)::text,'WaE','NvSP',now(),'1616',false,'Scout'
 from generate_series(20,590)i;`);
 const report=await project();
 assert.equal(report.length,574);assert.equal((await run()).results.length,10);
 assert.deepEqual((await run()).results.map(r=>r.moveId),report.slice(0,10).map(r=>r.move_id));
 assert.equal((await project(null,'move-15')).length,1);
 await db.exec(`update transfer_private.portal_records set payload=payload||'{"sourceUid":"200001"}' where key='p1';`);
 assert.equal((await project('p1','move-1')).length,0);
 console.log('Server 1616 movements passed access, exact owners, aliases, exits, date range, stable IDs, paging and original roster checks.');
 // Exercise the public entry point with the original dispatcher anchor and
 // adjacent routes. No fixture actor can invoke the private helper directly.
 await db.exec(`
 create function public.nova_matching_store(action text,args jsonb) returns jsonb
 language plpgsql security definer set search_path='' as $dispatch$
 begin
  if action='player-search' and args->>'operation'='roster-avr' then
   return '{"neighbor":true}';
  elsif action='player-search' and args->>'operation'='server-standings' then
   return nova_scout_private.server_standings(args);
  end if;
  return '{"legacy":true}';
 end $dispatch$;
 revoke all on function public.nova_matching_store(text,jsonb) from public,anon,authenticated;
 grant execute on function public.nova_matching_store(text,jsonb) to service_role;
 `);
 const rpc=async (action,payload)=>(await db.query('select public.nova_matching_store($1,$2) result',[action,payload])).rows[0].result;
 const readMoves=opts=>rpc('player-search',{staffEmail:args.staffEmail,operation:'movement-report',...opts});
 const save=opts=>rpc('save-review',{staffEmail:args.staffEmail,operation:'movement-reason',...opts});
 const beforeReviews=await rpc('player-search',{...args,operation:'server-standings'});
 await db.exec(read('../supabase/migrations/20261231074000_server_1616_move_reasons.sql'));
 await db.exec(read('../supabase/migrations/20261231084000_movement_options.sql'));
 await db.exec(read('../supabase/migrations/20261231090000_shared_move_reasons.sql'));
 await db.exec(read('../supabase/migrations/20261231103000_multiple_move_reasons.sql'));
 for(const role of ['anon','authenticated','service_role']){
  const rights=(await db.query(`select has_function_privilege($1::name,'nova_evidence_private.move_review(text,jsonb)','execute') as execute,
    has_table_privilege($1::name,'nova_evidence_private.move_reviews','insert,select,update,delete') as direct`,[role])).rows[0];
  assert.deepEqual(rights,{execute:false,direct:false});
 }
 assert.deepEqual(await rpc('player-search',{operation:'roster-avr'}),{neighbor:true});
 assert.deepEqual(await rpc('save-review',{operation:'legacy'}),{legacy:true});
 assert.deepEqual(await run(legacy),before);
 const overview=await rpc('player-search',{...args,operation:'server-standings'});
 assert.deepEqual(overview.results,beforeReviews.results);
 const allRows=[];
 let cursor={};
 for(let i=0;i<3;i++){
  const page=await readMoves(cursor);
  assert.equal(page.allowed,true);assert.equal(page.more,i<2);
  assert.equal(page.rows.length,i<2?200:173);
  const last=page.rows.at(-1);
  cursor={cursorAt:last.observed,cursorId:last.moveId};
  allRows.push(...page.rows);
 }
 assert.deepEqual(allRows.map(r=>r.moveId),(await project()).map(r=>r.move_id));
 assert.deepEqual((await readMoves(cursor)).rows,[]);
 assert.equal((await readMoves({playerKey:''})).allowed,false);
 assert.equal((await readMoves({since:'2022-01-01',until:'2024-01-01'})).invalid,true);
 const [event]=allRows;
 const edit={playerKey:event.key,moveId:event.moveId,before:event.before,after:event.after,
  observed:event.observed,revision:0,reason:'friends',kind:'left',note:'  First review  '};
 const detail=async()=> (await readMoves({moveId:event.moveId})).rows[0];
 const audit=async()=> (await db.query('select revision,player_key,before_tag,after_tag,author,note from nova_evidence_private.move_reviews where move_id=$1 order by revision',[event.moveId])).rows;
 for(const staffEmail of ['member','paused','other','unknown']){
  assert.deepEqual(await readMoves({staffEmail}),{allowed:false});
  assert.deepEqual(await save({...edit,staffEmail}),{allowed:false});
 }
 for(const invalid of [{kind:'guessed'},{reason:'invalid'},{note:'x'.repeat(1001)},{revision:-1}]){
  assert.equal((await save({...edit,...invalid})).invalid,true);
 }
 for(const invalid of [{playerKey:'p18'},{before:'bad'},{after:'bad'},{observed:previousObservation(event.observed)},{moveId:'move-19'}]){
  assert.equal((await save({...edit,...invalid})).conflict,true);
 }
 function previousObservation(t){return new Date(Date.parse(t)-86400000).toISOString();}
 assert.deepEqual(await audit(),[]);
 assert.deepEqual(await save(edit),{allowed:true,ok:true,revision:1});
 assert.equal((await save(edit)).conflict,true);
 const one=await detail();
 assert.equal(one.note,'First review');assert.equal(one.kind,'left');assert.equal(one.revision,1);
 assert.equal(one.reason,'friends');assert.ok(one.recordedAt);assert.ok(!('author' in one));
 await db.exec("update nova_evidence_private.hub_staff set status='inactive' where email='r4@example.invalid'");
 assert.deepEqual(await readMoves({playerKey:event.key}),{allowed:false});
 assert.deepEqual(await save({...edit,revision:1}),{allowed:false});
 const change={...edit,staffEmail:'admin',revision:1,kind:'removed',reason:'performance',note:'Second review'};
 assert.deepEqual(await save(change),{allowed:true,ok:true,revision:2});
 assert.equal((await save({...change,staffEmail:'master',note:'Stale'})).conflict,true);
 assert.equal((await readMoves({staffEmail:'admin',moveId:event.moveId,playerKey:'p18'})).rows.length,0);
 assert.equal((await readMoves({staffEmail:'master',playerKey:'p18'})).rows.length,1);
 const profile=(await readMoves({staffEmail:'master',playerKey:event.key})).rows;
 assert.equal(profile.length,1);assert.equal(profile[0].note,'Second review');
 assert.equal(profile[0].reason,'performance');assert.equal(profile[0].revision,2);
 assert.deepEqual(await audit(),[args.staffEmail,'admin'].map((author,i)=>({
  revision:i+1,player_key:event.key,before_tag:event.before,after_tag:event.after,author,note:i?'Second review':'First review'
 })));
 const exitEdit={...edit,staffEmail:'master',moveId:exit.moveId,playerKey:exit.key,before:exit.before,after:null,observed:exit.observed};
 assert.equal((await save(exitEdit)).ok,true);
 assert.equal((await readMoves({staffEmail:'master',playerKey:'p18'})).rows[0].after,null);
 for(const [i,reason] of ['unknown','merge','exchange','visit'].entries()){
  assert.equal((await save({...exitEdit,revision:i+1,kind:'unknown',reason})).ok,true);
  assert.equal((await readMoves({staffEmail:'master',playerKey:'p18'})).rows[0].reason,reason);
 }
 const add={...exitEdit,reason:'new',revision:5,newReason:'  Training   rotation '};
 assert.equal((await save({...add,staffEmail:'member'})).allowed,false);
 assert.equal((await save({...add,newReason:'  '})).invalid,true);
 const created=await save(add);
 assert.equal(created.title,'Training rotation');
 assert.equal((await save({...add,revision:6,newReason:'TRAINING rotation'})).code,created.code);
 const refreshed=await readMoves({staffEmail:'admin',playerKey:'p18'});
 assert.equal(refreshed.options[created.code],created.title);
 assert.equal(refreshed.rows[0].reason,created.code);
 assert.equal((await save({...add,revision:7,newReason:' Visit '})).code,'visit');
 assert.equal((await save({...add,revision:8,reason:created.code})).ok,true);
 const multi={...add,revision:9,selections:[{reason:'visit'},{reason:'exchange'},{reason:'visit'},{reason:created.code}]};
 for(const selections of [[],null,Array(33).fill({reason:"visit"}),[{reason:'unknown'},{reason:'visit'}],[{reason:'new',newReason:'Discarded'},{reason:'bogus'}]]){
  assert.equal((await save({...multi,selections})).invalid,true);
 }
 assert.equal((await db.query("select count(*)::int n from nova_evidence_private.move_reasons where title='Discarded'")).rows[0].n,0);
 assert.equal((await save({...multi,staffEmail:'member'})).allowed,false);
 assert.deepEqual((await save(multi)).reasons,['visit','exchange',created.code]);
 assert.equal((await save(multi)).conflict,true);
 assert.equal((await save({...add,revision:10})).conflict,true);
 const multiDetail=async()=> (await readMoves({staffEmail:'admin',playerKey:'p18'})).rows[0];
 assert.deepEqual((await multiDetail()).reasons,['visit','exchange',created.code]);
 assert.deepEqual((await save({...multi,revision:10,selections:[{reason:'exchange'}]})).reasons,['exchange']);
 assert.deepEqual((await multiDetail()).reasons,['exchange']);
 assert.equal((await db.query('select count(*)::int n from nova_evidence_private.move_review_extras where revision=10')).rows[0].n,2);
 // A changed source observation never inherits the old reason, and a
 // previously downloaded edit must not apply to the new evidence.
 await db.query("update nova_evidence_private.player_alliance_log set seen=seen-interval '2 seconds' where id=$1",[event.moveId.slice(5)]);
 assert.equal((await readMoves({staffEmail:'master',moveId:event.moveId})).rows[0].note,'');
 assert.equal((await save({...change,revision:2})).conflict,true);
 assert.equal((await audit()).length,2);
 await db.exec("update nova_evidence_private.hub_staff set status='active' where email='r4@example.invalid'");
 assert.ok((await run()).results.every(r=>!('note' in r)&&!('reason' in r)));
 console.log('Movement reviews passed approval, revocation, revision, audit, immutable evidence, profile scope, keyset paging and adjacent-route checks.');
}finally{await db.close();}

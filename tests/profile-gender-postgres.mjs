// PGlite only. Reuse the real Hub photo, flag and staff scope migrations.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
const sql=name=>readFile(new URL('../supabase/migrations/'+name+'.sql',import.meta.url),'utf8');
const one=async(q,args=[])=>(await db.query(q,args)).rows[0].v;
try{
 await db.exec(`create role anon;create role authenticated;create role service_role;
 create schema transfer_private;create schema nova_evidence_private;
 create table transfer_private.portal_records(kind text,key text,payload jsonb,primary key(kind,key));
 create index portal_player_uid on transfer_private.portal_records((payload->>'sourceUid')) where kind='players';
 create table nova_evidence_private.hub_staff(email text primary key,status text,role text,alliances jsonb);
 insert into nova_evidence_private.hub_staff values ('admin','active','master','[]'),
 ('lead','active','r4','["NvSP"]'),('assistant','active','alliance_admin','["Other"]'),
 ('member','active','member','["NvSP"]'),('past','inactive','master','[]');
 insert into transfer_private.portal_records
 select 'players',k,jsonb_build_object('name','Same','server',case when k='c' then '1617' else '1616' end,
  'alliance',case when k='b' then 'Other' else 'NvSP' end,
  'sourceUid',case k when 'a' then '100001' when 'b' then '100002' when 'c' then '100001' else '100003' end,
  'profileFlag','CA','memberIntake',jsonb_build_object('manual',true))
 from unnest(array['a','b','c','d','e']) k;
 create function public.nova_matching_store(action text,args jsonb) returns jsonb language plpgsql security definer set search_path='' as $fn$
 declare result jsonb:=args->'fixture';begin
 if args->>'staffEmail'='denied' then raise exception 'Denied';end if;
 return result;
 end $fn$;
 create function nova_evidence_private.bounty_before_management(action text,args jsonb) returns jsonb language sql as $$select args->'fixture'$$;
 create function public.nova_bounty_store(action text,args jsonb) returns jsonb language plpgsql security definer set search_path='' as $fn$
 declare result jsonb;begin
 return nova_evidence_private.bounty_before_management(action,args);
 end $fn$;
 revoke all on function public.nova_matching_store(text,jsonb),public.nova_bounty_store(text,jsonb) from public;
 grant execute on function public.nova_matching_store(text,jsonb),public.nova_bounty_store(text,jsonb) to service_role;`);
 await db.exec(await sql('20261215233000_directory_profile_photos'));
 await db.exec(await sql('20261216001000_player_profile_flags'));
 const clocks=await sql('20261231110000_roster_time');
 await db.exec(clocks.split('do $migration$')[0]);
 const snapshot=()=>one('select jsonb_agg(p order by key) v from transfer_private.portal_records p');
 const before=await snapshot();
 const migration=await sql('20261231133000_profile_gender');
 await db.exec(migration);
 await db.exec(migration);
 const record=(value,day=1,uid='100001',server='1616',at='2025-01-'+String(day).padStart(2,'0'))=>
  one('select nova_evidence_private.record_profile_gender($1,$2,$3,$4) v',[server,uid,value,at]);
 for(const args of [[-1],[4],[null],[1,1,'100001','1617'],[1,1,'0100001'],[1,1,'100001','1616','infinity'],[1,1,'100001','1616','2200-01-01']])
  assert.equal(await record(...args),'invalid');
 for(const uid of ['100003','100004'])assert.equal(await record(1,1,uid),'unmatched');
 assert.equal(await record(1),'updated');
 assert.equal(await record(1),'unchanged');
 assert.equal(await record(1,3),'unchanged');
 assert.equal(await record(2,2),'stale');
 assert.equal(await record(2,3),'stale');
 assert.equal(await record(2,1,'100002'),'updated');
 const rows=['b','c','a','missing','d'].map(key=>({key,name:'Same'}));
 const page={players:rows,totalCount:18};
 const profile={key:'a',details:{power:100}};
 const list=(staffEmail='lead',fixture=page,action='player-search')=>one('select public.nova_matching_store($1,$2) v',[action,{staffEmail,fixture,directoryView:true}]);
 const full=(patch={})=>one("select public.nova_bounty_store('profile',$1) v",[{staffEmail:'lead',playerKey:'a',fixture:profile,...patch}]);
 const values=r=>r.map(p=>p.profileGender);
 assert.deepEqual(values((await list()).players),[undefined,undefined,1,undefined,undefined]);
 assert.deepEqual(values(await list('admin',rows)),[2,undefined,1,undefined,undefined]);
 assert.deepEqual(values((await list('assistant')).players),[2,undefined,undefined,undefined,undefined]);
 assert.equal((await list()).totalCount,18);
 assert.equal((await full()).details.profileFlag,'CA');
 for(const who of ['past','member','assistant','unknown',null]){
  assert.equal(Object.hasOwn(await full({staffEmail:who}),'profileGender'),false);
  if(who!=='assistant')assert.equal(JSON.stringify(await list(who)).includes('profileGender'),false);
 }
 await assert.rejects(list('denied'),/Denied/);
 for(const patch of [{playerKey:'b'},{profileOperation:'save'},{hrOperation:'x'},{photoHistoryOnly:true},{fixture:{...profile,error:'no'}},{fixture:{...profile,ok:false}}])
  assert.equal(JSON.stringify(await full(patch)).includes('profileGender'),false);
 for(const fixture of [{...page,error:'no'},{...page,ok:false},[{key:'a',error:'no'}]])
  assert.equal(JSON.stringify(await list('lead',fixture)).includes('profileGender'),false);
 assert.deepEqual(await list('admin',page,'other'),page);
 for(const [value,day,expected] of [[2,4,2],[0,5,0],[3,5,null]]){
  assert.equal(await record(value,day),'updated');
  const p=await full();
  assert.equal(p.profileGender,expected);
  assert.equal(p.details.profileGender,expected);
  assert.equal((await list()).players[2].profileGender,expected);
  assert.equal(JSON.stringify(p).includes('100001'),false);
 }
 assert.equal(await record(1,5),'stale');
 assert.equal(await record(0,5),'stale');
 assert.equal(await record(2,6),'updated');
 assert.equal(await record(0,6),'updated');
 assert.equal(await record(2,6),'stale');
 assert.equal((await full()).profileGender,0);
 const forged={...profile,profileGender:1,details:{...profile.details,profileGender:1}};
 const forgedRows=rows.map(r=>({...r,profileGender:1}));
 assert.deepEqual(values(await list('lead',forgedRows)),[undefined,undefined,0,undefined,undefined]);
 assert.deepEqual(values(await list('member',forgedRows)),Array(5).fill(undefined));
 for(const patch of [{staffEmail:'member'},{playerKey:'b'},{profileOperation:'save'}])
  assert.equal(JSON.stringify(await full({fixture:forged,...patch})).includes('profileGender'),false);
 for(const conflict of [{sourceUid:'100002'},{server:'1617'}]){
  assert.equal(JSON.stringify(await full({fixture:{...forged,details:{...forged.details,...conflict}}})).includes('profileGender'),false);
  assert.deepEqual(values(await list('lead',[{...forgedRows[2],...conflict}])),[undefined]);
 }
 assert.deepEqual(await snapshot(),before);
 for(const patch of [{deleted:true},{status:'deleted'},{mergedInto:'b'},{server:1617},{sourceUid:'100005'}]){
  await db.query("update transfer_private.portal_records set payload=payload||$1::jsonb where key='a'",[patch]);
  assert.equal(JSON.stringify(await full({fixture:forged})).includes('profileGender'),false);
  assert.equal(values(await list('admin',forgedRows))[2],undefined);
  assert.equal(await record(2,7),'unmatched');
  await db.query("update transfer_private.portal_records set payload=$1 where key='a'",[before[0].payload]);
 }
 for(const role of ['anon','authenticated','service_role']){
  assert.equal(await one("select has_table_privilege($1,'nova_evidence_private.profile_genders','SELECT') v",[role]),false);
  assert.equal(await one("select has_function_privilege($1,'nova_evidence_private.record_profile_gender(text,text,integer,timestamptz)','EXECUTE') v",[role]),false);
  assert.equal(await one("select has_function_privilege($1,'nova_evidence_private.profile_gender_rows(jsonb,jsonb)','EXECUTE') v",[role]),false);
  assert.equal(await one("select has_function_privilege($1,'public.nova_bounty_store(text,jsonb)','EXECUTE') v",[role]),role==='service_role');
  assert.equal(await one("select has_function_privilege($1,'public.nova_matching_store(text,jsonb)','EXECUTE') v",[role]),role==='service_role');
 }
 await db.exec("update transfer_private.portal_records set payload=payload||'{\"sourceUid\":\"100002\"}' where key='a'");
 assert.equal(Object.hasOwn(await full(),'profileGender'),false);
 // Optional integration check against the paired Scout dispatcher fixture.
 if(process.env.SCOUT_DISPATCH_SQL&&process.env.SCOUT_PRESENCE_SQL){
  const routes=await readFile(process.env.SCOUT_DISPATCH_SQL,'utf8');
  const presence=await readFile(process.env.SCOUT_PRESENCE_SQL,'utf8');
  const patch=presence.slice(presence.indexOf('do $patch$',presence.indexOf('-- Reuse the existing exact-key joins.')),presence.indexOf('-- Keep the existing legend'));
  assert.match(patch,/include_presence/);
  await db.exec(`create schema nova_scout_private;create function nova_evidence_private.is_current_nvsp(jsonb) returns boolean language sql as $$select true$$;
   create function nova_scout_private.roster_presence_value(jsonb) returns jsonb language sql as $$ select 'true'::jsonb $$;
   create function nova_scout_private.profile_page(text,text,text) returns jsonb language sql as $$ select '{}'::jsonb $$;
   create function nova_evidence_private.matching_before_passport_summary(text,jsonb) returns jsonb language sql as $$ select $2->'fixture' $$;
   create function nova_scout_private.server_standings(args jsonb) returns jsonb language plpgsql as $f$
   declare aid text:='1'; begin if args->>'linkProfiles'='true' then return nova_scout_private.directory_roster_1616(aid); end if;return '{}';end $f$;
   drop function nova_evidence_private.clock_scope(text),nova_evidence_private.roster_clock(jsonb,jsonb);
  `);
  await db.query("update transfer_private.portal_records set payload=$1 where key='a'",[before[0].payload]);
  await db.exec(routes);
  await db.exec(patch);
  await db.exec(clocks);
  await db.exec(await sql('20261231120000_estimated_clocks'));
  await db.exec(migration);
  assert.equal(await record(2,7),'updated');
  assert.equal((await full({includeActivity:true})).profileGender,2);
  assert.equal((await list()).players[2].profileGender,2);
  assert.equal((await list('admin',rows))[2].profileGender,2);
  if(process.env.SCOUT_GENDER_SQL){
   await db.exec(`create function nova_evidence_private.record_game_language(text,text,text,timestamptz)
    returns text language sql as $$select 'unchanged'::text$$;
    create table nova_scout_private.profile_birthdays(server_id int,uid text,device_id bigint,observed_at timestamptz,
    month_no int,day_no int,primary key(server_id,uid));
    create table nova_evidence_private.lw_field_legend(singleton boolean primary key,payload jsonb,updated_at timestamptz);
    insert into nova_evidence_private.lw_field_legend values(true,'{"fields":[],"meta":{}}',now());`);
   await db.exec(await readFile(process.env.SCOUT_GENDER_SQL,'utf8'));
   const stamp=Number(await one('select floor(extract(epoch from now()))::bigint-90 v'));
   const sync=(gender,offset=0)=>one('select nova_scout_private.save_birthdays(1,$1) v',
    [{metric:'birthdays',server:1616,observed:stamp+offset,rows:[{uid:'100001',gender}]}]);
   for(const [gender,offset,expected] of [[1,0,1],[0,1,0],[3,1,null],[2,1,null],[2,0,null],[2,2,2]]){
    assert.deepEqual(await sync(gender,offset),{status:200,accepted:1});
    assert.equal((await list()).players[2].profileGender,expected);
    assert.equal((await full({includeActivity:true})).details.profileGender,expected);
   }
   assert.equal((await sync(3,120)).status,422);
   assert.equal((await full()).profileGender,2);
   assert.equal(await one('select count(*)::int v from nova_scout_private.profile_birthdays'),0);
   console.log('Paired Scout ingestion and Hub reads passed');
  }
  console.log('Paired Scout presence and Hub clock projections passed');
 }
 await db.query("update transfer_private.portal_records set payload=$1 where key='a'",[before[0].payload]);
 await (await import("./directory-profile-readings-postgres.mjs")).checkDirectoryReadings({db,sql,one});
 await (await import("./all-server-directory-postgres.mjs")).checkAllServerDirectory({db,sql,one});
 if(process.env.SCOUT_CHAT_SQL)await (await import("./chat-warning-postgres.mjs")).checkChat({db,sql,one});
 console.log('Profile gender storage, scope, directory and profile tests passed');
}finally{await db.close();}

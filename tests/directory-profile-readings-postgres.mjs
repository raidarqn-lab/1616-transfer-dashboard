// Exercise the real directory request and dispatcher, including the 133000
// gender projection. All data is synthetic and the database is in memory.
import {directoryRequest} from '../hub-directory-data.mjs';
import assert from 'node:assert/strict';

export async function checkDirectoryReadings({db,sql,one}){
 await db.exec(`create schema if not exists nova_scout_private;
 create table nova_scout_private.devices(id bigint primary key,enabled boolean);
 create table nova_scout_private.stats_publishers(device_id bigint primary key,enabled boolean);
 insert into nova_scout_private.devices values(1,true),(2,false);
 insert into nova_scout_private.stats_publishers values(1,true),(2,true);
 create table nova_scout_private.profile_readings(server int,uid text,observed_at timestamptz,received_at timestamptz default now(),
   fingerprint text primary key,device_id bigint,stats jsonb);
 create index profile_recent on nova_scout_private.profile_readings(server,uid,observed_at desc,received_at desc,fingerprint desc);
 create table nova_scout_private.score_snapshots(server_id int,period_type text,metric text,alliance_id text,
   observed_at timestamptz,received_at timestamptz default now(),fingerprint text primary key,device_id bigint,standings jsonb);
 create index score_standings_scope on nova_scout_private.score_snapshots(server_id,period_type,metric,alliance_id,observed_at desc,received_at desc)
   where period_type in ('server','roster');
 insert into nova_scout_private.profile_readings(server,uid,observed_at,fingerprint,device_id,stats) values
  (1616,'100001','2025-01-01','duplicate',1,'{"kills":500}'),
  (1616,'100002','2025-01-01','earlier',1,'{"power":100,"professionLevel":50,"hq":32,"kills":123}'),
  (1616,'100002','2025-01-02','recent',1,'{"power":220000123,"kills":0,"notes":"PRIVATE","scouts":83}'),
  (1616,'100002','2025-01-03','disabled',2,'{"kills":108}'),
  (1616,'100002',now()+interval '1 day','future',1,'{"kills":201}'),
  (1618,'100002','2025-01-04','away',1,'{"power":500,"kills":100}'),
  (1616,'100003','2025-01-04','more',1,'{"kills":500}'),
  (1616,'100004','2025-01-04','other',1,'{"hq":200,"kills":"1","professionLevel":0}');
 insert into nova_scout_private.score_snapshots(server_id,period_type,metric,observed_at,fingerprint,device_id,standings) values
  (1616,'server','thp','2025-01-01','old',1,'[{"uid":"100004","score":123}]'),
  (1616,'server','thp','2025-01-03','latest',1,'[{"uid":"100002","score":134567890},{"uid":"100001","score":10}]'),
  (1616,'server','hero_power','2025-01-04','wrong',1,'[{"uid":"100002","score":333}]'),
  (1617,'server','thp','2025-01-04','away',1,'[{"uid":"100002","score":222}]'),
  (1616,'server','thp',now()+interval '1 day','future',1,'[{"uid":"100002","score":444}]');
 insert into transfer_private.portal_records values('players','no-board','{"server":"1616","sourceUid":"100004"}');
 insert into nova_evidence_private.hub_staff values('nvsp-admin','active','alliance_admin','["NvSP"]');`);
 const request=directoryRequest({prefs:{pageSize:25,sort:'name',filter:{mode:'all',children:[]}},week:'2025-01-06'});
 const fixture={players:['b','a','c','d','e','missing','no-board'].map(key=>({key,server:key==='c'?'1617':'1616',
  name:'Same',power:'180.4',kills:'15',profession:'66',directoryAllianceRank:'R4'})),totalCount:201,page:2};
 const read=(args={})=>one("select public.nova_matching_store('player-search',$1) v",[{...request,staffEmail:'lead',fixture,...args}]);
 const record=()=>one("select jsonb_agg(payload order by key) v from transfer_private.portal_records where kind='players'");
 const before=await read(),intact=await record();
 const patch=await sql('20261231180000_directory_profile_readings');
 await db.exec(patch);
 await db.exec(patch);
 const expected={thp:[134567890,3],kills:[0,2],professionLevel:[50,1],gamePower:[220000123,2],hq:[32,1]};
 for(const staffEmail of ['lead','nvsp-admin','admin']){
  const result=await read({staffEmail});
  const {profileReadings:values,...original}=result.players[0];
  assert.deepEqual(Object.keys(values).sort(),Object.keys(expected).sort());
  for(const [key,[value,day]] of Object.entries(expected)){
   assert.equal(values[key].value,value);
   assert.equal(Date.parse(values[key].observedAt),Date.UTC(2025,0,day));
  }
  assert(!result.players.slice(1).some(row=>'profileReadings' in row));
  if(staffEmail==='lead'){
   result.players[0]=original;
   assert.deepEqual(result,before);
  }
  assert(!JSON.stringify(result).includes('PRIVATE'));
 }
 for(const patch of [{staffEmail:'member'},{staffEmail:'assistant'},{staffEmail:'past'},{staffEmail:'unknown'},
  {operation:'unsupported'},{browse:false},{directoryView:false},{duelView:true},{week:null},{duelView:undefined},
  {fixture:{...fixture,error:'Denied'}},{fixture:{...fixture,ok:false}},{fixture:fixture.players},{fixture:{players:[]}}])
  assert(!JSON.stringify(await read(patch)).includes('profileReadings'));
 for(const conflict of [{sourceUid:'100005'},{server:'1617'},{error:'No'},{ok:false}]){
  const row={...fixture.players[0],...conflict,profileReadings:{thp:{value:1}}};
  assert(!('profileReadings' in (await read({fixture:{players:[row]}})).players[0]));
 }
 assert.deepEqual(await record(),intact);
 // The 1617 record shares a UID with 1616. Only after that duplicate is
 // retired may the home record link to the observed board.
 await db.exec(`update transfer_private.portal_records set payload=payload||'{"deleted":true}' where key='c'`);
 assert.equal((await read()).players[1].profileReadings.thp.value,10);
 for(const patch of [{mergedInto:'other'},{deleted:true},{status:'deleted'},{sourceUid:'100010'},{server:1617}]){
  await db.query("update transfer_private.portal_records set payload=$1::jsonb||$2::jsonb where key='b'",[intact[1],patch]);
  assert(!('profileReadings' in (await read()).players[0]));
 }
 await db.query("update transfer_private.portal_records set payload=$1 where key='b'",[intact[1]]);
 await db.query("update transfer_private.portal_records set payload=$1 where key='c'",[intact[2]]);
 assert.deepEqual(await record(),intact);
 for(const role of ['anon','authenticated','service_role'])
  assert.equal(await one("select has_function_privilege($1,'nova_evidence_private.directory_profile_readings(jsonb,text)','EXECUTE') v",[role]),false);
 await db.exec("update nova_scout_private.stats_publishers set enabled=false where device_id=1");
 assert.deepEqual(await read(),before);
 await db.exec("update nova_scout_private.stats_publishers set enabled=true where device_id=1");
 await db.exec(`insert into transfer_private.portal_records select 'players','row'||i,jsonb_build_object('server','1616','sourceUid',i::text)
  from generate_series(200000,200099) i;
  insert into nova_scout_private.profile_readings(server,uid,observed_at,fingerprint,device_id,stats)
  select 1616,i::text,now()-n*interval '1 hour',i||'-'||n,1,
   case when n=9 then '{"professionLevel":90}'::jsonb else jsonb_build_object('kills',i+n) end
  from generate_series(200000,200099) i cross join generate_series(1,9) n;
  analyze transfer_private.portal_records;
  analyze nova_scout_private.profile_readings;`);
 const players=Array.from({length:100},(_,i)=>({key:'row'+(200000+i),server:'1616'}));
 const result=await read({fixture:{players}});
 assert.equal(result.players.length,100);
 for(const [i,row] of result.players.entries()){
  assert.equal(row.profileReadings.kills.value,200001+i);
  assert(!('professionLevel' in row.profileReadings));
 }
 assert(!JSON.stringify(await read({fixture:{players:[...players,players[0]]}})).includes('profileReadings'));
 console.log('All Players Scout readings, exact identity, scope, role boundaries, page order and 100-row cap passed');
}

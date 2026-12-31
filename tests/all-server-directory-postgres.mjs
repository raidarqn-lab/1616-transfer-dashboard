// Runs after the original 1616-only tests so existing grants, dispatchers and
// pre-migration observations are exercised too.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {directoryRequest} from '../hub-directory-data.mjs';

export async function checkAllServerDirectory({db,sql,one}){
 const patch=await sql('20261231200000_all_server_directory');
 await db.exec(patch);
 await db.exec(patch);
 const request=directoryRequest({prefs:{pageSize:100,sort:'name',filter:{mode:'all',children:[]}},week:'2025-01-06'});
 const list=(players,staffEmail='lead')=>one("select public.nova_matching_store('player-search',$1) v",
   [{...request,staffEmail,fixture:{players,totalCount:players.length}}]).then(r=>r.players);
 const full=(p,staffEmail='lead')=>one("select public.nova_bounty_store('profile',$1) v",
   [{staffEmail,playerKey:p.key,fixture:{key:p.key,details:p}}]);
 const record=(p,value,day)=>one('select nova_evidence_private.record_profile_gender($1,$2,$3,$4) v',
   [p.server,p.sourceUid,value,'2025-02-'+String(day).padStart(2,'0')]);
 const home={key:'b',server:'1616',sourceUid:'100002'};
 const away={key:'traveler',server:'1617',sourceUid:'424242'};
 await db.exec(`insert into transfer_private.portal_records values('players','traveler',
   '{"sourceUid":"424242","server":"1617","alliance":"NvSP"}');
 insert into nova_scout_private.profile_readings(server,uid,observed_at,fingerprint,device_id,stats) values
  (1617,'424242','2025-01-01','firstAway',1,'{"power":987123,"kills":0,"hq":29,"professionLevel":54}'),
  (1616,'424242','2025-02-02','foreign',1,'{"power":999,"kills":555,"hq":39}');
 update nova_scout_private.score_snapshots set standings=standings||'[{"uid":"424242","score":345}]'
  where fingerprint='away';
 update nova_scout_private.score_snapshots set standings=standings||'[{"uid":"424242","score":4321}]'
  where fingerprint='latest';`);
 const [a,h]=await list([away,home]);
 assert.equal(h.profileReadings.thp.value,134567890);
 assert.equal(h.profileReadings.thp.server,1616);
 assert.equal(h.profileGender,undefined,'preserve alliance restriction');
 assert.equal((await list([home],'admin'))[0].profileGender,2,'prior observation preserved');
 assert.equal((await list([home],'assistant'))[0].profileGender,2);
 assert.equal((await list([home],'assistant'))[0].profileReadings,undefined);
 for(const [k,value] of Object.entries({thp:345,hq:29,professionLevel:54,kills:0,gamePower:987123})){
  const v=a.profileReadings[k];
  assert.equal(v.value,value,k);
  assert.equal(v.server,1617);
  assert(Number.isFinite(Date.parse(v.observedAt)));
 }
 assert.equal(await record(away,2,1),'updated');
 assert.equal((await full(away)).details.profileGender,2);
 for(const role of ['member','past','assistant','unknown']){
  const [other]=await list([{...away,profileGender:1,profileReadings:{thp:{value:99}}}],role);
  assert(!('profileGender' in other||'profileReadings' in other));
  assert(!('profileGender' in await full(away,role)));
 }
 for(const server of ['0','0002','-1','1234567','beta',null])
  assert.equal(await record({...away,server},1,2),'invalid');
 await db.exec(`insert into transfer_private.portal_records values('players','duplicate',
  '{"sourceUid":"424242","server":"1615","alliance":"NvSP"}')`);
 assert.equal(await record(away,1,2),'unmatched');
 const [conflict]=await list([away]);
 assert(!('profileReadings' in conflict||'profileGender' in conflict));
 assert(!('profileGender' in await full(away)));
 await db.exec(`update transfer_private.portal_records set payload=payload||'{"mergedInto":"traveler"}' where key='duplicate'`);
 const move=server=>db.query("update transfer_private.portal_records set payload=jsonb_set(payload,'{server}',to_jsonb($1::text)) where key='traveler'",[server]);
 const moved={...away,server:'1616'};
 await move(moved.server);
 assert(!('profileGender' in await full(moved)));
 assert.equal((await list([moved]))[0].profileReadings.thp.value,4321);
 assert.equal(await record(away,1,7),'unmatched');
 assert.equal(await record(moved,3,3),'updated');
 assert.equal((await full(moved)).details.profileGender,null);
 assert.equal(await record(moved,0,3),'stale');
 await move(away.server);
 assert(!('profileGender' in await full(away)),'no old marker after return');
 assert.equal(await record(away,1,2),'stale');
 assert.equal(await record(away,1,3),'stale');
 assert.equal(await record(away,0,4),'updated');
 assert.equal((await list([away]))[0].profileGender,0);
 assert.equal(await record(away,1,5),'updated');
 assert.equal((await full(away)).profileGender,1);
 assert.equal(await one("select count(*)::int v from nova_evidence_private.profile_genders where uid='424242'"),1);
 if(process.env.SCOUT_SETTINGS_SQL){
  await db.exec(await readFile(process.env.SCOUT_SETTINGS_SQL,'utf8'));
  const observed=Number(await one('select floor(extract(epoch from now()))::bigint-60 v'));
  const sync=(gender,step)=>one('select nova_scout_private.save_birthdays(1,$1) v',
   [{metric:'birthdays',server:1617,observed:observed+step,rows:[{uid:away.sourceUid,gender,lang:'fr'}]}]);
  for(const [value,step,expected] of [[2,0,2],[0,1,0],[3,2,null],[1,1,null]]){
   assert.deepEqual(await sync(value,step),{status:200,accepted:1});
   assert.equal((await list([away]))[0].profileGender,expected);
   assert.equal((await full(away)).details.profileGender,expected);
  }
  assert.equal(await one("select lang v from nova_scout_private.profile_languages where uid='424242' and server=1617"),'fr');
  console.log('Paired cross-server Scout writer and Hub projections passed');
 }
 for(const role of ['anon','authenticated','service_role']){
  for(const fn of ['directory_profile_readings(jsonb,text)','record_profile_gender(text,text,integer,timestamptz)','profile_gender_rows(jsonb,jsonb)'])
   assert.equal(await one("select has_function_privilege($1,$2,'EXECUTE') v",[role,'nova_evidence_private.'+fn]),false);
 }
 console.log('All-server profile markers, transfers, hidden settings, exact identity, source servers and permissions passed');
}

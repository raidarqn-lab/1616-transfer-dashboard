// Offline integration with the original Scout migrations. Set NOVA_SCOUT_ROOT
// to the sibling Scout checkout when running outside the standard workspace.
import test from 'node:test';
import {existsSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const scout=process.env.NOVA_SCOUT_ROOT||'../Nova-Scout';
const skip=!process.env.NOVA_SCOUT_ROOT&&!existsSync(join(scout,'supabase/migrations'))
 ? 'Set NOVA_SCOUT_ROOT to run the cross-repository migration test.' : false;
test('War report and paginated reader use identical authorized events',{skip},async()=>{
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
const apply=async(root,migration)=>db.exec('begin;'+readFileSync(join(root,'supabase/migrations',migration+'.sql'),'utf8')+'commit;');
const scalar=async(sql,...values)=>(await db.query('select '+sql+' as result',values)).rows[0].result;
const read=options=>scalar("public.nova_hub_store('hub-content-list',$1::jsonb)",{kind:'nvsp-war-logs',staffEmail:'leader',...options});
try {
 await db.exec(`
 create role anon; create role authenticated; create role service_role;
 create schema nova_evidence_private;create schema nova_scout_private;create schema transfer_private;
 create table nova_evidence_private.vs_opponents(week date,server int,tag text);
 create table transfer_private.portal_records(kind text,payload jsonb,key text);
 create table nova_scout_private.alliance_labels(tag text,name text);
 create table nova_scout_private.devices(id bigint primary key);
 insert into nova_scout_private.devices values(1);
 create function nova_scout_private.announcement_access(actor text) returns boolean language sql as $$ select coalesce(actor='leader',false) $$;
 create function nova_scout_private.upload_scoreboard(proof text,leader_proof text,payload jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
 declare device bigint:=1; actor_ text; metric_ text;
 begin
 perform 1 from nova_scout_private.stats_publishers;
 select actor into actor_ from nova_scout_private.leader_sessions where actor=leader_proof;
 if metric_='alliance_announcements' then return '{}';end if;
 return '{"status":422}';end $$;
 create function public.nova_hub_store(action text,args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
 begin
 if action='hub-content-list' and args->>'kind'='nvsp-announcements' then return '{}';end if;
 return '{"allowed":false}';end $$;
 revoke all on function public.nova_hub_store(text,jsonb),nova_scout_private.upload_scoreboard(text,text,jsonb) from public,anon,authenticated;
 grant execute on function public.nova_hub_store(text,jsonb),nova_scout_private.upload_scoreboard(text,text,jsonb) to service_role;
 `);
 for(const name of ['20261226210000_nova_scout_war_logs','20261226210300_nova_scout_war_participants',
  '20261226210400_nova_scout_war_filters','20261226210500_nova_scout_war_range',
  '20261227051000_nova_scout_war_player_origin','20261227070000_nova_scout_war_report_sync'])
   await apply(scout,name);
 for(const name of ['20261227080000_war_house_origin','20261227090000_war_home_contacts','20261227100000_war_log_report'])await apply('.',name);
 const startMs=1798293996123;
 await db.exec(`
 insert into nova_scout_private.war_logs(uuid,"time",type,code,icon,params,trans,attacker_key,defender_key,device_id)
 select md5(i::text),${startMs}+i,case when i%2=0 then 60 else 68 end,'123','03',
 case when i%2=0 then '["NvSP","Pilot","TEST","River","1583|133907","1583|127904"]'::jsonb
 else jsonb_build_array('TEST',case when i=1 then 'Single' else 'River' end,'NvSP','Pilot','1583|133907','1583|127904') end,
 '[3,0,3,0,5,5]',case when i%2=0 then 'pilot' else 'river' end,case when i%2=0 then 'river' else 'pilot' end,1
 from generate_series(0,314) i;
 `);
 for(const role of ['anon','authenticated','service_role'])
  assert.equal(await scalar("has_function_privilege($1::name,'nova_scout_private.read_war_logs(jsonb)','EXECUTE')",role),false);
 const report=opts=>read({...opts,report:true,limit:4,offset:180});
 for(const bad of [{staffEmail:'guest'},{staffEmail:null},{operation:'participants'},{period:'custom',startMs,endMs:startMs},{startMs}])
  assert.deepEqual(await report(bad),{allowed:false});
 assert.deepEqual(await read({report:'true'}),{allowed:false});
 for(const filters of [{},{opponent:'TEST',repeat:'pair'},{period:'custom',startMs:startMs+24,endMs:startMs+26},
  {direction:'incoming',attacker:'River',outcome:'negative',playerKey:'pilot',location:'1583'},
  {hitKind:'tile'},{playerKey:'stranger'},{playerName:'River',playerTag:'TEST',descending:false}]){
  const response=await report({...filters,includeOpponents:true});
  assert.equal(response.allowed,true);assert.equal(response.hasMore,false);
  assert.equal(response.report.length,response.total);
  assert.equal('logs' in response,false);
  assert.deepEqual(response.opponentTags,filters.playerKey==='stranger'?[]:['TEST']);
  const expected=[];
  do{
   const page=await read({...filters,limit:100,offset:expected.length});
   assert.equal(page.total,response.total);
   expected.push(...page.logs.map(({attackerOrigin,defenderOrigin,...rest})=>rest));
   if(!page.hasMore)break;
  }while(expected.length<400);
  assert.deepEqual(response.report,expected);
 }
 assert.equal((await report({repeat:'pair'})).total,314);
 assert.deepEqual((await report({period:'custom',startMs:startMs+24,endMs:startMs+26})).report.map(x=>x.time),[startMs+25,startMs+24]);
 await db.exec("create or replace function nova_scout_private.war_house_origin(k text,label text,tag_ text,ms bigint) returns jsonb language plpgsql stable as $$ begin raise exception 'Unexpected origin lookup'; end $$;");
 assert.equal((await report({})).total,315);
 console.log('War report access, full matches, exact milliseconds, repeat pairs, profile scope and skipped origin calls passed.');
} finally {await db.close()}
});

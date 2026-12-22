import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {normalizeTrainRows} from '../train-schedule.mjs';

const read=path=>fs.readFile(new URL(path,import.meta.url),'utf8');
export async function testWeekLimits(db,call){
 const one=async(sql,args=[])=>(await db.query(sql,args)).rows[0].v;
 const events=()=>one("select nova_evidence_private.train_hold_over('2026-12-20') v");
 const oldEvents=await events();
 const migration=await read('../supabase/migrations/20261221010415_train_week_limits.sql');
 await db.exec(await read('./fixtures/train-week-plan-before.sql'));
 await db.exec(migration);await db.exec(migration);
 assert.deepEqual(await events(),oldEvents,'installing the migration does not rewrite existing flags');
 const week='2026-12-14',staffEmail='r4@test.invalid';
 const plan=(extra={})=>one("select nova_evidence_private.nova_bounty_store_before_hardsave('profile',$1) v",
   [{week,staffEmail,profileOperation:'week-get',...extra}]);
 const save=(expectedRevision,extra={})=>plan({profileOperation:'week-save',expectedRevision,mode:'hold',confirmed:true,note:'Private plan',...extra});
 const original=await plan(),limits=structuredClone(original.limits);
 assert.deepEqual(limits.hold.map(d=>d.max),[14000000,14000000,14000000,14000000,null,null]);
 assert.ok([...limits.hold,...limits.win].every(d=>d.min===7200000));
 assert.ok(limits.win.every(d=>d.max===null));
 assert.deepEqual((await plan({week:'2030-01-07'})).limits,limits);
 await assert.rejects(plan({staffEmail:'unknown@test.invalid'}),/Access denied/);
 await assert.rejects(save(1,{confirmed:false}),/Invalid weekly strategy/);
 const rev=original.revision;
 for(const malformed of [null,{},false,{...limits,extra:1},{...limits,win:limits.win.slice(1)},
    ...[{min:'7200000',max:null},{min:1.5,max:2},{min:-1,max:1},{min:0},{min:3,max:2},
       {min:1,max:1000000000001},{min:0,max:1,extra:'x'}].map(v=>({...limits,hold:limits.hold.with(2,v)}))]){
  await assert.rejects(save(rev,{limits:malformed}),/Invalid daily VS limits/);
 }
 assert.deepEqual(await plan(),original);
 const key='limit-day';
 await db.exec(`insert into transfer_private.portal_records values ('players','limit-day','{"name":"Example","alliance":"NvSP","allianceRank":"R3"}');
 insert into nova_evidence_private.published_scores(player_key,metric,period_type,period_start,score,published_at,batch_id)
 select 'limit-day','vs','day',date '2026-12-14'+i,case when i=0 then 14000000 else 8200000 end,now(),1
 from generate_series(0,5) i`);
 const hold=()=>one("select (select h from jsonb_array_elements(nova_evidence_private.train_hold_over('2026-12-20')) h where h->>'playerKey'=$1) v",[key]);
 assert.equal(await hold(),null);
 limits.hold[4]={min:0,max:8000000};
 limits.hold[5]={min:8100000,max:8100000};
 limits.win[2]={min:8500000,max:9000000};
 const changed=await save(rev,{limits});
 assert.deepEqual(changed.limits,limits);
 assert.equal(changed.revision,rev+1);
 await assert.rejects(save(rev,{limits:original.limits}),/strategy changed/);
 assert.deepEqual((await save(rev+1,{note:'Private revised note'})).limits,limits);
 assert.deepEqual(await hold(),{active:true,booked:null,firstDate:'2026-12-18',date:'2026-12-19',week,
  firstMax:8000000,max:8100000,playerKey:key,firstScore:8200000,score:8200000});
 const schedule=await call('train-load',{week:'2026-12-21'});
 assert.deepEqual(schedule.previousVsPlan,{week,mode:'hold',limits});
 assert.deepEqual(schedule.players.find(p=>p.key===key).scoreService,[]);
 assert.ok(!JSON.stringify(schedule).includes('Private revised note'));
 assert.ok(!JSON.stringify(await call('member-trains')).includes('previousVsPlan'));
 await db.exec("update nova_evidence_private.published_scores set score=8100000 where player_key='limit-day' and period_start='2026-12-19'");
 assert.equal(await hold(),null);
 await db.exec("update nova_evidence_private.published_scores set score=8200000 where player_key='limit-day' and period_start='2026-12-19'");
 assert.equal((await hold()).date,'2026-12-19');
 const protect=(date,extra={})=>one("select public.nova_hub_store('hub-content-save',$1) v",
   [{kind:'vs-train-protection',staffEmail,week,date,playerKey:key,protected:true,revision:0,score:8200000,...extra}]);
 await protect('2026-12-18');
 assert.equal(await hold(),null);
 await protect('2026-12-18',{protected:false,revision:1});
 assert.equal((await hold()).firstDate,'2026-12-18');
 const uncapped=structuredClone(limits);
 uncapped.hold[5].max=null;
 await save(rev+2,{limits:uncapped});
 assert.equal(await hold(),null,'removing a cap reverses only the automatic queue penalty');
 await save(rev+3,{limits});
 assert.equal((await hold()).date,'2026-12-19');
 await save(rev+4,{mode:'win'});
 assert.equal(await hold(),null);
 await protect('2026-12-16'); // Below Wednesday's configured Win minimum.
 await assert.rejects(protect('2026-12-18',{revision:2}),/eligible score/); // Uncapped Win day.
 assert.deepEqual((await plan({week:'2026-12-21'})).limits,original.limits);
 assert.equal(await one("select has_function_privilege('authenticated','nova_evidence_private.valid_duel_limits(jsonb)','execute') v"),false);
 const awardWeek='2098-12-15',prior='2098-12-08';
 const publish=()=>call('train-publish',{week:awardWeek,revision:0,draft:{schemaVersion:2,mode:'win',rows:normalizeTrainRows([{day:0,slot:1,playerKey:key,reason:'Example'}])}});
 await save(0,{week:prior,limits});
 await db.exec(`insert into nova_evidence_private.published_scores(player_key,metric,period_type,period_start,score,published_at,batch_id)
  select 'limit-day','vs','day',date '2098-12-08'+i,case when i=4 then 0 else 8100001 end,now(),1 from generate_series(0,5)i`);
 await assert.rejects(publish(),/daily limits/);
 await db.exec("update nova_evidence_private.published_scores set score=8099999 where player_key='limit-day' and period_start='2098-12-13'");
 await assert.rejects(publish(),/daily limits/);
 await db.exec("update nova_evidence_private.published_scores set score=8100000 where player_key='limit-day' and period_start='2098-12-13'");
 await db.exec("insert into nova_evidence_private.avr_service values('limit-day','2098-12-09',null)");
 await assert.rejects(publish(),/daily limits/);
 await db.exec("update nova_evidence_private.avr_service set started='2098-12-08' where player_key='limit-day'");
 await publish();
 const modes=await read('../supabase/migrations/20261222090100_duel_conserve.sql');
 await db.exec(modes);await db.exec(modes);
 const next='2030-01-07',defaults=(await plan({week:next})).limits;
 assert.deepEqual(defaults.hold.map(x=>x.max),[15e6,15e6,15e6,15e6,null,null]);
 assert.deepEqual(defaults.conserve.map(x=>x.max),[30e6,30e6,30e6,30e6,null,null]);
 assert.ok(defaults.win.every(x=>x.max===null));
 assert.deepEqual((await plan({week:prior})).limits,limits);
 defaults.conserve[5].max=9e6;
 await assert.rejects(save(0,{week:next,mode:'conserve',limits}),/Invalid daily/);
 const result=await save(0,{week:next,mode:'conserve',limits:defaults});
 assert.equal(result.mode,'conserve');
 assert.deepEqual((await plan({week:next})).limits,defaults);
 await assert.rejects(save(result.revision,{week:next,limits}),/Invalid daily/);
 const cutoff=await read('../supabase/migrations/20261222090300_vs_rotation_start.sql');
 await db.exec("update nova_evidence_private.duel_week_strategy set mode='hold' where week='2026-12-14'");
 await db.exec("update nova_evidence_private.published_scores set score=35000000 where player_key='limit-day' and period_start between '2026-12-14' and '2026-12-19'");
 assert.ok((await events()).length);
 await db.exec(cutoff);await db.exec(cutoff);
 await db.exec("select nova_evidence_private.sync_train_hold('2026-12-14')");
 assert.deepEqual(await events(),[]);
 await db.exec("update nova_evidence_private.avr_service set started='2026-12-14' where player_key='limit-day'");
 await db.exec("update nova_evidence_private.duel_week_strategy set mode='hold' where week='2026-12-21'");
 await db.exec("insert into nova_evidence_private.published_scores(player_key,metric,period_type,period_start,score,published_at,batch_id) select 'limit-day','vs','day',date '2026-12-21'+i,35000000,now(),1 from generate_series(0,1)i");
 assert.ok((await one("select nova_evidence_private.train_hold_over('2026-12-26') v")).some(x=>x.playerKey===key));
 const conserve=await read('../supabase/migrations/20261222090400_conserve_train_rules.sql');
 await db.exec(conserve);await db.exec(conserve);
 const q=async()=> (await one("select nova_evidence_private.train_hold_over('2030-01-13') v")).find(h=>h.playerKey===key&&h.week===next);
 const points=(i,x)=>db.query("update nova_evidence_private.published_scores set score=$1 where player_key='limit-day' and period_start=date '2030-01-07'+$2::int",[x,i]);
 await db.exec("insert into nova_evidence_private.published_scores(player_key,metric,period_type,period_start,score,published_at,batch_id) select 'limit-day','vs','day',date '2030-01-07'+i,30000000,now(),1 from generate_series(0,5)i");
 const send=(mode='conserve')=>call('train-publish',{week:'2030-01-14',revision:0,draft:{schemaVersion:2,mode,rows:normalizeTrainRows([{day:0,slot:1,playerKey:key,reason:'Top VS'}])}});
 assert.equal(await q(),undefined);
 await assert.rejects(send('win'),/daily limits/);
 await points(2,30000001);
 assert.equal((await q()).date,'2030-01-12');
 // The offline clock must have passed the synthetic scoring day.
 await db.exec(`do $$ declare src text:=pg_get_functiondef('nova_evidence_private.vs_train_protection_store(text,jsonb)'::regprocedure);
 begin execute regexp_replace(src,'today date:=[^;]+;', $t$today date:=date '2030-01-13';$t$);end $$;`);
 await protect('2030-01-09',{week:next,score:30000001});
 assert.equal(await q(),undefined);
 await assert.rejects(send(),/daily limits/);
 await points(5,9000000);
 await assert.rejects(send(),/daily limits/);
 await points(2,30000000);await points(0,7199999);
 await assert.rejects(send(),/daily limits/);
 await points(0,7200000);await points(4,45000000);
 await send();
 assert.equal((await call('train-load',{week:'2030-01-14'})).published.mode,'conserve');
 const historyMigration=await read('../supabase/migrations/20261222090500_train_conserve_history.sql');
 const load=()=>call('train-load',{week:'2030-01-14'});
 const before=await load(),beforeHold=await call('train-load',{week:'2026-12-21'});
 await db.exec(historyMigration);await db.exec(historyMigration);
 const patch=await read("../supabase/migrations/20261222090600_train_republish.sql");
 await db.exec(patch);await db.exec(patch);
 await db.exec('begin');
 try{
  await points(2,30000001);
  const draft=structuredClone(before.published);
  draft.rows[6].reason='Dice';
  const republish=(revision,changes=draft)=>call('train-publish',{week:'2030-01-14',revision,draft:changes});
  const saved=await republish(before.revision);
  assert.equal(saved.draft.rows[6].reason,'Dice');
  assert.equal(saved.draft.rows[0].name,draft.rows[0].name);
  assert.equal((await load()).published.rows[6].reason,'Dice');
  await db.exec('savepoint changed_mode');
  const changed=structuredClone(draft);
  changed.rows[0].award='Different award';
  await assert.rejects(republish(saved.revision,changed),/daily limits/);
  await db.exec('rollback to changed_mode');
  await assert.rejects(republish(saved.revision,{...draft,mode:'win'}),/daily limits/);
  await db.exec("rollback to changed_mode");
  draft.rows[0].playerKey='member';
  await assert.rejects(republish(saved.revision),/daily limits/);
 }finally{await db.exec('rollback');}
 const current=await load();
 assert.equal(current.lastSaveWeek.week,'2026-12-21');
 assert.deepEqual(current.lastSaveWeek.limits,(await plan({week:'2026-12-21'})).limits);
 assert.deepEqual(current.players.find(p=>p.key===key).lastSaveDays,{'2026-12-21':35e6,'2026-12-22':35e6});
 const stripped=structuredClone(current);
 delete stripped.lastSaveWeek;for(const p of stripped.players)delete p.lastSaveDays;
 assert.deepEqual(stripped,before,'only historical evidence changes');
 assert.deepEqual(await call('train-load',{week:'2026-12-21'}),beforeHold);
 await assert.rejects(call('train-load',{week:'2030-01-14',staffEmail:'revoked@test.invalid'}),/Access denied/);
 assert.doesNotMatch(JSON.stringify(await call('member-trains')), /lastSaveWeek|lastSaveDays/);
 await db.exec('begin');
 try{
  await db.exec("update nova_evidence_private.duel_week_strategy set mode='win' where mode='hold' and week<'2030-01-07'");
  assert.deepEqual(await load(),{...before,lastSaveWeek:null,holdOver:before.holdOver.filter(h=>h.week>="2030-01-07")});
  await db.exec("update nova_evidence_private.duel_week_strategy set mode='win' where week='2030-01-07'");
  assert.doesNotMatch(JSON.stringify(await load()),/lastSaveWeek|lastSaveDays/);
 }finally{await db.exec('rollback');}
 console.log('PASS: weekly VS limits, legacy edits, Friday/Saturday caps, protection and Save award validation.');
}

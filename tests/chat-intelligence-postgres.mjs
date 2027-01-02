import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

// Extends the Overview fixture before its busy-page and publisher-revocation checks.
export async function checkChatIntelligence(db) {
 const sql=await fs.readFile(new URL('../supabase/migrations/20270102053000_chat_intelligence.sql',import.meta.url),'utf8');
 await db.exec(sql);await db.exec(sql);
 const read=async(filters={},staffEmail='r4')=>(await db.query("select public.nova_bounty_store('profile',$1) result",
  [JSON.stringify({staffEmail,profileOperation:'chat-intelligence',...filters})])).rows[0].result;
 if(process.env.CHAT_REPORT_SCALE==='1')await checkScale(db,read);
 for(const actor of ['other','former',null,'member'])assert.deepEqual(await read({},actor),{allowed:false});
 for(const role of ['anon','authenticated','service_role'])
  assert.equal((await db.query("select has_function_privilege($1,'nova_evidence_private.chat_intelligence(jsonb)','EXECUTE') allowed",[role])).rows[0].allowed,false);
 for(const actor of ['master','admin','r4']){
  const data=await read({},actor);
  assert.equal(data.allowed,true);assert(Date.parse(data.asOf));
  assert.deepEqual(data.rows.map(r=>r.key),['item1','item2']);
  assert.deepEqual(data.counts,{active:2,expired:0,clear:3,unknown:3,history:3});
  assert.equal(data.total,2);assert.equal(data.offset,0);assert.equal(data.limit,40);
 }
 assert.deepEqual((await read({status:'unknown'})).rows.map(r=>r.key),['item6','item7','item8']);
 assert.deepEqual((await read({server:'788'})).rows.map(r=>r.key),['item2']);
 assert.deepEqual((await read({alliance:'abc',search:'Wi'})).rows.map(r=>r.key),['item1']);
 assert.equal((await read({search:'%'})).total,0);
 assert.equal((await read({search:'100002'})).rows[0].server,'788');
 assert.equal((await read({server:'1616',search:'100009',status:'all'})).total,0);
 assert.equal((await read({status:'history'})).rows[0].key,'item4');
 assert.ok((await read({status:'history'})).rows[0].history[0].clearedAt);
 assert.doesNotMatch(JSON.stringify(await read({status:'all'})),/sourceUid|private|device_id|reason|10000[1-9]"/);
 for(const filters of [{offset:-1},{status:'bad'},{server:'bad'},{search:'x'.repeat(121)}])
  await assert.rejects(read(filters),/Invalid report filters/);
 await db.exec(`
  insert into transfer_private.portal_records values
   ('players','late','{"name":"Late","sourceUid":"123456","server":"1616"}'),
   ('players','missing','{"name":"Missing","sourceUid":"123457","server":"1616"}'),
   ('players','future','{"name":"Future","sourceUid":"123458","server":"1616"}');
  insert into nova_scout_private.chat_deadlines values
   ('123456',1616,now()-interval '1 hour',null,1),
   ('123458',1616,now()+interval '1 hour',now()+interval '1 day',1);
  insert into nova_scout_private.chat_reports values
   ('123456',1616,now()-interval '1 hour',now()-interval '1 hour',now()-interval '2 hours',null,null,1),
   ('123456',1616,now(),now(),now()+interval '1 year',null,now(),1),
   ('123456',1616,now(),now(),now()+interval '1 day',null,null,3),
   ('123456',1617,now(),now(),now()+interval '1 month',null,null,1);
 `);
 const expired=(await read({status:'expired'})).rows;
 assert.equal(expired.length,1);assert.equal(expired[0].key,'late');
 assert.equal(expired[0].history.length,1);assert.equal(expired[0].endsAt,expired[0].history[0].endsAt);
 for(const search of ['missing','future']){
  const [row]=(await read({status:'unknown',search})).rows;
  assert.deepEqual(row,{name:search==='future'?'Future':'Missing',key:search,server:'1616',status:'unknown',history:[],historyTruncated:false});
 }
 await db.exec(`insert into nova_scout_private.chat_reports
  select '123456',1616,now()-i*interval '1 day',now()-i*interval '1 day',now()-i*interval '1 day',null,null,1
  from generate_series(1,32) i;`);
 const [row]=(await read({status:'history',search:'late'})).rows;
 assert.equal(row.historyTruncated,true);assert.equal(row.history.length,30);
 assert.equal(row.history[0].endsAt,expired[0].endsAt);
 assert.ok(row.history.every((h,i)=>!i || Date.parse(row.history[i-1].firstSeenAt)>Date.parse(h.firstSeenAt)));
 await db.exec("update nova_scout_private.chat_deadlines set observed_at=now() where uid='123456'");
 assert.equal((await read({status:'clear',search:'late'})).total,1);
 await db.exec("update nova_scout_private.chat_deadlines set ends_at=now()-interval '1 second',observed_at=now()-interval '1 hour' where uid='123456'");
 assert.equal((await read({status:'expired',search:'late'})).total,1);
 return async()=>{
  const a=await read(),b=await read({offset:40}),c=await read({offset:80});
  assert.equal(a.total,101);
  assert.equal(new Set([...a.rows,...b.rows,...c.rows].map(r=>r.key)).size,101);
  assert.equal(c.rows.length,21);assert.equal((await read({offset:120})).rows.length,0);
  await db.exec("update nova_evidence_private.hub_staff set status='revoked' where email='admin'");
  assert.deepEqual(await read({},'admin'),{allowed:false});
  await db.exec('update nova_scout_private.stats_publishers set enabled=false');
  const revoked=await read({status:'all'});
  assert.equal(revoked.counts.unknown,revoked.total);assert.equal(revoked.counts.history,0);
  assert.doesNotMatch(JSON.stringify(revoked),/observedAt|endsAt/);
 };
}

// Optional, isolated PGlite workload at the observed directory size.
async function checkScale(db,read){
 await db.exec("begin");
 await db.exec(`
  insert into transfer_private.portal_records select 'players','s'||i,jsonb_build_object(
   'name','Test player '||i,'alliance','Scale',
   'server',(1573+i%64)::text,'sourceUid',(2000000000000000+i)::text,
   'notes',repeat(md5(i::text),42)) from generate_series(1,30569) i;
  insert into nova_scout_private.chat_deadlines select (2000000000000000+i)::text,1573+i%64,now()-interval '1 hour',
   case when i=1 then now()+interval '4 hours' end,1 from generate_series(1,118) i;
  insert into nova_scout_private.chat_reports select uid,server,observed_at,observed_at,ends_at,null,null,1 from nova_scout_private.chat_deadlines where uid='2000000000000001';
  analyze transfer_private.portal_records;analyze nova_scout_private.chat_reports;analyze nova_scout_private.chat_deadlines;
 `);
 for(const [filters,total] of [[{},1],[{server:'1616'},0],[{status:'unknown'},30451],
  [{status:'all',search:'Test player 5'},1111],[{status:'history'},1],[{},1]]){
  const start=performance.now(),result=await read({alliance:'Scale',...filters});
  assert.equal(result.total,total);
  if(!filters.server&&!filters.search)
   assert.deepEqual(result.counts,{active:1,expired:0,clear:117,unknown:30451,history:1});
  console.log('Report scale',filters,Math.round(performance.now()-start),'ms');

 }
 await db.exec("rollback");
}

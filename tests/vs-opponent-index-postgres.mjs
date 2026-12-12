import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

// Use the full existing opponent function with a synthetic weekly roster.
export async function testOpponentIndex(db){
 const read=file=>fs.readFile(new URL('../'+file,import.meta.url),'utf8');
 await db.exec(`
  create table nova_evidence_private.vs_opponents(week date primary key,server int,tag text,revision bigint,roster jsonb);
  create table nova_evidence_private.batches(id int primary key,state text,notes jsonb);
  create table nova_evidence_private.published_scores(
   id int primary key,player_key text,player_name text,alliance text,server text,
   metric text,period_type text,period_start date,score bigint,batch_id int,published_at timestamptz);
  insert into nova_evidence_private.vs_opponents
   select '2026-12-07',1605,'Test',1,jsonb_build_object('members',jsonb_agg(
    jsonb_build_object('name','Member '||i,'uid',i::text) order by i))
    from generate_series(101,203) i;
  insert into nova_evidence_private.batches values (1,'approved','{}');
  insert into nova_evidence_private.published_scores values
    (1,'101','One','Test','1605','vs','day','2026-12-07',0,1,now()),
    (2,'102','Two','Test','1605','vs','week','2026-12-07',55000000,1,now()),
    (3,'204','Left','Test','1605','vs','day','2026-12-08',12345,1,now());
  update transfer_private.portal_records set payload=payload||'{"sourceUid":""}' where key='101';
  update transfer_private.portal_records set payload=payload||'{"sourceUid":"103"}' where key='205';
  update transfer_private.portal_records set payload=payload||'{"deleted":true}' where key='104';
  update transfer_private.portal_records set payload=payload||'{"mergedInto":"1"}' where key='105';
  update transfer_private.portal_records set payload=payload||'{"sourceUid":"106"}' where key='106';
  analyze transfer_private.portal_records;
 `);
 await db.exec(await read('backend/vs-opponent-score-view.sql'));
 const result=async()=> (await db.query("select nova_evidence_private.vs_opponent_result('2026-12-07') as data")).rows[0].data;
 const before=await result();
 const migration=await read('supabase/migrations/20261212081934_vs_opponent_identity_index.sql');
 await db.exec(migration);
 await db.exec(migration);
 const after=await result();
 assert.deepEqual(after,before);
 assert.equal(after.members.length,104);
 const byUid=uid=>after.members.find(m=>m.uid===String(uid));
 assert.equal(byUid(101).daily.vs.days['2026-12-07'],0);
 assert.equal(byUid(102).daily.vs.weeklyTotal,55000000);
 assert.equal(byUid(103).linkState,'duplicate-uid');
 assert.equal(byUid(104).linkState,'new-contact');
 assert.equal(byUid(105).linkState,'new-contact');
 assert.equal(byUid(106).contactKey,'106');
 assert.equal(byUid(204).retainedForWeek,true);
 const plan=await db.query(`explain select count(*),min(p.key),(jsonb_agg(p.payload))->0
  from transfer_private.portal_records p where p.kind='players'
  and coalesce(nullif(p.payload->>'sourceUid',''),p.key)='106'
  and coalesce(p.payload->>'deleted','false')<>'true' and nullif(p.payload->>'mergedInto','') is null`);
 assert.match(JSON.stringify(plan.rows),/portal_vs_active_player_identity/);
 console.log('Verified indexed lookup, unchanged full matchup, weekly and zero scores, duplicate, inactive and retained identities.');
}

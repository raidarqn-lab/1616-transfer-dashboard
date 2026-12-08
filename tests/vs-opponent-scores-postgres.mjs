import assert from 'node:assert/strict';import fs from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');const db=new PGlite();
try{await db.exec(`create role anon;create role authenticated;create schema nova_evidence_private;create schema transfer_private;
create table nova_evidence_private.vs_opponents(week date,server int,tag text,roster jsonb,revision int);
create table transfer_private.portal_records(kind text,key text,payload jsonb);
create table nova_evidence_private.batches(id text,state text);
create table nova_evidence_private.published_scores(id int,player_key text,batch_id text,metric text,alliance text,period_type text,period_start date,score bigint,published_at timestamptz);
insert into nova_evidence_private.batches values('ok','approved'),('bad','rejected');
insert into transfer_private.portal_records values('players','p1','{"sourceUid":"123","name":"Contact name","alliance":"OTHER"}');
insert into nova_evidence_private.vs_opponents values('2026-12-07',1605,'Ll0N','{"at":"2026-12-08T06:00:00Z","members":[{"uid":"123","name":"Snapshot name"},{"uid":"456","name":"Unlinked"}]}',2);
insert into nova_evidence_private.published_scores values
(1,'p1','ok','vs','Ll0N','day','2026-12-07',100,'2026-12-07'),
(2,'p1','ok','vs','Ll0N','day','2026-12-07',200,'2026-12-08'),
(3,'p1','ok','vs','OTHER','day','2026-12-08',999,'2026-12-08'),
(4,'p1','bad','vs','Ll0N','day','2026-12-09',999,'2026-12-09'),
(5,'p1','ok','vs','Ll0N','day','2026-11-30',999,'2026-11-30'),
(6,'p1','ok','vs','Ll0N','week','2026-12-07',1000,'2026-12-13'),
(7,'p1','ok','donations','Ll0N','week','2026-12-07',999,'2026-12-13');`);
await db.exec(await fs.readFile(new URL('../backend/vs-opponent-score-view.sql',import.meta.url),'utf8'));
const result=(await db.query("select nova_evidence_private.vs_opponent_result('2026-12-07') r")).rows[0].r;
assert.equal(result.scoresIncluded,true);assert.equal(result.members[0].name,'Snapshot name');assert.equal(result.members[0].contactKey,'p1');assert.deepEqual(result.members[0].daily.vs,{days:{'2026-12-07':200},weeklyTotal:1000});assert.deepEqual(result.members[1].daily.vs,{days:{},weeklyTotal:null});
assert.equal((await db.query("select payload->>'alliance' a from transfer_private.portal_records where key='p1'")).rows[0].a,'OTHER');
assert.equal((await db.query("select nova_evidence_private.vs_opponent_result('2026-12-14') r")).rows[0].r.opponent,null);
console.log('Passed: scores use saved player IDs, selected week, selected alliance, approved batches and latest revisions; unknown scores and existing contacts remain intact.');
}finally{await db.close();}

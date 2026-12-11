import assert from 'node:assert/strict';import fs from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');const db=new PGlite();
try{await db.exec(`create role anon;create role authenticated;create schema nova_evidence_private;create schema transfer_private;
create table nova_evidence_private.vs_opponents(week date,server int,tag text,roster jsonb,revision int);
create table transfer_private.portal_records(kind text,key text,payload jsonb);
create table nova_evidence_private.batches(id text,state text,notes jsonb);
create table nova_evidence_private.published_scores(id int,player_key text,batch_id text,metric text,alliance text,period_type text,period_start date,score bigint,published_at timestamptz,server text default '1605',player_name text);
insert into nova_evidence_private.batches values('ok','approved','{}'),('bad','rejected','{}'),('partial','pending_review','{"autoScoreSync":"1"}'),('unconfirmed','pending_review','{}');
insert into transfer_private.portal_records values('players','p1','{"sourceUid":"123","name":"Contact name","avatarUrl":"https://lastwar-cdn.akamaized.net/img/saved.jpg","alliance":"OTHER"}');
insert into nova_evidence_private.vs_opponents values('2026-12-07',1605,'Ll0N','{"at":"2026-12-08T06:00:00Z","members":[{"uid":"123","name":"Snapshot name","avatarUrl":"https://lastwar-cdn.akamaized.net/img/fresh.jpg"},{"uid":"456","name":"Unlinked"}]}',2);
insert into nova_evidence_private.published_scores(id,player_key,batch_id,metric,alliance,period_type,period_start,score,published_at) values
(1,'p1','ok','vs','Ll0N','day','2026-12-07',100,'2026-12-07'),
(2,'p1','ok','vs','Ll0N','day','2026-12-07',200,'2026-12-08'),
(3,'p1','ok','vs','OTHER','day','2026-12-08',999,'2026-12-08'),
(4,'p1','bad','vs','Ll0N','day','2026-12-09',999,'2026-12-09'),
(5,'p1','ok','vs','Ll0N','day','2026-11-30',999,'2026-11-30'),
(6,'p1','ok','vs','Ll0N','week','2026-12-07',1000,'2026-12-13'),
(7,'p1','ok','donations','Ll0N','week','2026-12-07',999,'2026-12-13');`);
await db.exec(await fs.readFile(new URL('../backend/vs-opponent-score-view.sql',import.meta.url),'utf8'));
const result=(await db.query("select nova_evidence_private.vs_opponent_result('2026-12-07') r")).rows[0].r;
assert.equal(result.members[0].avatarUrl,'https://lastwar-cdn.akamaized.net/img/fresh.jpg');assert.equal(result.scoresIncluded,true);assert.equal(result.members[0].name,'Snapshot name');assert.equal(result.members[0].contactKey,'p1');assert.deepEqual(result.members[0].daily.vs,{days:{'2026-12-07':200},weeklyTotal:1000});assert.deepEqual(result.members[1].daily.vs,{days:{},weeklyTotal:null});
assert.equal((await db.query("select payload->>'alliance' a from transfer_private.portal_records where key='p1'")).rows[0].a,'OTHER');
assert.equal((await db.query("select nova_evidence_private.vs_opponent_result('2026-12-14') r")).rows[0].r.opponent,null);
// Refresh replaces the raw snapshot, but accepted zero/positive scores pin identities to the week.
await db.exec(`insert into transfer_private.portal_records values
('players','zero','{"sourceUid":"789","name":"Left after zero","alliance":"OTHER","server":"1627"}'),
('players','joined','{"sourceUid":"790","name":"Midweek join","alliance":"Ll0N"}'),
('players','foreign','{"sourceUid":"791","name":"Wrong server"}'),
('players','pending','{"sourceUid":"792","name":"Not confirmed"}');
insert into nova_evidence_private.published_scores values
(8,'zero','partial','vs','Ll0N','day','2026-12-08',0,'2026-12-08','1605',null),
(9,'foreign','ok','vs','Ll0N','day','2026-12-08',12,'2026-12-08','1627',null),
(10,'pending','unconfirmed','vs','Ll0N','day','2026-12-08',99,'2026-12-08','1605',null);
update nova_evidence_private.vs_opponents set roster='{"members":[{"uid":"790","name":"Midweek join"}]}' where week='2026-12-07';`);
const refreshed=(await db.query("select nova_evidence_private.vs_opponent_result('2026-12-07') r")).rows[0].r;
assert.deepEqual(refreshed.members.map(p=>p.contactKey).sort(),['joined','p1','zero']);
assert.equal(refreshed.members.find(p=>p.contactKey==='zero').daily.vs.days['2026-12-08'],0);
assert.equal(refreshed.members.find(p=>p.contactKey==='zero').retainedForWeek,true);
assert.equal(refreshed.members.find(p=>p.contactKey==='p1').avatarUrl,'https://lastwar-cdn.akamaized.net/img/saved.jpg');
assert.equal(refreshed.members.find(p=>p.contactKey==='p1').daily.vs.days['2026-12-07'],200);
await db.exec("insert into nova_evidence_private.vs_opponents values('2026-12-14',1605,'Ll0N','{\"members\":[]}',1)");
assert.equal((await db.query("select nova_evidence_private.vs_opponent_result('2026-12-14') r")).rows[0].r.members.length,0);
console.log('Passed: zero and positive scores survive roster replacement and membership changes; joins added; rejected/unconfirmed, wrong server, wrong week and donations excluded.');
}finally{await db.close();}

import assert from 'node:assert/strict';
export async function checkMemberIncident(db,read){
 const eligibility=await read('20261231191500_sapphire_eligibility');
 const preview=await read('20270101030000_master_member_preview');
 await db.exec(`create table member_links(account_id uuid,player_key text,active boolean);
  create table pvp_workspace(alliance text,players jsonb,events jsonb,settings jsonb);
  insert into member_links values ('00000000-0000-0000-0000-000000000001','a',true);
  `+eligibility.slice(eligibility.indexOf('create or replace function nova_evidence_private.eligibility_storms'),eligibility.indexOf('do $install$'))+
  eligibility.slice(eligibility.indexOf('create or replace function nova_evidence_private.eligibility_derived'),eligibility.indexOf('do $route$'))+
  preview.slice(preview.indexOf('do $patch$'),preview.indexOf('create or replace function nova_evidence_private.master_member_preview')));
 const migration=await read('20270101050000_member_restriction_evidence');
 await db.exec(migration);await db.exec(migration);
 const entries=async (route,k)=>(await db.query(`select eligibility_action($1,'{"operation":"eligibility-list","staffEmail":"fixture","playerKey":"a"}',$2,'member:00000000-0000-0000-0000-000000000001') as r`,[route,k])).rows[0].r;
 await db.exec((await db.query("select pg_get_functiondef('nova_evidence_private.eligibility_action(text,jsonb,text,text)'::regprocedure) f")).rows[0].f.replace("(clock_timestamp() at time zone 'Etc/GMT+2')::date","date '2027-01-04'"));
 const list='member-eligibility-list';
 assert.equal((await entries(list,'b')).allowed,false);
 const rows=(await entries(list,'a')).entries;
 assert.deepEqual(rows.find(x=>x.category==='awards').evidence.map(x=>[x.date,x.strategy,x.score,x.limit]),[['2026-12-28','conserve',83242093,30000000],['2026-12-30','conserve',30000001,30000000]]);
 assert.ok((await entries('master-eligibility-read',null)).entries.every(x=>!x.evidence&&!x.storm));
 for(const [k,score] of [['b',0],['c',34999]]){
  const r=(await db.query("select member_incident(d,'2027-01-04') r from eligibility_trains($1,'2027-01-04') d where category='awards'",[k])).rows[0].r;
  assert.equal(r.evidence[0].score,score);
 }
 await db.exec(`insert into pvp_workspace values ('NvSP','{"a":{}}','{"game":{"date":"2027-01-02","mode":"desert","status":"done","times":{"A":"11:00"},"registrations":{},"teams":{"A":{"start":["a"]}},"noShows":["a"]}}','{}')`);
 const storms=(await entries(list,'a')).entries.filter(x=>x.storm);
 assert.equal(storms.length,2);
 for(const x of storms)assert.deepEqual(x.storm,{mode:'desert',team:'A',role:'start'});
 await db.exec('delete from pvp_workspace');
}

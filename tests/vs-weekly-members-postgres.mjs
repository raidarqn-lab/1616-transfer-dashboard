import assert from 'node:assert/strict';import fs from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');const db=new PGlite();
try{
 await db.exec(`create schema nova_evidence_private;create schema transfer_private;
 create table nova_evidence_private.bounty_rewards(bounty text,points int,revision int,updated_by text,updated_at timestamptz);
 create table nova_evidence_private.batches(id text,state text,notes jsonb);
 create table nova_evidence_private.published_scores(player_key text,metric text,batch_id text,alliance text,period_start date,score bigint);
 create table transfer_private.portal_records(kind text,key text,payload jsonb);
 create function nova_evidence_private.hub_reviewer(actor text)returns boolean language sql as $$select actor='leader@test.invalid';$$;
 create function nova_evidence_private.player_week_summary(key text,metric text,week text)returns jsonb language sql as $$select '{}'::jsonb;$$;
 insert into nova_evidence_private.batches values('approved','approved','{}'),('auto','pending_review','{"autoScoreSync":"1"}'),('pending','pending_review','{}');
 insert into transfer_private.portal_records values
 ('players','zero','{"name":"Departed zero","alliance":"WaE","server":"1627"}'),
 ('players','positive','{"name":"Departed positive","alliance":"WaE","server":"1616"}'),
 ('players','joined','{"name":"New member","alliance":"NvSP","server":"1616"}'),
 ('players','old','{"name":"Last week","alliance":"WaE"}'),
 ('players','other','{"name":"Opponent","alliance":"Ll0N"}'),
 ('players','pending','{"name":"Unconfirmed","alliance":"WaE"}');
 insert into nova_evidence_private.published_scores values
 ('zero','vs','auto','NvSP','2026-12-07',0),('positive','vs','approved','NvSP','2026-12-07',100),('old','vs','approved','NvSP','2026-11-30',0),('other','vs','approved','Ll0N','2026-12-07',0),('pending','vs','pending','NvSP','2026-12-07',0);`);
 // The existing automatic-score migration makes accepted partial-upload rows visible.
 const source=(await fs.readFile(new URL('../deployment/duel-history/weekly-participants.sql',import.meta.url),'utf8')).replace("b.state='approved'","(b.state='approved' or (b.state='pending_review' and b.notes->>'autoScoreSync'='1'))");
 await db.exec(source);
 const call=async week=>(await db.query("select nova_evidence_private.nova_matching_store_before_hardsave('player-search',$1) r",[{staffEmail:'leader@test.invalid',week,browse:true,alliance:'NvSP',server:'',duelView:true}])).rows[0].r;
 assert.deepEqual((await call('2026-12-07')).map(p=>p.key).sort(),['joined','positive','zero']);
 assert.deepEqual((await call('2026-12-14')).map(p=>p.key),['joined']);
 const previous=await call('2026-12-07');
 await db.exec(`create table nova_evidence_private.vs_membership_notes(player_key text,alliance text,server int,week date);
`);
 const moves=await fs.readFile(new URL('../supabase/migrations/20261211071401_vs_departed_membership_review.sql',import.meta.url),'utf8');
 await db.exec(moves.slice(0,moves.indexOf('end $migration$;')+'end $migration$;'.length)+'commit;');
 await db.exec(await fs.readFile(new URL('../supabase/migrations/20261216231019_portal_roster_reads.sql',import.meta.url),'utf8'));
 assert.deepEqual(await call('2026-12-07'),previous);
 await db.exec(`insert into transfer_private.portal_records values
  ('players','history','{"name":"Mover","alliance":"Elsewhere","membershipEvents":[{"alliance":"NvSP","date":"2026-12-10","type":"left"}]}'),
  ('players','alias','{"name":"Alias","alliance":"[NvSP] Nova Sapphire"}'),
  ('players','deleted','{"name":"Deleted","alliance":"NvSP","deleted":true}')`);
 assert.deepEqual((await call('2026-12-07')).map(p=>p.key).sort(),['alias','history','joined','positive','zero']);
 const read=async args=>(await db.query("select nova_evidence_private.nova_matching_store_before_hardsave('player-search',$1) r",[{staffEmail:'leader@test.invalid',browse:true,...args}])).rows[0].r;
 assert.deepEqual((await read({alliance:'NvSP'})).map(p=>p.key).sort(),['alias','joined']);
 assert.equal((await read({})).length,8);
 await assert.rejects(read({staffEmail:'other@test.invalid'}),/Access denied/);
 console.log('Passed: NvSP departed/transferred players with zero or positive scores remain in the selected week; new members join; other weeks, opponents and unconfirmed rows excluded.');
}finally{await db.close();}

import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
const read=name=>readFileSync(new URL(name,import.meta.url),'utf8');
const apply=read('../supabase/migrations/20261228093000_vs_live_protection.sql'),rollback=read('vs-protect-rollback.sql');
const week='2026-12-28';
const save=(changes={})=>db.query("select nova_evidence_private.vs_train_protection_store('hub-content-save',$1::jsonb) response",
 [JSON.stringify({staffEmail:'leader',playerKey:'p',week,date:week,revision:0,protected:true,live:true,score:30000001,...changes})])
 .then(r=>r.rows[0].response.days[0]);
const check=async sql=>(await db.query(sql)).rows[0];
try{
 await db.exec(`
  create schema transfer_private;
  create schema nova_evidence_private;
  create schema nova_scout_private;
  create role anon;
  create role authenticated;

  create table transfer_private.portal_records(kind text,key text,payload jsonb);
  insert into transfer_private.portal_records values ('players','p','{"sourceUid":"12345678901234567","alliance":"NvSP"}'),('players','x','{"sourceUid":"987654","alliance":"Other"}');
  create view nova_evidence_private.owner_directory as select key,payload->>'sourceUid' uid from transfer_private.portal_records;
  create function nova_evidence_private.is_current_nvsp(jsonb) returns boolean language sql as $$select $1->>'alliance'='NvSP'$$;
  create table nova_evidence_private.hub_staff(email text,status text,role text,alliances jsonb);
  insert into nova_evidence_private.hub_staff values ('leader','active','r4','["NvSP"]'),('other','active','r4','[]'),('inactive','inactive','master','[]');
  create table nova_evidence_private.vs_train_protection(player_key text,game_day date,protected boolean,revision bigint,primary key(game_day,player_key));
  create table nova_evidence_private.published_scores(id int,player_key text,score numeric,metric text,period_type text,period_start date,alliance text,server text,batch_id text,published_at timestamptz);
  create table nova_evidence_private.batches(id text,game_date date,notes jsonb,state text);
  create table nova_evidence_private.data_inbox(id uuid,kind text,state text,target jsonb,handled_at timestamptz,payload jsonb,alliance text,source text,game_date date,uploaded_at timestamptz);
  create table nova_scout_private.devices(id bigint,enabled boolean);
  create table nova_scout_private.stats_publishers(device_id bigint,enabled boolean);
  insert into nova_scout_private.devices values (1,true);
  insert into nova_scout_private.stats_publishers values (1,true);
  create table nova_scout_private.score_snapshots(metric text, period_type text,period_start date,observed_at timestamptz,received_at timestamptz,device_id bigint,server_id int,standings jsonb,final_duel boolean,receipt jsonb,fingerprint text);
  insert into nova_scout_private.score_snapshots values ('vs','day','2026-12-28','2026-12-28T08:00Z','2026-12-28T08:01Z',1,1616,'[{"uid":"12345678901234567","score":30000001},{"uid":"987654","score":30000001}]',false,'{"live":true,"status":200}','A');
  create table nova_evidence_private.duel_week_strategy(week date,mode text,limits jsonb);
  insert into nova_evidence_private.duel_week_strategy values ('2026-12-28','conserve','{"conserve":[{"max":30000000,"min":7200000}]}');
  create table nova_evidence_private.train_audit(id serial,week date,author text,operation text,details jsonb,created_at timestamptz default now());
  create table nova_evidence_private.player_hr(player_key text,rotation_hold jsonb,category text,title text,details text,event_date date,status text,author_name text,author_email text,updated_by text);
  create function nova_evidence_private.avr_author(text) returns text language sql as $$select 'Operator'::text$$;
  create function nova_evidence_private.score_in_service(text,date,text,numeric) returns boolean language sql as $$select true$$;
  create table syncs(w date);
  create function nova_evidence_private.sync_train_hold(date) returns void language sql as $$insert into public.syncs values ($1)$$;
 `);
 const define=sql=>sql.slice(sql.indexOf('CREATE OR REPLACE FUNCTION')).replaceAll('now()', "timestamptz '2026-12-28T09:00Z'");
 await db.exec(define(read(process.env.VS_LIVE_SQL||'../supabase/migrations/20261228091100_leadership_vs_scout_live.sql')));
 await db.exec(rollback.slice(rollback.indexOf('CREATE OR REPLACE FUNCTION')));
 await db.exec('revoke execute on function nova_evidence_private.vs_train_protection_store(text,jsonb) from public');

 await db.exec(apply);

 const sql=read('../supabase/migrations/20270101010000_score_excuse_reasons.sql');
 await db.exec(sql);
 await db.exec(define(sql).split('commit;')[0]);
 await db.exec("insert into nova_evidence_private.batches values ('b','2026-12-28','{}','approved'); insert into nova_evidence_private.published_scores values(1,'p',0,'donations','week','2026-12-28','NvSP','1616','b',now())");
 for(const opts of [{},{metric:'donations',live:false,score:0}]){
  for(const reason of [null,1,{},'','  ','\n\t','\u00a0','x'.repeat(201)]) await assert.rejects(save({...opts,reason}),/reason/);
  for(const staffEmail of ['inactive','other'])await assert.rejects(save({...opts,staffEmail,reason:'x'}),/Access denied/);
  await assert.rejects(save({...opts,score:123,reason:'x'}),/eligible/);
  assert.equal((await save({...opts,reason:'  Family  '})).revision,1);
  await assert.rejects(save({...opts,reason:'x'}),/latest/);
  assert.equal((await save({...opts,protected:false,revision:1})).revision,2);
 }
 assert.equal((await check("select count(*)::int n from nova_evidence_private.player_hr where details='Family' and author_name='Operator' and status='Resolved' and player_key='p'")).n,2);
 assert.equal((await check("select count(*)::int n from nova_evidence_private.player_hr")).n,4);
 assert.equal((await check("select count(*)::int n from public.syncs")).n,2);
 await db.exec("alter table nova_evidence_private.player_hr add constraint test_failure check(details<>'reject')");
 await assert.rejects(save({revision:2,reason:'reject'}),/test_failure/);
 assert.equal((await save({revision:2,reason:'valid'})).revision,3);
 const list=async metric=>(await db.query("select nova_evidence_private.vs_train_protection_store('hub-content-list',$1::jsonb) response",
  [JSON.stringify({staffEmail:'leader',week,metric})])).rows[0].response.days;
 assert.deepEqual(await list('donations'),[{date:week,playerKey:'p',protected:false,revision:2}]);
 assert.deepEqual(await list('vs'),[{date:week,playerKey:'p',protected:true,revision:3}]);
 await db.exec("update nova_evidence_private.published_scores set score=35000");
 await assert.rejects(save({metric:'donations',score:35000,revision:2,reason:'x'}),/eligible/);
 assert.equal((await check("select count(*)::int n from nova_evidence_private.train_audit where details ? 'reason'")).n,0);
 console.log('Score excuses, leadership note privacy, rollback and revision checks passed.');
}finally{await db.close()}

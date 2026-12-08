import assert from 'node:assert/strict';import fs from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');const db=new PGlite();
try{
await db.exec(`create role anon;create role authenticated;create schema nova_evidence_private;create schema transfer_private;
create table nova_evidence_private.batches(id text primary key,bounty_reference text,game_date date,state text,notes jsonb default '{}',manifest jsonb,points_awarded int,reviewed_by text,reviewed_at timestamptz,review_note text);
create table nova_evidence_private.review_drafts(batch_id text primary key,rows jsonb,revision int,review_note text);
create table nova_evidence_private.files(batch_id text,sequence int);
create table transfer_private.portal_records(kind text,key text,payload jsonb);
create table nova_evidence_private.published_scores(id serial primary key,batch_id text,player_key text,player_name text,alliance text,server text,metric text,period_type text,period_start date,score bigint,source_rank int,reviewed_by text,published_at timestamptz default now(),unique(player_key,metric,period_type,period_start));
create table nova_evidence_private.hub_audit(actor_email text,action text,subject text,detail jsonb);
create function nova_evidence_private.hub_reviewer(actor text) returns boolean language sql as $$select actor='leader@test.invalid'$$;
create function nova_evidence_private.canonical_alliance_tag(tag text) returns text language sql as $$select tag$$;
create function public.nova_score_store(action text,args jsonb) returns jsonb language sql as $$select '{"legacy":true}'::jsonb$$;
create function public.nova_matching_store(action text,args jsonb) returns jsonb language plpgsql as $$declare revision int;begin
if not nova_evidence_private.hub_reviewer(args->>'staffEmail') then raise exception 'Access denied';end if;
if action<>'save-review' then return '{"legacy":true}';end if;
select d.revision into revision from nova_evidence_private.review_drafts d where batch_id=args->>'batchId';
if revision<>(args->>'revision')::int then raise exception 'Review changed';end if;
if (select state from nova_evidence_private.batches where id=args->>'batchId')<>'pending_review' then raise exception 'Not pending';end if;
update nova_evidence_private.review_drafts d set rows=args->'rows',revision=d.revision+1 where batch_id=args->>'batchId';return jsonb_build_object('revision',revision+1);end$$;
create function nova_evidence_private.player_daily_summary() returns bigint language sql as $$select sum(s.score)::bigint from nova_evidence_private.published_scores s join nova_evidence_private.batches b on b.id=s.batch_id where b.state='approved'$$;
create function nova_evidence_private.player_week_summary() returns bigint language sql as $$select sum(s.score)::bigint from nova_evidence_private.published_scores s join nova_evidence_private.batches sb on sb.id=s.batch_id where sb.state='approved'$$;
insert into nova_evidence_private.batches(id,bounty_reference,game_date,state,manifest) values('batch','VSDMON-20261207','2026-12-07','pending_review','[{},{}]'),('other','VSDMON-20261207','2026-12-07','approved','[{}]');
insert into nova_evidence_private.files values('batch',1),('batch',2);insert into nova_evidence_private.review_drafts values('batch','[]',0,'');
insert into transfer_private.portal_records values('players','p1','{"name":"레오LE0"}'),('players','p2','{"name":"Kính Hoa 镜花"}'),('players','p3','{"name":"Mai"}');`);
const migration=await fs.readFile(new URL('../backend/score-auto-publish.sql',import.meta.url),'utf8');await db.exec(migration);await db.exec(migration);
let revision=0;const row=(key,page,score='100')=>({playerKey:key,playerChecked:true,allianceChecked:true,scoreChecked:true,allianceSet:true,alliance:'NvSP',allianceServer:'1616',page,rank:0,score});
const save=async(rows,extra={})=>{const result=(await db.query("select public.nova_matching_store('save-review',$1) r",[{staffEmail:'leader@test.invalid',batchId:'batch',revision,rows,autoPublish:true,...extra}])).rows[0].r;revision=result.revision;return result.scoreSync;};
const scores=async()=>(await db.query('select player_key,score from nova_evidence_private.published_scores order by player_key')).rows;
await assert.rejects(save([row('p1',1)],{staffEmail:'no@test.invalid'}),/Access denied/);
let r=await save([row('p1',1),{page:2,name:'Unmatched'}]);assert.equal(r.publishedCount,1);assert.equal(r.state,'pending_review');assert.equal((await db.query('select nova_evidence_private.player_daily_summary() n')).rows[0].n,100);
assert.equal((await db.query('select nova_evidence_private.player_week_summary() n')).rows[0].n,100);
await save([row('p1',1),{page:2}]);assert.equal((await scores()).length,1);
await assert.rejects(save([row('p1',1)],{revision:0}),/Review changed/);assert.equal((await scores())[0].score,100);
await save([row('p1',1,'200'),{page:2}]);assert.equal((await scores())[0].score,200);
await save([row('p2',1,'300'),{page:2}]);assert.deepEqual(await scores(),[{player_key:'p2',score:300}]);
await db.exec("insert into nova_evidence_private.published_scores(batch_id,player_key,alliance,server,metric,period_type,period_start,score) values('other','p3','NvSP','1616','vs','day','2026-12-07',999)");
r=await save([row('p2',1,'300'),row('p3',2,'123')]);assert.equal(r.blocked.length,1);assert.equal(r.publishedCount,1);assert.equal((await scores())[1].score,999);
await assert.rejects(db.query("select public.nova_score_store('reject-review','{\"batchId\":\"batch\"}')"),/saved scores/);
r=await save([row('p2',1,'300'),row('p3',2,'999')]);assert.equal(r.state,'approved');assert.equal(r.publishedCount,2);
r=await save([row('p2',1,'350'),row('p3',2,'999')]);assert.equal(r.state,'approved');assert.equal((await scores())[0].score,350);
r=await save([{...row('p2',1),excluded:true},{page:2}]);assert.deepEqual(await scores(),[{player_key:'p3',score:999}]);
r=await save([row('p1',1),row('p1',2)]);assert.equal(r.publishedCount,0);assert.equal(r.blocked.length,2);
r=await save([{...row('p1',1),ocrScoreConflict:true},{page:2}]);assert.equal(r.publishedCount,0);
assert.equal((await db.query("select has_function_privilege('anon','nova_evidence_private.sync_review_scores(jsonb)','execute') ok")).rows[0].ok,false);
assert.ok((await db.query("select count(*) n from nova_evidence_private.hub_audit")).rows[0].n>=4);
// Donations share incremental saves, but only current NvSP/1616 identities are eligible.
// Exercise the incremental migration against the original installed sync function too.
const installed=(await db.query("select pg_get_functiondef('nova_evidence_private.sync_review_scores(jsonb)'::regprocedure) source")).rows[0].source;
await db.exec(installed.split('\n').filter(line=>!line.includes("if metric_name='donations' and")).join('\n'));
const scopeMigration=await fs.readFile(new URL('../backend/donations-nvsp-only.sql',import.meta.url),'utf8');await db.exec(scopeMigration);await db.exec(scopeMigration);
await db.exec(`update transfer_private.portal_records set payload=payload||'{"alliance":"NvSP","server":"1616"}' where key='p1';
update transfer_private.portal_records set payload=payload||'{"alliance":"Ll0N","server":"1605"}' where key='p2';
insert into nova_evidence_private.batches(id,bounty_reference,game_date,state,manifest) values('donations','DNW-20261207','2026-12-07','pending_review','[{},{}]');
insert into nova_evidence_private.files values('donations',1),('donations',2);insert into nova_evidence_private.review_drafts values('donations','[]',0,'');`);
revision=0;
r=await save([row('p1',1,'35000'),row('p2',2,'50000')],{batchId:'donations'});
assert.equal(r.metric,'donations');assert.equal(r.periodStart,'2026-12-07');assert.equal(r.publishedCount,1);assert.equal(r.pendingCount,1);assert.match(r.blocked[0].message,/current NvSP/);
let donations=(await db.query("select player_key,period_type,period_start::text,score from nova_evidence_private.published_scores where metric='donations'")).rows;
assert.deepEqual(donations,[{player_key:'p1',period_type:'week',period_start:'2026-12-07',score:35000}]);
await assert.rejects(db.query("select public.nova_score_store('approve-review',$1)",[{batchId:'donations',staffEmail:'leader@test.invalid'}]),/only be recorded for current NvSP/);
// Spoofing the event alliance cannot admit an opponent; wrong event scope cannot admit a member.
r=await save([{...row('p1',1),alliance:'Ll0N',allianceServer:'1605'},{page:2}],{batchId:'donations'});assert.equal(r.publishedCount,0);assert.equal(r.blocked.length,1);
r=await save([row('p1',1,'35000'),{...row('p2',2),excluded:true}],{batchId:'donations'});assert.equal(r.state,'approved');
assert.equal((await db.query("select score from nova_evidence_private.published_scores where metric='vs' and player_key='p3'")).rows[0].score,999);
console.log('PASS: NvSP-only donation search and legacy approval guard, weekly auto-save, partial review, wrong alliance rejection, and VS scores unchanged');
console.log('PASS: incremental publication, exact date, idempotency, conflicts, stale revisions, edits/undo, duplicate protection, completion, audit and private access');
}finally{await db.close();}

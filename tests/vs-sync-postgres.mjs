// Offline, entirely synthetic. Use the repository's upload and VS import definitions.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
const sql=name=>readFileSync(new URL('../supabase/migrations/'+name+'.sql',import.meta.url),'utf8');
function fn(s,n){
 const start=s.indexOf('create or replace function '+n+'('),end=s.indexOf('end $$;',start);
 assert.ok(start>=0&&end>start);
 return s.slice(start,end+7);
}
try{
 await db.exec(`
create role service_role;create role anon;create role authenticated;create schema nova_evidence_private;create schema transfer_private;
create table transfer_private.portal_records(kind text,key text,payload jsonb);
create table nova_evidence_private.batches(id text primary key,bounty_reference text,game_date date,provenance text,state text,notes jsonb,manifest jsonb,reviewed_by text,reviewed_at timestamptz,points_awarded int);
create table nova_evidence_private.hub_staff(email text,status text,role text,alliances jsonb,events boolean);
create table nova_evidence_private.hub_audit(actor_email text,action text,subject text,detail jsonb);
create table nova_evidence_private.published_scores(id bigserial primary key,batch_id text,player_key text,player_name text,alliance text,server text,metric text,period_type text,period_start date,score bigint,source_rank int,reviewed_by text,published_at timestamptz default now());
create function nova_evidence_private.canonical_alliance_tag(text) returns text language sql as $$select $1$$;
insert into nova_evidence_private.hub_staff values('test','active','master','[]',true);
insert into transfer_private.portal_records select 'players',i::text,'{}'::jsonb from generate_series(100001,100003) i;
`);
const tables=sql('20261215160000_nvsp_data_inbox');
await db.exec(tables.slice(tables.indexOf('create table'),tables.indexOf('-- Tool upload.')));
await db.exec(fn(sql('20261216010000_tool_score_lookup_index'),'nova_evidence_private.inbox_publish_scores'));
await db.exec(fn(sql('20261215180000_tool_score_auto_import'),'public.data_inbox_upload'));
await db.exec(sql('20261217000000_nvsp_inbox_limit_1000'));
await db.exec(`insert into nova_evidence_private.data_upload_keys(staff_email,label,key_hash,key_hint,expires_at) values ('test','fixture',encode(sha256(convert_to('nvsp_'||repeat('0',64),'UTF8')),'hex'),'test',now()+interval '1 hour')`);

await db.exec(`create function public.nova_hub_store(action text,args jsonb) returns jsonb language plpgsql
 security definer set search_path='' as $$begin return '{}'::jsonb;end $$;
 revoke all on function public.nova_hub_store(text,jsonb) from public,anon,authenticated;
 insert into nova_evidence_private.hub_staff values('other','active','r4','["Other"]',true),('r4','active','r4','["NvSP"]',true);`);
const event=sql('20261215230000_tool_event_auto_import');
await db.exec(fn(event,'nova_evidence_private.inbox_publish_auto'));
await db.exec(event.slice(event.indexOf('do $patch$',event.indexOf('function nova_evidence_private.inbox_publish_auto')),event.indexOf('end $patch$;',event.indexOf('function nova_evidence_private.inbox_publish_auto'))+12));
// Exercise the installed definitions too, before freezing just the sync clock for boundary checks.
const migration=sql('20261219204749_nvsp_vs_sync');
await db.exec(migration);
await db.exec(migration.replaceAll('now() at time zone', "timestamptz '2026-12-19 18:00Z' at time zone")
 .replace("observed>now()", "observed>timestamptz '2026-12-19 18:00Z'"));
const day='2026-12-19',week='2026-12-14';
const warning=sql('20261221170500_vs_opponent_warning');
await db.exec(warning);
await db.exec(warning);
const item=(time,rows,base='')=>({
 vsSync:{day,base},
 [base?'snapshot':'payload']:{mode:'daily_rank',exported_at:day+'T'+time+':00Z',
  context:{alliance:{alliance_abbr:'NvSP'},day:6,week_start:week},
  records:rows.map(([id,score,rank])=>({uid:String(100000+id),score,rank}))}
});
const submit=async a=>(await db.query("select public.data_inbox_upload('nvsp_'||repeat('0',64),$1::jsonb) as r",[JSON.stringify([a])])).rows[0].r;
const status=async staffEmail=>(await db.query("select public.nova_hub_store('hub-content-list',$1::jsonb) as r",
 [JSON.stringify({kind:'vs-sync-status',week,staffEmail})])).rows[0].r;
const scores=async ()=>(await db.query("select score::int,source_rank from nova_evidence_private.published_scores order by player_key")).rows.map(r=>[r.score,r.source_rank]);
assert.equal((await status('test')).latest,null);
await assert.rejects(status('other'),/Access denied/);
const full=item('02:05',[[1,190000,1],[2,180000,2],[3,170000,3]]);
const first=await submit(full);
assert.ok(first.revision,JSON.stringify(first));
assert.equal((await status('test')).observedOpponent,null);
assert.equal((await submit(full)).recovered,true);
assert.equal((await db.query('select game_date::text d from nova_evidence_private.data_inbox')).rows[0].d,day);
const patch=item('11:02',[[2,195000,1],[1,190000,2]],first.revision);
patch.snapshot.context.vs_opponent_tag='AWAY';
const next=await submit(patch);
assert.ok(next.revision&&next.revision!==first.revision);
// The fixture freezes the game clock only, not the database insert default.
await db.exec("update nova_evidence_private.data_inbox set uploaded_at='2026-12-19 11:03Z' where payload#>>'{context,vs_opponent_tag}'='AWAY'");
assert.equal((await status('test')).observedOpponent,'AWAY');
await db.exec("begin; update nova_evidence_private.data_inbox set game_date='2026-12-12'");
assert.equal((await status('test')).observedOpponent,null);
await db.exec('rollback');
assert.equal((await submit(patch)).revision,next.revision);
assert.deepEqual(await scores(),[[190000,2],[195000,1],[170000,3]]);
assert.equal((await submit(item('11:03',[[3,175000,3]],first.revision))).sync,'conflict');
assert.equal((await submit(full)).sync,'stale');
assert.equal((await submit(item('01:59',[[3,175000,3]]))).sync,'stale');
const info=await status('r4');
assert.deepEqual(Object.keys(info.latest).sort(),['day','importedAt','observedAt','partial']);
assert.equal(info.latest.day,day);
assert.equal(info.latest.partial,false);
assert.equal(Date.parse(info.latest.observedAt),Date.parse(day+'T11:02:00Z'));
assert.equal((await db.query('select count(*)::int n from nova_evidence_private.data_inbox')).rows[0].n,2);
// Exercise the paired path with real roster, inbox and score functions.
await db.exec(`create table transfer_private.portal_control(singleton boolean,admin_email text,revision bigint);
insert into transfer_private.portal_control values(true,'test',1);
create function nova_evidence_private.admin_name(text) returns text language sql as $$select 'Leader'$$;
create function public.transfer_portal_commit(text,bigint,text,jsonb) returns jsonb language plpgsql as $$
begin insert into transfer_private.portal_records select e->>'kind',e->>'key',e->'value' from jsonb_array_elements($4) e;
return jsonb_build_object('events',$4);end $$;`);
await db.exec(readFileSync(new URL('../backend/vs-opponents.sql',import.meta.url),'utf8')
 .replaceAll('now()', "timestamptz '2026-12-19 18:00Z'"));
const pairSql=sql('20261221194000_vs_pair').replaceAll('now()', "timestamptz '2026-12-19 18:00Z'");
await db.exec(pairSql);
await db.exec(pairSql);
await db.exec("begin; insert into nova_evidence_private.vs_opponents(week,tag,server,revision,updated_by) values('2026-12-14','AWAY',1583,1,'test')");
const spec={revision:next.revision,at:patch.snapshot.exported_at,day,tag:'AWAY'};
const paired=changes=>submit({vsPair:{...spec,...changes}});
assert.equal((await paired({})).pair?.server,1583);
for(const bad of [{tag:'OTHER'},{day:'2026-12-12'},{revision:first.revision},{at:full.payload.exported_at}])
 assert.equal((await paired(bad)).accepted,0);
const records=Array.from({length:99},(_,i)=>({uid:String(200001+i),player_name:'Fixture '+i,rank:i+1,score:98-i}));
const send={server:1583,rosterRevision:1,records};
for(const bad of [{server:1616},{rosterRevision:2},{records:[{...records[0],uid:'100002'}]},{records:[records[0],records[0]]}])
 assert.equal((await paired({...send,...bad})).accepted,0);
assert.equal((await paired(send)).paired,99);
assert.equal((await paired(send)).accepted,0);
assert.equal((await db.query("select count(*)::int n from nova_evidence_private.published_scores where alliance='AWAY' and server='1583'")).rows[0].n,99);
await db.exec('rollback');
// A second operator uploads ordinary JSON while a tracker still has the old revision.
await db.exec(`begin;
insert into nova_evidence_private.hub_staff values('second','active','master','[]',true);
insert into nova_evidence_private.data_upload_keys(staff_email,label,key_hash,key_hint,expires_at)
values ('second','fixture',encode(sha256(convert_to('nvsp_'||repeat('1',64),'UTF8')),'hex'),'test',now()+interval '1 hour')`);
const other=async payload=>(await db.query("select public.data_inbox_upload('nvsp_'||repeat('1',64),$1::jsonb) as r",
 [JSON.stringify([{tool:'Other tracker',payload}])])).rows[0].r;
const ordinary=await other(item('11:04',[[2,201000,1],[1,190000,2],[3,170000,3]]).payload);
assert.equal(ordinary.accepted,1);
assert.equal((await status('test')).observedOpponent,'AWAY');
assert.equal((await submit(item('11:05',[[3,175000,3]],next.revision))).sync,'conflict');
assert.deepEqual(await scores(),[[190000,2],[201000,1],[170000,3]]);
await other(item('11:01',[[2,180000,1]]).payload);
assert.deepEqual(await scores(),[[190000,2],[201000,1],[170000,3]]);
await db.exec('rollback');
await db.exec("update nova_evidence_private.data_inbox set uploaded_at=now()");
await db.exec(`insert into nova_evidence_private.data_inbox(kind,key_id,uploaded_by,payload,payload_hash)
select 'fixture',k.id,'test','{}',i::text from nova_evidence_private.data_upload_keys k cross join generate_series(1,798) i`);
assert.equal((await submit(item('11:04',[[3,175000,3]],next.revision))).sync,'limit');
assert.equal((await submit({payload:item('11:05',[[3,175000,3]]).payload})).accepted,1);
assert.deepEqual(await scores(),[[190000,2],[195000,1],[175000,3]]);
await db.exec('update nova_evidence_private.data_upload_keys set revoked_at=now()');
await assert.rejects(submit(full),/Invalid upload key/);
console.log('VS sync SQL passed');
}finally{await db.close()}

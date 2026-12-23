// Run with PGlite installed or set PGLITE_MODULE to its dist/index.js.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {buildCatalog} from '../data-governance.mjs';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
try{
 await db.exec(`
 create role anon; create role authenticated; create role service_role;
 create schema nova_evidence_private; create schema nova_scout_private; create schema transfer_private; create schema nova_photos_private;
 create function nova_evidence_private.is_hub_master(actor text) returns boolean language sql as $$ select actor='owner' $$;
 create function nova_evidence_private.admin_name(actor text) returns text language sql as $$ select 'Test Admin'::text $$;
 create table nova_evidence_private.data_inbox(id int,kind text,state text,uploaded_at timestamptz,payload jsonb);
 insert into nova_evidence_private.data_inbox values(1,'kills','pending','2026-01-02','{"private":"player value"}'),(2,'kills','pending','2026-01-03','{}');
 create table nova_scout_private.sightings(player_key text,seen timestamptz);
 create view transfer_private.sample_view as select 1 as one;
 create function nova_evidence_private.sample_write() returns void language plpgsql as $$ begin insert into nova_evidence_private.data_inbox(id) values(3); end $$;
 create function nova_evidence_private.sample_read() returns bigint language sql as $$ select count(*) from nova_evidence_private.data_inbox $$;
 create function public.nova_hub_store(action text,args jsonb) returns jsonb language plpgsql security definer set search_path='' as $fn$
 begin
 if action='hub-content-list' and args->>'kind'='lw-field-legend' then
  return '{"legend":true}';
 end if;
 return null;
 end $fn$;
 revoke all on function public.nova_hub_store(text,jsonb) from public,anon,authenticated;
 grant execute on function public.nova_hub_store(text,jsonb) to service_role;`);
 const sample='select (select jsonb_agg(d) from nova_evidence_private.data_inbox d) as rows';
 const before=(await db.query(sample)).rows[0].rows;
 await db.exec(await readFile(new URL('../supabase/migrations/20261223120000_data_catalog.sql',import.meta.url),'utf8'));
 const run=async(action,args={},email='OWNER')=>(await db.query('select public.nova_hub_store($1,$2::jsonb) as data',[action,JSON.stringify({staffEmail:email,kind:'data-catalog',...args})])).rows[0].data;
 const list=(args,email)=>run('hub-content-list',args,email),save=args=>run('hub-content-save',{operation:'review',...args});

 assert.deepEqual(await list({kind:'lw-field-legend'}),{legend:true});
 for(const email of ['member','',null]){
  await assert.rejects(list({},email),/Access denied/);
  await assert.rejects(list({operation:'functions',table:'data_inbox'},email),/Access denied/);
  await assert.rejects(run('hub-content-save',{operation:'review',subject:'t:data_inbox',state:'confirmed'},email),/Access denied/);
 }
 // Works before any descriptions are loaded.
 let data=await list();
 assert.equal(data.catalog,null);
 const model=buildCatalog(data);
 assert.deepEqual(model.live.get('data_inbox').columns.map(c=>c[0]),['id','kind','state','uploaded_at','payload']);
 assert.equal(model.live.get('sample_view').view,true);
 assert.deepEqual(data.inbox.map(i=>[i.kind,i.state,i.count]),[['kills','pending',2]]);
 assert.ok(data.latest.nova.startsWith('2026-01-03'));
 assert.equal('scout' in data.latest,false);
 assert.doesNotMatch(JSON.stringify(data),/player value/);
 await db.exec(`insert into nova_evidence_private.data_catalog(payload) values('{"tables":{},"columns":{},"ideas":[]}')`);
 await assert.rejects(db.exec(`insert into nova_evidence_private.data_catalog(singleton,payload) values(false,'{"tables":{},"columns":{},"ideas":[]}')`));

 const calls=await list({operation:'functions',table:'data_inbox'});
 assert.ok(calls.write.includes('sample_write')&&!calls.read.includes('sample_write'));
 assert.ok(calls.read.includes('sample_read')&&!calls.write.includes('sample_read'));
 assert.ok((await list({operation:'functions',table:'x; drop'})).error);

 const first=await save({subject:'t:data_inbox',state:'confirmed',described:'Entry',revision:0});
 assert.equal(first.review.revision,1);assert.equal(first.review.by,'Test Admin');
 assert.match((await save({subject:'t:data_inbox',state:'wrong',note:'No',revision:0})).error,/Someone else/);
 assert.equal((await save({subject:'t:data_inbox',state:'wrong',note:' Late ',revision:1})).review.note,'Late');
 for(const bad of [{subject:'x:data_inbox',state:'confirmed'},{subject:'t:data_inbox',state:'other',revision:2},{state:'confirmed'},{subject:'t:a',state:'question',note:'x'.repeat(601)}])assert.ok((await save(bad)).error);
 assert.equal((await list()).reviews.length,1);
 assert.equal((await save({subject:'t:data_inbox',state:null,revision:2})).review,null);
 assert.equal((await list()).reviews.length,0);

 for(const role of ['anon','authenticated','service_role']){
  await db.exec('set role '+role);
  for(const table of ['data_catalog','data_catalog_reviews'])await assert.rejects(db.query('select * from nova_evidence_private.'+table));
  if(role!=='service_role')await assert.rejects(list());
  await db.exec('reset role');
 }
 await db.exec('set role service_role');assert.ok((await list()).tables.length);await db.exec('reset role');
 assert.deepEqual((await db.query(sample)).rows[0].rows,before);
 console.log('Data catalog private access, structure only, reviews, conflicts and unchanged data passed');
}finally{await db.close()}

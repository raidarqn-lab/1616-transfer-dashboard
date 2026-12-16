import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const {PGlite}=await import(process.env.PGLITE_ENTRY||'@electric-sql/pglite');
const db=new PGlite();
const one=async(sql,...params)=>(await db.query(sql,params)).rows[0]?.result;
const read=()=>one('select public.published_feedback() result');
const submit=data=>one('select public.feedback_intake($1::jsonb) result',JSON.stringify(data));
const hub=(name,operation,values={})=>one('select public.nova_hub_store($1,$2::jsonb) result',
 ['list','access'].includes(operation)?'hub-content-list':'hub-content-save',
 JSON.stringify({staffEmail:name+'@invalid.test',operation,kind:'development-desk',...values}));
try {
 await db.exec(`
 create role anon;create role authenticated;create role service_role;create schema nova_evidence_private;
 create table nova_evidence_private.hub_staff(email text primary key,status text,role text,accounts_manage boolean);
 create table nova_evidence_private.admin_identities(id uuid primary key default gen_random_uuid(),display_name text,email text unique);
 insert into nova_evidence_private.hub_staff values('owner@invalid.test','active','master',true),
 ('reviewer@invalid.test','active','r4',false),('other@invalid.test','active','master',false);
 insert into nova_evidence_private.admin_identities(display_name,email) select split_part(email,'@',1),email from nova_evidence_private.hub_staff;
 create function public.nova_hub_store(action text,args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
 begin return '{"original":true}'::jsonb;end $$;
 revoke all on function public.nova_hub_store(text,jsonb) from public;
 grant execute on function public.nova_hub_store(text,jsonb) to service_role;
 `);
 await db.exec(readFileSync(new URL('../supabase/migrations/20261216060000_development_desk.sql',import.meta.url),'utf8'));
 assert.equal((await hub('other','list',{kind:'ordinary'})).original,true);
 const payload={author:'234567891234567890',interaction:'987654321012345678',area:'passport',kind:'bug',title:'PRIVATE',details:'private text'};
 await db.exec('set role service_role');
 const ref=await submit(payload);
 assert.deepEqual(await submit(payload),ref);
 assert.equal((await hub('owner','list')).allowed,false);
 assert.equal((await hub('other','grant',{username:'other'})).allowed,false);
 assert.equal((await hub('owner','grant',{username:'wrong'})).invalid,true);
 const candidate=(await hub('owner','list')).candidates.find(c=>c.name==='reviewer');
 assert.ok((await hub('owner','grant',{account:candidate.id})).saved);
 const list=await hub('reviewer','list');
 assert.equal(list.total,1);assert.equal(list.reports[0].reference,ref.reference);
 assert.equal(list.grants,null);
 const {id,revision}=list.reports[0],account=list.reviewers[0].id;
 const draft={id,revision,assignee:account,notes:'secret',status:'progress'};
 assert.ok((await hub('reviewer','save',draft)).saved);
 assert.ok((await hub('reviewer','save',draft)).conflict);
 assert.deepEqual(await read(),[]);
 assert.ok((await hub('reviewer','publish',{id,revision:2,status:'progress',summary:'  '})).invalid);
 assert.ok((await hub('reviewer','publish',{id,revision:2,status:'progress',summary:'Edited summary'})).saved);
 const live=await read();
 assert.deepEqual(Object.keys(live[0]).sort(),['area','kind','reference','status','summary','updated']);
 assert.equal(live[0].summary,'Edited summary');assert.equal(live[0].status,'progress');
 assert.ok((await hub('reviewer','save',{...draft,revision:3,status:'resolved'})).saved);
 assert.deepEqual(await read(),live);
 assert.equal((await hub('reviewer','list',{area:'art'})).total,0);
 await db.exec('reset role; set role anon');
 assert.deepEqual(await read(),live);
 await assert.rejects(submit(payload),{code:'42501'});
 await assert.rejects(hub('reviewer','list'),{code:'42501'});
 await assert.rejects(db.query('select * from nova_evidence_private.feedback_reports'),{code:'42501'});
 await db.exec('reset role');
 assert.ok((await hub('reviewer','withdraw',{id,revision:4})).saved);
 assert.deepEqual(await read(),[]);
 await db.exec("update nova_evidence_private.hub_staff set status='revoked' where role='r4'");
 assert.equal((await hub('reviewer','list')).allowed,false);
 await db.exec("update nova_evidence_private.hub_staff set status='active';update nova_evidence_private.admin_identities set email='changed' where display_name='reviewer'");
 assert.equal((await hub('reviewer','access')).allowed,false);
 await db.exec("update nova_evidence_private.admin_identities set email='reviewer@invalid.test' where email='changed'");
 assert.ok((await hub('owner','revoke',{account})).saved);
 assert.equal((await hub('reviewer','list')).allowed,false);
 assert.equal((await hub('reviewer','save',draft)).allowed,false);
 for(let i=0;i<4;i++)assert.ok((await submit({...payload,interaction:payload.interaction+i})).reference);
 assert.ok((await submit({...payload,interaction:payload.interaction+'9'})).limited);
 assert.deepEqual(await submit(payload),ref);
 assert.equal(await one('select count(*)::int result from nova_evidence_private.feedback_events'),6);
 console.log('Passed feedback routing, privileges, grants, privacy, revisions, withdrawal, audit, retry and limits.');
} finally {await db.close()}

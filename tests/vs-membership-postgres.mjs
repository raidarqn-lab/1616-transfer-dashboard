import assert from 'node:assert/strict';import fs from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');const db=new PGlite();
try{
 await db.exec(`create role anon;create role authenticated;create schema nova_evidence_private;create schema transfer_private;
create table nova_evidence_private.hub_staff(email text,role text,status text,alliances jsonb);insert into nova_evidence_private.hub_staff values('leader@test.invalid','r4','active','["NvSP"]');
create table nova_evidence_private.vs_opponents(week date,tag text,server int);
create table transfer_private.portal_records(kind text,key text,payload jsonb);
insert into transfer_private.portal_records values('players','p1','{"sourceUid":"123","name":"Moved player","alliance":"NvSP"}'),('players','outsider','{"sourceUid":"456","name":"Not a participant","alliance":"OTHER"}');
create table nova_evidence_private.published_scores(player_key text,metric text,score bigint,alliance text,server text,period_start date,batch_id text);
create table nova_evidence_private.batches(id text,state text,notes jsonb);
create function public.nova_hub_store(action text,args jsonb)returns jsonb language plpgsql as $$begin return '{}'::jsonb;end;$$;
create function nova_evidence_private.vs_opponent_result(w date)returns jsonb language sql as $$select '{"members":[]}'::jsonb;$$;`);
 const sql=await fs.readFile(new URL('../supabase/migrations/20261211070210_vs_membership_notes.sql',import.meta.url),'utf8');await db.exec(sql);await db.exec(sql);
 const {week,today}=(await db.query("select date_trunc('week',now() at time zone 'UTC')::date::text week,(now() at time zone 'UTC')::date::text today")).rows[0];
 const call=async(action,args={})=>(await db.query('select public.nova_hub_store($1,$2) r',[action,{staffEmail:'leader@test.invalid',kind:'vs-membership',week,alliance:'NvSP',server:1616,...args}])).rows[0].r;
 await assert.rejects(call('hub-content-list',{staffEmail:'outsider@test.invalid'}),/Access denied/);
 await assert.rejects(call('hub-content-list',{alliance:'OTHER'}),/not in this VS week/);
 await assert.rejects(call('hub-content-save',{operation:'observe',players:[{uid:'456',key:'outsider',destination:'OTHER'}]}),/not a participant/);
 let r=await call('hub-content-save',{operation:'observe',players:[{uid:'123',key:'p1',destination:null}]});assert.equal(r.notes[0].events[0].date,today);assert.equal(r.notes[0].events[0].confirmed,false);
 const initial=r.notes[0].revision;r=await call('hub-content-save',{operation:'observe',players:[{uid:'123',key:'p1',destination:null}]});assert.equal(r.notes[0].revision,initial);
 r=await call('hub-content-save',{operation:'confirm',revision:initial,players:[{uid:'123',key:'p1',destination:'TEST',destinationServer:'1616',date:week}]});assert.equal(r.notes[0].events[0].date,week);assert.equal(r.notes[0].events[0].confirmed,true);
 await assert.rejects(call('hub-content-save',{operation:'confirm',revision:initial,players:[{uid:'123',key:'p1',destination:'BAD',date:week}]}),/Another leader/);
 r=await call('hub-content-save',{operation:'observe',players:[{uid:'123',key:'p1',destination:'TEST',destinationServer:'1616'}]});assert.equal(r.notes[0].events[0].date,week);assert.equal(r.notes[0].revision,initial+1);
 r=await call('hub-content-save',{operation:'observe',players:[{uid:'123',key:'p1',destination:'NvSP',destinationServer:'1616'}]});assert.equal(r.notes[0].events.length,2);assert.equal(r.notes[0].events[1].destination,'NvSP');
 assert.equal((await db.query("select payload->>'alliance' a from transfer_private.portal_records where key='p1'")).rows[0].a,'NvSP');
 assert.equal((await db.query('select count(*) n from nova_evidence_private.vs_membership_notes_audit')).rows[0].n,3);
 assert.equal((await db.query("select has_function_privilege('anon','nova_evidence_private.vs_membership_store(text,jsonb)','execute') allowed")).rows[0].allowed,false);
 console.log('Passed: scoped authorization, exact IDs, idempotent observations, dated leader correction, revision conflicts, returns, audit, and no contact/score mutation.');
}finally{await db.close();}

import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
try{
 await db.exec(`create role anon;create role authenticated;create role service_role;
 create schema transfer_private;
 create table transfer_private.portal_records(kind text,key text,payload jsonb,primary key(kind,key));
 create function public.nova_matching_store(action text,args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
 declare result jsonb;
 begin
  if args->>'staffEmail'<>'allowed@test.invalid' then raise exception 'Access denied';end if;
  result:=args->'fixture';
  return result;
 end $$;
 revoke all on function public.nova_matching_store(text,jsonb) from public,anon,authenticated;
 grant execute on function public.nova_matching_store(text,jsonb) to service_role;
 insert into transfer_private.portal_records values
 ('players','second','{"name":"Duplicate name","avatarUrl":"https://lastwar-cdn.akamaized.net/second.jpg","notes":"private"}'),
 ('players','first','{"name":"Duplicate name","avatarUrl":"https://lastwar-cdn.akamaized.net/first.jpg","aliases":["private alias"]}'),
 ('players','blank','{"avatarUrl":""}'),
 ('players','none','{"name":"No picture"}'),
 ('shared','other-kind','{"avatarUrl":"https://lastwar-cdn.akamaized.net/private.jpg"}');`);
 const grantState=async()=>(await db.query("select proacl::text,prosecdef,proconfig from pg_proc where oid='public.nova_matching_store(text,jsonb)'::regprocedure")).rows[0];
 const grants=await grantState();
 const migration=readFileSync(new URL('../supabase/migrations/20261215233000_directory_profile_photos.sql',import.meta.url),'utf8');
 await db.exec(migration);await db.exec(migration);
 assert.deepEqual(await grantState(),grants,'The migration preserves grants and security settings');
 const call=async(fixture,overrides={})=>(await db.query('select public.nova_matching_store($1,$2) as data',[
  overrides.action||'player-search',{staffEmail:'allowed@test.invalid',directoryView:true,fixture,...overrides}])).rows[0].data;
 const original={players:[{key:'second',name:'Duplicate name',rank:'R3'},{key:'first',name:'Duplicate name'},{key:'blank'},{key:'none'},{key:'missing'},{key:'other-kind'}],totalCount:24028,nextPage:3};
 const result=await call(original);
 assert.equal(result.totalCount,original.totalCount);assert.equal(result.nextPage,original.nextPage);
 assert.deepEqual(result.players.map(p=>p.key),original.players.map(p=>p.key),'Page order and membership remain unchanged');
 assert.equal(result.players[0].avatarUrl,'https://lastwar-cdn.akamaized.net/second.jpg');
 assert.equal(result.players[1].avatarUrl,'https://lastwar-cdn.akamaized.net/first.jpg','Names never determine identity');
 assert.ok(result.players.slice(2).every(p=>p.avatarUrl===null),'Missing, blank and non-player rows yield the existing initials fallback');
 assert.deepEqual(result.players.map(({avatarUrl,...p})=>p),original.players,'Only avatarUrl is added; no private notes or aliases');
 assert.deepEqual(await call({players:[],totalCount:0}),{players:[],totalCount:0});
 const roster=[{key:'first',name:'Roster person'}];assert.deepEqual(await call(roster),roster,'Array response contract remains unchanged');
 assert.deepEqual(await call(original,{directoryView:false}),original);
 assert.deepEqual(await call(original,{action:'profile'}),original);
 assert.deepEqual(await call({error:'Access denied',players:[{key:'first'}]}),{error:'Access denied',players:[{key:'first'}]},'Error responses are never enriched');
 await assert.rejects(call(original,{staffEmail:'unauthorized@test.invalid'}),/Access denied/);
 for(const role of ['anon','authenticated'])assert.equal((await db.query("select has_function_privilege($1,'public.nova_matching_store(text,jsonb)','execute') allowed",[role])).rows[0].allowed,false);
 console.log('PASS: authorized directory photos by exact key, unchanged page metadata/order, missing-photo fallback, unchanged arrays/actions, denial, grants and idempotent migration.');
}finally{await db.close();}

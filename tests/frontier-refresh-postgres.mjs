import assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const code=read('backend/portal-public.ts');
const backend=vm.runInNewContext(code.slice(code.indexOf('const module_1='),code.indexOf('const module_4='))+'\nmodule_5;',{external_crypto:crypto,crypto:crypto.webcrypto});
const db=new PGlite();
try{
 await db.exec(`create schema transfer_private;
 create role anon; create role authenticated; create role service_role;
 create table transfer_private.portal_records(kind text,key text,revision bigint,payload jsonb,primary key(kind,key));
 create function public.transfer_portal_profile_state(actor_email text) returns jsonb language plpgsql as $$
 begin if actor_email is distinct from 'desk' then raise exception 'Access denied'; end if;
 return '{"role":"support","revision":12,"adminEmail":"owner"}'; end $$;
 create function public.transfer_portal_state(actor_email text) returns jsonb language sql as $$
 select '{"full":true}'::jsonb $$;
 insert into transfer_private.portal_records values
 ('players','lw-1111111111111111',8,'{"id":"lw-1111111111111111","name":"Imported","general":true,"sourceUid":"001","applicationId":"a","applicationIds":["a"],"mergedInto":3}'),
 ('players','lw-22',11,'{"id":"lw-22","name":"Changed","general":true,"_rev":0,"rawApplication":{"confirmationCode":"private"}}'),
 ('players','manual',9,'{"general":true,"name":"Manual"}'),
 ('players','unlinked',12,'{"general":true,"name":"New profile","history":[{"pingId":1,"text":"private"}]}'),
 ('players','legacy',8,'{"id":null,"name":"Null ID"}'),
 ('players','011',9,'{"name":"Missing numeric ID"}'),
 ('players','11',9,'{"id":11,"name":"Alias only"}'),
 ('players','2',9,'{"id":"2","name":"One digit"}'),
 ('players','3',9,'{"id":3,"name":"Current","deleted":false}'),
 ('players','4',12,'{"id":4,"name":"Archived","deleted":true}'),
 ('players','99999999999999999999',9,'{"id":"99999999999999999999","name":"Long ID"}'),
 ('derivedNames','11',11,'{"data":{"11":{"sourceName":"Alias only","asciiName":"Alias"}}}'),
 ('derivedNames','02',11,'{"data":{"2":{"sourceName":"One digit","asciiName":"Second"}}}'),
 ('shared','accountLinks',3,'{"data":[{"a":2,"b":3}]}');`);
 const records=async()=>(await db.query('select * from transfer_private.portal_records order by kind,key')).rows;
 const before=await records();
 await db.exec(read('supabase/migrations/20261221200230_frontier_refresh_player_keys.sql'));
 const refresh=async(since,actor='desk')=>(await db.query(
  'select public.transfer_portal_refresh_state($1,$2) as result',[actor,since])).rows[0].result;
 for(const role of ['anon','authenticated','service_role']){
  const {rows}=await db.query("select has_function_privilege($1,'public.transfer_portal_refresh_state(text,bigint)','execute') allowed",[role]);
  assert.equal(rows[0].allowed,role==='service_role');
 }
 for(const since of [null,-1,13]){
  assert.deepEqual(await refresh(since),{full:true});
  await assert.rejects(refresh(since,'stranger'),/Access denied/);
 }
 await assert.rejects(refresh(10,'stranger'),/Access denied/);
 const {state}=await refresh(10);
 assert.deepEqual(state.players['lw-1111111111111111'],{id:'lw-1111111111111111',_rev:8,sourceUid:'001',applicationId:'a',applicationIds:['a'],mergedInto:3});
 assert.deepEqual(state.players.manual,{id:'manual',_rev:9});
 assert.deepEqual(state.players.legacy,{id:'legacy',_rev:8});
 assert.deepEqual(state.players[3],{id:3,deleted:false,_rev:9});
 assert.deepEqual(state.players['99999999999999999999'],{id:'99999999999999999999',_rev:9});
 assert.deepEqual(state.shared.accountLinks,{data:[{a:2,b:3}],_rev:3});
 // Verify the real Edge handler sees the same IDs on the next idle refresh.
 const load=sinceRevision=>backend.portalRequest({action:'live.load',sinceRevision},{email:'desk'},(name,args)=>{
  if(name==='transfer_portal_questions')return [];
  assert.equal(name,'transfer_portal_refresh_state');
  return refresh(args.since_revision,args.actor_email);
 },{});
 const delta=await load(10);
 assert.equal(delta.delta,true);
 assert.deepEqual(new Set(delta.playerIds),new Set(['lw-1111111111111111','lw-22','manual','unlinked','legacy','011',11,'2',3,'99999999999999999999']));
 const players=new Map(delta.players.map(p=>[p.id,p]));
 assert.deepEqual(new Set(players.keys()),new Set(['lw-22','unlinked','011',11,'2']));
 assert.equal(players.get('11'),undefined);
 assert.equal(players.get(11).asciiName,'Alias');
 assert.equal(players.get('2').asciiName,'Second');
 assert.equal(players.get('011').name,'Missing numeric ID');
 assert.equal(players.get('lw-22')._rev,11);
 assert.equal(players.get('unlinked').name,'New profile');
 assert(!JSON.stringify(delta).includes('private'));
 const idle=await load(12);
 assert.deepEqual(idle.playerIds,delta.playerIds);
 assert.equal(idle.players.length,0);
 assert.deepEqual(await records(),before);
 console.log('Verified mixed player IDs, alias-only updates, idle refresh, role filtering, grants and unchanged source records.');
}finally{await db.close()}

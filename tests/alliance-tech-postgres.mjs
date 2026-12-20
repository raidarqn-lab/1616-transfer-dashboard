// Run with PGlite installed or set PGLITE_MODULE to its dist/index.js.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {technologies,readTech} from '../alliance-tech-core.mjs';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
try{
 await db.exec(`
 create role anon; create role authenticated; create role service_role;
 create schema nova_evidence_private;
 create table nova_evidence_private.hub_staff(email text,role text,status text,alliances jsonb);
 insert into nova_evidence_private.hub_staff values
 ('owner','master','active','[]'),('member','r4','active','["NvSP"]'),('admin','alliance_admin','active','["NvSP"]'),
 ('past','master','inactive','["NvSP"]'),('other','r4','active','["Other"]'),('visitor','member','active','["NvSP"]');
 create function public.nova_hub_store(action text,args jsonb) returns jsonb language plpgsql security definer set search_path='' as $fn$
 begin
 if action='hub-content-list' and args->>'kind'='lw-field-legend' then
  return '{"legend":true}';
 end if;
 return null;
 end $fn$;
 revoke all on function public.nova_hub_store(text,jsonb) from public,anon,authenticated;
 grant execute on function public.nova_hub_store(text,jsonb) to service_role;`);
 await db.exec(await readFile(new URL('../supabase/migrations/20261220013352_nvsp_alliance_tech.sql',import.meta.url),'utf8'));
 const result=async(email,kind='nvsp-alliance-tech')=>(await db.query("select public.nova_hub_store('hub-content-list',$1::jsonb) as data",[JSON.stringify({staffEmail:email,kind})])).rows[0].data;
 assert.deepEqual(await result('owner','lw-field-legend'),{legend:true});
 for(const email of ['other','visitor','past','unknown',null])assert.deepEqual(await result(email),{allowed:false});
 assert.equal(readTech(await result('member')),null);
 const table='nova_evidence_private.nvsp_alliance_tech';
 const ids=technologies.map(n=>n.id);
 await db.exec('insert into '+table+' select dt,id,1,50,100 from generate_series(\'2025-01-01\'::date,\'2025-01-03\'::date,interval \'1 day\') dt cross join unnest(array['+ids+']) id');
 await db.exec("insert into "+table+" values ('2025-01-04',10011100,1,0,0)");
 await assert.rejects(db.exec("insert into "+table+" values ('2025-01-04',10031100,1,0,0)"));
 for(const role of ['anon','authenticated','service_role']){
  await db.exec('set role '+role);await assert.rejects(db.query('select * from '+table));
  if(role!=='service_role')await assert.rejects(result('owner'));
  await db.exec('reset role');
 }
 await db.exec('set role service_role');
 for(const email of ['OWNER','member','admin']){
  const reading=readTech(await result(email));
  assert.equal(reading.nodes.length,30);
  assert.equal(reading.time,Date.parse('2025-01-03'));
  assert.equal(reading.previous,Date.parse('2025-01-02'));
 }
 console.log('Alliance Tech private access, previous readings, legacy route and completeness passed');
}finally{await db.close()}

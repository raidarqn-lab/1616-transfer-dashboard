import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
try{
 await db.exec(`create role anon; create role authenticated; create role service_role;
  create schema transfer_private;create schema nova_evidence_private;
  create table transfer_private.portal_records(kind text,key text,payload jsonb,primary key(kind,key));
  insert into transfer_private.portal_records values
   ('players','a','{"alliance":" NvSP "}'),('players','b','{"alliance":"NvSP"}'),
   ('players','c','{"alliance":"nv-sp"}'),('players','d','{"alliance":"BaDa","deleted":true}'),
   ('players','e','{}'),('other','e','{"alliance":"Ignore"}');
  create function nova_evidence_private.nova_bounty_store_before_hardsave(text,jsonb)
  returns jsonb language sql security definer set search_path='' as $$
   select jsonb_agg(name order by lower(name)) from (select distinct on (normalized) name from
   (select trim(payload->>'alliance') name,regexp_replace(lower(payload->>'alliance'),'[^[:alnum:]]','','g') normalized,count(*) members from transfer_private.portal_records where kind='players' and coalesce(payload->>'deleted','false')<>'true' and trim(coalesce(payload->>'alliance',''))<>'' group by 1,2) names order by normalized,members desc,name) canonical;
  $$;`);
 const migration=await fs.readFile(new URL('../supabase/migrations/20261218030905_profile_alliance_options.sql',import.meta.url),'utf8');
 const labels=async()=> (await db.query("select nova_evidence_private.nova_bounty_store_before_hardsave('profile','{}') v")).rows[0].v;
 const before=await labels();
 await db.exec('begin;'+migration+'commit;');
 assert.deepEqual(before,['NvSP']);
 assert.deepEqual(await labels(),before);
 const check=async()=>{
  const diff=await db.query(`with live as (select trim(payload->>'alliance') name,regexp_replace(lower(payload->>'alliance'),'[^[:alnum:]]','','g') normalized,count(*) members from transfer_private.portal_records where kind='players' and coalesce(payload->>'deleted','false')<>'true' and trim(coalesce(payload->>'alliance',''))<>'' group by 1,2),
   compact as (select name,normalized,count(*) members from transfer_private.profile_alliance_options group by 1,2)
   (table live except table compact) union all (table compact except table live)`);
  assert.deepEqual(diff.rows,[]);
 };
 await check();
 for(const role of ['anon','authenticated','service_role']){
  assert.equal((await db.query("select has_table_privilege($1,'transfer_private.profile_alliance_options','select') allowed",[role])).rows[0].allowed,false);
 }
 for(const statement of [
  `insert into transfer_private.portal_records values ('players','f','{"alliance":"BaDa"}')`,
  `update transfer_private.portal_records set payload=payload-'deleted' where key='d'`,
  `update transfer_private.portal_records set payload=payload||'{"alliance":"BaDa"}' where key='a'`,
  `update transfer_private.portal_records set payload=payload||'{"kills":42}'`,
  `update transfer_private.portal_records set payload='{"alliance":"   "}' where key='b'`,
  `update transfer_private.portal_records set key='g' where key='c'`,
  `update transfer_private.portal_records set kind='retired' where key='g'`,
  `update transfer_private.portal_records set payload=payload||'{"deleted":true}' where key='a'`,
  `delete from transfer_private.portal_records where key='f'`,
  `begin; delete from transfer_private.portal_records; rollback;`
 ]){await db.exec(statement);await check();}
 assert.deepEqual(await labels(),['BaDa']);
 await db.exec('truncate transfer_private.portal_records');
 await check();
 console.log('PASS: private alliance options match the original query across edits, archives, rollback and reset.');
}finally{await db.close();}

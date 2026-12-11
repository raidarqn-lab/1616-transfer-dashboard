import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema nova_evidence_private;
 create table nova_evidence_private.train_settings(id boolean primary key,cooldown_days integer,default_vip_player_key text,rotation_order jsonb);
 insert into nova_evidence_private.train_settings values(true,14,'PRIVATE_VIP','["PRIVATE_QUEUE"]');`);
 const migration=await readFile(new URL('../supabase/migrations/20261211223000_member_rule_settings.sql',import.meta.url),'utf8');
 await db.exec(migration);await db.exec(migration);
 const read=async()=>{await db.exec('set role anon');try{return (await db.query('select public.published_member_rule_settings() as settings')).rows[0].settings;}finally{await db.exec('reset role');}};
 assert.deepEqual(await read(),{cooldownDays:14});
 await db.exec('update nova_evidence_private.train_settings set cooldown_days=0');assert.deepEqual(await read(),{cooldownDays:0});
 await db.exec('update nova_evidence_private.train_settings set cooldown_days=21');assert.deepEqual(await read(),{cooldownDays:21});
 assert.equal((await db.query("select has_table_privilege('anon','nova_evidence_private.train_settings','select') as allowed")).rows[0].allowed,false);
 console.log('Member settings: current values update automatically; only cooldown is public; private table remains inaccessible.');
}finally{await db.close();}

import {testOpponentIndex} from './vs-opponent-index-postgres.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
try{
 await db.exec(`create schema transfer_private;create schema nova_evidence_private;
 create table transfer_private.portal_records(kind text,key text,payload jsonb,primary key(kind,key));`);
 const intake=await fs.readFile(new URL('../backend/member-intake.sql',import.meta.url),'utf8');
 const predicate=intake.match(/create or replace function nova_evidence_private\.is_current_nvsp\(p jsonb\)[\s\S]*?\$\$;/)[0];
 await db.exec(predicate);
 await db.exec(`insert into transfer_private.portal_records select 'players',i::text,jsonb_build_object('name','Player '||i,'server','1616','alliance',case when i<=100 then 'NvSP' else 'Other' end) from generate_series(1,12000) i;analyze transfer_private.portal_records;`);
 const query=`select key,payload from transfer_private.portal_records where kind='players' and nova_evidence_private.is_current_nvsp(payload) order by lower(payload->>'name'),key`;
 const before=(await db.query(query)).rows;
 const migration=await fs.readFile(new URL('../backend/hub-current-roster-index.sql',import.meta.url),'utf8');
 assert.equal(migration,await fs.readFile(new URL('../supabase/migrations/20261212004058_hub_current_roster_index.sql',import.meta.url),'utf8'));
 await db.exec(migration);await db.exec(migration);
 assert.deepEqual((await db.query(query)).rows,before);assert.equal(before.length,100);
 const plan=(await db.query('explain '+query)).rows.map(row=>row['QUERY PLAN']).join('\n');
 assert.match(plan,/portal_current_nvsp_name/);
 for(const [key,patch] of [['1',{alliance:'Other'}],['2',{deleted:true}],['3',{status:'deleted'}],['4',{mergedInto:'5'}],['5',{server:'1605'}],['101',{alliance:'Nova Sapphire'}],['102',{alliance:'[NvSP] Nova Sapphire'}],['103',{alliance:'nvsp'}]]){
  await db.query('update transfer_private.portal_records set payload=payload||$1::jsonb where key=$2',[patch,key]);
 }
 const keys=(await db.query(query)).rows.map(row=>row.key);assert.equal(keys.length,98);
 for(const key of ['1','2','3','4','5'])assert.ok(!keys.includes(key));
 for(const key of ['101','102','103'])assert.ok(keys.includes(key));
 await db.query(`update transfer_private.portal_records set payload=payload||'{"alliance":"NvSP"}'::jsonb where key='1'`);
 assert.equal((await db.query(query)).rows.length,99);
 console.log('Current-roster partial index: identical results, index-backed plan, aliases, departures, deleted/merged records, server moves and rejoining verified.');
 await testOpponentIndex(db);
}finally{await db.close();}

// Check the signed-in roster photo projection with its own isolated database.
await import('./leader-avatar-postgres.mjs');
await import('./roster-avr-postgres.mjs');
await import('./r3-plus-postgres.mjs');
await import('./r3-rank-postgres.mjs');

import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');const db=new PGlite();
try{
await db.exec(`create schema nova_evidence_private; create schema transfer_private;create table transfer_private.portal_records(kind text,key text,payload jsonb);
create function nova_evidence_private.matching_before_alliance_lookup(action text,args jsonb) returns jsonb language plpgsql as $$begin if args->>'staffEmail' is distinct from 'allowed' then raise exception 'Access denied';end if;return '[{"key":"p1"}]'::jsonb;end;$$;
create function public.nova_matching_store(action text,args jsonb) returns jsonb language plpgsql as $$declare result jsonb;begin return nova_evidence_private.matching_before_alliance_lookup(action,args);end;$$;
insert into transfer_private.portal_records values('players','p1','{"name":"Current","aliases":["Nickname"],"previousGameNames":[{"name":"Former"}],"previousName":"Original"}');`);
const migration=await fs.readFile(new URL('../backend/roster-directory-identities.sql',import.meta.url),'utf8');await db.exec(migration);await db.exec(migration);
const result=(await db.query(`select public.nova_matching_store('player-search','{"staffEmail":"allowed"}') value`)).rows[0].value;
assert.deepEqual(result[0].aliases,['Nickname']);assert.deepEqual(result[0].previousGameNames,[{name:'Former'}]);assert.equal(result[0].previousName,'Original');
await assert.rejects(db.query(`select public.nova_matching_store('player-search','{}')`),/Access denied/);
assert.deepEqual((await db.query(`select public.nova_matching_store('unrelated','{"staffEmail":"allowed"}') value`)).rows[0].value,[{key:'p1'}]);
console.log('PASS: aliases and past names returned only after existing authorization; unrelated routes preserved; migration idempotent.');
}finally{await db.close();}

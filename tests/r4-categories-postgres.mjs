import assert from 'node:assert/strict';import fs from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');const db=new PGlite();
try{
await db.exec(`create role anon;create role authenticated;create schema nova_evidence_private;create table nova_evidence_private.hub_staff(email text,role text,alliances jsonb,status text);insert into nova_evidence_private.hub_staff values('leader','r4','["NvSP"]','active');create function public.nova_hub_store(action text,args jsonb) returns jsonb language plpgsql as $$begin return '{}';end;$$;`);
await db.exec(await fs.readFile(new URL('../backend/r4-responsibilities.sql',import.meta.url),'utf8'));
const patch=await fs.readFile(new URL('../backend/r4-categories.sql',import.meta.url),'utf8');await db.exec(patch);await db.exec(patch);
const item={title:'Train',lead:'Officer',backup:'',cadence:'Daily',duties:'Existing notes'},call=async(items,revision=0)=>(await db.query('select nova_evidence_private.r4_responsibilities_store($1,$2) result',['hub-content-save',JSON.stringify({staffEmail:'leader',alliance:'NvSP',state:'draft',revision,items})])).rows[0].result;
const legacy=await call([item]);assert.deepEqual(legacy.board.items,[item]);
const categorized=await call([{...item,category:' Rewards '}],1);assert.deepEqual(categorized.board.items,[{...item,category:'Rewards'}]);
assert.ok((await call([{...item,category:42}],2)).error);assert.ok((await call([{...item,category:'x'.repeat(121)}],2)).error);
assert.ok((await call([{...item,category:'Stale'}],1)).error);
assert.equal((await db.query('select count(*)::int n from nova_evidence_private.r4_responsibilities_audit')).rows[0].n,2);
console.log('PASS: old boards preserved; explicit categories saved; validation, revisions and audit preserved.');
}finally{await db.close();}

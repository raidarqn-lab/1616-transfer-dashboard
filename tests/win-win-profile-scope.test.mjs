import assert from 'node:assert/strict';import fs from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');const db=new PGlite();
try{
 await db.exec(`create schema nova_evidence_private;create schema transfer_private;
 create table transfer_private.portal_records(kind text,key text,payload jsonb,primary key(kind,key));
 create table reconciliation_calls(id int generated always as identity);
 create function nova_evidence_private.is_current_nvsp(p jsonb)returns boolean language sql as $$select p->>'alliance'='NvSP' and p->>'server'='1616' and coalesce(p->>'deleted','false')<>'true' and nullif(p->>'mergedInto','')is null$$;
 create function nova_evidence_private.win_win_reconcile() returns void language sql as $$insert into public.reconciliation_calls default values$$;`);
 await db.exec(await fs.readFile(new URL('../backend/win-win-profile-scope.sql',import.meta.url),'utf8'));
 await db.exec(`create trigger win_win_profile_sync after insert or update or delete on transfer_private.portal_records for each row execute function nova_evidence_private.win_win_on_profile();`);
 const calls=async()=>(await db.query('select count(*) n from reconciliation_calls')).rows[0].n;
 await db.exec(`insert into transfer_private.portal_records select 'players','enemy-'||i,jsonb_build_object('name','Opponent '||i,'alliance','Ll0N','server','1605') from generate_series(1,97)i;`);assert.equal(await calls(),0);
 await db.exec(`update transfer_private.portal_records set payload=payload||' {"alliance":"OTHER","server":"1627"}'::jsonb;delete from transfer_private.portal_records where key='enemy-97';`);assert.equal(await calls(),0);
 await db.exec(`insert into transfer_private.portal_records values('players','member','{"alliance":"NvSP","server":"1616"}');`);assert.equal(await calls(),1);
 await db.exec(`update transfer_private.portal_records set payload=payload||'{"name":"New name"}' where key='member';`);assert.equal(await calls(),1);
 await db.exec(`update transfer_private.portal_records set payload=payload||'{"memberIntake":{"profession":"Engineer","winWinUnlocked":true}}' where key='member';`);assert.equal(await calls(),2);
 await db.exec(`update transfer_private.portal_records set payload=payload||'{"alliance":"Ll0N"}' where key='member';`);assert.equal(await calls(),3);
 await db.exec(`update transfer_private.portal_records set payload=payload||'{"alliance":"NvSP"}' where key='member';`);assert.equal(await calls(),4);
 await db.exec(`update transfer_private.portal_records set payload=payload||'{"deleted":true}' where key='member';`);assert.equal(await calls(),5);
 await db.exec(`update transfer_private.portal_records set payload=payload||'{"deleted":false}' where key='member';delete from transfer_private.portal_records where key='member';`);assert.equal(await calls(),7);
 console.log('Passed: 97 opponent inserts and unrelated edits skip reconciliation; NvSP arrivals, profession edits, exits, restores and deletes still reconcile.');
}finally{await db.close();}

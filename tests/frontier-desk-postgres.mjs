import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
try {
 await db.exec(`create schema transfer_private;
 create role anon; create role authenticated; create role service_role;
 create table transfer_private.portal_records(kind text,key text,revision bigint,payload jsonb,primary key(kind,key));
 create function public.transfer_portal_profile_state(actor_email text) returns jsonb language plpgsql as $$
 begin if actor_email<>'desk' then raise exception 'Access denied'; end if;
 return '{"role":"admin","revision":12,"adminEmail":"desk"}'; end $$;
 insert into transfer_private.portal_records select 'players',i::text,11,
 jsonb_build_object('id',i,'name','contact'||i,'general',i>44,'fieldSources','private','history','[]'::jsonb)
 from generate_series(1,24065) i;
 insert into transfer_private.portal_records values('shared','accountLinks',11,'{"data":[{"a":45,"b":46}]}'),
 ('pings','ping',11,'{"playerId":47}'),('derivedNames','45',12,'{"data":{"45":{"sourceName":"contact45","asciiName":"Alias"}}}');
 update transfer_private.portal_records set payload=payload||'{"deleted":true}' where key='48';
 analyze transfer_private.portal_records;`);
 const sql=readFileSync(new URL('../supabase/migrations/20261216023000_frontier_desk_startup.sql',import.meta.url),'utf8');
 await db.exec(sql.replace('index concurrently','index'));
 const one=async sql=>(await db.query(sql)).rows[0].r;
 const desk=await one("select public.transfer_portal_desk_state('desk',array['49']) r");
 assert.equal(Object.keys(desk.state.players).length,49);
 assert.equal(desk.state.players[49].fieldSources,'private');
 assert.equal(desk.state.players[49]._rev,11);
 assert.equal(desk.revision,12);
 assert.equal(desk.state.players[48].deleted,true);
 assert.equal(await one("select has_function_privilege('authenticated','public.transfer_portal_desk_state(text,text[])','execute') r"),false);
 await assert.rejects(one("select public.transfer_portal_desk_state('stranger') r"),/Access denied/);
 await assert.rejects(one("select public.transfer_portal_contact_page('stranger','',12) r"),/Access denied/);
 assert.deepEqual(await one("select public.transfer_portal_contact_page('desk','',11) r"),{retry:true});
 let cursor='',count=0;const seen=new Set();
 do{
   const page=await one("select public.transfer_portal_contact_page('desk','"+cursor+"',12) r");
   assert.equal(page.revision,12);
   for(const row of page.records){
     assert(!seen.has(row.key));seen.add(row.key);
     assert.equal(row.value.fieldSources,undefined);
     if(row.key==='45')assert.equal(row.alias.asciiName,'Alias');
   }
   cursor=page.next;count++;assert(count<=25);
 }while(cursor);
 assert.equal(seen.size,24065-44);
 assert.equal(count,25);
 console.log('Verified 24,065 players, active set, related contacts, redaction, grants and revision guards.');
}finally{await db.close()}

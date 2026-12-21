import assert from 'node:assert/strict';
import {fetchContacts} from '../frontier-directory.mjs';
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
 await db.exec(readFileSync(new URL('../supabase/migrations/20261216030500_frontier_legacy_contacts.sql',import.meta.url),'utf8'));
 await db.exec(`insert into transfer_private.portal_records values
   ('players','manual-profile',11,'{"name":"Manual","general":true,"lastDirectoryRefresh":"private"}');`);
 const readPage=async cursor=>(await db.query(
  "select public.transfer_portal_contact_page('desk',$1,12) r",[cursor])).rows[0].r;
 async function sequential(){
  const rows=[];
  let cursor='',count=0;
  do{
   const page=await readPage(cursor);
   assert.equal(page.revision,12);
   rows.push(...page.records);
   cursor=page.next;count++;assert(count<=25);
  }while(cursor);
  return {rows,count};
 }
 const before=await sequential();
 assert.equal(before.count,25);
 assert.equal(before.rows.length,24065-44+1);
 assert.equal(before.rows.find(r=>r.key==='45').alias.asciiName,'Alias');
 assert.equal(before.rows.at(-1).value.id,'manual-profile');
 assert(before.rows.every(r=>!('fieldSources' in r.value||'lastDirectoryRefresh' in r.value)));
 await db.exec(readFileSync(new URL('../supabase/migrations/20261221194353_frontier_directory_pages.sql',import.meta.url),'utf8'));
 const after=await sequential();
 assert.equal(after.count,7);
 assert.deepEqual(after.rows,before.rows);
 for(const role of ['anon','authenticated','service_role']){
  assert.equal(await one(`select has_function_privilege('${role}','public.transfer_portal_contact_page(text,text,bigint)','execute') r`),role==='service_role');
 }
 await assert.rejects(one("select public.transfer_portal_contact_page('stranger','',12) r"),/Access denied/);
 assert.deepEqual(await one("select public.transfer_portal_contact_page('desk','',11) r"),{retry:true});
 let reads=0;
 const result=await fetchContacts(async(_, {cursor})=>{
  const {records,...page}=await readPage(cursor);reads++;
  return {...page,players:records.map(r=>r.value)};
 },desk,()=>{},()=>true);
 assert.equal(reads,7);
 assert.deepEqual(result.contacts,after.rows.map(r=>r.value));
 // At an exact page boundary there is no extra empty request.
 const boundary=await one("select key r from transfer_private.portal_records where kind='players' order by key desc offset 4000 limit 1");
 assert.equal((await readPage(boundary)).next,null);
 console.log('Verified identical projection and order for 24,066 players in 7 vs 25 reads, both cursor clients, redaction, grants and revision guards.');
}finally{await db.close()}

import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
const migration=readFileSync(new URL('../supabase/migrations/20261221195737_application_contact_search.sql',import.meta.url),'utf8');
const value=async(sql,args=[])=>(await db.query('select '+sql+' as value',args)).rows[0].value;
const search=(term,server='')=>value('public.transfer_name_search($1,$2)',[term,server]);
const review=(raw,prior={})=>value('transfer_private.application_review_copy($1,$2)',[raw,prior]);
const save=(key,p)=>db.query("insert into transfer_private.portal_records values ('players',$1,1,$2) on conflict(kind,key) do update set payload=excluded.payload",[key,p]);
try{
 await db.exec(`
 create schema transfer_private;create role anon;create role authenticated;create role service_role;
 create table transfer_private.portal_records(kind text,key text,revision bigint,payload jsonb,primary key(kind,key));
 create table transfer_private.portal_control(singleton boolean primary key,revision bigint);
 insert into transfer_private.portal_control values(true,1);
 create table transfer_private.portal_transactions(id text primary key,actor text,events jsonb,revision bigint);
 create sequence transfer_private.player_ids start 99000001;
 create function transfer_private.number_or_null(n text) returns numeric language sql as $$select nullif(n,'')::numeric$$;
 create function public.transfer_window_state() returns jsonb language sql as $$select '{"transferWindow":5}'::jsonb$$;
 create function public.transfer_rate_limit(text,int,int) returns bool language sql as $$select $1='intake-name-search'$$;
 create table transfer_private.applications(id text primary key,code_hash text unique,payload jsonb,revision bigint default 0,created_at timestamptz default now(),edited_at timestamptz);
 `);
 // The small trigger reproduces both insertion points in the production synchronizer.
 await db.exec(process.env.INTAKE_SYNC_FIXTURE?readFileSync(process.env.INTAKE_SYNC_FIXTURE,'utf8'):`
 create function transfer_private.sync_application_player() returns trigger language plpgsql as $$
 declare found_player record;raw jsonb:=new.payload;old_raw jsonb;source_field text;target_field text;
 begin
  select key,payload into found_player from transfer_private.portal_records where key=new.id;
  if found_player.key is null then
   insert into transfer_private.portal_records values('players',new.id,1,jsonb_build_object('rawApplication',raw));
  else
   old_raw:=coalesce(found_player.payload->'rawApplication','{}'::jsonb);
   for source_field,target_field in select 'a','b' loop null;end loop;
   update transfer_private.portal_records set payload=jsonb_build_object('rawApplication',raw) where key=new.id;
  end if;return new;
 end $$;`);
 await db.exec(`create trigger application_portal_sync after insert or update on transfer_private.applications
 for each row execute function transfer_private.sync_application_player();`);
 const row={name:'Alta',server:'1652',alliance:'Gold'},p={...row,sourceUid:'840001001',contact:'hidden'};
 await save('a',p);await save('linked',{...p,name:'Applicant Only',rawApplication:{username:'Applicant Only'}});
 await save('b',{name:'Altair',server:'1653',alliance:'Blue',sourceUid:'840001002'});
 await db.exec('begin;'+migration+'commit;');await db.exec('begin;'+migration+'commit;');
 for(const role of ['anon','authenticated']){
  assert.equal(await value("has_function_privilege($1,'public.transfer_name_search(text,text)','execute')",[role]),false);
  assert.equal(await value("has_table_privilege($1,'transfer_private.intake_contacts','select')",[role]),false);
 }
 assert.equal(await value("has_function_privilege('service_role','public.transfer_name_search(text,text)','execute')"),true);
 assert.deepEqual((await search('ap')).players,[]);
 const before=await search('AL');
 assert.equal(before.players.length,2);
 assert.deepEqual(await search('Al','1652'),{ok:true,players:[row]});
 assert.deepEqual(await search('A'),{ok:false});
 assert.deepEqual((await search('A%')).players,[]);
 await save('home',{...p,name:'Home',server:'1616'});
 await save('secret',{...p,name:'Hidden840001001'});
 await save('deleted',{...p,name:'Delta',deleted:true});
 for(const q of ['Ho','Hi','De'])assert.deepEqual((await search(q)).players,[]);
 const raw={applicationId:'APP-FIXTURE-1',username:'Alta',currentServer:'1652',alliance:'Gold',discordHandle:'sun',
  transferWithGroup:'yes',expectedAdditionalPlayers:'4',groupMembers:[{name:'Altair',server:'1653',alliance:'Blue'},{name:'Max',server:'',alliance:''}]};
 const snapshot=await review(raw);
 assert.equal(snapshot.directoryMatch,p.sourceUid);assert.equal(snapshot.groupMembers[0].directoryMatch,'840001002');
 assert.equal(snapshot.groupMembers[1].directoryMatch,undefined);
 assert.equal((await review({...raw,username:'New',directoryMatch:'forged'})).directoryMatch,undefined);
 await db.query('insert into transfer_private.applications(id,payload) values($1,$2)',[raw.applicationId,raw]);
 const stored=()=>value("(select payload->'rawApplication' from transfer_private.portal_records where payload#>>'{rawApplication,applicationId}'='APP-FIXTURE-1')");
 assert.deepEqual(await stored(),snapshot);
 assert.deepEqual(await value('(select payload from transfer_private.applications)'),raw);
 await save('a',{...p,name:'Changed',rawApplication:{...raw,applicationId:'APP-LINKED'},applicationId:'APP-LINKED',status:'Pending'});
 assert.deepEqual(await search('Al'),before);
 assert.deepEqual((await search('Changed')).players,[]);
 await save('b',{name:'Nova',server:'1653',alliance:'Blue',sourceUid:'840001002'});
 await db.exec("update transfer_private.applications set revision=1,payload=payload||'{\"discordHandle\":\"moon\"}'");
 assert.equal((await stored()).groupMembers[0].directoryMatch,'840001002');
 assert.equal((await stored()).discordHandle,'moon');
 assert.equal((await review({...raw,currentServer:'1654'},snapshot)).directoryMatch,undefined);
 await save('c',{...p,sourceUid:'840001003'});
 assert.equal((await review(raw)).directoryMatch,undefined);
 await save('c',{...p,sourceUid:'840001003',alliance:'Blue'});
 assert.equal((await review(raw)).directoryMatch,p.sourceUid);
 assert.equal((await review({...raw,alliance:''})).directoryMatch,undefined);
 await save('c',{...p,deleted:true});await db.exec("delete from transfer_private.portal_records where key='a'");
 assert.deepEqual((await search('Al')).players,[]);
 const start=performance.now();
 await db.exec(`insert into transfer_private.portal_records select 'players','bulk'||i,1,
 jsonb_build_object('sourceUid',(900000000+i)::text,'server','1700','name','North'||i,'alliance','Snow') from generate_series(1,25000) i;
 analyze transfer_private.intake_contacts;`);
 const first=performance.now();assert.equal((await search('North')).players.length,6);
 const next=performance.now();assert.equal((await search('North24999')).players.length,1);
 console.log('25k writes, broad search, exact search (ms)',[first-start,next-first,performance.now()-next].map(Math.round));
 if(process.env.INTAKE_WORKFLOW)await (await import(process.env.INTAKE_WORKFLOW)).run(db);
 console.log('Contact eligibility, private resolution, independent receipts, edits, duplicate names and removals passed.');
}finally{await db.close()}

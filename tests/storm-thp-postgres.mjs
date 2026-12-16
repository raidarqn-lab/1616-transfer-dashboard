import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
try {
 await db.exec(`
 create role anon;create role authenticated;
 create schema cron;create function cron.schedule(text,text,text) returns int language sql as 'select 1';
 create schema nova_evidence_private;create schema transfer_private;
 create table nova_evidence_private.data_inbox(id uuid primary key default gen_random_uuid(),state text default 'pending',
  alliance text default 'NvSP',key_id uuid default gen_random_uuid(),source text default 'NOVA Tracker test',
  kind text,payload jsonb,payload_hash text,uploaded_at timestamptz default now());
 create table transfer_private.portal_control(singleton boolean,admin_email text,revision bigint);
 insert into transfer_private.portal_control values(true,'admin@example.invalid',1);
 create table transfer_private.portal_records(kind text,key text,payload jsonb);
 create function nova_evidence_private.is_current_nvsp(jsonb) returns boolean language sql as $$select $1->>'alliance'='NvSP'$$;
 create function public.transfer_portal_commit(text,bigint,text,jsonb) returns jsonb language plpgsql as $$
 begin
  update transfer_private.portal_records p set payload=x->'value' from jsonb_array_elements($4) x where p.key=x->>'key';
  return jsonb_build_object('revision',$2+1,'events',$4);
 end $$;
 insert into transfer_private.portal_records
  select 'players',n::text,jsonb_build_object('server','1616','alliance','NvSP','sourceUid',n::text,'power',10,'gamePower',400000000)
  from generate_series(1,210)n;
 insert into transfer_private.portal_records select 'players','duplicate',payload from transfer_private.portal_records where key='201';
 update transfer_private.portal_records set payload=payload||jsonb_build_object('fieldSources',jsonb_build_object('power',jsonb_build_object('observedAt',now()))) where key='202';
 `);
 const now=Date.now(),stamp=new Date(now-30000).toISOString();
 const row=i=>({uid:String(i),hero_power:121000000+i,observed_at:stamp,power:400000000,army_power:50000000});
 const feed=async(records,mode='desert_lineup',state='pending')=>{
  const data={records,mode,exported_at:stamp,context:{alliance:{alliance_abbr:'NvSP'},week_start:stamp.slice(0,10)}};
  await db.query('insert into nova_evidence_private.data_inbox(kind,payload,state) values($1,$2,$3)',[mode,JSON.stringify(data),state]);
 };
 await feed([...Array.from({length:203},(_,i)=>row(i+1)),{...row(204),hero_power:400000000},{...row(205),hero_power:50000000},
  {...row(206),hero_power:0},{...row(207),observed_at:'bad'},row(208),{...row(208),hero_power:1}]);
 await feed([row(209)],'canyon_lineup','dismissed');
 await feed([{...row(210),observed_at:null}],'canyon_battle_preparation');
 const sql=await readFile(new URL('../supabase/migrations/20261216041500_storm_current_thp.sql',import.meta.url),'utf8');
 await db.exec(sql);
 const scalar=async q=>(await db.query('select '+q)).rows[0];
 assert.deepEqual(await scalar("count(*) as total from transfer_private.portal_records where payload ? 'heroPowerRaw'"),{total:202});
 assert.deepEqual(await scalar("payload->'power' hp, payload->'gamePower' gp from transfer_private.portal_records where key='203'"),{hp:121.000203,gp:400000000});
 assert.deepEqual(await scalar('nova_evidence_private.process_storm_thp() n'),{n:0});
 await feed([{...row(203),hero_power:111000000,observed_at:new Date(now-15000).toISOString()}],'canyon_lineup');
 assert.deepEqual(await scalar('nova_evidence_private.process_storm_thp() n'),{n:1});
 assert.deepEqual(await scalar("payload->'heroPowerRaw' hp from transfer_private.portal_records where key='203'"),{hp:111000000});
 await db.exec(sql);
 console.log('PASS Storm power beyond 200, conflicts, freshness, protected records, provenance and replay');
} finally {await db.close();}

import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {rotationQueue} from '../train-rotation.mjs';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
const read=name=>readFile(new URL('../supabase/migrations/'+name+'.sql',import.meta.url),'utf8');
const table=(await read('20261231191500_sapphire_eligibility')).split('create index')[0];
const source=await read('20270101013000_eligibility_trains');
try{
 await db.exec(`create schema nova_evidence_private;create schema transfer_private;
 create role anon;create role authenticated;create role service_role;
 set search_path=nova_evidence_private,public;
 create table transfer_private.portal_records(kind text,key text,payload jsonb);
 create table published_scores(id serial,server text default '1616',alliance text default 'NvSP',metric text default 'vs',period_type text default 'day',player_key text,period_start date,score numeric,published_at timestamptz default '2027-01-04',batch_id int default 1);
 create table batches(id int,state text,notes jsonb);
 create table duel_week_strategy(week date,mode text,limits jsonb);
 create table donation_excuses(week date,player_key text,protected boolean);
 create table vs_train_protection(player_key text,game_day date,protected boolean);
 create table train_weeks(week date,published jsonb);
 create table train_settings(id boolean,rotation_order jsonb,rotation_start date,leadership_overrides jsonb);
 create table rides(row_data jsonb);
 create function is_current_nvsp(jsonb) returns boolean language sql as $$select true$$;
 create function eligibility_leader(text) returns boolean language sql as $$select true$$;
 create function has_r3_plus(text,text) returns boolean language sql as $$select false$$;
 create function score_in_service(text,date,text,numeric) returns boolean language sql as $$select true$$;
 create function train_combined_history(date) returns setof jsonb language sql as $$select row_data from nova_evidence_private.rides$$;
 create function train_hold_over(date) returns jsonb language sql as $$select '[]'::jsonb$$;
 create function public.nova_train_store(action text,args jsonb) returns jsonb language plpgsql as $$
 declare leaders jsonb;actor text;can_edit boolean:=true;today date:='2027-01-04';w date:=today;
 begin if action='train-load' then return jsonb_build_object('holdOver',nova_evidence_private.train_hold_over(least(today,w+6)));end if;return args;end $$;
 insert into batches values(1,'approved','{}');
 insert into transfer_private.portal_records select 'players',name,jsonb_build_object('sourceUid',name,'name',name,'allianceRank','R3') from unnest(array['a','b','c','d']) t(name);
 insert into train_settings values(true,'["a","b","c","d"]','2026-12-07','{}');
 insert into duel_week_strategy select w,'conserve',jsonb_build_object('conserve',(select jsonb_agg(jsonb_build_object('min',7200000,'max',case when n<4 then 30000000 end)) from generate_series(0,5) n)) from (values(date '2026-12-28'),(date '2027-01-04')) x(w);
 insert into published_scores(player_key,period_start,score) values('a','2026-12-28',83242093),('a','2026-12-29',7200000),('b','2026-12-29',0),('a','2026-12-30',30000001),('c','2026-12-31',30000000),('c','2027-01-01',80000000),('d','2026-12-21',0);
 insert into published_scores(player_key,period_start,score,metric,period_type,published_at) values
 ('c','2026-12-28',34999,'donations','week','2027-01-04 02:01Z'),('d','2026-12-28',0,'donations','week','2026-12-31');
 `+table+'commit;');
 await db.exec(source);await db.exec(source);
 await (await import('./member-incident-check.mjs')).checkMemberIncident(db,read);
 const readOne=async sql=>(await db.query('select '+sql+' as data')).rows[0].data;
 const bans=date=>readOne("train_restrictions('"+date+"')");
 const view=async(date,k='a')=>(await db.query("select * from eligibility_trains($1,$2)",[k,date])).rows;
 assert.equal((await bans('2026-12-28')).rotationPenalties.length,0);
 assert.equal((await bans('2027-01-03')).rotationPenalties.length,3);
 const result=await bans('2027-01-04');
 assert.equal(result.rotationPenalties.length,4);
 assert.equal(result.awardBans.length,3);
 assert.deepEqual(result.awardBans.map(b=>[b.start,b.end]),Array(3).fill(['2027-01-04','2027-01-18']));
 assert.equal(result.awardBans[0].incidents.length,2);
 const queue=history=>rotationQueue({players:['a','b','c','d'].map(key=>({key,name:key})),history,asOf:'2027-01-05',rotationPenalties:[...result.rotationPenalties,result.rotationPenalties[0]]});
 const order=queue([]);
 assert.deepEqual(order.map(x=>x.key),['d','b','a','c']);
 assert.ok(order.every(x=>!x.pendingSkips));
 for(const key of ['a','b','c']){
  const entry=(await view('2027-01-05',key)).find(x=>x.category==='rotation');
  assert.equal(entry.queue_position,order.findIndex(x=>x.key===key)+1);
 }
 assert.equal((await view('2027-01-18')).some(x=>x.category==='awards'),false);
 await db.exec("insert into donation_excuses values('2026-12-28','c',true)");
 assert.equal((await view('2027-01-05','c')).length,0);
 await db.exec("update donation_excuses set protected=false");
 assert.equal((await view('2027-01-05','c')).length,2);
 const rides=[{playerKey:'a',date:'2027-01-02',slot:2,status:'completed'}];
 await db.query('insert into rides values ($1)',[JSON.stringify(rides[0])]);
 assert.equal(queue(rides).find(x=>x.key==='a').holdOver,undefined);
 assert.equal((await view('2027-01-05')).some(x=>x.category==='rotation'),false);
 await db.exec("insert into vs_train_protection values('a','2026-12-28',true);insert into published_scores(player_key,period_start,score) values ('a','2026-12-30',8000000),('b','2027-01-04',0);update published_scores set published_at='2027-01-05 03:00Z' where period_start='2027-01-04'");
 assert.equal((await view('2027-01-05')).length,0);
 assert.equal((await view('2027-01-19','b')).find(x=>x.category==='awards').eligible_on.toISOString().slice(0,10),'2027-01-25');
 const load=await readOne("public.nova_train_store('train-load','{}')");
 assert.ok(Array.isArray(load.awardBans)&&Array.isArray(load.rotationPenalties));
 await db.exec(`insert into train_weeks values('2099-01-05','{"rows":[{"day":1,"slot":1,"playerKey":"b"}]}');
 insert into eligibility(player_key,source_uid,category,reason,award,recorded_by,eligible_on)
 values ('b','b','awards','leadership','all','Officer','2099-02-01')`);
 await db.exec("update train_weeks set published=published||'{\"revision\":2}'::jsonb");
 for(const change of ['{"day":2,"slot":1,"playerKey":"b"}','{"day":1,"slot":1,"playerKey":"c","giftPlayerKey":"b"}'])
  await assert.rejects(db.query("update train_weeks set published=jsonb_build_object('rows',jsonb_build_array($1::jsonb))",[change]),/Awards Train restriction/);
 await db.exec(`update train_weeks set published='{"rows":[{"day":1,"slot":2,"playerKey":"b"}]}'`);
 await (await import("./train-accountability-check.mjs")).checkAccountability(db,read);
 console.log('Train eligibility, calendar, corrections, queue replay and scheduler projection passed');
} catch(e){console.error(e.message,e.where,e.detail,e.position,e.stack?.split('\n').slice(0,3));process.exitCode=1} finally{await db.close()}

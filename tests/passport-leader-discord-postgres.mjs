import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
try{
 const sql=await readFile(new URL('../supabase/migrations/20261214043830_passport_leader_discord.sql',import.meta.url),'utf8');
 await db.exec(`
 create role anon;create role authenticated;create role service_role;
 create schema nova_evidence_private;create schema transfer_private;create schema cron;create schema net;
 create function cron.schedule(text,text,text) returns int language sql as $$select 1$$;
 create function net.http_post(url text,body jsonb,timeout_milliseconds int) returns int language sql as $$select 1$$;
 create table transfer_private.portal_records(kind text,key text,payload jsonb);
 insert into transfer_private.portal_records values ('players','a','{"alliance":"NvSP"}'),('players','b','{}');
 create table nova_evidence_private.hub_audit(actor_email text,action text,subject text,detail jsonb);
 create table nova_evidence_private.dig_config(client_id text);
 insert into nova_evidence_private.dig_config values('1581889073814044714');
 create table nova_evidence_private.dig_subscriptions(player_key text primary key,discord_id text unique,wanted boolean,pending boolean,nonce uuid,expires_at timestamptz);
 create table nova_evidence_private.passport_discord(player_key text primary key,username text);
 insert into nova_evidence_private.passport_discord values('a','nova.sage');
 create function nova_evidence_private.dig_status(text) returns jsonb language sql as $$select '{}'::jsonb$$;
 create function nova_evidence_private.is_current_nvsp(p jsonb) returns boolean language sql as $$select coalesce(p->>'alliance'='NvSP',false)$$;
 create function nova_evidence_private.can_edit_passport(actor text,p jsonb) returns boolean language sql as $$select actor='leader' and nova_evidence_private.is_current_nvsp(p)$$;
 create function nova_evidence_private.member_intake_action(action text,args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
 declare player text:=args->>'playerKey';actor text:=args->>'staffEmail';p jsonb;
 begin
 select payload into p from transfer_private.portal_records where kind='players' and key=player;
 if action='hub-passport-save' then
  if not nova_evidence_private.can_edit_passport(actor,p) then return '{"error":"access_denied"}';end if;
 end if;
 return '{}'::jsonb;
 end $$;
 `);
 await db.exec(sql);
 const query=async(sql,...params)=>(await db.query(sql,params)).rows[0].result;
 const call=(discordAction='read',version,staffEmail='leader',playerKey='a')=>query("select nova_evidence_private.member_intake_action('hub-passport-save',$1) as result",
  JSON.stringify({playerKey,staffEmail,data:{discordAction,version}}));
 const read=async()=>(await call()).discordProfile;
 const api=(op,args)=>query('select public.sapphire_dig_alert($1,$2) as result',op,JSON.stringify(args));
 assert.equal((await call('read',undefined,'other')).error,'access_denied');
 assert.equal((await call('read',undefined,'leader','b')).error,'access_denied');
 const before=await read();assert.equal(before.username,'nova.sage');
 const asked=(await call('enable',before.version)).discordProfile;
 assert(asked.requested&&!asked.verified);
 assert.equal((await call('disable',before.version)).error,'record_changed');
 assert.equal(await query('select count(*)::int as result from nova_evidence_private.dig_subscriptions'),0);
 const author='123456789123456789',source='123456789123456781',posted='123456789123456782';
 await db.exec("insert into nova_evidence_private.dig_subscriptions values('a','123456789123456789',true,false)");
 const active=await read();assert(active.verified&&active.requested);
 assert.equal((await api('reserve',{source,author:posted})).ok,false);
 const {claim}=await api('reserve',{source,author});assert(claim);
 assert.equal((await api('reserve',{source,author})).claim,null);
 assert.equal((await read()).total,0);
 assert((await api('sent',{source,posted,claim})).ok);
 const profile=await read();
 assert.equal(profile.total,1);assert.equal(profile.recent[0].posted,posted);
 assert(!JSON.stringify(profile).includes(author));
 const off=(await call('disable',profile.version)).discordProfile;
 assert(!off.requested&&off.pending);
 assert.equal((await api('reserve',{source:posted,author})).ok,false);
 await db.exec("delete from nova_evidence_private.dig_subscriptions");
 const on=(await call('enable',off.version)).discordProfile;
 assert(on.requested&&on.pending&&on.verified);
 assert.equal(await query('select count(*)::int as result from nova_evidence_private.hub_audit'),3);
 await db.exec("update transfer_private.portal_records set payload='{}' where key='a'");
 assert.equal(await query('select count(*)::int as result from nova_evidence_private.dig_preferences'),0);
 assert.equal((await call()).error,'access_denied');
 assert.equal(await query("select has_function_privilege('anon','public.sapphire_dig_alert(text,jsonb)','execute') as result"),false);
 console.log('Leadership access, requests, stale edits, verified toggles, audit, successful alerts, deduplication and departures passed');
}finally{await db.close();}

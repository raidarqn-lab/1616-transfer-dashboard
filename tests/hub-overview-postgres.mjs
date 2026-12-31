import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
try{
 await db.exec(`
 create role anon;create role authenticated;create role service_role;
 create schema nova_evidence_private;create schema transfer_private;
 create table nova_evidence_private.hub_staff(email text,status text,role text,alliances jsonb,accounts_manage boolean);
 insert into nova_evidence_private.hub_staff values('master','active','master','[]',true),
 ('r4','active','r4','["NvSP"]',false),('other','active','r4','["WaE"]',false),
 ('viewer','active','r4','["NvSP"]',false),('former','revoked','master','[]',true);
 create table transfer_private.portal_records(kind text,key text,payload jsonb);
 insert into transfer_private.portal_records values('players','p','{"name":"Sky","alliance":"NvSP"}'),('players','q','{"name":"Other","alliance":"WaE"}');
 create function nova_evidence_private.is_current_nvsp(jsonb) returns boolean language sql as $$select $1->>'alliance'='NvSP'$$;
 create function nova_evidence_private.avr_leader(text) returns boolean language sql as $$select $1 in ('master','r4')$$;
 create function nova_evidence_private.hub_reviewer(text) returns boolean language sql as $$select $1='r4'$$;
 create table nova_evidence_private.member_absences(player_key text,start_date date,end_date date,cancelled boolean,reason text);
 set timezone='Etc/GMT+2';
 insert into nova_evidence_private.member_absences values('p',current_date-2,current_date,false,'private'),
 ('p',current_date+13,current_date+20,false,'private'),('p',current_date+14,current_date+15,false,'private'),
 ('p',current_date,current_date,true,'private'),('q',current_date,current_date,false,'private');
 create table nova_evidence_private.player_hr(id uuid default gen_random_uuid(),player_key text,category text,details text,status text,
   created_at timestamptz,event_date date,follow_up date);
 insert into nova_evidence_private.player_hr(player_key,category,details,status,created_at) values
 ('p','Conduct','secret','Open',now()-interval '90 days'),('p','Conduct','secret','Resolved',now()),
 ('p','Conduct','secret','Resolved',now()-interval '28 days'),('q','Conduct','secret','Open',now()),('p','General','secret','Open',now());
 create table nova_evidence_private.family_accounts(id text,display text,username text,ign text,state text,alliance text,joined_at timestamptz,revision int,quit_game boolean);
 insert into nova_evidence_private.family_accounts(id,state,joined_at,quit_game) values('a','pending',now(),false),('b','unmatched',now(),false),
 ('c','pending',now(),true),('d','left',now(),false),('e','unmatched',now()-interval '8 days',false);
 create function public.nova_bounty_store(action text,args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
 begin
 if action='profile' and args->>'profileOperation'='player-tags' then return '{"tags":true}';end if;
 return '{"original":true}';end $$;
 revoke execute on function public.nova_bounty_store(text,jsonb) from public,anon,authenticated;
 grant execute on function public.nova_bounty_store(text,jsonb) to service_role;
 `);
 const sql=await fs.readFile(new URL('../supabase/migrations/20261219182153_alliance_overview.sql',import.meta.url),'utf8');
 await db.exec(sql);await db.exec(sql);
 const read=async(staffEmail,profileOperation)=> (await db.query("select public.nova_bounty_store('profile',$1) result",
  [JSON.stringify({staffEmail,profileOperation})])).rows[0].result;
 for(const name of ['other','former',null])for(const id of ['absences','conduct','discord'])
  assert.deepEqual(await read(name,'overview-'+id),{allowed:false});
 assert.equal((await read('r4','overview-discord')).allowed,false);
 assert.equal((await read('master','overview-discord')).accounts.length,2);
 for(const name of ['master','viewer'])assert.equal((await read(name,'overview-conduct')).allowed,false);
 const absences=await read('r4','overview-absences'),conduct=await read('r4','overview-conduct');
 assert.equal(absences.rows.length,2);assert.deepEqual(conduct.rows.map(r=>r.status),['Open','Resolved']);
 assert.doesNotMatch(JSON.stringify([absences,conduct]),/secret|Other|private|reason|details/);
 assert.deepEqual(await read('r4','player-tags'),{tags:true});
 assert.deepEqual(await read('r4','other'),{original:true});
 for(const role of ['anon','authenticated','service_role']){
  const privileges=(await db.query("select has_function_privilege($1,'nova_evidence_private.alliance_overview(jsonb)','EXECUTE') allowed",[role])).rows[0];
  assert.equal(privileges.allowed,false);
 }
 await (await import("./recent-chat-bans-postgres.mjs")).checkRecentBans(db,read);
 console.log('Private overview projections and dispatch passed.');
}finally{await db.close();}

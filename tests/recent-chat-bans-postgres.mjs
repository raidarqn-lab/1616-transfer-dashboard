import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
export async function checkRecentBans(db,read){
 await db.exec(`
 create schema nova_scout_private;
 create table nova_evidence_private.lw_field_legend(singleton boolean,payload jsonb,updated_at timestamptz);
 insert into nova_evidence_private.lw_field_legend values(true,'{"fields":[{"path":"get.user.info.multi.uids[].chatBanTime"}]}',now());
 create table nova_scout_private.devices(id bigint primary key,enabled boolean);
 create table nova_scout_private.stats_publishers(device_id bigint primary key,enabled boolean);
 insert into nova_scout_private.devices values(1,true),(2,false),(3,true);
 insert into nova_scout_private.stats_publishers values(1,true),(2,true),(3,false);
 create table nova_scout_private.chat_deadlines(uid text primary key,server integer,observed_at timestamptz,ends_at timestamptz,device_id bigint);
 create table nova_scout_private.chat_reports(uid text,server integer,first_seen_at timestamptz,last_seen_at timestamptz,ends_at timestamptz,cleared_at timestamptz,revised_at timestamptz,device_id bigint);
 create index portal_player_uid on transfer_private.portal_records((payload->>'sourceUid')) where kind='players';
 insert into nova_evidence_private.hub_staff values('admin','active','alliance_admin','["NvSP"]',false);
 `);
 const migration=await fs.readFile(new URL('../supabase/migrations/20261231220000_recent_chat_bans.sql',import.meta.url),'utf8');
 const activeOnly=await fs.readFile(new URL('../supabase/migrations/20261231220500_active_chat_only.sql',import.meta.url),'utf8');
 await db.exec(migration);await db.exec(migration);await db.exec(activeOnly);await db.exec(activeOnly);
 const get=(actor='r4')=>read(actor,'overview-chat-bans');
 assert.deepEqual((await get()).rows,[]);
 await db.exec(`
 insert into transfer_private.portal_records select 'players','item'||i,
 jsonb_build_object('name','Twin','sourceUid',(100000+i)::text,'server',case when i=2 then '788' else '1616' end,
 'alliance',case when i=2 then null else 'ABC' end,'notes','private') from generate_series(1,10) i;
 insert into nova_scout_private.chat_deadlines
 select (100000+i)::text,case when i in(2,7) then 788 else 1616 end,now()-interval '1 hour',
 case when i in(3,4,5) then null else now()+i*interval '1 hour' end,
 case when i=6 then 2 when i=8 then 3 else 1 end from generate_series(1,10) i;
 insert into nova_scout_private.chat_reports values
 ('100003',1616,now()-interval '9 days',now()-interval '8 days',now()-interval '3 days',null,null,1),
 ('100004',1616,now()-interval '2 days',now()-interval '2 days',now()+interval '1 year',now()-interval '5 hours',null,1),
 ('100005',1616,now()-interval '9 days',now()-interval '9 days',now()-interval '8 days',null,null,1);
 insert into transfer_private.portal_records select 'players','duplicate',payload from transfer_private.portal_records where key='item9';
 update transfer_private.portal_records set payload=payload||'{"deleted":true}' where key='item10';
 `);
 const finishChatChecks=await (await import('./chat-intelligence-postgres.mjs')).checkChatIntelligence(db);
 for(const actor of ['master','admin','r4']){
  const data=await get(actor);
  assert.equal(data.allowed,true);assert(Date.parse(data.asOf));
  assert.deepEqual(data.rows.map(r=>r.key),['item1','item2']);
  assert.equal(data.rows[1].server,'788');assert(!data.rows[1].alliance);assert(!JSON.stringify(data).includes('clearedAt'));
  assert.doesNotMatch(JSON.stringify(data),/sourceUid|private|device_id|reason/);
 }
 for(const actor of ['former','other',null])assert.deepEqual(await get(actor),{allowed:false});
 for(const role of ['anon','authenticated','service_role'])
  assert.equal((await db.query("select has_function_privilege($1,'nova_evidence_private.recent_chat_bans(text)','EXECUTE') allowed",[role])).rows[0].allowed,false);
 await db.exec(`update nova_scout_private.chat_deadlines set ends_at=now()-interval '5 seconds' where uid='100001';
 insert into nova_scout_private.chat_reports select uid,server,observed_at,observed_at,ends_at,null,null,1 from nova_scout_private.chat_deadlines where uid='100001';`);
 assert.deepEqual((await get()).rows.map(r=>r.key),['item2']);
 await db.exec(`
 insert into transfer_private.portal_records select 'players','many'||i,
 jsonb_build_object('name','Sample','sourceUid',(200000+i)::text,'server','1616') from generate_series(1,100) i;
 insert into nova_scout_private.chat_deadlines select (200000+i)::text,1616,now()-interval '2 minutes',now()+i*interval '1 minute',1 from generate_series(1,100) i;`);
 const busy=await get();
 assert.equal(busy.rows.length,20);
 assert.equal(busy.rows[0].key,'many1');
 assert.equal(busy.rows[19].key,'many20');
 await finishChatChecks();
 assert.deepEqual((await get()).rows,[]);
 assert.deepEqual(await read('r4','player-tags'),{tags:true});
}

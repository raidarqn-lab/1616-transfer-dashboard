import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
try {
 await db.exec(`create role anon;create role authenticated;create schema nova_evidence_private;create schema transfer_private;
 create table transfer_private.portal_control(singleton boolean primary key,revision bigint,admin_email text);
 insert into transfer_private.portal_control values(true,1,'owner@test.invalid');
 create table transfer_private.portal_records(kind text,key text,revision bigint,payload jsonb,primary key(kind,key));
 create table nova_evidence_private.member_links(player_key text primary key);
 create function public.transfer_portal_commit(actor_email text,expected_revision bigint,transaction_id text,changes jsonb) returns jsonb language plpgsql as $$declare e jsonb;begin
 if (select revision from transfer_private.portal_control where singleton)<>expected_revision then return '{"retry":true}';end if;
 for e in select value from jsonb_array_elements(changes) loop update transfer_private.portal_records set payload=e->'value',revision=expected_revision+1 where kind=e->>'kind' and key=e->>'key';end loop;
 update transfer_private.portal_control set revision=expected_revision+1;return jsonb_build_object('events',changes);end;$$;`);
 const ids=['1051991188001613','1121515354001613','1140472412001606','1162555099001602','1164146346001602','1195442954001618','1266631121001629','1319840367001613','1410636706001613','1474212522001613'];
 const originals=new Map();
 for(const [i,id] of ids.entries()){
  const current={id,sourceUid:id,name:'Current '+i,server:'1616',alliance:'NvSP',allianceRank:'R4',avatarUrl:'current.jpg',memberIntake:{profession:{type:'engineer'}},aliases:['Current nickname'],history:[{text:'Current history'}],power:200,assignments:['Train'],previousGameNames:[]};
  const old={id:'legacy'+i,sourceUid:id,name:'Old '+i,server:'1616',alliance:'Other',allianceRank:'R1',avatarUrl:'old.jpg',aliases:['Old nickname'],history:[{text:'Old history'}],power:100,language:'German',transferHistory:[{season:4}],customData:{preserve:'all data'}};
  originals.set(id,{current,old});
  await db.query("insert into transfer_private.portal_records values('players',$1,1,$2),('players',$3,1,$4)",[id,current,old.id,old]);
  await db.query('insert into nova_evidence_private.member_links values($1)',[id]);
 }
 const sql=await fs.readFile(new URL('../supabase/migrations/20261211063838_consolidate_nvsp_duplicate_players.sql',import.meta.url),'utf8');
 assert.equal(sql,await fs.readFile(new URL('../backend/consolidate-nvsp-duplicates.sql',import.meta.url),'utf8'));
 // A newly linked legacy account must abort the entire batch, including earlier pairs.
 await db.exec("insert into nova_evidence_private.member_links values('legacy9')");
 await assert.rejects(db.exec(sql),/now has linked records/);await db.exec('rollback');
 assert.equal((await db.query("select count(*) n from transfer_private.portal_records where payload->>'deleted'='true'")).rows[0].n,0);
 await db.exec("delete from nova_evidence_private.member_links where player_key='legacy9'");
 await db.exec(sql);
 for(const [id,{current,old}] of originals){
  const next=(await db.query("select payload from transfer_private.portal_records where kind='players' and key=$1",[id])).rows[0].payload;
  for(const f of ['id','sourceUid','name','server','alliance','allianceRank','avatarUrl','memberIntake','power','assignments'])assert.deepEqual(next[f],current[f],f);
  assert.ok(next.history.some(h=>h.text==='Old history'));assert.ok(next.history.some(h=>h.text==='Current history'));
  assert.deepEqual(next.aliases,['Current nickname','Old nickname']);assert.equal(next.language,'German');
  assert.deepEqual(next.transferHistory,old.transferHistory);assert.ok(next.previousGameNames.some(n=>n.name===old.name));
  const merged=(await db.query("select payload from transfer_private.portal_records where key=$1",[old.id])).rows[0].payload;
  assert.equal(merged.deleted,true);assert.equal(merged.mergedInto,id);assert.deepEqual(merged.customData,old.customData);
  const backup=(await db.query('select source_before,target_before from nova_evidence_private.nvsp_duplicate_consolidations where source_key=$1',[old.id])).rows[0];
  assert.deepEqual(backup.source_before,old);assert.deepEqual(backup.target_before,current);
 }
 assert.equal((await db.query("select count(*) n from transfer_private.portal_records where coalesce(payload->>'deleted','false')<>'true'")).rows[0].n,10);
 assert.equal((await db.query('select count(*) n from nova_evidence_private.member_links')).rows[0].n,10);
 const before=await db.query('select * from transfer_private.portal_records order by key');await db.exec(sql);
 assert.deepEqual(await db.query('select * from transfer_private.portal_records order by key'),before,'Replay is a no-op');
 for(const role of ['anon','authenticated'])assert.equal((await db.query("select has_table_privilege($1,'nova_evidence_private.nvsp_duplicate_consolidations','select') allowed",[role])).rows[0].allowed,false);
 const uid='1771476353001613';
 const live={id:'existing-member',sourceUid:uid,name:'LittleHaraldini',server:'1616',alliance:'1BP',isAlt:true,altOwnerName:'Owner',history:[{text:'Transfer history'}],aliases:[]};
 const earlier={id:uid,sourceUid:uid,name:'LittleHarry',server:'1614',alliance:'1BP',history:[{text:'Earlier history'}]};
 await db.query("insert into transfer_private.portal_records values('players',$1,1,$2),('players',$3,1,$4),('shared','accountLinks',1,$5),('derivedNames','13',1,$6)",[live.id,live,uid,earlier,{data:[{a:live.id,b:'owner'}]},{data:{[uid]:{sourceUid:uid,sourceName:'LittleHarry'}}}]);
 const finalSql=await fs.readFile(new URL('../backend/consolidate-nvsp-final-duplicate.sql',import.meta.url),'utf8');
 const finalMigration=await fs.readFile(new URL('../supabase/migrations/20261211064603_finish_nvsp_roster_identity_repair.sql',import.meta.url),'utf8');
 assert.ok(finalMigration.endsWith(finalSql.slice(finalSql.indexOf('begin;')+7)));
 await db.exec(finalSql);await db.exec(finalSql);
 const finalRecord=(await db.query("select payload from transfer_private.portal_records where key=$1",[live.id])).rows[0].payload;
 assert.equal(finalRecord.alliance,'NvSP');assert.equal(finalRecord.isAlt,true);assert.equal(finalRecord.altOwnerName,'Owner');
 assert.ok(finalRecord.history.some(h=>h.text==='Earlier history'));assert.ok(finalRecord.previousGameNames.some(h=>h.name==='LittleHarry'));
 assert.equal((await db.query("select payload->>'mergedInto' target from transfer_private.portal_records where key=$1",[uid])).rows[0].target,live.id);
 assert.deepEqual((await db.query("select payload from transfer_private.portal_records where kind='shared' and key='accountLinks'")).rows[0].payload,{data:[{a:live.id,b:'owner'}]});
 console.log('PASS: eleven duplicate pairs consolidated; current profiles and account links preserved; historical names, aliases and history combined; complete reversible backups; linked-record guard and atomic rollback; idempotent replay; private backups.');
} finally {await db.close();}

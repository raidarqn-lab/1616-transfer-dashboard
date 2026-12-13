import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {prepareSql,normalizeSnapshot} from '../backend/refresh-1616.mjs';
const read=f=>readFileSync(new URL('../backend/'+f,import.meta.url),'utf8');
export async function checkRefresh(db){
 const sync=read('../supabase/migrations/20261210233050_passport_shared_player_stats.sql');
 await db.exec(`create table nova_evidence_private.member_intake_history(player_key text,revision bigint,actor text,data jsonb);
 ${sync.slice(sync.indexOf('create or replace function nova_evidence_private.shared_passport_stats'),sync.indexOf('-- Extend the deployed validator'))}`);
 const now=Math.floor(Date.now()/1000)-20;
 const player=(uid,name)=>({uid,name,warzone:1616,alliance:'WaE',snapshotStatus:'present',lastConfirmedAt:{seconds:now},level:35,kills:10});
 const rows=[player('101','Updated'),player('102',"O'Brian"),player('103','Transfer'),player('104','Old'),player('105','New')];
 const links={'103':'303'};
 assert.throws(()=>normalizeSnapshot([rows[0],rows[0]]));
 assert.throws(()=>normalizeSnapshot([{...rows[0],warzone:1607}]));
 assert.throws(()=>normalizeSnapshot([rows[0]],{},0));
 const filtered=normalizeSnapshot([{...rows[0],heroPower:500,gamePower:500,thpSeenAt:new Date().toISOString(),thpIsLegacy:false,thpBoardServer:1616,avatarUrl:'https://wrong.test/new'}])[0];
 assert.equal(filtered.heroPower,undefined);assert.equal(filtered.avatarUrl,undefined);
 await db.exec(`
 create table transfer_private.portal_transactions(id text);
 create table nova_evidence_private.published_scores(player_key text,score int);
 create table nova_evidence_private.other_links(player_key text);
 insert into nova_evidence_private.published_scores values('101',135);
 insert into transfer_private.portal_records values
 ('players','101',1,'{"id":101,"name":"Legacy","sourceUid":"101","source":"LWServers directory import","server":"1607","history":[{"text":"old"}]}'),
 ('players','301',1,'{"id":301,"name":"Current","alliance":"NvSP","allianceRank":"R3","sourceUid":"101","server":"1616","history":[{"text":"kept"}],"memberIntake":{"test":1}}'),
 ('players','103',1,'{"id":103,"name":"Transfer","sourceUid":"103","source":"LWServers directory import","server":"1620"}'),
 ('players','303',1,'{"id":303,"name":"Transfer","server":"1616","transferHistory":[{"fromServer":"1620","toServer":"1616"}]}'),
 ('players','104',1,'{"id":104,"name":"Recent","sourceUid":"104","alliance":"New","kills":30,"updatedAt":"2099-01-01","server":"1616"}');
 ${read('member-intake.sql').match(/create or replace function nova_evidence_private\.is_current_nvsp\(p jsonb\)[\s\S]*?\$\$;/)[0]}
 `);
 await db.exec(read('consolidate-nvsp-duplicates.sql').split('do $$')[0]+'commit;');
 await db.exec(sync.slice(sync.indexOf('create or replace function nova_evidence_private.sync_passport_player_stats'),sync.indexOf('-- Existing writers')));
 const run=async approval=>(await db.exec(prepareSql(rows,links,approval))).at(-1).rows[0].result;
 const get=async key=>(await db.query("select payload from transfer_private.portal_records where kind='players' and key=$1",[key])).rows[0].payload;
 const plan=await run();
 assert.equal(plan.applied,false);assert.equal(plan.duplicatePairs,2);assert.equal(plan.created,2);
 assert.equal((await get('301')).name,'Current');
 await db.exec("insert into nova_evidence_private.other_links values('101')");
 await assert.rejects(run(plan.digest),/Review/);
 await db.exec('delete from nova_evidence_private.other_links');
 await assert.rejects(run('0'.repeat(32)),/Preview changed/);
 assert.equal((await db.query('select player_key from nova_evidence_private.published_scores')).rows[0].player_key,'101');
 // An unrelated change to a passport must still abort the whole operation.
 await db.exec(`create function public.unrelated_edit() returns trigger language plpgsql as $$
 begin if new.key='301' then new.payload:=jsonb_set(new.payload,'{memberIntake,test}','2');end if;return new;end $$;
 create trigger unrelated_edit before update on transfer_private.portal_records for each row execute function public.unrelated_edit();`);
 await assert.rejects(run(plan.digest),/Protected profile/);
 assert.equal((await get('301')).memberIntake.test,1);
 await db.exec('drop trigger unrelated_edit on transfer_private.portal_records');
 const result=await run(plan.digest);
 assert.equal(result.applied,true);assert.equal(result.scoresRelinked,1);
 assert.deepEqual((await db.query('select * from nova_evidence_private.published_scores')).rows,[{player_key:'301',score:135}]);
 const kept=await get('301');
 assert.equal(kept.memberIntake.hqLevel,35);assert.equal(kept.memberIntake.revision,1);
 assert.equal(kept.memberIntake.kills,10);assert.equal(kept.memberIntake.updatedByRole,'player_record');
 assert.equal(kept.history.length,3);assert.equal(kept.name,'Updated');assert.equal(kept.memberIntake.test,1);
 assert.equal(kept.allianceRank,'R3');assert.equal(kept.alliance,'NvSP');
 assert.equal((await get('101')).mergedInto,301);assert.equal((await get('303')).sourceUid,'103');
 assert.equal((await get('102')).name,"O'Brian");assert.equal((await get('104')).name,'Recent');
 assert.equal((await get('104')).kills,30);assert.equal((await get('104')).alliance,'New');
 const avatar='https://lastwar-cdn.akamaized.net/img/test.jpg';
 const single=[{...player('106','Live'),avatarUrl:avatar}];
 await db.exec(`insert into transfer_private.portal_records values
 ('players','106',1,'{"id":106,"name":"Live","server":"1616","alliance":"WaE","sourceUid":"106","avatarUrl":"${avatar}","source":"LWServers directory import","aliases":[],"history":[{"text":"source"}]}'),
 ('players','306',1,'{"id":306,"name":"Older","server":"1616","alliance":"WaE","source":"Transfer team","aliases":["Original"],"notes":"protected","history":[],"transferHistory":[{"fromServer":"1607"}]}');`);
 const confirmed={key:'306',confirmedName:'Older'};
 const check=async(link,approval,items=single)=>(await db.exec(prepareSql(items,{'106':link},approval))).at(-1).rows[0].result;
 assert.throws(()=>normalizeSnapshot([...single,player('108','Other')],{'106':confirmed}));
 await assert.rejects(check('306'),/Unconfirmed transfer/);
 await assert.rejects(check({...confirmed,confirmedName:'Another'}),/Review same-server/);
 await assert.rejects(check(confirmed,'',[{...single[0],alliance:'Other'}]),/Review same-server/);
 await assert.rejects(check(confirmed,'',[{...single[0],avatarUrl:avatar+'2'}]),/Review same-server/);
 const onePlan=await check(confirmed);
 assert.equal(onePlan.duplicatePairs,1);assert.equal(onePlan.photos,1);
 assert.equal((await get('306')).name,'Older');
 await check(confirmed,onePlan.digest);
 const merged=await get('306');
 assert.equal(merged.avatarUrl,avatar);assert.equal(merged.name,'Live');assert.equal(merged.sourceUid,'106');
 assert.deepEqual(merged.aliases,['Original','Older']);assert.equal(merged.notes,'protected');
 assert.equal(merged.previousGameNames[0].name,'Older');assert.equal(merged.transferHistory[0].fromServer,'1607');
 assert.equal((await get('106')).mergedInto,306);
 console.log('1616 preview, UID merge, transfer evidence, protected links, rollback, score continuity, stale and missing fields passed.');
}

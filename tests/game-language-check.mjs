import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

export async function checkGameLanguage(db,save,data,call){
 const sql=await readFile(new URL('../supabase/migrations/20261231131000_game_language.sql',import.meta.url),'utf8');
 await db.exec(`
 update transfer_private.portal_records set payload=payload||'{"sourceUid":"12345678","fieldSources":{"name":"keep"}}' where key='p0';
 update transfer_private.portal_records set payload=payload||'{"sourceUid":"12345679"}' where key='p2';
 insert into transfer_private.portal_records values ('players','elsewhere',1,'{"sourceUid":"12345680","server":"1616","alliance":"Other"}');
 create or replace function nova_evidence_private.nova_bounty_store_before_hardsave(field text,value jsonb)
 returns boolean language plpgsql as $$declare p transfer_private.portal_records;before_data jsonb;patch jsonb:=value;
 begin
 select * into p from transfer_private.portal_records where key=field;
 before_data:=p.payload;
 update transfer_private.portal_records set payload=before_data||patch where key=field;
 return patch ? 'preferredLanguage';end$$;
 create function nova_evidence_private.family_admin(args jsonb) returns boolean language plpgsql as $$
 declare intake jsonb;p jsonb;who text:='test';evt jsonb:='[]';rev bigint:=99;
 begin
 select payload into p from transfer_private.portal_records where key=args->>'key';
 intake:=p->'memberIntake';
 insert into transfer_private.portal_transactions(id,actor,events,revision) values('family-language-'||gen_random_uuid(),'leader:'||who,evt,rev+1);
 return true;
 end$$;`);
 await db.exec(sql);
 const one=async(q,params=[])=>(await db.query('select '+q+' as value',params)).rows[0].value;
 const record=(code,n,uid='12345678',server='1616')=>one("nova_evidence_private.record_game_language($1,$2,$3,'2026-01-01'::timestamptz+$4::int*interval '1 second')",[server,uid,code,n]);
 const snapshot=()=>one("(select jsonb_build_object('payload',payload,'rev',revision,'events',(select count(*) from transfer_private.portal_transactions),'history',(select count(*) from nova_evidence_private.member_intake_history)) from transfer_private.portal_records where key='p0')");
 const start=await snapshot();
 assert.equal(await one("has_function_privilege('authenticated','nova_evidence_private.record_game_language(text,text,text,timestamptz)','execute')"),false);
 assert.equal(await record('pl',1,'12345680'),'unmatched');
 assert.equal(await record('pl',1,'12345678','1617'),'invalid');
 assert.equal(await record('xx',1),'invalid');
 await db.exec("insert into transfer_private.portal_records select kind,'duplicate',revision,payload from transfer_private.portal_records where key='p0'");
 assert.equal(await record('pl',1),'unmatched');
 await db.exec("delete from transfer_private.portal_records where key='duplicate'");
 assert.deepEqual(await snapshot(),start);
 assert.equal(await record('zh_TW',1),'updated');
 const first=await snapshot();
 assert.equal(first.payload.preferredLanguage,'zh-TW');
 assert.equal(first.payload.memberIntake.preferredLanguage,'zh-TW');
 assert.equal(first.payload.memberIntake.revision,start.payload.memberIntake.revision+1);
 assert.equal(first.payload.fieldSources.name,'keep');
 assert.equal(first.payload.fieldSources.preferredLanguage.raw,'zh_TW');
 assert.equal(first.events,start.events+1);
 assert.equal(first.history,start.history+1);
 assert.equal(await record('zh_TW',1),'unchanged');
 assert.equal(await record('zh_TW',5),'unchanged');
 assert.equal(await record('de',4),'stale');
 assert.equal(await record('fr',5),'stale');
 assert.deepEqual(await snapshot(),first);
 assert.equal(await record('pl',6),'updated');
 const second=await snapshot();
 assert.equal(second.payload.preferredLanguage,'pl');
 assert.equal(await record('ja',1,'12345679'),'updated');
 assert.equal(await one("(select payload ? 'memberIntake' from transfer_private.portal_records where key='p2')"),false);
 assert.equal(await one(`nova_evidence_private.nova_bounty_store_before_hardsave('p0','{"preferredLanguage":"es","name":"Changed"}')`),false);
 assert.equal((await snapshot()).payload.name,'Changed');
 assert.equal(await one(`nova_evidence_private.nova_bounty_store_before_hardsave('elsewhere','{"preferredLanguage":"es"}')`),true);
 await db.exec(`update transfer_private.portal_records set payload=payload||'{"alliance":"NvSP","memberIntake":{"preferredLanguage":"de","coupons":27}}' where key='elsewhere'`);
 const joined=await one("(select payload from transfer_private.portal_records where key='elsewhere')");
 assert.equal(joined.preferredLanguage,undefined);
 assert.equal(joined.memberIntake.preferredLanguage,undefined);
 assert.equal(joined.memberIntake.coupons,27);
 const beforeFamily=await snapshot();
 assert.equal(await one(`nova_evidence_private.family_admin('{"key":"p0"}')`),true);
 assert.deepEqual(await snapshot(),beforeFamily);
 await db.exec(`update transfer_private.portal_records set payload=jsonb_set(payload||'{"preferredLanguage":"en","fieldSources":{"preferredLanguage":{"value":"en"}}}','{memberIntake,preferredLanguage}','"en"') where key='p0'`);
 const after=(await snapshot()).payload;
 assert.equal(after.memberIntake.preferredLanguage,'pl');
 assert.equal(after.preferredLanguage,'pl');
 assert.deepEqual(after.fieldSources.preferredLanguage,second.payload.fieldSources.preferredLanguage);
 const edited={...data(),preferredLanguage:'it',coupons:273};
 assert.equal((await save(0,edited,second.payload.memberIntake.revision)).ok,true);
 const current=await call('member-intake-get',{token:'1'.repeat(64)});
 assert.equal(current.preferredLanguage,'pl');
 assert.equal(current.current.preferredLanguage,'pl');
 assert.equal(current.current.coupons,273);
 assert.equal(current.history.at(-1).data.preferredLanguage,'pl');
 console.log('PASS: Scout identity, stale and repeat observations, source, portal history and manual overrides');
}

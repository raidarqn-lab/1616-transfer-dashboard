// Isolated RPC fixture. Exercise the real ledger and the note status migration.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
const read=file=>fs.readFile(new URL(file,import.meta.url),'utf8');
const migration=name=>read('../supabase/migrations/'+name+'.sql');
try{
 const notes=await read('./player-notes-postgres.mjs');
 const base=notes.split('await db.exec(`')[1].split('`);')[0];
 const ledger=(await migration('20261213001241_leadership_penalties')).split('create or replace function nova_evidence_private.avr_ledger')[1].split('commit;')[0];
 const dispatcher=(await read('fixtures/directory-alliance-rank-before.sql')).split('CREATE OR REPLACE FUNCTION nova_evidence_private.roster_leader_eligible')[0];
 await db.exec(`create role anon;create role authenticated;create role service_role;
 ${base}
 alter table transfer_private.portal_records add column payload jsonb default '{}';
 create table nova_evidence_private.avr_incidents(id uuid primary key default gen_random_uuid(),player_key text,day date,category text,created_at timestamptz default now(),recorded_by text,recorded_name text,reversed_at timestamptz,reversed_name text,reversed_by text);
 create function nova_evidence_private.avr_leader(text) returns boolean language sql as $$select $1='leader'$$;
 create function nova_evidence_private.avr_author(text) returns text language sql as $$select 'staff'::text$$;
 create function nova_evidence_private.is_current_nvsp(jsonb) returns boolean language sql as $$select true$$;
 create function nova_evidence_private.calculate_avr(date,text) returns jsonb language sql as $$select '[{"day":"2026-12-01","category":"vs","automatic":true}]'::jsonb$$;
 create function nova_evidence_private.avr_result(date,text,boolean) returns jsonb language sql as $$select '[]'::jsonb$$;
 create or replace function nova_evidence_private.avr_ledger${ledger}
 create function nova_evidence_private.bounty_before_management(text,jsonb) returns jsonb language plpgsql as $$
 begin
 if $2->>'hrOperation'='create' then return nova_evidence_private.bounty_before_overview($1,$2);end if;
 if $2->>'staffEmail'<>'reviewer' then return '{"error":"denied"}';end if;
 return jsonb_build_object('key',$2->>'playerKey','details','{}'::jsonb,'hr',(
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'title',title)),'[]') from nova_evidence_private.player_hr where player_key=$2->>'playerKey'));
 end $$;
 ${dispatcher}
 revoke execute on function public.nova_bounty_store(text,jsonb) from public,anon,authenticated;`);
 await db.exec(await migration('20261218034210_player_note_status'));
 const alertsSql=await migration('20261218052000_profile_alerts');
 await db.exec(alertsSql.replace(/commit;\s*$/i,'rollback;'));
 assert.equal((await db.query("select to_regclass('nova_evidence_private.profile_alerts') as rel")).rows[0].rel,null);
 await db.exec(alertsSql);
 const query=async (sql,options)=>(await db.query('select '+sql+' as result',[JSON.stringify({staffEmail:'reviewer',playerKey:'example',...options})])).rows[0].result;
 const profile=opts=>query("public.nova_bounty_store('profile',$1::jsonb)",opts);
 const ledgerCall=opts=>query('nova_evidence_private.avr_ledger($1::jsonb)',{staffEmail:'leader',operation:'avr-history',...opts});
 const flag=(flagSource,flagRef,opts={})=>profile({profileOperation:'banner-flag',flagSource,flagRef,flagged:true,...opts});
 const [old]=(await profile()).hr;
 assert.equal(old.flagToken,null);
 await assert.rejects(flag('note',old.id,{staffEmail:'outsider'}));
 await assert.rejects(flag('note',old.id,{playerKey:'other'}));
 const {flagToken}=await flag('note',old.id);
 assert.ok(flagToken);assert.equal((await profile()).hr[0].flagToken,flagToken);
 await assert.rejects(flag('note',old.id));
 const unflag={flagged:false,previousToken:flagToken};
 assert.equal((await flag('note',old.id,unflag)).flagToken,null);
 await flag('note',old.id);
 await assert.rejects(flag('note',old.id,unflag));
 const added=await profile({hrOperation:'create',flagOnProfile:true,category:'General',title:'Example note',details:'Example details',eventDate:'2026-12-16',authorName:'Reviewer'});
 assert.ok(added.hr[0].flagToken);assert.equal(added.hr[0].status,'Resolved');
 const ref='auto:2026-12-01:vs';
 await assert.rejects(flag('penalty',ref));
 await assert.rejects(flag('penalty','auto:2026-12-01:unknown',{staffEmail:'leader'}));
 const auto=await flag('penalty',ref,{staffEmail:'leader'});
 assert.equal((await ledgerCall()).entries[0].flagToken,auto.flagToken);
 const incident=(await ledgerCall({operation:'avr-add',category:'shield',day:'2025-12-01'})).entries[0];
 await flag('penalty',incident.id,{staffEmail:'leader'});
 assert.ok((await ledgerCall()).entries[0].flagToken);
 assert.ok((await ledgerCall({leadership:true})).entries[0].flagToken);
 assert.deepEqual(await ledgerCall({staffEmail:'outsider'}),{allowed:false});
 const reversed=await ledgerCall({operation:'avr-undo',id:incident.id});
 assert.ok(reversed.entries[0].reversed);assert.ok(!reversed.entries[0].flagToken);
 await assert.rejects(flag('penalty',incident.id,{staffEmail:'leader'}));
 assert.equal((await db.query("select count(*)::int n from nova_evidence_private.hub_audit where action='profile-alert'")).rows[0].n,6);
 console.log('PASS: private note flags, atomic creation, ledger, automatic flags, stale writes, reversals and access checks');
}finally{await db.close();}

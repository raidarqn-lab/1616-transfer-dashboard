import assert from 'node:assert/strict';
import fs from 'node:fs';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
const read=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8');
const one=async(sql,args=[])=>(await db.query(sql,args)).rows[0].v;
try{
 // Isolate the original staff and rank paths, with only the relevant pieces of the
 // legacy profile and scheduler RPCs. No live member or credential data.
 await db.exec(`
 create role anon;create role authenticated;
 create schema transfer_private;create schema nova_evidence_private;
 create table transfer_private.portal_records(kind text,key text,payload jsonb,revision bigint,primary key(kind,key));
 create table transfer_private.portal_control(singleton boolean,revision bigint);
 insert into transfer_private.portal_control values(true,1);
 create table transfer_private.portal_transactions(id text,actor text,events jsonb,revision bigint);
 create table nova_evidence_private.train_weeks(id text);
 create table nova_evidence_private.duel_week_strategy(id text);
 create table nova_evidence_private.hub_audit(actor_email text,action text,subject text,detail jsonb);
 create table nova_evidence_private.hub_staff(email text,status text,role text,alliances jsonb);
 insert into nova_evidence_private.hub_staff values('lead','active','r4','["NvSP"]');
 create table nova_evidence_private.manual_accounts(account_id uuid,player_key text,active boolean,leader_email text,account_type text);
 insert into nova_evidence_private.manual_accounts values(gen_random_uuid(),'m',true,null,null);
 insert into transfer_private.portal_records values('players','m','{"name":"M","server":"1616","alliance":"NvSP","allianceRank":"R2"}',1);
 create function nova_evidence_private.hub_reviewer(actor text) returns boolean language sql as $$select actor='lead'$$;
 create function nova_evidence_private.bounty_before_overview(text,jsonb) returns jsonb language sql as $$select '{}'::jsonb$$;
 ${read('backend/member-intake.sql').match(/create or replace function nova_evidence_private\.is_current_nvsp\(p jsonb\)[\s\S]*?\$\$;/)[0]}
 `);
 await db.exec(read('backend/r3-plus.sql').split('do $$')[0]+'commit;');
 await db.exec(read('backend/roster-leadership-access.sql').match(/create or replace function nova_evidence_private\.roster_leader_eligible[\s\S]*?\$\$;/)[0]);
 const profile=`
 declare actor text:=args->>'staffEmail';p transfer_private.portal_records;patch jsonb:=args->'changes';before_data jsonb;next_rev bigint;strategy_week date;result jsonb:='{}';
 begin
 if args->>'profileOperation'='save' then
 select revision+1 into next_rev from transfer_private.portal_control;
 select * into strict p from transfer_private.portal_records where key=args->>'playerKey' for update;
 before_data:=p.payload;
 p.payload:=p.payload||patch;
 update transfer_private.portal_records set payload=p.payload,revision=next_rev where key=p.key;
 update transfer_private.portal_control set revision=next_rev where singleton;
 end if;
 select * into p from transfer_private.portal_records where key=args->>'playerKey';
 return result||jsonb_build_object('alliances','[]'::jsonb,'details',p.payload);
 end`;
 const train=`
 declare p jsonb;k text:='m';sl int:=2;day_idx int:=5;
 begin
 if action='train-load' then
 return (select jsonb_build_object('rank',p.payload->>'allianceRank') from transfer_private.portal_records p where p.key=k);
 end if;
 select payload into p from transfer_private.portal_records where key=k;
 if sl=2 and p->>'allianceRank'='R4' then return 'true';end if;
 if day_idx>=5 and p->>'allianceRank' is distinct from 'R4' then return 'false';end if;
 end`;
 await db.exec(`create function nova_evidence_private.nova_bounty_store_before_hardsave(action text,args jsonb) returns jsonb language plpgsql as $$${profile}$$;
 create function public.nova_train_store(action text,args jsonb) returns jsonb language plpgsql as $$${train}$$;`);
 const migration=read('supabase/migrations/20261212234152_r3_plus_rank.sql');
 await db.exec(migration);await db.exec(migration);
 const eligible=()=>one('select nova_evidence_private.roster_leader_eligible(account_id) v from nova_evidence_private.manual_accounts');
 const save=(rank,rev,actor='lead')=>one("select nova_evidence_private.nova_bounty_store_before_hardsave('profile',$1) v",
 [JSON.stringify({profileOperation:'save',staffEmail:actor,playerKey:'m',confirmed:true,expectedRevision:1,changes:{allianceRank:rank,r3PlusRevision:rev}})]);
 assert.equal(await eligible(),false);
 await assert.rejects(save('R3+',0,'visitor'));
 const added=await save('R3+',0);
 assert.equal(added.details.allianceRank,'R3');assert.equal(added.r3Plus,true);assert.equal(added.r3PlusRevision,1);
 assert.equal(await eligible(),true);
 await db.exec(`update transfer_private.portal_records set payload=payload||'{"allianceRank":"R1","name":"Changed","power":800}'::jsonb`);
 assert.deepEqual(await one("select payload->>'name' v from transfer_private.portal_records"),'Changed');
 assert.equal(await one("select payload->>'allianceRank' v from transfer_private.portal_records"),'R3');
 assert.equal(await eligible(),true);
 assert.deepEqual(await one("select public.nova_train_store('train-load','{}') v"),{rank:'R3',r3Plus:true});
 assert.equal(await one("select public.nova_train_store('weekend','{}') v"),true);
 await assert.rejects(save('R3',0));
 assert.equal((await save('R3',1)).r3Plus,false);assert.equal(await eligible(),false);
 assert.equal(await one("select public.nova_train_store('weekend','{}') v"),false);
 await save('R3+',2);assert.equal((await save('R4',3)).details.allianceRank,'R4');
 assert.equal(await one('select count(*)::int v from nova_evidence_private.r3_plus_audit'),4);
 console.log('R3+ rank changes, stale writes, access, train eligibility, import protection and audit passed.');
}finally{await db.close();}

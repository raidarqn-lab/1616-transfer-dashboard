import assert from 'node:assert/strict';import fs from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');const db=new PGlite();
try{await db.exec(`create role anon;create role authenticated;create schema nova_evidence_private;create schema transfer_private;
create table transfer_private.portal_records(kind text,key text,revision bigint,payload jsonb,primary key(kind,key));
create table transfer_private.portal_control(singleton boolean primary key,revision bigint,admin_email text);insert into transfer_private.portal_control values(true,1,'owner@test');
create table transfer_private.portal_transactions(id text primary key,actor text,events jsonb,revision bigint);
create table nova_evidence_private.hub_staff(email text primary key,status text,role text,accounts_manage boolean,alliances jsonb);insert into nova_evidence_private.hub_staff values('owner@test','active','master',true,'[]'),('leader@test','active','r4',false,'["NvSP"]');
create table nova_evidence_private.hub_audit(actor_email text,action text,subject text,detail jsonb);
create table nova_evidence_private.admin_identities(email text,player_key text);
create table nova_evidence_private.manual_accounts(account_id uuid primary key,player_key text unique,leader_email text,username text unique,password_hash text,password_salt text,version bigint default 1,active boolean default true,updated_at timestamptz default now(),updated_by text);
create table nova_evidence_private.member_links(account_id uuid primary key,player_key text,active boolean,historical_until timestamptz);
create table nova_evidence_private.manual_sessions(hash text primary key,account_id uuid,version bigint,expires_at timestamptz);
create function public.nova_manual_accounts(action text,args jsonb) returns jsonb language plpgsql as $$declare u jsonb;begin
 if action='session' then select jsonb_build_object('id',a.account_id,'playerRef',a.player_key,'username',a.username) into u from nova_evidence_private.manual_accounts a join nova_evidence_private.manual_sessions s on s.account_id=a.account_id and s.version=a.version where s.hash=args->>'token' and s.expires_at>now() and a.active;return jsonb_build_object('user',u);end if;return '{}';end$$;
create function public.nova_member_handoff(action text,args jsonb) returns jsonb language sql as $$select '{}'::jsonb$$;`);
const ids=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','33333333-3333-4333-8333-333333333333'];
for(let i=0;i<3;i++){await db.query("insert into transfer_private.portal_records values('players',$1,1,$2)",['p'+i,{name:'Player '+i,server:'1616',alliance:'NvSP',allianceRank:'R3',aliases:['keep'],history:[{text:'keep'}]}]);await db.query("insert into nova_evidence_private.manual_accounts(account_id,player_key,username,password_hash,password_salt,updated_by) values($1,$2,$2,$3,$4,'owner@test')",[ids[i],'p'+i,'a'.repeat(64),'b'.repeat(64)]);await db.query('insert into nova_evidence_private.member_links values($1,$2,true,now())',[ids[i],'p'+i]);await db.query("insert into nova_evidence_private.manual_sessions values($1,$2,1,now()+interval '1 hour')",[String(i+1).repeat(64),ids[i]]);}
await db.exec("create table nova_evidence_private.r3_plus(player_key text,enabled boolean);create function public.nova_hub_store(action text,args jsonb) returns jsonb language plpgsql as $$begin return '{}'::jsonb;end$$;");
for(const file of ['member-absences','member-self-absences']){const sql=await fs.readFile(new URL('../backend/'+file+'.sql',import.meta.url),'utf8');await db.exec(sql);await db.exec(sql);}
for(const file of ['member-intake','win-win'])await db.exec(await fs.readFile(new URL('../backend/'+file+'.sql',import.meta.url),'utf8'));
for(const file of ['member-intake','win-win'])await db.exec(await fs.readFile(new URL('../backend/'+file+'.sql',import.meta.url),'utf8'));
await db.exec(await fs.readFile(new URL('../backend/member-base-collection.sql',import.meta.url),'utf8'));
await db.exec(await fs.readFile(new URL('../backend/member-base-collection.sql',import.meta.url),'utf8'));
const call=async(action,args={})=>(await db.query('select public.nova_manual_accounts($1,$2) r',[action,args])).rows[0].r;
const migration=await fs.readFile(new URL('../backend/leader-passport-editing.sql',import.meta.url),'utf8');
await db.exec(migration);await db.exec(migration);
const data={profession:'Engineer',preferredLanguage:'en',winWinUnlocked:true,totalHeroPower:162375000,coupons:250,squads:[{type:'Tank',power:52000000},{type:'Aircraft',power:42000000},{type:'Missile',power:32000000},null],baseCollection:{turkey:'yes',owned:['10012'],other:'Test base',otherReported:true},planning:{isMainAccount:true,hasAlts:true,alts:[{name:'Test Alt',server:'1616',playerId:'123'}],timezone:'America/Vancouver',hours:[{days:'daily',start:'15:00',end:'18:00'}],hasGifts:'yes',willing:'yes',giftCount:4}};
const memberSave=(revision,patch={})=>call('member-intake-save',{token:'1'.repeat(64),revision,data:{...data,...patch}});
assert.equal((await memberSave(0)).ok,true);
const read=file=>fs.readFile(new URL(file,import.meta.url),'utf8');
const sql=name=>read('../supabase/migrations/'+name+'.sql');
await db.exec(`create role service_role;
alter table nova_evidence_private.hub_staff add column access_suspended boolean not null default false;
create table nova_evidence_private.game_languages(player_key text primary key, uid text,lang text);
update transfer_private.portal_records set payload=payload||jsonb_build_object('sourceUid',key);
insert into nova_evidence_private.game_languages values ('p0','p0','vi'),('p1','stale-uid','es');
revoke all on function public.nova_manual_accounts(text,jsonb) from public,anon,authenticated;
grant execute on function public.nova_manual_accounts(text,jsonb) to service_role;
create function public.nova_matching_store(action text,args jsonb) returns jsonb language plpgsql security definer as $$
begin if action='player-search' and args->>'operation'='roster-avr' then return '{"existing":true}';end if;
return null;end $$;
revoke all on function public.nova_matching_store(text,jsonb) from public,anon,authenticated;
grant execute on function public.nova_matching_store(text,jsonb) to service_role;
create table nova_evidence_private.pvp_workspace(alliance text primary key,players jsonb,events jsonb,settings jsonb);
alter table nova_evidence_private.admin_identities add column display_name text;
insert into nova_evidence_private.admin_identities values('leader@test','p1','Deputy'),('owner@test','p2','Chief');
update transfer_private.portal_records set payload=payload||'{"allianceRank":"R4"}' where key='p1';
update transfer_private.portal_records set payload=payload||'{"allianceRank":"R5"}' where key='p2';`);
await db.exec(await sql('20261231191500_sapphire_eligibility'));
const patch=await sql('20270101030000_master_member_preview');
await db.exec(patch);await db.exec(patch);
const rpc=async(action,args)=>(await db.query('select public.nova_matching_store($1,$2) r',[action,args])).rows[0].r;
const preview=(args={})=>rpc('player-search',{staffEmail:'owner@test',playerKey:'p0',operation:'eligibility-preview',...args});
const edit=(args={})=>rpc('save-review',{staffEmail:'owner@test',playerKey:'p0',operation:'member-preview-save',revision:1,data:{coupons:44},...args});
for(const staffEmail of ['leader@test','none@test',null]){
 assert.deepEqual(await preview({staffEmail,role:'master'}),{allowed:false});
 assert.deepEqual(await edit({staffEmail,role:'master'}),{allowed:false});
}
assert.deepEqual(await preview({operation:'member-preview-save'}),{allowed:false});
assert.deepEqual(await edit({operation:'eligibility-preview'}),{allowed:false});
assert.deepEqual(await preview({playerKey:'not-here'}),{allowed:false});
await db.exec(`insert into nova_evidence_private.eligibility(player_key,source_uid,category,award,reason,eligible_on,recorded_by,note,review_message)
 values('p0','p0','awards','all','vs-over',current_date+10,'Chief','hidden','private message'),
 ('p0','p0','desert',null,'leadership',current_date-5,'Chief','hidden',null),
 ('p1','p1','canyon',null,'leadership',current_date+10,'Deputy',null,null)`);
const baseline=await call('member-eligibility-list',{token:'1'.repeat(64)});
const view=await preview();
assert.equal(view.canEdit,true);
assert.equal(view.preferredLanguage,'vi');
assert.equal(view.current.preferredLanguage,'vi');
assert.deepEqual(view.entries,baseline.entries);
assert.equal(view.entries.length,1);
assert.equal(view.entries[0].reason,'vs-strategy');
assert.equal(view.current.coupons,250);
assert.doesNotMatch(JSON.stringify(view),/hidden|private message|planning|baseCollection|Chief|recordedBy|leader@test/);
const missing=await preview({playerKey:'p1'});
assert.equal(missing.canEdit,false);
assert.equal(missing.preferredLanguage,null);
assert.equal((await edit({playerKey:'p1'})).error,'passport_missing');
for(const data of [{discordAction:'unlink'},{token:'123'},{planning:{}},{preferredLanguage:'de'},{coupons:-1},null,{}]){
 assert.equal((await edit({data})).error,'invalid_details');
}
if(process.env.LIVE_INTAKE_SQL)await db.exec(await fs.readFile(process.env.LIVE_INTAKE_SQL,'utf8'));
const result=await edit();
assert.equal(result.ok,true);
assert.equal(result.current.revision,2);
assert.equal(result.current.coupons,44);
assert.equal((await edit()).error,'record_changed');
assert.equal((await preview()).current.coupons,44);
const actual=(await db.query("select payload->'memberIntake' as current from transfer_private.portal_records where key='p0'")).rows[0];
assert.equal(actual.current.coupons,44);
assert.equal(actual.current.planning.alts[0].name,'Test Alt');
assert.equal(actual.current.updatedByRole,'leadership');
const logs=(await db.query("select * from nova_evidence_private.hub_audit where action like 'member-preview-%'")).rows;
assert.equal(logs.filter(r=>r.action==='member-preview-save').length,1);
assert.equal(logs.filter(r=>r.action==='member-preview-open').length,3);
assert(logs.every(r=>r.actor_email==='owner@test'&&Object.keys(r.detail).length===1));
await db.exec(`
alter table nova_evidence_private.manual_accounts add column if not exists account_type text default 'standard';
create function public.nova_train_store(text,jsonb) returns jsonb language sql as $$select jsonb_build_array($2)$$;
create function nova_evidence_private.passport_dashboard_profile(text,text) returns jsonb language sql as $$select jsonb_build_object('name',$1,'uid',$2)$$;
create function nova_evidence_private.passport_dashboard_weeks(text,date,boolean) returns jsonb language sql as $$select '[{"week":"2026-12-21","vs":{"score":0}}]'::jsonb$$;
create function nova_evidence_private.passport_dashboard_storms(text,date,boolean) returns jsonb language sql as $$select '[]'::jsonb$$;
create function nova_evidence_private.passport_my_trains(text,text,date,boolean) returns jsonb language sql as $$select '[]'::jsonb$$;
create function nova_evidence_private.passport_dashboard_trains(text,text,date) returns jsonb language sql as $$select '{}'::jsonb$$;
create function nova_evidence_private.passport_dashboard_meteorite(text,date) returns jsonb language sql as $$select '[]'::jsonb$$;
create function nova_evidence_private.passport_event_boards(text,text,date) returns jsonb language sql as $$select '[]'::jsonb$$;
create function nova_evidence_private.passport_signups(text) returns jsonb language sql as $$select '[]'::jsonb$$;
create function nova_evidence_private.passport_scoreboards(text,date) returns jsonb language sql as $$select '[]'::jsonb$$;
create function nova_evidence_private.passport_briefing(date,uuid,text) returns jsonb language sql as $$select jsonb_build_object('week',$1,'hold',true,'vs','[{"name":"A","score":0,"rank":1,"daily":[3]}]'::jsonb)$$;
insert into nova_evidence_private.win_win_pairs(engineer_key,war_leader_key,created_by) values('p0','p1','private');
`);
const launch=await sql('20270101040000_master_passport_read');
await db.exec(launch);await db.exec(launch);
const delegated=(request,params={},extra={})=>preview({operation:'master-passport-read',request,params,...extra});
const deny={allowed:false};
for(const request of ['open','member-intake-get','member-trains','member-content','member-leaderboards','member-absence-list','member-win-win-get','member-eligibility-list']){
 assert.deepEqual(await delegated(request,{}, {staffEmail:'leader@test',role:'master'}),deny);
}
for(const request of ['member-intake-save','member-password-change','member-absence-save','hub-content-list','member-leaderboards',null]){
 assert.deepEqual(await delegated(request),deny);
}
assert.deepEqual(await delegated('open'),{allowed:true,playerName:'Player 0',playerRef:'p0'});
assert.equal((await delegated('check',{}, {playerKey:'p1'})).playerRef,'p1');
assert.equal((await delegated('member-win-win-get')).pair.buddyName,'Player 1');
assert.deepEqual(await delegated('member-absence-list'),{records:[]});
assert.deepEqual((await delegated('member-eligibility-list')).entries,baseline.entries);
const details=await delegated('member-intake-get',{playerKey:'p1'});
assert.equal(details.current.coupons,44);
assert.equal(details.history.at(-1).data.coupons,44);
assert.doesNotMatch(JSON.stringify(details),/Test Alt|planning|private|leader@test|password_hash|username|baseCollection/);
assert.deepEqual(await delegated('member-trains',{accountId:ids[1],staffEmail:'leader@test'}),[{accountId:ids[0]}]);
assert.deepEqual((await delegated('member-leaderboards',{view:'passport-events'})).performance.reports,[]);
const home=(await delegated('member-leaderboards',{view:'passport-home'})).home;
assert.equal(home.performance.weeks[0].vs.score,0);
assert.deepEqual(home.vs,[{name:"A",score:0}]);
assert.equal(home.performance.profile.name,'p0');
assert.doesNotMatch(JSON.stringify(home),/progress|hold|daily|rank|over|under/);
await db.exec(`create function nova_evidence_private.passport_private_progress(text,date,date) returns jsonb language sql as $$
 with fixture as (select jsonb_build_object('mode','conserve','private','omit','days',jsonb_build_array(
  jsonb_build_object('day',$2,'mode','conserve','score',case when $1='p0' then 0 else 42 end,
  'min',7,'max',30,'complete',true,'notes','omit'))) plan)
 select jsonb_build_object('growth','omit','hold',plan||jsonb_build_object('week',$2),
  'weeks',jsonb_build_array(jsonb_build_object('week',$2-7,'matchup','omit','hold',plan))) from fixture
$$;`);
const vsPatch=await sql('20270101093000_master_passport_vs_chart');
await db.exec(vsPatch);await db.exec(vsPatch);
for(const view of ['passport-home','passport-events']){
 const readChart=async(playerKey,staffEmail='owner@test')=>delegated('member-leaderboards',{view,playerKey:'p1'},{playerKey,staffEmail});
 assert.deepEqual(await readChart('p0','leader@test'),deny);
 for(const player of ['p0','p1','p0']){
  const reply=await readChart(player);
  const progress=(reply.home??reply).performance.progress;
  assert.equal(progress.hold.days[0].score,player==='p0'?0:42);
  assert.equal(progress.weeks[0].hold.days[0].max,30);
  assert.doesNotMatch(JSON.stringify(progress),/omit|growth|matchup|notes/);
  if(reply.home){
   delete reply.home.performance.progress;
   assert.doesNotMatch(JSON.stringify(reply.home),/progress|hold|daily|rank|over|under/);
  }
 }
}
await db.exec("update transfer_private.portal_records set payload=payload||jsonb_build_object('sourceUid','p0') where kind='players' and key='p1'");
assert.equal((await delegated('member-leaderboards',{view:'passport-home'})).home.performance.progress,undefined);
await db.exec("update transfer_private.portal_records set payload=payload||jsonb_build_object('sourceUid','p1') where kind='players' and key='p1'");
assert.deepEqual((await db.query("select actor_email,subject from nova_evidence_private.hub_audit where action='master-passport-open'")).rows,[{actor_email:'owner@test',subject:'p0'}]);
await db.exec("update nova_evidence_private.member_links set active=false where player_key='p0'");
assert.deepEqual(await delegated('check'),deny);
assert.deepEqual(await edit({revision:2}),deny);
await db.exec("update nova_evidence_private.member_links set active=true where player_key='p0'");
assert.equal((await delegated('check')).allowed,true);
assert.equal((await edit({revision:2,data:{coupons:45}})).current.coupons,45);
assert.equal((await delegated('member-intake-get')).current.coupons,45);
await db.exec("update nova_evidence_private.hub_staff set access_suspended=true where email='owner@test'");
assert.deepEqual(await preview(),{allowed:false});
assert.deepEqual(await delegated('check'),deny);
assert.deepEqual(await edit({revision:2}),{allowed:false});
await db.exec("update nova_evidence_private.hub_staff set access_suspended=false,role='r4',alliances='[\"NvSP\"]' where email='owner@test'");
assert.deepEqual(await preview(),{allowed:false});
assert.deepEqual(await delegated('check'),deny);
assert.deepEqual(await edit({revision:2}),{allowed:false});
assert.deepEqual(await preview({operation:'roster-avr'}),{existing:true});
console.log('PASS master preview, member projection, audit, stale edits, preserved private data and revoked access');
}finally{await db.close();}

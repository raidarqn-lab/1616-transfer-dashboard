import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {normalizeTrainRows} from '../train-schedule.mjs';
import {testWeekLimits} from './train-week-limits-postgres.mjs';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
try {
 await db.exec(`create role anon;create role authenticated;create role service_role;
 create schema nova_evidence_private;create schema transfer_private;
 create table nova_evidence_private.train_weeks(week date primary key,revision int,draft jsonb,published jsonb,author text,updated_at timestamptz default now());
 create table nova_evidence_private.train_settings(id boolean primary key,cooldown_days int,revision int);
 insert into nova_evidence_private.train_settings values(true,14,1);
 create table nova_evidence_private.train_audit(id serial,week date,author text,operation text,details jsonb,created_at timestamptz default now());
 create table nova_evidence_private.hub_staff(email text,role text,alliances jsonb,status text);
 insert into nova_evidence_private.hub_staff values ('owner@test.invalid','master','[]','active'),('r4@test.invalid','r4','["NvSP"]','active'),('other@test.invalid','r4','["Other"]','active'),('revoked@test.invalid','r4','["NvSP"]','revoked');
 create table nova_evidence_private.member_links(account_id uuid,active boolean);
 create table nova_evidence_private.admin_identities(email text,display_name text);
 create table transfer_private.portal_records(kind text,key text,payload jsonb);
 insert into transfer_private.portal_records values
 ('players','r4','{"name":"Leader","alliance":"NvSP","allianceRank":"R4"}'),
 ('players','member','{"name":"Member","alliance":"NvSP","allianceRank":"R3"}'),
 ('players','other','{"name":"Other VIP","alliance":"NvSP","allianceRank":"R3"}'),
 ('players','gone','{"name":"Former member","alliance":"Other","allianceRank":"R3"}'),
 ('players','merged','{"name":"Merged member","alliance":"NvSP","merged":true}');
 create table nova_evidence_private.published_scores(id serial,player_key text,metric text,period_type text,period_start date,score numeric,published_at timestamptz,batch_id int,alliance text default 'NvSP',server text default '1616');
 create table nova_evidence_private.batches(id int,state text,notes jsonb);
 create function transfer_private.nova_portal_reviewer(text) returns boolean language sql as $$select false$$;
 create function nova_evidence_private.is_current_nvsp(p jsonb) returns boolean language sql as $$select lower(p->>'alliance')='nvsp' and coalesce(p->>'deleted','false')<>'true' and coalesce(p->>'merged','false')<>'true'$$;
 `);
 await db.exec(await fs.readFile(new URL('./fixtures/train-store-before.sql',import.meta.url),'utf8'));
 await db.exec(`create function nova_evidence_private.train_combined_history(as_of date) returns setof jsonb language sql as $$select x||jsonb_build_object('week',w.week,'date',w.week+(x->>'day')::int) from nova_evidence_private.train_weeks w cross join lateral jsonb_array_elements(nova_evidence_private.train_effective(w.published,w.week,as_of)->'rows') x where w.published is not null and nullif(x->>'playerKey','') is not null$$;
 revoke all on function public.nova_train_store(text,jsonb) from public;grant execute on function public.nova_train_store(text,jsonb) to service_role;`);
 const migration=await fs.readFile(new URL('../supabase/migrations/20261211001053_train_rotation_vip.sql',import.meta.url),'utf8');
 await db.exec(migration);await db.exec(migration);
 const attendanceMigration=await fs.readFile(new URL('../supabase/migrations/20261211010030_train_quick_completion.sql',import.meta.url),'utf8');
 await db.exec(attendanceMigration);await db.exec(attendanceMigration);
 const call=async(action,args={})=>(await db.query('select public.nova_train_store($1,$2) result',[action,JSON.stringify({staffEmail:'r4@test.invalid',week:'2099-12-07',...args})])).rows[0].result;
 for(const staffEmail of ['unknown@test.invalid','other@test.invalid','revoked@test.invalid'])await assert.rejects(call('train-load',{staffEmail}),/Access denied/);
 await db.exec(`insert into nova_evidence_private.batches values(1,'approved','{}');
 insert into nova_evidence_private.published_scores(player_key,metric,period_type,period_start,score,published_at,batch_id) values
 ('member','vs','week','2099-11-30',500,'2099-12-06',1),('member','vs','week','2099-11-30',1500,'2099-12-07',1),
 ('member','donations','week','2099-11-30',1000,'2099-12-06',1),('member','vs','week','2099-12-07',999999,'2099-12-08',1);
 insert into nova_evidence_private.published_scores(player_key,metric,period_type,period_start,score,published_at,batch_id)
 select 'other','vs','day',date '2099-11-30'+n,100,'2099-12-06'::timestamptz,1 from generate_series(0,5) n;`);
 const initial=await call('train-load');assert.equal(initial.vipSupported,true);assert.equal(initial.canConfigure,false);assert.equal(initial.players.length,3);assert.equal(initial.players.find(p=>p.key==='member').vs,1500);assert.equal(initial.players.find(p=>p.key==='member').donations,1000);assert.equal(initial.players.find(p=>p.key==='other').vs,600);
 await assert.rejects(call('train-save',{settings:{revision:1,cooldownDays:14,defaultVipPlayerKey:'r4'}}),/Only the portal owner/);
 await assert.rejects(call('train-save',{staffEmail:'owner@test.invalid',settings:{revision:1,cooldownDays:14,defaultVipPlayerKey:'gone'}}),/current NvSP/);
 const settings=await call('train-save',{staffEmail:'owner@test.invalid',settings:{revision:1,cooldownDays:14,defaultVipPlayerKey:'r4'}});
 assert.equal(settings.defaultVipPlayerKey,'r4');assert.equal(settings.settingsRevision,2);
 await assert.rejects(call('train-save',{staffEmail:'owner@test.invalid',settings:{revision:1,cooldownDays:14}}),/Reload settings/);
 // Suggested reasons survive a private save. A manual edit removes the automatic marker.
 const reasonWeek='2099-11-02';
 const suggestion={schemaVersion:2,mode:'win',rows:normalizeTrainRows([{day:2,slot:1,playerKey:'member',reason:'Alliance Champion · #1',selectionSource:'suggested-award'}])};
 await call('train-save',{week:reasonWeek,revision:0,draft:suggestion});
 const reopened=(await call('train-load',{week:reasonWeek})).draft;
 assert.equal(reopened.rows[4].reason,'Alliance Champion · #1');
 assert.equal(reopened.rows[4].selectionSource,'suggested-award');
 reopened.rows[4].reason='Welcomed new members';delete reopened.rows[4].selectionSource;
 await call('train-save',{week:reasonWeek,revision:1,draft:reopened});
 const edited=(await call('train-load',{week:reasonWeek})).draft.rows[4];
 assert.equal(edited.reason,'Welcomed new members');assert.ok(!edited.selectionSource);
 let draft={schemaVersion:2,mode:'manual',rows:normalizeTrainRows([{day:0,slot:2,playerKey:'member',reason:'Rotation'}])};
 let saved=await call('train-save',{revision:0,draft});
 assert.ok(saved.draft.rows.every(r=>r.vipPlayerKey==='r4'&&r.vipName==='Leader'));
 assert.equal((await call('member-trains')).length,0);
 await assert.rejects(call('train-save',{revision:0,draft}),/Another leader/);
 draft=saved.draft;draft.rows[0].vipPlayerKey='other';draft.rows[1].vipPlayerKey='';
 saved=await call('train-save',{revision:1,draft});
 const oldClient=structuredClone(saved.draft);oldClient.rows.forEach(r=>{delete r.vipPlayerKey;delete r.vipName;});
 saved=await call('train-publish',{revision:2,draft:oldClient});
 assert.equal(saved.draft.rows[0].vipPlayerKey,'other');assert.equal(saved.draft.rows[1].vipPlayerKey,'');assert.equal(saved.draft.rows[2].vipPlayerKey,'r4');
 const memberView=await call('member-trains');assert.equal(memberView[0].rows[0].vipName,'Other VIP');
 const bad=structuredClone(saved.draft);bad.rows[1].playerKey='r4';
 await assert.rejects(call('train-save',{revision:3,draft:bad}),/R4s cannot conduct/);
 bad.rows[1].playerKey='gone';await assert.rejects(call('train-save',{revision:3,draft:bad}),/active NvSP/);
 bad.rows[1].playerKey='member';bad.rows[1].vipPlayerKey='gone';await assert.rejects(call('train-save',{revision:3,draft:bad}),/current NvSP/);
 bad.rows[1].vipPlayerKey='r4';bad.rows[1].status='completed';await assert.rejects(call('train-save',{revision:3,draft:bad}),/Future trains/);
 await db.exec(`update nova_evidence_private.train_settings set r4_awards_only_keys='["r4"]'`);
 const restricted={schemaVersion:2,mode:'manual',rows:normalizeTrainRows([{day:0,slot:1,playerKey:'r4',reason:'Performance award'}])};
 await assert.rejects(call('train-save',{week:'2099-12-14',revision:0,draft:restricted}),/weekend R4 Awards rotation/);
 // An R4 may conduct the Awards rotation while remaining VIP on both trains.
 const weekend={schemaVersion:2,mode:'manual',rows:normalizeTrainRows([{day:5,slot:1,playerKey:'r4',reason:'R4 rotation'}])};
 await call('train-publish',{week:'2099-12-14',revision:0,draft:weekend});
 await db.exec(`update transfer_private.portal_records set payload=jsonb_set(payload,'{allianceRank}','"R3"') where key='r4'`);
 const former=structuredClone(saved.draft);former.rows[1].playerKey='r4';
 await call('train-save',{revision:3,draft:former});
 await db.exec(`update transfer_private.portal_records set payload=jsonb_set(payload,'{allianceRank}','"R4"') where key='r4'`);
 // Preserve a supplied past published R4 assignment, but reject newly assigned R4s.
 const past=structuredClone(former);
 await db.query("insert into nova_evidence_private.train_weeks(week,revision,draft,published) values('2020-12-07',1,$1,$1)",[JSON.stringify(past)]);
 await call('train-save',{week:'2020-12-07',revision:1,draft:past});
 const changedPast=structuredClone(past);changedPast.rows[3].playerKey='r4';
 await assert.rejects(call('train-save',{week:'2020-12-07',revision:2,draft:changedPast}),/R4s cannot conduct/);
 // Daily donation totals require all seven days; partial weeks must stay unknown.
 await db.exec(`insert into nova_evidence_private.published_scores(player_key,metric,period_type,period_start,score,published_at,batch_id)
 select 'other','donations','day',date '2099-11-30'+n,5000,'2099-12-06'::timestamptz,1 from generate_series(0,5) n;`);
 assert.equal((await call('train-load')).players.find(p=>p.key==='other').donations,null);
 await db.exec(`insert into nova_evidence_private.published_scores(player_key,metric,period_type,period_start,score,published_at,batch_id) values('other','donations','day','2099-12-06',5000,'2099-12-06',1);`);
 assert.equal((await call('train-load')).players.find(p=>p.key==='other').donations,35000);
 // A high weekly total cannot mask an individual day below the Save Week minimum.
 const saving={schemaVersion:2,mode:'hold',rows:normalizeTrainRows([{day:0,slot:1,playerKey:'member',reason:'Save Week'}])};
 await assert.rejects(call('train-publish',{week:'2099-12-21',revision:0,draft:saving}),/each of the six/);
 await db.exec(`insert into nova_evidence_private.published_scores(player_key,metric,period_type,period_start,score,published_at,batch_id)
 select 'member','vs','day',date '2099-12-14'+n,case when n=0 then 7199999 else 10000000 end,'2099-12-20'::timestamptz,1 from generate_series(0,5) n;`);
 await assert.rejects(call('train-publish',{week:'2099-12-21',revision:0,draft:saving}),/each of the six/);
 await db.exec(`update nova_evidence_private.published_scores set score=7200000 where player_key='member' and metric='vs' and period_type='day' and period_start='2099-12-14'`);
 await call('train-publish',{week:'2099-12-21',revision:0,draft:saving});
 // One-click attendance only changes the published target and matching draft status.
 const attendanceWeek='2020-11-02',attendanceRows=normalizeTrainRows([{day:0,slot:1,playerKey:'member',reason:'Award',status:'scheduled',attendanceSource:'manual',vipPlayerKey:'r4'}]);
 const publishedAttendance={schemaVersion:2,mode:'manual',rows:attendanceRows},privateAttendance=structuredClone(publishedAttendance);
 privateAttendance.rows[0].vipPlayerKey='other';privateAttendance.rows[3].playerKey='other';privateAttendance.rows[3].reason='Unpublished rotation change';
 await db.query('insert into nova_evidence_private.train_weeks(week,revision,draft,published) values($1,1,$2,$3)',[attendanceWeek,JSON.stringify(privateAttendance),JSON.stringify(publishedAttendance)]);
 const complete={day:0,slot:1,playerKey:'member',previousStatus:'scheduled',status:'completed'};
 const attendance=(change=complete,extra={})=>call('train-save',{week:attendanceWeek,revision:1,attendance:change,...extra});
 for(const staffEmail of ['unknown@test.invalid','other@test.invalid','revoked@test.invalid'])await assert.rejects(attendance(complete,{staffEmail}),/Access denied/);
 await db.exec(`create or replace function transfer_private.nova_portal_reviewer(text) returns boolean language sql as $$select $1='reviewer@test.invalid'$$`);
 await assert.rejects(attendance(complete,{staffEmail:'reviewer@test.invalid'}),/Only NvSP leadership/);
 await assert.rejects(attendance(complete,{revision:0}),/Another leader/);
 for(const change of [{...complete,day:7},{...complete,slot:3},{...complete,status:'no-show'},{...complete,previousStatus:null}])await assert.rejects(attendance(change),/Invalid attendance/);
 await assert.rejects(attendance({...complete,playerKey:'other'}),/published conductor changed/);
 await assert.rejects(attendance({...complete,day:1,slot:2}),/published conductor changed/);
 await assert.rejects(attendance({...complete,previousStatus:'completed',status:'scheduled'}),/Attendance changed/);
 let recorded=await attendance();assert.equal(recorded.quickCompletionSupported,true);assert.match(recorded.trainToday,/^\d{4}-\d{2}-\d{2}$/);assert.equal(recorded.revision,2);
 assert.equal(recorded.published.rows[0].status,'completed');assert.equal(recorded.published.rows[0].vipPlayerKey,'r4');assert.equal(recorded.published.rows[3].playerKey,'');
 assert.equal(recorded.draft.rows[0].status,'completed');assert.equal(recorded.draft.rows[0].vipPlayerKey,'other');assert.equal(recorded.draft.rows[3].reason,'Unpublished rotation change');
 assert.equal(recorded.history.find(r=>r.week===attendanceWeek).status,'completed');
 assert.equal((await call('member-trains')).find(w=>w.week===attendanceWeek).rows[0].status,'completed');
 await assert.rejects(attendance(),/Another leader/);
 recorded=await attendance({...complete,previousStatus:'completed',status:'scheduled'},{revision:2});assert.equal(recorded.published.rows[0].status,'scheduled');
 assert.equal((await call('train-load',{week:attendanceWeek})).published.rows[0].status,'scheduled','Undo must not be reversed by week-end assumptions');
 assert.equal((await call('member-trains')).find(w=>w.week===attendanceWeek).rows[0].status,'scheduled');
 // A conflicting private conductor or status is not replaced by public attendance.
 await db.exec(`update nova_evidence_private.train_weeks set draft=jsonb_set(draft,'{rows,0,playerKey}','"other"') where week='2020-11-02'`);
 recorded=await attendance(complete,{revision:3});assert.equal(recorded.draft.rows[0].playerKey,'other');assert.equal(recorded.draft.rows[0].status,'scheduled');
 await db.exec(`update nova_evidence_private.train_weeks set draft=jsonb_set(jsonb_set(draft,'{rows,0,playerKey}','"member"'),'{rows,0,status}','"no-show"') where week='2020-11-02'`);
 recorded=await attendance({...complete,previousStatus:'completed',status:'scheduled'},{revision:4});assert.equal(recorded.draft.rows[0].status,'no-show');
 assert.equal((await db.query("select count(*)::int n from nova_evidence_private.train_audit where operation='train-attendance' and week=$1",[attendanceWeek])).rows[0].n,4);
 await assert.rejects(attendance({...complete,playerKey:'r4',day:5},{week:'2099-12-14',revision:1}),/Future trains/);
 await assert.rejects(attendance(complete,{week:'2020-10-05',revision:0}),/Publish this assignment/);
 // Confirm all is an atomic, Rotation-only update, with one revision for the batch.
 const bulkWeek='2020-09-07',bulkPublished={schemaVersion:2,mode:'manual',rows:normalizeTrainRows([
  {day:0,slot:1,playerKey:'member',reason:'Award',attendanceSource:'manual'},
  {day:0,slot:2,playerKey:'member',reason:'Rotation',attendanceSource:'manual',vipPlayerKey:'r4'},
  {day:1,slot:2,playerKey:'other',reason:'Rotation',attendanceSource:'manual'},
  {day:2,slot:2,playerKey:'member',reason:'Absent',status:'no-show',attendanceSource:'manual'}])};
 const bulkDraft=structuredClone(bulkPublished);bulkDraft.rows[1].vipPlayerKey='other';bulkDraft.rows[0].reason='Private award edit';
 await db.query('insert into nova_evidence_private.train_weeks(week,revision,draft,published) values($1,1,$2,$3)',[bulkWeek,JSON.stringify(bulkDraft),JSON.stringify(bulkPublished)]);
 const batch=[{...complete,slot:2},{...complete,day:1,slot:2,playerKey:'other'}];
 const bulkCall=attendanceBatch=>call('train-save',{week:bulkWeek,revision:1,attendanceBatch});
 for(const invalid of [[],{},Array(8).fill(batch[0])])await assert.rejects(bulkCall(invalid),/Rotation/);
 await assert.rejects(bulkCall([batch[0],batch[0]]),/distinct scheduled Rotation/);
 await assert.rejects(bulkCall([batch[0],{...batch[1],slot:1}]),/distinct scheduled Rotation/);
 await assert.rejects(bulkCall([batch[0],{...batch[1],playerKey:'wrong'}]),/published conductor changed/);
 await assert.rejects(bulkCall([batch[0],{...batch[1],day:2,playerKey:'member'}]),/Attendance changed/);
 assert.equal((await call('train-load',{week:bulkWeek})).revision,1);
 assert.equal((await call('train-load',{week:bulkWeek})).published.rows[1].status,'scheduled','A failed batch must not partially complete earlier rows');
 const bulkSaved=await bulkCall(batch);assert.equal(bulkSaved.revision,2);assert.equal(bulkSaved.published.rows[1].status,'completed');assert.equal(bulkSaved.published.rows[3].status,'completed');
 assert.equal(bulkSaved.published.rows[0].status,'scheduled');assert.equal(bulkSaved.published.rows[5].status,'no-show');assert.equal(bulkSaved.published.rows[1].vipPlayerKey,'r4');
 assert.equal(bulkSaved.draft.rows[1].status,'completed');assert.equal(bulkSaved.draft.rows[3].status,'completed');assert.equal(bulkSaved.draft.rows[1].vipPlayerKey,'other');assert.equal(bulkSaved.draft.rows[0].reason,'Private award edit');
 const auditBatch=(await db.query("select details from nova_evidence_private.train_audit where operation='train-attendance' and week=$1",[bulkWeek])).rows;
 assert.equal(auditBatch.length,1);assert.equal(auditBatch[0].details.changes.length,2);
 // Use a new week exactly seven days after the published Dec 21 Awards turn.
 const nextWeek={week:'2099-12-28',revision:0,draft:{...saving,mode:'manual'}};
 await assert.rejects(call('train-save',nextWeek),/cooldown/);
 const owner={staffEmail:'owner@test.invalid'};
 const beforeChange=await call('member-trains');
 const setDays=(revision,cooldownDays)=>call('train-save',{...owner,settings:{revision,cooldownDays}});
 await assert.rejects(setDays(2,366),/whole number/);
 await db.exec(await fs.readFile(new URL('../supabase/migrations/20261211223000_member_rule_settings.sql',import.meta.url),'utf8'));
 const publishedRule=async()=> (await db.query('select public.published_member_rule_settings() as policy')).rows[0].policy;
 const seven=await setDays(2,7);
 assert.equal(seven.defaultVipPlayerKey,'r4');
 assert.equal(seven.settingsRevision,3);
 assert.deepEqual(await publishedRule(),{cooldownDays:7});
 assert.equal((await call('train-load',owner)).cooldownDays,7);
 assert.deepEqual(await call('member-trains'),beforeChange);
 await call('train-save',nextWeek);
 await setDays(3,0);
 assert.deepEqual(await publishedRule(),{cooldownDays:0});
 const repeat={...nextWeek,revision:1,draft:structuredClone(nextWeek.draft)};
 repeat.draft.rows[2].playerKey='member';
 await assert.rejects(call('train-save',repeat),/one Awards/);
 assert.deepEqual(await call('member-trains'),beforeChange);
 assert.deepEqual((await call('train-load',owner)).rotationOrder,initial.rotationOrder);
 // Upgrade the existing schedule, just as on a live R3+ installation.
 await db.exec(`create function nova_evidence_private.has_r3_plus(text,text) returns boolean language sql as $$select $1='other' and $2='R3'$$`);
 const ranks=await fs.readFile(new URL('../supabase/migrations/20261212234152_r3_plus_rank.sql',import.meta.url),'utf8');
 await db.exec(ranks.slice(ranks.indexOf('do $train$'),ranks.lastIndexOf('commit;')));
 const leadership=await fs.readFile(new URL('../supabase/migrations/20261213201336_train_leadership_rotation.sql',import.meta.url),'utf8');
 await db.exec(leadership);await db.exec(leadership);
 const configure=(leadershipOverrides,revision=4)=>call('train-save',{...owner,settings:{revision,cooldownDays:0,leadershipOverrides}});
 await assert.rejects(call('train-save',{settings:{revision:4,cooldownDays:0,leadershipOverrides:{member:true}}}),/owner/);
 for(const invalid of [null,[],{member:'true'},{gone:true},{merged:true},{absent:false}])await assert.rejects(configure(invalid),/Leadership Rotation/);
 const overrides={member:true,r4:false};
 assert.deepEqual((await configure(overrides)).leadershipOverrides,overrides);
 await assert.rejects(configure({}),/Reload/);
 await setDays(5,0);
 const assigned=await call('train-load');
 assert.deepEqual(assigned.leadershipOverrides,overrides);
 assert.equal(assigned.defaultVipPlayerKey,'r4');
 assert.equal(assigned.players.find(x=>x.key==='member').rank,'R3');
 assert.equal(assigned.players.find(x=>x.key==='member').r3Plus,false);
 const attempt=(day,slot,playerKey,revision=0)=>call('train-save',{week:'2100-01-04',revision,draft:{schemaVersion:2,mode:'win',rows:normalizeTrainRows([{day,slot,playerKey,reason:'Test'}])}});
 await assert.rejects(attempt(5,1,'r4'),/Leadership Rotation/);
 await assert.rejects(attempt(0,2,'member'),/Leadership Rotation/);
 await assert.rejects(attempt(3,2,'member'),/Leadership Rotation/);
 await attempt(5,1,'member');
 await attempt(6,1,'other',1);
 await attempt(1,2,'r4',2);
 await configure({},6);
 await assert.rejects(attempt(6,1,'member',3),/Leadership Rotation/);
 await attempt(5,1,'r4',3);
 assert.deepEqual(await call('member-trains'),beforeChange);
 const weekendRules=await fs.readFile(new URL('../supabase/migrations/20261214013325_independent_weekend_train.sql',import.meta.url),'utf8');
 await db.exec(weekendRules);await db.exec(weekendRules);
 assert.deepEqual(await call('member-trains'),beforeChange);
 await setDays(7,14);
 const saveTurns=(week,assignments,action='train-save',revision=0)=>call(action,{week,revision,draft:{schemaVersion:2,mode:'win',
  rows:normalizeTrainRows(assignments.map(([day,playerKey,slot=1])=>({day,slot,playerKey,reason:'Test'})))}});
 // Keep both weekly limits independent even with the legacy restriction list.
 await db.exec(`update nova_evidence_private.train_settings set r4_awards_only_keys='["r4","other"]'`);
 const sameWeek=[[0,'r4'],[1,'other'],[5,'other'],[6,'r4']];
 await saveTurns('2100-02-01',sameWeek);
 await saveTurns('2100-02-01',sameWeek,'train-publish',1);
 await assert.rejects(saveTurns('2100-02-08',[[0,'r4']]),/cooldown/);
 await assert.rejects(saveTurns('2100-02-08',[[5,'member']]),/Leadership Rotation/);
 await assert.rejects(saveTurns('2100-02-08',[[0,'other',2]]),/Leadership Rotation/);
 await assert.rejects(saveTurns('2100-02-08',[[2,'r4',2]]),/Leadership Rotation/);
 await assert.rejects(saveTurns('2100-02-08',[[5,'other'],[6,'other']]),/different leaders/);
 await saveTurns('2100-02-08',[[5,'r4'],[6,'other']],'train-publish');
 // Previous weekday exactly 14 days ago. Intervening weekend is exempt.
 await assert.rejects(saveTurns('2100-02-15',[[0,'r4'],[1,'r4']]),/one weekday/);
 await saveTurns('2100-02-15',[[0,'r4'],[1,'other']],'train-publish');
 // A future scheduled weekend must not block a weekday saved afterwards.
 await saveTurns('2100-03-08',[[6,'r4']],'train-publish');
 await saveTurns('2100-03-01',[[4,'r4']]);
 console.log('PASS: independent weekday and weekend limits, legacy R4/R3+ flags, adjacent weeks and future reservations.');
 await db.exec('create table nova_evidence_private.duel_week_strategy(week date primary key, mode text)');
 await db.exec(`create table nova_evidence_private.player_hr(id uuid primary key default gen_random_uuid(),player_key text,category text,title text,details text,event_date date,status text,author_name text,author_email text,updated_by text,updated_at timestamptz,revision integer default 1)`);
 await db.exec('create table nova_evidence_private.avr_service(player_key text,started date,ended date)');
 await db.exec((await fs.readFile(new URL('../supabase/migrations/20261214025900_score_membership.sql',import.meta.url),'utf8')).split('-- Apply eligibility')[0]);
 const holdMigration=await fs.readFile(new URL('../supabase/migrations/20261214030000_train_hold_over.sql',import.meta.url),'utf8');
 await db.exec(holdMigration);await db.exec(holdMigration);
 await db.exec(`insert into nova_evidence_private.duel_week_strategy values ('2026-12-07','hold'),('2026-12-14','hold'),('2026-12-21','win');
 insert into nova_evidence_private.batches values(557,'pending_review','{}');
 insert into nova_evidence_private.published_scores(player_key,metric,period_type,period_start,score,published_at,batch_id) values
 ('old','vs','day','2026-12-07',17000000,now(),1),
 ('member','vs','day','2026-12-14',14000000,now(),1),
 ('member','vs','day','2026-12-15',14000001,now(),1),
 ('member','vs','day','2026-12-17',18000000,now(),1),
 ('other','vs','day','2026-12-18',17000000,now(),1),
 ('other','vs','day','2026-12-21',17000000,now(),1),
 ('other','vs','week','2026-12-14',90000000,now(),1),
 ('other','donations','day','2026-12-17',17000000,now(),1),
 ('other','vs','day','2026-12-17',17000000,now(),557)`);
 const events=async date=>(await db.query('select nova_evidence_private.train_hold_over($1) e',[date])).rows[0].e;
 // Upgrade a database that previously flagged a single high day.
 const twoDayMigration=await fs.readFile(new URL('../supabase/migrations/20261215120000_train_hold_two_days.sql',import.meta.url),'utf8');
 assert.equal((await events('2026-12-15')).length,1);
 await db.exec(twoDayMigration);await db.exec(twoDayMigration);
 assert.deepEqual(await events('2026-12-16'),[]);
 assert.deepEqual(await events('2026-12-27'),[{playerKey:'member',week:'2026-12-14',firstDate:'2026-12-15',firstScore:14000001,date:'2026-12-17',score:18000000,booked:null,active:true}]);
 const notes=async()=> (await db.query("select title,details,revision,rotation_hold,id from nova_evidence_private.player_hr where player_key='member' and rotation_hold is not null")).rows;
 const [note]=await notes();
 assert.match(note.details,/14,000,001.*2026-12-15.*18,000,000.*2026-12-17.*back/);
 await db.exec(`insert into nova_evidence_private.player_hr(player_key,details) values('member','separate manual record');
 update nova_evidence_private.published_scores set score=score where period_start='2026-12-15';
 insert into nova_evidence_private.published_scores(player_key,metric,period_type,period_start,score,published_at,batch_id)
 values('r4','vs','day','2026-12-14',15000001,now(),1),('other','vs','day','2026-12-16',15000002,now(),1)`);
 assert.deepEqual(await notes(),[note]);
 assert.equal((await events('2026-12-27')).length,1);
 await db.exec(`insert into nova_evidence_private.train_weeks(week,revision,published)
 values('2026-12-14',1,'{"rows":[{"playerKey":"member","day":5,"slot":2,"status":"scheduled"}]}')`);
 assert.match((await notes())[0].details,/Keep.*2026-12-19.*one full rotation/);
 assert.equal((await events('2026-12-27'))[0].booked,'2026-12-19');
 await db.exec(`update nova_evidence_private.train_weeks set published=jsonb_set(published,'{rows,0,status}','"completed"') where week='2026-12-14'`);
 assert.equal((await notes())[0].revision,note.revision+1);
 await db.exec(`update nova_evidence_private.train_weeks set published=jsonb_set(published,'{rows,0,status}','"excused"') where week='2026-12-14'`);
 assert.equal((await events('2026-12-27'))[0].booked,null);
 await db.exec(`insert into nova_evidence_private.published_scores(player_key,metric,period_type,period_start,score,published_at,batch_id) values
 ('member','vs','day','2026-12-15',13000000,now()+interval '1 day',1)`);
 assert.deepEqual(await events('2026-12-27'),[]);
 assert.match((await notes())[0].title,/reversed/);
 await db.exec(`insert into nova_evidence_private.published_scores(player_key,metric,period_type,period_start,score,published_at,batch_id) values
 ('member','vs','day','2026-12-17',15000000,now()+interval '1 day',1)`);
 assert.deepEqual(await events('2026-12-27'),[]); // duplicate day
 await db.exec(`insert into nova_evidence_private.published_scores(player_key,metric,period_type,period_start,score,published_at,batch_id) values
 ('member','vs','day','2026-12-14',15500000,now()+interval '2 days',1)`);
 assert.equal((await events('2026-12-27'))[0].firstDate,'2026-12-14');
 assert.equal((await events('2026-12-27'))[0].date,'2026-12-17');
 await db.exec("update nova_evidence_private.duel_week_strategy set mode='win' where week='2026-12-14'");
 assert.deepEqual(await events('2026-12-27'),[]);
 assert.equal((await notes()).length,1);
 assert.equal((await notes())[0].id,note.id);
 assert.match((await notes())[0].title,/reversed/);
 assert.equal((await db.query("select count(*)::int n from nova_evidence_private.player_hr where details='separate manual record'")).rows[0].n,1);
 await db.exec("update nova_evidence_private.duel_week_strategy set mode='hold' where week='2026-12-14'");
 await db.exec("update nova_evidence_private.batches set state='rejected' where id=1");
 assert.deepEqual(await events('2026-12-27'),[]);
 await db.exec("update nova_evidence_private.batches set state='approved' where id=1");
 assert.equal((await events('2026-12-27')).length,1);
 await db.exec("delete from nova_evidence_private.published_scores where player_key='member' and period_start='2026-12-17'");
 assert.deepEqual(await events('2026-12-27'),[]);
 assert.equal((await notes())[0].id,note.id);
 assert.equal((await db.query("select count(*)::int n from nova_evidence_private.train_audit where operation='vs-hold-rotation'")).rows[0].n,(await notes())[0].revision);
 assert.deepEqual((await call('train-load')).holdOver,[]);
 assert(!JSON.stringify(await call('member-trains')).includes('holdOver'));
 assert.equal((await db.query("select has_function_privilege('authenticated','nova_evidence_private.train_hold_over(date)','execute') h")).rows[0].h,false);
 console.log('PASS: Hold penalties require a second qualifying day, current corrections and staff-only visibility.');
 {
  await db.exec(`insert into nova_evidence_private.admin_identities values('r4@test.invalid','Rain'),('owner@test.invalid','Sky');
   create function nova_evidence_private.avr_author(actor text) returns text language sql stable as $$
    select coalesce((select display_name from nova_evidence_private.admin_identities where email=actor),'Leadership')$$;
   create function public.nova_hub_store(action text,args jsonb) returns jsonb
   language plpgsql security definer set search_path='' as $$begin return '{}'::jsonb;end;$$;`);
  const migration=await fs.readFile(new URL('../supabase/migrations/20261218040933_vs_train_protection.sql',import.meta.url),'utf8');
  await db.exec(migration);await db.exec(migration);
  const week='2026-12-14',date='2026-12-17',asOf='2026-12-20';
  const protection=async(params={},action='hub-content-save')=>(await db.query('select public.nova_hub_store($1,$2) result',[action,
   {kind:'vs-train-protection',staffEmail:'r4@test.invalid',week,date,playerKey:'member',protected:true,revision:0,score:17000000,...params}])).rows[0].result;
  const addDay=(day,score)=>db.query(`insert into nova_evidence_private.published_scores(player_key,metric,period_type,period_start,score,published_at,batch_id)
    values('member','vs','day',$1,$2,now()+interval '3 days',1)`,[day,score]);
  await addDay(date,17000000);
  assert.equal((await events(asOf)).length,1);
  for(const staffEmail of ['other@test.invalid','revoked@test.invalid'])await assert.rejects(protection({staffEmail}),/Access denied/);
  await assert.rejects(protection({score:18000000}),/eligible score/);
  await assert.rejects(protection({date:'2026-12-15',score:13000000}),/eligible score/);
  await assert.rejects(protection({date:'2026-12-16',score:0}),/eligible score/);
  await assert.rejects(protection({date:'2026-12-18',playerKey:'other'}),/eligible score|recorded VS day/);
  await assert.rejects(protection({date:'2026-12-20'}),/recorded VS day/);
  const history=(params={})=>protection({week:null,report:'player-notes',...params},'hub-content-list');
  const saved=await protection({leader:'Spoof',author:'Spoof'});
  assert.equal(JSON.stringify(saved).includes('Rain'),false);
  await db.exec("update nova_evidence_private.admin_identities set display_name='Renamed' where email='r4@test.invalid'");
  for(const staffEmail of ['other@test.invalid','revoked@test.invalid',null])assert.deepEqual(await history({staffEmail}),{});
  assert.deepEqual((await history({playerKey:'other'})).notes,[]);
  await assert.rejects(history({playerKey:''}),/Choose a player/);
  assert.deepEqual(saved.days,[{playerKey:'member',date,protected:true,revision:1}]);
  assert.equal(saved.hold,null);
  assert.deepEqual(await events(asOf),[]);
  assert.deepEqual((await protection({},'hub-content-list')).days,saved.days);
  await assert.rejects(protection({protected:false}),/latest protection/);
  await addDay(date,19000000);
  assert.deepEqual(await events(asOf),[],'the day stays protected after a corrected import');
  await addDay('2026-12-16',16000000);
  assert.equal((await events(asOf))[0].date,'2026-12-16','two other days still count');
  await protection({date:'2026-12-14',score:15500000});
  assert.deepEqual(await events(asOf),[]);
  const restored=await protection({protected:false,revision:1,staffEmail:'owner@test.invalid'});
  assert.equal(restored.hold.firstDate,'2026-12-16');
  assert.equal(restored.hold.date,date);
  assert.equal(restored.hold.score,19000000);
  await addDay('2026-12-15',0);
  await protection({date:'2026-12-15',score:0});
  assert.equal((await events(asOf))[0].date,date);
  const result=await call('train-load',{week:'2026-12-21'});
  assert.equal(result.players.find(p=>p.key==='member').vsDays['2026-12-15'],0,'award inputs stay raw');
  assert.equal((await db.query("select count(*)::int n from nova_evidence_private.train_audit where operation='vs-day-protection'")).rows[0].n,4);
  assert.equal((await db.query("select has_table_privilege('authenticated','nova_evidence_private.vs_train_protection','select') allowed")).rows[0].allowed,false);
  assert.equal((await db.query("select has_function_privilege('anon','nova_evidence_private.vs_train_protection_store(text,jsonb)','execute') allowed")).rows[0].allowed,false);
  const log=await history({staffEmail:'owner@test.invalid'});
  assert.equal(log.playerKey,'member');
  assert.deepEqual(log.notes.map(n=>[n.leader,n.protected,n.date,n.score]),[
   ['Renamed',true,'2026-12-15',0],['Sky',false,date,null],['Renamed',true,'2026-12-14',15500000],['Rain',true,date,17000000]]);
  assert(log.notes.every(n=>Number.isFinite(Date.parse(n.at))));
  for(const payload of [log,result,await call('member-trains'),await call('train-history',{playerKey:'member'})]){
   if(payload===log)assert(!JSON.stringify(payload).includes('@'));
   else assert(!JSON.stringify(payload).includes('Rain'));
  }
  console.log('PASS: VS day protection, undo, conflicts, corrected imports, third overage, low score, audit and unchanged award inputs.');
 }
 const departureMigration=await fs.readFile(new URL('../supabase/migrations/20261214040000_train_departures.sql',import.meta.url),'utf8');
 await db.exec(departureMigration);await db.exec(departureMigration);
 {
 const giftMigration=await fs.readFile(new URL('../supabase/migrations/20261215080000_train_gifts.sql',import.meta.url),'utf8');
 await db.exec(giftMigration);await db.exec(giftMigration);
 const giftWeek='2100-08-02';
 await saveTurns(giftWeek,[[0,'r4']],'train-publish');
 const giftBase=await call('train-load',{week:giftWeek});
 assert.equal(giftBase.giftsSupported,true);
 const pendingGift=structuredClone(giftBase.published);
 pendingGift.rows[4].reason='Private edit';
 await call('train-save',{week:giftWeek,revision:1,draft:pendingGift});
 const give=(recipientKey,opts={})=>call('train-publish',{week:giftWeek,revision:2,
  gift:{day:0,slot:1,playerKey:'r4',recipientKey},...opts});
 await assert.rejects(give('member',{revision:1}),/Another leader/);
 await assert.rejects(give('member',{staffEmail:'other@test.invalid'}),/Access denied|leadership/);
 await assert.rejects(give('member',{draft:pendingGift}),/published train/);
 await assert.rejects(give('r4'),/different/);
 await assert.rejects(give('gone'),/active/);
 const given=await give('member');
 assert.equal(given.revision,3);
 assert.equal(given.published.rows[0].playerKey,'r4');
 assert.equal(given.published.rows[0].giftPlayerKey,'member');
 assert.equal(given.published.rows[0].giftName,'Member');
 assert.equal(given.draft.rows[0].giftPlayerKey,'member');
 assert.equal(given.draft.rows[4].reason,'Private edit');
 assert.equal(given.published.rows[4].reason,'');
 const memberView=(await call('member-trains')).find(t=>t.week===giftWeek);
 assert.equal(memberView.rows[0].playerKey,'member');
 assert.equal(memberView.rows[0].name,'Member');
 assert.ok(memberView.rows[0].giftedByName);
 assert(!JSON.stringify(memberView).includes('Private edit'));
 assert.equal(given.history.find(r=>r.week===giftWeek&&r.day===0&&r.slot===1).playerKey,'r4');
 assert.ok((await call('train-history',{playerKey:'member'})).some(h=>h.week===giftWeek&&h.giftPlayerKey==='member'));
 await assert.rejects(saveTurns('2100-08-09',[[0,'r4']]),/cooldown/);
 await saveTurns('2100-08-09',[[0,'member']],'train-publish');
 await assert.rejects(saveTurns('2100-08-16',[[0,'member']]),/cooldown/);
 const removed=await give('',{revision:3});
 assert.equal(removed.published.rows[0].giftPlayerKey,undefined);
 assert.equal(removed.published.rows[0].playerKey,'r4');
 assert.equal(removed.draft.rows[4].reason,'Private edit');
 const withGift=structuredClone(removed.draft);
 Object.assign(withGift.rows[0],{giftPlayerKey:'member',giftName:'Spoof'});
 const giftDraft=await call('train-save',{week:giftWeek,revision:4,draft:withGift});
 assert.equal(giftDraft.draft.rows[0].giftName,'Member');
 assert.equal((await call('member-trains')).find(t=>t.week===giftWeek).rows[0].playerKey,'r4');
 await call('train-publish',{week:giftWeek,revision:5,draft:withGift});
 assert.equal((await call('member-trains')).find(t=>t.week===giftWeek).rows[0].playerKey,'member');
 const checkGift=(r,today)=>db.query("select nova_evidence_private.train_gift_row($1,null,'2100-08-02',$2,'{}')", [JSON.stringify(r),today]);
 await assert.rejects(checkGift({...withGift.rows[0],status:'completed'},giftWeek),/scheduled train/);
 await assert.rejects(checkGift({...withGift.rows[0],vipPlayerKey:'member'},giftWeek),/different/);
 await assert.rejects(checkGift({...withGift.rows[0],slot:2,playerKey:'member',giftPlayerKey:'r4',vipPlayerKey:''},giftWeek),/Leadership/);
 await assert.rejects(checkGift(withGift.rows[0],'2100-08-03'),/scheduled train/);
 await checkGift({...withGift.rows[0],departureIndex:3},'2100-08-03');
 console.log('PASS: train gift, owner cooldown, recipient eligibility, private draft, member view, audit-safe undo and attendance locks.');
 }
 {
  const rideMigration=await fs.readFile(new URL('../supabase/migrations/20261215080100_train_passengers.sql',import.meta.url),'utf8');
  await db.exec(rideMigration);await db.exec(rideMigration);
  const prior=await call('train-load',{week:'2100-08-02'});
  const seen=await call('member-trains');
  await db.exec(`update transfer_private.portal_records set payload=payload||'{"sourceUid":"999111666"}' where key='member'`);
  const trip={train_id:'9234567890123456789',owner_uid:'11',conductor:'Demo',vip_uid:'22',
   sent_at:'2026-12-05T00:30:00Z',rider_count:1,riders:[['999111666',3]]};
  const importTrip=async t=>(await db.query('select nova_evidence_private.import_passenger_trips($1::jsonb) n',[JSON.stringify([t])])).rows[0].n;
  for(const uid of ['11','22',999111666])await assert.rejects(importTrip({...trip,riders:[[uid,3]]}),/passenger list/);
  assert.equal(await importTrip(trip),1);assert.equal(await importTrip(trip),0);
  await assert.rejects(importTrip({...trip,riders:[['999111666',1]]}),/Conflicting/);
  const request={report:'passenger-rides',playerKey:'member'};
  await assert.rejects(call('train-history',{...request,staffEmail:'other@test.invalid'}),/Access denied/);
  assert.deepEqual((await call('train-history',request)).rides,[{date:'2026-12-04',time:'22:30',carriage:3,conductor:'Demo'}]);
  assert.deepEqual((await call('train-history',{...request,playerKey:'other'})).rides,[]);
  const manifestMigration=await fs.readFile(new URL('../supabase/migrations/20261215090000_train_passenger_history.sql',import.meta.url),'utf8');
  const beforeHistory=await call('train-history',{playerKey:'member'});
  const beforeLoad=await call('train-load',{week:'2100-08-02'});
  await db.exec(manifestMigration);await db.exec(manifestMigration);
  const manifest={report:'passenger-manifest'};
  for(const staffEmail of ['other@test.invalid','revoked@test.invalid','unknown@test.invalid']){
   await assert.rejects(call('train-history',{...manifest,staffEmail}),/Access denied/);
  }
  const trips=[{id:trip.train_id,date:'2026-12-04',time:'22:30',ownerUid:'11',ownerKey:null,ownerName:'Demo',conductor:'Demo',vipUid:'22',vipKey:null,vip:'22',
   riders:[{uid:'999111666',name:'Member',key:'member',carriage:3}]}];
  assert.deepEqual(await call('train-history',manifest),{trips});
  assert.deepEqual(await call('train-load',{week:'2100-08-02'}),beforeLoad);
  assert.deepEqual(await call('train-history',{playerKey:'member'}),beforeHistory);
  assert.equal((await call('train-history',request)).rides.length,1);
  const namesMigration=await fs.readFile(new URL('../supabase/migrations/20261215092000_train_passenger_names.sql',import.meta.url),'utf8');
  await db.exec("create table nova_evidence_private.event_mail_rows(player_uid text, player_name text)");
  await db.exec(namesMigration);await db.exec(namesMigration);
  await db.exec('begin');
  await db.exec(`insert into transfer_private.portal_records values
   ('players','former','{"name":"Old","alliance":"Other","sourceUid":"999111666"}'),
   ('players','vip-name','{"name":"Visitor","alliance":"Other","sourceUid":"22"}')`);
  trips[0].vip='Visitor';trips[0].vipKey='vip-name';
  assert.deepEqual(await call('train-history',{...manifest,staffEmail:'owner@test.invalid'}),{trips});
  await db.exec(`update transfer_private.portal_records set payload=payload||'{"alliance":"NvSP"}' where key='former'`);
  trips[0].riders[0].key=null;trips[0].riders[0].name='999111666';
  assert.deepEqual(await call('train-history',manifest),{trips});
  await db.exec("insert into nova_evidence_private.event_mail_rows values ('999111666','Guest'),('999111666','Guest')");
  trips[0].riders[0].name='Guest';
  assert.deepEqual(await call('train-history',manifest),{trips});
  await db.exec("insert into nova_evidence_private.event_mail_rows values ('999111666','Different')");
  trips[0].riders[0].name='999111666';
  assert.deepEqual(await call('train-history',manifest),{trips});
  await db.exec('rollback');
  assert.deepEqual((await call('train-history',manifest)).trips[0].riders,[{uid:'999111666',key:'member',name:'Member',carriage:3}]);
  assert.deepEqual((await call('train-load',{week:'2100-08-02'})).history,prior.history);
  assert.deepEqual(await call('member-trains'),seen);
  assert.equal((await db.query("select has_table_privilege('authenticated','nova_evidence_private.passenger_rides','select') a")).rows[0].a,false);
  const cargoSQL=await fs.readFile(new URL('../supabase/migrations/20261216035000_train_cargo.sql',import.meta.url),'utf8');
  await db.exec(cargoSQL);await db.exec(cargoSQL);
  const {createHash}=await import('node:crypto');
  const digest=createHash('sha256').update([trip.train_id,Date.parse(trip.sent_at),'11','22','999111666:3'].join('|')).digest('hex');
  const cargo={paid:true,robberies:0,cars:Array.from({length:5},()=>Array(6).fill([520002,2,0,2]))};
  const save=async changes=>(await db.query('select nova_evidence_private.import_train_cargo($1::jsonb) n',
   [JSON.stringify([{...cargo,id:trip.train_id,manifest:digest,...changes}])])).rows[0].n;
  await assert.rejects(save({manifest:'wrong'}),/manifest mismatch/);
  await assert.rejects(save({robberies:1}),/Invalid train cargo/);
  await assert.rejects(save({cars:[[[1,4,0,3]]]}),/Invalid train cargo/);
  assert.equal(await save({}),1);
  assert.equal(await save({}),0);
  await assert.rejects(save({paid:false}),/Conflicting train cargo/);
  assert.deepEqual((await call('train-history',manifest)).trips[0].cargo,cargo);
  await assert.rejects(call('train-history',{...manifest,staffEmail:'other@test.invalid'}),/Access denied/);
  assert.equal((await db.query("select has_table_privilege('authenticated','nova_evidence_private.train_cargo','select') a")).rows[0].a,false);
  const vipMigration=await fs.readFile(new URL('../supabase/migrations/20261216043000_train_vip_cars.sql',import.meta.url),'utf8');
  await db.exec(vipMigration);await db.exec(vipMigration);
  await assert.rejects(save({vipCars:[1,1]}));
  assert.equal(await save({vipCars:[3,1]}),0);
  await assert.rejects(save({vipCars:[1,2]}),/Conflicting VIP/);
  assert.deepEqual((await call('train-history',manifest)).trips[0].cargo.vipCars,[3,1]);
  const raidSQL=await fs.readFile(new URL('../supabase/migrations/20261216050000_train_robbers.sql',import.meta.url),'utf8');
  await db.exec(raidSQL);await db.exec(raidSQL);
  const raids=[{name:'Example',abbr:'ABC',server:1001,loot:[[520002,2]]}];
  await assert.rejects(save({raids}),/does not match/);
  assert.equal(await save({raids:[]}),0);
  await db.exec('begin');
  await db.exec(`update nova_evidence_private.train_cargo set robberies=1,
    cars=jsonb_set(cars,'{1,2}','[520002,2,2,0]')`);
  const cars=structuredClone(cargo.cars);
  cars[1][2]=[520002,2,2,0];
  const report={robberies:1,cars,raids};
  await assert.rejects(save({...report,raids:[{...raids[0],loot:[[520002,1]]}]}),/does not match/);
  await db.exec('rollback');
  await db.exec(`update nova_evidence_private.train_cargo set robberies=1,
    cars=jsonb_set(cars,'{1,2}','[520002,2,2,0]')`);
  assert.equal(await save(report),0);
  assert.equal(await save(report),0);
  assert.deepEqual((await call('train-history',manifest)).trips[0].cargo.raids,raids);
  await assert.rejects(save({...report,raids:[{...raids[0],name:'Different'}]}),/Conflicting robbery/);
  await assert.rejects(call('train-history',{...manifest,staffEmail:'other@test.invalid'}),/Access denied/);
  assert.equal((await db.query("select has_table_privilege('authenticated','nova_evidence_private.train_robbers','select') a")).rows[0].a,false);
  const beforeIndex=await call('train-history',manifest);
  const optimize=await fs.readFile(new URL('../supabase/migrations/20261216053000_train_manifest_index.sql',import.meta.url),'utf8');
  await db.exec("create index if not exists portal_player_uid on transfer_private.portal_records ((payload->>'sourceUid')) where kind='players'");
  await db.exec(optimize);await db.exec(optimize);
  assert.deepEqual(await call('train-history',manifest),beforeIndex);
  await assert.rejects(call('train-history',{...manifest,staffEmail:'other@test.invalid'}),/Access denied/);
  console.log('PASS: passengers are isolated from train assignments, schedule and rotation inputs.');
 }
 const weekSwap='2100-05-03';
 await saveTurns(weekSwap,[[0,'r4'],[2,'member',2]],'train-publish');
 const beforeSwap=await call('train-load',{week:weekSwap});
 assert.equal(beforeSwap.departuresSupported,true);
 const privateDraft=structuredClone(beforeSwap.published);
 privateDraft.rows[0].reason='Private note';
 await call('train-save',{week:weekSwap,draft:privateDraft,revision:1});
 const memberBeforeSwap=(await call('member-trains')).find(t=>t.week===weekSwap);
 assert.deepEqual(memberBeforeSwap.rows,beforeSwap.published.rows,'Re-saving a draft leaves the published Passport unchanged');
 const departures=Array.from({length:14},(_,i)=>i);
 [departures[0],departures[5]]=[5,0];
 const publishTimes=(overrides={})=>call('train-publish',{week:weekSwap,revision:2,departures,...overrides});
 await assert.rejects(publishTimes({revision:1}),/Another leader/);
 await assert.rejects(publishTimes({draft:privateDraft}),/published schedule/);
 await assert.rejects(publishTimes({departures:[1]}),/14 departures/);
 for(const bad of [1,14,-1,'5',null,2.1]){
  await assert.rejects(publishTimes({departures:[bad,...departures.slice(1)]}),/exactly once/);
 }
 const swapped=await publishTimes();
 assert.equal(swapped.revision,3);
 assert.equal(swapped.draft.rows[0].reason,'Private note');
 assert.equal(swapped.draft.rows[0].departureIndex,5);
 assert.deepEqual(swapped.published.rows,beforeSwap.published.rows.map((r,i)=>i===0||i===5?{...r,departureIndex:departures[i]}:r));
 const publicWeek=(await call('member-trains')).find(t=>t.week===weekSwap);
 assert.deepEqual(publicWeek.rows,swapped.published.rows);
 await saveTurns('2100-05-17',[[0,'r4']]);
 await assert.rejects(saveTurns('2100-05-10',[[0,'r4']]),/cooldown/);
 const kept=await call('train-save',{week:weekSwap,revision:3,draft:privateDraft});
 assert.equal(kept.draft.rows[0].departureIndex,5);
 privateDraft.rows[0].departureIndex=1;
 await assert.rejects(call('train-save',{week:weekSwap,revision:4,draft:privateDraft}),/exactly once/);
 const moveAsOf=(doc,today)=>db.query('select nova_evidence_private.train_departures($1,$1,$2,$3,$4)',[JSON.stringify(doc),JSON.stringify(departures),weekSwap,today]);
 await assert.rejects(moveAsOf(beforeSwap.published,'2100-05-04'),/Past days/);
 const attended=structuredClone(beforeSwap.published);
 attended.rows[0].status='completed';
 await assert.rejects(moveAsOf(attended,weekSwap),/attendance/);
 await testWeekLimits(db,call);
 // Upgrade weeks published under the former independent weekend policy in place.
 const weeklyAward=await fs.readFile(new URL('../supabase/migrations/20261228030000_train_one_weekly_award.sql',import.meta.url),'utf8');
 const beforeWeekly=await call('member-trains');
 await db.exec(weeklyAward);await db.exec(weeklyAward);
 assert.deepEqual(await call('member-trains'),beforeWeekly);
 const oldWeek='2100-02-01';
 await saveTurns(oldWeek,sameWeek,'train-save',2);
 await assert.rejects(saveTurns(oldWeek,[[0,'r4'],[5,'r4']],'train-save',3),/one Awards train per week/);
 await assert.rejects(saveTurns(oldWeek,[[0,'other'],[5,'other']],'train-publish',3),/one Awards train per week/);
 const first='2101-01-03',next='2101-01-10',later='2101-01-17';
 for(const action of ['train-save','train-publish']){
  await assert.rejects(saveTurns(first,[[0,'r4'],[5,'r4']],action),/one Awards train per week/);
  await assert.rejects(saveTurns(first,[[4,'other'],[6,'other']],action),/one Awards train per week/);
 }
 await saveTurns(first,[[0,'r4'],[5,'other'],[1,'member',2]],'train-publish');
 await saveTurns(next,[[5,'r4']],'train-publish');
 await saveTurns(later,[[0,'r4']]);
 const adjacent=(await call('train-load',{week:next})).adjacentAwards;
 assert.deepEqual(adjacent,[
  {week:first,day:0,playerKey:'r4',published:false},{week:first,day:5,playerKey:'other',published:false},
  {week:first,day:0,playerKey:'r4',published:true},{week:first,day:5,playerKey:'other',published:true},
  {week:later,day:0,playerKey:'r4',published:false}
 ]);
 await assert.rejects(saveTurns(next,[[0,'r4']],'train-save',1),/cooldown/);
 await assert.rejects(call('train-load',{week:next,staffEmail:'revoked@test.invalid'}),/Access denied/);
 assert.equal((await call('member-trains')).some(t=>t.week===later||'adjacentAwards' in t),false);
 console.log('PASS: one weekly Award, legacy published pairs, adjacent swap bookings, weekday cooldown and staff-only drafts.');
 // Rehearse the one-time publication against a disposable week and roster.
 const publishDecember=await fs.readFile(new URL('../supabase/migrations/20261214040100_train_week_dec14.sql',import.meta.url),'utf8');
 await db.exec('begin');
 await assert.rejects(db.exec(publishDecember),/Schedule changed|no rows/);
 await db.exec('rollback');
 const leaders=['Fritz is Back','extrageneity','COL Geo222','Sämanta','NikkiH86','Scalyharry','RaidARQN','Sunnyharry','LinschXx','Rubix003','JaynaTanaka','Lottikarott','Glass House','미스터MM'];
 const names=['COL Geo222','R i k a','Lord Voldemort7','Black Kais3r','Dookykid','BoomSab',null,'Cērbērus','MWgas','ஐଓCell ෆஐଓ','Lottikarott','Cheengchu','Glass House','CK 씨케이 斯基'];
 await db.exec("delete from transfer_private.portal_records where kind='players';update nova_evidence_private.train_settings set leadership_overrides='{}'");
 for(const name of new Set([...leaders,...names.filter(Boolean)])){
  const rank=name===leaders[1]?'R5':leaders.slice(0,12).includes(name)?'R4':'R3';
  await db.query("insert into transfer_private.portal_records values('players',$1,$2)",[name,JSON.stringify({name,alliance:'NvSP',allianceRank:rank})]);
 }
 const fixture={schemaVersion:2,mode:'win',rows:normalizeTrainRows().map(row=>({...row,reason:'Existing',vipName:'Fritz is Back'}))};
 await db.query("insert into nova_evidence_private.train_weeks(week,revision,draft,published) values('2026-12-14',10,$1,$1) on conflict(week) do update set draft=$1,published=$1,revision=10",[JSON.stringify(fixture)]);
 await db.exec(publishDecember);await db.exec(publishDecember);
 const resultDec=await call('train-load',{week:'2026-12-14'});
 assert.equal(resultDec.revision,11);
 assert.deepEqual(resultDec.published.rows.map(r=>r.name||null),names);
 assert.deepEqual(resultDec.leadershipOrder,leaders);
 assert.deepEqual(resultDec.draft,resultDec.published);
 assert.equal(resultDec.published.rows[8].reason,'Meteorite Ranking');
 console.log('PASS: departure identity, locks, private draft, Dec 14 publication and ordered leadership cycle.');
 const calendar=await fs.readFile(new URL("../supabase/migrations/20261222090700_train_timetable_date.sql",import.meta.url),"utf8");
 await db.exec(calendar);await db.exec(calendar);
 const clockSql=(await db.query("select prosrc from pg_proc where proname='nova_train_store'")).rows[0].prosrc;
 assert.ok(clockSql.includes("train_hold_over(least(today,w+6))"));
 assert.ok(clockSql.includes("train_departures(rec.published,rec.published,args->'departures',w,timetable_day)"));
 assert.equal((await call("train-load",{week:"2026-12-14"})).trainToday,new Date(Date.now()-26*3600000).toISOString().slice(0,10));
 await (await import("./train-times-postgres.mjs")).testDepartureTimes(db,call,saveTurns);
 const acl=(await db.query("select has_function_privilege('anon','public.nova_train_store(text,jsonb)','execute') a,has_function_privilege('service_role','public.nova_train_store(text,jsonb)','execute') s,has_function_privilege('authenticated','nova_evidence_private.train_with_vips(jsonb,jsonb,boolean)','execute') h")).rows[0];
 assert.deepEqual(acl,{a:false,s:true,h:false});
 console.log('PASS: idempotent migration, permissions, current roster, R4 exclusion/re-entry, past assignment preservation, VIP defaults/overrides/legacy saves, draft privacy, publishing, revisions, future attendance, single completion/Undo and atomic Rotation batches.');
} finally {await db.close();}

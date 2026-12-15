import assert from 'node:assert/strict';
import fs from 'node:fs';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
const read=file=>fs.readFileSync(new URL('../'+file,import.meta.url),'utf8');
const one=async sql=>(await db.query(sql)).rows[0].v;
try{
 await db.exec(`
 create role anon;create role authenticated;create role service_role;
 create schema nova_evidence_private;create schema transfer_private;create schema cron;
 create function cron.schedule(text,text,text) returns bigint language sql as $$select 1::bigint$$;
 create table transfer_private.portal_records(kind text,key text,payload jsonb,primary key(kind,key));
 create table nova_evidence_private.hub_staff(email text,status text,role text,alliances jsonb);
 create table nova_evidence_private.admin_identities(email text,player_key text);
 create table nova_evidence_private.member_absences(player_key text,start_date date,end_date date,cancelled boolean);
 create table nova_evidence_private.batches(id text,state text,notes jsonb);
 create table nova_evidence_private.published_scores(id serial,batch_id text,player_key text,alliance text,server text,
   metric text,period_type text,period_start date,score bigint,published_at timestamptz default now());
 create table nova_evidence_private.duel_week_strategy(week date,mode text);
 create table nova_evidence_private.pvp_workspace(alliance text,players jsonb,events jsonb);
 ${read('backend/member-intake.sql').match(/create or replace function nova_evidence_private\.is_current_nvsp\(p jsonb\)[\s\S]*?\$\$;/)[0]}
 create function public.nova_matching_store(action text,args jsonb) returns jsonb language sql as $$select '[]'::jsonb$$;
 revoke all on function public.nova_matching_store(text,jsonb) from public;
 grant execute on function public.nova_matching_store(text,jsonb) to service_role;
 insert into transfer_private.portal_records select 'players',i::text,jsonb_build_object('sourceUid','u'||i,
 'server','1616','alliance','NvSP','allianceRank',case when i=1 then 'R4' else 'R3' end) from generate_series(1,8) i;
 insert into nova_evidence_private.hub_staff values('lead','active','r4','["NvSP"]'),('helper','active','r4','["NvSP"]');
 insert into nova_evidence_private.admin_identities values('lead','1'),('helper','2');
 insert into nova_evidence_private.batches values('ok','approved','{}'),('bad','rejected','{}');
 insert into nova_evidence_private.duel_week_strategy values('2024-01-01','hold'),('2024-01-08','win');
 insert into nova_evidence_private.published_scores(batch_id,player_key,alliance,server,metric,period_type,period_start,score)
 values ('ok','1','NvSP','1616','vs','day','2024-01-01',7200000),
 ('ok','1','NvSP','1616','vs','day','2024-01-08',0),
 ('ok','2','NvSP','1616','vs','day','2024-01-01',12000000),
 ('ok','3','NvSP',null,'donations','week','2024-01-01',38500),
 ('ok','4','NvSP','1616','donations','week','2024-01-01',57750),
 ('ok','5','NvSP','1616','vs','week','2024-01-01',30000000),
 ('bad','5','NvSP','1616','vs','day','2024-01-01',1000),
 ('ok','5','NvSP','1616','vs','day','2024-01-02',0),
 ('ok','5','Other','1616','vs','day','2024-01-03',0);
 insert into nova_evidence_private.member_absences values ('5','2024-01-02','2024-01-02',false);
 insert into nova_evidence_private.pvp_workspace values('NvSP','{"u6":{"heroPower":1},"u7":{"heroPower":2}}',
 '{"a":{"mode":"desert","status":"done","date":"2024-01-01","scores":{"A":{"u6":100,"u7":10}}},
   "b":{"mode":"canyon","status":"done","date":"2024-01-08","noShows":["u6"],"absences":{"u6":{"kind":"noShow"}}}}');
 `);
 await db.exec(read('supabase/migrations/20261212001940_hub_roster_batch.sql'));
 const migration=read('supabase/migrations/20261212225747_roster_avr.sql');
 await db.exec(migration);await db.exec(migration);
 const rpc=email=>one(`select public.nova_matching_store('player-search','{"staffEmail":"${email}","operation":"roster-avr"}') v`);
 for(const who of ['helper','unknown'])assert.deepEqual(await rpc(who),{allowed:false});
 assert.equal((await rpc('lead')).allowed,true);
 assert.deepEqual(await one("select public.nova_matching_store('player-search','{}') v"),[]);
 const calc=date=>one("select nova_evidence_private.calculate_avr('"+date+"') v");
 const a=await calc('2024-01-01');
 assert.deepEqual(a['1'],{overall:97,recent:97,lifetime:97,weeks:1,deduction:0,meteorite:0});
 assert.equal(a['2'].overall,64.7);assert.equal(a['3'].overall,87.3);assert.equal(a['4'].overall,97);
 assert.equal(a['5'],undefined);assert.ok(a['6'].overall>a['7'].overall);assert.equal(a['8'],undefined);
 const b=await calc('2024-01-08');
 assert.equal(b['1'].weeks,2);assert.ok(b['1'].recent<b['1'].lifetime);
 assert.equal(b['6'].overall,65.7);
 const op=(action,operation,extra={})=>one("select public.nova_matching_store('"+action+"','"+JSON.stringify({staffEmail:'lead',playerKey:'1',operation,...extra})+"') v");
 const add=(category,day,extra={})=>op('save-review','avr-add',{category,day,...extra});
 const today=await one("select (now() at time zone 'Etc/GMT+2')::date::text v");
 assert.equal((await add('dm',today,{staffEmail:'helper'})).allowed,false);
 assert.equal((await add('dm',today)).changed,true);
 assert.equal((await add('dm',today)).changed,false);
 const second=await add('announcement',today);assert.equal(second.entries.filter(item=>!item.automatic).length,2);
 assert.equal((await rpc('lead')).ratings['1'].deduction,4);
 const yesterday=await one("select ((now() at time zone 'Etc/GMT+2')::date-1)::text v");
 await add('dm',yesterday);
 assert.equal((await rpc('lead')).ratings['1'].deduction,6.47);
 const history=await op('player-search','avr-history');
 assert.ok(history.entries.some(item=>item.automatic&&item.category==='vs'&&item.value===0));
 assert.ok((await op('player-search','avr-history',{playerKey:'6'})).entries.some(item=>item.category==='canyon-absent'));
 for(const item of history.entries.filter(item=>!item.automatic))assert.ok((await op('save-review','avr-undo',{id:item.id})).changed);
 assert.ok((await op('player-search','avr-history')).entries.every(r=>r.automatic||r.reversed));
 assert.equal((await rpc('lead')).ratings['1'].deduction,0);
 await db.exec(`insert into nova_evidence_private.meteorite_results values
 ('2024-01-06',1,'alliance',1,'NvSP','Nova Sapphire','123456',null,null),
 ('2024-01-06',1,'player',1,'NvSP','Test','1.1M','1616','1'),
 ('2024-01-06',2,'player',100,'NvSP','Test','900.1K','1616','1'),
 ('2024-01-06',2,'player',1,'Other','Test 2','1.5M','1616','2');`);
 assert.equal((await calc('2024-01-05'))['1'].meteorite,0);
 assert.equal((await calc('2024-01-06'))['1'].meteorite,3);
 assert.equal((await calc('2024-01-06'))['2'].meteorite,0);
 assert.equal((await op('player-search','meteorite')).results.length,2);
 assert.equal((await op('player-search','meteorite',{playerKey:null})).results.length,4);
 assert.equal((await op('player-search','meteorite',{staffEmail:'unknown'})).allowed,false);
 const load=read('backend/meteorite-import.sql');
 const upload=rows=>db.query(load,['2024-01-13',JSON.stringify(rows)]);
 const entry={rd:1,rank:1,tag:'NvSP',name:'Nova Sapphire',score:'555000'};
 await assert.rejects(upload([entry,{...entry,key:'stale',server:'1616'}]));
 assert.equal((await upload([entry])).rows.length,1);
 await assert.rejects(upload([entry]));
 const before=await rpc('lead');
 await db.exec("update nova_evidence_private.published_scores set score=7200000 where player_key='1';select nova_evidence_private.capture_avr()");
 const after=await rpc('lead');
 assert.equal(before.ratings['1'].overall,after.ratings['1'].previous+3);
 assert.ok(after.ratings['1'].overall>after.ratings['1'].previous);
 const stormMigration=read('supabase/migrations/20261212233357_storm_participation.sql');
 await db.exec("alter table nova_evidence_private.pvp_workspace add column settings jsonb default '{}'");
 await db.exec(stormMigration);await db.exec(stormMigration);
 assert.equal((await one('select count(*)::int v from nova_evidence_private.avr_storm_roster')),0);
 const decay=read('supabase/migrations/20261212234315_storm_decay.sql');
 await db.exec(decay);await db.exec(decay);
 const weight=age=>one('select nova_evidence_private.storm_weight('+age+')::float v');
 for(const [day,value] of [[0,1],[7,.5],[14,.25],[30,.10],[90,.05],[180,.02],[999,.02]])assert.equal(await weight(day),value);
 assert.equal((await calc('2024-01-15'))['6'].deduction,2.5);
 assert.equal((await calc('2024-01-22'))['6'].deduction,1.25);
 assert.equal((await calc('2026-12-07'))['6'].deduction,.1);
 const shield=await add('shield','2024-01-03',{playerKey:'6'});
 assert.equal(shield.changed,true);
 assert.equal((await calc('2026-12-07'))['6'].deduction,.25); // 5% of the shield plus 2% of the no-show.

 assert.equal((await add('shield','2024-01-03',{playerKey:'6'})).changed,false);
 assert.ok((await add('shield','2099-01-01')).error);
 await op('save-review','avr-undo',{playerKey:'6',id:shield.entries.find(r=>r.category==='shield').id});
 // Never use old scores, even for Lifetime, shortfalls or a late import.
 await db.exec(`insert into nova_evidence_private.published_scores(batch_id,player_key,alliance,server,metric,period_type,period_start,score)
 values ('ok','1','NvSP','1616','donations','week','2026-11-30',0),
 ('ok','1','NvSP','1616','vs','day','2026-12-05',0),
 ('ok','1','NvSP','1616','vs','day','2026-12-07',7200000),
 ('ok','1','NvSP','1616','donations','week','2026-12-07',57750),
 ('ok','2','NvSP','1616','vs','day','2026-12-07',0),
 ('ok','2','NvSP','1616','donations','week','2026-12-07',38499)`);
 assert.equal((await calc('2026-12-06'))['1'],undefined);
 const first=await calc('2026-12-07');
 assert.equal(first['1'].weeks,1);
 assert.equal(first['1'].recent,100);assert.equal(first['1'].lifetime,100);
 assert.equal(first['3'],undefined);
 assert.deepEqual(await one("select nova_evidence_private.calculate_avr('2026-12-07','1') v"),[]);
 assert.deepEqual((await one("select nova_evidence_private.calculate_avr('2026-12-07','2') v")).map(x=>x.category),['donations','vs']);
 if(today>='2026-12-07'&&today<'2026-12-14')assert.equal((await rpc('lead')).ratings['1'].previous,null);
 // Verify a complete future signup window using synthetic game days.
 const future=await one("select (current_date+14)::text v");
 await db.exec("update transfer_private.portal_records set payload=payload||'{\"memberIntake\":{\"squads\":[{\"power\":12345678}]}}'::jsonb");
 const players=Object.fromEntries(Array.from({length:8},(_,i)=>['u'+(i+1),{inAlliance:true,heroPower:100+i}]));
 const event={mode:'desert',date:future,status:'planning',registrations:{u2:'A',u3:null,u4:'B'},teams:{A:{start:['u2'],sub:[]},B:{start:[],sub:[]}},out:['u3']};
 const save=async events=>db.query('update nova_evidence_private.pvp_workspace set events=$1::jsonb,players=$2::jsonb',[JSON.stringify(events),JSON.stringify(players)]);
 const missed=async()=> (await db.query('select k from nova_evidence_private.avr_missed_signups($1) order by k',[future])).rows.map(r=>r.k);
 await save({new:event});
 assert.equal(Number(await one("select s1 v from nova_evidence_private.avr_storm_roster where player_key='1'")),12345678);
 assert.deepEqual(await missed(),[]);
 delete event.registrations.u4; // A signup removed afterwards is still an attempt.
 players.u5.inAlliance=false;await save({new:event});players.u5.inAlliance=true;
 event.status='done';event.noShows=['u6'];event.attended=['u7'];
 await save({new:event});
 assert.deepEqual(await missed(),['1','8']);
 await db.query("insert into nova_evidence_private.member_absences values ('8',$1,$1,false)",[future]);
 const stormHistory=async key=> (await db.query('select nova_evidence_private.calculate_avr($1,$2) v',[future,key])).rows[0].v;
 assert.ok((await stormHistory('1')).some(e=>e.category==='desert-signup'));
 assert.ok(!(await stormHistory('8')).some(e=>e.category==='desert-signup'));
 assert.equal((await calc(future))['1'].deduction,1);
 event.registrations.u1='B';await save({new:event});
 assert.equal((await calc(future))['1'].deduction,0);
 // One try across two team drafts protects both. Neither can charge twice.
 const split={...event,mode:'canyon',teamIds:['A'],status:'planning',registrations:{u2:'A'}};
 const splitB={...split,teamIds:['B'],registrations:{u1:'B'},teams:{B:{start:['u1']}}};
 await save({east:split,west:splitB});
 split.status='done';await save({east:split,west:splitB});
 assert.deepEqual(await missed(),[]);
 splitB.status='done';await save({east:split,west:splitB});
 assert.deepEqual(await missed(),['4','5','8']);
 assert.equal((await stormHistory('4')).filter(e=>e.category==='canyon-signup').length,1);
 // Nine scored peers. The strongest scorer is closest by hero power alone,
 // but farthest by Squad 1, so a power-aware comparison should score higher.
 await db.exec(`insert into transfer_private.portal_records
   select 'players',i::text,jsonb_build_object('sourceUid','u'||i,'server','1616','alliance','NvSP',
   'memberIntake','{"squads":[{"power":12345678}]}'::jsonb) from generate_series(9,10) i;
   update transfer_private.portal_records set payload=jsonb_set(payload,'{memberIntake,squads,0,power}','99999999') where key='2'`);
 players.u9={inAlliance:true,heroPower:108};players.u10={inAlliance:true,heroPower:109};
 const field={...event,status:'planning',noShows:[],out:[],scores:{A:Object.fromEntries(Object.keys(players).map(u=>[u,u==='u2'?30:u==='u1'?20:10]))}};
 await save({field});field.status='done';await save({field});
 const withSquad=(await calc(future))['1'].overall;
 await db.exec('update nova_evidence_private.avr_storm_roster set s1=null');
 assert.ok(withSquad>(await calc(future))['1'].overall);
 // Loyalty starts at launch for the current roster, independently of old join dates or scores.
 const migration219=read('supabase/migrations/20261212235015_avr_loyalty_start.sql');
 const role=read('supabase/migrations/20261212234152_r3_plus_rank.sql').split('-- All imports')[0];
 await db.exec(`create table nova_evidence_private.r3_plus(player_key text primary key,enabled boolean);
 insert into nova_evidence_private.r3_plus values('2',true),('3',false);
 update transfer_private.portal_records set payload=payload||'{"allianceJoinedAt":"2020-01-01"}' where key='2';
 ${role}commit;`);
 await db.exec(migration219);await db.exec(migration219);
 const launch=await calc('2026-12-12');
 assert.equal(launch['2'].loyaltyStart,'2026-12-12');
 assert.equal(launch['2'].loyaltyDays,0);
 assert.equal(launch['2'].parts.recent.volunteer,2);
 assert.equal(launch['1'].parts.lifetime.volunteer,2);
 assert.equal(launch['1'].overall,100);
 assert.equal(launch['2'].parts.recent.loyalty,0);
 assert.equal((await calc('2027-03-13'))['2'].parts.recent.loyalty,1.5);
 assert.equal((await calc('2028-01-01'))['2'].parts.lifetime.loyalty,3);
 assert.equal((await calc('2026-12-07'))['2'].parts.recent.loyalty,0);
 assert.equal(launch['2'].entries.filter(e=>e[0]==='2026-12-07').length,2);
 assert.deepEqual(await op('player-search','avr-history',{includeRanking:true,staffEmail:'helper'}),{allowed:false});
 assert.equal((await rpc('lead')).ratings['2'].parts,undefined);
 await db.exec("update nova_evidence_private.r3_plus set enabled=false where player_key='2'");
 assert.equal((await calc('2026-12-12'))['2'].recent,launch['2'].recent-2);
 await db.exec("update transfer_private.portal_records set payload=payload||'{\"allianceRank\":\"R5\"}' where key='2'");
 assert.equal((await calc('2026-12-12'))['2'].parts.lifetime.volunteer,2);
 await db.exec(`insert into nova_evidence_private.avr_weekly(week,ratings)
 values('2026-12-14','{"1":{"recent":91,"lifetime":70},"2":{"recent":91,"lifetime":88},"3":{"recent":95,"lifetime":40}}')
 on conflict(week) do update set ratings=excluded.ratings;`);
 const timeline=await one("select nova_evidence_private.avr_timeline('2','2026-12-16') v");
 assert.equal(timeline.length,2);assert.equal(timeline[0].week,'2026-12-14');
 assert.equal(timeline[1].week,'2026-12-07');assert.equal(timeline[1].through,'2026-12-13');
 assert.equal(timeline[1].recentRank,2);assert.equal(timeline[1].lifetimeRank,1);
 assert.equal(timeline[0].parts.recent.volunteer,2);
 assert.equal(await one("select has_table_privilege('anon','nova_evidence_private.avr_service','select') v"),false);
 assert.equal(await one("select has_function_privilege('authenticated','nova_evidence_private.avr_timeline(text,date)','execute') v"),false);
 await db.exec(`insert into transfer_private.portal_records values ('players','late','{"server":"1616","alliance":"Other"}');
 update transfer_private.portal_records set payload=payload||'{"alliance":"NvSP"}' where key='late';`);
 const currentStart=()=>one("select started::text v from nova_evidence_private.avr_service where player_key='late' and ended is null");
 assert.equal(await currentStart(),today<'2026-12-12'?'2026-12-12':today);
 await db.exec(`update transfer_private.portal_records set payload=payload||'{"name":"New name"}' where key='late';
 update transfer_private.portal_records set payload=payload||'{"alliance":"Other"}' where key='late';`);
 assert.equal(await one("select count(*)::int v from nova_evidence_private.avr_service where player_key='late' and ended is null"),0);
 await db.exec("update transfer_private.portal_records set payload=payload||'{\"alliance\":\"NvSP\"}' where key='late'");
 assert.equal(await one("select count(*)::int v from nova_evidence_private.avr_service where player_key='late'"),1);
 await db.exec(`update nova_evidence_private.avr_service set ended='2026-12-19' where player_key='2';
 insert into nova_evidence_private.avr_service values('2','2026-12-26',null);`);
 assert.equal((await calc('2026-12-30'))['2'].loyaltyDays,11);
 assert.equal((await op('player-search','avr-history',{includeRanking:true})).allowed,true);
 const migration222=read('supabase/migrations/20261213001241_leadership_penalties.sql');
 await db.exec("alter table nova_evidence_private.admin_identities add column display_name text; update nova_evidence_private.admin_identities set display_name=case when email='lead' then 'Captain' else 'Deputy' end");
 const baseline=await calc('2026-12-12');
 await db.exec(migration222);await db.exec(migration222);
 assert.deepEqual(await calc('2026-12-12'),baseline);
 const board=(extra={})=>op('player-search','avr-history',{leadership:true,playerKey:undefined,...extra});
 assert.deepEqual(await board({staffEmail:'unknown'}),{allowed:false});
 assert.deepEqual(await board({accessOnly:true}),{allowed:true});
 assert.deepEqual(await add('shield',today,{leadership:true,playerKey:'missing'}),{allowed:false});
 const saved=await add('shield',today,{leadership:true,recordedBy:'Fake'});
 assert.equal(saved.changed,true);assert.ok(saved.players.some(p=>p.key==='1'));
 const incident=saved.entries.find(e=>e.playerKey==='1'&&e.category==='shield'&&!e.reversed);
 assert.equal(incident.recordedBy,'Captain');assert.ok(incident.recordedAt);
 assert.equal((await add('shield',today,{leadership:true})).changed,false);
 assert.equal((await op('save-review','avr-undo',{leadership:true,playerKey:'2',id:incident.id})).changed,false);
 await db.exec("update nova_evidence_private.admin_identities set display_name='New' where email='lead'");
 const undone=await op('save-review','avr-undo',{leadership:true,staffEmail:'helper',id:incident.id});
 const audit=undone.entries.find(e=>e.id===incident.id);
 assert.equal(audit.recordedBy,'Captain');assert.equal(audit.reversedBy,'Deputy');assert.ok(audit.reversedAt);
 assert.equal((await op('player-search','avr-history')).entries.find(e=>e.id===incident.id).reversedBy,'Deputy');
 const auto=await one("select nova_evidence_private.avr_result('2026-12-12',null,true) v");
 assert.ok(auto.length);
 for(const {playerKey,...row} of auto){
  assert.ok(playerKey);
  assert.ok((await one("select nova_evidence_private.calculate_avr('2026-12-12','"+playerKey+"') v")).some(r=>JSON.stringify(r)===JSON.stringify(row)));
 }
 assert.equal(await one("select has_function_privilege('authenticated','nova_evidence_private.avr_result(date,text,boolean)','execute') v"),false);
 const migration226=read('supabase/migrations/20261213011201_avr_policy_versions.sql');
 await db.exec("update nova_evidence_private.hub_staff set role='master' where email='lead'");
 const original=await calc('2026-12-12');
 const originalToday=await calc(today);
 const checkpoint=await one("select jsonb_agg(to_jsonb(w) order by week) v from nova_evidence_private.avr_weekly w");
 await db.exec(migration226);await db.exec(migration226);
 assert.deepEqual(await calc('2026-12-12'),original);
 assert.deepEqual(await calc(today),originalToday);
 const policy=(operation='avr-policy',args={})=>op(['avr-policy','avr-preview'].includes(operation)?'player-search':'save-review',operation,args);
 const start=await policy();
 assert.equal(start.owner,true);assert.equal(start.version,1);assert.equal(start.settings.recent,65);
 assert.equal((await policy('avr-policy',{staffEmail:'helper'})).owner,false);
 assert.deepEqual(await policy('avr-policy',{staffEmail:'unknown'}),{allowed:false});
 assert.equal(await one("select has_table_privilege('authenticated','nova_evidence_private.avr_policy','select') v"),false);
 assert.equal(await one("select has_function_privilege('anon','nova_evidence_private.avr_settings(jsonb)','execute') v"),false);
 const proposal={base:1,staffEmail:'helper',settings:{...start.settings,recent:40,volunteer:11,shield:6,vs:63,storm:12}};
 const preview=await policy('avr-preview',proposal);
 assert.ok(preview.preview.some(r=>r.before!==r.after));
 assert.equal((await policy()).history.length,1);
 assert.deepEqual(await calc(today),originalToday);
 for(const bad of [{recent:105},{vs:0},{stormEvents:0},{dm:-1},{loss:0.2},{other:1},{shield:null}]){
  assert.equal((await policy('avr-propose',{...proposal,settings:{...proposal.settings,...bad}})).invalid,true);
 }
 await db.exec('begin');
 const request=await policy('avr-propose',proposal);
 const pending=request.history.find(p=>!p.version);
 assert.ok(pending.id);assert.equal(request.version,1);
 assert.equal((await policy('avr-propose',proposal)).history.length,2);
 const decide={base:1,id:pending.id,settings:proposal.settings};
 assert.deepEqual(await policy('avr-approve',{...decide,owner:true,staffEmail:'helper'}),{allowed:false});
 assert.deepEqual(await policy('avr-reject',{...decide,staffEmail:'helper'}),{allowed:false});
 assert.equal((await policy('avr-approve',{...decide,settings:start.settings})).conflict,true);
 assert.equal((await policy('avr-approve',decide)).version,2);
 assert.equal((await rpc('lead')).recentWeight,40);
 assert.notDeepEqual(await calc(today),originalToday);
 assert.equal((await policy('avr-approve',decide)).conflict,true);
 assert.equal((await policy('avr-propose',proposal)).conflict,true);
 assert.deepEqual(await policy('avr-propose',{base:2,restore:1,staffEmail:'helper'}),{allowed:false});
 const rollback=await policy('avr-propose',{base:2,restore:1});
 const restore=rollback.history.find(p=>p.restore===1);
 assert.equal(rollback.version,2);
 assert.equal((await policy('avr-approve',{id:restore.id,base:2,settings:restore.settings})).version,3);
 assert.deepEqual(await calc(today),originalToday);
 assert.deepEqual(await one("select jsonb_agg(to_jsonb(w) order by week) v from nova_evidence_private.avr_weekly w"),checkpoint);
 const another=(await policy('avr-propose',{...proposal,base:3})).history.find(p=>!p.version);
 const rejected=await policy('avr-reject',{base:3,id:another.id,settings:another.settings});
 assert.equal(rejected.version,3);assert.ok(rejected.history.find(p=>p.id===another.id).decided);
 console.log('AVR settings baseline, private preview, signed-in owner gate, validation, stale writes, approval, rejection and rollback passed.');
 await db.exec('rollback');
 // Contribution rules stay in a pending proposal until owner approval.
 const historyCount=(await policy()).history.length;
 const migration228=read('supabase/migrations/20261213013800_avr_contribution_rules.sql');
 await db.exec(migration228);await db.exec(migration228);
 const api=(operation,args={})=>policy(operation,{scoringRules:2,...args});
 const staged=await policy();
 assert.equal(staged.scoringRules,2);
 assert.equal(staged.history.length,historyCount+1);
 const suggestion=staged.history.find(r=>r.proposer==='Nova');
 const candidate={base:1,id:suggestion.id,settings:suggestion.settings};
 assert.deepEqual(candidate.settings,{...start.settings,progressiveWin:1,neutralStorm:1});
 assert.deepEqual(await calc('2026-12-12'),original);
 assert.deepEqual(await policy('avr-approve',candidate),{conflict:true});
 assert.deepEqual(await api('avr-approve',{...candidate,staffEmail:'helper'}),{allowed:false});
 assert.equal((await api('avr-preview',candidate)).allowed,true);
 for(const bad of [{neutralStorm:true},{progressiveWin:2},{neutralStorm:0},{unknown:1}]){
  assert.equal((await api('avr-propose',{base:1,settings:{...candidate.settings,...bad}})).invalid,true);
 }
 await db.exec(`insert into nova_evidence_private.duel_week_strategy values('2026-12-07','win');
 insert into nova_evidence_private.published_scores(batch_id,player_key,alliance,server,metric,period_type,period_start,score)
 select 'ok',key,'NvSP','1616','vs','day','2026-12-07',score from
 (values ('3',7200000),('4',14400000),('5',21600000),('6',31000000),('7',7199999)) x(key,score)`);
 const measured=(await calc(future))['1'].parts.recent.storm;
 const baseScores=await calc('2026-12-12');
 assert.equal((await api('avr-approve',candidate)).version,2);
 const afterEvent=(await calc(future))['1'].parts.recent;
 assert.ok(measured>0);
 assert.equal(afterEvent.storm,measured);
 assert.equal(afterEvent.stormBaseline,undefined);
 const updated=await calc('2026-12-12');
 assert.deepEqual(Object.keys(updated),Object.keys(baseScores));
 for(const k of Object.keys(updated)){
  for(const prop of ['weeks','entries','deduction','meteorite'])assert.deepEqual(updated[k][prop],baseScores[k][prop]);
 }
 for(const period of ['recent','lifetime']){
  const parts=k=>updated[k].parts[period];
  assert.equal(parts('3').stormBaseline,true);
  assert.equal(parts('3').storm,15.38);
  assert.equal(parts('3').vs,47.32);
  assert.equal(parts('3').strategy,0);
  assert.equal(parts('4').strategy,11.83);
  assert.equal(parts('5').strategy,23.66);
  assert.equal(parts('6').strategy,23.66);
  assert.equal(parts('7').vs,0);
  assert.equal(parts('7').strategy,0);
 }
 await db.exec("update nova_evidence_private.duel_week_strategy set mode='hold' where week='2026-12-07'");
 const held=await calc('2026-12-12');
 assert.equal(held['3'].parts.recent.strategy,23.66);
 assert.equal(held['4'].parts.recent.strategy,0);
 await db.exec("update nova_evidence_private.duel_week_strategy set mode='win' where week='2026-12-07'");
 const old=(await api('avr-propose',{base:2,restore:1})).history.find(r=>r.restore===1&&r.base===2);
 assert.equal((await api('avr-approve',{id:old.id,base:2,settings:old.settings})).version,3);
 assert.deepEqual(await calc('2026-12-12'),baseScores);
 assert.deepEqual(await one("select jsonb_agg(to_jsonb(w) order by week) v from nova_evidence_private.avr_weekly w"),checkpoint);
 console.log('Pending contribution rules, Win thresholds, Save behavior, history and rollback passed.');
 const siegeMigration=read('supabase/migrations/20261213022600_zombie_siege.sql');
 await db.exec(siegeMigration);await db.exec(siegeMigration);
 const v3=(operation,args={})=>policy(operation,{scoringRules:3,...args});
 const latest=await policy();
 assert.equal(latest.scoringRules,3);
 const suggestions=latest.history.filter(x=>!x.version&&!x.decided&&x.base===3);
 assert.equal(suggestions.length,1);
 const z={base:3,settings:suggestions[0].settings,id:suggestions[0].id};
 assert.equal(z.settings.siegePass,1);
 assert.equal(z.settings.siegeMiss,2);
 assert.equal((await api('avr-approve',z)).conflict,true);
 assert.deepEqual(await v3('avr-approve',{...z,staffEmail:'helper'}),{allowed:false});
 for(const bad of [0,21,-1,0.5,'2',true,null]){
  assert.equal((await v3('avr-preview',{...z,settings:{...z.settings,siegePass:bad}})).invalid,true);
 }
 assert.deepEqual(await calc('2026-12-12'),baseScores);
 const siegeImport=read('backend/zombie-siege-import.sql');
 const insertReport=async(day,waves,rows,hash)=>(await db.query(siegeImport,[
   JSON.stringify({day,time:'23:00',waves,count:rows.length,stronghold:12,sha256:hash.repeat(64)}),
   JSON.stringify(rows.map(([id,wave],i)=>[i+1,id,'Test '+id,wave,1234,5]))])).rows[0];
 await db.exec("update transfer_private.portal_records set payload=payload||jsonb_build_object('name','Test '||key) where kind='players'");
 const reports=()=>v3('avr-policy',{report:'siege'});
 assert.equal((await reports()).event,null);
 assert.equal((await insertReport('2026-12-12',20,[['missing',20]],'b')).saved,0);
 assert.equal((await insertReport('2026-12-12',20,[['3',19]],'b')).saved,0);
 await assert.rejects(insertReport('2026-12-12',40,[['3',20],['3',20]],'b'));
 assert.equal((await insertReport('2026-12-12',35,[['3',20],['4',15],['5',0]],'b')).saved,3);
 assert.equal(await one("select has_table_privilege('authenticated','nova_evidence_private.siege_results','select') v"),false);
 assert.deepEqual(await v3('avr-policy',{report:'siege',staffEmail:'unknown'}),{allowed:false});
 const eventMigration=read('supabase/migrations/20261215070000_nvsp_event_history.sql');
 await db.exec(eventMigration);await db.exec(eventMigration);
 const historyOp=()=>v3('avr-policy',{report:'event-history'});
 const sendEvents=async data=>(await db.query('select nova_evidence_private.import_event_mail($1::jsonb) v',[JSON.stringify(data)])).rows[0].v;
 const mgMail={kind:'mg',mail:'1'.repeat(32),received:'2021-01-02T01:00:00Z',day:'2021-01-01',count:1,total:90000000000,
  rows:[{player_uid:'9876543210987654321',player_name:'Former member',source_rank:1,damage:90000000000,attacks:9,mvp:1}]};
 const siegeMail={kind:'siege',mail:'2'.repeat(32),received:'2021-01-03T01:00:00Z',day:'2021-01-02',count:1,total:0,stronghold:12,
  rows:[{player_uid:'9876543210987654321',player_name:'New name',source_rank:1,wave:0,power:1234}]};
 assert.deepEqual(await v3('avr-policy',{report:'event-history',staffEmail:'unknown'}),{allowed:false});
 assert.equal(await one("select has_table_privilege('anon','nova_evidence_private.event_mail_rows','select') v"),false);
 assert.equal(await one("select has_function_privilege('authenticated','nova_evidence_private.import_event_mail(jsonb)','execute') v"),false);
 await assert.rejects(sendEvents([mgMail,{...siegeMail,total:20}]),/Check ranks/);
 assert.equal((await historyOp()).reports.length,0);
 assert.deepEqual(await sendEvents([mgMail,siegeMail]),{inserted:2,unchanged:0});
 assert.deepEqual(await sendEvents([siegeMail,mgMail]),{inserted:0,unchanged:2});
 await assert.rejects(sendEvents([{...mgMail,rows:[{...mgMail.rows[0],attacks:18}]}]),/Conflicting/);
 const mailHistory=await historyOp();
 assert.equal(mailHistory.reports[0].rows[0].wave,0);
 assert.equal(mailHistory.reports[1].rows[0].uid,mgMail.rows[0].player_uid);
 assert.equal(mailHistory.reports[1].rows[0].key,undefined);
 assert.equal(mailHistory.reports[1].time,'23:00:00');
 assert.equal((await reports()).event.waves,35);
 const standingsMigration=read('supabase/migrations/20261215095000_event_standings.sql');
 await db.exec(standingsMigration);await db.exec(standingsMigration);
 const sendRankings=async data=>(await db.query('select nova_evidence_private.import_standings($1::jsonb) v',[JSON.stringify(data)])).rows[0].v;
 const street={kind:'street',mail:'3'.repeat(32),day:'2021-01-01',received:'2021-01-01T02:00:00Z',meta:{},
  rows:[{uid:'9998887776665554443',name:'River',rank:1,score:12000,tag:'NvSP'}]};
 const server={...street,kind:'server',mail:'4'.repeat(32)};
 const archive=()=>v3('avr-policy',{report:'standings-street'});
 assert.equal(await one("select has_table_privilege('authenticated','nova_evidence_private.event_standings','select') v"),false);
 assert.equal(await one("select has_function_privilege('anon','nova_evidence_private.import_standings(jsonb)','execute') v"),false);
 assert.deepEqual(await v3('avr-policy',{report:'standings-street',staffEmail:'unknown'}),{allowed:false});
 for(const replacement of [{uid:123},{rank:2},{tag:'Other'},{score:-1}]){
  await assert.rejects(sendRankings([{...street,rows:[{...street.rows[0],...replacement}]}]),/Review standings/);
 }
 assert.equal(await sendRankings([street,server]),2);
 assert.equal(await sendRankings([server,street]),0);
 await assert.rejects(sendRankings([{...street,rows:[{...street.rows[0],score:40}]}]),/Conflicting/);
 assert.equal((await archive()).reports.length,2);
 assert.deepEqual((await archive()).reports[0].rows,street.rows);
 assert.deepEqual((await v3('avr-policy',{report:'standings-canyon'})).reports,[]);
 assert.deepEqual(await historyOp(),mailHistory);
 const beforeSiege=await calc('2026-12-12');
 assert.equal(beforeSiege['3'].overall,baseScores['3'].overall);
 assert.equal(beforeSiege['4'].deduction,baseScores['4'].deduction);
 assert.equal((await v3('avr-preview',z)).allowed,true);
 assert.equal((await v3('avr-approve',z)).version,4);
 const rated=await calc('2026-12-12');
 assert.equal(rated['3'].parts.recent.siege,1);
 assert.equal(rated['4'].parts.lifetime.siege,0);
 assert.equal(rated['4'].deduction,baseScores['4'].deduction+2);
 assert.equal(rated['5'].deduction,baseScores['5'].deduction+2);
 assert.deepEqual(rated['6'],baseScores['6']);
 assert.equal(rated['4'].entries.filter(x=>x[1]==='siege'&&x[2]===15).length,1);
 const misses=async()=>one("select nova_evidence_private.avr_result('2026-12-12',null,true) v");
 assert.deepEqual((await misses()).filter(x=>x.category==='siege-miss').map(x=>x.value).sort(),[0,15]);
 await db.exec("insert into nova_evidence_private.member_absences values('4','2026-12-12','2026-12-12',false)");
 assert.equal((await misses()).filter(x=>x.category==='siege-miss').length,1);
 assert.equal((await calc('2026-12-12'))['4'].deduction,baseScores['4'].deduction);
 if(today>='2026-12-12'){
  const event=(await reports()).event;
  assert.equal(event.time,'23:00');assert.equal(event.rows[1].excused,true);
 }
 await insertReport('2026-12-11',15,[['5',15]],'a');
 assert.equal((await calc('2026-12-12'))['5'].deduction,4.47);
 await insertReport('2026-12-02',0,[['3',0]],'c');
 for(let i=0;i<7;i++){
  const date='2026-12-'+String(i+3).padStart(2,'0');
  await insertReport(date,20,[['3',20]],String(i));
 }
 const mixed=(await calc('2026-12-12'))['3'];
 assert.equal(mixed.parts.recent.siege,1);
 assert.equal(mixed.parts.lifetime.siege,0.89);
 assert.equal(mixed.deduction,1.73);
 const restoreZ=(await v3('avr-propose',{base:4,restore:3})).history.find(r=>r.restore===3);
 assert.equal((await v3('avr-approve',{base:4,id:restoreZ.id,settings:restoreZ.settings})).version,5);
 assert.equal((await calc('2026-12-12'))['5'].deduction,baseScores['5'].deduction);
 assert.equal((await misses()).filter(x=>x.category==='siege-miss').length,0);
 assert.deepEqual(await one("select jsonb_agg(to_jsonb(w) order by week) v from nova_evidence_private.avr_weekly w"),checkpoint);
 console.log('Siege reports, matching, visibility, optional scoring, excused results, repeats and rollback passed.');
 const donationChange=read('supabase/migrations/20261213025642_donation_week_35000.sql').split('-- Update only')[0];
 await db.exec(donationChange);await db.exec(donationChange);
 const donationMisses=async()=>(await misses()).filter(x=>x.category==='donations');
 const donationPoints=async total=>{
  await db.query("update nova_evidence_private.published_scores set score=$1 where player_key='2' and metric='donations' and period_start='2026-12-07'",[total]);
  return (await calc('2026-12-12'))['2'].parts.recent.donations;
 };
 await donationPoints(34999);assert.ok((await donationMisses()).some(x=>Number(x.value)===34999));
 const met=await donationPoints(35000);
 assert.ok(!(await donationMisses()).some(x=>Number(x.value)===35000));
 const extra=await donationPoints(38500),cap=await donationPoints(52500);
 assert.ok(met>0&&extra>met&&cap>extra);
 assert.ok(Math.abs(met/cap-0.9)<0.001);
 assert.equal(await donationPoints(58000),cap);
 assert.deepEqual(await one("select jsonb_agg(to_jsonb(w) order by week) v from nova_evidence_private.avr_weekly w"),checkpoint);
 console.log('Donation boundary, proportional credit and unchanged history passed.');
 await db.exec(`create function nova_evidence_private.nova_matching_store_before_hardsave(action text,args jsonb) returns jsonb language plpgsql as $$
 declare result jsonb;
 begin
 select coalesce(jsonb_agg(item),'[]'::jsonb) into result from(select jsonb_build_object('totalCount',count(*) over(),'membershipEvents','[]'::jsonb,'key',key) item from transfer_private.portal_records where kind='players') x;
 return result;
 end $$`);
 await db.exec(`create function nova_evidence_private.bounty_before_overview(action text,args jsonb) returns jsonb language plpgsql as $$
 declare result jsonb:='{}';history jsonb:='[]';
 begin
 return result||jsonb_build_object('hr',history);
 end $$`);
 const serviceChange=read('supabase/migrations/20261214025900_score_membership.sql');
 await db.exec(serviceChange);await db.exec(serviceChange);
 assert.equal(await donationPoints(34999)>0,true);
 assert.ok((await donationMisses()).some(x=>Number(x.value)===34999),'launch roster keeps full prior history');
 await db.exec(`insert into transfer_private.portal_records values('players','new','{"alliance":"NvSP","server":"1616","allianceRank":"R3"}');
 update nova_evidence_private.avr_service set started='2026-12-16' where player_key='new';
 insert into nova_evidence_private.published_scores(batch_id,player_key,alliance,server,metric,period_type,period_start,score)
 values ('ok','new','NvSP','1616','donations','week','2026-12-14',800),
 ('ok','new','NvSP','1616','vs','day','2026-12-14',0),
 ('ok','new','NvSP','1616','vs','day','2026-12-16',0),
 ('ok','new','NvSP','1616','vs','day','2026-12-17',0),
 ('ok','new','NvSP','1616','donations','week','2026-12-21',800)`);
 const matching=await one(`select nova_evidence_private.nova_matching_store_before_hardsave('player-search','{"alliance":"NvSP"}') v`);
 assert.deepEqual(matching.find(x=>x.key==='new').scoreService,[{start:'2026-12-16',end:null}]);
 assert.deepEqual(await one(`select nova_evidence_private.bounty_before_overview('profile','{"playerKey":"new"}')->'scoreService' v`),[{start:'2026-12-16',end:null}]);
 const flags=async date=>(await one("select nova_evidence_private.avr_result('"+date+"',null,true) v")).filter(r=>r.playerKey==='new');
 assert.deepEqual((await flags('2026-12-20')).map(x=>x.category),['vs']);
 assert.deepEqual((await flags('2026-12-27')).map(x=>x.category).sort(),['donations','vs']);
 assert.equal(await one("select count(*)::int v from nova_evidence_private.published_scores where player_key='new'"),5);
 console.log('PASS: membership-aware daily VS, weekly donations, penalty board, roster and prior history');
 await db.exec("update nova_evidence_private.hub_staff set status='disabled'");
 assert.deepEqual(await rpc('lead'),{allowed:false});
 assert.deepEqual(await board(),{allowed:false});
 console.log('Roster ratings: private access, historical weighting, zero, absence, Save, donations, Storm, cards and weekly rollover passed.');
}finally{await db.close();}

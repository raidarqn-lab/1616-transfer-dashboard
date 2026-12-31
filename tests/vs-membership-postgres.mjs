import assert from 'node:assert/strict';import fs from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');const db=new PGlite();
try{
 await db.exec(`create role anon;create role authenticated;create schema nova_evidence_private;create schema transfer_private;
create table nova_evidence_private.hub_staff(email text,role text,status text,alliances jsonb);insert into nova_evidence_private.hub_staff values('leader@test.invalid','r4','active','["NvSP"]');
create table nova_evidence_private.vs_opponents(week date,tag text,server int);
create table transfer_private.portal_records(kind text,key text,payload jsonb);
insert into transfer_private.portal_records values('players','p1','{"sourceUid":"123","name":"Moved player","alliance":"NvSP"}'),('players','outsider','{"sourceUid":"456","name":"Not a participant","alliance":"OTHER"}');
create table nova_evidence_private.published_scores(player_key text,metric text,score bigint,alliance text,server text,period_start date,batch_id text);
create table nova_evidence_private.batches(id text,state text,notes jsonb);
create function public.nova_hub_store(action text,args jsonb)returns jsonb language plpgsql as $$begin return '{}'::jsonb;end;$$;
create function nova_evidence_private.vs_opponent_result(w date)returns jsonb language sql as $$select '{"members":[]}'::jsonb;$$;`);
 const sql=await fs.readFile(new URL('../supabase/migrations/20261211070210_vs_membership_notes.sql',import.meta.url),'utf8');await db.exec(sql);await db.exec(sql);
 await db.exec(`create table nova_evidence_private.bounty_rewards(bounty text,points int,revision int,updated_by text,updated_at timestamptz);
 create function nova_evidence_private.hub_reviewer(actor text)returns boolean language sql as $$select actor='leader@test.invalid';$$;
 create function nova_evidence_private.player_week_summary(key text,metric text,week text)returns jsonb language sql as $$select '{}'::jsonb;$$;`);
 await db.exec(await fs.readFile(new URL('../deployment/duel-history/weekly-participants.sql',import.meta.url),'utf8'));
 const followup=await fs.readFile(new URL('../supabase/migrations/20261211071401_vs_departed_membership_review.sql',import.meta.url),'utf8');await db.exec(followup);await db.exec(followup);
 const resolution=await fs.readFile(new URL('../supabase/migrations/20261211073206_vs_resolve_unknown_destination.sql',import.meta.url),'utf8');await db.exec(resolution);await db.exec(resolution);
 const readSpeed=await fs.readFile(new URL('../supabase/migrations/20261216231019_portal_roster_reads.sql',import.meta.url),'utf8');
 await db.exec(readSpeed);await db.exec(readSpeed);
 await db.exec('create table nova_evidence_private.avr_service(player_key text, started date, ended date)');
 const service=await fs.readFile(new URL('../supabase/migrations/20261214025900_score_membership.sql',import.meta.url),'utf8');
 await db.exec(service.split('-- Apply eligibility')[0]);
 const dates=await fs.readFile(new URL('../supabase/migrations/20261218040413_vs_alliance_move_dates.sql',import.meta.url),'utf8');
 await db.exec(dates);await db.exec(dates);
 const review=await fs.readFile(new URL('../supabase/migrations/20261218043231_vs_move_review.sql',import.meta.url),'utf8');
 await db.exec(review);await db.exec(review);
 const {week,today}=(await db.query("select date_trunc('week',now() at time zone 'UTC')::date::text week,(now() at time zone 'UTC')::date::text today")).rows[0];
 const priorSunday=new Date(Date.parse(week+'T00:00:00Z')-86400000).toISOString().slice(0,10);
 const call=async(action,args={})=>(await db.query('select public.nova_hub_store($1,$2) r',[action,{staffEmail:'leader@test.invalid',kind:'vs-membership',week,alliance:'NvSP',server:1616,...args}])).rows[0].r;
 await assert.rejects(call('hub-content-list',{staffEmail:'outsider@test.invalid'}),/Access denied/);
 await assert.rejects(call('hub-content-list',{alliance:'OTHER'}),/not in this VS week/);
 await assert.rejects(call('hub-content-save',{operation:'observe',players:[{uid:'456',key:'outsider',destination:'OTHER'}]}),/not a participant/);
 let r=await call('hub-content-save',{operation:'observe',players:[{uid:'123',key:'p1',destination:null}]});assert.equal(r.notes[0].events[0].date,today);assert.equal(r.notes[0].events[0].confirmed,false);
 await db.exec(`update transfer_private.portal_records set payload=payload||'{"alliance":"B14K"}' where key='p1'`);
 const roster=async(duelView,selectedWeek=week)=>(await db.query("select nova_evidence_private.nova_matching_store_before_hardsave('player-search',$1) r",[{staffEmail:'leader@test.invalid',week:selectedWeek,browse:true,alliance:'NvSP',server:'',duelView}])).rows[0].r;
 assert.equal((await roster(true)).some(p=>p.key==='p1'),true);assert.equal((await roster(false)).some(p=>p.key==='p1'),false);
 const nextWeek=new Date(Date.parse(week+'T00:00:00Z')+7*86400000).toISOString().slice(0,10);assert.equal((await roster(true,nextWeek)).some(p=>p.key==='p1'),false);
 r=await call('hub-content-save',{operation:'observe',players:[{uid:'123',key:'p1',destination:'TEST',destinationServer:'1616'}]});
 assert.equal(r.notes[0].events.length,1);assert.equal(r.notes[0].events[0].date,today);assert.equal(r.notes[0].events[0].confirmed,false);assert.equal(r.notes[0].events[0].destination,'TEST');
 const initial=r.notes[0].revision;r=await call('hub-content-save',{operation:'observe',players:[{uid:'123',key:'p1',destination:null}]});assert.equal(r.notes[0].revision,initial);
 r=await call('hub-content-save',{operation:'confirm',revision:initial,players:[{uid:'123',key:'p1',destination:'TEST',destinationServer:'1616',date:priorSunday}]});assert.equal(r.notes[0].events[0].date,priorSunday);assert.equal(r.notes[0].events[0].confirmed,true);
 await assert.rejects(call('hub-content-save',{operation:'confirm',revision:initial,players:[{uid:'123',key:'p1',destination:'BAD',date:week}]}),/Another leader/);
 r=await call('hub-content-save',{operation:'observe',players:[{uid:'123',key:'p1',destination:'TEST',destinationServer:'1616'}]});assert.equal(r.notes[0].events[0].date,priorSunday);assert.equal(r.notes[0].revision,initial+1);
 r=await call('hub-content-save',{operation:'observe',players:[{uid:'123',key:'p1',destination:'NvSP',destinationServer:'1616'}]});assert.equal(r.notes[0].events.length,2);assert.equal(r.notes[0].events[1].destination,'NvSP');
 assert.equal((await db.query("select payload->>'alliance' a from transfer_private.portal_records where key='p1'")).rows[0].a,'B14K');
 assert.equal((await db.query('select count(*) n from nova_evidence_private.vs_membership_notes_audit')).rows[0].n,4);
 assert.equal((await db.query("select has_function_privilege('anon','nova_evidence_private.vs_membership_store(text,jsonb)','execute') allowed")).rows[0].allowed,false);
 // A real database update can be earlier or later than a snapshot. Use the
 // roster's game day, with no second observation or leader action required.
 await db.exec(`insert into transfer_private.portal_records values('players','p2','{"sourceUid":"789","server":"1616","name":"Player","alliance":"NvSP"}')`);
 const observation={operation:'observe',players:[{uid:'789',key:'p2',destination:'Other',destinationServer:'1616'}]};
 const second=r=>r.notes.find(n=>n.key==='p2');
 const first=second(await call('hub-content-save',observation));
 assert.equal(first.events[0].confirmed,false);
 await db.exec(`update transfer_private.portal_records set payload=payload||'{"alliance":"Other"}' where key='p2';
 update transfer_private.portal_records set payload=payload||'{"updatedAt":"2030-01-01","allianceRank":"R2"}' where key='p2'`);
 const changes=await db.query("select game_day=(now() at time zone 'Etc/GMT+2')::date correct from nova_evidence_private.vs_alliance_changes where player_key='p2'");
 assert.deepEqual(changes.rows,[{correct:true}]);
 // The game day is still Sunday for the first two hours of UTC Monday.
 const changeDay=(await db.query("select least($1::date,(now() at time zone 'Etc/GMT+2')::date)::text d",[week])).rows[0].d;
 await db.query("update nova_evidence_private.vs_alliance_changes set game_day=$1 where player_key='p2'",[changeDay]);
 const automatic=second(await call('hub-content-list'));
 assert.deepEqual(automatic.events,[{...first.events[0],date:changeDay,confirmed:true,source:'Alliance roster'}]);
 assert.deepEqual(second(await call('hub-content-save',observation)),automatic);
 const missing=(await db.query("select nova_evidence_private.vs_dated_events('p2','789','NvSP',1616,$1,$2::jsonb) e",[week,JSON.stringify([{...first.events[0],destination:null,destinationServer:null}])])).rows[0].e;
 assert.deepEqual(missing,automatic.events);
 const correction=second(await call('hub-content-save',{...observation,operation:'confirm',revision:first.revision,players:[{...observation.players[0],date:priorSunday}]}));
 assert.equal(correction.events[0].date,priorSunday);
 assert.equal(correction.events[0].source,'Leader confirmed');
 assert.equal((await db.query("select has_table_privilege('anon','nova_evidence_private.vs_alliance_changes','select') allowed")).rows[0].allowed,false);

 await db.query("update nova_evidence_private.vs_membership_notes set events=$1 where uid='789'",[JSON.stringify(first.events)]);
 // The previous move was first seen today but resolved to the earlier roster date.
 // A same-day return on that resolved date must be accepted, not blocked by the raw sighting.
 const returned=second(await call('hub-content-save',{...observation,players:[{...observation.players[0],destination:'NvSP'}]}));
 const confirmReturn=date=>call('hub-content-save',{operation:'confirm',revision:returned.revision,players:[{...observation.players[0],destination:'NvSP',date,replaceSightings:true}]});
 const beforeChange=new Date(Date.parse(changeDay+'T00:00:00Z')-86400000).toISOString().slice(0,10);
 await assert.rejects(confirmReturn(beforeChange),/confirmed move/);
 const sameDay=second(await confirmReturn(changeDay));
 assert.deepEqual(sameDay.events.map(e=>e.date),[changeDay,changeDay]);

 // Historical service records, followed by a return and explicit field history.
 const dated=async(events,tag='NvSP',uid='123')=>(await db.query("select nova_evidence_private.vs_dated_events('p1',$1,$2,1616,'2026-09-07',$3::jsonb) events",[uid,tag,JSON.stringify(events)])).rows[0].events;
 const event={date:'2026-09-10',destination:'B14K',confirmed:false};
 await db.exec(`update transfer_private.portal_records set payload=payload||'{"server":"1616"}' where key='p1';
 insert into nova_evidence_private.avr_service values ('p1','2026-09-01','2026-09-06'),('p1','2026-09-11',null)`);
 const moves=await dated([event,{...event,date:'2026-09-12',destination:'NvSP'}]);
 assert.deepEqual(moves.map(e=>e.date),['2026-09-06','2026-09-11']);
 assert.deepEqual(await dated([event],'NvSP','wrong'),[event]);
 assert.deepEqual(await dated([{...event,destinationServer:'1617'}]),[{...event,destinationServer:'1617'}]);
 await db.exec(`update transfer_private.portal_records set payload=payload||'{"history":[
 {"when":"2026-09-09T01:30:00Z","previousValues":{"alliance":"ABC"},"updatedValues":{"alliance":"B14K"}},
 {"when":"2026-09-10T04:00:00Z","previousValues":{"alliance":"B14K"},"updatedValues":{"alliance":"B14K"}},
 {"when":"2026-09-99T01:00:00Z","previousAlliance":"ABC","currentAlliance":"B14K"}]}' where key='p1'`);
 assert.equal((await dated([event],'ABC'))[0].date,'2026-09-08');
 assert.deepEqual((await dated([{...event,date:'2026-09-09',confirmed:true},event],'ABC'))[1],event);
 // Backdating a return past provisional sightings requires explicit approval.
 const before=await call('hub-content-list');
 const current=before.notes.find(n=>n.uid==='123');
 const confirm=(date,replaceSightings)=>call('hub-content-save',{operation:'confirm',revision:current.revision,
  players:[{key:'p1',uid:'123',destination:'NvSP',destinationServer:'1616',date,replaceSightings}]});
 const saturday=new Date(Date.parse(priorSunday+'T00:00:00Z')-86400000).toISOString().slice(0,10);
 await assert.rejects(confirm(saturday,true),/confirmed move/);
 await db.exec(`insert into transfer_private.portal_records values('players','p3','{"sourceUid":"333","name":"Return","alliance":"NvSP"}')`);
 const third=result=>result.notes.find(n=>n.uid==='333');
 const observe=destination=>call('hub-content-save',{operation:'observe',players:[{uid:'333',key:'p3',destination,destinationServer:'1616'}]});
 await observe('B14K');await observe('NvSP');
 const sightings=third(await observe('B14K'));
 const backdate=replaceSightings=>call('hub-content-save',{operation:'confirm',revision:sightings.revision,
  players:[{uid:'333',key:'p3',destination:'B14K',destinationServer:'1616',date:priorSunday,replaceSightings}]});
 await assert.rejects(backdate(false),/conflicting observations/);
 assert.deepEqual(third(await call('hub-content-list')),sightings);
 const saved=third(await backdate(true));
 assert.equal(saved.events.length,1);
 assert.equal(saved.events[0].date,priorSunday);
 assert.equal(saved.events[0].observedOn,today);
 assert.ok(saved.events[0].reviewedAt);
 assert.equal(saved.events[0].confirmed,true);
 assert.deepEqual(third(await observe('B14K')),saved);
 assert.deepEqual((await db.query("select previous->'events' as e from nova_evidence_private.vs_membership_notes_audit where next->>'uid'='333' order by id desc limit 1")).rows[0].e,sightings.events);
 assert.equal(third(await observe('NvSP')).events.at(-1).confirmed,false);
 await db.exec(`alter table nova_evidence_private.vs_opponents add column roster jsonb;
 insert into nova_evidence_private.vs_opponents values('${week}','PEWs',1612,'{}');
 create or replace function nova_evidence_private.vs_opponent_result(w date) returns jsonb language sql as $$select '{"members":[{"uid":"456","retainedForWeek":true}]}'::jsonb;$$;`);
 const guard=await fs.readFile(new URL('../backend/vs-opponent-roster-guard.sql',import.meta.url),'utf8');
 await db.exec(guard);await db.exec(guard);
 const opponent=()=>call('hub-content-save',{operation:'observe',alliance:'PEWs',server:1612,players:[{uid:'456',key:'outsider',destination:null}]});
 assert.deepEqual((await opponent()).notes,[]);
 await db.exec(`update nova_evidence_private.vs_opponents set roster='{"members":[{"uid":"456","rosterMissing":true}]}'`);
 assert.equal((await opponent()).notes.length,1);
 console.log('Passed: scoped authorization, exact IDs, idempotent observations, dated leader correction, revision conflicts, returns, audit, and no contact/score mutation.');
}finally{await db.close();}

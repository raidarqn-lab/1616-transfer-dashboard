import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

export async function testDepartureTimes(db,call,saveTurns){
 const migration=await fs.readFile(new URL('../supabase/migrations/20261229014500_train_departure_times.sql',import.meta.url),'utf8');
 const old=await call('member-trains');
 await db.exec(migration);await db.exec(migration);
 assert.deepEqual(await call('member-trains'),old);
 const week='2100-11-08',load=()=>call('train-load',{week});
 const posted=async()=>(await call('member-trains')).find(t=>t.week===week)?.rows;
 const turns=Array.from({length:14},(_,i)=>i),times=turns.map(i=>i%2?'06:00':'00:00');
 assert.equal((await load()).departureTimesSupported,true);
 await saveTurns(week,[[0,'COL Geo222'],[1,'Dookykid',2]],'train-publish');
 const initial=(await load()).published;
 const privateDoc=structuredClone(initial);
 privateDoc.rows[1].reason='Private conductor note';
 await call('train-save',{week,revision:1,draft:privateDoc});
 const swap=turns.with(0,3).with(3,0);
 const clocks=times.with(0,'23:59').with(3,'08:47');
 const publish=(overrides={})=>call('train-publish',{week,revision:2,departures:swap,departureTimes:clocks,...overrides});
 for(const bad of ['24:00','00:60','8:00','08:00:00','12:00\n',null,42,{},false]){
  await assert.rejects(publish({departureTimes:clocks.with(1,bad)}),/24-hour/);
 }
 await assert.rejects(publish({departureTimes:[]}),/14 server times/);
 await assert.rejects(publish({departureTimes:times.with(1,'00:00')}),/distinct/);
 await assert.rejects(publish({staffEmail:'revoked@test.invalid'}),/Access denied/);
 assert.equal((await load()).revision,2);
 const changed=await publish();
 assert.equal(changed.revision,3);
 assert.equal(changed.draft.rows[1].reason,'Private conductor note');
 const expected=structuredClone(initial.rows);
 Object.assign(expected[0],{departureIndex:3,departureTime:'08:47'});
 Object.assign(expected[3],{departureIndex:0,departureTime:'23:59'});
 assert.deepEqual(await posted(),expected);
 await assert.rejects(publish(),/Another leader/);
 // A legacy swap moves bookings without carrying the destination's time along.
 const moved=await publish({revision:3,departures:turns,departureTimes:undefined});
 assert.equal(moved.published.rows[0].departureTime,'23:59');
 assert.equal(moved.published.rows[3].departureTime,'08:47');
 const legacy=await call('train-save',{week,revision:4,draft:privateDoc});
 assert.deepEqual(legacy.draft,moved.draft);
 const draft=structuredClone(legacy.draft);
 draft.rows[0].departureTime='00:00';
 draft.rows[3].departureTime='99:00';
 await assert.rejects(call('train-save',{week,revision:5,draft}),/24-hour/);
 draft.rows[3].departureTime='04:15';
 await call('train-save',{week,revision:5,draft});
 assert.deepEqual(await posted(),moved.published.rows);
 await assert.rejects(publish({revision:6}),/private departure/);
 const reopened=(await load()).draft;
 assert.equal(reopened.rows[0].departureTime,undefined);
 assert.equal(reopened.rows[3].departureTime,'04:15');
 await call('train-publish',{week,revision:6,draft:reopened});
 assert.deepEqual(await posted(),reopened.rows);
 const reset=await publish({revision:7,departures:turns,departureTimes:times});
 assert.deepEqual(reset.published,privateDoc);
 const check=(doc,date)=>db.query("select nova_evidence_private.train_timetable($1,$1,null,$2,$3,$4,'direct')",[JSON.stringify(doc),week,date,JSON.stringify(clocks)]);
 await assert.rejects(check(initial,'2100-11-09'),/Past days/);
 const locked=structuredClone(initial);locked.rows[0].status='completed';
 await assert.rejects(check(locked,week),/attendance/);
 assert.equal((await db.query("select has_function_privilege('authenticated','nova_evidence_private.train_timetable(jsonb,jsonb,jsonb,date,date,jsonb,text)','execute') h")).rows[0].h,false);
 console.log('PASS: train time edits, swapped destinations, legacy saves, draft privacy, member times, revision and attendance locks, reset.');
}

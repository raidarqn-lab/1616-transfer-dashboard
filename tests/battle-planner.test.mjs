import test from 'node:test';
import assert from 'node:assert/strict';
import {draft,newBattle,validBattle,autoDraft,changeSeat,setPresence,presence,seat,assignLocation,conflictIds,counted,stats,outcome,scoreLines,directory} from '../battle-core.mjs';
import {prepare,importSQL} from '../deployment/import-pvp.mjs';

const fixture=(id='one',date='2026-11-26',times={A:'15:00',B:'19:00'})=>({...newBattle(id,'canyon',date,times),status:'done'});
test('one or both team times, real calendar dates and unique seats required',()=>{
  assert.ok(validBattle(fixture('x','2026-12-10',{B:'00:00'})));
  assert.ok(!validBattle(fixture('x','2026-12-10',{})));
  assert.ok(!validBattle(fixture('x','2026-12-10',{A:'24:00'})));
  assert.ok(!validBattle(fixture('x','2026-11-31')));
  const e=fixture();changeSeat(e,'1','A-start');e.teams.B.sub.push('1');
  assert.throws(()=>draft(e));
});
test('draft respects capacity, eligibility, existing seats, preference and player priority',()=>{
  const e=fixture();
  const rows=Array.from({length:70},(_,i)=>({id:String(i),power:i,seated:i===4,former:i===3,stats:{priority:i===5?100:0,tie:0,ban:i===2?'2026-12-01':''}}));
  for(const p of rows)e.registrations[p.id]=null;
  changeSeat(e,'0','B-sub');e.registrations['1']='B';e.registrations['5']='A';autoDraft(e,rows);
  for(const t of ['A','B']){
    assert.equal(e.teams[t].start.length,20);assert.equal(e.teams[t].sub.length,10);
  }
  assert.equal(seat(e,'0').lane,'sub');assert.ok(!seat(e,'1')||seat(e,'1').team==='B');
  assert.equal(seat(e,'2'),null);assert.equal(seat(e,'3'),null);
  assert.equal(seat(e,'4').lane,'start');assert.deepEqual(seat(e,'5'),{team:'A',lane:'start'});
  assert.equal(e.out.length,10);assert.ok(validBattle(e));
  assert.equal(changeSeat(e,'0','A-start'),false);assert.equal(seat(e,'0').lane,'sub');
});
test('switching teams removes map slots, while recorded results stay attached',()=>{
  const e=fixture();changeSeat(e,'1','A-start');const m=e.maps.A={roles:{1:'def'}};
  assignLocation(m,'1','dc1');assignLocation(m,'1','sw1');
  assert.ok(!m.layout.dc1.flat().includes('1'));assert.equal(m.places['1'],'sw1');
  assert.ok(changeSeat(e,'1','B-sub'));assert.equal(m.roles['1'],undefined);assert.equal(m.places['1'],undefined);
  e.scores.B={'1':0};assert.equal(changeSeat(e,'1','A-sub'),false);
  assert.equal(seat(e,'1').team,'B');
});
test('both conflicting events stay out of stats until one is excluded',()=>{
  const a=fixture('a'),b=fixture('b'),c=fixture('c','2026-12-02');c.status='planning';
  assert.equal(conflictIds([a,b,c]).size,2);assert.equal(counted([a,b,c]).length,0);
  b.excluded=true;assert.deepEqual(counted([a,b,c]),[a]);
});
test('lineups alone do not imply attendance and averages include recorded zeroes',()=>{
  const events=[fixture(),fixture('b','2026-12-03'),fixture('c','2026-12-10')];
  for(const e of events)changeSeat(e,'1','A-start');
  assert.equal(presence(events[0],'1'),'Unconfirmed');
  events[1].scores.A={1:0};events[2].scores.A={1:100};setPresence(events[2],'1','Attended');
  const s=stats(events,'1','canyon','2026-12-11');
  assert.deepEqual([s.attended,s.starts,s.missed,s.average],[1,3,0,50]);
  assert.equal(stats(events,'2','canyon','2026-12-11').average,null);
  assert.equal(outcome({points:0,enemyPoints:null}),'');assert.equal(outcome({points:0,enemyPoints:0}),'tie');
});
test('suspension is mode-specific, expires and does not turn missing results into a penalty',()=>{
  const e=fixture();changeSeat(e,'1','A-start');setPresence(e,'1','No-show');
  assert.equal(stats([e],'1','canyon','2026-12-09').ban,'2026-12-10');
  assert.equal(stats([e],'1','desert','2026-12-09').ban,'');
  assert.equal(stats([e],'1','canyon','2026-12-10').ban,'');
  setPresence(e,'1','Attended');assert.equal(stats([e],'1','canyon','2026-12-09').ban,'');
  e.registrations['2']=null;assert.equal(stats([e],'2','canyon','2026-12-09').priority,100);
});
test('a second withdrawal within the warning period escalates for the same mode',()=>{
  const a=fixture(),b=fixture('b','2026-12-03');
  for(const e of [a,b])setPresence(e,'1','Withdrew');
  assert.equal(stats([a,b],'1','canyon','2026-12-04').ban,'2026-12-17');
  a.mode='desert';assert.equal(stats([a,b],'1','canyon','2026-12-04').ban,'');
});
test('roster keys survive name changes and keep former members out of active teams',()=>{
  const people=directory([{key:'abc',name:'New',power:23},{key:'def',name:'Fresh',power:20}],{members:{42:{key:'abc',name:'Old',fixed:false},43:{key:'left',name:'Former'}}});
  assert.equal(people.get('42').name,'New');assert.equal(people.get('42').seated,false);
  assert.ok(people.get('43').former);assert.equal(people.get('key:def').name,'Fresh');
});
test('review scores parse grouping, player tags, and zero without inventing a missing score',()=>{
  assert.deepEqual(scoreLines('1. [NvSP] Blue Moon 12,350\nZero 0\nUnknown'),[{name:'Blue Moon',points:12350},{name:'Zero',points:0}]);
});
test('backup ingestion excludes accounts, secrets and creator identities, rejects unresolved IDs',()=>{
  const e=fixture();changeSeat(e,'1','A-start');e.createdBy='private';
  const backup={version:1,events:{one:e},settings:{rosterUrl:'private'},players:{1:{name:'Player',uid:'1'}},users:['private']};
  const batch=prepare(backup);assert.equal(batch.length,2);assert.ok(!JSON.stringify(batch).includes('private'));
  const sql=importSQL(batch);assert.match(sql,/pg_advisory_xact_lock/);assert.match(sql,/if n<>1/);
  assert.match(sql,/Partial previous import/);assert.doesNotMatch(sql,/update transfer_private/i);
  const data=draft(e,{id:'old',revision:3});assert.equal(data.revision,3);assert.equal(data.status,'draft');
  changeSeat(e,'99','B-start');assert.throws(()=>prepare(backup),/Unknown player/);
});

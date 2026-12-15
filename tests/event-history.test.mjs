import test from 'node:test';
import assert from 'node:assert/strict';
import {byPlayer,matches} from '../event-history.mjs';

test('MG history follows string IDs, historical aliases and current names, never display names',()=>{
 const uid='9876543210987654321';
 const reports=[
  {rows:[{uid,rank:3,name:'Éclair',currentName:'North',damage:60000000000,attacks:7},
    {uid:'2',rank:4,name:'Éclair',damage:0,attacks:0}]},
  {rows:[{uid,rank:1,name:'West',damage:80000000000,attacks:9}]},
  {rows:[]}
 ];
 const data=byPlayer(reports),p=data.get(uid);
 assert.equal(data.size,2);assert.equal(p.history.length,2);assert.equal(p.best,1);
 assert.equal(p.damage,140000000000);assert.equal(p.attacks,16);
 for(const query of ['north','Eclair','west',uid])assert.ok(matches(p,query));
 assert.ok(!matches(data.get('2'),'North'));assert.equal(data.get('2').key,undefined);
});
test('Siege keeps explicit zero waves and never invents a result for an omitted UID',()=>{
 const row={name:'Player',uid:'1',rank:5};
 const p=byPlayer([{rows:[{...row,wave:20}]},{rows:[]},{rows:[{...row,wave:0}]}]).get('1');
 assert.equal(p.waves,20);assert.equal(p.passed,1);assert.equal(p.history.length,2);
});

import {eventSection} from '../event-history.mjs';
import {sections} from '../event-standings.mjs';
test('Events never opens personal VS and preserves links to the individual events',()=>{
 for(const key of ['vs','donations','toString','unknown','vs-all','boss-999','mg-unknown',undefined])assert.equal(eventSection(key),'schedule');
 for(const key of ['mg','siege','street','desert','canyon','meteorite','boss','mg-all','siege-all','desert-roster','street-server','boss-39','boss-64','boss-87'])assert.equal(eventSection(key),key);
 assert.equal(eventSection('history'),'mg');
 assert.ok(!sections.some(([key])=>key==='vs'));
});

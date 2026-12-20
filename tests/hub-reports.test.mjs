import test from 'node:test';
import assert from 'node:assert/strict';
import {winnerTotals,winners} from '../alliance-stars.mjs';
import {selectStandings,scoreValue,missingRanks} from '../meteorite.mjs';
import {loadEvents} from '../report-events.mjs';

test('Winners combine identities across ceremonies while excluding featured slots',()=>{
 const rows=[
  {event:32,key:'one',slot:1,name:'Blue',award:'rush'},
  {event:32,key:'two',slot:1,name:'Blue',award:'mvp'},
  {event:31,key:'one',slot:1,name:'Cyan',award:'mvp'},
  {event:31,key:'two',slot:2,name:'Blue',award:'mvp'},
  {event:31,key:'three',slot:3,name:'Gold',award:'mvp'}
 ];
 assert.deepEqual(winners(rows),[3,2,1]);
 assert.deepEqual(winnerTotals(rows).map(r=>[r.player.key,r.player.name,r.wins.length,r.mvp]),
  [['one','Blue',2,1],['two','Blue',1,1]]);
});

test('Meteorite score bars accept game precision without changing the recorded text or filling gaps',()=>{
 const rows=[{board:'player',round:2,name:'Ash',rank:4,server:'1616',score:'1.20M'},
  {board:'player',round:2,name:'Sky',rank:1,server:'1619',score:'8.1M'}];
 assert.deepEqual(selectStandings(rows,2,'player','#1616'),[rows[0]]);
 assert.deepEqual(missingRanks(selectStandings(rows,2,'player')),[2,3]);
 assert.deepEqual(['0','908.20K',rows[0].score,'34009',null].map(scoreValue),[0,908200,1200000,34009,0]);
 assert.equal(rows[0].score,'1.20M');
});

test('A comparison bounds simultaneous reads and preserves newest-first ordering',async()=>{
 let pending=0,max=0;
 const ids=['4','3','2','1'];
 const results=await loadEvents(ids,async id=>{
  max=Math.max(max,++pending);
  await new Promise(resolve=>setTimeout(resolve,Number(id)));
  --pending;
  return id;
 },()=>true);
 assert.equal(max,3);
 assert.deepEqual(results,ids);
});

test('A failed comparison cannot publish partial results and a superseded read stops scheduling work',async()=>{
 const ids=['4','3','2','1'];
 await assert.rejects(loadEvents(ids,async id=>{if(id==='2')throw Error('offline');return id;},()=>true),/offline/);
 let reads=0;
 await loadEvents(ids,async id=>{reads++;return id;},()=>reads<2);
 assert.equal(reads,2);
});

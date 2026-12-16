import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tripRow,sortDepartures,visualModeFor} from '../train-review.mjs';
import {selectTrips,visualModes} from '../train-cargo.mjs';

const trip={date:'2026-12-10',time:'16:20',conductor:'Sample',vip:'VIP',riders:[{uid:'1',carriage:2}],
 cargo:{paid:false,robberies:1,cars:[[[520016,20,20,0],[520016,20,20,0]]],raids:[{abbr:'AB',name:'Fox',server:42}]}};
const missing={...trip,cargo:null};
test('departures distinguish robbery reports from individual stolen stacks',()=>{
 assert.deepEqual(tripRow(trip),['2026-12-10 · 16:20','Sample','VIP','Free',1,1,2,'[AB] Fox #42']);
 assert.equal(tripRow({...trip,cargo:{...trip.cargo,raids:[]}}).at(-1),'Unknown robber');
});
test('unverified departures stay visible in the grid and never imply a safe arrival',()=>{
 assert.deepEqual(selectTrips([missing],{includeMissing:true,player:'1',role:'passenger'}),[missing]);
 for(const opts of [{},{includeMissing:true,outcome:'safe'},{includeMissing:true,fare:'free'}])
  assert.deepEqual(selectTrips([missing],opts),[]);
 assert.deepEqual(tripRow(missing).slice(3),['—',1,null,null,'—']);
});
test('sorting respects numeric counts, keeps unknown counts last and leaves manifest order intact',()=>{
 const many={...trip,cargo:{...trip.cargo,robberies:12}};
 const trips=[missing,trip,many];
 assert.deepEqual(sortDepartures(trips,5,1).map(r=>r.cells[5]),[1,12,null]);
 assert.deepEqual(sortDepartures(trips,5,-1).map(r=>r.cells[5]),[12,1,null]);
 assert.deepEqual(trips,[missing,trip,many]);
});

test('only the three current train layouts are offered and old links open Pocket manifest',()=>{
 assert.deepEqual([...visualModes.keys()],['pocket','overhead','heist']);
 for(const key of visualModes.keys())assert.equal(visualModeFor(key),key);
 for(const key of ['breakdown','inside',null,'unknown'])assert.equal(visualModeFor(key),'pocket');
});

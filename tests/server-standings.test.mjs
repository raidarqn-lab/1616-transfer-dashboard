import test from 'node:test';
import assert from 'node:assert/strict';
import {boards,selectRankings,movement} from '../server-standings.mjs';
test('all eight server metrics have independent keys and filters preserve rank',()=>{
 assert.equal(new Set(boards.map(([k])=>k)).size,8);
 const rows=[{name:'Lee',tag:'W',rank:1,role:4},{name:'Lee',tag:'TN',rank:19,role:2}];
 assert.deepEqual(selectRankings(rows,' [tn] '),[rows[1]]);
 assert.deepEqual(selectRankings(rows,'Lee','2'),[rows[1]]);
 assert.equal(selectRankings(rows,'lee').length,2);
});
test('positions improve when smaller, counters improve when larger, and baselines stay blank',()=>{
 const r={rank:2,previousRank:5,score:600,previousScore:710};
 assert.equal(movement(r,'rank'),3);assert.equal(movement(r),-110);
 assert.equal(movement({score:0,previousScore:0}),0);assert.equal(movement({score:40}),null);
});

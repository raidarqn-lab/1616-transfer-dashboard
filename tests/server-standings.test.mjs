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

import {displayRows,rosterOverview,allianceLabel,changeFor} from '../standings-model.mjs';
const roster=Object.freeze([
 {rank:1,name:'Bird 10',score:110,previousScore:100,role:5,hq:35,professionType:102,kills:0},
 {rank:2,name:'BIRD 3',score:85,previousScore:110,role:4,hq:34,professionType:101,kills:19},
 {rank:3,name:'Snow',role:4}
].map(Object.freeze));
test('sort values keep zero, place unknowns last in both directions and retain source positions',()=>{
 const ranks=options=>displayRows(roster,options).map(r=>r.rank);
 assert.deepEqual(ranks({sort:'kills'}),[1,2,3]);
 assert.deepEqual(ranks({sort:'kills',direction:-1}),[2,1,3]);
 assert.deepEqual(ranks({sort:'change'}),[2,1,3]);
 assert.deepEqual(ranks({sort:'name'}),[2,1,3]);
 assert.deepEqual(ranks({query:'bird',role:'4',profession:'101',hq:'34',change:'down'}),[2]);
 assert.deepEqual(ranks({change:'missing',hq:'missing',profession:'missing'}),[3]);
 assert.deepEqual(roster.map(r=>r.rank),[1,2,3]);
});
test('exact rank and tag searches distinguish similar alliances, ranks and letter case',()=>{
 const rows=[{rank:1,name:'One',tag:'MiXe'},{rank:11,name:'Two',tag:'MiX'}];
 assert.deepEqual(selectRankings(rows,'#1'),[rows[0]]);
 assert.deepEqual(selectRankings(rows,'[mix]'),[rows[1]]);
 assert.equal(allianceLabel(rows[0]),'[MiXe] One');
 assert.equal(allianceLabel({id:'900019',leader:'Fox',count:45}),'R5 · Fox · 45');
});
test('missing power suppresses totals and stage changes compare rank only',()=>{
 assert.deepEqual(rosterOverview(roster),{total:null,highest:35,leader:roster[0]});
 assert.equal(rosterOverview(roster.slice(0,2)).total,195);
 assert.equal(changeFor({rank:5,previousRank:8,score:115,previousScore:221},'overlord'),3);
 assert.equal(movement({hq:35,previousHQ:34},'hq'),1);
 const cross={professionType:102,previousProfessionType:101,professionLevel:5,previousProfessionLevel:30};
 assert.equal(movement(cross,'professionLevel'),null);
 assert.equal(movement({...cross,professionType:101},'professionLevel'),-25);
});

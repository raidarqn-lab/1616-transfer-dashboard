import {test} from 'node:test';
import assert from 'node:assert/strict';
import {summarizeWarReport} from '../war-report.mjs';
import {reportLabels} from '../locales/hub/war-report.mjs';
const counts=[[60,67],[61,15],[69,72],[68,135],[73,1],[72,1],[79,3],[78,21]];
const rows=counts.flatMap(([type,n])=>Array.from({length:n},(_,i)=>{
 const attack=type===60||type===61;
 const home=['NvSP','Pilot'],away=['TEST','Opponent'];
 return {type,time:i,params:attack?[...home,...away]:[...away,...home],attackerKey:attack?'pilot':'other',defenderKey:attack?'other':'pilot'};
}));
test('Full report totals count both roles once and retain game result semantics',()=>{
 const t=summarizeWarReport(rows);
 assert.deepEqual([t.hits,t.wins,t.losses,t.attack,t.defend],[315,143,172,82,233]);
 assert.deepEqual(t.mix,[82,207,0,2,0,24,0]);
 assert.equal(t.players.length,1);assert.equal(t.players[0].logs.length,315);
});
test('Equal ranks, unknown results, changed names and unmatched namesakes',()=>{
 const t=summarizeWarReport([rows[0],{...rows[0],time:3,params:['NvSP','Renamed','TEST','Opponent']},{...rows[0],attackerKey:null},{...rows[0],type:999,attackerKey:'another'}]);
 assert.equal(t.players[0].name,'Renamed');assert.equal(t.unknown,1);
 assert.deepEqual(t.players.map(p=>p.rank),[1,2,2]);assert.equal(t.losses,0);
 for(const lang of ['fr','de','es','pt','ar','vi','ko','zh-CN','zh-TW'])assert.ok(reportLabels(lang).Wins);
});

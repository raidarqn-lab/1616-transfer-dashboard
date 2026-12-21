import test from 'node:test';
import assert from 'node:assert/strict';
import {settlement} from '../seasonal-events.mjs';
import {readFile} from 'node:fs/promises';

test('the 2026 sleigh saves all four settlement previews independently of placement prizes',()=>{
 const event=globalThis.NovaChristmas2026;
 assert.equal(event.activity,99210);
 assert.deepEqual([event.start,event.end,event.entry],['2026-12-21','2026-12-27',2000]);
 assert.deepEqual(event.items.map(([id])=>id),[710027,2270000,701000,700001]);
 assert.deepEqual(event.levels.map(row=>[row.minimum,...row.counts]),[
  [0,1,1,20,1],[2000,2,2,30,1],[5000,3,4,40,1],[10000,3,5,50,2]
 ]);
 assert.deepEqual(event.bonus,{item:200201,minutes:5,perPoints:100});
 assert.equal(event.rankPrizes,null);
});
test('speedups round up and reset at each new sleigh level',()=>{
 for(const [points,level,speedups] of [
  [0,1,0],[1,1,1],[100,1,1],[101,1,2],[1999,1,20],[2000,2,0],
  [4999,2,30],[5000,3,0],[9999,3,50],[10000,4,0],[12345,4,24]
 ])assert.deepEqual(settlement(points),{level,speedups});
 for(const invalid of [undefined,'',null,false,-1,3.5,NaN,Infinity,1e9])assert.equal(settlement(invalid),null);
});
test('the menu and direct seasonal route use the same access as Rewards',async()=>{
 const shell=await readFile(new URL('../alliance-hub.js',import.meta.url),'utf8');
 assert.match(shell,/view==='rewards'\|\|view==='seasonal'\)&&!rampageAllowed\)view='overview'/);
 assert.match(shell,/\$\('hub-seasonal-menu'\).hidden=!rampageAllowed/);
});

import {standingList,selectStandings} from '../sleigh-standings.mjs';
const snapshot={allowed:true,server:1616,observed:1797837126,rows:[
 {rank:1,uid:'90071992547409923',name:'Aurora',tag:'Polaris',popularity:9200,likes:0,level:3},
 {rank:2,uid:'90071992547409924',name:'Étoile',tag:'NvSP',popularity:9200,likes:3,level:2},
 {rank:3,uid:'90071992547409925',name:'月',tag:'NvSP',popularity:5100,likes:null,level:null}
]};
test('Search and sort retain official places including ties, missing values and long exact IDs',()=>{
 const rows=standingList(snapshot);
 const ranks=opts=>selectStandings(rows,opts).map(r=>r.rank);
 assert.deepEqual(ranks({alliance:'NvSP',sort:'popularity'}),[2,3]);
 assert.deepEqual(ranks({query:' étoILE '}),[2]);
 assert.deepEqual(ranks({query:'90071992547409923'}),[1]);
 assert.deepEqual(ranks({sort:'likes'}),[2,1,3]);
 assert.deepEqual(ranks({sort:'likes',reverse:true}),[1,2,3]);
 assert.deepEqual(ranks({sort:'popularity',reverse:true}),[3,1,2]);
 assert.deepEqual(ranks({}),[1,2,3]);
 assert.deepEqual(standingList({...snapshot,observed:null,rows:[]}),[]);
});
test('Only complete authorized 1616 event responses render',()=>{
 const [a,b]=snapshot.rows;
 for(const overrides of [{allowed:false},{server:1615},{observed:0},{observed:1798423200},
  {rows:[a,a]},{rows:[a,{...b,uid:a.uid}]},{rows:[a,{...b,rank:3}]},
  {rows:[a,{...b,popularity:9300}]},{rows:[{...a,likes:-1}]},{rows:[{...a,name:''}]}]){
  assert.throws(()=>standingList({...snapshot,...overrides}));
 }
});

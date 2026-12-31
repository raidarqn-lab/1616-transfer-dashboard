import test from 'node:test';
import assert from 'node:assert/strict';
import {directoryStat} from '../all-players.mjs';
import {profileRankings} from '../player-record-ui.mjs';
import {matchesReading,readingServer} from '../player-reading-scope.mjs';

const sample={value:154250000,rank:12,observedAt:'2026-12-17T17:15:00Z'};
function observations(server,reading){
 return [
  directoryStat({server,profileReadings:{thp:reading}},'thp').value,
  profileRankings({thp:reading},server)[0]?.server
 ];
}
test('board and directory use the same server and preserve old 1616 data',()=>{
 assert.deepEqual(observations('1616',sample),[154.25,1616]);
 assert.deepEqual(observations('1627',sample),[undefined,undefined]);
 assert.deepEqual(observations('#1627',{...sample,server:1627}),[154.25,1627]);
 assert.equal(matchesReading(sample,1616),false);
 for(const server of [null,undefined,0,1617,'1616',true,{},[],1.5]){
  assert.deepEqual(observations('1616',{...sample,server}),[undefined,undefined]);
 }
 for(const invalid of [' 1616','01616',1616.4,[1616],null,'#0','0',1000000,'1e3'])assert.equal(readingServer(invalid),null);
});
test('different boards are isolated and preserve deltas only for valid earlier samples',()=>{
 const thp={...sample,server:78,previousAt:'2026-12-11T03:00:00Z',previousValue:150000000};
 const boards={thp,overlord:{...sample,server:1616},hq:{...thp,value:35,previousValue:34,previousAt:sample.observedAt}};
 const [a,b]=profileRankings(boards,78);
 assert.equal(a.previous.value,150000000);
 assert.equal(b.previous,null);
 assert.deepEqual(profileRankings(boards,'1616').map(row=>row.key),['overlord']);
 assert.deepEqual(profileRankings(boards,'2010'),[]);
});
test('a saved zero wins even if a matching reading is higher',()=>{
 const p={server:'1627',profileReadings:{kills:{...sample,server:1627},hq:{...sample,server:1627,value:0}}};
 assert.deepEqual(directoryStat(p,'kills',0),{value:0});
 assert.deepEqual(directoryStat(p,'hq'),{});
});

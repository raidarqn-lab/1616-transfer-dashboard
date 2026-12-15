import test from 'node:test';
import assert from 'node:assert/strict';
import {statsDates,pastAssignments,summarizeTrains,rankTrains} from '../train-stats.mjs';

test('server week, calendar ranges, rolling windows and leap days',()=>{
  const d='2026-12-15';
  assert.deepEqual(statsDates('week',d),['2026-12-07','2026-12-13']);
  assert.deepEqual(statsDates('month',d),['2026-11-01','2026-11-30']);
  assert.deepEqual(statsDates('year',d),['2025-01-01','2025-12-31']);
  assert.deepEqual(statsDates('7',d),['2026-12-09',d]);
  assert.deepEqual(statsDates('30',d),['2026-11-16',d]);
  assert.deepEqual(statsDates('3m',d),['2026-09-16',d]);
  assert.deepEqual(statsDates('12m',d),['2025-12-16',d]);
  assert.deepEqual(statsDates('month','2024-03-31'),['2024-02-01','2024-02-29']);
  assert.deepEqual(statsDates('week','2026-01-01'),['2025-12-22','2025-12-28']);
});
const roster=['Rose','Jade','Ivy','Ash','Pine'].map(name=>({key:name,name}));
const trips=[
  {date:'2026-12-13',ownerKey:'Rose',ownerName:'Rose',vipKey:'Ash',vip:'Ash',riders:[roster[1],roster[2]]},
  {date:'2026-12-14',ownerKey:'Jade',ownerName:'New',vipKey:'Rose',vip:'Rose',riders:[roster[2]]}
];
test('equal share uses each actual seat count and excludes conductor and VIP per train',()=>{
  const saved=structuredClone(trips);
  const {players,trains}=summarizeTrains(trips,roster);
  const [rose,jade,ivy,ash,pine]=players;
  assert.equal(trains,2);
  assert.deepEqual([rose.otherTrains,rose.share,rose.passenger,rose.conductor,rose.vip],[0,0,0,1,1]);
  assert.deepEqual([jade.passenger,jade.otherTrains,jade.share],[1,1,2/3]);
  assert.deepEqual([ivy.passenger,ivy.otherTrains,ivy.share],[2,2,1]);
  assert.deepEqual([ash.otherTrains,ash.share,pine.passenger,pine.share],[1,1/3,0,1]);
  assert.equal(players.reduce((n,p)=>n+p.share,0),3);
  assert.deepEqual(trips,saved);
  assert.deepEqual(summarizeTrains(trips,roster,'2026-01-01','2026-01-31'),{trains:0,players:[]});
  assert.equal(summarizeTrains(trips,roster,'2026-12-14','2026-12-14').trains,1);
});
test('ties, zero counts, ascending and descending ranks use separate roles',()=>{
  const {players}=summarizeTrains(trips,roster);
  assert.deepEqual(rankTrains(players,'passenger').map(p=>p.rank),[1,2,3,3,3]);
  assert.deepEqual(rankTrains(players,'passenger',true).map(p=>p.rank),[1,1,1,4,5]);
  assert.deepEqual(rankTrains(players,'passenger',true,false).map(p=>p.name),['Jade','Ivy']);
  assert.deepEqual(rankTrains(players,'vip',false,false).map(p=>p.name),['Ash','Rose']);
  assert.deepEqual(rankTrains(players,'conductor',true,false).map(p=>p.name),['Jade','Rose']);
});
test('past duties respect gifts, changed departures and absence without creating passenger rides',()=>{
  const original={date:'2026-12-07',week:'2026-12-07',departureIndex:3,playerKey:'Rose',giftPlayerKey:'Ash',giftName:'Ash',vipPlayerKey:'Ivy'};
  const history=['completed','scheduled','excused','no-show'].map(status=>({...original,status}));
  history.push({date:'2026-12-11',status:'recorded',name:'Past'}, {date:'2027-12-11',status:'completed',name:'Future'});
  const past=pastAssignments(history,'2026-12-15');
  assert.deepEqual(past.map(p=>p.date),['2026-12-08','2026-12-11']);
  const {players}=summarizeTrains(past,roster,'','',false);
  assert.deepEqual(players.map(p=>p.conductor),[0,0,0,1,0,1]);
  assert.equal(players[2].vip,1);
  assert.ok(players.every(p=>!p.passenger&&!p.otherTrains));
});

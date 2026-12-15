import test from 'node:test';
import assert from 'node:assert/strict';
import {filterTrips} from '../train-passenger-history.mjs';

const trips = [
  {id:'9223372036854775802',date:'2026-12-14',time:'23:59',ownerUid:'15',conductor:'Rose',vipUid:'45',vip:'Ash',
   riders:[{name:'Jade',uid:'9234567890123456678',carriage:2},{name:'Ivy',uid:'32',carriage:3}]},
  {id:'9223372036854775801',date:'2026-12-14',time:'00:01',ownerUid:'15',conductor:'Old Rose',vipUid:null,
   riders:[{name:'Jade',uid:'9234567890123456678',carriage:1}]},
  {id:'1',date:'2026-12-13',time:'04:02',ownerUid:'21',conductor:'Ivy',vipUid:'45',vip:'Ash',
   riders:[{name:'Jade',uid:'77',carriage:2}]}
];

test('passenger totals count rides, trains and distinct player IDs without modifying the source', () => {
  const snapshot=structuredClone(trips);
  const {matches,rides,people}=filterTrips(trips,{passenger:'  jAdE '});
  assert.deepEqual([matches.length,rides,people],[3,3,2]);
  assert.equal(filterTrips(trips,{passenger:'9234567890123456678'}).rides,2);
  assert.equal(filterTrips(trips,{passenger:'Rose'}).rides,0);
  assert.equal(filterTrips(trips,{passenger:'Ash'}).rides,0);
  assert.deepEqual(trips,snapshot);
  assert.deepEqual(filterTrips(trips,{}),{matches:trips,rides:4,people:3});
});

test('passenger filters intersect at ride level and use inclusive server dates and exact train IDs', () => {
  const range={from:'2026-12-14',through:'2026-12-14'};
  assert.equal(filterTrips(trips,range).rides,3);
  assert.equal(filterTrips(trips,{conductor:'15'}).rides,3);
  assert.equal(filterTrips(trips,{vip:'none'}).rides,1);
  assert.equal(filterTrips(trips,{train:trips[1].id}).rides,1);
  const fields={...range,passenger:'Jade',vip:'45',conductor:'15',train:trips[0].id,carriage:'2'};
  const {matches,rides,people}=filterTrips(trips,fields);
  assert.deepEqual([matches.length,rides,people],[1,1,1]);
  assert.deepEqual(matches[0].riders,[trips[0].riders[0]]);
  assert.deepEqual(filterTrips(trips,{...fields,carriage:'3'}),{matches:[],rides:0,people:0});
  assert.equal(filterTrips(trips,{...range,through:'2026-12-13'}).rides,0);
});

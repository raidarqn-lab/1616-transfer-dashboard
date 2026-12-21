import test from 'node:test';
import assert from 'node:assert/strict';
import {dispatches,dronePatterns,rateInterval} from '../reward-events.mjs';
import {validRecord} from '../reward-items.mjs';

const map=1797810000000;
const sample=(delay,first,base=map)=>({mapMs:base,
 shares:first==null?[]:[{uid:'9',name:'J',atMs:base+first+125},{uid:'7',name:'K',atMs:base+first}],
 squads:[{uid:'1',name:'A',atMs:base+delay},{uid:'2',name:'Owner',atMs:base+100}]});
const dig=(ref,...digTraces)=>({ref,digTraces,category:'dig',label:'Drone dig',senderUid:'2',claims:[]});

test('only the same observer supplies a map, first share and dispatch',()=>{
 const event=dig('a',sample(250,400),sample(930,1200,map-86400000));
 assert.deepEqual(dispatches(event),[{uid:'1',name:'A',ms:590,fast:true,observers:2,order:'before'}]);
 assert.equal(dispatches(dig('b',sample(100,400),sample(200,100)))[0].order,'mixed');
 assert.equal(dispatches(dig('b',sample(100,400),sample(1100,1200)))[0].fast,false);
 assert.equal(dispatches(dig('c',sample(100,null),sample(250,400)))[0].fast,false);
 assert.equal(dispatches(dig('d',sample(-1,100))).length,0);
 assert.equal(dispatches({...event,senderUid:null}).length,0);
});

test('only comparable, unique drone dispatches count toward the rate and claims are independent',()=>{
 const fast={...dig('a',sample(1000,1001)),claims:[{uid:'1'}],remaining:0};
 const [p]=dronePatterns([fast,fast,dig('b',sample(850,1700)),dig('c',sample(80,70)),dig('d',sample(1150,1850)),
  dig('e',sample(100,100)),dig('f',sample(100,40),sample(50,200)),dig('g',sample(1,null)),
  {...dig('h',sample(400,800)),label:'Regular dig'}]);
 assert.deepEqual([p.total,p.comparable,p.before,p.fast,p.missing,p.uncertain],[7,4,3,2,1,2]);
 assert.deepEqual([p.rewarded,p.empty,p.knownPool],[1,1,1]);
 assert.deepEqual(p.interval.map(x=>x.toFixed(3)),['0.150','0.850']);
 assert.equal(rateInterval(0,0),null);
 assert.ok(rateInterval(1,1)[0]<0.21);
 assert.ok(rateInterval(50,50)[0]>0.92);
});

test('empty launches and map-only digs are viewable, invalid firework capacities are rejected',()=>{
 const fire={label:'Fireworks observations',category:'fireworks',capacity:10,remaining:10,claims:[]};
 assert.equal(validRecord(fire,'fireworks'),true);
 assert.equal(validRecord({...fire,remaining:11},'fireworks'),false);
 assert.equal(validRecord(dig('c',{mapMs:map,shares:[],squads:[]}),'dig'),true);
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {claimOrder,counts} from '../reward-claims.mjs';

const row=(uid,time)=>({uid,time,name:'Example'});
const untimed={ref:'a',category:'gift',claims:[row('2'),row('1',1700000000000)]};
const timed={ref:'b',category:'party',claims:[row('2',50),row('1',10),row('3',10)]};
test('response positions stay separate from chronological ranks',()=>{
 assert.deepEqual(claimOrder(untimed).map(r=>[r.uid,r.position,r.rank]),[['2',1,undefined],['1',2,undefined]]);
 assert.deepEqual(claimOrder(timed).map(r=>[r.uid,r.position,r.rank,r.tied]),[['1',2,1,true],['3',3,1,true],['2',1,3,false]]);
 assert.ok(claimOrder({...untimed,fragments:true}).every(r=>r.position===null));
 assert.ok(claimOrder({category:'fireworks',claims:[row('1',50),row('2',1700000000000)]}).every(r=>!r.rank));
});
test('only unique events count, and firsts exclude ties and missing times',()=>{
 const result=counts([untimed,timed,timed,{...timed,ref:'c',claims:[row('1',2),row('2',10)]}]);
 assert.equal(result.size,3);
 assert.deepEqual(result.get('1'),{uid:'1',name:'Example',total:3,first:1,timed:2});
 assert.equal(result.get('3').first,0);
});

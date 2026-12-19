import test from 'node:test';
import assert from 'node:assert/strict';
import {visibleShields,remaining} from '../hub-shields.mjs';
const epoch=1800000000,now=epoch*1000,member={uid:'00049',key:'p1'};
const sample=(seconds,extra={})=>({...member,name:'Example',server:1616,seen:(epoch-40)*1e6,until:epoch+seconds,nvsp:true,...extra});
test('only the exact current NvSP profile through the inclusive 30-minute edge',()=>{
 const rows=[sample(1800),sample(30,{key:'p2'}),sample(50,{uid:'49'}),sample(120,{nvsp:false}),sample(0),sample(1801)];
 assert.deepEqual(visibleShields(rows,now,member),[rows[0]]);
 assert.deepEqual(visibleShields([sample(1)],now+1000,member),[]);
 assert.equal(remaining(epoch+1800,now),'30:00');
 assert.equal(remaining(epoch+1,now+50),'00:01');
});
test('all servers and unlinked players under 10 minutes, ordered by deadline',()=>{
 const a=sample(599,{server:1617}),b=sample(325,{nvsp:false,key:null}),c=sample(10);
 assert.deepEqual(visibleShields([a,b,c,sample(0),sample(600)],now),[c,b,a]);
 assert.equal(visibleShields([sample(600)],now+1).length,1);
 assert.deepEqual(visibleShields([sample(40,{server:0}),sample(20,{uid:49}),sample(20,{until:Infinity})],now),[]);
});

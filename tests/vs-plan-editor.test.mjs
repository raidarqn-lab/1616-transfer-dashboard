import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePlanValue,planReadings,planCounts} from '../vs-plan-editor.mjs';

test('VS editor accepts decimal millions down to one point in local keyboard formats',()=>{
 for(const value of ['7.200001','7,200001','٧٫٢٠٠٠٠١','۷٫۲۰۰۰۰۱'])assert.equal(parsePlanValue(value),7200001);
 assert.equal(parsePlanValue('.000001'),1);
 assert.equal(parsePlanValue('0',true),0);
 assert.equal(parsePlanValue('1000000.000000'),1e12);
 assert.equal(parsePlanValue('  ',true),null);
 for(const text of ['','-1','7m','Infinity','1e5','.','7,200,001','1.0000001','1000000.000001']){
  assert.ok(Number.isNaN(parsePlanValue(text)),text);
 }
});

test('preview honors service dates and elapsed readings, including zeroes and exact bounds',()=>{
 const date='2026-12-14',make=n=>({daily:{vs:{days:{[date]:n}}}});
 const players=[null,'',false,{},-1,'0','7199999',7200000,14000000,14000001].map(make);
 players.push({...make(7200000),scoreService:[{start:'2026-12-15'}]});
 assert.deepEqual(planReadings(players,date,'2026-12-13'),[]);
 const readings=planReadings(players,date,date);
 assert.deepEqual(readings,[0,7199999,7200000,14000000,14000001]);
 assert.deepEqual(planCounts(readings,{min:7200000,max:14000000}),[2,2,1]);
 assert.deepEqual(planCounts(readings,{min:0,max:null}),[0,5,0]);
 assert.deepEqual(planCounts(readings,{min:0,max:0}),[0,1,4]);
});

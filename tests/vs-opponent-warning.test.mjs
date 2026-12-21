import test from 'node:test';
import assert from 'node:assert/strict';
import {opponentMismatch,readStamp} from '../vs-sync.mjs';

test('Only compare the same week and two known tags',()=>{
 const week='2026-12-14';
 const latest={day:week,observedAt:'2026-12-14T12:00Z',importedAt:'2026-12-14T12:02Z'};
 const response={week,latest,observedOpponent:'AWAY'};
 assert.equal(readStamp(response,'2026-12-21'),undefined);
 assert.equal(readStamp({...response,latest:null},week),null);
 assert.equal(readStamp({week,latest},week).observedOpponent,null);
 const observed=readStamp(response,week).observedOpponent;
 assert.equal(opponentMismatch(observed,'HOME'),true);
 assert.equal(opponentMismatch(observed,' Away '),false);
 for(const tag of [undefined,null,'','NVSP','A B','<b>','1234567890123']){
  assert.equal(opponentMismatch(tag,'HOME'),false);
 }
 assert.equal(opponentMismatch(observed,null),false);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {passportFacts} from '../player-passport.mjs';
import {squadSummary} from '../roster-squads.mjs';
import {fullNumber} from '../player-record-ui.mjs';
import {squadSeries} from '../squad-history.js';
test('missing submissions preserve leadership coupons and unknown ownership',()=>{
 const f=passportFacts({prefill:{coupons:600}});assert.equal(f.coupons,600);assert.equal(f.turkey,'Not Reported');assert.equal(f.giftCount,null);assert.deepEqual(f.owned,[]);assert.equal(fullNumber(null),'—');
});
test('reported zero is not replaced by prefill or unknown',()=>{
 const f=passportFacts({prefill:{coupons:600},current:{coupons:0,planning:{hasGifts:'no'},baseCollection:{turkey:'no'}}});assert.equal(f.coupons,0);assert.equal(f.giftCount,0);assert.equal(f.turkey,'Not Owned');assert.equal(fullNumber(0),'0');
});
test('only offered gifts are counted; no willingness is not zero supply',()=>{
 assert.equal(passportFacts({current:{planning:{hasGifts:'yes',willing:false,giftCount:8}}}).giftCount,null);
 assert.equal(passportFacts({current:{planning:{hasGifts:'yes',willing:true,giftCount:8}}}).giftCount,8);
});
test('ownership is deduplicated and unknown base IDs retained',()=>{
 const f=passportFacts({current:{baseCollection:{turkey:'yes',owned:['10011','10014','10014','future']}}});assert.deepEqual(f.owned,['10011','10014','future']);
});
test('squad absence is distinguished from no submission and preserves native type',()=>{
 assert.equal(squadSummary(null,3).state,'missing');assert.equal(squadSummary({squads:[]},3).state,'unused');assert.equal(squadSummary({squads:[{type:'Tank',power:52340000}]},0).label,'52.34M');
});
test('growth retains removal and type change boundaries',()=>{
 const history=[{savedAt:'2026-12-01',data:{squads:[{type:'Tank',power:30e6}]}},{savedAt:'2026-12-02',data:{squads:[null]}},{savedAt:'2026-12-03',data:{squads:[{type:'Aircraft',power:32e6}]}}];assert.deepEqual(squadSeries(history,0).map(x=>x.squad?.type||null),['Tank',null,'Aircraft']);
});

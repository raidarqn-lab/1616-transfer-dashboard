import test from 'node:test';
import assert from 'node:assert/strict';
import {couponCount,couponBalance,premiumGiftAvailability,rosterPassportCurrent,couponRow,summarizeCoupons,sortCouponRows,createPassportReader,loadCouponMembers} from '../coupon-data.mjs';
const member=(key)=>({key,name:key,alliance:'NvSP',server:'1616'});
const record=(coupons,planning)=>({current:{coupons,planning,updatedAt:'2026-12-08T12:00:00Z'}});
const offered=giftCount=>({hasGifts:'yes',willing:true,giftCount});
test('counts keep explicit zero and reject unknown, malformed and unsafe values',()=>{assert.equal(couponCount(0),0);assert.equal(couponCount('600'),600);for(const v of [null,undefined,'',' ',true,false,-1,1.5,'600M','1,000',NaN,Infinity,Number.MAX_SAFE_INTEGER+1])assert.equal(couponCount(v),null);});
test('pre-entered balances remain visible until a valid member value supersedes them',()=>{
 const prefilled={prefill:{coupons:600}};assert.deepEqual(couponBalance(prefilled),{value:600,source:'prefill'});const projected=rosterPassportCurrent(prefilled);assert.equal(projected.coupons,600);assert.equal(projected.updatedAt,undefined);assert.equal(projected.couponsPrefilled,true);
 assert.deepEqual(couponBalance({...prefilled,current:{coupons:0}}),{value:0,source:'member'});assert.equal(rosterPassportCurrent({}),null);assert.deepEqual(prefilled,{prefill:{coupons:600}});
});
test('only explicitly offered, confirmed gifts count as available; withheld inventory stays unknown',()=>{
 assert.deepEqual(premiumGiftAvailability(record(0,offered(5))),{count:5,state:'offered',label:'Willing to Distribute'});
 assert.equal(premiumGiftAvailability(record(0,offered(0))).count,0);
 for(const willing of [false,'no',undefined]){const value=premiumGiftAvailability(record(0,{hasGifts:'yes',willing,giftCount:99}));assert.equal(value.count,null);assert.equal(value.state,'not-offered');}
 assert.equal(premiumGiftAvailability(record(0,{hasGifts:'no',willing:true,giftCount:9})).count,0);
 assert.equal(premiumGiftAvailability(record(0,offered(null))).state,'unreported');assert.equal(premiumGiftAvailability({}).count,null);
});
test('totals distinguish partial loading, errors, unknowns, zero and contributors and count each player once',()=>{
 const a=couponRow(member('A'),record(600,offered(3))),b=couponRow(member('B'),record(0,{hasGifts:'no'})),c=couponRow(member('C'),record(100,{hasGifts:'yes',willing:false,giftCount:80})),d=couponRow(member('D'),{}),e=couponRow(member('E'),null,'error'),f=couponRow(member('F'),null,'loading');
 const sum=summarizeCoupons([a,b,c,d,e,f,a]);assert.equal(sum.gifts,3);assert.equal(sum.contributors,1);assert.equal(sum.coupons,700);assert.equal(sum.members,6);assert.equal(sum.couponReports,3);assert.equal(sum.notOffered,1);assert.equal(sum.unreported,1);assert.equal(sum.errors,1);assert.equal(sum.loading,1);
});
test('sorting keeps missing values last in both directions and preserves explicit zero',()=>{
 const rows=[couponRow(member('Missing'),{}),couponRow(member('High'),record(600,offered(10))),couponRow(member('Zero'),record(0,{hasGifts:'no'}))];
 assert.deepEqual(sortCouponRows(rows,'coupons','desc').map(r=>r.key),['High','Zero','Missing']);assert.deepEqual(sortCouponRows(rows,'coupons','asc').map(r=>r.key),['Zero','High','Missing']);assert.deepEqual(sortCouponRows(rows,'gifts','asc').map(r=>r.key),['Zero','High','Missing']);
});
test('shared reader deduplicates in-flight work, limits concurrency, refreshes and expires cached results',async()=>{
 let active=0,max=0,calls=0,time=0;const reader=createPassportReader(async key=>{active++;max=Math.max(active,max);calls++;await new Promise(r=>setTimeout(r,1));active--;return {key,revision:calls};},{concurrency:2,ttl:30,now:()=>time});
 const a=reader.read('a'),again=reader.read('a');assert.equal(a,again);await Promise.all([a,reader.read('b'),reader.read('c')]);assert.equal(calls,3);assert.equal(max,2);await reader.read('a');assert.equal(calls,3);await reader.read('a',{force:true});assert.equal(calls,4);time=31;await reader.read('a');assert.equal(calls,5);
});
test('failed Passport reads are retryable and are never cached as zero',async()=>{
 let calls=0;const reader=createPassportReader(async()=>{if(++calls===1)throw Error('Offline');return {current:{coupons:0}};});await assert.rejects(reader.read('a'),/Offline/);assert.equal((await reader.read('a')).current.coupons,0);assert.equal(calls,2);
});
test('roster loading includes every page and does not silently accept incomplete data',async()=>{
 const requests=[];const members=await loadCouponMembers(async args=>{requests.push(args);return Array.from({length:args.page?2:30},(_,i)=>({...member(String(args.page*30+i)),totalCount:32}));});assert.equal(members.length,32);assert.equal(requests.length,2);assert.ok(requests.every(r=>r.alliance==='NvSP'&&r.server==='1616'&&!r.duelView));
 await assert.rejects(loadCouponMembers(async args=>args.page?[]:[{...member('a'),totalCount:2}]),/incomplete/);await assert.rejects(loadCouponMembers(async()=>({error:'denied'})),/could not/);assert.deepEqual(await loadCouponMembers(async()=>[]),[]);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createRosterLoader,passportSummary} from '../hub-roster-data.mjs';
import {createFeatureLoader} from '../hub-feature-loader.mjs';
import {couponRow,summarizeCoupons,rosterPassportCurrent} from '../coupon-data.mjs';
const roster=Array.from({length:100},(_,i)=>({key:String(i),name:'Player '+i,totalCount:100,passportSummary:{version:1,current:{coupons:i,planning:{hasGifts:'yes',willing:true,giftCount:1}},prefill:null}}));
test('100 roster members need four page reads, share in-flight requests, and retain exact totals',async()=>{
 let calls=0,active=0,maximum=0,time=0;
 const loader=createRosterLoader({now:()=>time}),call=async({page})=>{calls++;active++;maximum=Math.max(maximum,active);await new Promise(resolve=>setTimeout(resolve,1));active--;return roster.slice(page*30,page*30+30);};
 const [a,b]=await Promise.all([loader.load(call),loader.load(call)]);assert.equal(a,b);assert.equal(calls,4);assert.equal(maximum,3);
 const summaries=a.map(member=>couponRow(member,passportSummary(member)));assert.equal(summarizeCoupons(summaries).coupons,4950);assert.equal(summarizeCoupons(summaries).gifts,100);assert.ok(a.every(member=>passportSummary(member)));assert.equal(rosterPassportCurrent(a[0].passportSummary).coupons,0);
 await loader.load(call);assert.equal(calls,4);await loader.load(call,{force:true});assert.equal(calls,8);
 time=31000;await loader.load(call);assert.equal(calls,12);loader.invalidate();await loader.load(call);assert.equal(calls,16);
});
test('incomplete and changing rosters never become cached totals',async()=>{
 const loader=createRosterLoader();let calls=0;const bad=async({page})=>{calls++;return page?[]:roster.slice(0,30);};await assert.rejects(loader.load(bad),/changed/);await assert.rejects(loader.load(bad),/changed/);assert.equal(calls,8);
 await assert.rejects(loader.load(async({page})=>page?roster.slice(0,30):roster.slice(0,30)),/changed/);
 assert.equal(passportSummary({}),null);assert.equal(passportSummary({passportSummary:{version:1,current:null}}),null);
 assert.deepEqual(await createRosterLoader().load(async()=>[]),[]);
});
test('invalidating during a pending request cannot recache an outdated roster',async()=>{
 const loader=createRosterLoader();let release,calls=0;const stale=loader.load(async()=>{await new Promise(resolve=>release=resolve);return [{key:'old',totalCount:1}];});loader.invalidate();const fresh=await loader.load(async()=>{calls++;return [{key:'new',totalCount:1}];});release();await stale;assert.equal((await loader.load(async()=>{calls++;return [];})),fresh);assert.equal(calls,1);
});
test('rapid tab clicks initialize once and failed module loads can retry',async()=>{
 let loads=0,starts=0,fail=true;const open=createFeatureLoader(async()=>{loads++;if(fail)throw Error('Offline');return {name:'Storm'};},module=>{assert.equal(module.name,'Storm');starts++;});await assert.rejects(open(),/Offline/);fail=false;await Promise.all([open(),open(),open()]);await open();assert.equal(loads,2);assert.equal(starts,1);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {claimOrder} from '../reward-claims.mjs';
import {claimTiming,timingStats} from '../reward-timing.mjs';
import {indexPatterns,loadPatterns,assessPatterns,filterPatterns} from '../reward-patterns.mjs';
import {rewardSelection} from '../reward-export.mjs';

test('elapsed clocks preserve zero, reject false precision and never borrow a start from another player',()=>{
 const time=1797821000123;
 assert.equal(claimTiming('gift',{time}).ms,null);
 assert.equal(claimTiming('gift',{time:150}).ms,null);
 assert.equal(claimTiming('gift',{time,elapsedMs:0,clock:'sendTime'}).ms,0);
 assert.equal(claimTiming('gift',{time,elapsedMs:25,clock:'waveStartTime'}).ms,null);
 assert.equal(claimTiming('fireworks',{time,elapsedMs:25,clock:'waveStartTime'}).ms,25);
 assert.equal(claimTiming('fireworks',{time:1530}).basis,'Estimated duration');
 for(const category of ['party','dig']){
  assert.deepEqual(claimTiming(category,{time:123}),{ms:123,basis:'Reported duration'});
  assert.equal(claimTiming(category,{time}).ms,null);
 }
 const claims=[{uid:'1',time,clock:'sendTime',elapsedMs:50},{uid:'2',time:time-10,clock:'sendTime',elapsedMs:40}];
 assert.deepEqual(claimOrder({category:'gift',observed:1797825000,claims}).map(r=>[r.uid,r.ms,r.rank]),[['2',40,1],['1',50,2]]);
});

test('observer series uses one row per UID and never changes the game denominator',async()=>{
 const supplied={ref:'game',category:'fireworks',label:'Fireworks Gift',observed:1800000000,claims:[{uid:'1',name:'Host',time:500}]};
 const watch={...supplied,ref:'watch',label:'Fireworks observations',fragments:true,claims:[
  {uid:'1',name:'Host',observerMs:152.5,observerCount:2,observerSpread:55},
  {uid:'2',name:'Example',observerMs:100,observerCount:1,observerSpread:0}]};
 const {pages}=await loadPatterns({types:{fireworks:'Fireworks'},days:0,current:()=>true,
  call:async()=>({allowed:true,category:'fireworks',roster:[],lists:[supplied,watch,watch]})});
 const index=indexPatterns(pages,claimOrder),rows=assessPatterns(index);
 assert.deepEqual([index.records,index.claims,filterPatterns(rows).length],[1,1,1]);
 const shown=filterPatterns(rows,{category:'observer',sort:'median'});
 assert.equal(shown.length,2);
 assert.equal(shown[1].player.timing.median,152.5);
 assert.equal(shown[1].place,2);
 assert.equal(shown[1].player.history[0].position,null);
 const result=rewardSelection({category:'fireworks',lists:[watch],selected:watch,players:[]});
 assert.deepEqual(result.active.rows.map(r=>[r.ms,r.observers,r.spread]),[[100,1,null],[152.5,2,55]]);
 const late={...watch,claims:[watch.claims[0],{uid:'3',name:'Late'}]};
 assert.ok(claimOrder(late).every(r=>!r.rank));
 assert.deepEqual(timingStats(claimOrder(late)),{samples:1,range:null,median:152.5,fastest:152.5,estimated:false});
});

test('range compares one player across events and excludes insufficient samples when sorting',()=>{
 const lists=Array.from({length:10},(_,i)=>({category:'fireworks',ref:String(i),observed:200-i,
  claims:[{uid:'1',name:'Example',time:1000+i*3},{uid:'2',name:'Second',time:2000+i},...(i<2?[{uid:'3',time:10}]:[])]}));
 const model=indexPatterns(new Map([['fireworks',{lists,roster:[]}]]),claimOrder);
 const ordered=filterPatterns(assessPatterns(model),{sort:'range'});
 assert.deepEqual(ordered.map(r=>[r.uid,r.player.timing.range]),[['2',9],['1',27]]);
});

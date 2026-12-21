import {test} from 'node:test';
import assert from 'node:assert/strict';
import {claimOrder,counts,screenCounts} from '../reward-claims.mjs';

test('partial screens preserve local row numbers and never enter UID totals',()=>{
 const first={day:'2026-05-03',ref:'screen1',sender:'A',claims:[{name:'Example',row:2,section:'opening'},{name:'Example',row:3,section:'lower'}]};
 const second={...first,ref:'screen2',sender:'B',claims:[{name:'Example',row:2,section:'lower'},{name:'EXAMPLE',row:1,section:'lower'}]};
 const history=[first,second,first];
 assert.equal(counts(history).size,0);
 const summary=screenCounts(history);
 assert.equal(summary.size,2);
 assert.deepEqual(summary.get('Example').appearances,[{sender:'A',section:'opening',row:2},{sender:'B',section:'lower',row:2}]);
 assert.equal(summary.get('EXAMPLE').total,1);
});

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

import {participation,periodData} from '../reward-frequency.mjs';
test('fair share includes zeros and keeps guests, absent lists and ambiguous ranks separate',()=>{
 const roster=['1','2','3'].map(uid=>({uid,name:'Example'}));
 const records=[2,2,null,3,2,0,2].map((time,index)=>({
  ref:'event'+index,category:'gift',observed:1800000000-index,
  claims:[...(time===0?[]:[row('2',time)]),row('1',1),row('4',3)]}));
 const model=participation([...records,records[0]],roster,claimOrder);
 const p=model.players.find(p=>p.uid==='2');
 assert.equal(model.members,3);assert.equal(model.records,7);assert.equal(model.claims,13);
 assert.equal(model.total,20);assert.equal(model.average,13/3);
 assert.equal(p.share,6/13);assert.equal(p.rate,6/7);
 assert.equal(p.rank.known,4);
 assert.deepEqual(p.rank.sorted,[{place:2,count:4,longest:2}]);
 assert.deepEqual(p.position.sorted,[{place:1,count:6,longest:5}]);
 assert.equal(model.players.find(p=>p.uid==='3').total,0);
 assert.equal(model.players.find(p=>p.uid==='4').share,null);
 records[1].observed=records[0].observed;
 assert.equal(participation(records,roster,claimOrder).players[1].rank.sorted[0].longest,1);
});
test('date windows include older pages, stop at cutoff and reject stale results',async()=>{
 let calls=0;
 const request={category:'gift',days:7,current:()=>true,now:1800000000,call:async body=>{
  calls++;assert.equal(body.before,calls===1?undefined:'r1');
  return {category:'gift',allowed:true,roster:[],more:true,lists:[{...untimed,ref:'r'+calls,observed:1800000000-(calls===1?5:8)*86400}]};
 }};
 const data=await periodData(request);
 assert.equal(calls,2);assert.equal(data.lists.length,1);
 assert.equal(await periodData({...request,current:()=>false}),undefined);
 assert.deepEqual(await periodData({...request,call:async()=>({allowed:false})}),{denied:true});
});

import {itemText,validRecord} from '../reward-items.mjs';
test('pending digs have no participation denominator and no invented payout',async()=>{
 const pending={category:'dig',ref:'one',sharedByUid:'12',sender:'',observed:1800000000,claims:[]};
 assert.equal(validRecord(pending,'dig'),true);
 assert.equal(validRecord({...pending,sharedByUid:undefined},'dig'),false);
 const observed={...pending,observed:1799999999,ref:'two',claims:[row('12',10),row('13',4)]};
 const scope=await periodData({category:'dig',days:0,current:()=>true,call:async()=>({
  category:'dig',allowed:true,lists:[pending,observed],roster:[],more:false})});
 assert.equal(scope.lists.length,2);
 const model=participation(scope.lists,[],claimOrder);
 assert.equal(model.records,1);
 assert.equal(model.players[0].rate,1);
 assert.equal(model.players[0].uid,'13');
 assert.equal(itemText({type:7,id:510035,quantity:8}),'Drone Parts × 8');
 assert.equal(itemText({type:1,id:510035,quantity:8}),'#1/510035 × 8');
});

test('history loads both 25-list pages and resolves only missing display names',async()=>{
 const call=async ({before,analysis})=>{
  assert.equal(analysis,undefined);
  if(before)assert.equal(before,'r24');
  const lists=Array.from({length:25},(_,i)=>({...untimed,observed:1800000000-i,ref:'r'+(i+(before?25:0)),
    senderUid:'9',sender:i?'Existing':''}));
  return {allowed:true,category:'gift',lists,more:!before,names:{'9':'Matched'}};
 };
 const result=await periodData({category:'gift',days:0,call,current:()=>true,analysis:false});
 assert.equal(result.lists.length,50);
 assert.equal(result.lists[0].sender,'Matched');
 assert.equal(result.lists[1].sender,'Existing');
 assert.equal(counts(result.lists).get('2').total,50);
 assert.equal(participation(result.lists,[],claimOrder).records,50);
});

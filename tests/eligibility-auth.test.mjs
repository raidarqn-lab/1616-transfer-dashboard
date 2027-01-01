import test from 'node:test';
import assert from 'node:assert/strict';
import {createManualAuthHandler} from '../deployment/manual-accounts/auth-handler.js';
import {suggestions} from '../eligibility-suggestions.mjs';
const token='a'.repeat(64),id='ba467fd3-e694-47dc-a706-9207038810ac';
function request(body,value=token){
 return new Request('https://fixture.test',{method:'POST',headers:{Origin:'https://nova.join1616.com','Content-Type':'application/json','x-nova-session':value},body:JSON.stringify(body)});
}
test('Passport only passes session and review fields, omits staff notes, identity and daily VS evidence',async()=>{
 const calls=[];
 const handler=createManualAuthHandler({rpc:async(action,args)=>{
  calls.push([action,args]);
  return {allowed:true,today:'2026-12-31',staff:'private',entries:[{id,version:1,category:'awards',award:'top-vs',reason:'vs-strategy',incidentOn:'2026-12-29',eligibleOn:'2027-01-05',position:null,reviewStatus:null,note:'private',playerKey:'private',dailyVS:42}]};
 }});
 const spoof={accountId:'private',playerKey:'private',staffEmail:'private',token:'private',outcome:'revoke'};
 const action='member-eligibility-list',review='member-eligibility-review';
 assert.equal((await handler(request({action},''))).status,401);
 const result=await handler(request({action,...spoof}));
 assert.equal(result.headers.get('cache-control'),'no-store');
 const data=await result.json();
 assert.equal(data.entries[0].incidentOn,null);
 assert.doesNotMatch(JSON.stringify(data),/private|dailyVS/);
 for(const message of [{},'x'.repeat(501)])assert.equal((await handler(request({action:review,id,version:1,message}))).status,400);
 await handler(request({action:review,id,version:1,message:' check ',...spoof}));
 assert.deepEqual(calls,[[action,{token}],[review,{token,id,version:1,message:'check'}]]);
});
test('conflict and denial return no data',async()=>{
 for(const [state,status] of [[{conflict:true},409],[{allowed:false},403],[{error:'invalid_session'},401]]){
  const handler=createManualAuthHandler({rpc:async()=>({...state,entries:['private']})});
  const response=await handler(request({action:'member-eligibility-list'}));
  assert.equal(response.status,status);assert.doesNotMatch(await response.text(),/private/);
 }
});
test('ledger prefill ignores reversed, future, stale and non-Storm evidence',()=>{
 const sample={category:'desert-absent',automatic:true,day:'2026-12-29'};
 assert.deepEqual(suggestions([sample,{...sample,day:'2026-12-30',reversed:true},{...sample,day:'2027-01-01'},{...sample,category:'vs'},{...sample,day:'2026-12-15',category:'canyon-absent'}],'2026-12-31'),[{category:'desert',reason:'no-show',incidentOn:'2026-12-29'}]);
});
test('verified member evidence allows only dated violations, with private metadata stripped',async()=>{
 const v={date:'2026-12-28',week:'2026-12-28',strategy:'conserve',score:0,limit:7200000,reason:'vs-under'};
 const valid={id,category:'awards',evidence:[{...v,note:'private'}]};
 const handler=createManualAuthHandler({rpc:async()=>({allowed:true,today:'2026-12-31',entries:[
  valid,{...valid,evidence:[{...v,score:7200000}]},{...valid,evidence:[v,v]},
  {id,category:'desert',storm:{mode:'canyon',team:'A',role:'sub',uid:'private'}}
 ]})});
 const response=await handler(request({action:'member-eligibility-list'}));
 const {entries}=await response.json();
 assert.deepEqual(entries[0].evidence,[v]);
 assert.equal(entries[1].evidence,undefined);
 assert.equal(entries[2].evidence,undefined);
 assert.deepEqual(entries[3].storm,{mode:'canyon',team:'A',role:'sub'});
 assert.doesNotMatch(JSON.stringify(entries),/private/);
});

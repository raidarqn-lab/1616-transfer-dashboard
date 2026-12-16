import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHandler,modal,panel} from '../supabase/functions/feedback-discord/interactions.mjs';
const keys=await crypto.subtle.generateKey('Ed25519',true,['sign','verify']);
const publicKey=Buffer.from(await crypto.subtle.exportKey('raw',keys.publicKey)).toString('hex');
const appId='111111111111111111',guildId='222222222222222222',channelId='333333333333333333';
const event={id:'999999999999999999',application_id:appId,guild_id:guildId,channel_id:channelId,member:{user:{id:'123456789123456789'}},token:'fake'};
async function run(input,{bad=false,age=0,result={reference:'BUG-11'}}={}){
 const saves=[],receipts=[],tasks=[];
 const handler=createHandler({appId,guildId,channelId,publicKey,
  save:async p=>{saves.push(p);return result},reply:async(_,txt)=>receipts.push(txt),waitUntil:task=>tasks.push(task)});
 const body=JSON.stringify(input),timestamp=String(Math.floor(Date.now()/1000)-age);
 const signature=await crypto.subtle.sign('Ed25519',keys.privateKey,Buffer.from(timestamp+body));
 const response=await handler(new Request('https://test.invalid',{method:'POST',body:body+(bad?' ':''),headers:{
  'x-signature-timestamp':timestamp,'x-signature-ed25519':Buffer.from(signature).toString('hex')}}));
 await Promise.all(tasks);
 return {code:response.status,data:response.ok?await response.json():null,saves,receipts};
}
function submitted(kind){
 const data=modal(kind).data;
 for(const {component:c} of data.components){
  if(c.type===3)c.values=['passport'];else c.value='Private 内容';
 }
 return {...event,type:5,data};
}
test('signed ping, modified request, stale signature, wrong guild and wrong channel',async()=>{
 assert.equal((await run({type:1,application_id:appId})).data.type,1);
 for(const opts of [{bad:true},{age:310}])assert.equal((await run(submitted('bug'),opts)).code,401);
 for(const field of ['channel_id','guild_id','application_id']){
  const r=await run({...submitted('bug'),[field]:'777777777777777777'});
  assert.equal(r.saves.length,0);
 }
});
for(const kind of ['bug','idea'])test('panel to private receipt for '+kind,async()=>{
 const button=panel().components[0].components.find(c=>c.custom_id==='feedback:'+kind);
 const opened=await run({...event,type:3,data:{custom_id:button.custom_id,component_type:2}});
 assert.deepEqual(opened.data,modal(kind));
 const result=await run(submitted(kind),{result:{reference:kind.toUpperCase()+'-12'}});
 assert.deepEqual(result.data,{type:5,data:{flags:64}});
 assert.equal(result.saves[0].kind,kind);assert.equal(result.saves[0].author,event.member.user.id);
 assert.equal(result.saves[0].title,'Private 内容');assert.ok(!('token' in result.saves[0]));
 assert.match(result.receipts[0],/-12/);assert.doesNotMatch(result.receipts[0],/Private/);
});
test('malformed and duplicate answers rejected, no false success',async()=>{
 for(const mutate of [f=>f[0].component.values=['unknown'],f=>f[1].component.value=' ',f=>f.push(f[0]),f=>f[2].component.value='X'.repeat(1801)]){
  const e=submitted('bug');mutate(e.data.components);const r=await run(e);
  assert.equal(r.saves.length,0);assert.equal(r.data.data.flags,64);
 }
 for(const result of [null,{limited:true}])assert.doesNotMatch((await run(submitted('idea'),{result})).receipts[0],/Received/);
});

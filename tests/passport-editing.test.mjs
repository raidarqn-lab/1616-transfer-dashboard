import test from 'node:test';
import assert from 'node:assert/strict';
import {PLAYER_LANGUAGES,configureSquadPower,alignSquadPower,powerFromMillions,snapshotChanges,planningInput,profileStatsFromPassport} from '../passport-edit-core.mjs';
import {createManualAuthHandler} from '../deployment/manual-accounts/auth-handler.js';
const current={coupons:200,totalHeroPower:123456789,profession:'Engineer',preferredLanguage:'en',winWinUnlocked:true,squads:[{type:'Tank',power:54000001},{type:'Aircraft',power:42000000},{type:'Missile',power:32000000},null]};
const values=()=>({...current,squads:current.squads.map(s=>s?{...s,power:String(s.power/1e6)}:null)});
test('additional game languages have native display names',()=>{
 for(const [code,label] of Object.entries({pl:'Polski',ru:'Русский',ja:'日本語',nl:'Nederlands',it:'Italiano',tr:'Türkçe'}))
  assert.equal(PLAYER_LANGUAGES[code],label);
});
test('game-managed language cannot be overwritten and missing language never blocks other edits',()=>{
 for(const preferredLanguage of ['pl',null,undefined]){
  assert.deepEqual(snapshotChanges({...current,preferredLanguage},{...values(),coupons:'3',preferredLanguage:'fr'},{gameLanguage:true}),{coupons:3});
 }
 assert.throws(()=>snapshotChanges(current,{...values(),preferredLanguage:''}));
});
test('coupon-only editing preserves exact powers and sends only the changed field',()=>{
 assert.deepEqual(snapshotChanges(current,values()),{});
 assert.deepEqual(snapshotChanges(current,{...values(),coupons:'0'}),{coupons:0});
 assert.equal(powerFromMillions('54.000001','S1'),54000001);
 for(const value of ['', '-1','1e3','54,92','Infinity','1.1234567'])assert.throws(()=>powerFromMillions(value,'S1'));
 for(const value of ['', '-1','1.5','1000000000'])assert.throws(()=>snapshotChanges(current,{...values(),coupons:value}));
});
test('squad removal and profession changes retain server contract',()=>{
 const v=values();v.squads[3]={type:'Mixed',power:'31.25'};
 assert.equal(snapshotChanges(current,v).squads[3].power,31250000);
 assert.deepEqual(snapshotChanges(current,{...values(),profession:'War Leader'}),{profession:'War Leader',winWinUnlocked:false});
 const p={willing:true,hasGifts:'yes',updatedAt:'yesterday',blocks:[{day:1}],alts:[{name:'Test'}]};
 assert.deepEqual(planningInput(p),{willing:'yes',hasGifts:'yes',blocks:[{day:1}],alts:[{name:'Test'}]});assert.equal(p.willing,true);
});
const request=(body,headers={})=>new Request('https://example.test',{method:'POST',headers:{Origin:'https://portal.join1616.com','Content-Type':'application/json',...headers},body:JSON.stringify(body)});
test('staff Passport saves use verified Google or leadership sessions and ignore forged identity',async()=>{
 for(const token of ['google','np_'+'a'.repeat(64)]){
  const calls=[];const handler=createManualAuthHandler({verifyGoogle:async()=>({email:'leader@test'}),rpc:async(action,args)=>{calls.push([action,args]);return action==='session'?{user:{leaderEmail:'leader@test'}}:{ok:true};}});
  const response=await handler(request({action:'hub-passport-save',staffEmail:'forged',playerKey:'p0',data:{coupons:0},revision:1,actor:'owner',token:'forged'},{'X-Portal-Token':token}));
  assert.equal(response.status,200);assert.deepEqual(calls.at(-1),['hub-passport-save',{staffEmail:'leader@test',playerKey:'p0',data:{coupons:0},revision:1}]);
 }
});
test('missing authentication and ordinary member sessions cannot save another Passport',async()=>{
 let writes=0;const handler=createManualAuthHandler({rpc:async(action)=>{if(action==='session')return {user:{playerRef:'p0'}};writes++;return {};}});
 const body={action:'hub-passport-save',playerKey:'p1',staffEmail:'owner',data:{coupons:99},revision:1};
 assert.equal((await handler(request(body))).status,401);
 assert.equal((await handler(request(body,{'X-Nova-Session':'a'.repeat(64)}))).status,401);
 assert.equal((await handler(request(body,{'X-Portal-Token':'np_'+'a'.repeat(64)}))).status,403);assert.equal(writes,0);
});
test('revision conflicts and revoked access remain distinguishable to the editor',async()=>{
 for(const [code,status] of [['record_changed',409],['access_denied',403],['passport_missing',400]]){
  const handler=createManualAuthHandler({verifyGoogle:async()=>({email:'leader@test'}),rpc:async()=>({error:code})});
  const response=await handler(request({action:'hub-passport-save'},{'X-Portal-Token':'google'}));assert.equal(response.status,status);assert.equal((await response.json()).code,code);
 }
});

test('shared player statistics validate optional values and map exact THP units',()=>{
 const v={...values(),professionLevel:'101',kills:'0',hqLevel:'36'};
 assert.deepEqual(snapshotChanges(current,v),{professionLevel:101,kills:0,hqLevel:36});
 assert.deepEqual(profileStatsFromPassport({...current,professionLevel:101,kills:0,hqLevel:36}),{power:123.456789,profession:101,kills:0,hqLevel:36});
 assert.deepEqual(profileStatsFromPassport({hqLevel:null}),{hqLevel:null});
 for(const bad of [{hqLevel:'101'},{professionLevel:'-1'},{kills:'1.5'},{professionLevel:'1001'}])assert.throws(()=>snapshotChanges(current,{...v,...bad}));
 assert.deepEqual(snapshotChanges(current,{...values(),kills:''}),{kills:null});
});

test('squad arrows step by 0.01M and preserve the point remainder on entry and reload',()=>{
 let onInput;
 const input={value:'54.92',addEventListener(event,fn){assert.equal(event,'input');onInput=fn;}};
 configureSquadPower(input);
 assert.equal(input.inputMode,'decimal');
 assert.equal(input.step,'0.01');
 assert.equal(input.min,'0.01');
 for(const [value,base] of [['54.920001','0.000001'],['78.25','0.01'],['0.001','0.001'],['999999.999999','0.009999'],['','0.01'],['0','0.01']]){
  input.value=value;
  onInput();
  assert.equal(input.min,base);
  assert.equal(input.value,value);
  assert.equal(input.step,'0.01');
 }
 input.value='43.123456';
 alignSquadPower(input);
 assert.equal(input.min,'0.003456');
});

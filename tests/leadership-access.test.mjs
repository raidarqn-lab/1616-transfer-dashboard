import test from 'node:test';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {parseAlliances,permissions,changes,resolveMember,leaderGroups} from '../leadership-access.mjs';

test('alliance labels round trip through stable keys without duplicate grants',()=>{
 assert.deepEqual(parseAlliances('  nvsp, BaDa, NvEM, WaE, wae, , NvSP'),['NvSP','NvEM','WaE']);
 assert.deepEqual(parseAlliances(' ,  , '),[]);
});
test('review shows only changed fields and keeps owner administration out of editable grants',()=>{
 const original=permissions({role:'master',alliances:['NvEM'],events:true,accountsManage:true});
 const after=permissions({...original,alliances:['BaDa'],bounties:true,transferAccess:true});
 assert.deepEqual(changes(original,after),['bounties','transferAccess']);
 assert.equal(after.accountsManage,true);
 assert.equal(changes(null,after).includes('accountsManage'),false);
});
test('member controls require one exact leader, player and account, never just a name',()=>{
 const email='leader@example.invalid';
 const linked={targetEmail:email,playerKey:'p1',playerName:'Blue',id:'account1'};
 const member={...linked,state:'active'};
 const match=(rows,roster=[member])=>resolveMember(email,rows,roster).account;
 assert.equal(match([{...linked,targetEmail:'other@example.invalid'},linked]),member);
 assert.equal(match([{...linked,targetEmail:email.toUpperCase()}]),member);
 for(const bad of [{targetEmail:null},{targetEmail:'other@example.invalid'},{playerKey:null},{playerKey:'p2'},
  {id:'old'},{accountType:'applicant_messenger'},{accountType:'leadership_report'}]){
  assert.equal(match([{...linked,...bad}]),undefined);
 }
 assert.equal(match([linked,linked]),undefined);
 assert.equal(match([linked],[member,member]),undefined);
 assert.equal(match([linked],[]),undefined);
 assert.equal(match([linked],[{...member,state:'unexpected'}]),undefined);
 const setup={playerKey:'p1',state:'needs_setup'};
 assert.equal(match([{...linked,id:null}],[setup]),setup);
});

test('group exact linked players across sign-ins without equating names or sharing their form data',()=>{
 const base={status:'active',role:'r4',displayName:'Blue',playerKey:'p1',username:'primary',primaryLogin:'main@example.invalid',linkedPassword:{username:'extra'}};
 const staff=[{...base,email:'roster@example.invalid'}, {...base,email:base.primaryLogin,role:'master',transferAccess:true},
  {...base,email:'former@example.invalid',status:'revoked'},
  {displayName:'Blue',email:'duplicate@example.invalid',status:'active',playerKey:'p2'},
  {displayName:'Blue',email:'unlinked@example.invalid',status:'active'}];
 assert.equal(leaderGroups(staff).length,3);
 assert.equal(leaderGroups(staff,'admin').length,1);
 assert.equal(leaderGroups(staff,'transfer')[0].primary,staff[1]);
 assert.equal(leaderGroups(staff,'revoked')[0].primary,staff[2]);
 for(const query of ['extra','@PRIMARY','roster@','former@']){
  const [group]=leaderGroups(staff,'active',query);
  assert.equal(group.primary,staff[1]);
  assert.equal(group.rows.length,3);
 }
 assert.equal(staff[0].role,'r4');
});

test('the staff gateway forwards deletion only under the verified identity',async()=>{
 const bundle=readFileSync(new URL('../deployment/toolkit-rosters/index.bundled.ts',import.meta.url),'utf8');
 const source=bundle.slice(0,bundle.indexOf('const liveUrl=Deno.env'));
 const {createBountyHandler}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
 const calls=[];
 const handler=createBountyHandler({
  staffIdentity:async()=>({email:'verified@example.invalid'}),
  memberIdentity:async()=>({id:'member'}),
  store:async(action,args)=>{calls.push({action,args});return {ok:true}}
 });
 const payload={action:'hub-staff-delete',email:'leader@example.invalid',confirmed:true,expectedVersion:'sample',
  expectedAccess:{'leader@example.invalid':{version:'sample'}}};
 const request=headers=>handler(new Request('https://hub.test/',{method:'POST',
  headers:{origin:'https://portal.join1616.com','content-type':'application/json',...headers},
  body:JSON.stringify({...payload,staffEmail:'forged@example.invalid',accountId:'x',leaderEmail:'forged@example.invalid'})}));
 assert.equal((await request({'x-nova-session':'member'})).status,403);
 assert.equal(calls.length,0);
 assert.equal((await request({'x-portal-token':'staff'})).status,200);
 assert.equal(calls.length,2);
 assert.deepEqual(calls[1],{action:payload.action,args:{...payload,staffEmail:'verified@example.invalid'}});
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {parseAlliances,permissions,changes,resolveMember} from '../leadership-access.mjs';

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

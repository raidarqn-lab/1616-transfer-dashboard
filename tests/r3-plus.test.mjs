import test from 'node:test';
import assert from 'node:assert/strict';
import {isR3Plus,responsibilityCandidates,saveR3Plus} from '../r3-plus.mjs';
import {selectMembers} from '../alliance-members.mjs';
test('R3+ is a designation, not an extra in-game rank',()=>{
 const support={key:'a',name:'Support',alliance:'NvSP',server:1616,allianceRank:'R3',r3Plus:true};
 const normal={...support,key:'b',name:'Member',r3Plus:false};
 assert.ok(isR3Plus(support));assert.equal(isR3Plus({...support,allianceRank:'R4'}),false);
 assert.equal(selectMembers([support,normal],{rank:'R3'}).length,2);
 assert.deepEqual(selectMembers([support,normal],{support:'r3-plus'}),[support]);
 assert.equal(support.allianceRank,'R3');
});
test('assignment choices include R4/R5 and designated R3, excluding ordinary R3 and stale marks',()=>{
 const p=(name,allianceRank,r3Plus=false)=>({name,allianceRank,r3Plus});
 const candidates=responsibilityCandidates([p('R5','R5'),p('R4','R4'),p('Support','R3',true),p('Regular','R3'),p('Stale','R2',true)]);
 assert.deepEqual(candidates.map(p=>p.name),['R4','R5','Support']);
});
test('designation writes carry only the designation, stable player ID and revision',async()=>{
 const player={key:'id1',name:'Support',allianceRank:'R3',revision:4};let sent;
 const result=await saveR3Plus(player,true,async request=>{sent=request;return {player:{...player,r3Plus:true,revision:5}};});
 assert.deepEqual(sent,{action:'hub-content-save',kind:'r3-plus',playerKey:'id1',revision:4,enabled:true});
 assert.equal(result.allianceRank,'R3');assert.equal(player.allianceRank,'R3');
 await assert.rejects(saveR3Plus(player,true,async()=>({error:'Another leader changed this designation.'})),/Another leader/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {growthValue,playerGrowth,summarizeGrowth,sortGrowth,growthRank} from '../player-growth-core.mjs';
const member={key:'a',name:'A'};
const sample=(savedAt,kills,squads)=>({savedAt,data:{kills,squads}});
const record={history:[sample('2026-12-01',0),sample('2026-12-08',100),sample('2026-12-15',150)]};
test('rank order retains the R3+ designation between R4 and R3',()=>{
 const rows=[{member:{name:'R3',allianceRank:'R3'}},{member:{name:'R3+',allianceRank:'R3',r3Plus:true}},{member:{name:'R5',allianceRank:'R5'}}];
 assert.deepEqual(sortGrowth(rows,'rank').map(r=>growthRank(r.member)),['R5','R3+','R3']);
});
test('zero kills is a real baseline, not missing; percentage with zero baseline stays unavailable',()=>{
 const row=playerGrowth(member,record,{metric:'kills',now:Date.parse('2026-12-15T12:00Z')});
 assert.equal(row.delta,150);assert.equal(row.percent,null);assert.equal(row.state,'growing');
});
test('period baseline is latest at or before cutoff; no invented baseline or future records',()=>{
 const options={metric:'kills',days:7,now:Date.parse('2026-12-15T12:00Z')};
 assert.equal(playerGrowth(member,record,options).delta,50);
 assert.equal(playerGrowth(member,{history:[record.history[2]]},options).delta,null);
 assert.equal(playerGrowth(member,{history:[...record.history,sample('2027-01-01',999)]},options).current,150);
 assert.equal(playerGrowth(member,{history:record.history.slice(0,2)},options).delta,null);
});
test('squad total requires known primary squads and treats unused squad 4 as absent',()=>{
 assert.equal(growthValue({squads:[{power:1},{power:2},{power:3},null]}),6);
 assert.equal(growthValue({squads:[{power:1},null,{power:3},null]}),null);
 assert.equal(growthValue({squads:[{power:1},{power:2},{power:3},{power:'4'}]}),null);
 assert.equal(growthValue({squads:[{power:1}]},'s1'),1);
});
test('a cleared current value is missing rather than an old historical value',()=>{
 const row=playerGrowth(member,{...record,current:{updatedAt:'2026-12-16',kills:null}},{metric:'kills',now:Date.parse('2026-12-17')});
 assert.equal(row.current,null);assert.equal(row.state,'missing');assert.equal(row.delta,null);
});
test('declines, unchanged values and missing records remain distinct; least growth excludes missing',()=>{
 const row=playerGrowth(member,{history:[sample('2026-12-01',100),sample('2026-12-15',50)]},{metric:'kills',now:Date.parse('2026-12-16')});
 const missing=playerGrowth({key:'b',name:'B'},null,{metric:'kills'});
 assert.equal(row.state,'declining');assert.equal(row.delta,-50);assert.equal(missing.state,'missing');
 assert.equal(summarizeGrowth([row,missing]).least.member.key,'a');
 assert.equal(summarizeGrowth([missing]).delta,null);
 assert.equal(sortGrowth([missing,row],'delta','asc')[0].member.key,'a');
});

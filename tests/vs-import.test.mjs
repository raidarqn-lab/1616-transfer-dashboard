import test from 'node:test';
import assert from 'node:assert/strict';
import {vsReference,portalRoster,vsCandidates,availablePlayer,validateScreenshots} from '../vs-import-core.mjs';
const players=[{key:'one',name:'Kính Hoa 镜花',sourceUid:'100',alliance:'NvSP',server:'1616',aliases:['Mirror'],previousGameNames:[{name:'Kihn Hoa'},{name:'New Contact'}]},{key:'two',name:'Other',alliance:'WaE',server:'1616'},{key:'three',name:'Twin',alliance:'NvSP',server:'1616',aliases:['Mirror']}];
test('game day and weekly Monday remain separate and invalid dates rejected',()=>{assert.equal(vsReference('daily','2026-12-07'),'VSDMON-20261207');assert.equal(vsReference('weekly','2026-12-07'),'VSW-20261207');for(const [k,d] of [['daily','2026-12-06'],['weekly','2026-12-08'],['daily','2026-02-30']])assert.throws(()=>vsReference(k,d));});
test('only current roster is suggested; previous names and aliases match without losing identities',()=>{const roster=portalRoster(players);assert.equal(roster.members.length,2);assert.equal(vsCandidates(roster,['Kihn Hoa'])[0].key,'one');assert.equal(vsCandidates(roster,['Mirror']).filter(p=>p.nameSimilarity===1).length,2);assert.equal(vsCandidates(roster,['New Contact']).filter(p=>p.nameSimilarity===1).length,0);assert.ok(vsCandidates(roster,['New Contact']).every(p=>p.key!=='two'));assert.throws(()=>portalRoster([...players,players[0]]));});
test('do not allow a profile twice; excluded overlaps release the match',()=>{const a={playerKey:'one'},b={playerKey:''};assert.equal(availablePlayer({key:'one'},[a,b],b),false);assert.equal(availablePlayer({key:'one'},[a,b],a),true);a.excluded=true;assert.equal(availablePlayer({key:'one'},[a,b],b),true);});
test('bounded image uploads',()=>{validateScreenshots([{type:'image/png',size:5}]);assert.throws(()=>validateScreenshots([]));assert.throws(()=>validateScreenshots([{type:'image/svg+xml',size:50}]));assert.throws(()=>validateScreenshots([{type:'image/png',size:11*1024*1024}]));});

test('weekly donation references never collide with VS',()=>{
 assert.equal(vsReference('weekly','2026-12-07','donations'),'DNW-20261207');
 assert.throws(()=>vsReference('daily','2026-12-07','donations'));
 assert.throws(()=>vsReference('weekly','2026-12-08','donations'));
});

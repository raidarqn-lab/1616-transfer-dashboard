import test from 'node:test';
import assert from 'node:assert/strict';
import {directoryRank} from '../directory-rank.mjs';

test('Contacts displays sourced rank without changing trusted rank or access',()=>{
 const record={allianceRank:'R3',directoryAllianceRank:'R4',portalAccess:{allianceHub:'Denied'}};
 assert.equal(directoryRank(record),'R4');
 assert.equal(record.allianceRank,'R3');
 assert.equal(record.portalAccess.allianceHub,'Denied');
});
test('explicit empty or invalid directory ranks never revive an old trusted rank',()=>{
 for(const directoryAllianceRank of [null,'','R3+','R9','5'])assert.equal(directoryRank({allianceRank:'R5',directoryAllianceRank}),null);
 assert.equal(directoryRank({allianceRank:'R2'}),'R2');
 assert.equal(directoryRank({details:{allianceRank:'R1'}}),'R1');
 assert.equal(directoryRank({details:{allianceRank:'R5'},directoryAllianceRank:'R3'}),'R3');
});

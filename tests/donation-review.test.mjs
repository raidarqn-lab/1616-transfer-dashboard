import test from 'node:test';
import assert from 'node:assert/strict';
import {isNvSPMember,searchDonationPlayers,scopeDonationRows,donationScopeError} from '../donation-review.mjs';
import {portalRoster,vsRowCandidates} from '../vs-import-core.mjs';
import {applyAutomaticRosterMatches,scoreRowConfirmed} from '../vs-auto-match.mjs';
const member={key:'nvsp',name:'Kính Hoa 镜花',alliance:'NvSP',server:'1616',aliases:['Mirror'],previousGameNames:[{name:'Kihn Hoa'}]};
test('donation search sends the NvSP filter and rejects unrelated, deleted and merged responses',async()=>{
 let request;const players=[member,{...member,key:'opponent',alliance:'Ll0N',server:'1605'},{...member,key:'serverTwin',server:'1605'},{...member,key:'deleted',deleted:true},{...member,key:'merged',mergedInto:'nvsp'}];
 const result=await searchDonationPlayers(async args=>{request=args;return {players};},'Mirror');
 assert.deepEqual(result.players,[member]);assert.equal(request.query,'Mirror');assert.deepEqual(request.filter.children.map(f=>f.value),['NvSP','1616']);
 assert.ok(isNvSPMember({...member,alliance:'[NvSP] Nova Sapphire'}));
});
test('NvSP donations use aliases and previous names, save clear matches and group duplicate screenshots',()=>{
 const roster=portalRoster([member,{...member,key:'outside',alliance:'WaE',name:'Mirror'}]);
 const rows=[{name:'Kihn Hoa',score:'35000',rank:1,page:1},{name:'Mirror',score:'35000',rank:1,page:2}];
 scopeDonationRows(rows,roster);const result=applyAutomaticRosterMatches(rows,[roster]);
 assert.equal(result.matched,1);assert.equal(result.duplicates,1);assert.ok(scoreRowConfirmed(rows[0]));assert.equal(rows[0].playerKey,'nvsp');assert.equal(rows[0].allianceServer,'1616');
 assert.equal(vsRowCandidates(roster,{name:'镜花'},true)[0].key,'nvsp');
});
test('wrong saved links remain reviewable and cannot be silently confirmed as NvSP',()=>{
 const roster=portalRoster([member]);const row={playerKey:'opponent',playerChecked:true,allianceChecked:true,scoreChecked:true,alliance:'Ll0N',allianceServer:'1605',allianceSet:true,score:'60000'};
 scopeDonationRows([row],roster);applyAutomaticRosterMatches([row],[roster]);
 assert.equal(row.playerKey,'opponent');assert.equal(row.sourceAlliance,'Ll0N');assert.equal(row.publicationError,donationScopeError);assert.equal(scoreRowConfirmed(row),false);assert.equal(scopeDonationRows([row],roster),0);
 row.playerKey='nvsp';scopeDonationRows([row],roster);applyAutomaticRosterMatches([row],[roster]);assert.equal(scoreRowConfirmed(row),true);
});

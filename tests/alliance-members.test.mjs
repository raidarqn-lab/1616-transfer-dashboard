import test from 'node:test';
import assert from 'node:assert/strict';
import {currentMembers, selectMembers} from '../alliance-members.mjs';
const member = (name, patch = {}) => ({key: name, name, alliance: 'NvSP', server: '1616', ...patch});
test('current list excludes departed members, other servers, deleted and merged records', () => {
  const rows = [member('Current'), member('Previous VS participant', {alliance: 'WaE', daily: {vs: {weeklyTotal: 500}}}), member('Other server', {server: 1700}), member('Deleted', {deleted: true}), member('Merged', {mergedInto: 'Current'}), member('Unknown server', {server: null})];
  assert.deepEqual(currentMembers(rows).map(p => p.name), ['Current']);
});
test('rank filtering and sorting keep unknown values separate and preserve names', () => {
  const rows = [member('ᓚᘏᗢMittens', {allianceRank: 'R4', power: 20}), member('Leader', {allianceRank: 'R5', power: 10}), member('Unknown', {power: null}), member('Zed', {allianceRank: 'R4', power: 0})];
  assert.deepEqual(selectMembers(rows).map(p => p.name), ['Leader', 'Zed', 'ᓚᘏᗢMittens', 'Unknown'].sort((a,b) => { const rank={Leader:5,Zed:4,'ᓚᘏᗢMittens':4,Unknown:0}; return rank[b]-rank[a] || a.localeCompare(b); }));
  assert.equal(selectMembers(rows, {rank: 'R4'}).length, 2);
  assert.equal(selectMembers(rows, {sort: 'power'})[0].name, 'ᓚᘏᗢMittens');
  assert.equal(selectMembers(rows, {query: 'mittens'})[0].name, 'ᓚᘏᗢMittens');
  assert.equal(selectMembers(rows, {rank: 'R1'}).length, 0);
});

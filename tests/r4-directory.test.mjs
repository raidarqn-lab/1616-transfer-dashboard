import test from 'node:test';
import assert from 'node:assert/strict';
import {groupResponsibilities} from '../r4-responsibilities.mjs';

test('people view shares role records, groups names, and keeps lead and backup distinct', () => {
  const train = {title: 'Trains', lead: ' Nikki ', backup: 'Sam'};
  const siege = {title: 'Siege', lead: 'Sam', backup: 'nikki'};
  const morale = {title: 'Morale', lead: 'Nikki', backup: ' NIKKI '};
  const result = groupResponsibilities([train, siege, morale]);
  assert.deepEqual(result.people.map(p => p.name), ['Nikki', 'Sam']);
  assert.deepEqual(result.people[0].lead, [train, morale]);
  assert.deepEqual(result.people[0].backup, [siege]);
  assert.equal(result.people[0].lead[0], train);
  assert.deepEqual(result.unassigned, []);
});

test('unassigned responsibilities stay visible even when a backup is assigned', () => {
  const noOwner = {title: 'Transfers', lead: ' ', backup: 'Sam'};
  const noAssignments = {title: 'Map planning'};
  const result = groupResponsibilities([noOwner, noAssignments]);
  assert.deepEqual(result.unassigned, [noOwner, noAssignments]);
  assert.deepEqual(result.people, [{name: 'Sam', lead: [], backup: [noOwner]}]);
  assert.deepEqual(groupResponsibilities([]), {people: [], unassigned: []});
});

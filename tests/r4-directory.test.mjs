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

import {categorizeResponsibilities,responsibilityActivities,filterResponsibilities,responsibilityCoverage,responsibilitySummary} from '../r4-activities.mjs';
test('five work areas retain all 31 roles without mutating saved categories or assignments',()=>{
 const copy=JSON.parse(fs.readFileSync(new URL('../deployment/r4-point-form.json',import.meta.url),'utf8'));
 const items=copy.map((role,i)=>({title:role.title,category:'Legacy category',lead:i%2?'Nikki':'',duties:role.points.join('\n')}));
 const before=structuredClone(items),groups=categorizeResponsibilities(items);
 assert.deepEqual(groups.map(g=>g.name),responsibilityActivities.map(a=>a.name));
 const flattened=groups.flatMap(g=>g.items);assert.equal(flattened.length,31);
 items.forEach(item=>assert.equal(flattened.filter(row=>row===item).length,1));assert.deepEqual(items,before);
 assert.ok(groups.find(g=>g.name==='Trains & Rewards').items.some(i=>i.title==='Reward policy & fairness'));
 assert.ok(groups.find(g=>g.name==='Alliance Development').items.some(i=>i.title==='Season preparation — mechanics & training'));
 assert.ok(groups.find(g=>g.name==='Battles & Events').items.some(i=>i.title==='Season preparation — war & SvS strategy'));
});
test('explicit work areas override inference; custom and legacy categories remain searchable',()=>{
 const items=[{title:'Alliance Trains',category:'Alliance Development'},{title:'Zombie Siege',category:'Member rewards'},{title:'Custom role',category:'Special projects'}];
 const groups=categorizeResponsibilities(items);
 assert.deepEqual(groups.find(g=>g.name==='Alliance Development').items,[items[0],items[2]]);
 assert.equal(groups.find(g=>g.name==='Battles & Events').items[0],items[1]);
 assert.deepEqual(filterResponsibilities(items,'special projects'),[items[2]]);
 assert.deepEqual(filterResponsibilities(items,'battles'),[items[1]]);
});
test('coverage and combined search expose only roles needing a primary contact',()=>{
 const items=[{title:'Train',lead:' Nikki ',backup:'Sam'},{title:'Storm',lead:' ',backup:'Sam',duties:'Prepare rosters'},{title:'Research'}];
 assert.deepEqual(responsibilityCoverage(items),{total:3,assigned:1,unassigned:2});
 assert.deepEqual(filterResponsibilities(items,'sam',true),[items[1]]);
 assert.deepEqual(filterResponsibilities(items,'prepare'),[items[1]]);
 assert.deepEqual(filterResponsibilities(items,'unknown'),[]);
 assert.deepEqual(filterResponsibilities([],''),[]);
 assert.equal(responsibilitySummary({duties:'- Plan the train.\n- Save it.\n\nDetails:\nLong notes.'}),'Plan the train.');
});

import {parseResponsibilityDuties} from '../r4-duty-format.mjs';
test('duties separate action bullets from complete handoff notes',()=>{
 assert.deepEqual(parseResponsibilityDuties('- Confirm the lead.\n- Publish the plan.\n\nDetails:\nOriginal paragraph.\n\nHandoff note.'),{blocks:[{type:'list',items:['Confirm the lead.','Publish the plan.']}],notes:'Original paragraph.\n\nHandoff note.'});
});
test('legacy paragraphs, blank duties and explicit mixed lists remain readable',()=>{
 assert.deepEqual(parseResponsibilityDuties('First paragraph.\n\nSecond paragraph.'),{blocks:[{type:'paragraph',text:'First paragraph.'},{type:'paragraph',text:'Second paragraph.'}],notes:''});
 assert.deepEqual(parseResponsibilityDuties(''),{blocks:[],notes:''});
 assert.deepEqual(parseResponsibilityDuties('Intro.\r\n• First action\r\n* Second action\r\n- <script>literal text</script>').blocks,[{type:'paragraph',text:'Intro.'},{type:'list',items:['First action','Second action','<script>literal text</script>']}]);
});

import fs from 'node:fs';
import {responsibilityLinks} from '../r4-role-links.mjs';
import {hubNavigation} from '../hub-navigation.mjs';
test('every published R4 role has valid related portal areas with current shared labels',()=>{
 const copy=JSON.parse(fs.readFileSync(new URL('../deployment/r4-point-form.json',import.meta.url),'utf8'));
 for(const role of copy){const links=responsibilityLinks(role.title);assert.ok(links.length,role.title);for(const link of links.filter(x=>!x.external)){assert.ok(hubNavigation[link.view],link.view);if(!link.tab)assert.equal(link.label,hubNavigation[link.view][0]);assert.equal(new URL(link.href,'https://portal.join1616.com').hash,'#'+link.view);}}
 assert.deepEqual(responsibilityLinks('New custom role'),[]);
 assert.deepEqual(responsibilityLinks(' SvS planning — WarZone coordination '),responsibilityLinks('SvS planning — Warzone coordination'));
});
test('rule shortcuts open the intended train tab and member guide',()=>{
 assert.equal(responsibilityLinks('Alliance Trains').find(x=>x.tab==='Rules').href,'./alliance-hub.html?trainTab=Rules#trains');
 assert.equal(responsibilityLinks('Canyon Storm & Desert Storm').find(x=>x.external).href,'https://nova.join1616.com/intake.html#rules-pvp');
});

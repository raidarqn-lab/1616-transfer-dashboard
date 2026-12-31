import {memberPresence,chatRestriction,chatHistory} from '../player-presence.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {currentMembers, selectMembers} from '../alliance-members.mjs';
import {sortRosterRows} from '../alliance-members.mjs';
const member = (name, patch = {}) => ({key: name, name, alliance: 'NvSP', server: '1616', ...patch});
test('roster sorts raw squad powers in either direction with absent squads always last',()=>{
  const rows=[member('Unknown'),member('High'),member('Low')];
  const records=new Map([['High',{squads:[{power:100000000}],updatedAt:'2026-12-07T12:00:00Z'}],['Low',{squads:[{power:9000000}],updatedAt:'2026-12-06T12:00:00Z'}]]);
  assert.deepEqual(sortRosterRows(rows,'squad1','desc',records).map(x=>x.name),['High','Low','Unknown']);
  assert.deepEqual(sortRosterRows(rows,'squad1','asc',records).map(x=>x.name),['Low','High','Unknown']);
  assert.deepEqual(rows.map(x=>x.name),['Unknown','High','Low']);
});
test('numeric roster sorting preserves zero, puts missing values last and breaks ties by name',()=>{
  const rows=[member('Missing',{kills:null}),member('Zed',{kills:10}),member('Amy',{kills:10}),member('Zero',{kills:0})];
  assert.deepEqual(sortRosterRows(rows,'kills','asc').map(x=>x.name),['Zero','Amy','Zed','Missing']);
  assert.deepEqual(sortRosterRows(rows,'kills','desc').map(x=>x.name),['Amy','Zed','Zero','Missing']);
});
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

test('rank save changes only rank with the latest revision and preserves the member on failure', async () => {
  const {saveMemberRank} = await import('../alliance-members.mjs');
  const player = member('Officer', {allianceRank: 'R3', power: 123});
  const calls = [];
  const saved = await saveMemberRank(player, 'R4', async request => {
    calls.push(request);
    return request.profileOperation === 'save'
      ? {details: {...player, allianceRank: 'R4'}} : {details: {...player}, revision: 42};
  });
  assert.equal(saved.allianceRank, 'R4');
  assert.equal(player.allianceRank, 'R3');
  assert.deepEqual(calls[1], {action: 'profile', profileOperation: 'save', playerKey: 'Officer', expectedRevision: 42, confirmed: true, changes: {allianceRank: 'R4'}});
  await assert.rejects(saveMemberRank(player, 'R4', async request => {
    if (request.profileOperation === 'save') throw Error('Revision conflict');
    return {details: player, revision: 42};
  }), /Revision conflict/);
  assert.equal(player.allianceRank, 'R3');
});

test('stale ranks and departed members cannot be overwritten by an inline change', async () => {
  const {saveMemberRank} = await import('../alliance-members.mjs');
  const player = member('Officer', {allianceRank: 'R3'});
  for (const patch of [{allianceRank: 'R5'}, {alliance: 'Other'}, {deleted: true}]) {
    let count = 0;
    await assert.rejects(saveMemberRank(player, 'R4', async () => {count++; return {details: {...player, ...patch}, revision: 43};}), /changed elsewhere/);
    assert.equal(count, 1);
  }
  await assert.rejects(saveMemberRank(player, 'R6', () => {throw Error('Must not call');}), /R1 to R5/);
});

test('nicknames and historical names find the same current member, including structured history', async () => {
  const {memberNameSubtitle}=await import('../alliance-members.mjs');
  const player=member('Scalyharry',{aliases:['Harry'],translatedName:'Harry',previousGameNames:[{name:'LizardMercer',recordedAt:'2026-12-06'},'Old Lizard'],previousName:'Original Lizard'});
  for(const query of ['harry','lizardmercer','OLD LIZARD','original lizard']) assert.equal(selectMembers([player],{query})[0].key,player.key);
  assert.equal(memberNameSubtitle(player),'Aliases: Harry · Previous Names: LizardMercer, Original Lizard, Old Lizard');
  assert.equal(memberNameSubtitle(player,'lizardmercer'),memberNameSubtitle(player));
  assert.equal(selectMembers([player],{query:'[object Object]'}).length,0);
  const history=member('Current',{aliases:['Nick'],previousName:' New Contact ',previousGameNames:[{name:'new CONTACT',date:'2026-12-06'},{name:'Second',date:'2026-11-02'},{name:'Oldest',date:'2026-10-01'},{name:'Newest',recordedAt:'2026-12-01'},{name:'Third',date:'2026-11-01'},{name:'newest',date:'2026-11-30'}]});
  assert.equal(memberNameSubtitle(history),'Aliases: Nick · Previous Names: Newest, Second, Third');
  assert.equal(selectMembers([history],{query:'Oldest'})[0].key,history.key);
  assert.equal(selectMembers([history],{query:'new contact'}).length,0);
});
test('nickname saves change aliases only and reject stale names', async()=>{
  const {saveMemberNicknames}=await import('../alliance-members.mjs');
  const player=member('Current',{aliases:['Old nickname'],previousGameNames:[{name:'Old game name'}],allianceRank:'R3'}), calls=[];
  const saved=await saveMemberNicknames(player,[' New nickname ','New nickname'],async req=>{calls.push(req);return req.profileOperation?{details:{...player,aliases:req.changes.aliases}}:{details:player,revision:6};});
  assert.deepEqual(calls[1].changes,{aliases:['New nickname']});assert.equal(saved.allianceRank,'R3');assert.deepEqual(saved.previousGameNames,player.previousGameNames);assert.equal(player.aliases[0],'Old nickname');
  await assert.rejects(saveMemberNicknames(player,['New'],async()=>({details:{...player,aliases:['Someone changed this']},revision:7})),/changed elsewhere/);
});


test('coupon sorting uses Passport balances, retains zero and keeps missing values last',()=>{
 const rows=[member('Missing'),member('High'),member('Zero')];const passports=new Map([['High',{coupons:600,couponsPrefilled:true}],['Zero',{coupons:0}]]);
 assert.deepEqual(sortRosterRows(rows,'coupons','desc',passports).map(p=>p.name),['High','Zero','Missing']);assert.deepEqual(sortRosterRows(rows,'coupons','asc',passports).map(p=>p.name),['Zero','High','Missing']);
});

import {renderMemberBatches} from '../alliance-members.mjs';
test('a roster shows the first screen immediately and stops appending when filtered or replaced',()=>{
 const rows=Array.from({length:101},(_,i)=>i),seen=[],frames=[];
 let current=true;
 const start=()=>renderMemberBatches(rows,batch=>seen.push(...batch),()=>current,job=>frames.push(job));
 start();assert.deepEqual(seen,rows.slice(0,20));assert.equal(frames.length,1);
 current=false;frames.shift()();assert.equal(frames.length,0);assert.equal(seen.length,20);
 current=true;seen.length=0;start();
 while(frames.length)frames.shift()();
 assert.deepEqual(seen,rows);
});

import {rankedRatings,weeklyChange} from '../roster-avr.mjs';
test('weekly arrows use overall points, including a zero baseline, without floating point noise',()=>{
 assert.equal(weeklyChange({overall:88.1,previous:86.7}),1.4);
 assert.equal(weeklyChange({overall:86.7,previous:88.1}),-1.4);
 assert.equal(weeklyChange({overall:0,previous:0}),0);
 assert.equal(weeklyChange({overall:5,previous:null}),null);
 assert.equal(weeklyChange({overall:5,previous:0}),5);
});
test('ratings sort independently from alliance rank with tied places and unrated members last',()=>{
 const rows=['X','B','A','C'].map(name=>member(name));
 const ratings=rankedRatings({A:{overall:90,recent:95,lifetime:81},B:{overall:90,recent:90,lifetime:90},C:{overall:0,recent:0,lifetime:0}});
 const order=(field,direction)=>sortRosterRows(rows,field,direction,new Map(),ratings).map(p=>p.key).join('');
 assert.equal(order('overall','desc'),'ABCX');assert.equal(order('recent','asc'),'CBAX');
 assert.equal(order('lifetime','desc'),'BACX');
 assert.equal(ratings.get('B').places.overall,1);assert.equal(ratings.get('C').places.overall,3);
});

import {missingRanks,selectStandings} from '../meteorite.mjs';
test('Meteorite keeps both rounds separate, exposes gaps and preserves rank during search',()=>{
 const rows=[{round:1,board:'alliance',rank:1,tag:'NvSP'},{round:2,board:'alliance',rank:3,tag:'NvSP'},{round:2,board:'player',rank:1,tag:'NvSP'}];
 assert.deepEqual(missingRanks(selectStandings(rows,2,'alliance')),[1,2]);
 assert.deepEqual(selectStandings(rows,2,'alliance','nvs'),[rows[1]]);
 assert.deepEqual(selectStandings(rows,1,'player'),[]);
});

test('NvSP flag filters combine with trusted ranks and name filters while canonicalizing aliases',()=>{
 const rows=[member('Alias GB',{profileFlag:'UK',allianceRank:'R3'}),member('Canonical GB',{profileFlag:'GB',allianceRank:'R4'}),member('Canada',{profileFlag:'CA',allianceRank:'R3'}),member('Unknown',{profileFlag:'UN'}),member('Ambiguous',{profileFlag:'NIR'}),member('Missing'),member('Departed GB',{alliance:'Other',profileFlag:'GB'})];
 assert.deepEqual(selectMembers(rows,{profileFlag:'GB',sort:'name'}).map(p=>p.name),['Alias GB','Canonical GB']);
 assert.deepEqual(selectMembers(rows,{profileFlag:'UK',rank:'R3',query:'alias'}).map(p=>p.name),['Alias GB']);
 assert.deepEqual(selectMembers(rows,{profileFlag:'__unrecognized__',sort:'name'}).map(p=>p.name),['Ambiguous','Missing','Unknown']);
 assert.equal(selectMembers(rows,{profileFlag:''}).length,6);assert.equal(selectMembers(rows,{profileFlag:'NIR'}).length,0);
 assert.equal(rows[1].allianceRank,'R4');
});
test('NvSP flag-name sorts work in both directions, retain same-flag name ties and keep unrecognized flags last',()=>{
 const rows=[member('Zed UK',{profileFlag:'UK'}),member('Unknown',{profileFlag:'UN'}),member('Canada',{profileFlag:'CA'}),member('Amy GB',{profileFlag:'GB'}),member('Ambiguous',{profileFlag:'NIR'})];
 const before=rows.map(p=>p.name);
 assert.deepEqual(sortRosterRows(rows,'profileFlag','asc').map(p=>p.name),['Canada','Amy GB','Zed UK','Ambiguous','Unknown']);
 assert.deepEqual(sortRosterRows(rows,'profileFlag','desc').map(p=>p.name),['Amy GB','Zed UK','Canada','Ambiguous','Unknown']);
 assert.deepEqual(rows.map(p=>p.name),before);
});

const now=1800000000000;
const activityMs=now-10000;
const seen={online:false,observedMs:now-20000,lastSeenMs:now-50000};
test('Only a safe, fresh observation can suggest activity',()=>{
 assert.equal(memberPresence({activityMs},activityMs+29999)?.likely,true);
 for(const stamp of [now-30000,now+1,now-0.5,0,'0',String(now),null,Infinity]){
  assert.equal(memberPresence({activityMs:stamp},now),null);
 }
 assert.equal(memberPresence({activityMs,online:false},now),null);
 assert.equal(memberPresence({activityMs,...seen,observedMs:now+1},now),null);
});
test('Activity never replaces a newer roster, a fresh Online, or the recorded Last seen',()=>{
 const verified={online:true,observedMs:now-119000,lastSeenMs:now-119000};
 assert.deepEqual(memberPresence({...verified,activityMs},now),memberPresence(verified,now));
 assert.equal(memberPresence({...verified,activityMs},now+1000).likely,true);
 for(const offset of [-1,0,999]){
  assert.deepEqual(memberPresence({...seen,activityMs:seen.observedMs+offset},now),memberPresence(seen,now));
 }
 const hint={...seen,activityMs};
 assert.equal(memberPresence(hint,now).likely,true);
 assert.equal(memberPresence(hint,now).at,seen.lastSeenMs);
 assert.deepEqual(memberPresence(hint,activityMs+30000),memberPresence(seen,activityMs+30000));
});

test('reported chat deadlines require a matching server and valid observation',()=>{
 const now=Date.UTC(2027,0,1),end=now+3569*86400000;
 const r={server:1616,observedAt:new Date(now).toISOString(),endsAt:new Date(end).toISOString()};
 assert.deepEqual(chatRestriction(r,'#1616',now),{end,observed:now});
 for(const patch of [{server:'1616'},{server:1617},{observedAt:'2026-02-29T00:00:00Z'},{endsAt:null},{endsAt:r.observedAt},{observedAt:r.endsAt}]){
  assert.equal(chatRestriction({...r,...patch},1616,now),null);
 }
 assert.equal(chatRestriction(r,1616,end),null);
});
test('revisions stay with the original observation, stale and malformed history is discarded',()=>{
 const now=Date.UTC(2027,0,1),at=n=>new Date(now+n*60000).toISOString();
 const r={server:1616,firstSeenAt:at(-5),lastSeenAt:at(-1),endsAt:at(10)};
 const old={...r,firstSeenAt:at(-6),lastSeenAt:at(-6),endsAt:at(5),revisedAt:at(-5)};
 const rows=[r,r,{...r,endsAt:at(11)},old,{...old,server:1627,endsAt:at(15)},{...r,lastSeenAt:at(2),endsAt:at(7)}];
 const groups=chatHistory(rows,'1616',now);
 assert.equal(groups.length,1);
 assert.equal(groups[0].length,3);
 assert.equal(groups[0][2].revised,now-5*60000);
 assert.deepEqual(chatHistory(null,1616,now),[]);
});

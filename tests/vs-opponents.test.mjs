import test from 'node:test';import assert from 'node:assert/strict';
import {parseOpponentRoster,opponentBookmark,opponentMatchingRoster,opponentLookupUrl} from '../vs-opponents.mjs';
import {portalRoster,vsCandidates} from '../vs-import-core.mjs';
import {assessCandidates} from '../match-confidence.js';
import {scoreBatchMatches} from '../score-workspace.mjs';
test('closest names remain available without turning fuzzy names into exact matches',()=>{const roster=portalRoster([{key:'h',name:'Hansiii4711',alliance:'NvSP',server:1616},{key:'d',name:'Dookykid',alliance:'NvSP',server:1616},{key:'b',name:'I Bewl I',alliance:'NvSP',server:1616},{key:'m',name:'Moony 문희',alliance:'NvSP',server:1616},{key:'n',name:'ClosetGamer',aliases:['HIsNationalTreasure'],alliance:'NvSP',server:1616}]);for(const [read,want]of [['Hansiii47T','h'],['Dookukid','d'],['1 Bewl |','b'],['Moony','m'],['HIsNationalTreasure','n']])assert.equal(vsCandidates(roster,[read])[0].key,want);assert.ok(vsCandidates(roster,['????']).length);assert.notEqual(vsCandidates(roster,['1 Bewl |'])[0].nameSimilarity,1);assert.equal(assessCandidates(vsCandidates(roster,['1 Bewl |'])).label,'Possible match — check screenshot');});
test('opponent export scope, freshness and exact IDs',()=>{const opponent={server:1627,tag:'TEST'},raw={vsRoster:1,wz:1627,alliance:'TEST',at:new Date().toISOString(),members:[{uid:'123',name:'Player'}]};assert.equal(parseOpponentRoster(JSON.stringify(raw),opponent).members.length,1);for(const patch of [{wz:1616},{alliance:'NvSP'},{members:[raw.members[0],raw.members[0]]},{members:[{uid:123,name:'Player'}]},{at:'2020-01-01'}])assert.throws(()=>parseOpponentRoster(JSON.stringify({...raw,...patch}),opponent));const code=decodeURIComponent(opponentBookmark(opponent).slice(11));assert.equal(opponentBookmark(opponent),opponentBookmark({server:1605,tag:"Ll0N"}));assert.ok(code.includes("/world/alliances/search?q="));assert.ok(code.includes("api.loadRoster(wz,alliance.abbr)"));assert.equal(new URL(opponentLookupUrl({server:1605,tag:"Ll0N"})).searchParams.get("a"),"1605.Ll0N");new Function(code);});
test('opponent matching uses opponent identities and historical names',()=>{const roster=opponentMatchingRoster({opponent:{server:1627,tag:'TEST'},members:[{uid:'123',name:'Current',contactKey:'contact123',contactName:'Old Name',linkState:'linked',previousNames:['Older']} ]});const result=vsCandidates(roster,['Old Name']);assert.equal(result[0].key,'contact123');assert.equal(result[0].alliance,'TEST');assert.equal(result[0].server,'1627');assert.equal(result[0].nameSimilarity,1);});
test('VS and donations queues stay separate',()=>{assert.ok(scoreBatchMatches({bounty:'VSDMON-20261207'},'vs'));assert.ok(!scoreBatchMatches({bounty:'DNW-20261207'},'vs'));assert.ok(!scoreBatchMatches({bounty:'VSW-20261207'},'donations'));});
import {loadFullPortalRoster} from '../vs-import-core.mjs';
import {opponentRequestError} from '../vs-opponents.mjs';
test('roster failures identify the operation and preserve actionable validation messages',()=>{const generic=Error('Unable to complete this request. Check your account access and selected screenshots, then retry.');assert.match(opponentRequestError(generic,'preview'),/Retry Review Roster/);assert.match(opponentRequestError(generic,'import'),/could not confirm the roster import/);assert.doesNotMatch(opponentRequestError(generic,'import'),/screenshots/);assert.equal(opponentRequestError(Error('Another leader changed this week. Reload before saving.'),'import'),'Another leader changed this week. Reload before saving.');});
test('full roster loader retrieves all directory pages instead of quick-search 30',async()=>{const players=Array.from({length:100},(_,i)=>({key:String(i),name:'Player '+i,alliance:'NvSP',server:'1616'}));const calls=[];const roster=await loadFullPortalRoster(async args=>{calls.push(args);return {totalCount:100,players:players.slice(args.page*50,(args.page+1)*50)};});assert.equal(roster.members.length,100);assert.equal(calls.length,2);assert.ok(calls.every(c=>c.directoryView));await assert.rejects(()=>loadFullPortalRoster(async()=>({totalCount:100,players:[]})),/incomplete/);});

import {waitingForScout} from '../vs-opponents.mjs';
test('only unfilled current and next opponents are watched across the Monday server reset',()=>{
 const data={opponent:{server:1610,tag:'Test'},revision:1,members:[]};
 const before=new Date('2026-12-21T01:59:59Z'),after=new Date('2026-12-21T02:00:00Z');
 assert.equal(waitingForScout(data,'2026-12-14',before),true);
 assert.equal(waitingForScout(data,'2026-12-14',after),false);
 assert.equal(waitingForScout(data,'2026-12-21',before),true);
 assert.equal(waitingForScout(data,'2026-12-28',before),false);
 for(const extra of [{retrievedAt:'2026-12-19'},{opponent:null},{opponent:{server:1616}},{revision:undefined}]){
  assert.equal(waitingForScout({...data,...extra},'2026-12-21',before),false);
 }
});

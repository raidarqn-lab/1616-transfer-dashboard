import test from 'node:test';
import assert from 'node:assert/strict';
import {planPlayerRankRefresh,rankRefreshChunkSQL,rankPlanDigest} from '../backend/player-rank-refresh.mjs';
const at='2026-12-15T22:00:00.000Z',owner='LWToolkit / LWServers alliance roster';
const source=(alliance='Tag',allianceId='100')=>({sourceKind:'authenticated-roster',source:owner,server:1575,alliance,allianceId,sourceUrl:`https://lws-pro-api.aktiardocuments.workers.dev/world/warzone/1575/alliance/${encodeURIComponent(alliance)}/roster`,responseSha256:'a'.repeat(64),retrievedAt:at,sourceTime:null,reportedCount:100});
const player=(uid='1',allianceRank=3,s=source())=>({uid,server:s.server,rosterServer:s.server,serverContextMatches:true,alliance:s.alliance,allianceId:s.allianceId,allianceRank,allianceRankObservedAt:null});
const record=(uid='1',payload={})=>({key:'key-'+uid,revision:3,payload:{sourceUid:uid,server:'1575',alliance:'Tag',...payload}});
const collection=envelopes=>({status:'complete',minServer:1575,maxServer:1575,inputDigest:'c'.repeat(64),completedAt:at,tasks:envelopes.map((e,i)=>({id:String(i),server:e.source.server,allianceId:e.source.allianceId,alliance:e.source.alliance})),completed:envelopes.map((_,i)=>String(i))});
const plan=(records,players,extra={})=>{const envelopes=[{source:source(),players}];return planPlayerRankRefresh(records,envelopes,{collection:collection(envelopes),minServer:1575,maxServer:1575,now:at,...extra});};
test('rank evidence writes a separate display field and preserves trusted rank',()=>{
 const p=plan([record('1',{allianceRank:'R4',memberIntake:{keep:true}})],[player()]);
 assert.equal(p.changes[0].sourceAllianceRank,'R3');assert.equal(p.changes[0].allianceRank,undefined);assert.equal(p.changes[0].evidence.value,'R3');assert.equal(p.changes[0].evidence.observedAt,null);
 assert.deepEqual(Object.keys(p.changes[0]),['key','uid','expectedRevision','sourceAllianceRank','evidence']);assert.equal(p.summary.added,1);
});
test('partial collections cannot silently hide competing memberships',()=>{
 assert.throws(()=>plan([record()],[player()],{collection:{status:'running'}}),/Complete collection/);
 const s2=source('Other','200'),envelopes=[{source:source(),players:[player()]},{source:s2,players:[player('1',null,s2)]}];
 const p=planPlayerRankRefresh([record()],envelopes,{collection:collection(envelopes),minServer:1575,maxServer:1575,now:at});assert.equal(p.changes.length,0);assert.equal(p.review[0].reason,'conflicting-roster-memberships');
 const c=collection(envelopes);c.completed.pop();assert.throws(()=>planPlayerRankRefresh([],envelopes,{collection:c,minServer:1575,maxServer:1575,now:at}),/Complete collection/);
});
test('server/alliance context uses case and outer ASCII spaces only',()=>{
 const p=plan([record('1',{alliance:' tag '}),record('2',{alliance:'T.A.G'}),record('3',{server:'1576'}),record('4')],[player('1'),player('2'),player('3'),{...player('4'),server:1576,serverContextMatches:false}]);
 assert.equal(p.changes.length,1);assert.equal(p.changes[0].uid,'1');assert.equal(p.review.length,3);
});
test('absent/unknown ranks never clear stored values or create players',()=>{
 const p=plan([record('1',{sourceAllianceRank:'R4'}),record('2',{deleted:true}),record('3'),{...record('3'),key:'duplicate'}],[player('1',null),player('2'),player('3'),player('4')]);
 assert.equal(p.changes.length,0);assert.equal(p.summary.unknown,1);assert.equal(p.summary.unmatched,2);assert.equal(p.review[0].reason,'multiple-active-records');
});
test('manual imported values and newer source evidence are preserved',()=>{
 const field={source:owner,value:'R2',uid:'1',retrievedAt:at};
 assert.equal(plan([record('1',{sourceAllianceRank:'R4',fieldSources:{sourceAllianceRank:field}})],[player()]).review[0].reason,'manual-or-invalid-source-rank');
 const old=record('1',{sourceAllianceRank:'R2',fieldSources:{sourceAllianceRank:{...field,retrievedAt:'2026-12-16T00:00:00.000Z'}}});
 assert.equal(plan([old],[player()]).review[0].reason,'older-source-fetch');
 const p=plan([record('1',{sourceAllianceRank:'R2',fieldSources:{sourceAllianceRank:field}})],[player()]);assert.equal(p.summary.replaced,1);
});
test('source encoding, identity and observation times fail closed',()=>{
 const s=source('A / é'),e={source:s,players:[player('1',5,s)]},c=collection([e]);
 assert.equal(planPlayerRankRefresh([record('1',{alliance:s.alliance})],[e],{collection:c,minServer:1575,maxServer:1575,now:at}).changes.length,1);
 assert.throws(()=>plan([], [player(),player()]),/Invalid roster/);
 assert.throws(()=>plan([], [{...player(),allianceRankObservedAt:at}]),/Invalid roster/);
 assert.throws(()=>plan([], [{...player(),serverContextMatches:false}]),/Invalid roster/);
 const bad={...s,sourceUrl:'https://example.invalid/roster'};assert.throws(()=>planPlayerRankRefresh([],[{source:bad,players:[]}],{collection:c,minServer:1575,maxServer:1575,now:at}),/Invalid authenticated/);
});
test('digest binds writes, chronology and full-collection evidence',()=>{
 const p=plan([record()],[player()]);assert.match(rankRefreshChunkSQL(p),/rollback;\s*$/);assert.match(rankRefreshChunkSQL(p,0,2000,{apply:true}),/commit;\s*$/);
 const changed=structuredClone(p);changed.changes[0].sourceAllianceRank='R5';assert.throws(()=>rankRefreshChunkSQL(changed),/changed/);
 changed.digest=rankPlanDigest(changed);changed.collectionEvidence.status='partial';assert.throws(()=>rankRefreshChunkSQL(changed),/changed/);
 assert.throws(()=>rankRefreshChunkSQL({...p,at:'2026-12-16T00:00:00.000Z'}),/changed/);
});

test('explicit stopped-collection import keeps scope honest and leaves unobserved players alone',()=>{
 const s2=source('Other','200'),envelopes=[{source:source(),players:[player()]}];
 const c=collection([...envelopes,{source:s2,players:[]}]);c.status='stopped-by-user';c.stoppedAt=at;delete c.completedAt;c.completed=['0'];
 const options={collection:c,minServer:1575,maxServer:1575,now:at};
 assert.throws(()=>planPlayerRankRefresh([record()],envelopes,options),/Complete collection/);
 const p=planPlayerRankRefresh([record(),record('2')],envelopes,{...options,allowPartial:true});
 assert.equal(p.changes.length,1);assert.equal(p.changes[0].uid,'1');assert.equal(p.collectionEvidence.status,'stopped-by-user');assert.equal(p.collectionEvidence.rosters,1);assert.equal(p.collectionEvidence.plannedRosters,2);assert.equal(p.collectionEvidence.completedAt,null);
});

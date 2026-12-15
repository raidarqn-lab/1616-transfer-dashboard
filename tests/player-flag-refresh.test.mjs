import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeProfileFlags,collectPlayerFlags} from '../deployment/collect-player-flags.mjs';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {planPlayerFlagRefresh,flagRefreshChunkSQL,flagPlanDigest} from '../backend/player-flag-refresh.mjs';
const at='2026-12-15T22:00:00.000Z',source={server:1575,responseSha256:'a'.repeat(64),retrievedAt:at,sourceUrl:'https://lwservers.com/data/snapshots/1573-1700/players/1575.json'};
const player=(uid='1',profileFlag='CA')=>({uid,server:1575,profileFlag,observedAt:at,snapshotStatus:'present'});
const record=(uid='1',payload={})=>({key:'key-'+uid,revision:3,payload:{sourceUid:uid,...payload}});
const plan=(records,players,extra={})=>planPlayerFlagRefresh(records,[{source,players}],{minServer:1575,maxServer:1575,now:at,...extra});
test('adapter validates same identities and preserves unknown/custom/raw values',()=>{
 const normalized={players:['1','2','3'].map(uid=>({uid,warzone:1575,snapshotStatus:'present',sourceRecordConfirmedAt:at}))};
 const raw=['UN','UKL',' ca '].map((country,i)=>({uid:String(i+1),warzone:1575,country}));
 assert.deepEqual(normalizeProfileFlags(raw,normalized).map(x=>x.profileFlag),['UN','UKL',' ca ']);
 assert.throws(()=>normalizeProfileFlags([...raw.slice(0,2),{...raw[2],country:42}],normalized),/shape/);
 assert.throws(()=>normalizeProfileFlags([...raw.slice(0,2),{...raw[2],country:'x'.repeat(33)}],normalized),/shape/);
 assert.throws(()=>normalizeProfileFlags([raw[0],raw[0],raw[2]],normalized),/identity/);
});
test('collector never bypasses failed Toolkit contracts or combines different snapshots',async()=>{
 const output=await mkdtemp(join(tmpdir(),'profile-flags-test-'));let rawReads=0;
 class FailedClient {resolveServer(){return {};}async players(){throw Error('SOURCE_COMPATIBILITY');}transport={read:async()=>{rawReads++;}};}
 class ChangedClient {resolveServer(){return {};}async players(){return {sourceUrl:source.sourceUrl,responseSha256:'a'.repeat(64),players:[]};}transport={read:async()=>({responseSha256:'b'.repeat(64),raw:[]})};}
 try{
  await assert.rejects(collectPlayerFlags({LWClient:FailedClient,output,minServer:1575,maxServer:1575}),/SOURCE_COMPATIBILITY/);assert.equal(rawReads,0);
  await assert.rejects(collectPlayerFlags({LWClient:ChangedClient,output,minServer:1575,maxServer:1575}),/changed during validation/);
 }finally{await rm(output,{recursive:true,force:true});}
});
test('only existing active exact UIDs receive flags, including unknown/custom',()=>{
 const p=plan([record('1'),record('2'),record('3'),record('4',{deleted:true}),record('5',{status:'deleted'}),record('6',{mergedInto:'other'})],
  ['1','2','3','4','5','6','7'].map((uid,i)=>player(uid,['CA','UN','UKL'][i%3])));
 assert.equal(p.changes.length,3);assert.equal(p.summary.added,3);assert.equal(p.summary.unknown,1);assert.equal(p.summary.custom,1);
 assert.equal(p.summary.unmatched,4);assert.ok(p.changes.every(x=>x.expectedRevision===3));
 assert.deepEqual(Object.keys(p.changes[0]),['key','uid','expectedRevision','profileFlag','evidence']);
});
test('manual flags and ambiguous active identities stay unchanged',()=>{
 const p=plan([record('1',{profileFlag:'US'}),record('2',{profileFlag:'GB',fieldSources:{profileFlag:{source:'human',value:'GB'}}}),record('3'),{...record('3'),key:'another'}],['1','2','3'].map(uid=>player(uid)));
 assert.equal(p.changes.length,0);assert.equal(p.review.filter(x=>x.reason==='manual-profile-flag').length,2);assert.equal(p.review.filter(x=>x.reason==='multiple-active-records').length,1);
});
test('source-owned flags require value provenance and observation freshness',()=>{
 const field={source:'LWToolkit / LWServers profile flag',value:'US',observedAt:at};
 const rows=[record('1',{profileFlag:'US',fieldSources:{profileFlag:field}}),record('2',{profileFlag:'GB',fieldSources:{profileFlag:field}})];
 const p=plan(rows,[player('1'),player('2')]);assert.equal(p.changes.length,1);assert.equal(p.summary.replaced,1);
 assert.equal(plan(rows,[{...player('1'),observedAt:'2026-12-01'}]).changes.length,0);
 assert.equal(plan(rows,[{...player('1'),observedAt:null}]).changes.length,0);
});
test('missing source data never clears flags; missing server/duplicates fail closed',()=>{
 assert.equal(plan([record('1'),record('2')],[player('1',null),player('2','')]).summary.unavailable,2);
 assert.throws(()=>planPlayerFlagRefresh([],[],{minServer:1575,maxServer:1575}),/Missing/);
 assert.throws(()=>plan([], [player('1'),player('1')]),/record/);
});
test('reviewed digest binds content and timestamp; SQL safely quotes raw code',()=>{
 const p=plan([record()],[player('1',"X'Y")]);
 assert.match(flagRefreshChunkSQL(p),/X''Y/);assert.match(flagRefreshChunkSQL(p),/rollback;\s*$/);
 assert.match(flagRefreshChunkSQL(p,0,500,{apply:true}),/commit;\s*$/);
 const tampered=structuredClone(p);tampered.changes[0].profileFlag='RU';assert.throws(()=>flagRefreshChunkSQL(tampered),/changed/);
 const redated={...p,at:'2026-12-16T22:00:00.000Z'};assert.notEqual(flagPlanDigest(redated),p.digest);
 assert.throws(()=>flagRefreshChunkSQL(p,-1),/Invalid/);
});

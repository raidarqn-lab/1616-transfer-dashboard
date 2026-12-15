import test from 'node:test';
import assert from 'node:assert/strict';
import {planPlayerStatsRefresh,statsRefreshChunkSQL,statsPlanDigest,STATS_SOURCE,validateStatsPreviewReceipt} from '../backend/player-stats-refresh.mjs';
const at='2026-12-15T23:00:00.000Z';
const source={server:1575,sourceUrl:'https://lwservers.com/data/snapshots/1573-1700/players/1575.json',responseSha256:'a'.repeat(64),retrievedAt:at};
const player=(uid='1',extra={})=>({uid,server:1575,snapshotStatus:'present',heroPower:123456789,rawHeroPower:123456789,thpSeenAt:'2026-12-15',thpQualityFlags:[],kills:500,killsObservedAt:null,sourceRecordConfirmedAt:'2026-12-15T08:00:00Z',...extra});
const record=(uid='1',extra={})=>({key:'custom-'+uid,revision:7,payload:{sourceUid:uid,server:'1575',alliance:'Tag',general:true,prospect:false,source:'LWServers directory import',sourceFetchedAt:'2026-12-10',updatedAt:'2026-12-10',power:100,heroPowerRaw:100000000,kills:100,history:[{text:'keep'}],...extra}});
const plan=(rows,players,extra={})=>planPlayerStatsRefresh(rows,[{source,players}],{minServer:1575,maxServer:1575,now:at,...extra});
test('refresh changes only source-owned stats with consistent THP units and honest nullable kills observation time',()=>{
 const old=record(),p=plan([old],[player()]),change=p.changes[0];assert.deepEqual(change.patch,{power:123.456789,heroPowerRaw:123456789,kills:500});
 assert.equal(change.evidence.kills.observedAt,null);assert.equal(change.evidence.kills.sourceRecordConfirmedAt,'2026-12-15T08:00:00Z');assert.equal(change.evidence.kills.retrievedAt,at);assert.equal(change.evidence.power.observedAt,'2026-12-15');assert.equal(change.evidence.power.value,123.456789);
 assert.equal(old.payload.power,100);assert.deepEqual(Object.keys(change).sort(),['evidence','expectedRevision','key','patch','server','uid']);
});
test('Passport presence, NvSP, prospects, manual edits, duplicate IDs and server mismatches never write',()=>{
 const rows=[record('1',{memberIntake:null}),record('2',{hasMemberIntake:true}),record('3',{server:'1616',alliance:'NvSP'}),record('4',{prospect:true}),record('5',{updatedAt:at}),record('6',{lastDirectoryRefresh:{coreUpdated:false}}),record('7',{source:'Transfer team'}),record('8',{server:'1576'}),record('9'),{...record('9'),key:'duplicate'}];
 const result=plan(rows,rows.slice(0,-1).map(r=>player(r.payload.sourceUid)));assert.equal(result.changes.length,0);assert.equal(result.summary.protected,7);assert.ok(result.review.some(r=>r.reason==='multiple-active-records'));assert.ok(result.review.some(r=>r.reason==='current-server-or-alliance-mismatch'));
});
test('missing or unusable source values never overwrite positive stats; only unowned zero placeholders clear',()=>{
 const bad=player('1',{heroPower:90000000,rawHeroPower:90000000,thpQualityFlags:['LEGACY_THP'],kills:null});
 assert.equal(plan([record()],[bad]).changes.length,0);
 const zero=record('1',{power:0,heroPowerRaw:null,kills:0}),p=plan([zero],[bad]);assert.deepEqual(p.changes[0].patch,{power:null,kills:null});assert.equal(p.summary.powerCleared,1);assert.equal(p.summary.killsCleared,1);
 assert.equal(plan([zero],[{...bad,kills:0}]).changes[0].patch.kills,0,'A recorded zero gains value-bound provenance');
 assert.equal(plan([record('1',{power:0,heroPowerRaw:5000000,kills:0,fieldSources:{kills:{source:'passport'}}})],[bad]).changes.length,0);
 assert.equal(plan([record('1',{power:0,heroPowerRaw:null,kills:0,fieldSources:{power:null,kills:null}})],[bad]).changes.length,0);
});
test('THP quality, freshness, field ownership and raw consistency fail closed',()=>{
 for(const extra of [{thpSeenAt:'2026-11-01'},{thpQualityFlags:['SUSPECTED_GAME_POWER_FALLBACK']},{rawHeroPower:1},{heroPower:null},{heroPower:-2},{heroPower:1.5}])assert.ok(!Object.hasOwn(plan([record()],[player('1',{kills:100,...extra})]).changes[0]?.patch||{},'power'));
 for(const field of ['power','heroPowerRaw'])assert.ok(!plan([record('1',{fieldSources:{[field]:{source:'passport'}}})],[player('1',{kills:100})]).changes.length);
 const newer={source:'LWServers public snapshot',observedAt:'2026-12-16',retrievedAt:at};assert.equal(plan([record('1',{fieldSources:{heroPowerRaw:newer}})],[player('1',{kills:100})]).changes.length,0);
});
test('kills cannot decrease and value-bound provenance detects edits made after a previous stats import',()=>{
 assert.equal(plan([record('1',{kills:1000})],[player('1',{heroPower:100000000,rawHeroPower:100000000})]).changes.length,0);
 const field={source:STATS_SOURCE,value:100,observedAt:null,retrievedAt:'2026-12-14'};
 assert.equal(plan([record('1',{kills:101,fieldSources:{kills:field}})],[player('1',{heroPower:100000000,rawHeroPower:100000000})]).changes.length,0);
 const first=plan([record()],[player()]);const change=first.changes[0],updated=record('1',{...change.patch,fieldSources:change.evidence});assert.equal(plan([updated],[player()]).changes.length,0);
});
test('same-context authenticated positive kills take precedence without inventing a measurement time',()=>{
 const auth={source:{...source,sourceKind:'authenticated-roster',alliance:'Tag',allianceId:'tag-id',sourceUrl:'https://lws-pro-api.aktiardocuments.workers.dev/world/warzone/1575/alliance/Tag/roster',responseSha256:'b'.repeat(64)},players:[{uid:'1',server:1575,rosterServer:1575,serverContextMatches:true,alliance:'Tag',allianceId:'tag-id',kills:700,killsObservedAt:null,qualityFlags:['MEMBERSHIP_FRESHNESS_UNKNOWN','OFFICE_FRESHNESS_UNKNOWN']}]};
 const result=planPlayerStatsRefresh([record()],[{source,players:[player()]},auth],{minServer:1575,maxServer:1575,now:at});assert.equal(result.changes[0].patch.kills,700);assert.equal(result.changes[0].evidence.kills.sourceKind,'authenticated-roster');assert.equal(result.changes[0].evidence.kills.observedAt,null);assert.equal(result.changes[0].patch.power,123.456789);
 const alternate=structuredClone(auth);alternate.source.alliance='Other';alternate.source.allianceId='other-id';alternate.source.sourceUrl=alternate.source.sourceUrl.replace('/Tag/','/Other/');alternate.players[0].alliance='Other';alternate.players[0].allianceId='other-id';
 const ambiguous=planPlayerStatsRefresh([record()],[auth,alternate],{minServer:1575,maxServer:1575,now:at});assert.equal(ambiguous.changes.length,0);assert.ok(ambiguous.review.some(r=>r.reason==='conflicting-authenticated-memberships'));
 const punctuation=planPlayerStatsRefresh([record('1',{alliance:'T.ag'})],[auth],{minServer:1575,maxServer:1575,now:at});assert.equal(punctuation.changes.length,0);
 auth.players[0].serverContextMatches=false;const mismatched=planPlayerStatsRefresh([record()],[{source,players:[player()]},auth],{minServer:1575,maxServer:1575,now:at});assert.equal(mismatched.changes[0].patch.kills,500);
});
test('range, source identities, retrieval time and reviewed content are validated',()=>{
 assert.throws(()=>plan([],[],{maxServer:1576}),/Missing/);assert.throws(()=>plan([],[player(),player()]),/duplicated/);
 assert.throws(()=>plan([],[player('1',{killsObservedAt:'invalid'})]),/time/);
 const p=plan([record()],[player()]);assert.match(statsRefreshChunkSQL(p),/rollback;\s*$/);assert.match(statsRefreshChunkSQL(p,0,500,{apply:true}),/commit;\s*$/);
 for(const change of [x=>x.changes[0].patch.kills++,x=>x.at='2026-12-16',x=>x.sources[0].responseSha256='b'.repeat(64)]){const copy=structuredClone(p);change(copy);assert.notEqual(statsPlanDigest(copy),p.digest);assert.throws(()=>statsRefreshChunkSQL(copy),/changed/);}
 assert.throws(()=>statsRefreshChunkSQL(p,-1),/Invalid/);
});

test('genuine zero kills is stored with provenance while missing values and decreases stay protected',()=>{
 const p=player('1',{heroPower:100000000,rawHeroPower:100000000,kills:0});
 for(const current of [null,0]){const result=plan([record('1',{kills:current})],[p]);assert.equal(result.changes[0].patch.kills,0);assert.equal(result.changes[0].evidence.kills.reason,'reported-source-zero');assert.equal(result.changes[0].evidence.kills.observedAt,null);
 const updated=record('1',{kills:0,fieldSources:{kills:result.changes[0].evidence.kills}});assert.equal(plan([updated],[{...p,kills:null}]).changes.length,0);assert.equal(plan([updated],[p]).changes.length,0);}
 const decreasing=plan([record()],[p]);assert.equal(decreasing.changes.length,0);assert.ok(decreasing.review.some(r=>r.reason==='decreasing-kills'));
});

test('apply requires the exact plan, SQL template and chunk rollback receipt',()=>{
 const expected={digest:'d',templateDigest:'t',start:500,written:13},receipt={...expected,preview:true};assert.doesNotThrow(()=>validateStatsPreviewReceipt(receipt,expected));
 for(const update of [{digest:'other'},{templateDigest:'old'},{start:0},{written:12},{preview:false},{alreadyApplied:true}])assert.throws(()=>validateStatsPreviewReceipt({...receipt,...update},expected),/Matching rollback/);
});

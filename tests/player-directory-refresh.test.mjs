import test from 'node:test';
import assert from 'node:assert/strict';
import {planDirectoryRefresh,photoURL,refreshChunkSQL} from '../backend/player-directory-refresh.mjs';
const now='2026-12-15T20:00:00Z',photo='https://lastwar-cdn.akamaized.net/img/a.jpg';
const player=(uid,overrides={})=>({uid,name:'Player '+uid,server:1575,alliance:'Tag',avatarUrl:photo,heroPower:123e6,gamePower:200e6,kills:999,hqLevel:35,profession:100,observedAt:'2026-12-15T08:00:00Z',thpSeenAt:'2026-12-15',snapshotStatus:'present',...overrides});
const envelope=players=>({source:{server:1575,responseSha256:'a'.repeat(64),retrievedAt:now,sourceUrl:'https://lwservers.com/data/snapshots/1573-1700/players/1575.json'},players});
const plan=(existing,players)=>planDirectoryRefresh(existing,[envelope(players)],{minServer:1575,maxServer:1575,now});
test('Toolkit photo mapped safely; unknown photos never erase an existing image',()=>{
 assert.equal(photoURL('https://lastwar-cdn.akamaized.net.evil.test/a'),null);assert.equal(photoURL('javascript:alert(1)'),null);
 const old={key:'1',revision:1,payload:{sourceUid:'1',avatarUrl:photo,name:'Member',memberIntake:{squads:[]}}};
 assert.equal(plan([old],[player('1',{avatarUrl:null})]).changes.length,0);
 assert.equal(plan([{...old,payload:{...old.payload,avatarUrl:'data:image/png;base64,AAAA'}}],[player('1')]).changes.length,0);
});
test('protected player/application fields are never overwritten; photos can refresh by UID',()=>{
 const old={key:'record-1',revision:2,payload:{id:'record-1',sourceUid:'1',name:'User Name',server:'1616',alliance:'NvSP',allianceRank:'R4',power:888,kills:1000,memberIntake:{squads:[{power:500}]},notes:'Keep'}};
 const c=plan([old],[player('1')]).changes[0];assert.equal(c.key,'record-1');assert.deepEqual(c.patch,{avatarUrl:photo,photoSource:'LWToolkit / LWServers'});assert.equal(c.evidence.coreUpdated,false);
});
test('source directory values refresh, but source observations cannot overwrite newer human edits',()=>{
 const p={id:'1',sourceUid:'1',name:'Old',server:'1575',alliance:'Old',source:'LWServers directory import',general:true,sourceFetchedAt:'2026-09-19',updatedAt:'2026-09-19'};
 assert.equal(plan([{key:'1',revision:0,payload:p}],[player('1')]).changes[0].patch.name,'Player 1');
 const protectedPlan=plan([{key:'1',revision:1,payload:{...p,updatedAt:'2026-12-01'}}],[player('1')]);assert.equal(protectedPlan.changes[0].patch.name,undefined);
 const photoOnly={...p,...protectedPlan.changes[0].patch,updatedAt:now,sourceFetchedAt:now,lastDirectoryRefresh:protectedPlan.changes[0].evidence,history:[{source:'LWToolkit directory refresh'}]};
 assert.ok(plan([{key:'1',revision:2,payload:photoOnly}],[player('1',{avatarUrl:photo+'2'})]).changes.every(c=>c.patch.name===undefined));
});
test('duplicates, archived identities and unlinked names require review; never merge by name',()=>{
 const rows=[{key:'old',revision:1,payload:{name:'Player 1',server:'1575'}},{key:'custom-archived-key',revision:1,payload:{sourceUid:'2',deleted:true}},{key:'a',revision:1,payload:{sourceUid:'3'}},{key:'b',revision:1,payload:{sourceUid:'3'}}];
 const result=plan(rows,[player('1'),player('2'),player('3')]);assert.equal(result.changes.length,0);assert.equal(result.review.length,3);
});
test('retrieving an old snapshot today cannot replace a more recently observed picture',()=>{
 const old={key:'1',revision:1,payload:{sourceUid:'1',avatarUrl:photo+'current',fieldSources:{avatarUrl:{observedAt:'2026-12-14T12:00:00Z'}}}};
 assert.equal(plan([old],[player('1',{observedAt:'2026-12-01T00:00:00Z'})]).changes.length,0);
 assert.equal(plan([old],[player('1',{observedAt:null})]).changes.length,0);
 assert.equal(plan([old],[player('1')]).changes[0].patch.avatarUrl,photo);
});
test('range completeness and preview/apply transaction boundaries are explicit',()=>{
 assert.throws(()=>planDirectoryRefresh([],[],{minServer:1575,maxServer:1576}),/Missing source/);
 const result=plan([],[player('1')]);assert.equal(result.summary.created,1);assert.equal(result.summary.photos,1);
 assert.match(refreshChunkSQL(result),/rollback;\s*$/);assert.match(refreshChunkSQL(result,0,500,{apply:true}),/commit;\s*$/);
 const tampered=structuredClone(result);tampered.changes[0].patch.name='Changed after review';assert.throws(()=>refreshChunkSQL(tampered),/reviewed digest/);
 assert.equal(planDirectoryRefresh([],[envelope([player('1')])],{minServer:1575,maxServer:1575,retiredKeys:['1'],now}).review.length,1);
});
test('a partial public snapshot cannot create NvSP membership',()=>{
 const p=player('5',{server:1616,alliance:'NvSP'}),e=envelope([p]);e.source.server=1616;
 const result=planDirectoryRefresh([],[e],{minServer:1616,maxServer:1616,now});assert.equal(result.summary.created,0);assert.equal(result.review[0].reason,'full-nvsp-roster-required');
});
test('a more recent Storm reading survives older board refreshes including raw THP',()=>{
 const p={id:'1',sourceUid:'1',server:'1575',source:'LWServers directory import',general:true,
   power:130,heroPowerRaw:130e6,fieldSources:{power:{source:'NOVA Tracker / Storm',observedAt:'2026-12-15T12:00:00Z'}}};
 const patch=observedAt=>plan([{key:'1',revision:1,payload:p}],[player('1',{thpSeenAt:observedAt})]).changes[0].patch;
 assert.equal(patch('2026-12-15').power,undefined);
 assert.equal(patch('2026-12-15').heroPowerRaw,undefined);
 assert.equal(patch('2026-12-15T15:00:00Z').heroPowerRaw,123e6);
});

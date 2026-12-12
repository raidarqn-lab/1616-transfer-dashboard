import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync,readdirSync} from 'node:fs';
import {plannerIdentity,plannerRequest,plannerRoute,plannerPath} from '../pvp-events-beta.mjs';
import {delta,notifications} from '../vendor/nvsp/changes.mjs';
import {supplementalHistory} from '../deployment/nvsp-history.mjs';
import {newBattle} from '../battle-core.mjs';

const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const folder=new URL('../vendor/nvsp/',import.meta.url);
test('only one PvP destination and both previous shortcuts redirect to the same board',()=>{
 const shell=read('alliance-hub.html'),hub=read('alliance-hub.js');
 assert.equal(shell.match(/data-hub-view="pvp"/g).length,1);
 assert.doesNotMatch(shell,/data-hub-view="(battles|storm)"/);
 assert.match(hub,/view==='storm'\|\|view==='battles'/);
 assert.doesNotMatch(hub,/registerFeature\('(storm|battles)'/);
 assert.match(hub,/registerFeature\('pvp','setupPvpEvents'/);
 assert.match(plannerPath,/^\.\/vendor\/nvsp\//);
 assert.equal(plannerRoute('#pvp/view/abc-123'),'#/view/abc-123');
 assert.equal(plannerRoute('#pvp/view/../../admin'),'#/board');
});
test('only portal identities with event permission may submit changes',()=>{
 const reader=plannerIdentity({role:'leader',events:false},'fr');
 assert.equal(reader.role,'viewer');
 assert.equal(plannerIdentity({role:'master',events:true},'pt').language,'pt-BR');
 assert.equal(plannerIdentity({role:'master',events:true}).role,'admin');
 assert.throws(()=>plannerRequest({type:'save',revision:1,patch:{}},reader));
 assert.throws(()=>plannerRequest({type:'admin'},reader));
 const req=plannerRequest({type:'load',action:'hub-staff-save',staffEmail:'forged'},reader);
 assert.equal(req.kind,'nvsp-draft');assert.equal(req.action,'hub-content-list');assert.ok(!req.staffEmail);
 const editor=plannerIdentity({events:true});
 assert.equal(plannerRequest({type:'save',revision:1,patch:{settings:{}}},editor).action,'hub-content-save');
});
test('all lazy imports, maps and fonts are local and no external Beta session or database remains',()=>{
 for(const file of readdirSync(folder).filter(s=>/\.(?:m?js|css|html)$/.test(s))){
  const src=read('vendor/nvsp/'+file);
  assert.doesNotMatch(src,/supabase\.co|sb_publishable_|\.auth\.(signIn|signOut)|\.from\(`profiles`|nvsp-draft\.novapvp\.workers\.dev/);
  for(const [,path] of src.matchAll(/(?:from\s*["'`]|import\(["'`]|url\(|(?:src|href)=["']|img:`)\.\/([\w.-]+\.(?:m?js|woff2?|png|jpg|css))/g)){
   assert.ok(existsSync(new URL(path,folder)),file+' refers to absent '+path);
  }
 }
 for(const file of ['canyon_storm.jpg','desert_storm.jpg'])assert.ok(readFileSync(new URL(file,folder)).length>100000);
 const board=read('vendor/nvsp/Board-BhYd6WZx.js');
 assert.match(board,/alliance-hub\.html#pvp\/view/);
 assert.match(board,/map\/\$\{/);
});
test('automatic saves include exactly changed records and new audit actions, in both directions',()=>{
 const before={events:{x:{id:'x'},gone:{id:'gone'}},players:{},settings:{},audit:[{id:'old'}]};
 const after={...before,events:{x:{id:'x',maps:{A:{places:{123:'tower'}}}}},audit:[{id:'new'},...before.audit]};
 assert.deepEqual(delta(before,after),{events:{x:after.events.x,gone:null},audit:[{id:'new'}]});
 assert.equal(notifications(before,after).length,3);
 assert.deepEqual(delta(after,after),{});
});
test('offline supplement only carries game fields and requires exact event agreement',()=>{
 const event={...newBattle('a','canyon','2026-12-10',{A:'15:00'}),status:'done'};
 const sql=supplementalHistory({version:1,events:{a:event},settings:{},players:{123:{name:'A',uid:'123',email:'private',heroPower:51}},audit:[{id:'a',action:'login',user:'private'}]});
 const src=JSON.parse(Buffer.from(sql.match(/decode\('([^']+)'/)[1],'base64'));
 assert.deepEqual(src.players['123'],{heroPower:51});assert.deepEqual(src.audit,[]);
 assert.match(sql,/doc\.events<>source/);assert.match(sql,/doc\.revision<>1/);
});

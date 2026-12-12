import test from 'node:test';
import assert from 'node:assert/strict';
import {createRosterLoader,passportSummary} from '../hub-roster-data.mjs';
import {createFeatureLoader} from '../hub-feature-loader.mjs';
import {couponRow,summarizeCoupons,rosterPassportCurrent} from '../coupon-data.mjs';
const roster=Array.from({length:100},(_,i)=>({key:String(i),name:'Player '+i,totalCount:100,passportSummary:{version:1,current:{coupons:i,planning:{hasGifts:'yes',willing:true,giftCount:1}},prefill:null}}));
test('100 roster members need four page reads, share in-flight requests, and retain exact totals',async()=>{
 let calls=0,active=0,maximum=0,time=0;
 const loader=createRosterLoader({now:()=>time}),call=async({page})=>{calls++;active++;maximum=Math.max(maximum,active);await new Promise(resolve=>setTimeout(resolve,1));active--;return roster.slice(page*30,page*30+30);};
 const [a,b]=await Promise.all([loader.load(call),loader.load(call)]);assert.equal(a,b);assert.equal(calls,4);assert.equal(maximum,3);
 const summaries=a.map(member=>couponRow(member,passportSummary(member)));assert.equal(summarizeCoupons(summaries).coupons,4950);assert.equal(summarizeCoupons(summaries).gifts,100);assert.ok(a.every(member=>passportSummary(member)));assert.equal(rosterPassportCurrent(a[0].passportSummary).coupons,0);
 await loader.load(call);assert.equal(calls,4);await loader.load(call,{force:true});assert.equal(calls,8);
 time=31000;await loader.load(call);assert.equal(calls,12);loader.invalidate();await loader.load(call);assert.equal(calls,16);
});
test('incomplete and changing rosters never become cached totals',async()=>{
 const loader=createRosterLoader();let calls=0;const bad=async({page})=>{calls++;return page?[]:roster.slice(0,30);};await assert.rejects(loader.load(bad),/changed/);await assert.rejects(loader.load(bad),/changed/);assert.equal(calls,8);
 await assert.rejects(loader.load(async({page})=>page?roster.slice(0,30):roster.slice(0,30)),/changed/);
 assert.equal(passportSummary({}),null);assert.equal(passportSummary({passportSummary:{version:1,current:null}}),null);
 assert.deepEqual(await createRosterLoader().load(async()=>[]),[]);
});
test('invalidating during a pending request cannot recache an outdated roster',async()=>{
 const loader=createRosterLoader();let release,calls=0;const stale=loader.load(async()=>{await new Promise(resolve=>release=resolve);return [{key:'old',totalCount:1}];});loader.invalidate();const fresh=await loader.load(async()=>{calls++;return [{key:'new',totalCount:1}];});release();await stale;assert.equal((await loader.load(async()=>{calls++;return [];})),fresh);assert.equal(calls,1);
});
test('rapid tab clicks initialize once and failed module loads can retry',async()=>{
 let loads=0,starts=0,fail=true;const open=createFeatureLoader(async()=>{loads++;if(fail)throw Error('Offline');return {name:'Storm'};},module=>{assert.equal(module.name,'Storm');starts++;});await assert.rejects(open(),/Offline/);fail=false;await Promise.all([open(),open(),open()]);await open();assert.equal(loads,2);assert.equal(starts,1);
});

import {loadSectionStyles} from '../hub-feature-loader.mjs';
import {mutationRoots} from '../hub-dom-updates.mjs';
import fs from 'node:fs/promises';
test('deferred styles share a download, preserve their position, and retry after failure',async()=>{
 class Link extends EventTarget{dataset={href:'trains.css'};removeAttribute(name){delete this[name];}}
 const link=new Link(),document={querySelectorAll:()=>[link]};
 const first=loadSectionStyles(document,'trains'),second=loadSectionStyles(document,'trains');
 assert.equal(link.href,'trains.css');link.dispatchEvent(new Event('error'));
 await assert.rejects(first,/could not be opened/);await assert.rejects(second,/could not be opened/);assert.equal(link.href,undefined);
 const retry=loadSectionStyles(document,'trains');link.dispatchEvent(new Event('load'));await retry;await loadSectionStyles(document,'trains');
});
test('translation batches visit only connected top-level changed nodes without pairwise scans',()=>{
 const root={isConnected:true,parentNode:null},branch={isConnected:true,parentNode:root},leaf={isConnected:true,parentNode:branch};
 const other={isConnected:true,parentNode:null},detached={isConnected:false};
 assert.deepEqual(mutationRoots(new Set([leaf,other,branch,root,detached])),[other,root]);
 let walks=0;const siblings=Array.from({length:10000},()=>({isConnected:true,get parentNode(){walks++;return root;}}));
 assert.equal(mutationRoots(new Set(siblings)).length,10000);assert.equal(walks,10000);
});
test('hub startup defers records and larger tools; roster consumers share one cache URL',async()=>{
 const read=name=>fs.readFile(new URL('../'+name,import.meta.url),'utf8');
 const html=await read('alliance-hub.html'),hub=await read('alliance-hub.js');
 assert.doesNotMatch(html,/(?:src|href)="\.\/nova-bounty-review\.js/);
 for(const name of ['nova-bounty-review','coupons-dashboard','win-win','train-dashboard','recruitment-waitlist']){
  assert.doesNotMatch(hub,new RegExp('^import .*'+name.replaceAll('-','\\-'),'m'));
  assert.match(hub,new RegExp('import\\(\'\\./'+name));
 }
 const urls=await Promise.all(['nova-bounty-review.js','coupons-dashboard.mjs','win-win.js','alliance-members.mjs'].map(async name=>(await read(name)).match(/\.\/hub-roster-data\.mjs\?[^']+/)[0]));
 assert.equal(new Set(urls).size,1);
});

import {startupInventory} from '../deployment/portal-startup-audit.mjs';
test('shared startup stays within its local module budget',async()=>{
 const inventory=await startupInventory();
 assert.ok(inventory.modules<=35,`Startup now requires ${inventory.modules} modules; defer unrelated features.`);
 assert.ok(inventory.bytes<=210000,`Startup now requires ${inventory.bytes} uncompressed bytes; review new eager dependencies.`);
});

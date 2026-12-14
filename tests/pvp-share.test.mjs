import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {shareId,shareLanguage,shareSnapshot,loadShare,shareEndpoint} from '../pvp-share.mjs';

test('share links accept only plain event ids',()=>{
 assert.equal(shareId('#l03cqwgchih1'),'l03cqwgchih1');
 assert.equal(shareId('#/l03cqwgchih1/extra'),'l03cqwgchih1');
 for(const bad of ['','#','#abc','#../../admin','#a b c d e f',"#x'); drop"])assert.equal(shareId(bad),null);
});

test('shared snapshot carries only the lineup and map, never results or private planning data',()=>{
 const event={id:'evt123',mode:'canyon',date:'2026-12-17',times:{A:'15:00'},status:'locked',
  teams:{A:{start:['1'],sub:['2']},B:{start:[],sub:[]}},maps:{A:{places:{1:'tower'}}},
  scores:{A:{1:999}},results:{A:{outcome:'win',mvp:[]}},registrations:{3:'A'},noShows:['3'],absences:{3:{}},createdBy:'Leader'};
 const snap=shareSnapshot({event,players:{1:{name:'One',avatarUrl:'https://x/a.png',fsp:1,email:'p'},2:{name:'Two'}}});
 const shared=snap.events.evt123;
 assert.deepEqual(Object.keys(shared).sort(),['date','id','manual','maps','mode','noShows','out','registrations','status','teams','times']);
 assert.deepEqual([shared.registrations,shared.noShows,shared.out],[{},[],[]]);
 assert.deepEqual(snap.players['1'],{uid:'1',name:'One',inAlliance:true,avatarUrl:'https://x/a.png'});
 assert.deepEqual(snap.audit,[]);
 assert.equal(shareSnapshot(null),null);
 assert.equal(shareSnapshot({event:{id:'x'}}),null);
});

test('preview loads anonymously from the one-event function without credentials',async()=>{
 let call;
 const data=await loadShare('evt123',async(url,init)=>{call={url,init};return {ok:true,json:async()=>null};});
 assert.equal(data,null);
 assert.equal(call.url,shareEndpoint);
 assert.equal(call.init.credentials,'omit');
 assert.deepEqual(JSON.parse(call.init.body),{eid:'evt123'});
});

test('viewer language follows the browser and falls back to English',()=>{
 assert.equal(shareLanguage(['de-DE']),'de');
 assert.equal(shareLanguage(['pt-PT']),'pt-BR');
 assert.equal(shareLanguage(['zh-Hant-TW']),'zh-TW');
 assert.equal(shareLanguage(['zh']),'zh-CN');
 assert.equal(shareLanguage(['ja','nl']),'en');
});

test('share page is not indexed and leaks no referrer',()=>{
 const html=readFileSync(new URL('../pvp-share.html',import.meta.url),'utf8');
 assert.match(html,/noindex,nofollow/);assert.match(html,/no-referrer/);
 assert.match(html,/src="\.\/pvp-share\.mjs"/);
});

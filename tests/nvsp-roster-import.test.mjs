import test from 'node:test';import assert from 'node:assert/strict';
import {parseRoster,enrichRoster,rosterBookmark} from '../nvsp-roster-import.mjs';
import {rosterRequestError} from '../nvsp-roster-refresh.mjs';
test('roster errors distinguish a failed preview from an unconfirmed save',()=>{
 for(const error of [Error('Unable to complete this request. Check your account access and selected screenshots, then retry.'),{name:'TimeoutError'},Error('The request took too long. Your draft is kept.')]){
  assert.match(rosterRequestError(error,'preview'),/Nothing was saved.*Review Changes/);
  assert.match(rosterRequestError(error,'apply'),/could not confirm.*same selection/);
  assert.doesNotMatch(rosterRequestError(error,'apply'),/screenshots|Nothing was saved/);
 }
 const conflict='Records changed after preview. Review the import again';
 assert.equal(rosterRequestError(Error(conflict),'apply'),conflict);
});
const at='2026-12-06T20:00:00Z',now=Date.parse(at),row={uid:'123456',name:'Member',rank:3,power:200000000,level:34,avatarUrl:'https://lastwar-cdn.akamaized.net/img/test.jpg'};
const raw=(members=[row],patch={})=>JSON.stringify({nvspRoster:1,wz:1616,at,members,...patch});
test('bookmark format validates identities and preserves missing measurements',()=>{const r=parseRoster(raw(),now);assert.equal(r.members[0].rank,'R3');assert.equal(r.members[0].uid,'123456');assert.equal(r.updateNames,false);assert.equal(parseRoster(raw([{...row,power:null,level:null}]),now).members[0].power,null);});
test('wrong server, empty roster, stale export, unsafe photo, numeric and duplicate IDs rejected',()=>{for(const value of [raw([]),raw([row,row]),raw([row],{wz:1700}),raw([row],{at:'2026-01-01'}),raw([{...row,uid:123456}]),raw([{...row,avatarUrl:'https://evil.invalid/p.jpg'}]),raw([{...row,power:-1}])])assert.throws(()=>parseRoster(value,now));});
test('snapshot enrichment keeps roster membership and skips zero, stale and legacy THP',()=>{const roster=parseRoster(raw(),now);for(const patch of [{heroPower:0},{heroPower:100,thpIsLegacy:true},{heroPower:100,thpSeenAt:'2026-01-01'},{heroPower:100,gamePower:100}]){const out=enrichRoster(roster,[{uid:row.uid,thpSeenAt:at,...patch}],now);assert.equal(out.members[0].heroPower,undefined);}const out=enrichRoster(roster,[{uid:row.uid,name:'Unreviewed Rename',alliance:'Other',heroPower:100000000,thpSeenAt:at,kills:2000,pf:[90]},{uid:'999',name:'Not a member'}],now);assert.equal(out.members.length,1);assert.equal(out.members[0].name,'Member');assert.equal(out.members[0].heroPower,100000000);assert.equal(out.members[0].professionLevel,90);});
test('standalone bookmark reads NvSP through LWServers own roster loader and exports no credentials',()=>{const s=decodeURIComponent(rosterBookmark().slice(11));assert.match(s,/loadRoster\(1616,'NvSP'\)/);assert.doesNotMatch(s,/novapvp|nvsp-draft|idToken|refreshToken|localStorage/);assert.match(s,/navigator.clipboard.writeText/);new Function(s);});
test('fresh snapshot photo replaces a stale roster photo by exact player ID',()=>{
 const old=row.avatarUrl,newPhoto='https://lastwar-cdn.akamaized.net/new.jpg';
 const roster=parseRoster(raw([{...row,avatarUrl:null}]),now);
 assert.equal(enrichRoster(roster,[{uid:row.uid,avatarUrl:newPhoto}],now).members[0].avatarUrl,newPhoto);
 assert.equal(enrichRoster(parseRoster(raw(),now),[{uid:row.uid,avatarUrl:newPhoto}],now).members[0].avatarUrl,newPhoto);
 assert.equal(enrichRoster(roster,[{uid:'999',name:row.name,avatarUrl:newPhoto}],now).members[0].avatarUrl,null);
 for(const avatarUrl of [null,'','https://evil.invalid/a.jpg','http://lastwar-cdn.akamaized.net/a.jpg']){assert.equal(enrichRoster(roster,[{uid:row.uid,avatarUrl}],now).members[0].avatarUrl,null);assert.equal(enrichRoster(parseRoster(raw(),now),[{uid:row.uid,avatarUrl}],now).members[0].avatarUrl,old);}
});
test('bookmark replaces stale roster photos with snapshot photos and tolerates unavailable snapshot',async()=>{
 const script=decodeURIComponent(rosterBookmark().slice(11)).replace("const {loadRoster}=await import('/js/dsb-roster.js');",'');
 const run=async(fetch)=>{
  let exported;const document={createElement:()=>({style:{},append(){},setAttribute(){},addEventListener(){},showModal(){}}),body:{append(){}}};
  await new Function('loadRoster','fetch','location','document','navigator','alert','return '+script)(async()=>[row],fetch,{hostname:'lwservers.com'},document,{clipboard:{writeText:async data=>{exported=JSON.parse(data);}}},message=>{throw Error(message);});return exported;
 };
 const photo='https://lastwar-cdn.akamaized.net/current.jpg';
 const exported=await run(async()=>({ok:true,json:async()=>[{uid:row.uid,avatarUrl:photo},{uid:'999',avatarUrl:'https://lastwar-cdn.akamaized.net/other.jpg'}]}));
 assert.equal(exported.members.length,1);assert.equal(exported.members[0].avatarUrl,photo);
 const unavailable=await run(async()=>{throw Error('offline');});assert.equal(unavailable.members[0].avatarUrl,row.avatarUrl);assert.equal(unavailable.members[0].uid,row.uid);
});

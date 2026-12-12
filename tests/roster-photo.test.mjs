import test from 'node:test';
import assert from 'node:assert/strict';
import {rosterPhotoUrl,rosterIdentity} from '../roster-photo.mjs';
import {parseOpponentRoster,enrichOpponentPhotos,refreshOpponentPhotos,opponentSnapshotUrl} from '../vs-opponents.mjs';
const photo='https://lastwar-cdn.akamaized.net/img/new.jpg';
test('only trusted game photos or uploaded image data render',()=>{
 assert.equal(rosterPhotoUrl(photo),photo);
 for(const src of ['http://lastwar-cdn.akamaized.net/a','https://lastwar-cdn.akamaized.net.evil/a','https://user@lastwar-cdn.akamaized.net/a','javascript:alert(1)','data:image/svg+xml;base64,AAAA'])assert.equal(rosterPhotoUrl(src),'');
});
test('photo refresh uses exact UID while retaining full roster names and membership',async()=>{
 const roster={vsRoster:1,wz:1605,alliance:'Ll0N',at:new Date().toISOString(),members:[{uid:'123',name:'Current name',avatarUrl:photo.replace('new','old')},{uid:'456',name:'Not ranked',avatarUrl:photo}]};
 assert.equal(opponentSnapshotUrl(1605),'https://lwservers.com/data/snapshots/1573-1700/players/1605.json');
 const parsed=parseOpponentRoster(JSON.stringify(roster),{server:1605,tag:'Ll0N'});
 const result=enrichOpponentPhotos(parsed,[{uid:'123',name:'Old snapshot name',avatarUrl:photo},{uid:'789',name:'Outside roster',avatarUrl:photo}]);
 assert.equal(result.members.length,2);assert.equal(result.members[0].name,'Current name');assert.equal(result.members[0].avatarUrl,photo);assert.equal(result.members[1].avatarUrl,photo);
 assert.throws(()=>enrichOpponentPhotos(parsed,[{uid:123},{uid:123}]),/Conflicting/);
 await assert.rejects(refreshOpponentPhotos(parsed,async()=>({ok:false})),/unavailable/);
});
function documentStub(){return{createElement(tag){return{tag,children:[],setAttribute(){},append(...children){this.children.push(...children);for(const c of children)c.parent=this;},replaceChildren(...children){this.children=children;},remove(){this.parent.children=this.parent.children.filter(c=>c!==this);}};}};}
test('lazy photos attach to the document and failed photos leave initials and clickable names',()=>{
 let opened=false;const root=rosterIdentity({name:'Lions',avatarUrl:photo},{document:documentStub(),onOpen:()=>opened=true});
 const image=root.children[0].children[0];assert.equal(image.src,photo);assert.equal(image.loading,'lazy');assert.equal(image.alt,'');
 image.onerror();assert.equal(root.children[0].children.length,0);assert.equal(root.children[0].textContent,'L');assert.equal(root.children[1].textContent,'Lions');root.onclick();assert.equal(opened,true);
});

import {playerImage,clearPhotos} from '../roster-photo.mjs';
test('photo reuse is URL specific and an older load cannot repopulate a cleared cache',()=>{
 const doc={createElement:()=>({cloneNode(){return {src:this.src,cloneNode:this.cloneNode};}})};
 clearPhotos();
 const first=playerImage(photo,doc);
 first.onload();
 const reused=playerImage(photo,doc);
 assert.notEqual(first,reused);
 assert.equal(reused.loading,'eager');
 assert.equal(playerImage(photo+'?v=2',doc).loading,'lazy');
 clearPhotos();
 reused.onload();
 assert.equal(playerImage(photo,doc).loading,'lazy');
});

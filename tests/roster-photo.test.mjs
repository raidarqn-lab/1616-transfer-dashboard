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
test('a game URL or missing photo never becomes a list image or an initial',()=>{
 for(const avatarUrl of [photo,null,'https://other.invalid/']){
  let opened=false;
  const root=rosterIdentity({name:'Lions',avatarUrl},{document:documentStub(),onOpen:()=>opened=true});
  const [face,name]=root.children;
  assert.equal(face.children.length,0);assert.match(face.innerHTML,/<svg/);
  assert.equal(name.textContent,'Lions');root.onclick();assert.equal(opened,true);
 }
});
test('uploaded photos only replace the placeholder after decoding',()=>{
 const doc=documentStub(),make=doc.createElement;
 let image;
 doc.createElement=tag=>tag==='img'?(image=make(tag)):make(tag);
 const source='data:image/png;base64,YQ==';
 const face=rosterIdentity({name:'Summer',key:'1',avatarUrl:source},{document:doc}).children[0];
 assert.equal(image.src,source);assert.equal(image.alt,'');assert.equal(face.children.length,0);
 image.onload();assert.equal(face.children[0],image);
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

test('leadership avatar follows game photos, keeps uploads and ignores late reads',async t=>{
 const doc=documentStub(),make=doc.createElement;
 doc.createElement=tag=>({
  ...make(tag),dataset:{},listeners:{},
  addEventListener(event,handler){this.listeners[event]=handler;},
  querySelector(){return this.children[0];},
  set textContent(value){this.text=value;this.children=[];},
  replaceChildren(child){this.children=[child];child.parentNode=this;}
 });
 doc.head=doc.createElement('head');
 globalThis.document=doc;
 globalThis.window=new EventTarget();
 t.after(()=>{delete globalThis.window;delete globalThis.document;});
 const {createWebsiteProfile}=await import('../website-profile.js');
 const target=doc.createElement('div'),upload='data:image/webp;base64,AAAA';
 let response={image:null,gameImage:photo};
 const profile=createWebsiteProfile({request:async action=>{assert.equal(action,'get');return response;}});
 const mount=key=>profile.mount({key,target,name:'Nova'});
 await mount('A');
 const circle=target.children[0].children[0],img=()=>circle.children[0];
 assert.equal(img().src,photo);
 assert.equal(img().referrerPolicy,'no-referrer');
 response={image:upload,gameImage:photo+'?2'};
 window.dispatchEvent(new Event('nova-roster-photos-refreshed'));
 await mount('A');
 assert.equal(img().src,upload);
 img().onerror();
 assert.equal(img().src,photo+'?2');
 img().onerror();
 assert.equal(circle.text,'N');
 let finish;
 response=new Promise(resolve=>{finish=resolve;});
 window.dispatchEvent(new Event('nova-roster-imported'));
 const pending=mount('A');
 response={image:null,gameImage:'https://untrusted.example/image'};
 await mount('B');
 finish({image:upload,gameImage:photo});
 await pending;
 assert.equal(img(),undefined);
 assert.equal(circle.text,'N');
});

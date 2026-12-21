import test from 'node:test';
import assert from 'node:assert/strict';
import {createCrewPortraits} from '../train-portraits.mjs';

const doc={createElement(tag){
 if(tag==='img')return {set src(value){this.url=value;this.onload();},get src(){return this.url;}};
 return {tag,dataset:{},children:[],setAttribute(){},replaceChildren(child){this.children=[child];},append(child){this.children.push(child);child.remove=()=>this.children.splice(this.children.indexOf(child),1);}};
}};
const url=key=>'data:image/png;base64,'+btoa(key);
const player=key=>({name:'Shared name',key,avatarUrl:url(key)});
const row={playerKey:'winner',vipPlayerKey:'vip',giftPlayerKey:'recipient'};
const ledger=(...faces)=>({isConnected:true,querySelectorAll:()=>faces.filter(f=>f.dataset.member)});
const settle=()=>new Promise(resolve=>setImmediate(resolve));

test('gifted conductors and VIPs use their own player keys, even with identical names',()=>{
 const crew=createCrewPortraits(null,doc);
 crew.reset(['winner','vip','recipient'].map(player));
 const conductor=crew.portrait(row,'Shared name'),vip=crew.portrait(row,'Shared name',true);
 assert.equal(conductor.children[0].src,url('recipient'));
 assert.equal(vip.children[0].src,url('vip'));
 assert.equal(conductor.children[0].referrerPolicy,'no-referrer');
 assert.equal(conductor.children[0].className,'tl-photo');
 assert.equal(crew.portrait({},'Choose conductor').textContent,'+');
});
test('changing seats reuses one roster lookup, skips detached cards and rejects unknown image hosts',async()=>{
 let count=0;
 const crew=createCrewPortraits(async()=>{count++;return [player('recipient'),{key:'vip',avatarUrl:'https://other.invalid/photo.png'}];},doc);
 const old=crew.portrait(row,'Old seat'),detached=ledger(old);
 crew.hydrate(detached);detached.isConnected=false;
 const face=crew.portrait(row,'Recipient'),vip=crew.portrait(row,'VIP',true);
 crew.hydrate(ledger(face,vip));await settle();
 assert.equal(count,1);
 assert.equal(old.children.length,0);
 assert.equal(face.children[0].src,url('recipient'));
 assert.equal(vip.children.length,0);
 assert.equal(crew.portrait(row,'Recipient').children[0].src,url('recipient'));
});
test('no stale photos after a week change and no failure if the roster is unavailable',async()=>{
 const crew=createCrewPortraits(async()=>[player('recipient')],doc);
 const old=crew.portrait(row,'Old');
 crew.hydrate(ledger(old));crew.reset([]);await settle();
 assert.equal(old.children.length,0);
 assert.equal(crew.portrait(row,'New').children.length,0);
 const offline=createCrewPortraits(async()=>{throw Error('Offline');},doc);
 const fallback=offline.portrait(row,'Name');
 offline.hydrate(ledger(fallback));await settle();
 assert.match(fallback.innerHTML,/<svg/);
 assert.equal(fallback.children.length,0);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {memberEvent,mountMemberLogs} from '../member-logs.mjs';
import {memberLabels} from '../locales/hub/member-logs.mjs';
import {HUB_LANGUAGES} from '../hub-i18n-core.mjs';
class Element {
 constructor(tag){
  this.tag=tag;this.tagName=tag.toUpperCase();this.attrs={};this.children=[];this.value='';
  this.dataset={};this.hidden=false;this.content='';this.isConnected=true;this.open=true;
 }
 set textContent(value){this.content=String(value);this.children=[];}
 get textContent(){return this.content+this.children.map(c=>c.textContent).join('');}
 get firstChild(){return this.children[0];}
 get parentElement(){return this.parentNode;}
 setAttribute(key,value){this.attrs[key]=String(value);}
 getAttribute(key){return this.attrs[key]??null;}
 removeAttribute(key){delete this.attrs[key];}
 append(...nodes){for(const n of nodes){n.parentNode=this;this.children.push(n);}}
 prepend(...nodes){for(const n of nodes)n.parentNode=this;this.children.unshift(...nodes);}
 replaceChildren(...nodes){this.textContent='';this.append(...nodes);}
 closest(tag){return this.tag===tag?this:this.parentNode?.closest(tag);}
 isVisible(){return !this.hidden&&(this.parentNode?.isVisible()??true);}
 contains(node){return this.all().includes(node);}
 all(){return [this,...this.children.flatMap(c=>c.all())];}
 role(key){return this.all().filter(c=>c.getAttribute('role')===key);}
 button(label){return this.all().find(c=>c.tag==='button'&&c.textContent===label);}
 click(){if(!this.disabled)return this.onclick?.({target:this,preventDefault(){}});}
 focus(){document.activeElement=this;}
 scrollIntoView(){}
}
const events=[39,40,41,43,44].map(type=>({type,time:Date.UTC(2026,11,26,1,59,59),
 params:type===40?['River']:type<43?['River','Sky']:['Sky','River',...(type===43?['2','3']:['3','2'])],
 memberKey:'river',actorKey:type===40?null:'sky'}));
const response={allowed:true,logs:events,total:30,hasMore:true};
test('packet role order, rank transitions, midnight and translations',()=>{
 for(const e of events){
  const row=memberEvent(e);
  assert.equal(row.member,'River');assert.equal(row.actor,e.type===40?null:'Sky');
  assert.equal(row.rank,e.type===43?'R2 → R3':e.type===44?'R3 → R2':null);
  assert.ok(row.stamp.startsWith('2026-12-25T23:59:59'));
  for(const lang of Object.keys(HUB_LANGUAGES).filter(l=>l!=='en'))assert.ok(memberLabels(lang)[row.label]);
 }
 assert.throws(()=>memberEvent({type:60,params:[]}));
});
for(const playerKey of [undefined,'river'])test('membership search, profile, filters, pages, late response, retry and denial '+(playerKey||'ledger'),async t=>{
 const old=globalThis.document;t.after(()=>{globalThis.document=old;});
 globalThis.document={createElement:tag=>new Element(tag)};
 const root=new Element(playerKey?'dialog':'section'),requests=[],links=[];
 let reply=()=>response;
 const view=mountMemberLogs(root,{playerKey,call:q=>{requests.push(q);return reply();},openPlayer:p=>links.push(p)});
 await view.open();assert.equal(requests.length,1);assert.equal(requests[0].playerKey,playerKey);
 assert.equal(root.all().filter(n=>n.tag==='article').length,5);
 assert.ok(!root.textContent.includes('uuid'));
 root.button('Sky').click();assert.equal(links[0].key,'sky');
 assert.equal(Boolean(root.button('River')),!playerKey);
 await root.button('Next').click();assert.equal(requests.at(-1).offset,25);
 const [role,kind,period,order]=root.all().filter(n=>n.tag==='select');
 const query=root.all().find(n=>n.type==='search');
 query.value='Sky';role.value='actor';kind.value='44';order.value='asc';
 await order.onchange();assert.equal(requests.at(-1).actor,'Sky');assert.equal(requests.at(-1).type,44);
 assert.equal(requests.at(-1).descending,false);assert.equal(requests.at(-1).offset,0);
 period.value='custom';period.onchange();await root.button('Apply range').click();
 assert.equal(requests.at(-1).endMs-requests.at(-1).startMs,86400000);
 let resolve;reply=()=>new Promise(r=>resolve=r);
 const pending=view.open();reply=()=>({...response,logs:[],total:0,hasMore:false});
 await root.button('Reset').click();resolve(response);await pending;
 assert.ok(root.textContent.includes('No matching events'));assert.equal(query.value,'');
 reply=()=>Promise.reject(Error('temporary'));await view.open();
 reply=()=>response;await root.button('Try Again').click();assert.ok(root.button('Sky'));
 view.close();assert.ok(!root.button('Sky'));
 reply=()=>playerKey?{...response,logs:[{...events[0],memberKey:'other'}]}:{allowed:false};
 await view.open();assert.ok(!root.button('Sky'));assert.ok(root.button('Try Again').hidden);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {mountMemberPreview,canPreview} from '../member-preview.mjs';

// Exercise the real preview controls with a deferred, local-only transport.
class Element extends EventTarget {
 constructor(tag){super();this.tag=tag;this.tagName=tag.toUpperCase();}
 children=[];attrs={};dataset={};style={};className='';value='';isConnected=true;
 get childNodes(){return this.children;}
 replaceWith(node){
  node.parentNode=this.parentNode;
  this.parentNode.children=this.parentNode.children.map(c=>c===this?node:c);
  this.isConnected=false;
 }
 get textContent(){return this.children.map(x=>x.textContent??x).join('');}
 set textContent(v){this.replaceChildren(String(v));}
 setAttribute(key,value){this.attrs[key]=String(value);}
 getAttribute(key){return this.attrs[key]??null;}
 removeAttribute(key){delete this.attrs[key];}
 append(...items){for(const item of items)if(item instanceof Element)item.parentNode=this;this.children.push(...items);}
 replaceChildren(...items){this.children=[];this.append(...items);}
 all(){return [this,...this.children.flatMap(x=>x instanceof Element?x.all():[])];}
 contains(node){return this.all().includes(node);}
 querySelectorAll(q){return this.all().slice(1).filter(x=>q.split(',').some(s=>s===x.tag||s==='.'+x.className||s===x.tag+'[name='+x.name+']'));}
 querySelector(q){return this.querySelectorAll(q)[0]??null;}
 focus(){document.activeElement=this;}
 click(){if(!this.disabled)return this.onclick?.({target:this,preventDefault(){}});}
}
const settle=()=>new Promise(resolve=>setImmediate(resolve));
const playerKey='fixture-a';
const current={revision:4,hqLevel:34,preferredLanguage:'en',profession:'Engineer',professionLevel:91,
 totalHeroPower:162123456,kills:3200000,coupons:200,winWinUnlocked:true,
 squads:[{type:'Missile',power:53240000},{type:'Aircraft',power:47001001},{type:'Tank',power:42000123},null]};
const row={id:'12345678-1111-4000-a000-000000000000',category:'awards',version:1,award:'all',reason:'vs-strategy',
 eligibleOn:'2027-01-18',startsOn:'2027-01-04',incidentOn:null,position:null,reviewStatus:null};
const result=(patch={})=>({allowed:true,playerKey,today:'2027-01-01',entries:[{...row}],name:'Fixture A',current:{...current},canEdit:false,...patch});
function fixture(t){
 const before=globalThis.document;
 globalThis.document={createElement:tag=>new Element(tag),documentElement:{lang:'en'},body:new Element('body')};
 t.after(()=>{globalThis.document=before;});
 const host=new Element('section'),requests=[],pending=[];
 const call=async request=>{
  requests.push(request);
  const task=Promise.withResolvers();pending.push(task);return task.promise;
 };
 const open=({key=playerKey,manage=()=>{},active=()=>true}={})=>{mountMemberPreview(host,{call,playerKey:key,manage,active});};
 const deliver=async (i,value)=>{pending[i].resolve(value);await settle();};
 return {host,open,deliver,requests,pending};
}

test('Only an authorized master may open a matched Sapphire player',()=>{
 const access={role:'master',allowed:true};
 assert.equal(canPreview(access,true,true),true);
 for(const role of ['r4','r5','alliance_admin','admin','member','guest',undefined])
  assert.ok(!canPreview({...access,role,accountsManage:true,raidOnly:true},true,true));
 assert.ok(!canPreview({...access,allowed:false},true,true));
 assert.ok(!canPreview(access,false,true));
 assert.ok(!canPreview(access,true,false));
});

test('One scoped read. Private fields, daily scores and member review actions are excluded',async t=>{
 const {host,open,deliver,requests}=fixture(t);
 open();await settle();
 assert.deepEqual(requests,[{action:'player-search',operation:'eligibility-preview',playerKey}]);
 const secret='PRIVATE_DO_NOT_DISPLAY';
 await deliver(0,result({hr:[secret],current:{...current,daily:{vs:secret}},entries:[{...row,note:secret,reviewMessage:secret}]}));
 assert.match(host.textContent,/Fixture A/);
 assert.match(host.textContent,/2027/);
 assert.ok(!host.textContent.includes(secret));
 assert.ok(!host.querySelector('input[name=hqLevel]'));
 assert.equal(requests.length,1);
});
test('Denied and wrong-player replies never display the supplied record',async t=>{
 const {host,open,deliver}=fixture(t);
 for(const [i,patch] of [{allowed:false},{playerKey:'fixture-b'}].entries()){
  open();await settle();await deliver(i,result(patch));
  assert.doesNotMatch(host.textContent,/Fixture A|2027/);
  assert.ok(!host.querySelector('form'));
 }
});
test('A previous profile cannot overwrite the selected profile',async t=>{
 const {host,open,deliver}=fixture(t);
 let active=true;
 open({active:()=>active});await settle();active=false;
 open({key:'fixture-b'});await settle();
 await deliver(1,result({playerKey:'fixture-b',name:'Fixture B',entries:[]}));
 assert.match(host.textContent,/Fixture B/);
 await deliver(0,result());
 assert.match(host.textContent,/Fixture B/);
 assert.doesNotMatch(host.textContent,/Fixture A|2027/);
});
test('A Vietnamese member sees the localized rotation and broad reason only',async t=>{
 const {host,open,deliver,requests}=fixture(t);
 open();await settle();
 await deliver(0,result({current:{...current,preferredLanguage:'vi'},entries:[{...row,category:'rotation',award:null,position:65,eligibleOn:null,startsOn:null,reason:'vs-over',incidentOn:'2026-12-28'}]}));
 assert.match(host.textContent,/Lượt tàu liên minh/);
 assert.match(host.textContent,/Vị trí trong hàng.*65/);
 assert.match(host.textContent,/Chưa đạt yêu cầu chiến lược VS/);
 assert.doesNotMatch(host.textContent,/vs-over|2026-12-28/);
 assert.equal(requests.length,1);
});
async function edit(t){
 const f=fixture(t);
 f.open();await settle();await f.deliver(0,result({canEdit:true}));
 const field=f.host.querySelector('input[name=hqLevel]'),form=f.host.querySelector('form');
 assert.ok(field);assert.ok(form);
 field.value='35';field.oninput?.();form.oninput?.();
 const submit=()=>form.onsubmit({preventDefault(){}});
 return {...f,submit,field};
}
test('Editing writes the one changed field with the current revision, once',async t=>{
 const {host,requests,submit,deliver}=await edit(t);
 const saving=submit();submit();await settle();
 assert.deepEqual(requests.slice(1),[{action:'save-review',operation:'member-preview-save',playerKey,revision:4,data:{hqLevel:35}}]);
 await deliver(1,{allowed:true,ok:true,playerKey,current:{...current,hqLevel:35,revision:5}});
 await saving;
 assert.equal(String(host.querySelector('input[name=hqLevel]').value),'35');
});
test('Losing master access on save clears all private information without retry',async t=>{
 const {host,requests,submit,deliver}=await edit(t);
 const saving=submit();await settle();await deliver(1,{allowed:false});await saving;
 assert.doesNotMatch(host.textContent,/Fixture A|2027/);
 assert.ok(!host.querySelector('form'));
 assert.equal(requests.length,2);
});
test('Version conflict never silently overwrites or replays a save',async t=>{
 const {host,requests,submit,deliver}=await edit(t);
 const saving=submit();await settle();await deliver(1,{error:'record_changed'});await saving;
 assert.match(host.textContent,/reload|changed|refresh/i);
 assert.equal(requests.length,2);
});
test('An empty Passport is distinct from a failed read and Retry only reads',async t=>{
 const {host,open,deliver,pending,requests}=fixture(t);
 open();await settle();pending[0].reject(Error('offline'));await settle();
 assert.doesNotMatch(host.textContent,/No active restrictions/);
 host.querySelector('button').click();await settle();
 await deliver(1,result({current:null,entries:[]}));
 assert.match(host.textContent,/No active restrictions/);
 assert.match(host.textContent,/No Passport submitted/);
 assert.ok(!host.querySelector('form'));
 assert.equal(requests.length,2);
 assert.deepEqual(requests[1],requests[0]);
});
test('Member review is disabled, while Manage navigates without submitting a member request',async t=>{
 const {host,open,deliver,requests}=fixture(t);
 let managed=0;
 open({manage:()=>managed++});await settle();await deliver(0,result());
 const member=host.querySelector('.mp-review');
 assert.ok(member.disabled);
 member.click();
 const manage=host.querySelectorAll('button').find(n=>n.textContent==='Manage eligibility');
 assert.ok(manage);manage.click();
 assert.equal(managed,1);
 assert.equal(requests.length,1);
});
test('Invalid awards and duplicate records are unavailable rather than shown as no restrictions',async t=>{
 const {host,open,deliver}=fixture(t);
 for(const [i,entries] of [[row,row],[{...row,award:'unknown'}]].entries()){
  open();await settle();await deliver(i,result({entries}));
  assert.match(host.textContent,/Unavailable/);
  assert.doesNotMatch(host.textContent,/No active restrictions|2027/);
 }
});
test('Changing the preview language keeps unsaved edits and sends no extra requests',async t=>{
 const {host,requests,field}=await edit(t);
 const select=host.querySelector('select[name=previewLanguage]');
 select.value='ar';select.onchange();
 assert.equal(host.querySelector('details').dir,'rtl');
 assert.equal(host.querySelector('input[name=hqLevel]'),field);
 assert.equal(field.value,'35');
 assert.equal(requests.length,1);
});
test('A save reply for another player clears the preview and never displays success',async t=>{
 const {host,submit,deliver}=await edit(t);
 const saving=submit();await settle();
 await deliver(1,{allowed:true,ok:true,playerKey:'fixture-b',current:{...current,revision:5}});
 await saving;
 assert.doesNotMatch(host.textContent,/Fixture A|Passport saved/);
 assert.ok(!host.querySelector('form'));
});
test('A warning in the master preview is separate from a suspension and excludes daily evidence',async t=>{
 const {host,open,deliver}=fixture(t);
 open();await settle();
 await deliver(0,result({entries:[{...row,category:'warning',award:null,startsOn:null,evidence:[{score:'PRIVATE'}]}]}));
 assert.match(host.textContent,/Train warning/);
 assert.match(host.textContent,/Expires/);
 assert.doesNotMatch(host.textContent,/PRIVATE|currently ineligible|Active restrictions|Eligible again/);
});

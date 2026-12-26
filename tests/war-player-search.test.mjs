// Standalone, synthetic DOM and transport. No external requests or saved player records.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mountWarLogs} from '../war-logs.mjs';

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
const players=[{name:'Renée',alliance:'BLUE'},{name:'Renée',alliance:'RED'}];
const hits=[60,61,68,69,72,73,76,77,78,79].map((type,i)=>{
 const incoming=[68,69,72,73,78,79].includes(type);
 const tile=type>=76;
 const own=['NvSP','Pilot'],other=[players[i%2].alliance,players[i%2].name];
 return {uuid:(i+1).toString(16).padStart(32,'0'),time:1798317190923-1000*i,type,
  code:tile?'':String(type+455004),icon:['03','04','02','01','02','01','','','',''][i],
  trans:tile?[3,0,3,0,1,5,5]:[3,0,3,0,5,5],
  params:[...(incoming?[...other,...own]:[...own,...other]),...(tile?[['100281','100317','129027','999999'][i-6]]:[]),'1616|427504','1616|404519'],
  attackerKey:incoming?null:'pilot',defenderKey:incoming?'pilot':null};
});
const settle=()=>new Promise(resolve=>setImmediate(resolve));
function fixture(t,{playerKey,lookup=async()=>({allowed:true,players})}={}){
 const old=globalThis.document;
 globalThis.document={createElement:tag=>new Element(tag)};
 t.after(()=>{globalThis.document=old;});
 t.mock.timers.enable({apis:['setTimeout']});
 const root=new Element(playerKey?'dialog':'section'),requests=[];
 const call=async request=>{
  requests.push(request);
  if(request.operation==='participants')return lookup(request);
  return {allowed:true,logs:request.hitKind==='tile'?hits.slice(6):hits,hasMore:false};
 };
 const view=mountWarLogs(root,{call,playerKey,openPlayer:()=>assert.fail('Unexpected profile click')});
 const input=root.role('combobox')[0];
 const type=async value=>{
  assert.ok(input,'Player search combobox');
  input.focus();input.value=value;input.oninput({target:input,isComposing:false});
  t.mock.timers.tick(1000);await settle();
 };
 const key=async key=>{input.onkeydown({key,preventDefault(){},isComposing:false});await settle();};
 return {root,view,requests,input,type,key};
}

test('Tile hits toggles the same filter and identifies every tile including unknown resources',async t=>{
 const {root,view,requests}=fixture(t);
 await view.open();
 const toggle=root.button('Tile hits');
 assert.ok(toggle,'Dedicated Tile hits toggle');
 const resource=()=>root.all().find(c=>c.tag==='select'&&c.textContent.includes('Iron Mine'));
 assert.ok(!resource()?.isVisible());
 for(const label of ['All hits','Base attack','Base rally'])assert.ok(root.button(label),label);
 const events=()=>root.all().filter(el=>el.tag==='article');
 assert.equal(events().length,10);
 assert.equal(events().filter(row=>row.textContent.includes('Tile hit')).length,4);
 await toggle.click();await settle();
 assert.equal(requests.at(-1).hitKind,'tile');
 assert.equal(toggle.getAttribute('aria-pressed'),'true');
 assert.equal(events().length,4);
 for(const [i,name] of ['Iron Mine','Farmland','Gold Mine','Resource tile'].entries()){
  assert.ok(events()[i].textContent.includes('Tile hit'));
  assert.ok(events()[i].textContent.includes(name));
 }
 assert.ok(resource()?.isVisible());
 resource().value='100281';await resource().onchange();await settle();
 assert.equal(requests.at(-1).hitKind,'100281');
 assert.equal(toggle.getAttribute('aria-pressed'),'true');
 await root.button('All hits').click();await settle();
 assert.ok(!resource()?.isVisible());
 assert.equal(toggle.getAttribute('aria-pressed'),'false');
 assert.ok(!requests.at(-1).hitKind);
 assert.equal(events().length,10);
});

test('Picking a name keeps tag and name together, drops fuzzy query and retains profile scope',async t=>{
 const {root,view,input,type,requests}=fixture(t,{playerKey:'pilot'});
 await view.open();await type('Ren');
 const lookup=requests.find(r=>r.operation==='participants');
 assert.equal(lookup?.query,'Ren');assert.equal(lookup.playerKey,'pilot');
 assert.equal(input.getAttribute('aria-expanded'),'true');
 const options=root.role('option');
 assert.equal(options.length,2);
 const red=options.find(row=>row.textContent.includes('RED'));
 assert.ok(red);await red.click();await settle();
 const selected=requests.at(-1);
 assert.equal(selected.playerName,'Renée');assert.equal(selected.playerTag,'RED');
 assert.equal(selected.playerKey,'pilot');assert.equal(selected.offset,0);
 assert.ok(!selected.query);
 assert.equal(input.getAttribute('aria-expanded'),'false');
 await root.button('Tile hits').click();await settle();
 assert.equal(requests.at(-1).playerName,'Renée');assert.equal(requests.at(-1).hitKind,'tile');
 await root.button('Reset').click();await settle();
 assert.ok(!requests.at(-1).playerName&&!requests.at(-1).hitKind);
 assert.equal(requests.at(-1).playerKey,'pilot');
});

test('Late suggestions cannot replace a newer result or an exact keyboard choice without a tag',async t=>{
 let finish;
 const older=new Promise(resolve=>{finish=resolve;});
 const lookup=({query})=>query==='Old'?older:{allowed:true,players:[{name:'Nova',alliance:''}]};
 const {root,view,type,key,requests,input}=fixture(t,{lookup});
 await view.open();await type('Old');await type('Nov');
 assert.equal(root.role('option').length,1);
 assert.ok(root.role('option')[0].textContent.includes('Nova'));
 finish({allowed:true,players});await settle();
 assert.equal(root.role('option').length,1);
 await key('ArrowDown');await key('Enter');
 assert.equal(requests.at(-1).playerName,'Nova');assert.equal(requests.at(-1).playerTag,'');
 assert.equal(input.getAttribute('aria-expanded'),'false');
 assert.ok(!requests.at(-1).query);
});

test('Closing the view discards an in-flight participant lookup',async t=>{
 let finish;
 const pending=new Promise(resolve=>{finish=resolve;});
 const {root,view,type,requests}=fixture(t,{lookup:()=>pending});
 await view.open();await type('Ren');
 assert.ok(requests.some(r=>r.operation==='participants'));
 view.close();finish({allowed:true,players});await settle();
 assert.equal(root.role('option').length,0);
});

test('Editing an exact selection restores ordinary search and Escape dismisses suggestions',async t=>{
 const {root,view,type,key,input,requests}=fixture(t);
 await view.open();await type('Ren');
 const blue=root.role('option').find(row=>row.textContent.includes('BLUE'));
 await blue.click();await settle();
 assert.equal(requests.at(-1).playerTag,'BLUE');
 await type('Pilot');
 await key('Escape');
 assert.equal(input.getAttribute('aria-expanded'),'false');
 await key('Enter');
 const req=requests.at(-1);
 assert.equal(req.query,'Pilot');
 assert.ok(!Object.hasOwn(req,'playerName')&&!Object.hasOwn(req,'playerTag'));
});

test('Returning after editing a chosen player never shows a different participant from the input',async t=>{
 const {root,view,type,input,requests}=fixture(t);
 await view.open();await type('Ren');
 await root.role('option').find(row=>row.textContent.includes('RED')).click();await settle();
 const selectedText=input.value;
 await type('Pilot');
 view.close();await view.open();
 const req=requests.at(-1);
 if(input.value===selectedText){
  assert.equal(req.playerName,'Renée');assert.equal(req.playerTag,'RED');
 }else{
  assert.equal(input.value,'Pilot');
  assert.equal(req.query,'Pilot');assert.ok(!Object.hasOwn(req,'playerName'));
 }
});

test('Denied suggestions clear previously displayed events and do not show a retry affordance',async t=>{
 const {root,view,type}=fixture(t,{lookup:()=>({allowed:false})});
 await view.open();
 assert.ok(root.textContent.includes('Pilot'));
 await type('Ren');
 assert.ok(!root.textContent.includes('Pilot'));
 assert.equal(root.role('option').length,0);
 assert.ok(root.button('Try Again').hidden);
});

for(const playerKey of [undefined,'pilot'])test('Custom range uses server minutes in '+(playerKey?'profile':'ledger'),async t=>{
 const {root,view,requests}=fixture(t,{playerKey});
 await view.open();
 const period=root.all().find(c=>c.className==='war-period').children[1];
 const range=root.all().find(c=>c.className==='war-range');
 const [from,start,to,end]=range.all().filter(c=>c.tag==='input');
 const apply=root.button('Apply range');
 assert.ok(range.hidden);
 period.value='custom';await period.onchange();
 assert.ok(!range.hidden);assert.equal(requests.length,1);
 assert.equal(start.value,'00:00');assert.equal(end.value,'23:59');
 from.value='2026-12-25';from.onchange();assert.equal(to.value,from.value);
 start.value='23:59';end.value='00:00';await apply.click();
 assert.equal(requests.length,1);assert.ok(range.textContent.includes('End must'));
 to.value='2026-12-26';to.onchange();await apply.click();
 assert.equal(requests.at(-1).startMs,Date.UTC(2026,11,26,1,59));
 assert.equal(requests.at(-1).endMs,Date.UTC(2026,11,26,2,1));
 assert.equal(requests.at(-1).playerKey,playerKey);
 await root.button('Repeat hits').click();assert.equal(requests.at(-1).repeat,'pair');
 view.close();await view.open();assert.equal(requests.at(-1).period,'custom');
 start.value='';const before=requests.length;await apply.click();assert.equal(requests.length,before);
 from.value=to.value;start.value=end.value;await apply.click();
 assert.equal(requests.at(-1).endMs-requests.at(-1).startMs,60000);
 period.value='yesterday';await period.onchange();assert.ok(range.hidden);
 assert.equal(requests.at(-1).startMs,undefined);assert.equal(requests.at(-1).endMs,undefined);
 await root.button('Reset').click();assert.equal(from.value,'');assert.equal(requests.at(-1).period,undefined);
});

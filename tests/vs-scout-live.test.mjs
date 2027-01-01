import test from 'node:test';
import assert from 'node:assert/strict';
import {bindWeekProtection,mountDonationExcuses} from '../vs-train-protection.mjs';
import {weekLimits} from '../vs-daily-limits.mjs';
import {mountVsSync} from '../vs-sync.mjs';

// 01:30 UTC is still Monday on the game clock.
const week='2026-12-28',uid='9800123456001617',other='9800123456001616';
const now=Date.parse('2026-12-29T01:30:00Z');
const observedAt='2026-12-29T01:15:00Z',importedAt='2026-12-29T01:16:00Z';
const snapshot=scores=>({date:week,observedAt,importedAt,scores});
const response={week,latest:null,scoutLive:{day:snapshot({[uid]:12345678,[other]:0}),week:snapshot({[uid]:45678912})}};
class Element {
 constructor(tag){this.tag=tag;}
 get firstElementChild(){return this.children[0];}
 focus(){document.activeElement=this;}
 close(){this.open=false;this.onclose?.();}
 showModal(){this.open=true;}
 find(tag){return this.tag===tag?this:this.children.map(child=>child.find?.(tag)).find(Boolean);}
 children=[]; dataset={}; isConnected=true; classes=new Set();
 classList={toggle:(k,on)=>on?this.classes.add(k):this.classes.delete(k),contains:k=>this.classes.has(k),
  add:(...keys)=>keys.forEach(k=>this.classes.add(k)),remove:(...keys)=>keys.forEach(k=>this.classes.delete(k))};
 remove(){if(this.parent)this.parent.children=this.parent.children.filter(child=>child!==this);}
 contains(child){return this.children.includes(child);}
 removeAttribute(key){delete this[key];}
 get childNodes(){return this.children;}
 getAttribute(key){return this[key]??null;}
 setAttribute(key,value){this[key]=value;}
 append(...items){for(const item of items)if(item instanceof Element)item.parent=this;this.children.push(...items);}
 replaceChildren(...items){this.children=items;}
 get textContent(){return this.children.map(item=>item.textContent??item).join('');}
 set textContent(text){this.replaceChildren(text);}
 closest(){return null;}
}
function fixture(t){
 t.mock.timers.enable({apis:['Date','setTimeout'],now});
 let bar;
 globalThis.document={documentElement:{lang:'en'},body:new Element('body'),createElement:tag=>new Element(tag),createElementNS:()=>new Element(),
  getElementById:()=>({before:el=>bar=el}),addEventListener(){}};
 globalThis.window=new EventTarget();
 t.after(()=>{delete globalThis.document;delete globalThis.window;});
 const calls=[],requests=[];let refreshes=0;
 const sync=mountVsSync({active:()=>true,editing:()=>false,refresh:async()=>{refreshes++;return true;},
  call:request=>{calls.push(request);const pending=Promise.withResolvers();requests.push(pending);return pending.promise;}});
 function bind(selected=week){
  const entry=(id,period,date)=>{
   const target=new Element(),cell=new Element();target.textContent='—';target.setAttribute('aria-label','Edit fixture');cell.append(target);
   return {uid:id,period,date,cell,target};
  };
  const entries=[entry(uid,'day',selected),entry(other,'day',selected),entry(uid,'week',selected),entry(uid,'day','2026-12-29'),entry('999','week',selected)];
  sync.bind(selected,entries,n=>n.toLocaleString('en-US'));
  return entries.map(e=>e.cell);
 }
 const deliver=async(i,value)=>{requests[i].resolve(value);await new Promise(resolve=>setImmediate(resolve));};
 return {sync,bind,calls,deliver,button:bar.children[0],auto:bar.children[1].children[0],refreshes:()=>refreshes};
}
test('Live Scout scores appear when the roster loads first, including a real zero',async t=>{
 const {sync,bind,calls,deliver}=fixture(t);
 sync.open(week);
 const [day,zero,total,tomorrow,unknown]=bind();
 assert.equal(day.textContent,'—');
 await deliver(0,response);
 assert.deepEqual(calls,[{action:'hub-content-list',kind:'vs-sync-status',week}]);
 assert.match(day.textContent,/12,345,678/);
 assert.match(zero.textContent,/0/);
 assert.match(total.textContent,/45,678,912/);
 for(const cell of [day,zero,total]){
  assert.match(cell.textContent,/live/i);
  assert.equal(cell.dataset.score,undefined);
 }
 for(const cell of [tomorrow,unknown])assert.equal(cell.textContent,'—');
});
test('A delayed previous week cannot replace this week, even when the roster arrives last',async t=>{
 const {sync,bind,deliver}=fixture(t);
 sync.open('2026-12-21');
 sync.open(week);
 await deliver(1,response);
 const [day]=bind();
 assert.match(day.textContent,/12,345,678/);
 await deliver(0,{week:'2026-12-21',latest:null});
 assert.match(day.textContent,/12,345,678/);
 assert.match(bind()[0].textContent,/12,345,678/);
});
test('Live-only updates leave official standings untouched and expire at reset',async t=>{
 const {sync,bind,deliver,auto,refreshes}=fixture(t);
 sync.open(week);
 const [day,,total]=bind();
 await deliver(0,response);
 auto.checked=true;auto.onchange();
 t.mock.timers.tick(120001);
 await deliver(1,{...response,scoutLive:{day:snapshot({[uid]:777}),week:response.scoutLive.week}});
 assert.equal(day.dataset.liveScore,'777');
 assert.equal(total.dataset.liveScore,'45678912');
 assert.equal(refreshes(),0);
 auto.checked=false;auto.onchange();
 t.mock.timers.tick(28*60000+20);
 assert.equal(day.textContent,'—');
 assert.equal(day.dataset.liveScore,undefined);
 assert.equal(total.dataset.liveScore,'45678912');
 assert.equal(day.children[0].getAttribute('aria-label'),'Edit fixture');
});
test('Invalid live rows stay empty and manual refresh recovers',async t=>{
 const {sync,bind,deliver,button}=fixture(t);
 sync.open(week);
 const [day,zero,total]=bind();
 await deliver(0,{...response,scoutLive:{
  day:snapshot({[uid]:-1,[other]:null}),week:{...snapshot({[uid]:100}),date:'2026-12-21'}
 }});
 for(const cell of [day,zero,total])assert.equal(cell.textContent,'—');
 const refresh=button.onclick();
 await deliver(1,response);await refresh;
 assert.equal(day.dataset.liveScore,'12345678');
 window.dispatchEvent(new Event('nova-vs-close'));
 assert.equal(day.textContent,'—');
 assert.equal(total.textContent,'—');
});
function protectionFixture(t){
 const clock=fixture(t),header={week,holdMode:'hold',limits:weekLimits()};
 const profile={key:'Player',name:'Player',sourceUid:uid,daily:{vs:{days:{}}}};
 const requests=[],days=new Map();
 const bindProtection=bindWeekProtection(new Element(),header,async body=>{
  if(body.action==='hub-content-save'){
   requests.push(body);
   days.set(body.date,{playerKey:body.playerKey,date:body.date,protected:body.protected,revision:body.revision+1});
  }
  return {today:week,days:[...days.values()]};
 });
 const cell=new Element(),target=new Element();
 cell.classList.add('score-missing');
 target.textContent='—';target.setAttribute('aria-label','Edit score');cell.append(target);
 const item={target,cell,date:week,period:'day',uid,bindProtection(score){
  return bindProtection(cell,target,profile,week,score,{live:true});
 }};
 header.updateProtection=()=>item.update?.();
 clock.sync.open(week);
 clock.sync.bind(week,[item],String);
 const buttons=()=>cell.children.filter(node=>node.className==='vs-rescue-button');
 let count=0;
 async function score(value){
  const action=count?clock.button.onclick():undefined;
  await clock.deliver(count++,{...response,scoutLive:{day:snapshot({[uid]:value})}});
  await action;
 }
 return {...clock,header,profile,cell,target,requests,buttons,score};
}
test('Live daily colour and rescue follow the selected week plan, with exact boundaries',async t=>{
 const {header,cell,buttons,score,profile,sync}=protectionFixture(t);
 await header.loadProtection();
 const check=(band,n)=>{
  assert.equal(cell.dataset.band,band);
  assert.equal(cell.classList.contains('vs-above-limit'),band==='over');
  assert.equal(cell.classList.contains('score-low'),band==='low');
  assert.equal(cell.classList.contains('vs-over-cell'),false);
  assert.equal(buttons().length,n);
  assert.deepEqual(profile.daily.vs.days,{});
 };
 await score(15000001);check('over',1);
 header.holdMode='conserve';header.updateProtection();check('good',0);
 await score(30000000);check('good',0);
 await score(30000001);check('over',1);
 header.holdMode='win';header.updateProtection();check('good',0);
 header.holdMode='hold';header.limits.hold[0]={min:8000000,max:18000000};header.updateProtection();
 await score(18000000);check('good',0);
 await score(8000000);check('good',0);
 await score(7999999);check('low',1);
 await score(0);check('low',1);
 sync.open('2026-12-21');
 header.updateProtection();
 assert.equal(buttons().length,0);
 assert.equal(cell.dataset.liveScore,undefined);
 assert.equal(cell.classList.contains('score-low'),false);
 assert.equal(cell.textContent,'—');
});
function excuseDialog(){
 const dialog=document.body.find('dialog');
 assert(dialog?.open,'click must prompt before saving');
 const input=dialog.find('input'),form=dialog.find('form');
 assert.equal(document.activeElement,input);
 assert(input.required);
 const submit=value=>{
  input.value=value;input.oninput();
  return form.onsubmit({preventDefault(){}});
 };
 return {dialog,input,submit};
}
test('Donation excuse saves one private reason for this player and week, with direct undo',async t=>{
 fixture(t);
 const status=new Element(),root=new Element(),requests=[];
 const player={key:'a1',name:'Aspen'};
 const writes=Promise.withResolvers();
 status.append(new Element());
 mountDonationExcuses(root,week,[{status,player,total:0}],async body=>{
  assert.equal(body.metric,'donations');
  if(body.action==='hub-content-list')return {today:week,days:[]};
  requests.push(body);
  await writes.promise;
  return {today:week,days:[{playerKey:body.playerKey,date:body.date,protected:body.protected,revision:body.revision+1}]};
 });
 await Promise.resolve();
 const action=status.find('button');
 assert.equal(action.disabled,false);
 action.onclick();
 const {dialog,submit}=excuseDialog();
 assert.match(dialog.textContent,/Aspen.*Donations.*2026-12-28/);
 await submit('   ');
 assert(dialog.open);
 assert.equal(requests.length,0);
 const saving=submit('  Approved leave  ');
 await submit('Duplicate');
 assert.equal(requests.length,1);
 writes.resolve();
 await saving;
 assert.equal(document.activeElement,action);
 assert.equal(action['aria-pressed'],'true');
 assert.equal(action.textContent,'Excused · Undo');
 await action.onclick();
 assert.equal(action['aria-pressed'],'false');
 assert.deepEqual(requests.map(r=>[r.week,r.date,r.playerKey,r.score,r.protected,r.revision,r.reason]),[
  [week,week,'a1',0,true,0,'Approved leave'],[week,week,'a1',0,false,1,undefined]
 ]);
});
test('Another leader protecting a pending VS day cannot turn Save into an undo',async t=>{
 const {header,requests,buttons,score}=protectionFixture(t);
 await header.loadProtection();
 await score(0);
 buttons()[0].onclick();
 const {dialog,input,submit}=excuseDialog();
 header.receiveProtection({today:week,days:[{playerKey:'Player',date:week,protected:true,revision:1}]});
 await submit('Travel');
 assert.equal(requests.length,0);
 assert(dialog.open);
 assert.equal(input.value,'Travel');
 assert.equal(buttons()[0]['aria-pressed'],'true');
});
test('Rescue and undo use the latest live value and revision without changing official points',async t=>{
 const {header,requests,buttons,score,cell,profile}=protectionFixture(t);
 await header.loadProtection();
 await score(16000000);
 assert.equal(buttons().length,1);
 await buttons()[0].onclick();
 const {dialog,submit}=excuseDialog();
 await submit('   ');
 dialog.find('button').onclick();
 assert.equal(requests.length,0);
 assert.equal(document.activeElement,buttons()[0]);
 await buttons()[0].onclick();
 await excuseDialog().submit('  Leader approved  ');
 assert.equal(requests[0].reason,'Leader approved');
 assert.equal(buttons()[0].getAttribute('aria-pressed'),'true');
 assert.equal(cell.classList.contains('vs-above-limit'),false);
 assert.equal(cell.dataset.band,'protected');
 await score(17000000);
 assert.equal(buttons().length,1);
 assert.equal(buttons()[0].getAttribute('aria-pressed'),'true');
 await buttons()[0].onclick();
 assert.equal(buttons()[0].getAttribute('aria-pressed'),'false');
 assert.equal(cell.classList.contains('vs-above-limit'),true);
 assert.deepEqual(requests.map(r=>[r.week,r.date,r.playerKey,r.live,r.score,r.protected,r.revision]),[
  [week,week,'Player',true,16000000,true,0],[week,week,'Player',true,17000000,false,1]
 ]);
 assert.equal(cell.dataset.score,undefined);
 assert.deepEqual(profile.daily.vs.days,{});
});
test('A live score change leaves the draft available and blocks stale saves and Enter retries',async t=>{
 const {header,requests,buttons,score}=protectionFixture(t);
 await header.loadProtection();
 await score(16000000);
 buttons()[0].onclick();
 const {dialog,input,submit}=excuseDialog();
 await score(17000000);
 await submit('Approved');
 assert(dialog.open);
 assert.equal(input.value,'Approved');
 await score(16000000);
 await submit('Approved');
 assert.equal(requests.length,0);
});

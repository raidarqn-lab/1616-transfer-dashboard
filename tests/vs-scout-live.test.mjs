import test from 'node:test';
import assert from 'node:assert/strict';
import {mountVsSync} from '../vs-sync.mjs';

// 01:30 UTC is still Monday on the game clock.
const week='2026-12-28',uid='9800123456001617',other='9800123456001616';
const now=Date.parse('2026-12-29T01:30:00Z');
const observedAt='2026-12-29T01:15:00Z',importedAt='2026-12-29T01:16:00Z';
const snapshot=scores=>({date:week,observedAt,importedAt,scores});
const response={week,latest:null,scoutLive:{day:snapshot({[uid]:12345678,[other]:0}),week:snapshot({[uid]:45678912})}};
class Element {
 children=[]; dataset={}; isConnected=true; classList={toggle(){},add(){},remove(){}};
 get childNodes(){return this.children;}
 getAttribute(key){return this[key]??null;}
 setAttribute(key,value){this[key]=value;}
 append(...items){this.children.push(...items);}
 replaceChildren(...items){this.children=items;}
 get textContent(){return this.children.map(item=>item.textContent??item).join('');}
 set textContent(text){this.replaceChildren(text);}
 closest(){return null;}
}
function fixture(t){
 t.mock.timers.enable({apis:['Date','setTimeout'],now});
 let bar;
 globalThis.document={documentElement:{lang:'en'},createElement:()=>new Element(),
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

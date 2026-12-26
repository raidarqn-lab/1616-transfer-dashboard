// Offline state regression. The browser suite covers native interactions.
import { strict as assert } from 'node:assert';

import {mountMeetings} from '../leadership-meetings.mjs';
class N{
 constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.hidden=false;this.className='';this.value='';this.open=false;this._text=''}
 get firstChild(){return this.children[0]}
 get textContent(){return this._text+this.children.map(c=>c.textContent).join('')}
 set textContent(v){this.children=[];this._text=v}
 get options(){return this.children}
 get elements(){const t=this.querySelectorAll('input,button,textarea,fieldset');t.forEach(v=>{if(v.name)t[v.name]=v});return t}
 add(opt){this.append(opt)}
 append(...nodes){nodes.forEach(c=>{c.parent=this;this.children.push(c)})}
 replaceChildren(...nodes){this.children=[];this._text='';this.append(...nodes)}
 remove(){this.parent.children=this.parent.children.filter(c=>c!==this)}
 setAttribute(k,v){this[k]=v}
 focus(){document.activeElement=this}
 reset(){this.elements.forEach(el=>el.value='')}
 querySelector(s){return this.querySelectorAll(s)[0]||null}
 querySelectorAll(s){let parents=[this];for(const term of s.split(' ')){
 const check=n=>term.split(',').some(x=>x===n.tag||x==='.'+n.className||x==='[role='+n.role+']'||x==='[name='+n.name+']');
 const flatten=n=>n.children.flatMap(c=>[c,...flatten(c)]);
 parents=parents.flatMap(flatten).filter(check)
 }return parents}
 set innerHTML(s){let n=this;for(const t of s.match(/<[^>]*>|[^<]+/g)){
 if(t.startsWith('</'))n=n.parent;
 else if(t.startsWith('<')){const tag=t.match(/^<(\w+)/)[1],v=new N(tag);n.append(v);
 for(const m of t.matchAll(/ ([\w-]+)(?:="([^"]*)")?/g))v[m[1]==='class'?'className':m[1]]=m[2]??true;
 if(tag!=='input')n=v}
 else n._text+=t.trim()
 }}
}
globalThis.document={createElement:t=>new N(t),documentElement:{lang:'en'},addEventListener(){},removeEventListener(){}};
globalThis.window={addEventListener(){},removeEventListener(){}};
globalThis.MutationObserver=class{observe(){}disconnect(){}};
globalThis.Option=class extends N{constructor(text,value){super('option');this.text=this.textContent=text;this.value=value}};
const rows=[
 ['Morgan','Check the expedition plan with the west team','Monday'],
 ['Avery & Ember','Prepare a short participation guide and include examples for all three teams','Before reset'],
 ['Cobalt','Verify alternate routes for the northern group','Dec 27'],
 ['R4 Team','Identify two additional volunteers for evening coverage','Next meeting'],
 ['Avery','Check that the new map highlights the agreed rally points','Dec 30'],
 ['Ember','Collect questions for the training session','Friday'],
 ['Morgan','Review the two proposed time slots','Before reset'],
 ['Avery & Morgan','Review the weekend schedule','Dec 29'],
 ['All R4s','Read the revised leadership guide','Before launch'],
 ['Cobalt','Coordinate the second rehearsal','Saturday'],
 ['Ember','Verify event roles and send the final schedule','Next weekend'],
 ['R4 Team','Review requests for substitutions','Before launch'],
 ['Morgan','Confirm participation for both squads','Preseason']
];
const records=new Map();
function fixture(id,title,date,notes,items){
 let tasks=items.map((item,i)=>({id:item.id,version:i<4?1:0,done:i<4,comments:i===0||i===5?[{author:'Avery',created_at:'2026-12-25T11:00:00Z',body:'The new schedule works for our group.'},{author:'Cobalt',created_at:'2026-12-25T12:00:00Z',body:'I will double-check the second time slot.'}]:[]}));
 records.set(id,{meeting_id:id,meeting:{title,date,notes,items},tasks});
}
const items=rows.map(([owner,title,due],i)=>({id:'d26-'+(i+1),owner,title,due}));
fixture('d26','Expedition planning','2026-12-26',[['Coverage','Two crews will work in shifts to cover both team schedules. Confirm availability before Sunday.'],['Route review','Review proposed rally points and discuss alternatives before finalizing the route.'],['Training','A short guide will be available before the first rehearsal.']],items);
fixture('d19','Training review','2026-12-19',[['Follow-up','Feedback from last weekend’s rehearsal.']],items.slice(2,7).map((x,i)=>({...x,id:'d19-'+i})));
async function rpc(name,p={}){
 if(p.p_create){let m=p.p_create,id=crypto.randomUUID();fixture(id,m.title,m.date,m.notes,m.items.map((x,i)=>({...x,id:id+'-'+i})));Object.assign(records.get(id).meeting,{start:m.start,end:m.end});records.get(id).tasks.forEach(t=>Object.assign(t,{done:false,version:0,comments:[]}));p.p_meeting=id}
 const s=records.get(p.p_meeting||'d26');
 if(p.p_id){
  const task=s.tasks.find(t=>t.id===p.p_id);
  if(!task||task.version!==p.p_version)throw Error('Conflict');
  if(p.p_comment)task.comments.push({author:'Morgan',body:p.p_comment,created_at:new Date().toISOString()});
  else task.done=p.p_done;
  task.version++;
 }
 return JSON.parse(JSON.stringify({...s,meetings:[...records.values()].map(r=>({id:r.meeting_id,title:r.meeting.title,date:r.meeting.date,total:r.tasks.length,done:r.tasks.filter(t=>t.done).length})).sort((a,b)=>b.date.localeCompare(a.date))}));
}
const tick=()=>new Promise(r=>setTimeout(r,10));
const go={preventDefault(){}};
function mount(){
 const root=new N('main');const q=s=>root.querySelector(s),qa=s=>root.querySelectorAll(s);
 let denied=false,delay=false,unblock,fail=false;
 const dispose=mountMeetings(root,{rpc:async(...p)=>{if(denied)throw Object.assign(Error('Denied'),{status:403});if(fail){fail=false;throw Error('Transient')}const v=await rpc(...p);if(delay){delay=false;await new Promise(res=>unblock=res)}return v}});
 const change=async(s,v)=>{
  if(s==='.meeting-history'){
   q('.meeting-trigger').onclick();q('.meeting-search').value=v==='d26'?'expedition':'training review';q('.meeting-search').oninput();
   q('.meeting-results button').onclick();
  }else{q(s).value=v;await q(s).onchange()}
  await tick();
 };
 return {q,qa,dispose,change,deny(){denied=true},fail(){fail=true},delay(){delay=true},release(){unblock()},async refresh(){await q('.meeting-refresh').onclick();await tick()}}
}
const a=mount(),b=mount();await tick();
assert.equal(a.qa('.meeting-task').length,13);assert.equal(a.q('header h2').textContent,'Expedition planning');
await a.change('.meeting-owner','Ember');assert.equal(a.qa('.meeting-task').filter(t=>!t.hidden).length,3);
const card=x=>x.qa('.meeting-task')[5],box=x=>card(x).querySelector('input'),draft=x=>card(x).querySelector('textarea');
card(a).querySelector('details').open=true;draft(a).value='Unsent input';
await a.change('.meeting-history','d19');assert.equal(a.qa('.meeting-task').length,5);
await a.change('.meeting-history','d26');assert.equal(a.q('.meeting-owner').value,'Ember');assert.equal(draft(a).value,'Unsent input');assert.equal(card(a).querySelector('details').open,true);
box(a).checked=true;box(a).onchange();await tick();assert.equal(box(a).checked,true);
draft(b).value='Shared comment';card(b).querySelector('form').onsubmit(go);await tick();assert.equal(draft(b).value,'Shared comment');assert.equal(box(b).checked,true);
card(b).querySelector('form').onsubmit(go);await tick();assert.equal(draft(b).value,'');
await a.refresh();assert.match(card(a).textContent,/Shared comment/);assert.equal(draft(a).value,'Unsent input');
a.delay();a.change('.meeting-history','d19');await tick();await a.change('.meeting-history','d26');a.release();await tick();assert.equal(a.q('header h2').textContent,'Expedition planning');
await a.change('.meeting-state','done');assert.equal(a.qa('.meeting-task').filter(t=>!t.hidden).length,2);
await a.change('.meeting-owner','R4 Team');assert.equal(a.qa('.meeting-task').filter(t=>!t.hidden).length,1);
await a.change('.meeting-owner','All R4s');assert.equal(a.q('.meeting-empty').hidden,false);
a.q('.meeting-empty button').onclick();assert.equal(a.qa('.meeting-task').filter(t=>!t.hidden).length,13);
a.q('.meeting-new').onclick();const form=a.q('.meeting-editor form');
form.elements.date.value='';a.q('.cancel').onclick();await tick();a.q('.meeting-new').onclick();
assert.equal(a.qa('.meeting-fields').length,2);form.elements.date.value='2000-01-02';form.elements.title.value='Test';form.elements.start.value='16:00';form.elements.end.value='17:30';await form.onsubmit(go);assert.match(a.q('[role=alert]').textContent,/Enter/);
a.q('.meeting-items input').value='Test item';
a.fail();await form.onsubmit(go);assert.equal(a.q('.meeting-items input').value,'Test item');
await form.onsubmit(go);await tick();
assert.equal(a.q('header h2').textContent,'Test');assert.match(a.q('.meeting-time').textContent,/16:00–17:30/);assert.equal(a.qa('.meeting-task').length,1);
await a.change('.meeting-history','d26');assert.equal(draft(a).value,'Unsent input');
b.fail();await b.refresh();assert.match(b.q('.meeting-status').textContent,/Could not/);await b.refresh();assert.equal(box(b).checked,true);
b.deny();await b.refresh();assert.equal(b.qa('.meeting-task').length,0);assert.equal(b.q('.meeting-results').children.length,0);
a.dispose();b.dispose();console.log('PASS');

// Reopen an older meeting by link without exposing query parameters in shared URLs.
window.location={origin:'https://hub.test',pathname:'/alliance-hub.html',hash:'#meetings/d19',search:'?unused=1'};
window.history={replaceState:(_,__,hash)=>{window.location.hash=hash}};
let copied;
Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async url=>{copied=url}}});
const direct=mount();await tick();
assert.equal(direct.q('header h2').textContent,'Training review');
await direct.q('.meeting-share').onclick();
assert.equal(copied,'https://hub.test/alliance-hub.html#meetings/d19');
direct.q('.meeting-trigger').onclick();
const search=direct.q('.meeting-search');
search.value='missing record';search.oninput();assert.equal(direct.q('.meeting-no-results').hidden,false);
search.value='2026-12-26';search.oninput();assert.equal(direct.qa('.meeting-results button').length,1);
direct.q('.meeting-results button').onclick();await tick();
assert.equal(window.location.hash,'#meetings/d26');
await direct.q('.meeting-share').onclick();
assert.equal(copied,'https://hub.test/alliance-hub.html#meetings/d26');
direct.deny();await direct.refresh();
assert.equal(direct.q('.meeting-share').disabled,true);
assert.equal(direct.q('.meeting-results').children.length,0);
direct.dispose();
console.log('Direct links, date search, clipboard and denial passed');

import test from 'node:test';
import assert from 'node:assert/strict';
import {mountWarLogs} from '../war-logs.mjs';

// Offline subset of the Hub DOM. Only visible, enabled controls can be activated.
class Element {
 constructor(tag){
  this.tagName=tag.toUpperCase();this.children=[];this.isConnected=true;this.value='';
  this.attrs={};this.dataset={};this.style={setProperty(){}};this.className='';this.textContent='';
 }
 setAttribute(k,v){this.attrs[k]=String(v);}
 getAttribute(k){return this.attrs[k]??null;}
 removeAttribute(k){delete this.attrs[k];}
 append(...nodes){for(const node of nodes)node.parentElement=this;this.children.push(...nodes);}
 prepend(...nodes){this.children.unshift(...nodes);}
 replaceChildren(...nodes){this.children=nodes;}
 focus(){document.activeElement=this;}
 visible(){return this.hidden||(this.parentElement?.tagName==='DETAILS'&&!this.parentElement.open&&this.tagName!=='SUMMARY')?[]:[this,...this.children.flatMap(el=>el.visible())];}
 named(name){return this.visible().filter(el=>el.className.split(' ').includes(name));}
 press(label){
  const btn=this.visible().find(el=>['BUTTON','SUMMARY'].includes(el.tagName)&&(el.textContent===label||
   el.children.some(c=>c.textContent===label)||el.getAttribute('aria-label')===label));
  assert.ok(btn&&!btn.disabled,'Expected enabled button '+label);
  if(btn.tagName==='SUMMARY'){
   const item=btn.parentElement;item.open=!item.open;item.ontoggle();return;
  }
  // Pointer activation without focus, as on Safari.
  return btn.onclick({target:btn,currentTarget:btn});
 }
}

test('Report chevrons can reopen the same and another player after repeated hit detail visits',async t=>{
 const original=globalThis.document;t.after(()=>{globalThis.document=original;});
 globalThis.document={createElement:tag=>new Element(tag)};
 const root=new Element('section');
 const report=['Alpha','Beta'].map((name,i)=>({
  time:1798317190923-i,type:60,params:['NvSP',name,'TEST','River','1583|133907','1583|127904'],
  attackerKey:name,defenderKey:null
 }));
 const view=mountWarLogs(root,{call:async()=>({allowed:true,report,total:report.length})});
 t.after(()=>view.close());
 await root.press('Report');
 const toggle=(name,expanded)=>{
  root.press(name);
  const row=root.named('wr-player').find(btn=>btn.named('wr-name')[0].textContent===name);
  assert.equal(row.parentElement.open,expanded);
  assert.equal(root.named('wr-details').length,Number(expanded));
 };
 for(const name of ['Alpha','Alpha','Beta']){
  toggle(name,true);
  const trigger=root.named('wr-link')[0];
  root.press('View hits');
  assert.equal(root.named('wr-player').length,0);
  root.press('Battle details');
  assert.equal(root.named('war-details').length,1);
  root.press('Back to report');
  assert.equal(document.activeElement,trigger);
  assert.equal(root.named('wr-player').length,2);
  assert.equal(root.named('war-event').length,0);
  toggle(name,false);
 }
});

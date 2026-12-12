import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {auditPortalThemes,fixedColors} from '../deployment/portal-theme-audit.mjs';
const css=await fs.readFile(new URL('../hub-theme.css',import.meta.url),'utf8');
const script=await fs.readFile(new URL('../hub-theme.js',import.meta.url),'utf8');
function luminance(hex){const c=hex.match(/[a-f\d]{2}/gi).map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return c[0]*.2126+c[1]*.7152+c[2]*.0722;}
function contrast(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
for(const mode of ['light','dark'])test(mode+' palette keeps text and control boundaries readable',()=>{
 const block=css.match(new RegExp('html\\[data-hub-theme="'+mode+'"\\]\\s*\\{([^}]+)'))[1];const palette=Object.fromEntries([...block.matchAll(/--portal-([\w-]+):\s*(#[\da-f]{6})[;\s]/gi)].map(m=>[m[1],m[2]]));
 for(const surface of ['canvas','rail','surface','raised','input','selected'])for(const ink of ['text','muted','accent'])assert.ok(contrast(palette[ink],palette[surface])>=4.5,`${mode}: ${ink} on ${surface}`);
 for(const status of ['success','warning','danger'])assert.ok(contrast(palette[status],palette[status+'-surface'])>=4.5,mode+': '+status);
 for(const surface of ['vs-home','vs-center','vs-away'])for(const ink of ['text','accent','warning'])assert.ok(contrast(palette[ink],palette[surface])>=4.5,`${mode}: ${ink} on ${surface}`);
 assert.equal(new Set(['vs-home','vs-center','vs-away'].map(key=>palette[key])).size,3,'VS lighting keeps three distinct colour stops');
 assert.ok(contrast(palette.primary,palette['on-primary'])>=4.5);
 for(const surface of ['input','surface','raised'])assert.ok(contrast(palette['control-border'],palette[surface])>=3,mode+': control boundary '+surface);
});
test('every static and lazy stylesheet uses central tokens',async()=>assert.deepEqual(await auditPortalThemes(),[]));
test('audit permits fallback colours but catches fixed gradients and text',()=>{
 assert.deepEqual(fixedColors('.x{color:var(--portal-text,#123);background:var(--portal-surface,rgb(1,2,3))}'),[]);
 assert.equal(fixedColors('.x{background:linear-gradient(#fff,#123);color:white}').length,3);
});
function page({stored=null,blocked=false,reduced=false,transition=true}={}){
 const events={},clicks={},saved=[],label={},button={setAttribute(k,v){this[k]=v;},querySelector(){return label;},addEventListener(k,v){clicks[k]=v;}};
 const document={documentElement:{dataset:{}},readyState:'complete',getElementById(){return button;}};
 let transitions=0;if(transition)document.startViewTransition=fn=>{transitions++;fn();};
 const window={addEventListener(k,v){events[k]=v;},dispatchEvent(){}};
 vm.runInNewContext(script,{document,window,localStorage:{getItem(){if(blocked)throw Error();return stored;},setItem(k,v){if(blocked)throw Error();saved.push([k,v]);}},matchMedia:()=>({matches:reduced}),CustomEvent:class{constructor(type,options){this.type=type;Object.assign(this,options);}}});
 return {document,button,label,saved,click:()=>clicks.click(),storage:value=>events.storage({key:'nova-portal-theme',newValue:value}),transitions:()=>transitions};
}
test('restores saved theme before paint and switches without navigation',()=>{const p=page({stored:'dark'});assert.equal(p.document.documentElement.dataset.hubTheme,'dark');assert.equal(p.button['aria-checked'],'true');p.click();assert.equal(p.document.documentElement.dataset.hubTheme,'light');assert.equal(p.label.textContent,'Light');assert.deepEqual(p.saved,[['nova-portal-theme','light']]);assert.equal(p.transitions(),1);});
test('storage failure and reduced motion keep toggle usable',()=>{const p=page({blocked:true,reduced:true});p.click();assert.equal(p.document.documentElement.dataset.hubTheme,'dark');assert.equal(p.transitions(),0);p.click();assert.equal(p.document.documentElement.dataset.hubTheme,'light');});
test('cross-tab theme changes update the switch without writing storage again',()=>{const p=page();p.storage('dark');assert.equal(p.button['aria-checked'],'true');assert.equal(p.saved.length,0);p.storage(null);assert.equal(p.label.textContent,'Light');});
test('unsupported transitions still switch and persist',()=>{const p=page({transition:false,stored:'invalid'});p.click();assert.equal(p.document.documentElement.dataset.hubTheme,'dark');assert.equal(p.saved.length,1);});

test('roster coupon values and recruitment actions keep contrast in both themes',async()=>{
 const coupons=await fs.readFile(new URL('../coupons-dashboard.css',import.meta.url),'utf8');
 const recruitment=await fs.readFile(new URL('../recruitment-waitlist.css',import.meta.url),'utf8');
 const block=(source,selector)=>source.slice(source.indexOf(selector)+selector.length).match(/^\s*\{([^}]+)\}/)[1];
 const coupon=block(coupons,'body.hub-page #directory-results .member-list-table .member-coupons-cell');
 const action=block(recruitment,'body.hub-page #recruitment-waitlist .rw-button.rw-primary');
 const hover=block(recruitment,'body.hub-page #recruitment-waitlist .rw-button.rw-primary:hover');
 for(const mode of ['light','dark']){
  const paletteBlock=css.match(new RegExp('html\\[data-hub-theme="'+mode+'"\\]\\s*\\{([^}]+)'))[1];
  const values=Object.fromEntries([...paletteBlock.matchAll(/(--portal-[\w-]+):\s*(#[\da-f]{6})[;\s]/gi)].map(m=>[m[1],m[2]]));
  const value=(rule,property)=>{const raw=rule.match(new RegExp('(?:^|;)\\s*'+property+':([^;]+)'))[1].trim();const variable=raw.match(/^var\((--[\w-]+),\s*(#[\da-f]+)\)$/i);return variable?values[variable[1]]||variable[2]:raw;};
  assert.ok(contrast(value(coupon,'color'),values['--portal-surface'])>=4.5,mode+': roster cell outside coupons section');
  for(const state of [action,hover])assert.ok(contrast(value(action,'color'),value(state,'background'))>=4.5,mode+': recruitment action and hover');
 }
});

import {mountTrainBans} from '../train-bans.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
class Element{
 children=[];dataset={};attrs={};scrollTop=0;classList={toggle(){}};
 append(...nodes){this.children.push(...nodes);}
 prepend(...nodes){this.children.unshift(...nodes);}
 replaceChildren(...nodes){this.children=nodes;}
 setAttribute(key,value){this.attrs[key]=value;}
 find(cls){if(this.className===cls)return this;for(const n of this.children){const result=n.find?.(cls);if(result)return result;}}
}
test('Collapse preserves player search, scroll and full list state across redraws',t=>{
 const before=globalThis.document;
 globalThis.document={documentElement:{lang:'en'},createElement:()=>new Element(),createElementNS:()=>new Element()};
 t.after(()=>{globalThis.document=before;});
 const state={},week='2027-01-11';
 const players=Array.from({length:12},(_,i)=>({key:String(i),name:'Player '+i}));
 const data={players,rotationPenalties:[],awardBans:players.map(p=>({playerKey:p.key,start:week,end:'2027-01-20',reason:'vs-over'}))};
 const draw=(record=data)=>{const host=new Element();mountTrainBans(host,{data:record,week,state});return host;};
 let host=draw();
 const toggle=host.find('tb-disclosure'),body=host.find('tb-body'),viewport=host.find('tb-view');
 assert.equal(toggle.attrs['aria-controls'],body.id);
 assert.equal(toggle.attrs['aria-expanded'],'true');
 const search=host.find('tb-search').children[0];search.value='Play';search.oninput();
 host.find('tb-expand').onclick();viewport.scrollTop=90;
 toggle.onclick();assert.equal(body.hidden,true);assert.equal(toggle.attrs['aria-expanded'],'false');
 viewport.scrollTop=0;viewport.onscroll();
 host=draw();assert.equal(host.find('tb-body').hidden,true);
 host.find('tb-disclosure').onclick();assert.equal(host.find('tb-body').hidden,false);
 assert.equal(host.find('tb-search').children[0].value,'Play');
 assert.equal(host.find('tb-view').scrollTop,90);assert.equal(state.expanded,true);
 assert.equal(draw({...data,awardBans:[]}).find('tb-disclosure'),undefined);
 assert.equal(draw({}).find('tb-disclosure'),undefined);
 assert.equal(draw({...data,awardBans:data.awardBans.slice(0,3)}).find('tb-expand').hidden,true);
});

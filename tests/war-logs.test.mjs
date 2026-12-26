import test from 'node:test';
import assert from 'node:assert/strict';
import {targetLabel,eventSides,locationText,mountWarLogs,warRequest} from '../war-logs.mjs';
import {warLabels} from '../locales/hub/war-logs.mjs';
import {HUB_LANGUAGES} from '../hub-i18n-core.mjs';

const log={uuid:'a'.repeat(32),time:1798317190923,type:60,code:'455064',icon:'03',trans:[3,0,3,0,5,5],params:['NvSP','Pilot','TEST','River','1583|133907','1583|127904'],attackerKey:'pilot-key',defenderKey:null};
const response={allowed:true,logs:[log],hasMore:true};

test('view.alliance.log keeps direction, 1-based points and nullable profile links for base and tile',()=>{
 assert.deepEqual(eventSides(log),[['NvSP','Pilot','#1583 (903,127)','pilot-key'],['TEST','River','#1583 (906,133)',null]]);
 const tile={...log,params:['TEST','River','NvSP','Pilot','100281','1616|427504','1616|404519'],attackerKey:null,defenderKey:'pilot-key'};
 assert.deepEqual(eventSides(tile),[['TEST','River','#1616 (518,404)',null],['NvSP','Pilot','#1616 (503,427)','pilot-key']]);
 assert.equal(targetLabel(tile),'Iron Mine');assert.equal(targetLabel(log),'Base · Attacker won');assert.equal(targetLabel({...log,type:69}),undefined);
 assert.equal(locationText('1616|0'),'—');assert.equal(locationText('1616|1000'),'#1616 (999,0)');
 assert.throws(()=>warRequest({playerKey:''}));assert.throws(()=>warRequest({playerKey:null}));
});
test('all Hub languages include War labels',()=>{
 for(const language of Object.keys(HUB_LANGUAGES).filter(l=>l!=='en')){
  const labels=warLabels(language);assert.ok(labels['War logs']);assert.ok(Object.values(labels).every(Boolean));
 }
});
class Element{
 constructor(tag){this.tag=tag;this.children=[];this.isConnected=true;this.textContent='';this.value='';this.attrs={};}
 setAttribute(k,v){this.attrs[k]=v;}
 removeAttribute(k){delete this.attrs[k];}
 append(...list){this.children.push(...list);}
 prepend(...list){this.children.unshift(...list);}
 replaceChildren(...list){this.children=list;}
 reportValidity(){return true;}
 closest(){return {open:true};}
 all(){return [this,...this.children.flatMap(el=>el.all())];}
 find(text){return this.all().find(el=>el.textContent===text);}
}
test('shared ledger searches, sorts, returns, rejects stale or unauthorized rows and scopes profiles',async t=>{
 const original=globalThis.document;t.after(()=>{globalThis.document=original;});
 globalThis.document={createElement:tag=>new Element(tag)};
 const root=new Element('section'),requests=[],profiles=[];
 let respond=()=>response;
 const call=args=>{requests.push(args);return respond();};
 const view=mountWarLogs(root,{call,openPlayer:m=>profiles.push(m)});
 await view.open();
 assert.equal(requests[0].kind,'nvsp-war-logs');
 assert.ok(root.find('2026-12-26 18:33:10'));
 const links=root.all().filter(el=>el.className==='war-player');
 assert.equal(links.length,1);links[0].onclick();assert.equal(profiles[0].key,'pilot-key');
 await root.find('Next').onclick();assert.equal(requests.at(-1).offset,25);
 const [,attacker,defender,location,type]=root.all().filter(el=>el.tag==='input');
 attacker.value=' Pilot ';defender.value='TEST';location.value='1583';type.value='60';
 const sort=root.all().find(el=>el.tag==='select');sort.value='target';await sort.onchange();
 assert.deepEqual(requests.at(-1),{action:'hub-content-list',kind:'nvsp-war-logs',alliance:'NvSP',limit:25,offset:0,sort:'target',descending:true,attacker:'Pilot',defender:'TEST',location:'1583',type:60});
 let resolve;respond=()=>new Promise(r=>resolve=r);
 const pending=view.open();respond=()=>({allowed:true,logs:[],hasMore:false});
 await root.find('Reset').onclick();resolve(response);await pending;
 assert.ok(root.find('No results'));assert.equal(root.find('[NvSP] Pilot'),undefined);
 respond=()=>Promise.reject(Error('temporary'));await view.open();assert.equal(root.find('Try Again').hidden,false);
 respond=()=>response;await root.find('Try Again').onclick();assert.ok(root.find('[NvSP] Pilot'));
 view.close();assert.equal(root.find('[NvSP] Pilot'),undefined);
 const person=mountWarLogs(root,{call,playerKey:'pilot-key',openPlayer:()=>assert.fail()});
 await person.open();assert.equal(requests.at(-1).playerKey,'pilot-key');assert.ok(root.find('[NvSP] Pilot'));
 respond=()=>({...response,logs:[{...log,attackerKey:'other'}]});await person.open();assert.equal(root.find('[NvSP] Pilot'),undefined);
 respond=()=>({allowed:false});await person.open();assert.equal(root.find('Try Again').hidden,true);assert.ok(root.find('NvSP leadership access is required.'));
});

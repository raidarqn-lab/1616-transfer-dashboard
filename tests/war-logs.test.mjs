import test from 'node:test';
import assert from 'node:assert/strict';
import {describeHit,eventSides,locationText,mountWarLogs,warRequest} from '../war-logs.mjs';
import {warLabels} from '../locales/hub/war-logs.mjs';
import {HUB_LANGUAGES} from '../hub-i18n-core.mjs';

const log={uuid:'a'.repeat(32),time:1798317190923,type:60,code:'455064',icon:'03',trans:[3,0,3,0,5,5],params:['NvSP','Pilot','TEST','River','1583|133907','1583|127904'],attackerKey:'pilot-key',defenderKey:null};
const response={allowed:true,logs:[{...log,defenderOrigin:{source:'name',server:'1626',allianceName:'Example'}}],hasMore:true,opponentTags:["TEST"],total:53};

test('view.alliance.log keeps direction, 1-based points and nullable profile links for base and tile',()=>{
 assert.deepEqual(eventSides(log),[['NvSP','Pilot','#1583 (903,127)','pilot-key'],['TEST','River','#1583 (906,133)',null]]);
 const tile={...log,params:['TEST','River','NvSP','Pilot','100281','1616|427504','1616|404519'],attackerKey:null,defenderKey:'pilot-key'};
 assert.deepEqual(eventSides(tile),[['TEST','River','#1616 (518,404)',null],['NvSP','Pilot','#1616 (503,427)','pilot-key']]);
 assert.equal(describeHit({...tile,type:78}).label,'Iron Mine');
 for(const [type,kind,outcome] of [[60,'base','Victory'],[61,'base','Defeat'],[68,'base','Heavy losses'],[69,'base','Defense held'],[72,'rally','Heavy losses'],[73,'rally','Defense held'],[76,'tile','Victory'],[77,'tile','Defeat'],[78,'tile','Heavy losses'],[79,'tile','Defense held']]){
  const hit=describeHit({...tile,type});
  assert.equal(hit.kind,kind);assert.equal(hit.outcome,outcome);
 }
 assert.equal(describeHit({...log,type:101}).outcome,'Unknown result');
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
 assert.ok(root.find('18:33:10'));assert.ok(root.find('Base attack'));assert.ok(root.find('Victory'));
 assert.ok(root.find('Possible'));assert.ok(root.find('#1626'));assert.ok(root.find('Example'));
 assert.ok(root.find('Hit at #1583 (906,133)'));
 assert.ok(root.find('Outgoing'));assert.ok(!root.find('455064'));assert.ok(!root.find('Packet details'));
 function checkDetails(){
  const expand=root.all().find(el=>el.className==='war-expand');
  for(let i=0;i<2;i++){
   expand.onclick();assert.equal(expand.attrs['aria-expanded'],'true');
   assert.ok(root.find('2026-12-26 18:33:10.923'));
   assert.ok(!root.find('Packet details'));
   assert.ok(!root.all().some(el=>el.tag==='pre'||el.textContent.includes(log.code)||el.textContent.includes(log.uuid)));
   expand.onclick();assert.equal(expand.attrs['aria-expanded'],'false');
  }
 }
 checkDetails();
 const links=root.all().filter(el=>el.className==='war-player');
 assert.equal(links.length,1);links[0].onclick();assert.equal(profiles[0].key,'pilot-key');
 await root.find('Next').onclick();assert.equal(requests.at(-1).offset,25);
 const [,attacker,defender,location]=root.all().filter(el=>el.tag==='input'&&el.type==='search');
 attacker.value=' Pilot ';defender.value='TEST';location.value='1583';
 const field=key=>root.all().find(el=>el.className==='war-'+key).children[1];
 const direction=field('direction'),sort=field('sort');await root.find('Base rally').onclick();direction.value='incoming';sort.value='target';await sort.onchange();
 assert.deepEqual(requests.at(-1),{action:'hub-content-list',kind:'nvsp-war-logs',alliance:'NvSP',limit:25,offset:0,sort:'target',descending:true,attacker:'Pilot',defender:'TEST',location:'1583',hitKind:'rally',direction:'incoming'});
 let resolve;respond=()=>new Promise(r=>resolve=r);
 const pending=view.open();respond=()=>({allowed:true,logs:[],hasMore:false});
 await root.find('Reset').onclick();resolve(response);await pending;
 assert.ok(root.find('No results'));assert.equal(root.find('[NvSP] Pilot'),undefined);
 respond=()=>Promise.reject(Error('temporary'));await view.open();assert.equal(root.find('Try Again').hidden,false);
 respond=()=>response;await root.find('Try Again').onclick();assert.ok(root.find('[NvSP] Pilot'));
 view.close();assert.equal(root.find('[NvSP] Pilot'),undefined);
 const person=mountWarLogs(root,{call,playerKey:'pilot-key',openPlayer:()=>assert.fail()});
 await person.open();assert.equal(requests.at(-1).playerKey,'pilot-key');assert.ok(root.find('[NvSP] Pilot'));
 checkDetails();
 respond=()=>({...response,logs:[{...log,attackerKey:'other'}]});await person.open();assert.equal(root.find('[NvSP] Pilot'),undefined);
 respond=()=>({allowed:false});await person.open();assert.equal(root.find('Try Again').hidden,true);assert.ok(root.find('NvSP leadership access is required.'));
});

test('leadership shortcuts combine before paging, survive reopening and clear on denial',async t=>{
 const original=globalThis.document;t.after(()=>{globalThis.document=original;});
 globalThis.document={createElement:tag=>new Element(tag)};
 const root=new Element('section'),requests=[];
 let reply=()=>response;
 const view=mountWarLogs(root,{playerKey:'pilot-key',call:args=>{requests.push(args);return reply(args);}});
 const control=key=>root.all().find(el=>el.className==='war-'+key).children[1];
 const change=(key,value)=>{const el=control(key);el.value=value;return el.onchange();};
 await view.open();assert.equal(requests[0].includeOpponents,true);
 assert.ok(root.find('TEST'));await root.find('Next').onclick();
 let finish;reply=()=>new Promise(r=>finish=r);
 const pending=change('period','today');view.close();
 reply=()=>response;await view.open();assert.equal(requests.at(-1).offset,0);
 finish({allowed:false});await pending;assert.ok(root.find('TEST'));
 await root.find('Incoming tile hits').onclick();
 await change('hitKind','100281');await change('opponent','TEST');
 await root.find('Our losses').onclick();
 reply=()=>({...response,logs:[{...log,pairCount:3}]});
 await root.find('Repeat hits').onclick();
 assert.deepEqual(requests.at(-1),{action:'hub-content-list',alliance:'NvSP',kind:'nvsp-war-logs',playerKey:'pilot-key',
  sort:'time',descending:true,limit:25,offset:0,period:'today',opponent:'TEST',outcome:'negative',direction:'incoming',repeat:'pair',hitKind:'100281'});
 assert.ok(root.find('Hits by this pair'));
 const chips=root.all().find(el=>el.className==='war-criteria');
 await chips.children[0].onclick();assert.equal(requests.at(-1).opponent,undefined);
 await root.find('Rallies against us').onclick();assert.equal(requests.at(-1).hitKind,'rally');
 await root.find('Reset').onclick();
 for(const key of ['direction','period','outcome','repeat','hitKind','opponent'])assert.equal(requests.at(-1)[key],undefined);
 assert.equal(chips.children.length,0);
 reply=()=>({allowed:false});await view.open();assert.equal(root.find('TEST'),undefined);
});

import {playerOrigin} from '../war-logs.mjs';
test('Origin is independent of the map server and distinguishes evidence',()=>{
 const show=defenderOrigin=>playerOrigin({...log,defenderOrigin},true);
 assert.equal(show({source:'profile',server:1616,allianceName:'Example'}).server,'1616');
 assert.equal(show({source:'name',server:1626}).estimate,'Possible');
 assert.equal(show({source:'alliance',server:1626}).estimate,'Likely');
 assert.equal(show({source:'tag',server:1626}).estimate,'Possible');
 assert.equal(show(null).server,'');
 assert.equal(show(null).tag,'TEST');
 assert.equal(show({source:'profile',server:0}).server,'');
 assert.equal(show({source:'profile',allianceName:'Example'}).alliance,'Example');
 assert.equal(show({source:'profile',server:1616,tag:'NEW',allianceName:'New'}).alliance,'');
 assert.equal(playerOrigin({...log,params:['NvSP','Pilot','','River']},true).tag,'');
});

test('Both profile links follow directory keys when display names match across servers',async t=>{
 const original=globalThis.document;t.after(()=>{globalThis.document=original;});
 globalThis.document={createElement:tag=>new Element(tag)};
 const root=new Element('section'),opened=[],requests=[];
 const row={...log,params:['NvSP','Pilot','TEST','Pilot',...log.params.slice(-2)],
  attackerOrigin:{source:'profile',server:'1616',allianceName:'Sapphire'},
  defenderOrigin:{source:'profile',server:'1626',allianceName:'Example'},defenderKey:'second-pilot'};
 const call=args=>{requests.push(args);return {...response,logs:[row],hasMore:false,total:1};};
 const links=()=>root.all().filter(el=>el.className==='war-player');
 const openPlayer=member=>opened.push(member.key);
 await mountWarLogs(root,{call,openPlayer}).open();
 assert.ok(root.find('#1616'));assert.ok(root.find('Sapphire'));
 assert.ok(root.find('#1626'));assert.ok(root.find('Example'));
 assert.ok(root.find('Hit at #1583 (906,133)'));
 links().forEach(link=>link.onclick());
 assert.deepEqual(opened,['pilot-key','second-pilot']);
 await mountWarLogs(root,{call,openPlayer,playerKey:'second-pilot'}).open();
 assert.equal(requests.at(-1).playerKey,'second-pilot');
 assert.equal(links().length,1);
 links()[0].onclick();
 assert.equal(opened.at(-1),'pilot-key');
 row.defenderKey=null;row.defenderOrigin=null;
 await mountWarLogs(root,{call,openPlayer}).open();
 assert.ok(root.find('[TEST] Pilot'));
 assert.ok(root.find('Server unknown'));
 assert.equal(links().length,1);
 links()[0].onclick();
 assert.equal(opened.at(-1),'pilot-key');
});

import {houseKind} from '../war-logs.mjs';
test('House colour follows the player origin on each side, independent of launch and target',()=>{
 const row={...log,attackerOrigin:{server:1616,source:'profile'},defenderOrigin:{source:'profile',server:'1626'}};
 assert.equal(houseKind(row,false),'home');
 assert.equal(houseKind(row,true),'away');
 row.defenderOrigin.duel=true;
 assert.equal(houseKind(row,true),'duel');
 row.defenderOrigin.source='name';
 assert.equal(houseKind(row,true),'away');
 row.defenderOrigin.server='0';
 assert.equal(houseKind(row,true),'unknown');
 assert.equal(houseKind(log,false),'unknown');
 assert.equal(houseKind(log,true),'unknown');
});

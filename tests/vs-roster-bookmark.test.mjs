import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';
import {runOpponentRosterBookmark,opponentBookmark,opponentLookupUrl} from '../vs-roster-bookmark.mjs';
class Element {
 constructor(tag){this.tag=tag;this.children=[];this.style={};this.value='';this.attrs={};this.isConnected=true;}
 append(...nodes){this.children.push(...nodes);}replaceChildren(...nodes){this.children=nodes;}setAttribute(k,v){this.attrs[k]=v;}
 querySelectorAll(selector){const tags=selector.split(',');return this.children.flatMap(c=>[...(tags.includes(c.tag)?[c]:[]),...c.querySelectorAll(selector)]);}
 showModal(){this.open=true;}focus(){}select(){}close(){this.onclose?.();}remove(){this.isConnected=false;}
}
async function fixture({server=1605,tag='Ll0N',hits,rows,error}={}){
 const body=new Element('body'),calls=[],copies=[];const document={body,createElement:t=>new Element(t),getElementById:()=>null};
 const adapter={loadModules:async()=>[{proFetch:async path=>{calls.push(path);if(error)throw error;return {alliances:hits??[{abbr:tag,name:'The New Lions',server_id:server,memberCount:2},{abbr:'Other',server_id:server+1}]};}},{loadRoster:async(wz,abbr)=>{calls.push({wz,abbr});return rows??[{uid:'123',name:'One'},{uid:'456',name:'Two'}];}}]};
 const context={document,adapter,location:{hostname:'lwservers.com',search:new URL(opponentLookupUrl({server,tag})).search},URLSearchParams,navigator:{clipboard:{writeText:async s=>copies.push(s)}},alert:()=>{throw Error('Unexpected alert');}};
 await vm.runInNewContext('('+runOpponentRosterBookmark.toString()+')(adapter)',context);
 const dialog=body.children[0];return {dialog,calls,copies,buttons:()=>dialog.querySelectorAll('button'),text:()=>{const read=n=>[n.textContent,...n.children.map(read)].filter(Boolean).join(' ');return read(dialog);}};
}
test('one bookmark searches the linked server and confirms an alliance before fetching full membership',async()=>{
 const f=await fixture();assert.match(f.calls[0],/search\?q=Ll0N$/);assert.equal(f.calls.length,1);const choices=f.buttons().filter(b=>b.textContent.includes('Server'));assert.equal(choices.length,1);assert.match(choices[0].textContent,/Ll0N.*1605/);
 await choices[0].onclick();assert.deepEqual(f.calls[1],{wz:1605,abbr:'Ll0N'});await f.buttons().find(b=>b.textContent==='Copy Roster').onclick();const data=JSON.parse(f.copies[0]);assert.equal(data.alliance,'Ll0N');assert.equal(data.wz,1605);assert.equal(data.members.length,2);assert.equal(data.members[0].uid,'123');
 assert.equal(opponentBookmark({server:1605,tag:'Ll0N'}),opponentBookmark({server:1627,tag:'MKTP'}));
});
test('the same bookmark uses a different weekly opponent without being regenerated',async()=>{
 const f=await fixture({server:1627,tag:'MKTP'});await f.buttons().find(b=>b.textContent.includes('Server 1627')).onclick();assert.deepEqual(f.calls[1],{wz:1627,abbr:'MKTP'});
});
test('no match gives spelling guidance instead of exporting another server’s alliance',async()=>{
 const f=await fixture({hits:[{abbr:'Ll0N',server_id:1848}]});assert.match(f.text(),/No matching alliance on server 1605/);assert.equal(f.calls.length,1);assert.ok(!f.buttons().some(b=>b.textContent==='Copy Roster'));
});
test('failed sign-in explains the problem and duplicate player IDs cannot be exported',async()=>{
 const signedOut=await fixture({error:{proError:'signed-out'}});assert.match(signedOut.text(),/Sign in to LWServers/);
 const f=await fixture({rows:[{uid:123,name:'One'},{uid:123,name:'Two'}]});await f.buttons().find(b=>b.textContent.includes('Server 1605')).onclick();assert.match(f.text(),/duplicate player IDs/);assert.ok(!f.buttons().some(b=>b.textContent==='Copy Roster'));
});

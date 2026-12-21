import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as crypto from 'node:crypto';
const code=readFileSync(new URL('../backend/portal-public.ts',import.meta.url),'utf8');
const backend=vm.runInNewContext(code.slice(code.indexOf('const module_1='),code.indexOf('const module_4='))+'\nmodule_5;',{external_crypto:crypto,crypto:crypto.webcrypto});
const invoke=(input,rpc)=>backend.portalRequest(input,{email:'desk@example.test'},rpc,{});
const player={id:1,name:'Nova',status:'Pending',_rev:5,history:[],general:false};
const desk={adminEmail:'desk@example.test',role:'admin',revision:5,state:{players:{1:player}}};
test('startup, refresh and inbox do not page through contacts',async()=>{
 const calls=[];
 const rpc=async(name)=>{calls.push(name);if(name==='transfer_portal_desk_state')return desk;if(name==='transfer_portal_questions')return [];throw Error(name)};
 for(const args of [{},{sinceRevision:4}]){
 const result=await invoke({action:'live.load',deferContacts:true,...args},rpc);
 assert.equal(result.contactsDeferred,true);assert.equal(result.players.length,1);assert.equal(result.delta,undefined);
 }
 assert.equal((await invoke({action:'inbox.load'},rpc)).pings.length,0);
 assert.equal(calls.filter(x=>x==='transfer_portal_desk_state').length,3);
});
test('contact pages retain role filtering, aliases and private history redaction',async()=>{
 const p={...player,general:true,history:[{pingId:1,text:'hidden'}],rawApplication:{confirmationCode:'hidden'},applicationConfirmations:[{confirmationCode:'hidden'}]};
 const rpc=async(name,args)=>{
 assert.equal(name,'transfer_portal_contact_page');assert.equal(args.actor_email,'desk@example.test');
 return {revision:5,role:'support',records:[{key:'1',value:p,rev:4,alias:{asciiName:'Example',sourceName:p.name}},{key:'2',value:{...p,id:2,deleted:true},rev:4}],next:null}};
 const result=await invoke({action:'live.contacts',revision:5},rpc);
 assert.equal(result.players.length,1);assert.equal(result.players[0].asciiName,'Example');assert.equal(result.players[0]._rev,4);
 assert(!JSON.stringify(result).includes('hidden'));
 assert.equal((await invoke({action:'live.contacts',revision:5},async()=>({retry:true}))).retry,true);
 await assert.rejects(invoke({action:'live.contacts'},rpc),/Invalid contact revision/);
});
test('player writes use the full stored target with its original source fields',async()=>{
 const rpc=async(name,args)=>{
 if(name==='transfer_portal_desk_state'){
 assert.deepEqual(Array.from(args.extra_keys),['1']);
 return {...desk,state:{players:{1:{...player,general:true,fieldSources:{name:'original'}}}}};
 }
 if(name==='transfer_portal_receipt')return null;
 if(name==='transfer_portal_commit'){
 assert.equal(args.changes[0].value.fieldSources.name,'original');
 return {revision:6,events:args.changes};
 }
 throw Error(name)};
 const saved=await invoke({action:'live.save',transactionId:'test-frontier-desk',changes:[{kind:'players',key:'1',baseRev:5,value:{status:'Pending',general:false}}]},rpc);
 assert.equal(saved.events[0].value.general,false);
});
import {fetchContacts} from '../frontier-directory.mjs';
test('directory paging handles empty pages and cancellation without exposing partial results',async()=>{
 const calls=[],progress=[];
 const api=async(action,{cursor,revision})=>{
  assert.equal(action,'live.contacts');assert.equal(revision,5);calls.push(cursor);
  return {revision,role:'admin',players:cursor?[{id:2,general:true}]:[],next:cursor?null:'1'};
 };
 const result=await fetchContacts(api,desk,n=>progress.push(n),()=>true);
 assert.deepEqual(calls,['','1']);assert.deepEqual(progress,[0,1]);assert.equal(result.contacts.length,1);
 assert.equal(await fetchContacts(api,desk,()=>{},()=>false),null);
 assert.deepEqual(await fetchContacts(async()=>({retry:true}),desk,()=>{},()=>true),{retry:true});
 await assert.rejects(fetchContacts(async()=>({revision:6,role:'admin',players:[]}),desk,()=>{},()=>true),/directory changed/);
 await assert.rejects(fetchContacts(async()=>({revision:5,role:'admin',players:[],next:'1'}),desk,()=>{},()=>true),/Incomplete/);
});
test('legacy contact keys survive paging without coercion or duplicate IDs',async()=>{
 const read=ids=>fetchContacts(async()=>({revision:5,role:'admin',players:ids.map(id=>({id,general:true})),next:null}),desk,()=>{},()=>true);
 assert.deepEqual((await read(['21',30,'manual-example'])).contacts.map(p=>p.id),['21',30,'manual-example']);
 for(const ids of [[1,'1'],[null],[' '],[2.5]])await assert.rejects(read(ids),/Invalid contact/);
});

test('paired cursors overlap only consecutive pages and publish in key order',async()=>{
 const calls=[],progress=[];
 let pending=0,peak=0;
 const api=async(_, {cursor})=>{
  calls.push(cursor);peak=Math.max(peak,++pending);
  await new Promise(resolve=>setTimeout(resolve,cursor==='10'?15:1));
  pending--;
  return {role:'admin',revision:5,players:[{id:Number(cursor||0)+1,general:true}],
   next:new Map([['','fd2:["10", "20"]'],['10','fd2:["20", "30"]'],['20','30'],['30',null]]).get(cursor)};
 };
 const result=await fetchContacts(api,desk,n=>progress.push(n),()=>true);
 assert.deepEqual(calls,['','10','20','30']);
 assert.deepEqual(progress,[1,2,3,4]);assert.equal(peak,2);
 assert.deepEqual(result.contacts.map(p=>p.id),[1,11,21,31]);
});

test('overlapping reads fail closed on a gap, denial, retry or cancellation',async()=>{
 const page=next=>({role:'admin',revision:5,players:[],next});
 const read=(second,active=()=>true)=>fetchContacts(async(_, {cursor})=>{
  if(!cursor)return page('fd2:["10","20"]');
  if(cursor==='10')return second();
  if(cursor==='20')return page(null);
  throw Error('unexpected cursor');
 },desk,()=>{},active);
 await assert.rejects(read(()=>page('21')),/Incomplete/);
 await assert.rejects(read(()=>({...page('20'),role:'support'})),/directory changed/);
 await assert.rejects(read(()=>{throw Error('Access denied')}),/Access denied/);
 assert.deepEqual(await read(()=>({retry:true})),{retry:true});
 let open=true;
 assert.equal(await read(()=>{open=false;return page('20')},()=>open),null);
});

import {createPortalTransport} from '../supabase-transport.mjs';
test('directory cancellation stays out of the wire payload and cannot cancel a save',async()=>{
 const controller=new AbortController(),signals=[];
 const send=createPortalTransport({getIdToken:async()=>'mock',fetcher:async(_,options)=>{
  assert.deepEqual(Object.keys(JSON.parse(options.body)).sort(),['action','idToken','transferWindow']);
  signals.push(options.signal);
  return {ok:true,json:async()=>({ok:true,data:{}})};
 }});
 for(const action of ['live.contacts','live.load','live.save'])await send(action,{},controller.signal);
 controller.abort();
 assert.deepEqual(signals.map(signal=>signal.aborted),[true,true,false]);
});

test('edited aliases invalidate both the saved comparison and the search cache',()=>{
 const html=readFileSync(new URL('../live.html',import.meta.url),'utf8');
 const fragment=(start,end)=>html.slice(html.indexOf(start),html.indexOf(end));
 const context=vm.createContext({allianceTag:s=>s,nameKey:s=>s.toLowerCase(),playerNames:p=>[p.name,...p.aliases].join(' ')});
 const [track,compare,search]=vm.runInContext(
  fragment('const rosterSearchCache=', 'let lastApplicantsView=')+
  fragment('const liveTrackedPlayers=', 'function liveResetBaseline(')+
  '[liveTrackPlayer,liveComparable,rosterSearchText]',context);
 const p=track({id:123,name:'Example',aliases:['before'],_rev:4});
 const original=compare(p);
 assert.match(search(p),/before/);
 p.aliases.splice(0,1,'after');
 assert.notEqual(compare(p),original);
 assert.match(search(p),/after/);
 assert.doesNotMatch(search(p),/before/);
 assert.equal(JSON.parse(compare(p))._rev,undefined);
});

import {prepareDirectory,rankDirectory} from '../frontier-directory.mjs';
test('chunked directory order matches the existing roster including ties, accents and missing names',async()=>{
 const html=readFileSync(new URL('../live.html',import.meta.url),'utf8');
 const code=html.slice(html.indexOf('const rosterCollator='),html.indexOf('let directoryRanks='));
 const compare=vm.runInNewContext(code+"\n(a,b)=>compareRoster(a,b,[{key:'name'}])",{groupValue:p=>String(p.name||'Unknown')});
 const names=['Été','ete','山','Player 100','Unknown','Player 7','Ä','a','',null,'Player 007','🐈'];
 const players=Array.from({length:5601},(_,id)=>({id,name:names[id%names.length]}));
 const collator=new Intl.Collator(undefined,{numeric:true});
 const ranks=await rankDirectory(players,collator,()=>true);
 assert.deepEqual([...ranks.keys()],[...players].sort(compare));
 assert.equal(await rankDirectory(players,collator,()=>false),null);
 let n=0;
 await prepareDirectory(players,()=>n<64,()=>n++);
 assert.equal(n,64);
});
test('a denied page stops the pair even while its neighbour has no response',async()=>{
 const read=fetchContacts(async(_, {cursor})=>{
  if(!cursor)return {revision:5,role:'admin',players:[],next:'fd2:["10","20"]'};
  if(cursor==='10')return new Promise(()=>{});
  throw Error('Access denied');
 },desk,()=>{},()=>true);
 await assert.rejects(read,/Access denied/);
});

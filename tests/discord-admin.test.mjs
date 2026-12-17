import test from 'node:test';
import assert from 'node:assert/strict';
import {languages,roles,plan,defaults,suggestions,manualChange} from '../discord-policy.mjs';
import {welcome,interact,guild,signed} from '../supabase/functions/nova-family/intake.mjs';
import {scan,cleanup} from '../supabase/functions/nova-family/sync.mjs';
const player={name:'R a í n',alliance:'NvSP',server:'1616',rank:'R4',key:'p',version:'1'};
const person={state:'approved',player_key:'p',display:'Rain',username:'rain',roles:['Guest','Air Squad'],rename:true};
const settings={nicknames:true,sync:true,welcome:true,guest:true};
test('role stacks, transfer, demotion, manual roles and incomplete records',()=>{
 assert.deepEqual(defaults(player),['Member','Nova Sapphire','R4s','R4 Sapphire']);
 assert.deepEqual(defaults({...player,rank:'R5'}),defaults(player));
 const before=plan(person,player,settings);assert.equal(before.nick,player.name);assert.deepEqual(before.remove,['Guest']);
 for(const [alliance,team,officers] of [['WaE','WaE Alliance','R4 WaE'],['BaDa','BaDa','R4 BaDa']]){
  const stack=['Member',team,'R4s',officers];
  for(const rank of ['R4','R5']){
   assert.deepEqual(defaults({...player,alliance,rank}),stack);
   const next=plan({...person,roles:[...before.add,'Air Squad']},{...player,alliance,rank},settings);
   assert.deepEqual(next.remove,['Nova Sapphire','R4 Sapphire']);assert.deepEqual(next.add,[team,officers]);
  }
  const demote=plan({...person,roles:stack},{...player,alliance,rank:'R3'},settings);
  assert.deepEqual(demote.remove,['R4s',officers]);
  const uncertain=plan({...person,roles:stack},{...player,alliance,rank:null},settings);
  assert.deepEqual(uncertain.remove,[]);
  const forced=plan({...person,roles:stack,manual:{[officers]:'deny'}},{...player,alliance},settings);
  assert.deepEqual(forced.remove,[officers]);
 }
 const demoted=plan({...person,roles:before.add},{...player,rank:'R2'},settings);
 assert.deepEqual(demoted.remove,['R4s','R4 Sapphire']);
 const forced=plan({...person,manual:{'Air Squad':'deny',Member:'deny','Tank Squad':'grant'}},player,settings);
 assert.deepEqual(forced.remove,['Guest','Air Squad']);assert(!forced.add.includes('Member'));assert(forced.add.includes('Tank Squad'));
 assert.deepEqual(plan({...person,protected:true,manual:{Member:'grant'}},player,settings).add,[]);
 assert.deepEqual(plan(person,null,settings).remove,[]);
 const exit=plan({...person,roles:[...before.add,'Air Squad']},{key:'p',departed:true},settings);
 assert.deepEqual(exit.remove,before.add);assert.deepEqual(exit.add,['Guest']);
 assert.deepEqual(plan({...person,state:'unmatched'},null,settings).add,[]);
 assert.deepEqual(plan({...person,state:'pending',newcomer:true,roles:[]},null,settings).add,['Guest']);
 assert.equal(suggestions(person,[player,player]).length,2);
});
const app='130000000000000000',channel='130000000000000001',id='130000000000000002';
const event={guild_id:guild,application_id:app,channel_id:channel,id:'130000000000000003',member:{joined_at:'2026-12-01T12:00:00Z',user:{id,username:'rain'}}};
test('profile clues, old tags and close spellings require a manual choice',()=>{
 const p={...player,name:'Ocean Blue',aliases:['Azure']};
 for(const display of ['[WaE] Ocean Blue','OceanBlue_47','Ocean BleU','Azure']){
  const matches=suggestions({display},[p]);
  assert.equal(matches.length,1);assert(matches[0].score<2);
 }
 assert.equal(suggestions({display:'Pip 1620'},[{name:'Pip 1616'}]).length,0);
 assert.equal(suggestions({global_name:'ÓceanBlue'},[p])[0].score,2);
 assert.equal(manualChange('rename',{...person,protected:true},p,{}),null);
 assert.equal(manualChange('rename',{...person,player_key:'other'},p,{}),null);
});
test('single actions use fresh Discord and Hub state, preserve dig and never run the background worker',async()=>{
 const ids=Object.fromEntries(roles.map((name,i)=>[name,'15000000000000000'+i]));
 const catalog=roles.map(name=>({name,id:ids[name],position:2,permissions:'0'}));
 catalog.push({name:'Bots',id:app,position:10,permissions:'0'},{name:'dig',id:'150000000000000099',position:1,permissions:'0'});
 const member={...event.member,nick:'Old',roles:[catalog.at(-1).id,ids.Guest]},writes=[],outcomes=[];
 const p={...player,rank:'R2'},a={...person,id,revision:7,joined_at:member.joined_at,roles:['Guest','dig'],nickname:'Old'};
 const api=async(path,method,body)=>{
  if(method){
   writes.push([method,path,body]);
   if(method==='PATCH')member.nick=body.nick;
   if(method==='PUT')member.roles.push(path.split('/').at(-1));
   if(method==='DELETE')member.roles=member.roles.filter(r=>r!==path.split('/').at(-1));
   return;
  }
  if(path.endsWith('/roles'))return catalog;
  if(path.endsWith('/'+app))return {user:{id:app,bot:true},roles:[app]};
  if(path.endsWith('/'+id))return member;
  if(path.includes('?'))return [member];
  return {id:guild};
 };
 let allow=true;
 const rpc=async(op,value)=>{
  if(op==='scan')return {ok:true,settings,revision:2,accounts:[{...a,...value.members[0]}],players:[p]};
  if(op==='finish')outcomes.push(value.outcome);
  if(op==='authorize')return {ok:allow};
  assert.notEqual(op,'claim');return {ok:true};
 };
 const run=(command,extra={},enabled=true)=>cleanup({api,rpc,app,channel,ids,writable:true},
  {command,id,config:2,revision:7,version:'1',change:manualChange(command,a,p,settings),...extra},enabled);
 await run('rescan');assert.equal(outcomes.pop(),'done');
 await run('rename',{revision:5});await run('rename',{version:'0'});await run('rename',{},false);
 await run('rename',{change:{nick:'Forged',add:[],remove:[]}});
 await run('apply',{change:{nick:null,add:['Admin'],remove:['dig']}});
 allow=false;await run('rename');allow=true;
 assert.equal(writes.length,0);assert(outcomes.every(o=>o==='stale'));
 await run('rename');assert.equal(member.nick,p.name);assert.equal(outcomes.pop(),'done');
 await run('clear_nick');assert.equal(member.nick,null);assert.equal(outcomes.pop(),'done');
 await run('apply');assert.equal(outcomes.pop(),'done');
 assert.deepEqual(writes.map(w=>w[0]),['PATCH','PATCH','DELETE','PUT','PUT']);
 assert.deepEqual(member.roles,[catalog.at(-1).id,ids.Member,ids['Nova Sapphire']]);
});
test('language first, exact Unicode retained, localized private response throughout',async()=>{
 assert.equal(welcome(id).components[0].components[0].options.length,11);
 for(const lang of Object.keys(languages)){
  const replies=[];const config={app,channel,save:async data=>{replies.push(data);return {ok:true}}};
  const form=await (await interact({...event,type:3,data:{custom_id:'nova:language',component_type:3,values:[lang]}},config)).json();
  assert.equal(form.type,9);assert(form.data.components[0].description.length<=100);
  for(const item of form.data.components){
   assert(item.label.length<=45);
   item.component.value={ign:'  R a í n ★',server:'١٦١٦',alliance:'NvSP',game_id:''}[item.component.custom_id];
  }
  const submit={...event,type:5,data:form.data};
  const result=await (await interact(submit,config)).json();
  assert.equal(result.data.flags,64);assert.equal(replies[0].lang,lang);
  assert.equal(replies[0].id,id);assert.equal(replies[0].ign,'  R a í n ★');assert.equal(replies[0].server,'1616');
  assert.equal((await interact({...submit,guild_id:'1'},config)).status,403);
 }
});
test('reject invalid signatures and accept a Discord-signed ping',async()=>{
 const pair=await crypto.subtle.generateKey('Ed25519',true,['sign','verify']);
 const key=Buffer.from(await crypto.subtle.exportKey('raw',pair.publicKey)).toString('hex');
 const stamp=String(Math.floor(Date.now()/1000)),body=JSON.stringify({type:1,application_id:app});
 const sig=Buffer.from(await crypto.subtle.sign('Ed25519',pair.privateKey,Buffer.from(stamp+body))).toString('hex');
 const req=data=>new Request('https://test.invalid/',{method:'POST',headers:{'x-signature-ed25519':sig,'x-signature-timestamp':stamp},body:data});
 assert.equal((await signed(req(body+' '),{app,key})).status,401);
 assert.equal((await signed(req(body),{app,key})).status,200);
});
test('new welcome only, pinned role IDs, no writes in preview or on unsafe role drift',async()=>{
 const ids=Object.fromEntries(roles.map((name,i)=>[name,'15000000000000000'+i]));
 const catalog=roles.map((name,i)=>({id:ids[name],position:i+1,permissions:'0',name}));
 catalog.push({id:app,name:'Bot',permissions:'0',position:50});
 const member={...event.member,roles:[]},writes=[],account={...person,roles:[],id,joined_at:member.joined_at};
 const api=async(path,method,data)=>{
  if(method){writes.push([path,method,data]);return}
  if(path.endsWith('/roles'))return catalog;
  if(path.endsWith('/'+app))return {user:{id:app,bot:true},roles:[app]};
  if(path.endsWith('/'+id))return member;
  if(path.includes('?'))return [member,{user:{id:app,bot:true},roles:[app]}];
  return {id:guild};
 };
 const rpc=async op=>op==='scan'?{ok:true,settings,accounts:[account],players:[player]}:{ok:true};
 const deps={api,rpc,ids,app,channel,writable:true};
 await scan({...deps,writable:false});assert.equal(writes.length,0);
 await scan(deps);assert.deepEqual(writes.map(x=>x[1]),['PUT','PUT','PUT','PUT','PATCH']);
 writes.length=0;catalog[0].permissions='8';await scan(deps);assert.equal(writes.length,0);
 account.state='unmatched';account.newcomer=false;await scan(deps);assert.equal(writes.length,0);
 account.newcomer=true;await scan(deps);assert.equal(writes.length,1);assert.deepEqual(writes[0][2].allowed_mentions.users,[id]);
});
test('privileged or unreachable R4s holds the full officer stack while ordinary members remain eligible',async()=>{
 const ids=Object.fromEntries(roles.map((name,i)=>[name,'15000000000000000'+i]));
 const catalog=roles.map(name=>({name,id:ids[name],position:2,permissions:'0'}));
 const r4=catalog.find(r=>r.name==='R4s');
 catalog.push({name:'Bots',id:app,permissions:'0',position:10});
 const member={...event.member,roles:[]},account={...person,id,joined_at:member.joined_at,roles:[]};
 const p={...player,rank:'R2'},writes=[];
 let last;
 const api=async(path,method)=>{
  if(method){writes.push([method,path]);return}
  if(path.endsWith('/roles'))return catalog;
  if(path.endsWith('/'+app))return {user:{id:app,bot:true},roles:[app]};
  if(path.endsWith('/'+id))return member;
  if(path.includes('?'))return [member,{user:{id:app,bot:true},roles:[app]}];
  return {id:guild};
 };
 const rpc=async(op,value)=>{
  if(op==='scan'){last=value;return {ok:true,settings,accounts:[account],players:[p]}}
  return {ok:true};
 };
 const run=async()=>{writes.length=0;await scan({api,rpc,ids,app,channel,writable:true})};
 for(const [position,permissions] of [[3,'268435456'],[3,'4'],[20,'0']]){
  Object.assign(r4,{position,permissions});p.rank='R2';account.manual={};member.roles=[];
  await run();
  assert.equal(last.members.length,1);
  assert.equal(last.catalog.find(r=>r.name==='Bots').botCount,1);
  assert.equal(last.catalog.find(r=>r.name==='Bots').accessBot,true);
  assert.deepEqual(last.catalog.filter(r=>r.managed).map(r=>r.name),['Member','Nova Sapphire','WaE Alliance','BaDa','Guest']);
  assert.deepEqual(writes.map(([method])=>method),['PUT','PUT','PATCH']);
  p.rank='R5';await run();assert.equal(writes.length,0);
  p.rank='R2';account.manual={'R4s':'grant'};await run();assert.equal(writes.length,0);
  account.manual={};member.roles=[ids['R4 WaE']];await run();
  assert(last.members[0].protected);assert.equal(writes.length,0);
 }
 member.roles=[];
 catalog.push({name:'Admin',id:'150000000000001999',position:9,permissions:'8'});
 await run();assert.equal(writes.length,0);assert(!last.catalog.some(r=>r.managed));
 catalog.pop();r4.name='Renamed';await run();
 assert.equal(writes.length,0);assert(!last.catalog.some(r=>r.managed));
});

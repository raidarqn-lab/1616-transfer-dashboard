import test from 'node:test';
import assert from 'node:assert/strict';
import {canSaveDiscordLanguage,languages,roles,plan,defaults,suggestions,manualChange,approvedPlan} from '../discord-policy.mjs';
import {welcome,interact,guild,signed} from '../supabase/functions/nova-family/intake.mjs';
import {scan,cleanup} from '../supabase/functions/nova-family/sync.mjs';
const player={name:'R a í n',alliance:'NvSP',server:'1616',rank:'R4',key:'p',version:'1'};
const person={state:'approved',player_key:'p',display:'Rain',username:'rain',roles:['Guest','Air Squad'],rename:true};
const settings={nicknames:true,sync:true,welcome:true,guest:true};
test('Discord approval leaves the game language intact for NvSP only',()=>{
 for(const alliance of ['NvSP','Nova Sapphire','[NvSP] Nova Sapphire'])assert.equal(canSaveDiscordLanguage({...player,alliance}),false);
 assert.equal(canSaveDiscordLanguage({...player,alliance:'WaE'}),true);
 assert.equal(canSaveDiscordLanguage({...player,server:'1617'}),true);
 assert.equal(canSaveDiscordLanguage({...player,server:'1617',contactOnly:true}),false);
});
test('Quit game replaces only alliance access and keeps manual role edits until reactivated',()=>{
 const away={...person,quit_game:true,quit_guest:true,manual:{Member:'grant',Guest:'deny'},
  roles:['Leader','Member','WaE Alliance','R4 WaE','R4s','dig','Air Squad'],protected:true};
 for(const f of [plan,approvedPlan]){
  assert.deepEqual(f(away,player,settings),{add:['Guest'],remove:['Member','WaE Alliance','R4 WaE','R4s'],nick:null});
  assert.deepEqual(f({...away,quit_guest:false},player,settings),{add:[],remove:[],nick:null});
  assert.deepEqual(f({...away,roles:['Guest','dig']},null,settings),{add:[],remove:[],nick:null});
 }
});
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
 assert.equal(welcome(id).components[0].components[0].options.length,12);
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
 await scan(deps);assert.deepEqual(writes.map(x=>x[1]),['PATCH','PUT','PUT','PUT','PUT']);
 writes.length=0;catalog[0].permissions='8';await scan(deps);assert.equal(writes.length,0);
 account.state='unmatched';account.player_key=null;account.newcomer=false;await scan(deps);assert.equal(writes.length,0);
 account.newcomer=true;await scan(deps);assert.equal(writes.length,1);assert.deepEqual(writes[0][2].allowed_mentions.users,[id]);
});
test('approved-only mode isolates newcomer prompts from membership, manual overrides and guest changes',async()=>{
 const ids=Object.fromEntries(roles.map((name,i)=>[name,'15000000000000000'+i]));
 const catalog=roles.map(name=>({name,id:ids[name],position:2,permissions:'0'}));
 catalog.push({name:'Bots',id:app,permissions:'0',position:10});
 const member={...event.member,roles:[ids.Guest]},a={...person,id,joined_at:member.joined_at,roles:['Guest'],newcomer:true};
 const p={...player,rank:'R3'},writes=[],claims=[];
 const api=async(path,method)=>{
  if(method){writes.push([method,path]);return}
  if(path.endsWith('/roles'))return catalog;
  if(path.endsWith('/'+app))return {user:{id:app,bot:true},roles:[app]};
  if(path.endsWith('/'+id))return member;
  if(path.includes('?'))return [member];
  return {id:guild};
 };
 const cfg={...settings,nicknames:false};
 const rpc=async(op,value)=>{
  if(op==='scan')return {ok:true,settings:cfg,approvedOnly:true,accounts:[a],players:[p]};
  if(op==='claim')claims.push(value);
  return {ok:true};
 };
 const run=(approvedCapable=true)=>scan({api,rpc,ids,app,channel,approvedCapable});
 for(const state of ['unmatched','pending','declined','guest','left']){
  Object.assign(a,{state,manual:{Member:'grant'},player_key:null});await run();
 }
 Object.assign(a,{state:'approved',manual:{}});await run();
 Object.assign(a,{state:'unmatched',manual:{},prompted:false});
 cfg.sync=false;cfg.guest=false;cfg.welcome=false;await run();
 cfg.welcome=true;await run(false);
 a.protected=true;await run();a.protected=false;
 a.quit_game=true;await run();a.quit_game=false;
 a.prompted=true;await run();a.prompted=false;
 assert.deepEqual(writes,[]);assert.deepEqual(claims,[]);
 await run();
 assert.deepEqual(writes.splice(0),[['POST','/channels/'+channel+'/messages']]);
 assert.deepEqual(claims.splice(0).map(c=>[c.kind,c.change]),[['welcome',{channel}]]);
 a.state='approved';cfg.sync=true;
 a.player_key='p';a.protected=true;await run();a.protected=false;
 p.departed=true;await run();p.departed=false;
 p.server='1620';await run();p.server='1616';
 p.rank='R5';await run();p.rank='R3';
 cfg.sync=false;await run();cfg.sync=true;
 await run(false);
 assert.deepEqual(writes,[]);assert.deepEqual(claims,[]);
 await run();
 assert.equal(claims[0].player,'p');
 assert.deepEqual(writes,[['DELETE',guildPath(ids.Guest)],['PUT',guildPath(ids.Member)],['PUT',guildPath(ids['Nova Sapphire'])]]);
 function guildPath(role){return '/guilds/'+guild+'/members/'+id+'/roles/'+role}
});
test('direct owner changes can add/remove an unmatched role, with immutable IDs and explicit permission review',async()=>{
 const bot={name:'Bot',id:app,position:10,permissions:'268435456'};
 const role={id:'130000000000000090',name:'Moderator',permissions:'4',position:9};
 const member={...event.member,roles:[]},writes=[],outcomes=[];
 const api=async(path,method)=>{
  if(method){writes.push(method);member.roles=method==='PUT'?[role.id]:[];return}
  if(path.endsWith('/roles'))return [bot,role];
  if(path.endsWith('/'+app))return {user:{id:app,bot:true},roles:[app]};
  if(path.endsWith('/'+id))return member;
  if(path.includes('?'))return [member];
  return {id:guild};
 };
 const rpc=async(op,value)=>{
  if(op==='scan')return {ok:true,revision:1,players:[],accounts:[{state:'unmatched',revision:3,...value.members[0]}]};
  if(op==='finish')outcomes.push(value.outcome);
  return {ok:true};
 };
 const run=(extra={})=>cleanup({api,rpc,app,channel,ids:{}},{id,command:'set_role',config:1,revision:3,
  change:{roleId:role.id,name:role.name,permissions:role.permissions,grant:true,confirmed:true,...extra}},true);
 await run({confirmed:false});await run({permissions:'0'});await run({roleId:app});await run({grant:false});
 role.managed=true;await run();role.managed=false;role.position=10;await run();role.position=9;
 assert.equal(writes.length,0);assert(outcomes.every(s=>s==='stale'));
 await run();await run({grant:false});assert.deepEqual(writes,['PUT','DELETE']);assert.deepEqual(outcomes.slice(-2),['done','done']);
});
test('reachable R4s require owner approval for an exact nickname with no role changes',async()=>{
 const ids=Object.fromEntries(roles.map((name,i)=>[name,'15000000000000000'+i]));
 const catalog=roles.map(name=>({name,id:ids[name],position:2,permissions:name==='R4s'?'8864262205734855':'0'}));
 catalog.push({name:'Bots',id:app,position:10,permissions:'0'},{name:'Moderator',id:'150000000000000099',position:8,permissions:'4'});
 const member={...event.member,nick:'Old',roles:[ids.R4s,ids['R4 BaDa']]},writes=[];
 let owner_link=false,last;
 const api=async(path,method,body)=>{
  if(method){writes.push([method,body]);return}
  if(path.endsWith('/roles'))return catalog;
  if(path.endsWith('/'+app))return {user:{id:app,bot:true},roles:[app]};
  if(path.endsWith('/'+id))return member;
  if(path.includes('?'))return [member];
  return {id:guild};
 };
 const rpc=async(op,value)=>{
  if(op==='scan'){
   last=value.members[0];
   return {ok:true,approvedOnly:true,settings,accounts:[{...person,...last,owner_link,manual:{Member:'grant'}}],players:[player]};
  }
  return {ok:true};
 };
 const run=()=>scan({api,rpc,app,channel,ids,approvedCapable:true});
 await run();assert(last.protected&&last.nickname_only);assert.equal(writes.length,0);
 owner_link=true;await run();assert.deepEqual(writes,[['PATCH',{nick:player.name}]]);
 member.roles.push(catalog.at(-1).id);await run();assert.equal(last.nickname_only,false);
 member.roles.pop();catalog.find(r=>r.name==='R4s').permissions='8';await run();assert.equal(last.nickname_only,false);
 assert.equal(writes.length,1);
 member.roles=[];const former={...player,contactOnly:true,server:'1620',rank:'R2'};
 const history=async(op,data)=>op==='scan'?{ok:true,approvedOnly:true,settings,accounts:[{...person,...data.members[0],owner_link}],players:[former]}:{ok:true};
 await scan({api,rpc:history,app,channel,ids,approvedCapable:true});
 assert.deepEqual(writes[1],['PATCH',{nick:former.name}]);assert.equal(writes.length,2);
 owner_link=false;await scan({api,rpc:history,app,channel,ids,approvedCapable:true});assert.equal(writes.length,2);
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
  assert.deepEqual(last.catalog.filter(r=>r.managed).map(r=>r.name),['Member','Nova Sapphire','WaE Alliance','BaDa','WaE2','Guest']);
  assert.deepEqual(writes.map(([method])=>method),['PATCH','PUT','PUT']);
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

test('WaE2 grants membership at any rank and contributes independently of other linked players',()=>{
 const second={...player,alliance:'WaE2'};
 const approved={...person,alts:[],owner_link:true,rename:false};
 for(const rank of [null,'R1','R3','R4','R5']){
  const p={...second,rank};
  assert.deepEqual(defaults(p),['Member','WaE2']);
  assert.deepEqual(approvedPlan(approved,p,settings),{add:['Member','WaE2'],remove:['Guest'],nick:null,note:null});
 }
 assert.deepEqual(defaults({...second,server:'1620'}),[]);
 assert.deepEqual(approvedPlan({...approved,manual:{WaE2:'deny'}},second,settings).add,['Member']);
 assert.deepEqual(approvedPlan({...approved,protected:true},second,settings).add,[]);
 assert.deepEqual(approvedPlan({...approved,state:'pending'},second,settings).add,[]);
 const active={...approved,roles:['Member','WaE2','dig']};
 assert.deepEqual(approvedPlan(active,{...player,rank:'R2'},settings).remove,['WaE2']);
 assert.deepEqual(approvedPlan({...active,quit_game:true,quit_guest:true},second,settings).remove,['Member','WaE2']);
 const two={...approved,follow_links:true,alts:[{...second,key:'alt'}]};
 assert.deepEqual(approvedPlan(two,player,settings).add,['Member','Nova Sapphire','R4s','R4 Sapphire','WaE2']);
 assert.deepEqual(approvedPlan(two,second,settings).add,['Member','WaE2']);
});

import {deliverGameInfo,gameReply} from '../supabase/functions/nova-family/game-info.mjs';
import {canAskGameInfo,gameTags} from '../discord-game-info.mjs';
const replyToken='cb5bdc12-3b3b-4ffb-be72-08202c945445';
test('Game info respects unresolved accounts and the alliance role labels',()=>{
 const a={state:'unmatched',roles:['Member','Nova Sapphire','R4 Sapphire','WaE Alliance','WaE2']};
 assert.deepEqual(gameTags(a),['NvSP','WaE','WaE2']);
 assert.deepEqual(gameTags({roles:['Guest'],alliance:'[BaDa]'}),['BaDa']);
 assert(canAskGameInfo(a,()=>[]));
 for(const changed of [{quit_game:true},{player_key:'p'},{state:'pending'},{state:'guest'}])assert(!canAskGameInfo({...a,...changed},()=>[]));
 assert(!canAskGameInfo(a,()=>[player]));
});
test('Game info only delivers an approved preview to one verified Discord account',async()=>{
 const id='130000000000000042',joined_at='2026-05-01T00:00:00Z',username='midnight',room='130000000000000050';
 const a={id,joined_at,username,state:'unmatched',revision:1,nickname:null,global_name:null,role_ids:[]};
 const job={id,ok:true,revision:1,token:replyToken,message:'private preview',passport:false};
 for(const [mode,result,expected] of [['ok','sent',1],['declined','failed',1],['timeout','unknown',1],
  ['stale','closed',0],['passport','closed',0],['new match','closed',0],['quit','closed',0],['wrong room','failed',0],['canceled','closed',0]]){
  let posts=0,finished;
  const rpc=async(op,x)=>{
   if(op==='info_next')return {...job,passport:mode==='passport'};
   assert.equal(x.token,replyToken);assert.equal(x.id,id);
   if(op==='info_check')return {ok:mode!=='canceled'};
   assert.equal(op,'info_finish');finished=x.result;
  };
  const api=async(path,method,body)=>{
   if(path==='/guilds/'+guild+'/members/'+id)return {joined_at,user:{id,username:mode==='stale'?'changed':username},roles:[]};
   assert.equal(method,'POST');
   if(path==='/users/@me/channels'){
    assert.deepEqual(body,{recipient_id:id});
    return {type:1,id:room,recipients:[{id:mode==='wrong room'?room:id}]};
   }
   assert.equal(path,'/channels/'+room+'/messages');posts++;
   assert.equal(body.content,job.message);assert.deepEqual(body.allowed_mentions.parse,[]);assert(body.enforce_nonce);
   if(mode==='declined')throw {status:403};
   if(mode==='timeout')throw Error();
   return {channel_id:room,id:'130000000000000051'};
  };
  await deliverGameInfo({api,rpc},{accounts:[{...a,quit_game:mode==='quit'}],players:mode==='new match'?[{name:username}]:[]},new Map([[id,a]]));
  assert.equal(finished,result,mode);assert.equal(posts,expected,mode);
 }
});
test('Public game info endpoint is write-only and discards operations and extra fields',async()=>{
 const calls=[],rpc=async(...args)=>{calls.push(args);return {ok:calls.length===1}};
 const submit=(body,origin='https://portal.join1616.com')=>gameReply(new Request('https://fixture.invalid/game-info',
  {method:'POST',body:JSON.stringify(body),headers:{origin,'content-type':'application/json'}}),rpc);
 const msg={token:replyToken,playing:true,alliance:'BaDa',ign:'Three  Stars'};
 for(const patch of [{token:'x'},{playing:'true'},{alliance:''},{ign:'\n'},{ign:'   '},{ign:'x'.repeat(49)}])assert.equal((await submit({...msg,...patch})).status,400);
 assert.equal((await submit(msg,'https://wrong.invalid')).status,403);
 assert.equal((await submit({...msg,extra:'a'.repeat(2200)})).status,413);
 assert.equal((await submit({...msg,op:'info_next',id:'someone'})).status,200);
 assert.equal((await submit({...msg,playing:false})).status,410);
 assert.deepEqual(calls,[['info_reply',msg],['info_reply',{token:replyToken,playing:false}]]);
});

test('welcome pairing checks app, channel and overwrites without posting',async()=>{
 const {welcomeHealth}=await import('../supabase/functions/nova-family/sync.mjs');
 const endpoint='https://example.invalid/functions/v1/nova-family',key='a'.repeat(64);
 const room={guild_id:guild,type:0,permission_overwrites:[]};
 const bot={user:{id:app},roles:['bot']},catalog=[{id:guild,permissions:'1024'},{id:'bot',permissions:'2048'}];
 const application={id:app,verify_key:key,interactions_endpoint_url:endpoint};
 const reads=[];
 const check=()=>welcomeHealth(async(...args)=>{reads.push(args);return application},{room,endpoint,key},catalog,bot);
 assert.equal(await check(),'ready');
 room.permission_overwrites.push({id:guild,allow:'0',deny:'1024'},{id:'bot',allow:'1024',deny:'0'});
 assert.equal(await check(),'visibility');
 room.permission_overwrites.push({id:app,allow:'0',deny:'2048'});
 assert.equal(await check(),'permissions');
 application.interactions_endpoint_url=null;
 assert.equal(await check(),'unset');
 application.interactions_endpoint_url=endpoint+'-other';
 assert.equal(await check(),'endpoint');
 application.id='unrelated';
 assert.equal(await check(),'identity');
 for(const args of reads)assert.deepEqual(args,['/applications/@me']);
});

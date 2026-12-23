import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
try{
await db.exec(`
create role anon; create role authenticated; create role service_role;
create schema nova_evidence_private;create schema transfer_private;create schema net;
create function net.http_post(url text,body jsonb,timeout_milliseconds int) returns bigint language sql as $$select 1::bigint$$;
create table transfer_private.portal_records(key text,kind text,payload jsonb,revision bigint);
create table transfer_private.portal_control(singleton boolean,revision bigint);
insert into transfer_private.portal_control values(true,3);
create table transfer_private.portal_transactions(id text,actor text,events jsonb,revision bigint);
create table nova_evidence_private.hub_staff(email text,role text,status text,accounts_manage boolean,alliances jsonb);
insert into nova_evidence_private.hub_staff values('owner','master','active',true,'[]'),('officer','r4','active',false,'["NvSP"]'),('other','r4','active',false,'["WaE"]');
create table nova_evidence_private.admin_identities(email text,player_key text);
insert into nova_evidence_private.admin_identities values('officer','l'),('other','w');
create table nova_evidence_private.passport_discord(player_key text,username text);
create table nova_evidence_private.dig_preferences(player_key text,verified_id text);
create table nova_evidence_private.member_intake_history(player_key text,revision int,actor text,data jsonb);
insert into transfer_private.portal_records values
 ('l','players','{"name":"Sky","server":"1616","alliance":"NvSP","allianceRank":"R4"}',1),
 ('a','players','{"name":"R a í n","server":"1616","alliance":"NvSP","allianceRank":"R2","memberIntake":{"revision":4,"preferredLanguage":"en","profession":"Engineer"}}',2),
 ('w','players','{"name":"Eagle","server":"1616","alliance":"WaE","allianceRank":"R5"}',3);
create function nova_evidence_private.avr_settings(args jsonb) returns jsonb language plpgsql as $$
declare op text:=args->>'operation'; actor text:=args->>'staffEmail';
begin
 if not nova_evidence_private.avr_leader(actor) then return '{}';end if;
 return nova_evidence_private.reminder_settings(args);end $$;
`);
await db.exec(await readFile(new URL('../backend/discord-admin.sql',import.meta.url),'utf8'));
await db.exec(await readFile(new URL('../backend/discord-cleanup.sql',import.meta.url),'utf8'));
await db.exec(await readFile(new URL('../backend/discord-approved-sync.sql',import.meta.url),'utf8'));
await db.exec(await readFile(new URL('../backend/discord-r4-nicknames.sql',import.meta.url),'utf8'));
await db.exec(await readFile(new URL('../backend/discord-owner-roles.sql',import.meta.url),'utf8'));
await db.exec(await readFile(new URL('../backend/discord-all-contacts.sql',import.meta.url),'utf8'));
await db.exec(await readFile(new URL('../backend/discord-link-sync.sql',import.meta.url),'utf8'));
await db.exec(await readFile(new URL('../backend/discord-linked-photos.sql',import.meta.url),'utf8'));
await db.exec(await readFile(new URL('../supabase/migrations/20261217092759_nova_family_player_links.sql',import.meta.url),'utf8'));
await db.exec(await readFile(new URL('../supabase/migrations/20261217142217_nova_family_owner_profile_links.sql',import.meta.url),'utf8'));
await db.exec(await readFile(new URL('../supabase/migrations/20261217152117_nova_family_quit_game.sql',import.meta.url),'utf8'));
await db.exec(await readFile(new URL('../supabase/migrations/20261217195638_nova_family_quit_guest.sql',import.meta.url),'utf8'));
// Same shared-record/revision contract used by the live Desk.
await db.exec(`
alter table transfer_private.portal_records add primary key(kind,key);
create function public.transfer_portal_commit(actor text, expected bigint, tx text, changes jsonb) returns jsonb language plpgsql as $$
declare e jsonb:=changes->0;
begin
 if actor<>'owner' or e->>'kind'<>'shared' or e->>'key'<>'accountLinks' or jsonb_array_length(changes)<>1 then raise exception 'unexpected write';end if;
 update transfer_private.portal_control set revision=revision+1 where singleton and revision=expected;
 if not found then return '{"retry":true}';end if;
 insert into transfer_private.portal_records values('accountLinks','shared',e->'value',expected+1)
 on conflict(kind,key) do update set payload=excluded.payload,revision=excluded.revision;
 insert into transfer_private.portal_transactions values(tx,actor,changes,expected+1);
 return jsonb_build_object('revision',expected+1);
end $$;
create function public.nova_bounty_store(action text,args jsonb) returns jsonb language plpgsql as $$
declare result jsonb:=jsonb_build_object('key',args->>'playerKey','revision',7,
 'sharedPassport',true,'canEditPassportFields',args->>'staffEmail'='owner');
begin
 if action='profile' and args->>'profileOperation'='player-tags' then return '{}';end if;
 -- full_profile_directory_rank_v1
 if action='profile' and not args?'profileOperation' then
  result:=result||jsonb_build_object('directoryAllianceRank',(select null::text));
 end if;
 return result;
end $$;
revoke execute on function public.nova_bounty_store(text,jsonb) from public;
`);
await db.exec(await readFile(new URL('../supabase/migrations/20261217205117_nova_family_profile_alts.sql',import.meta.url),'utf8'));
await db.exec(`create function nova_evidence_private.is_current_nvsp(p jsonb) returns boolean language sql immutable as $$
 select p->>'server'='1616' and p->>'alliance'='NvSP' and p->>'deleted' is distinct from 'true' and nullif(p->>'mergedInto','') is null
$$;`);
await db.exec(await readFile(new URL('../supabase/migrations/20261217210924_nvsp_discord_squads.sql',import.meta.url),'utf8'));
await db.exec(await readFile(new URL('../supabase/migrations/20261217212657_nova_family_scan_performance.sql',import.meta.url),'utf8'));
await db.exec(await readFile(new URL('../supabase/migrations/20261217214828_nova_family_bans_and_photos.sql',import.meta.url),'utf8'));
await db.exec(await readFile(new URL('../supabase/migrations/20261217221151_nova_discord_profile_avatar.sql',import.meta.url),'utf8'));
await db.exec(await readFile(new URL('../supabase/migrations/20261218000413_nova_family_wae2_membership.sql',import.meta.url),'utf8'));
await db.exec(await readFile(new URL('../supabase/migrations/20261218013346_nova_family_game_info.sql',import.meta.url),'utf8'));
await db.exec(await readFile(new URL('../supabase/migrations/20261218014651_nova_game_info_stalled_link.sql',import.meta.url),'utf8'));
await db.exec(`
create schema realtime;
create table realtime.signals(payload jsonb,event text,topic text,private boolean);
create function realtime.send(jsonb,text,text,boolean) returns void language sql as $$
 insert into realtime.signals values($1,$2,$3,$4)
$$;
`);
await db.exec(await readFile(new URL('../supabase/migrations/20261219214254_nova_family_welcome_review.sql',import.meta.url),'utf8'));
await db.exec(await readFile(new URL('../supabase/migrations/20261220201833_nova_family_kick_member.sql',import.meta.url),'utf8'));
const run=async(sql,...params)=>(await db.query(sql,params)).rows[0].r;
const hub=(staffEmail,command='read',args={},report='discord-admin')=>run('select nova_evidence_private.avr_settings($1) r',{staffEmail,operation:'avr-policy',report,command,...args});
const popup=(who,cmd,body)=>hub(who,cmd,body,'discord-review');
const service=(op,body)=>run('select public.nova_family_service($1,$2) r',op,body);
const id='130000000000000001',joined_at='2026-01-10T00:00:00Z',m={id,joined_at,display:'Raín',username:'rain',roles:[],protected:false},
 submit={...m,interaction:'130000000000000002',lang:'vi',ign:'R a í n',alliance:'NvSP',server:'1616'};
const scan=members=>service('scan',{members,started:new Date(),catalog:[{name:'Member',managed:true}]});
assert.equal(await run("select has_function_privilege('anon','public.nova_family_service(text,jsonb)','execute') r"),false);
assert.equal((await hub('officer')).allowed,false);
assert.equal((await hub('owner')).settings.sync,false);
// Simulated owner requests. Roll the entire exercise back before link tests.
await db.exec('begin');
try{
 const second={...m,id:'130000000000000003',username:'dusk',display:'Dusk'};
 const members=[m,second];
 const game=(op,people,params={})=>hub('owner','game_info',{value:{op,people,...params}});
 const current=await scan(members);
 const people=current.accounts.map(({id,revision})=>({id,revision}));
 assert.equal(people.length,2);
 assert.equal((await hub('officer','game_info',{value:{op:'list'}})).allowed,false);
 assert.equal((await popup('owner','game_info',{value:{op:'list'}})).allowed,false);
 assert.deepEqual((await game('list')).items,{});
 assert((await game('prepare',[people[0],{...people[1],revision:-1}])).conflict);
 assert.deepEqual((await game('list')).items,{});
 const prepared=await game('prepare',people);
 const both=people.map(p=>({...p,permission:true,token:prepared.items[p.id].token}));
 const [first,other]=both;
 assert.notEqual(first.token,other.token);
 assert(prepared.items[first.id].message.includes('game-info.html#'+first.token));
 assert((await game('prepare',people)).conflict);
 const consent={confirmed:true,template:'1'};
 assert((await game('queue',both,consent)).invalid);
 await db.exec(`update nova_evidence_private.family_config set writable=true,settings=settings||'{"sync":true}'::jsonb`);
 assert((await game('queue',both)).invalid);
 assert((await game('queue',[first,{...other,permission:false}],consent)).conflict);
 assert.equal((await service('info_next',{})).ok,false);
 assert.equal((await game('queue',both,consent)).items[first.id].stage,'queued');
 assert((await game('queue',both,consent)).conflict);
 assert.equal((await game('cancel',[other])).items[other.id].stage,'closed');
 assert(!(await service('info_reply',{token:other.token,playing:false})).ok);
 await db.exec('savepoint interrupted');
 assert((await service('info_next',{})).ok);
 const stalled=both[0];
 assert((await game('cancel',[stalled])).conflict);
 await db.exec("update nova_evidence_private.family_game_info set started_at=now()-interval '3 minutes' where channel='bot'");
 assert.equal((await game('list')).items[stalled.id].stage,'unknown');
 assert(!(await service('info_next',{})).ok);
 assert.equal((await game('cancel',[stalled])).items[stalled.id].stage,'closed');
 assert(!(await service('info_finish',{...stalled,result:'sent'})).ok);
 assert(!(await service('info_reply',{token:stalled.token,playing:false})).ok);
 await db.exec('rollback to interrupted');
 const job=await service('info_next',{});
 assert.equal(job.token,first.token);
 assert.equal(job.message,prepared.items[first.id].message);
 assert(!(await service('info_next',{})).ok);
 assert((await service('info_check',first)).ok);
 assert((await service('info_finish',{...first,result:'sent'})).ok);
 assert(!(await service('info_finish',{...first,result:'failed'})).ok);
 const reply={token:first.token,playing:true,ign:'Moon  Dawn',alliance:'WaE'};
 assert(!(await service('info_reply',{...reply,ign:' '})).ok);
 assert((await service('info_reply',reply)).ok);
 assert(!(await service('info_reply',{...reply,playing:false})).ok);
 const saved=(await game('list')).items[first.id];
 assert.equal(saved.ign,reply.ign);
 assert(!saved.token&&!saved.recorded);
 assert.equal((await hub('owner')).accounts.find(a=>a.id===first.id).state,'unmatched');
 const fresh=(await game('prepare',[other])).items[other.id];
 assert.notEqual(fresh.token,other.token);
 const personal=[{...other,token:fresh.token}];
 assert.equal((await game('personal',personal)).items[other.id].channel,'personal');
 const stopped=(await game('record',personal,{playing:false})).items[other.id];
 assert(stopped.recorded&&!stopped.playing&&stopped.stage==='answered');
 console.log('Game info owner access, permission, duplicate prevention, tracking and private replies passed');
}finally{await db.exec('rollback')}

await db.exec(`update transfer_private.portal_records set payload=payload||'{"avatarUrl":"https://lastwar-cdn.akamaized.net/current.png"}'::jsonb where key='a'`);
assert.deepEqual((await hub('owner')).linkedPhotos,{});
assert.equal((await service('submit',submit)).ok,true);
assert.equal(await run('select count(*)::int r from realtime.signals'),0);
const initial=await scan([m]);
assert(!initial.accounts[0].newcomer);
assert.equal((await service('submit',submit)).ok,true);
assert.equal((await popup('other','check')).pending.length,0);
assert.equal((await popup('officer','check')).pending.length,1);
const signals=(await db.query('select * from realtime.signals')).rows;
assert.deepEqual(signals,[{payload:{},event:'check',topic:(await popup('owner','check')).topic,private:false},
 {payload:{},event:'check',topic:(await popup('officer','check')).topic,private:false}]);
assert.equal(new Set([...signals.map(s=>s.topic),(await popup('other','check')).topic]).size,3);
assert.equal((await popup('stranger','check')).topic,undefined);
const ready=await popup('officer','review',{id});
assert.equal(ready.players.length,2);
assert.equal(ready.linkedPhotos,undefined);
assert(!Object.hasOwn(ready.account,'discord_avatar'));
const review={id,revision:ready.account.revision,value:{config:1,player:'a',version:'2',saveLanguage:true,rename:true}};
const retired={id,revision:ready.account.revision,value:{quit:true}};
assert.equal((await hub('officer','quit_game',retired)).allowed,false);
assert.equal((await popup('owner','quit_game',retired)).allowed,false);
assert.equal((await hub('owner','quit_game',{...retired,value:{quit:'true'}})).invalid,true);
const marked=(await hub('owner','quit_game',retired)).accounts[0];
assert.equal(marked.quit_game,true);
assert.equal((await hub('owner','quit_game',retired)).conflict,true);
assert.equal((await popup('officer','check')).pending.length,0);
assert.equal((await popup('owner','review',{id})).conflict,true);
assert.equal((await popup('officer','approve',{...review,revision:marked.revision})).conflict,true);
assert.equal((await hub('owner','approve',{...review,revision:marked.revision})).conflict,true);
const rescanned=await scan([m]);
assert.equal(rescanned.accounts[0].quit_game,true);
const restored=await hub('owner','quit_game',{id,revision:rescanned.accounts[0].revision,value:{quit:false}});
review.revision=restored.accounts[0].revision;
assert.equal(restored.accounts[0].quit_game,false);
assert.equal((await popup('officer','check')).pending.length,1);
assert.equal((await popup('other','approve',review)).conflict,true);
assert.equal((await popup('officer','approve',{...review,value:{...review.value,player:'w',version:'3'}})).allowed,false);
assert.equal((await popup('officer','approve',{...review,value:{...review.value,overrides:{R4s:'grant'}}})).conflict,true);
assert.equal((await popup('officer','approve',review)).ok,true);
assert.equal((await hub('owner')).accounts[0].follow_rank,true);
assert.deepEqual((await hub('owner')).linkedPhotos,{a:'https://lastwar-cdn.akamaized.net/current.png'});
assert.equal((await popup('owner','approve',review)).conflict,true);
assert.equal((await service('submit',{...submit,interaction:'130000000000000003'})).locked,true);
const p=await run("select payload r from transfer_private.portal_records where key='a'");
assert.equal(p.preferredLanguage,'vi');assert.equal(p.memberIntake.preferredLanguage,'vi');
assert.equal(p.memberIntake.profession,'Engineer');assert.equal(p.memberIntake.revision,5);
assert.equal(await run('select count(*)::int r from transfer_private.portal_transactions'),1);
const current=(await hub('owner')).accounts[0];
const rename={id,revision:current.revision,value:{config:1,version:'4',change:{add:[],remove:[],nick:'R a í n'}}};
assert.equal((await hub('officer','rename',rename)).allowed,false);
assert.equal((await popup('owner','rename',rename)).allowed,false);
assert.equal((await hub('owner','rename',{...rename,revision:0})).conflict,true);
assert.equal((await hub('owner','rename',{...rename,value:{...rename.value,change:{nick:'Edited'}}})).invalid,true);
const {queued}=await hub('owner','rename',rename);
assert(queued);
assert.equal((await hub('owner','rename',rename)).inProgress,true);
assert.equal((await service('take',{cleanup:queued})).ok,false);
const cleanup=await run('select ticket r from nova_evidence_private.family_jobs');
const jobRef=await service('take',{cleanup});
assert.equal(jobRef.id,id);assert.equal(jobRef.version,'4');
assert.equal((await service('take',{cleanup})).ok,false);
assert.equal((await service('authorize',{job:queued})).ok,true);
assert.equal((await service('authorize',{job:queued})).ok,false);
await service('finish',{job:queued,outcome:'done'});
assert.equal((await hub('owner','progress',{value:{job:queued}})).outcome,'done');
assert.equal((await hub('owner')).settings.sync,false);
assert.equal(await run("select has_function_privilege('anon','nova_evidence_private.family_cleanup(jsonb)','execute') r"),false);
const edit={id,revision:current.revision,value:{config:1,manual:{Admin:'grant'}}};
assert.equal((await hub('owner','roles',edit)).invalid,true);
edit.value.manual={Member:'deny'};
assert.equal((await popup('officer','roles',edit)).allowed,false);
assert.equal((await hub('owner','roles',edit)).accounts[0].manual.Member,'deny');
// In approved-only mode the owner can enable the form without enabling
// roles. A scheduled scan, never an approval or a DM, prompts a new arrival.
await db.exec('begin');
try{
 await db.exec('update nova_evidence_private.family_config set approved_only=true');
 await db.exec('select nova_evidence_private.poll_family()');
 const takeScan=async()=>service('start',{ticket:await run('select ticket r from nova_evidence_private.family_config')});
 assert.deepEqual(await takeScan(),{ok:true,inspectWelcome:true});
 await service('scan',{members:[m],started:new Date(),catalog:[],welcomeStatus:'ready'});
 assert.equal((await hub('owner')).welcomeHealth.status,'ready');
 await db.exec('select nova_evidence_private.poll_family()');
 assert.deepEqual(await takeScan(),{ok:true,inspectWelcome:false});
 const settings={welcome:true,guest:false,sync:false,nicknames:false};
 const config=(await hub('owner','settings',{revision:1,value:settings})).revision;
 assert.equal(config,2);
 const arrival={...m,id:'130000000000000089',joined_at:new Date(Date.now()+1000).toISOString()};
 const channel='130000000000000099';
 const roster=approvedCapable=>service('scan',{members:[m,arrival],started:new Date(),catalog:[],approvedCapable});
 const account=(await roster(false)).accounts.find(a=>a.id===arrival.id);
 const job={kind:'welcome',config,id:arrival.id,revision:account.revision,change:{channel}};
 assert.equal((await service('claim',job)).ok,false);
 await roster(true);
 for(const bad of [{change:{}},{change:{channel,add:['Guest']}},{kind:'sync'},{config:1},{revision:0}]){
  assert.equal((await service('claim',{...job,...bad})).ok,false);
 }
 assert.equal((await service('claim',job)).ok,true);
 assert.equal((await service('claim',job)).ok,false);
 assert.equal((await popup('owner','check')).pending.length,0);
 const form={...submit,...arrival,interaction:'130000000000000090',alliance:'WaE2'};
 await db.exec('truncate realtime.signals');
 assert.equal((await service('submit',form)).ok,true);
 const pending=await popup('owner','check');
 assert.deepEqual((await db.query('select topic from realtime.signals')).rows,[{topic:pending.topic}]);
 assert.equal(pending.pending[0].id,arrival.id);
 assert.equal((await popup('other','check')).pending.length,0);
 assert.equal((await popup('owner','review',{id:arrival.id})).account.ign,form.ign);
 await db.exec('drop function realtime.send(jsonb,text,text,boolean)');
 assert.equal((await service('submit',{...form,interaction:'130000000000000091'})).ok,true);
 const updated=await popup('owner','check');
 assert.ok(updated.pending[0].revision>pending.pending[0].revision);
 const paused=await hub('owner','settings',{revision:config,value:{...settings,welcome:false}});
 assert.equal(paused.settings.welcome,false);
 arrival.joined_at=new Date(Date.now()+2000).toISOString();
 const rejoined=(await roster(true)).accounts.find(a=>a.id===arrival.id);
 assert.equal(rejoined.newcomer,false);
 assert.equal((await service('claim',{...job,revision:rejoined.revision,config:paused.revision})).ok,false);
}finally{await db.exec('rollback')}
const switches={welcome:true,sync:true,guest:true,nicknames:true};
const cfg=await hub('owner','settings',{revision:1,value:switches});
assert.deepEqual(cfg.settings,switches);
assert.equal((await hub('owner','settings',{revision:1,value:switches})).conflict,true);
await db.exec('update nova_evidence_private.family_config set approved_only=true');
assert.equal((await hub('owner')).approvedOnly,true);
assert.equal((await hub('owner','settings',{revision:2,value:switches})).invalid,true);
const restricted=await service('scan',{members:[m],started:new Date(),approvedCapable:true,catalog:[]});
assert.equal(restricted.approvedOnly,true);
assert.equal((await hub('owner')).writable,true);
const sync={kind:'sync',id,config:2,revision:restricted.accounts[0].revision,version:'4',player:'a',change:{add:['Nova Sapphire'],remove:[],nick:null}};
assert.equal((await service('claim',sync)).ok,true);
for(const bad of [{kind:'welcome'},{player:'w'},{version:'3'},{change:{add:['Guest'],remove:[]}},{change:{add:[],remove:['dig']}},{change:{add:[],remove:[],nick:'wrong'}}])
 assert.equal((await service('claim',{...sync,...bad})).ok,false);
await db.exec("update nova_evidence_private.family_accounts set state='unmatched',player_key=null where state='approved'");
assert.equal((await service('claim',{...sync,player:null})).ok,false);
await db.exec("update nova_evidence_private.family_accounts set state='approved',player_key='a' where state='unmatched'");
await scan([m]);
assert.equal((await service('claim',sync)).ok,false);
await db.exec('update nova_evidence_private.family_config set approved_only=false');
const newMember={...m,id:'130000000000000009',joined_at:new Date(Date.now()+60000).toISOString()};
const batch=await service('scan',{members:[m,newMember],started:new Date(),catalog:[],writable:true});
const first=batch.accounts.find(x=>x.id===newMember.id);
assert.equal(first.newcomer,true);
const job={kind:'welcome',config:2,id:first.id,revision:first.revision,change:{channel:'130000000000000099'}};
assert.equal((await service('claim',job)).ok,true);
assert.equal((await service('claim',job)).ok,false);
assert.equal((await service('claim',{...job,id:m.id,revision:batch.accounts.find(x=>x.id===id).revision})).ok,false);
await db.exec("update transfer_private.portal_records set payload=payload||'{\"alliance\":\"\"}'::jsonb where key='a'");
assert.deepEqual((await hub('owner')).departures,[]);
await db.exec("update transfer_private.portal_records set payload=payload||'{\"alliance\":\"DRoN\"}'::jsonb where key='a'");
assert.equal((await hub('owner')).departures[0].key,'a');
const repeat=await scan([{...m,joined_at:'2026-12-01T00:00:00Z'}]);
assert.equal(repeat.accounts.find(x=>x.id===id).state,'unmatched');assert.deepEqual(repeat.accounts.find(x=>x.id===id).manual,{});
const named=await scan([{...m,joined_at:'2026-12-01T00:00:00Z',nickname:'Server name',global_name:'Profile name'}]);
assert.equal(named.accounts[0].nickname,'Server name');assert.equal(named.accounts[0].global_name,'Profile name');
assert((await hub('owner','rescan',{value:{config:2}})).queued);
const expired=await run('select ticket r from nova_evidence_private.family_jobs where ticket is not null');
await db.exec("update nova_evidence_private.family_jobs set expires=now()-interval '1 minute'");
assert.equal((await service('take',{cleanup:expired})).ok,false);
await db.exec("update nova_evidence_private.family_config set approved_only=true,settings=settings||'{\"guest\":false,\"welcome\":false}'::jsonb");
const r4={...m,joined_at:'2026-12-01T00:00:00Z',protected:true,nickname_only:true,roles:['R4s']};
const officerBatch=await service('scan',{members:[r4],started:new Date(),approvedCapable:true,catalog:[]});
const linkOfficer={id,revision:officerBatch.accounts[0].revision,value:{config:2,version:'3',player:'w',rename:true}};
assert.equal((await hub('officer','approve',linkOfficer)).allowed,false);
assert.equal((await popup('owner','approve',linkOfficer)).conflict,true);
assert.equal((await hub('owner','guest',linkOfficer)).conflict,true);
const officerLink=(await hub('owner','approve',linkOfficer)).accounts.find(a=>a.id===id);
assert(officerLink.owner_link&&officerLink.protected&&officerLink.nickname_only);
const officerClaim={kind:'sync',config:2,id,revision:officerLink.revision,version:'3',player:'w',change:{add:[],remove:[],nick:'Eagle'}};
assert.equal((await service('claim',officerClaim)).ok,true);
assert.equal((await service('claim',{...officerClaim,change:{...officerClaim.change,add:['Member']}})).ok,false);
assert.equal((await service('claim',{...officerClaim,change:{...officerClaim.change,nick:'Edited'}})).ok,false);
assert.equal((await hub('owner','roles',{...linkOfficer,revision:officerLink.revision})).conflict,true);
await db.exec('update nova_evidence_private.family_accounts set owner_link=false');
assert.equal((await service('claim',officerClaim)).ok,false);
await db.exec("insert into nova_evidence_private.hub_staff values('second','master','active',true,'[]')");
assert.equal((await hub('second')).allowed,false);
const moderator={name:'Moderator',id:'193333333333333333',permissions:'4',privileged:true,ownerAssignable:true,aboveBot:false,integration:false,managed:false};
const fresh=await service('scan',{members:[{...r4,role_ids:[],reachable:true}],started:new Date(),approvedCapable:true,catalog:[moderator]});
const single={id,revision:fresh.accounts[0].revision,value:{config:2,change:{roleId:moderator.id,name:moderator.name,permissions:moderator.permissions,grant:true}}};
assert.equal((await hub('owner','set_role',single)).invalid,true);
single.value.change.confirmed=true;
await (await import('./master-hub-tools-postgres.mjs')).testMasterTools({db,hub,run,single});
assert.equal((await hub('second','set_role',single)).allowed,false);
assert.equal((await popup('officer','set_role',single)).allowed,false);
const one=(await hub('owner','set_role',single)).queued;
assert(one);
const roleTicket=await run('select ticket r from nova_evidence_private.family_jobs where id=$1',one);
assert.equal((await service('take',{cleanup:roleTicket})).command,'set_role');
assert.equal((await service('authorize',{job:one})).ok,true);
assert.equal((await service('authorize',{job:one})).ok,false);
await service('finish',{job:one,outcome:'done'});
await db.exec(`insert into transfer_private.portal_records values
 ('away','players','{"name":"New Ocean","previousGameNames":["Old Tide"],"sourceUid":"789","server":"1620","alliance":"WaE","avatarUrl":"https://lastwar-cdn.akamaized.net/away.png"}',9),
 ('deleted','players','{"name":"Old Tide","deleted":true}',10),
 ('merged','players','{"name":"Old Tide","mergedInto":"away"}',10)`);
const find={value:{query:'old tide',page:0}};
assert.equal((await hub('second','contacts',find)).allowed,false);
assert.equal((await popup('owner','contacts',find)).allowed,false);
const matches=await hub('owner','contacts',find);
assert.equal(matches.contacts.length,1);assert(matches.contacts[0].contactOnly);
assert.equal(matches.contacts[0].server,'1620');
const unlinked=await service('scan',{started:new Date(),approvedCapable:true,members:[{...r4,joined_at:'2026-12-15T15:00:00Z',
 protected:false,nickname_only:false,roles:[],role_ids:[],reachable:true}],catalog:[{...moderator,managed:true,name:'Member',privileged:false}]});
const target=unlinked.accounts.find(a=>a.id===id);
assert.equal(target.state,'unmatched');
const direct=await hub('owner','set_role',{...single,revision:target.revision,value:{config:2,change:{...single.value.change,name:'Member'}}});
assert(direct.queued);
await db.exec('update nova_evidence_private.family_jobs set expires=now()');
const external={id,revision:target.revision,value:{player:'away',version:'9',config:2,rename:true,contactOnly:true,saveLanguage:false}};
const saved=await hub('owner','approve',external);
assert.equal(saved.linkedContacts[0].key,'away');
assert.equal(saved.linkedPhotos.away,'https://lastwar-cdn.akamaized.net/away.png');
assert.equal(saved.linkedPhotos.a,undefined);
assert.equal(await run('select ticket is not null r from nova_evidence_private.family_config'),true);
assert.equal((await hub('owner','link_status',external)).outcome,'waiting');
assert.equal((await hub('second','link_status',external)).allowed,false);
await db.exec("update nova_evidence_private.family_accounts set nickname='New Ocean'");
assert.equal((await hub('owner','link_status',external)).outcome,'verified');
const externalClaim={...officerClaim,revision:saved.accounts.find(a=>a.id===id).revision,player:'away',version:'9',change:{add:[],remove:[],nick:'New Ocean'}};
assert.equal((await service('claim',externalClaim)).ok,true);
assert.equal((await service('claim',{...externalClaim,change:{add:['Member'],remove:[],nick:'New Ocean'}})).ok,false);
// Exercise the scheduled worker against the installed SQL and a fake Discord API.
const {scan:cycle}=await import('../supabase/functions/nova-family/sync.mjs');
const {roles}=await import('../discord-policy.mjs');
const {guild}=await import('../supabase/functions/nova-family/intake.mjs');
const app='150000000000000097',ids=Object.fromEntries(roles.map((name,i)=>[name,'15000000000000000'+i]));
const catalog=roles.map(name=>({name,id:ids[name],position:2,permissions:name==='R4s'?'8864262205734855':'0'}));
catalog.push({name:'Bots',id:app,permissions:'402653184',position:10});
const member={user:{id,username:'mary'},nick:'Mary 1',joined_at:'2026-12-16T15:00:00Z',roles:[ids.Member,ids['WaE Alliance']]};
const writes=[];
const api=async(path,method,body)=>{
 if(method){
  writes.push({method,path,body});
  const roleId=path.split('/').at(-1);
  if(method==='PATCH')member.nick=body.nick;
  if(method==='PUT')member.roles.push(roleId);
  if(method==='DELETE')member.roles=member.roles.filter(r=>r!==roleId);
  return;
 }
 if(path.endsWith('/roles'))return catalog;
 if(path.endsWith('/'+app))return {user:{id:app,bot:true},roles:[app]};
 if(path.endsWith('/'+id))return member;
 if(path.includes('?'))return [member];
 return {id:guild};
};
const tick=()=>cycle({api,rpc:service,ids,app,approvedCapable:true});
const getMary=async()=>(await hub('owner')).accounts.find(x=>x.id===id);
await db.exec(`update transfer_private.portal_records set payload=payload||'{"name":"Mary 1","allianceRank":"R4"}' where key='w';
 update transfer_private.portal_records set payload=payload||'{"name":"Mary 2","allianceRank":"R3"}' where key='l';`);
await tick();
// Use a transaction and a mocked Discord member to exercise the installed
// WaE2 policy without carrying its profile or role changes into other tests.
assert.equal(await run("select nova_evidence_private.family_team('[WaE2]') r"),'WaE2');
assert.equal(await run("select nova_evidence_private.family_team('[WaE]') r"),'WaE');
assert.deepEqual(await run(`select nova_evidence_private.family_quit_change('["Member","WaE2","dig"]') r`),
 {add:['Guest'],remove:['Member','WaE2'],nick:null});
const wae2Role=catalog.find(r=>r.name==='WaE2');
const originalRoles=[...member.roles];
await db.exec('begin');
try{
 await db.exec(`update transfer_private.portal_records set payload=payload||'{"alliance":"WaE2","allianceRank":"R5"}' where key='w'`);
 member.roles=[ids.Guest];
 await tick();
 const roster=(await hub('owner')).players.find(p=>p.key==='w');
 assert.equal(roster.alliance,'WaE2');
 assert.equal(roster.rank,'R5');
 assert.equal(await run("select not exists(select from jsonb_array_elements(nova_evidence_private.family_departures()) p where p->>'key'='w') r"),true);
 const approved=await hub('owner','approve',{id,revision:(await getMary()).revision,value:{config:2,version:'3',player:'w',rename:false}});
 const current=approved.accounts.find(a=>a.id===id);
 const claim={kind:'sync',id,revision:current.revision,config:2,version:'3',player:'w'};
 for(const role of ['WaE Alliance','R4s','R4 WaE','BaDa'])
  assert.equal((await service('claim',{...claim,change:{add:[role],remove:[],nick:null}})).ok,false);
 wae2Role.permissions='8';await tick();assert.equal(writes.length,0);
 wae2Role.permissions='0';await tick();
 const stack=()=>roles.filter(n=>member.roles.includes(ids[n]));
 assert.deepEqual(stack(),['Member','WaE2']);
 assert.equal(writes.length,3);
 await tick();assert.equal(writes.length,3);
 await db.exec(`update transfer_private.portal_records set payload=payload||'{"alliance":"WaE","allianceRank":"R2"}',revision=revision+1 where key='w'`);
 await tick();assert.deepEqual(stack(),['Member','WaE Alliance']);
 await db.exec(`update transfer_private.portal_records set payload=payload||'{"alliance":"WaE2","allianceRank":null}',revision=revision+1 where key='w'`);
 await tick();assert.deepEqual(stack(),['Member','WaE2']);
}finally{
 await db.exec('rollback');
 wae2Role.permissions='0';member.roles=[...originalRoles];writes.length=0;
}
const mary1=await hub('owner','approve',{id,revision:(await getMary()).revision,value:{config:2,version:'3',player:'w',rename:true}});
const addAlt={id,revision:mary1.accounts.find(x=>x.id===id).revision,value:{config:2,primary:'w',primaryVersion:'3',version:'1',player:'l'}};
assert.equal((await hub('second','add_alt',addAlt)).allowed,false);
assert.equal((await popup('owner','add_alt',addAlt)).allowed,false);
assert.equal((await hub('owner','add_alt',{...addAlt,value:{...addAlt.value,version:'8'}})).conflict,true);
assert.equal((await hub('owner','add_alt',{...addAlt,value:{...addAlt.value,player:'w'}})).duplicate,true);
const links=()=>run("select coalesce((select payload->'data' from transfer_private.portal_records where kind='shared' and key='accountLinks'),'[]') r");
const profileGroup=(key,actor='owner')=>run("select public.nova_bounty_store('profile',$1)->'linkedAccounts' r",{staffEmail:actor,playerKey:key});
await db.exec(await readFile(new URL('../supabase/migrations/20261222090800_profile_manual_alts.sql',import.meta.url),'utf8'));
await db.exec(`begin;insert into transfer_private.portal_records values
 ('x1','players','{"name":"Twin","server":1616,"memberIntake":{"planning":{"isMainAccount":true,"hasAlts":true,"alts":[{"name":"Aurora","server":"1835","playerId":"111"}],"timezone":"UTC"}}}',7),('x2','players','{"name":"Twin","server":1234}',9),
 ('x3','players','{"name":"Third","server":2111}',10)`);
const manualProfile=body=>run("select public.nova_bounty_store('profile',$1) r",{staffEmail:'owner',playerKey:'x1',...body});
const manualLink={profileOperation:'link-alt',confirmed:true,expectedRevision:7,altKey:'x2',altName:'Twin',altServer:'1234',mainKey:'x2',altRevision:0};
assert.equal((await manualProfile({})).canManageAlts,true);
assert.deepEqual((await manualProfile({})).passportAccounts,{isMainAccount:true,hasAlts:true,alts:[{name:'Aurora',server:'1835'}]});
assert.equal((await manualProfile({staffEmail:'officer'})).passportAccounts,undefined);
assert.equal((await manualProfile({staffEmail:'officer'})).canManageAlts,undefined);
assert.equal((await manualProfile({...manualLink,staffEmail:'officer'})).allowed,false);
for(const invalid of [{altServer:1616},{altName:'Old'},{expectedRevision:6},{mainKey:'x3'},{altKey:'x1'}])
 assert.equal((await manualProfile({...manualLink,...invalid})).conflict,true);
const linkedManual=await manualProfile(manualLink);
assert.equal(linkedManual.saved,true);
assert.deepEqual(linkedManual.linkedAccounts.map(p=>[p.server,p.main]),[['1234',true],['1616',false]]);
assert.deepEqual(await profileGroup('x2'),linkedManual.linkedAccounts);
assert.equal((await manualProfile(manualLink)).conflict,true);
const third={...manualLink,altKey:'x3',altName:'Third',altServer:2111};
assert.equal((await manualProfile(third)).conflict,true);
third.altRevision=linkedManual.altRevision;
assert.equal((await manualProfile({...third,mainKey:'x1'})).conflict,true);
assert.equal((await manualProfile(third)).linkedAccounts.length,3);
assert.deepEqual((await links()).map(l=>l.source),['hub-profile','hub-profile']);
await db.exec('rollback');
assert.deepEqual(await links(),[]);
await db.exec(`insert into transfer_private.portal_records values ('accountLinks','shared',
 '{"data":[{"a":"l","b":"a","type":"alt","mainId":"a"},{"a":"l","b":"w","type":"ownership","note":"retain"}]}',1)`);
assert.equal((await hub('owner','add_alt',addAlt)).profileConflict,true);
assert.equal((await getMary()).alts.length,0);
assert.equal((await links()).length,2);
await db.exec("update transfer_private.portal_records set payload=payload #- '{data,0}' where key='accountLinks'");
const linkedMary=(await hub('owner','add_alt',addAlt)).accounts.find(x=>x.id===id);
assert.equal(linkedMary.alts[0].name,'Mary 2');assert.equal(linkedMary.player_key,'w');
assert.equal((await hub('owner','add_alt',addAlt)).conflict,true);
assert.equal((await hub('owner','approve',{...addAlt,revision:linkedMary.revision})).duplicate,true);
const originalLink={a:'l',b:'w',type:'ownership',note:'retain'};
assert.deepEqual((await links())[0],originalLink);
assert.equal((await links())[1].source,'nova-family');
const maryGroup=await profileGroup('l');
assert.deepEqual(maryGroup.map(p=>[p.name,p.main]),[['Mary 1',true],['Mary 2',false]]);
assert.deepEqual(await profileGroup('w'),maryGroup);
assert.equal(await profileGroup('l','officer'),null);
assert.equal(await profileGroup('l','second'),null);
assert.equal(await profileGroup('a'),null);
assert.equal(await run("select has_function_privilege('authenticated','nova_evidence_private.family_profile_links(text,text,text,text[],text)','execute') r"),false);
assert.deepEqual(Object.keys(maryGroup[0]).sort(),['alliance','key','main','name','server']);
assert.equal(await run("select count(*)::int r from transfer_private.portal_transactions where id like 'family-alts-%'"),1);
// Replaying an approved pair does not duplicate or take over manual links.
await db.exec('begin');
try{
 const sync=(prev,main,alts,remove=null)=>run("select nova_evidence_private.family_profile_links('owner',$1,$2,$3,$4) r",prev,main,alts,remove);
 const initial=await run('select revision r from transfer_private.portal_control');
 assert(await sync('w','w',['l']));
 assert.equal(await run('select revision r from transfer_private.portal_control'),initial);
 assert(await sync('w','w',['a']));
 assert(await sync('w','l',['w','a']));
 assert.equal((await profileGroup('w'))[0].key,'l');
 assert(await sync('l','l',[],'w'));
 assert.deepEqual((await profileGroup('a')).map(p=>p.key),['l','a']);
 assert(await sync('l','w',['a']));
 assert.equal(await profileGroup('l'),null);
 assert.deepEqual((await profileGroup('a')).map(p=>p.key),['w','a']);
 await db.exec(`update transfer_private.portal_records set payload='{"data":[{"a":"l","b":"w","type":"alt","mainId":"w","note":"manual"}]}' where key='accountLinks'`);
 const manual=await links();
 assert(await sync('w','w',['l']));
 assert(await sync('w','w',[],'l'));
 assert.deepEqual(await links(),manual);
 // Someone connected a manual sibling through a generated link.
 await db.exec(`update transfer_private.portal_records set payload='{"data":[{"a":"w","b":"l","type":"alt","mainId":"w","source":"nova-family"},{"a":"l","b":"a","type":"alt","mainId":"w"}]}' where key='accountLinks'`);
 assert(await sync('w','w',[],'l'));
 assert.equal((await profileGroup('a'))[0].key,'w');
}finally{await db.exec('rollback')}
const delta={kind:'linked',id,revision:linkedMary.revision,config:2,version:'3',player:'w',alts:linkedMary.alts};
for(const name of ['Admin','Guest','R4 Sapphire','R4 BaDa','BaDa','WaE2'])
 assert.equal((await service('claim',{...delta,change:{add:[name],remove:[],nick:null}})).ok,false);
const held=()=>roles.filter(name=>member.roles.includes(ids[name]));
const officerRole=catalog.find(r=>r.name==='R4s');
officerRole.permissions='8';await tick();assert.equal(writes.length,0);
officerRole.permissions='8864262205734855';
await tick();
assert.deepEqual(held().sort(),['Member','WaE Alliance','Nova Sapphire','R4s','R4 WaE'].sort());
assert.equal(member.nick,'Mary 1');assert.equal(writes.length,3);
await tick();assert.equal(writes.length,3);
// A WaE2 alt contributes membership while the other player retains WaE leadership.
await db.exec('begin');
try{
 const oldRoles=[...member.roles];
 await db.exec(`update transfer_private.portal_records set payload=payload||'{"alliance":"WaE2","allianceRank":"R4"}',revision=revision+1 where key='l'`);
 await tick();
 assert.deepEqual(held().sort(),['Member','WaE Alliance','WaE2','R4s','R4 WaE'].sort());
 member.roles=oldRoles;writes.length=3;
}finally{await db.exec('rollback')}
// Owner approval of Guest supersedes all linked rosters, even on a current R4.
const quitMode=async(quit,guest,who='owner',config=2)=>hub(who,'quit_game',{id,revision:(await getMary()).revision,value:{quit,guest,config}});
const quitStatus=()=>hub('owner','quit_status',{id});
assert.equal((await quitMode(true,true,'second')).allowed,false);
assert.equal((await quitMode(true,true,'owner',1)).conflict,true);
assert.equal((await quitMode(true,'true')).invalid,true);
assert.equal((await quitMode(false,true)).invalid,true);
const dig='150000000000000099';
catalog.push({name:'dig',id:dig,permissions:'0',position:1});
member.roles.push(dig);await tick();
const original=await getMary();
assert.equal((await quitMode(true,true)).events[0].event,'quit_guest');
const pausedMary=await getMary();
assert.equal(pausedMary.quit_guest,true);
assert.deepEqual(pausedMary.alts,original.alts);
assert.equal((await quitStatus()).outcome,'waiting');
const retiredClaim={kind:'quit_guest',id,revision:pausedMary.revision,config:2};
const exact={add:['Guest'],remove:pausedMary.roles.filter(r=>r!=='dig'),nick:null};
for(const wrong of [{add:['Admin']},{add:['Member']},{remove:[...exact.remove,'dig']},{remove:[]},{nick:'Retired'}])
 assert.equal((await service('claim',{...retiredClaim,change:{...exact,...wrong}})).ok,false);
assert.equal((await service('claim',{...retiredClaim,revision:original.revision,change:exact})).ok,false);
assert.equal((await service('claim',{...delta,revision:pausedMary.revision,change:{add:[],remove:[],nick:'Mary 1'}})).ok,false);
officerRole.permissions='8';await tick();assert.equal(writes.length,3);
officerRole.permissions='8864262205734855';
await tick();
assert.deepEqual(member.roles.sort(),[ids.Guest,dig].sort());
assert.equal((await quitStatus()).outcome,'verified');
assert.equal(member.nick,'Mary 1');
assert.equal((await getMary()).player_key,'w');
const afterGuest=writes.length;
await tick();assert.equal(writes.length,afterGuest);
const editMember=async()=>hub('owner','set_role',{id,revision:(await getMary()).revision,
 value:{config:2,change:{roleId:ids.Member,name:'Member',permissions:'0',grant:true}}});
assert.equal((await editMember()).invalid,true);
assert.equal((await quitMode(true,false)).allowed,true);
assert.equal((await quitStatus()).outcome,'stale');
assert((await editMember()).queued);
await db.exec('update nova_evidence_private.family_jobs set expires=now()');
member.roles=[ids.Member,dig];member.nick='Manual';
await tick();await tick();
assert.equal(writes.length,afterGuest);
assert.equal((await getMary()).quit_guest,false);
assert.equal((await quitMode(false,false)).allowed,true);
await tick();
assert.deepEqual(held().sort(),['Member','WaE Alliance','Nova Sapphire','R4s','R4 WaE'].sort());
assert.equal(member.nick,'Mary 1');assert(member.roles.includes(dig));
member.roles=member.roles.filter(r=>r!==dig);
await db.exec(`update transfer_private.portal_records set payload=payload||'{"name":"Alt renamed","allianceRank":"R5"}',revision=revision+1 where key='l'`);
assert.equal((await service('claim',{...delta,revision:(await getMary()).revision,change:{add:['R4 Sapphire'],remove:[],nick:null}})).ok,false);
await tick();assert(held().includes('R4 Sapphire'));assert.equal(member.nick,'Mary 1');
await db.exec(`update transfer_private.portal_records set payload=payload-'allianceRank' where key='l'`);
await tick();assert(held().includes('R4 Sapphire'));
await db.exec(`update transfer_private.portal_records set payload=payload||'{"allianceRank":"R3"}',revision=revision+1 where key='l'`);
await tick();assert(!held().includes('R4 Sapphire'));assert(held().includes('R4s'));
const swapped=await hub('owner','approve',{id,revision:(await getMary()).revision,value:{config:2,player:'l',version:'3',swap:true,rename:true}});
assert.equal(swapped.accounts.find(x=>x.id===id).alts[0].key,'w');
assert.deepEqual((await profileGroup('w')).map(p=>[p.key,p.main]),[['l',true],['w',false]]);
await tick();assert.equal(member.nick,'Alt renamed');
await hub('owner','remove_alt',{id,revision:(await getMary()).revision,value:{config:2,primary:'l',player:'w'}});
assert.deepEqual(await links(),[originalLink]);
await tick();assert.deepEqual(held().sort(),['Member','Nova Sapphire'].sort());
assert.equal((await getMary()).alts.length,0);
await db.exec("update nova_evidence_private.family_accounts set owner_link=false,follow_rank=true");
await db.exec(`update transfer_private.portal_records set payload=payload||'{"allianceRank":"R4"}',revision=revision+1 where key='l'`);
await tick();assert(held().includes('R4 Sapphire'));assert(held().includes('R4s'));
await db.exec(`update transfer_private.portal_records set payload=payload||'{"allianceRank":"R3"}',revision=revision+1 where key='l'`);
await tick();assert(!held().includes('R4 Sapphire'));assert(!held().includes('R4s'));
await hub('owner','add_alt',{id,revision:(await getMary()).revision,value:{config:2,primary:'l',primaryVersion:'5',version:'3',player:'w'}});
assert.equal((await getMary()).alts.length,1);
await hub('owner','protect',{id,revision:(await getMary()).revision,value:{config:2}});
assert.equal((await getMary()).alts.length,0);
await db.query('insert into nova_evidence_private.dig_preferences values($1,$2)',['l',id]);
await db.exec("update nova_evidence_private.family_accounts set protected=true,nickname_only=false");
assert.equal((await hub('owner')).passportHints[0].verified,true);
const profile={id,revision:(await getMary()).revision,value:{config:2,player:'l',version:'5',profileOnly:true,rename:false,saveLanguage:false}};
assert.equal((await hub('owner','approve',{...profile,value:{...profile.value,rename:true}})).conflict,true);
const staffProfile=await hub('owner','approve',profile);
assert.equal(staffProfile.passportHints.length,0);assert.equal((await getMary()).profile_only,true);
const beforeProfile=writes.length;
const extra={id,revision:(await getMary()).revision,value:{config:2,primary:'l',primaryVersion:'5',player:'w',version:'3'}};
assert.equal((await hub('owner','add_alt',extra)).conflict,true);
extra.value.profileOnly=true;
assert.equal((await hub('second','add_alt',extra)).allowed,false);
assert.equal((await popup('owner','add_alt',extra)).allowed,false);
assert.equal((await hub('owner','add_alt',extra)).allowed,true);
assert.equal((await profileGroup('w'))[0].key,'l');
assert.equal((await getMary()).alts[0].key,'w');
const promote={id,revision:(await getMary()).revision,value:{...extra.value,rename:false,swap:true,saveLanguage:false}};
assert.equal((await hub('owner','approve',{...promote,value:{...promote.value,rename:true}})).conflict,true);
assert.equal((await hub('owner','approve',promote)).allowed,true);
assert.equal((await getMary()).player_key,'w');
assert.equal((await getMary()).profile_only,true);
assert.equal((await getMary()).rename,false);
assert.equal((await hub('owner','remove_alt',{id,revision:(await getMary()).revision,
 value:{config:2,primary:'w',player:'l',profileOnly:true}})).allowed,true);
assert.deepEqual((await getMary()).alts,[]);
member.nick='Protected';await tick();assert.equal(writes.length,beforeProfile);
assert.equal(await run('select verified_id r from nova_evidence_private.dig_preferences'),id);
const prior=await getMary();
const label=await hub('owner','quit_game',{id,revision:prior.revision,value:{quit:true}});
const inactive=label.accounts.find(x=>x.id===id);
for(const key of ['player_key','state','roles','nickname','rename','manual','profile_only','owner_link','alts'])assert.deepEqual(inactive[key],prior[key]);
assert.equal(label.events[0].event,'quit_game');
const returning={...m,joined_at:new Date().toISOString(),username:'newname'};
const rejoined=(await scan([returning])).accounts.find(x=>x.id===id);
assert.equal(rejoined.quit_game,true);assert.equal(rejoined.player_key,null);
assert.equal((await hub('owner')).passportHints.length,0);
assert.equal((await service('submit',{...submit,...returning,interaction:'130000000000000098'})).ok,true);
assert.equal((await popup('owner','check')).pending.length,0);
assert.equal((await hub('owner','quit_game',{id,revision:(await getMary()).revision,value:{quit:false}})).events[0].event,'returned');
assert.equal((await popup('owner','check')).pending.length,1);
// The same switch also works without a player link.
member.joined_at=returning.joined_at;member.roles=[ids.Member,ids.BaDa,dig];
await tick();
assert.equal((await getMary()).player_key,null);
await quitMode(true,true);
await tick();
assert.deepEqual(member.roles.sort(),[ids.Guest,dig].sort());
assert.equal((await popup('owner','check')).pending.length,0);
member.joined_at=new Date(Date.parse(returning.joined_at)+1000).toISOString();member.roles=[];
await tick();assert.deepEqual(member.roles,[ids.Guest]);
// NvSP categories use only the current roster. Even protected staff have a
// separate, tightly scoped claim. An alt contributes its own squad and job.
const categories=['Tank Squad','Air Squad','Missile Squad','Mixed Squad','Engineer','War Leader'];
const pins=Object.fromEntries(categories.map((name,i)=>[name,'15000000000000002'+i]));
const strongest=squads=>run('select nova_evidence_private.family_strongest_squad($1) r',JSON.stringify(squads));
assert.equal(await strongest([{type:'Tank',power:28},{type:'Aircraft',power:31}]),'Air Squad');
assert.equal(await strongest([{type:'Mixed',power:56},{type:'Missile',power:52}]),'Mixed Squad');
assert.equal(await strongest([{type:'Tank',power:42},{type:'Aircraft',power:42}]),null);
assert.equal(await strongest([{type:'Tank',power:0},{type:'Tank',power:'100'},null]),null);
assert.equal(await strongest([{type:'Tank',power:31},{type:'Tank',power:31}]),'Tank Squad');
assert.equal(await run("select has_function_privilege('anon','nova_evidence_private.family_nvsp_plan(nova_evidence_private.family_accounts)','execute') r"),false);
await db.query('update nova_evidence_private.family_config set nvsp_role_ids=$1',[pins]);
for(const name of categories)catalog.push({name,id:pins[name],position:1,permissions:'0',managed:false});
const updatePlayer=(key,alliance,squads,profession)=>db.query("update transfer_private.portal_records set payload=payload||$2::jsonb,revision=revision+1 where key=$1",[key,{alliance,memberIntake:{squads,profession}}]);
await updatePlayer('l','NvSP',[{type:'Missile',power:39},{type:'Mixed',power:58}],'War Leader');
await db.query("update nova_evidence_private.family_accounts set state='approved',player_key='l',profile_only=true,owner_link=true,quit_game=false,quit_guest=false where id=$1",[id]);
member.roles=[ids.Member,ids['Nova Sapphire'],pins['Air Squad'],dig];member.nick='Unchanged';
const categoriesHeld=()=>categories.filter(n=>member.roles.includes(pins[n]));
const beforeCategories=writes.length;
const noChanges=async()=>{const n=writes.length;await tick();assert.equal(writes.length,n)};
catalog.at(-1).permissions='8';await noChanges();catalog.at(-1).permissions='0';
const before=await getMary();
assert.deepEqual(before.nvsp.wanted,['Mixed Squad','War Leader']);
const claimArgs={kind:'nvsp',config:2,id,player:'l',revision:before.revision,nvspRoleIds:pins,change:before.nvsp.change};
assert.equal((await service('claim',claimArgs)).ok,false); // stale, unsafe catalog
await db.exec("update nova_evidence_private.family_config set settings=settings||'{\"sync\":false}'::jsonb");
await noChanges();
await db.exec("update nova_evidence_private.family_config set settings=settings||'{\"sync\":true}'::jsonb");
for(const change of [{add:['Leader'],remove:[],nick:null},{...before.nvsp.change,nick:'no'},{add:[],remove:['Member'],nick:null}]){
 assert.equal((await service('claim',{...claimArgs,change})).ok,false);
}
assert.equal((await service('claim',{...claimArgs,nvspRoleIds:{...pins,Engineer:ids.Member}})).ok,false);
await tick();assert.deepEqual(categoriesHeld(),['Mixed Squad','War Leader']);assert.equal(writes.length,beforeCategories+3);
assert.equal(member.nick,'Unchanged');await noChanges();
await updatePlayer('l','NvSP',[{type:'Tank',power:44}],'Engineer');
assert.equal((await service('claim',claimArgs)).ok,false);
await tick();assert.deepEqual(categoriesHeld(),['Tank Squad','Engineer']);
await updatePlayer('l','NvSP',[],null);await noChanges();
await updatePlayer('w','NvSP',[{type:'Aircraft',power:52}],'War Leader');
await db.query("insert into nova_evidence_private.family_alts(player_key,discord_id) values('w',$1)",[id]);
await tick();assert.deepEqual(categoriesHeld(),['Tank Squad','Air Squad','Engineer','War Leader']);
await updatePlayer('l','WaE',[],null);
await tick();assert.deepEqual(categoriesHeld(),['Air Squad','War Leader']);
const mode=async(who,manual)=>hub(who,'nvsp_mode',{id,revision:(await getMary()).revision,value:{manual,config:2}});
assert.equal((await mode('officer',true)).allowed,false);
assert.equal((await mode('owner',true)).allowed,true);
await updatePlayer('w','NvSP',[{type:'Missile',power:51}],'Engineer');await noChanges();
assert.equal((await mode('owner',false)).allowed,true);
await tick();assert.deepEqual(categoriesHeld(),['Missile Squad','Engineer']);
// The existing direct role workflow must pause only this member's
// categories after Discord confirms the manual change.
const manualJob=(await hub('owner','set_role',{id,revision:(await getMary()).revision,value:{config:2,
 change:{name:'Engineer',roleId:pins.Engineer,permissions:'0',grant:false,confirmed:false}}})).queued;
assert(manualJob);
const jobTicket=await run('select ticket r from nova_evidence_private.family_jobs where id=$1',manualJob);
assert.equal((await service('take',{cleanup:jobTicket})).command,'set_role');
assert.equal((await service('authorize',{job:manualJob})).ok,true);
await service('finish',{job:manualJob,outcome:'done'});
assert.equal((await getMary()).nvsp_manual,true);
member.roles=member.roles.filter(v=>v!==pins.Engineer);await noChanges();
assert.equal((await mode('owner',false)).allowed,true);
await tick();assert.deepEqual(categoriesHeld(),['Missile Squad','Engineer']);
// A wrong previously assigned role and a correct preexisting assignment
// must both be removed on departure. No grant history is needed.
member.roles.push(pins['Mixed Squad']);
await updatePlayer('w','BaDa',[],null);
await tick();assert.deepEqual(categoriesHeld(),[]);
assert.deepEqual(member.roles,[ids.Member,ids['Nova Sapphire'],dig]);
member.roles.push(pins.Engineer);await noChanges(); // unrelated, after departure
console.log('NvSP squad and profession checks passed');
// Direct owner-only bans require the current username, snowflake, revision,
// fresh hierarchy check and authorization. A nickname match has no effect.
const {cleanup:moderate,memberAvatarPath}=await import('../supabase/functions/nova-family/sync.mjs');
assert.equal(await run("select has_table_privilege('authenticated','nova_evidence_private.family_bans','select') r"),false);
const hash='c'.repeat(32),otherId='130000000000000003';
member.user.avatar=hash;member.avatar='a_'+hash;
assert.equal(memberAvatarPath(member),'guilds/'+guild+'/users/'+id+'/avatars/a_'+hash+'.png');
member.avatar=null;
assert.equal(memberAvatarPath(member),'avatars/'+id+'/'+hash+'.png');
assert.match(memberAvatarPath({user:{id,avatar:'https://example.invalid'}}),/^embed\/avatars\/[0-5]\.png$/);
const otherPerson={...member,user:{id:otherId,username:'different'},nick:'Mary 2',roles:[]};
const existing={id:'130000000000000005',username:'someone',global_name:'Mary 2'};
const bans=[{user:existing,reason:'private'}],banWrites=[];
let absent=false,unavailable=false;
const banApi=async(path,method,body)=>{
 if(path.includes('/bans?')){
  if(unavailable)throw Error('unavailable');
  return bans;
 }
 if(path.includes('/bans/')){
  banWrites.push({path,method,body});absent=true;bans.push({user:member.user});return;
 }
 if(path.includes('/members?'))return absent?[otherPerson]:[member,otherPerson];
 return api(path,method,body);
};
const deps={api:banApi,rpc:service,app,ids,approvedCapable:true};
const checkBans=()=>cycle(deps,true);
catalog.find(r=>r.id===app).permissions='402653188';
await db.query('update nova_evidence_private.family_accounts set quit_game=true where id=$1',[id]);
await checkBans();
assert.equal((await getMary()).discord_avatar,memberAvatarPath(member));
assert.equal((await hub('owner')).bans[0].players.length,0);
assert(!JSON.stringify((await hub('owner')).bans).includes('private'));
await db.query('update nova_evidence_private.family_accounts set quit_game=false where id=$1',[id]);
await checkBans();
assert.equal((await getMary()).discord_avatar,memberAvatarPath(member));
const inputBan={id,revision:(await getMary()).revision,value:{config:2,change:{id,username:'mary',confirmed:true}}};
// Run the entire kick flow with a local Discord fixture. Keep the linked
// primary and alt for the existing ban tests by rolling this section back.
await db.exec('begin');
const botRole=catalog.find(r=>r.id===app),originalPermissions=botRole.permissions;
try{
 const removals=[],target='/guilds/'+guild+'/members/'+id;
 let present=true,verify=true,latest=member;
 const kickDeps={...deps,api:async(path,method,body)=>{
  if(method){
   removals.push({path,method,body});
   if(verify)present=false;
   return;
  }
  if(path.includes('/members?'))return present?[member,otherPerson]:[otherPerson];
  if(path===target)return latest;
  return banApi(path);
 }};
 const kickScan=()=>cycle(kickDeps,true);
 const kick=async()=>hub('owner','kick',{...inputBan,revision:(await getMary()).revision});
 const takeKick=async()=>{
  const {queued}=await kick();assert(queued);
  const ticket=await run('select ticket r from nova_evidence_private.family_jobs where id=$1',queued);
  const job=await service('take',{cleanup:ticket});
  assert.equal(job.command,'kick');
  assert.equal((await service('take',{cleanup:ticket})).ok,false);
  return job;
 };
 const outcome=async job=>(await hub('owner','progress',{value:{job:job.job}})).outcome;
 assert.equal((await hub('owner')).canKick,false);
 assert.equal((await kick()).invalid,true); // Ban Members alone is insufficient.
 botRole.permissions='402653186'; // Kick Members without Ban Members.
 await kickScan();
 const snapshot=await hub('owner');
 assert.equal(snapshot.canKick,true);assert.equal(snapshot.canBan,false);
 for(const who of ['second','officer'])assert.equal((await hub(who,'kick',inputBan)).allowed,false);
 assert.equal((await popup('owner','kick',inputBan)).allowed,false);
 for(const altered of [{username:'Mary 2'},{id:otherId},{confirmed:false},{roleId:dig},{ban:true}])
  assert.equal((await hub('owner','kick',{...inputBan,value:{config:2,change:{...inputBan.value.change,...altered}}})).invalid,true);
 assert.equal((await hub('owner','kick',{...inputBan,revision:0})).conflict,true);
 await db.exec("update nova_evidence_private.family_config set last_scan=now()-interval '6 minutes'");
 assert.equal((await kick()).invalid,true);
 await kickScan();
 const revoked=await takeKick();
 botRole.permissions=originalPermissions;
 await moderate(kickDeps,revoked,true);
 assert.equal(await outcome(revoked),'stale');
 botRole.permissions='402653186';await kickScan();
 const protectedJob=await takeKick();
 member.roles.push(ids.R4s);
 await moderate(kickDeps,protectedJob,true);
 assert.equal(await outcome(protectedJob),'stale');assert.equal((await kick()).conflict,true);
 member.roles.pop();await kickScan();
 const disabled=await takeKick();
 await moderate(kickDeps,disabled,false);assert.equal(await outcome(disabled),'stale');
 // A departure/rejoin, changed roles or username between the scan and
 // individual member read invalidates the original confirmation.
 for(const changed of [{joined_at:'2027-01-01T00:00:00Z'},{roles:[]},{user:{id,username:'changed'}},{user:{...member.user,bot:true}}]){
  const job=await takeKick();latest={...member,...changed};
  await moderate(kickDeps,job,true);assert.equal(await outcome(job),'stale');
 }
 latest=member;
 const lostAccess=await takeKick();
 await db.exec("update nova_evidence_private.hub_staff set accounts_manage=false where email='owner'");
 await moderate(kickDeps,lostAccess,true);
 await db.exec("update nova_evidence_private.hub_staff set accounts_manage=true where email='owner'");
 assert.equal(await outcome(lostAccess),'stale');assert.deepEqual(removals,[]);
 verify=false;
 const uncertain=await takeKick();
 await moderate(kickDeps,uncertain,true);
 assert.equal(await outcome(uncertain),'unconfirmed');assert.equal(removals.length,1);
 assert.equal((await getMary()).player_key,'l');
 verify=true;
 const confirmed=await takeKick(),profileLinks=await links();
 await moderate(kickDeps,confirmed,true);
 assert.equal(await outcome(confirmed),'done');
 assert.deepEqual(removals,Array(2).fill({path:target,method:'DELETE',body:undefined}));
 assert.equal(await getMary(),undefined);
 const removed=await hub('owner');
 assert(removed.accounts.some(a=>a.id===otherId));
 assert(!removed.bans.some(b=>b.id===id));
 assert(removed.events.some(e=>e.subject===id&&e.event==='kick'&&e.actor==='owner'));
 assert.equal(await run('select count(*)::int r from nova_evidence_private.family_alts where discord_id=$1',id),0);
 assert.deepEqual(await links(),profileLinks);
 assert.equal((await service('authorize',{job:confirmed.job})).ok,false);
 const rejoined={...member,joined_at:new Date(Date.parse(member.joined_at)+60000).toISOString()};
 await cycle({...kickDeps,api:(path,...rest)=>path.includes('/members?')?[rejoined,otherPerson]:kickDeps.api(path,...rest)},true);
 const back=await getMary();
 assert.equal(back.state,'unmatched');assert.equal(back.player_key,null);
 assert.equal(removals.length,2);
 console.log('Discord kicks passed including permission changes, single-use authorization, verification and rejoining');
}finally{
 botRole.permissions=originalPermissions;await db.exec('rollback');
}
for(const who of ['second','officer'])assert.equal((await hub(who,'ban',inputBan)).allowed,false);
assert.equal((await popup('owner','ban',inputBan)).allowed,false);
for(const altered of [{id:otherId},{username:'wrong'},{confirmed:false},{delete_message_seconds:100}])
 assert.equal((await hub('owner','ban',{...inputBan,value:{config:2,change:{...inputBan.value.change,...altered}}})).invalid,true);
const doBan=async()=>{
 const request=await hub('owner','ban',{...inputBan,revision:(await getMary()).revision});
 assert(request.queued);
 const ticket=await run('select ticket r from nova_evidence_private.family_jobs where id=$1',request.queued);
 const job=await service('take',{cleanup:ticket});
 assert.equal((await service('take',{cleanup:ticket})).ok,false);
 return job;
};
const changed=await doBan();
member.roles.push(ids.R4s);
await moderate(deps,changed,true);
assert.equal(banWrites.length,0);
assert.equal((await hub('owner','ban',{...inputBan,revision:(await getMary()).revision})).conflict,true);
member.roles.pop();await checkBans();
const verifiedBan=await doBan();
await moderate(deps,verifiedBan,true);
assert.deepEqual(banWrites,[{path:'/guilds/'+guild+'/bans/'+id,method:'PUT',body:{delete_message_seconds:0}}]);
const bannedView=await hub('owner');
assert.equal(await run('select discord_avatar r from nova_evidence_private.family_accounts where id=$1',id),null);
assert.equal((await hub('owner','progress',{value:{job:verifiedBan.job}})).outcome,'done');
assert.equal(bannedView.accounts.some(a=>a.id===id),false);
assert.deepEqual(bannedView.bans.find(b=>b.id===id).players.map(p=>p.key).sort(),['l','w']);
assert.equal((await hub('owner','approve',{id:otherId,value:{player:'l'}})).discordBanned,true);
assert.equal((await hub('owner','add_alt',{id:otherId,value:{player:'w'}})).discordBanned,true);
const flagged=actor=>run("select public.nova_bounty_store('profile',$1)->'discordBanned' r",{staffEmail:actor,playerKey:'l'});
assert.equal(await flagged('owner'),true);assert.equal(await flagged('unknown'),null);
unavailable=true;await checkBans();assert.equal(await flagged('owner'),true);assert.equal((await hub('owner')).canBan,false);
unavailable=false;bans.pop();await checkBans();assert.equal(await flagged('owner'),null);
console.log('Discord ban safety, profile markers and member avatars passed');
console.log('Discord PostgreSQL checks passed including R4s, alts, automatic Guest, manual roles, reactivation and rejoining');
}finally{await db.close()}

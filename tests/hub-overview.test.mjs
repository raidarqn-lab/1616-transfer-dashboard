import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sampleAccess,sampleRead,sampleNow} from './fixtures/hub-overview.mjs';
import {catalogue,activeChatReport,starterLayout,layoutFor,overviewReader,recentScores,serverInstant,trainWeek,discordQueue,stormSchedule,nextStorm,bansFor} from '../hub-overview-data.mjs';
import {vsRows} from '../hub-overview-scores.mjs';
import {newBattle} from '../battle-core.mjs';
const week='2026-12-14',today='2026-12-17',now=Date.parse(sampleNow);
const reader=(props={})=>overviewReader({call:sampleRead,access:sampleAccess,now,force:true,...props});
const planner=()=>sampleRead({kind:'nvsp-draft'});
const train=()=>sampleRead({action:'train-load',week});
test('Each stored layout is rechecked against current permissions and valid widths',()=>{
 const c=catalogue({...sampleAccess,role:'r4'});
 assert.deepEqual(layoutFor(JSON.stringify([{id:'discord'},{id:'conduct'},{id:'vs',size:99},{id:'vs'},{id:'trains',size:3},{id:'unknown'}]),c),
  [{id:'shields',size:3},{id:'vs',size:1},{id:'trains',size:3}]);
 assert.deepEqual(c.defaults[0],{id:'shields',size:3});
 const custom=[{id:'vs',size:2}];
 assert.deepEqual(layoutFor(JSON.stringify({version:2,widgets:custom}),c),custom);
 assert.ok(!catalogue({role:'member',alliances:['NvSP']}).available.includes('shields'));
 assert.ok(catalogue({role:'alliance_admin',alliances:['NvSP']}).available.includes('shields'));
 assert.deepEqual(layoutFor('invalid',c),c.defaults);
 assert.deepEqual(layoutFor('[]',c),c.defaults);
 assert.equal(catalogue(sampleAccess,true).available.length,19);
 assert.ok(!starterLayout('lead',c).some(item=>['discord','conduct','penalties'].includes(item.id)));
 assert.deepEqual(starterLayout('trains',c)[0],{id:'week',size:2});
 assert.deepEqual(catalogue({role:'r4',alliances:['WaE']},true).available,['events']);
});
test('Unpinned private reports cannot start a read without access',async()=>{
 let count=0;
 const r=reader({access:{role:'r4',alliances:['NvSP']},canReview:()=>false,call:()=>{count++;}});
 for(const id of ['penalties','conduct','discord','shields','unknown'])await assert.rejects(r.get(id));
 assert.equal(count,0);
});
test('All pending requests precede recent unmatched users. Ignore linked, quit and old unmatched accounts',()=>{
 const accounts=['pending','unmatched','approved','unmatched','pending','unmatched'].map((state,i)=>({state,id:i,joined_at:i<2?'2026-12-05':sampleNow,quit_game:i===5}));
 const result=discordQueue({allowed:true,accounts},now);
 assert.deepEqual(result.rows.map(a=>a.id),[4,0,3]);
 assert.equal(result.pending,2);
 assert.throws(()=>discordQueue({allowed:false,accounts},now));
});
test('Published train times respect swaps, gifts and the fixed server clock',()=>{
 const data=train(),rows=data.published.rows;
 Object.assign(rows[0],{departureIndex:3,giftPlayerKey:'m4'});rows[3].departureIndex=0;
 const trips=trainWeek(data,week).trips;
 assert.equal(trips[0].name,'Kestrel');
 assert.equal(trips[3].name,'Lemon Drop');
 assert.equal(trips[3].at,Date.parse('2026-12-16T08:00Z'));
 rows[3].departureIndex=1;assert.throws(()=>trainWeek(data,week));
 delete data.published;data.draft={rows};assert.deepEqual(trainWeek(data,week),{trips:[],draft:true});
});
test('Next trains uses the posted timetable at reset and six, independently of score Monday',async()=>{
 for(const [instant,expected] of [
  ['21T01:59','21T02:00'],['21T02:00','21T08:00'],['21T07:59','21T08:00'],
  ['21T08:00','22T02:00'],['22T01:59','22T02:00'],['22T02:00','22T08:00'],
  ['22T08:00','23T02:00']
 ]){
  const r=reader({now:Date.parse('2026-12-'+instant+'Z')});
  const first=(await r.get('trains')).trips[0];
  if(instant==='21T02:00')assert.equal(first.name,'Sol');
  if(instant==='22T02:00')assert.equal(first.name,'River Song');
  assert.equal(first.at,Date.parse('2026-12-'+expected+'Z'),instant);
  assert.equal(r.week,instant==='21T01:59'?week:'2026-12-21');
 }
});
test('Sunday after the second train rolls to the next published week without changing this week’s board',async()=>{
 const calls=[],r=reader({now:serverInstant('2026-12-21','06:00'),call:b=>{calls.push(b.week);return sampleRead(b);}});
 const [next,board]=await Promise.all([r.get('trains'),r.get('week')]);
 assert.deepEqual(calls,[week,'2026-12-21']);
 assert.equal(next.trips[0].date,'2026-12-21');
 assert.equal(board.trips[0].date,week);
 assert.equal(reader({now:Date.parse('2026-12-21T01:59Z')}).week,week);
});
test('One read powers each pair of planners. Current seat bans use the event mode and event date',async()=>{
 const kinds=[],r=reader({call:b=>{kinds.push(b.kind);return sampleRead(b);}});
 const [cs,ds]=await Promise.all([r.get('canyon'),r.get('desert'),r.get('bans')]);
 assert.deepEqual(kinds,['nvsp-draft','passport-lineup']);
 assert.equal(cs.storm.published,true);assert.equal(ds.storm.published,false);
 assert.equal(cs.storm.blocked.length,0);assert.equal(ds.storm.blocked.length,2);
 assert.equal(nextStorm(stormSchedule(planner()),'canyon',serverInstant(today,'12:00')).next.team,'B');
 assert.equal(nextStorm(stormSchedule(planner()),'canyon',serverInstant(today,'20:00')),null);
});
test('Ban end is exclusive and conflicts are never double-counted',()=>{
 const p=planner();p.players['8'].inAlliance=false;
 assert.equal(bansFor(stormSchedule(p),'2026-12-24').length,1);
 assert.equal(bansFor(stormSchedule(p),'2026-12-25').length,0);
 p.events.duplicate=p.events.old;
 assert.equal(stormSchedule(p).conflicts,2);
 assert.equal(bansFor(stormSchedule(p),today).length,0);
});
test('Only repeated seated withdrawals escalate, with scheduled events consuming the ban in scope',()=>{
 const make=(mode,date)=>newBattle(date,mode,date,{A:'12:00'});
 const events=[make('canyon','2026-12-01'),make('desert','2026-12-02'),make('canyon','2026-12-05'),make('desert','2026-12-06'),make('desert','2026-12-07')];
 for(const event of events.slice(0,2)){
  event.status='done';event.teams.A.sub.push('a');event.absences={a:{kind:'withdrew'},b:{kind:'withdrew'}};
 }
 const s={events,players:{a:{name:'A'},b:{name:'B'}},rules:{banScope:1,banUnit:1,banEvents:2}};
 assert.equal(bansFor(s,'2026-12-02').length,0);
 assert.deepEqual(bansFor(s,'2026-12-06').map(b=>[b.id,b.left]),[['a',2]]);
 assert.equal(bansFor(s,'2026-12-07')[0].left,1);
 assert.equal(bansFor(s,'2026-12-08').length,0);
 s.rules.warnEscalate=0;assert.equal(bansFor(s,'2026-12-06').length,0);
});
test('VS separates absent readings, zero, join-day exemptions, low days and weekly finals',()=>{
 const profile=(values,weeklyTotal,scoreService)=>({key:'a',scoreService,daily:{vs:{days:values,weeklyTotal}}});
 const tuesday='2026-12-15';
 const check=p=>vsRows([p],week,tuesday,'hold')[0];
 assert.equal(check(profile({[week]:0})).status,'missing');
 assert.equal(check(profile({[week]:0,[tuesday]:0})).status,'below');
 assert.equal(check(profile({[tuesday]:0},undefined,[{start:tuesday}])).status,'excused');
 assert.equal(check(profile({[week]:7200000,[tuesday]:7200000,[today]:9100000})).status,'met');
 const uneven=check(profile({[week]:15000000,[tuesday]:0}));
 assert.equal(uneven.status,'above');assert.deepEqual(uneven.below,[tuesday]);
 const final=profile({},43200000);
 assert.equal(check(final).status,'missing');
 assert.equal(vsRows([final],week,'2026-12-19','win')[0].status,'met');
});
test('Protected days do not count toward Save or Conserve delays',()=>{
 const week='2026-12-21',today='2026-12-22';
 for(const [mode,max] of [['hold',15e6],['conserve',30e6]]){
  const days={[week]:max+1,[today]:max};
  const check=(strategy,...entries)=>vsRows([{key:'test',daily:{vs:{days}}}],week,today,strategy,entries)[0];
  assert.equal(check(mode).flagged,false);
  days[today]++;
  assert.equal(check(mode).flagged,true);
  assert.equal(check('win').flagged,false);
  const row=check(mode,{playerKey:'test',date:week,protected:true});
  assert.deepEqual(row.protectedDays,[week]);assert.equal(row.flagged,false);assert.equal(row.total,2*(max+1));
 }
});
test('VS final overrides, incomplete days, donation totals and paging retain their distinct meanings',async()=>{
 let active=0,max=0;
 const calls=[],r=reader({call:async b=>{calls.push(b);max=Math.max(max,++active);await new Promise(resolve=>setTimeout(resolve,2));active--;return sampleRead(b);}});
 const [vs,targets,donations]=await Promise.all(['vs','targets','donations'].map(id=>r.get(id)));
 assert.ok(max<=4);assert.equal(calls.filter(b=>b.duelView).length,2);
 assert.equal(targets.rows.length,46);assert.equal(donations.rows.length,46);
 assert.deepEqual([vs.wins,vs.losses],[2,1]);assert.equal(vs.own.days[0].total,762312000);
 assert.equal(vs.results[3].final,false);
 assert.deepEqual(donations.rows.slice(2,5).map(r=>r.status),['missing','met','below']);
});
test('Failed reads can retry, and a closed dashboard cannot start further calls',async()=>{
 let count=0;
 const r=reader({call:b=>++count===1?{error:'offline'}:sampleRead(b)});
 await assert.rejects(r.get('meteorite'));
 assert.equal((await r.get('meteorite')).rows.length,2);
 r.close();await assert.rejects(r.get('week'));assert.equal(count,2);
});

import {readFileSync} from 'node:fs';
test('Hub and embedded planner never allow direct game service requests',()=>{
 for(const page of ['alliance-hub.html','vendor/nvsp/index.html']){
  const html=readFileSync(new URL('../'+page,import.meta.url),'utf8');
  const policy=html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1];
  assert.ok(policy&&html.indexOf(policy)<html.indexOf('<script'));
  for(const type of ['connect-src','img-src']){
   const rule=policy.split(';').map(r=>r.trim()).find(r=>r.startsWith(type+' '));
   assert.ok(rule);
   const origins=rule.split(/\s+/).slice(1);
   const realtime='wss://dycbjythqwumyzseskfh.supabase.co/realtime/v1/websocket';
   assert.deepEqual(origins.filter(v=>v.startsWith('wss:')),page==='alliance-hub.html'&&type==='connect-src'?[realtime]:[]);
   assert.ok(origins.every(v=>v===realtime||["'self'",'data:','blob:'].includes(v)||/^https:\/\/[^*]+/.test(v)));
   assert.doesNotMatch(rule,/lastwar|akamaized|lwservers|wsrv\.nl/i);
  }
 }
});

test('quick returns reuse validated scores and recheck private reports, force and edits invalidate',async()=>{
 let time=0;
 const recent=recentScores(()=>time),calls=[];
 const open=force=>reader({recent,force,call:body=>{calls.push(body);return sampleRead(body);}});
 async function visit(force=false){
  const session=open(force);
  await Promise.all(['vs','meteorite','absences'].map(id=>session.get(id)));
  session.close();
 }
 await visit();await visit();
 const count=()=>calls.filter(b=>b.operation==='meteorite').length;
 assert.equal(count(),1);
 assert.equal(calls.filter(b=>b.kind==='vs-opponents').length,1);
 assert.equal(calls.filter(b=>b.profileOperation==='overview-absences').length,2);
 await visit(true);assert.equal(count(),2);
 time=20000;await visit();assert.equal(count(),3);
 recent.clear();await visit();assert.equal(count(),4);
 const job=Promise.withResolvers();
 const old=recent.read('vs',week,today,()=>job.promise);
 recent.clear();job.resolve('stale');await old;
 assert.equal(await recent.read('vs',week,today,()=>1),1);
 await assert.rejects(recent.read('targets',week,today,async()=>{throw Error('offline');}));
 assert.equal(await recent.read('targets',week,today,()=>2),2);
});

test('Custom departures are chronological even across a swapped, early Sunday rollover',async()=>{
 const data=train(),rows=data.published.rows;
 Object.assign(rows[12],{departureIndex:13,departureTime:'01:45'});
 Object.assign(rows[13],{departureIndex:12,departureTime:'03:30'});
 const call=b=>b.week===week?data:sampleRead(b);
 const current=reader({now:serverInstant('2026-12-21','01:44'),call});
 assert.deepEqual((await current.get('trains')).trips.map(t=>[t.name,t.time]),[['Atlas','01:45'],['Sol','03:30']]);
 const after=reader({now:serverInstant('2026-12-21','03:30'),call});
 assert.equal((await after.get('trains')).trips[0].date,'2026-12-21');
 rows[13].departureTime='01:45';
 assert.throws(()=>trainWeek(data,week),/Duplicate departure/);
});

test('Only authorized leadership can pin alliance moves. Upgrade just the old default, preserving explicit removal',async()=>{
 const c=catalogue(sampleAccess);
 const old=c.defaults.filter(item=>!['chatBans','moves','names'].includes(item.id));
 assert.equal(c.defaults.find(item=>item.id==='moves').size,3);
 assert.deepEqual(layoutFor(JSON.stringify({version:2,widgets:old}),c),c.defaults);
 assert.deepEqual(layoutFor(JSON.stringify({version:3,widgets:old}),c),old);
 assert.deepEqual(layoutFor(JSON.stringify({version:2,widgets:old.slice(1)}),c),old.slice(1));
 for(const role of ['r4','alliance_admin']){
  assert.ok(starterLayout('lead',catalogue({role,alliances:['NvSP']})).some(item=>item.id==='moves'));
 }
 for(const access of [{role:'member',alliances:['NvSP']},{role:'r4',alliances:['WaE']}]){
  let calls=0;
  await assert.rejects(reader({access,call(){calls++;}}).get('moves'));
  assert.equal(calls,0);
 }
});

test('Movement report shares one secondary read and rejects missing evidence, duplicates and out-of-window moves',async()=>{
 const board=sampleRead({operation:'server-standings',board:'server_moves'}),[one]=board.results;
 const calls=[],options=[];
 const r=reader({schedule:(read,opts)=>{options.push(opts);return read();},call:body=>{calls.push(body);return board;}});
 const [summary,report]=await Promise.all([r.get('moves'),r.get('moves')]);
 assert.equal(summary,report);
 assert.deepEqual(calls,[{action:'player-search',operation:'server-standings',server:1616,board:'server_moves'}]);
 assert.equal(options[0].secondary,true);
 assert.equal(summary.rows[0].name,'Aurora');
 assert.equal(summary.rows[1].after,null);
 assert.ok(!('source' in summary.rows[0]));
 for(const bad of [{server:1617},{allowed:false},{results:[one,one]},{results:[{...one,moveId:'../../bad'}]},
  {results:[{...one,observed:'2026-10-05T00:00:00Z'}]},{results:[{...one,after:undefined}]},{results:[{...one,key:null}]}]){
  await assert.rejects(reader({call:()=>({...board,...bad})}).get('moves'));
 }
 let attempt=0;
 const recover=reader({call:()=>++attempt===1?{error:'failed'}:{...board,results:[]}});
 await assert.rejects(recover.get('moves'));
 assert.deepEqual((await recover.get('moves')).rows,[]);
 let deliver;
 const delayed=reader({call:()=>new Promise(resolve=>{deliver=resolve;})});
 const pending=delayed.get('moves');
 await new Promise(resolve=>setImmediate(resolve));
 delayed.close();deliver(board);
 await assert.rejects(pending,{name:'AbortError'});
});

test('Recent bans upgrades only default dashboards and never replaces the Storm bans report',async()=>{
 for(const role of ['master','r4','alliance_admin']){
  const c=catalogue({role,alliances:['NvSP']});
  assert.deepEqual(c.defaults[1],{id:'chatBans',size:3});
  const old=c.defaults.filter(item=>!['chatBans','names'].includes(item.id));
  assert.deepEqual(layoutFor(JSON.stringify({version:3,widgets:old}),c),c.defaults);
  assert.deepEqual(layoutFor(JSON.stringify({version:4,widgets:old}),c),old);
  assert.deepEqual(layoutFor(JSON.stringify({version:3,widgets:old.slice(1)}),c),old.slice(1));
  assert.ok(starterLayout('lead',c).some(x=>x.id==='chatBans'));
  assert.ok(starterLayout('storms',c).some(x=>x.id==='bans'));
 }
 for(const access of [{role:'member',alliances:['NvSP']},{role:'r4',alliances:['Other']}]){
  let count=0;
  await assert.rejects(reader({access,call(){count++;}}).get('chatBans'));
  assert.equal(count,0);
 }
});
test('Recent bans shares a scoped read and ages each deadline from server time',async()=>{
 const calls=[],r=reader({call:b=>{calls.push(b);return sampleRead(b);}});
 const [a,b]=await Promise.all([r.get('chatBans'),r.get('chatBans')]);
 assert.equal(a,b);
 assert.deepEqual(calls,[{action:'profile',profileOperation:'overview-chat-bans'}]);
 const [item]=a.rows;
 assert.equal(a.at,now);
 assert.equal(a.rows.length,1);
 assert.equal(activeChatReport(item,now),true);
 assert.equal(activeChatReport(item,item.end),false);
 assert.equal(activeChatReport({...item,clearedAt:sampleNow},now),false);
 assert.equal(activeChatReport({...item,revisedAt:sampleNow},now),false);
});
test('Recent bans distinguishes denied, damaged and empty responses and retries a failed read',async()=>{
 const data=sampleRead({profileOperation:'overview-chat-bans'}),[item]=data.rows;
 for(const bad of [{allowed:false},{asOf:null},{rows:[item,item]},{rows:[{...item,server:null}]},
  {rows:[{...item,observedAt:item.endsAt}]},
  {rows:[{...item,endsAt:'2026-02-30T00:00:00Z'}]},{rows:null}]){
  await assert.rejects(reader({call:()=>({...data,...bad})}).get('chatBans'));
 }
 const stale={...item,endsAt:new Date(now-1).toISOString()};
 let count=0;
 const r=reader({call:()=>++count===1?null:{...data,rows:[stale,{...item,clearedAt:sampleNow},{...item,revisedAt:sampleNow}]}});
 await assert.rejects(r.get('chatBans'));
 assert.deepEqual((await r.get('chatBans')).rows,[]);
});

test('Chat intelligence rejects stale, mismatched and malformed report pages',async()=>{
 const {valid}=await import('../chat-intelligence.mjs');
 const asOf='2027-01-02T10:00:00Z',endsAt='2027-01-03T10:00:00Z';
 const filters={offset:0,server:'1608',alliance:'fox',status:'active'};
 const row={key:'p',name:'River',alliance:'FOX',server:'1608',status:'active',observedAt:asOf,endsAt,
  history:[{firstSeenAt:asOf,lastSeenAt:asOf,endsAt}]};
 const data={asOf,offset:0,limit:40,total:1,counts:{active:1,history:1,unknown:1,expired:0,clear:0},rows:[row]};
 assert.equal(valid(data,filters),true);
 for(const patch of [{endsAt:asOf},{endsAt:null},{observedAt:endsAt},{history:[null]},
  {history:[{firstSeenAt:endsAt,lastSeenAt:asOf,endsAt}]},{server:'1616'},{alliance:'Other'}]){
  assert.equal(valid({...data,rows:[{...row,...patch}]},filters),false);
 }
 assert.equal(valid({...data,offset:40},filters),false);
 assert.equal(valid({...data,rows:[]},filters),false);
});

test('Name changes upgrade untouched layouts only and share the moves permissions',async()=>{
 for(const role of ['master','r4','alliance_admin']){
  const c=catalogue({role,alliances:['NvSP']});
  const old=c.defaults.filter(item=>item.id!=='names');
  assert.deepEqual(c.defaults[c.defaults.findIndex(x=>x.id==='moves')+1],{id:'names',size:3});
  assert.deepEqual(layoutFor(JSON.stringify({version:4,widgets:old}),c),c.defaults);
  assert.deepEqual(layoutFor(JSON.stringify({version:5,widgets:old}),c),old);
  assert.deepEqual(layoutFor(JSON.stringify({version:4,widgets:old.slice(1)}),c),old.slice(1));
  assert.ok(starterLayout('lead',c).some(x=>x.id==='names'));
 }
 for(const access of [{role:'member',alliances:['NvSP']},{role:'r4',alliances:['Other']}]){
  let count=0;
  await assert.rejects(reader({access,call(){count++;}}).get('names'));
  assert.equal(count,0);
 }
});
test('Name changes use one shared moves read, preserve history and isolate malformed replies',async()=>{
 const one={key:'a',before:'One',after:'Two',observed:sampleNow,tag:null,privateNote:'omit'};
 const board={...sampleRead({operation:'server-standings',board:'server_moves'}),names:[
  {...one,before:'Zero',after:'One',observed:new Date(now-86400000).toISOString()},one]};
 let calls=0;
 const r=reader({call:()=>{calls++;return board;}});
 const [names,moves]=await Promise.all([r.get('names'),r.get('moves')]);
 assert.equal(calls,1);
 assert.deepEqual(names.rows[0],{key:'a',before:'One',after:'Two',tag:null,at:now});
 assert.equal(names.rows[1].before,'Zero');
 assert.equal(moves.rows[0].name,'Aurora');
 for(const bad of [{server:1617},{allowed:false},{board:'other'},{names:null},{names:[one,one]},
   ...[{key:null},{before:'Two '},{after:''},{tag:1},{observed:'bad'},{observed:new Date(now+1000).toISOString()},
   {observed:new Date(now-15*86400000).toISOString()}].map(change=>({names:[{...one,...change}]}))]){
  await assert.rejects(reader({call:()=>({...board,...bad})}).get('names'));
 }
 let attempt=0;
 const retry=reader({call:()=>({...board,names:++attempt===1?null:[]})});
 await assert.rejects(retry.get('names'));
 assert.deepEqual((await retry.get('names')).rows,[]);
});

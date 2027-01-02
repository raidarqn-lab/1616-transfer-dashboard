import test from 'node:test';
import assert from 'node:assert/strict';
import {createRosterLoader,passportSummary} from '../hub-roster-data.mjs';
import {createFeatureLoader} from '../hub-feature-loader.mjs';
import {couponRow,summarizeCoupons,rosterPassportCurrent} from '../coupon-data.mjs';
const roster=Array.from({length:100},(_,i)=>({key:String(i),name:'Player '+i,totalCount:100,passportSummary:{version:1,current:{coupons:i,planning:{hasGifts:'yes',willing:true,giftCount:1}},prefill:null}}));
test('100 roster members need four page reads, share in-flight requests, and retain exact totals',async()=>{
 let calls=0,active=0,maximum=0,time=0;
 const loader=createRosterLoader({now:()=>time}),call=async({page})=>{calls++;active++;maximum=Math.max(maximum,active);await new Promise(resolve=>setTimeout(resolve,1));active--;return roster.slice(page*30,page*30+30);};
 const [a,b]=await Promise.all([loader.load(call),loader.load(call)]);assert.equal(a,b);assert.equal(calls,4);assert.equal(maximum,3);
 const summaries=a.map(member=>couponRow(member,passportSummary(member)));assert.equal(summarizeCoupons(summaries).coupons,4950);assert.equal(summarizeCoupons(summaries).gifts,100);assert.ok(a.every(member=>passportSummary(member)));assert.equal(rosterPassportCurrent(a[0].passportSummary).coupons,0);
 await loader.load(call);assert.equal(calls,4);await loader.load(call,{force:true});assert.equal(calls,8);
 time=31000;await loader.load(call);assert.equal(calls,12);loader.invalidate();await loader.load(call);assert.equal(calls,16);
});
test('incomplete and changing rosters never become cached totals',async()=>{
 const loader=createRosterLoader();let calls=0;const bad=async({page})=>{calls++;return page?[]:roster.slice(0,30);};await assert.rejects(loader.load(bad),/changed/);await assert.rejects(loader.load(bad),/changed/);assert.equal(calls,8);
 await assert.rejects(loader.load(async({page})=>page?roster.slice(0,30):roster.slice(0,30)),/changed/);
 assert.equal(passportSummary({}),null);assert.equal(passportSummary({passportSummary:{version:1,current:null}}),null);
 assert.deepEqual(await createRosterLoader().load(async()=>[]),[]);
});
test('invalidating during a pending request cannot recache an outdated roster',async()=>{
 const loader=createRosterLoader();let release,calls=0;const stale=loader.load(async()=>{await new Promise(resolve=>release=resolve);return [{key:'old',totalCount:1}];});loader.invalidate();const fresh=await loader.load(async()=>{calls++;return [{key:'new',totalCount:1}];});release();await stale;assert.equal((await loader.load(async()=>{calls++;return [];})),fresh);assert.equal(calls,1);
});
test('rapid tab clicks initialize once and failed module loads can retry',async()=>{
 let loads=0,starts=0,fail=true;const open=createFeatureLoader(async()=>{loads++;if(fail)throw Error('Offline');return {name:'Storm'};},module=>{assert.equal(module.name,'Storm');starts++;});await assert.rejects(open(),/Offline/);fail=false;await Promise.all([open(),open(),open()]);await open();assert.equal(loads,2);assert.equal(starts,1);
});

import {loadSectionStyles} from '../hub-feature-loader.mjs';
import {mutationRoots} from '../hub-dom-updates.mjs';
import fs from 'node:fs/promises';
test('deferred styles share a download, preserve their position, and retry after failure',async()=>{
 class Link extends EventTarget{dataset={href:'trains.css'};removeAttribute(name){delete this[name];}}
 const link=new Link(),document={querySelectorAll:()=>[link]};
 const first=loadSectionStyles(document,'trains'),second=loadSectionStyles(document,'trains');
 assert.equal(link.href,'trains.css');link.dispatchEvent(new Event('error'));
 await assert.rejects(first,/could not be opened/);await assert.rejects(second,/could not be opened/);assert.equal(link.href,undefined);
 const retry=loadSectionStyles(document,'trains');link.dispatchEvent(new Event('load'));await retry;await loadSectionStyles(document,'trains');
});
test('translation batches visit only connected top-level changed nodes without pairwise scans',()=>{
 const root={isConnected:true,parentNode:null},branch={isConnected:true,parentNode:root},leaf={isConnected:true,parentNode:branch};
 const other={isConnected:true,parentNode:null},detached={isConnected:false};
 assert.deepEqual(mutationRoots(new Set([leaf,other,branch,root,detached])),[other,root]);
 let walks=0;const siblings=Array.from({length:10000},()=>({isConnected:true,get parentNode(){walks++;return root;}}));
 assert.equal(mutationRoots(new Set(siblings)).length,10000);assert.equal(walks,10000);
});
test('hub startup defers records and larger tools; roster consumers share one cache URL',async()=>{
 const read=name=>fs.readFile(new URL('../'+name,import.meta.url),'utf8');
 const html=await read('alliance-hub.html'),hub=await read('alliance-hub.js');
 assert.doesNotMatch(html,/(?:src|href)="\.\/nova-bounty-review\.js/);
 for(const name of ['nova-bounty-review','coupons-dashboard','win-win','train-dashboard','recruitment-waitlist']){
  assert.doesNotMatch(hub,new RegExp('^import .*'+name.replaceAll('-','\\-'),'m'));
  assert.ok(hub.split('\n').some(line=>line.startsWith('deferSection(')&&line.includes("'./"+name)));
 }
 const urls=await Promise.all(['nova-bounty-review.js','coupons-dashboard.mjs','win-win.js','alliance-members.mjs'].map(async name=>(await read(name)).match(/\.\/hub-roster-data\.mjs\?[^']+/)[0]));
 assert.equal(new Set(urls).size,1);
});

import {startupInventory} from '../deployment/portal-startup-audit.mjs';
import {portalInventory} from '../deployment/portal-performance-audit.mjs';
test('all hub features resolve shared dependencies once and keep feature styles off startup',async()=>{
 const inventory=await portalInventory();
 assert.deepEqual(inventory.duplicates,[], 'Use the hub import map to canonicalize shared dependency URLs.');
 assert.ok(inventory.initialStyleBytes<360000, `Initial CSS grew to ${inventory.initialStyleBytes} source bytes.`);
 assert.ok(inventory.deferredStyles>=13);
});
test('shared startup stays within its local module budget',async()=>{
 const inventory=await startupInventory();
 assert.ok(inventory.modules<=28,`Startup now requires ${inventory.modules} modules; defer unrelated features.`);
 assert.ok(inventory.bytes<=180000,`Startup now requires ${inventory.bytes} uncompressed bytes; review new eager dependencies.`);
});

test('one batch response serves a 100-member roster; old paginated servers still work',async()=>{
 let calls=0;const loader=createRosterLoader();const rows=await loader.load(async request=>{calls++;assert.equal(request.rosterBatch,true);return roster;});assert.equal(calls,1);assert.equal(rows.length,100);
 await loader.load(async()=>{throw Error('Fresh snapshot should be reused');});
});
import {createVsHistoryState} from '../vs-history-loading.mjs';
test('current VS scores remain usable while history loads; flags wait for a complete result',async()=>{
 let finish,updates=0;const players=[{key:'p',name:'Current name',daily:{vs:{days:{'2026-12-07':8000000}}}}];
 const history=createVsHistoryState({players,week:'2026-12-07',today:'2026-12-11',loadWeek:()=>new Promise(resolve=>finish=resolve)});history.onChange=()=>updates++;
 const pending=history.start();assert.equal(history.pending,true);assert.equal(history.ready,false);assert.equal(players[0].daily.vs.days['2026-12-07'],8000000);assert.equal(history.start(),pending);
 finish([{key:'p',name:'Old name',daily:{vs:{days:{'2026-11-30':1000000}}}}]);await pending;
 assert.equal(history.ready,true);assert.equal(history.pending,false);assert.equal(updates,1);assert.equal(history.byKey.get('p').name,'Current name');assert.equal(history.byKey.get('p').vsRankHistory['2026-11-30'],1000000);assert.equal(players[0].vsRankHistory,undefined);
});
test('failed or superseded history cannot publish partial rank flags',async()=>{
 const failed=createVsHistoryState({players:[],week:'2026-12-07',today:'2026-12-11',loadWeek:async()=>{throw Error('Offline');}});await failed.start();assert.equal(failed.ready,false);assert.equal(failed.pending,false);
 let finish,current=true,updates=0;const old=createVsHistoryState({players:[],week:'2026-12-07',today:'2026-12-11',loadWeek:()=>new Promise(resolve=>finish=resolve),isCurrent:()=>current});old.onChange=()=>updates++;const pending=old.start();current=false;finish([]);await pending;assert.equal(updates,0);assert.equal(old.ready,false);
});
import {createReadCache} from '../hub-read-cache.mjs';
test('read cache shares requests, expires snapshots and never recaches responses invalidated by a write',async()=>{
 let time=0,calls=0;const cache=createReadCache({now:()=>time}),read=async()=>++calls;
 assert.deepEqual(await Promise.all([cache.load('week',read),cache.load('week',read)]),[1,1]);
 assert.equal(await cache.load('week',read),1);time=31000;assert.equal(await cache.load('week',read),2);assert.equal(await cache.load('week',read,{force:true}),3);
 let release;const stale=cache.load('other',()=>new Promise(resolve=>release=resolve));await Promise.resolve();cache.clear();assert.equal(await cache.load('other',async()=>99),99);release(1);await stale;assert.equal(await cache.load('other',read),99);
 await assert.rejects(cache.load('failed',async()=>{throw Error('Offline');}),/Offline/);assert.equal(await cache.load('failed',async()=>42),42);
});

import {sidebarMarkup,sidebarGroups} from '../deployment/hub-navigation-build.mjs';
import {hubNavigation,seasonViews,setupSidebar} from '../hub-navigation.mjs';
test('the initial document includes each canonical destination once, grouped under fifteen disclosures',async()=>{
 const html=await fs.readFile(new URL('../alliance-hub.html',import.meta.url),'utf8');
 const rail=sidebarMarkup();
 assert.ok(html.includes(rail));
 assert.deepEqual([...rail.matchAll(/data-hub-view="([^"]+)"/g)].map(m=>m[1]).sort(),
  Object.keys(hubNavigation).filter(key=>key!=='season-data').sort());
 const orders=[...rail.matchAll(/--hub-nav-order:(\d+)/g)].map(m=>Number(m[1]));
 assert.deepEqual(orders,sidebarGroups.map((_,index)=>index));
 assert.equal(orders.length,15);
 assert.match(rail,/id="hub-seasonal-menu" hidden>\s*<button data-hub-group="seasonal"[\s\S]*?Seasonal Events[\s\S]*?data-hub-view="seasonal"[^>]*Christmas Celebration 2026/);
 assert.match(rail,/class="hub-nav-group" [^>]*hidden>\s*<button data-hub-group="developer"/);
 assert.match(rail,/data-hub-view="feedback" hidden/);
 assert.deepEqual(sidebarGroups.find(([key])=>key==='players')[3].slice(-2),['movement-report','name-history']);
 assert.match(rail,/data-hub-view="name-history" hidden/);
 assert.match(html,/data-section="name-history" id="name-history" hidden/);
 assert.match(html,/data-hub-style="name-history" data-href="\.\/name-history\.css\?v=/);
 for(const [,id] of rail.matchAll(/aria-controls="([^"]+)"/g)){
  assert.equal(html.split('id="'+id+'"').length,2);
  assert.ok(rail.includes('id="'+id+'" hidden'));
 }
 assert.deepEqual(sidebarGroups.find(group=>group[1]==='Alliance & Player Intel')[3],['server-top-100','alliance-members','alliance-tech','squads','kills','war-logs','member-logs','total-power','coupons','winwin']);
 const group=id=>rail.split('id="hub-sub-'+id+'"')[1].split('</div>')[0];
 // These sections use the expanded sidebar instead of a second row of links.
 const destinations=id=>[...group(id).matchAll(/data-hub-tab="([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(destinations('trains'),['Schedule','Rotation queue','History','Stats','Rules','Messages','Settings']);
 assert.deepEqual(destinations('admin'),['members','leadership','ownership','tags','portal-reminders','game-reminders']);
 assert.doesNotMatch(group('admin'),/lw-field-legend/);
 assert.doesNotMatch(group('leadership'),/lw-field-legend/);
 assert.match(group('leadership'),/data-hub-view="chat-intelligence" hidden/);
 assert.match(group('developer'),/data-hub-view="lw-field-legend" hidden[^>]*aria-label="LW Fields Legend"/);
 assert.match(group('admin'),/data-hub-view="recruitment"/);
 assert.doesNotMatch(group('players'),/recruitment/);
 assert.match(group('performance'),/data-hub-view="vs".*?data-hub-view="donations"/s);
 assert.doesNotMatch(group('performance'),/rewards/i);
 assert.match(rail,/class="hub-nav-group" [^>]*id="hub-rewards-menu" hidden>\s*<button data-hub-group="rewards"/);
 assert.deepEqual(destinations('rewards'),['fireworks','gift','party','dig','patterns']);
 assert.doesNotMatch(group('rewards'),/<details/);
 assert.deepEqual(sidebarGroups.slice(3,6).map(([key])=>key),['pvp-events','pve-events','rewards']);
 const menus=id=>[...group(id).matchAll(/<summary aria-label="([^"]+)"/g)].map(m=>m[1]);
 for(const id of ['pvp-events','pve-events'])assert.doesNotMatch(group(id),/donations|Personal VS|data-hub-view="vs"/);
 assert.deepEqual(menus('pvp-events'),['Canyon/Desert Storm','Meteorite']);
 assert.deepEqual(menus('pve-events'),["Marshall's Guard (MG)",'Zombie Siege','Street Rush','Rampage Bosses','Code Boss']);
 for(const tab of ['board','members','stats','desert','canyon','desert-roster','alliance','player','meteorite'])assert.ok(group('pvp-events').includes('data-hub-tab="'+tab+'"'),tab);
 assert.match(group('pve-events'),/id="hub-rampage-menu" hidden.*?data-hub-view="rampage".*?Hit reminders/s);
 assert.deepEqual(destinations('pve-events').slice(-8),['player','reminders','alliance','rewards','boss','boss-39','boss-64','boss-87']);
 for(const tab of ['mg','mg-all','siege','siege-all','street','street-server'])assert.ok(group('pve-events').includes('data-hub-tab="'+tab+'"'),tab);
 assert.match(group('planning'),/data-hub-view="hive".*?data-hub-view="shop".*?data-hub-view="events" data-hub-tab="schedule"[^>]*aria-label="Event schedule"/s);
 assert.deepEqual(seasonViews,['season','contributions','review']);
 const season=rail.split('id="hub-season-nav"')[1].split('</div>')[0];
 for(const view of seasonViews)assert.ok(season.includes('data-hub-view="'+view+'"'));
 assert.equal(html.match(/id="hub-season-nav"/g).length,1);
 assert.match(rail,/class="hub-nav-group" [^>]*hidden>\s*<button data-hub-group="admin"/);
});

test('disclosures preserve the current page, route shortcuts and restrict admin visibility',()=>{
 const element=dataset=>({dataset,classList:{toggle(){}},setAttribute(k,v){this[k]=v;},getAttribute(k){return this[k];},removeAttribute(k){delete this[k];}});
 const links=[],opened=[],hints=[];
 const groups=sidebarGroups.map(([key,,,children])=>{
  const group=element({hubGroup:key});
  group.nextElementSibling={};group.parentElement={querySelector:()=>group};
  for(const [i,child] of children.entries()){
   const menu=child.links?{open:false}:null;
   for(const [index,item] of (child.links||[child]).entries()){
    const target=typeof item==='string'?item:item[3]||(menu?'events':key);
    const canonical=menu?index===0&&target!=='events':typeof item==='string'||!!item[3]||i===0;
    const link=element({[canonical?'hubView':'hubShortcut']:typeof item!=='string'&&!menu&&item[3]?item[3]:target,hubTab:typeof item==='string'?undefined:item[0]});
    link.closest=q=>q==='.hub-event-menu'?menu:group.parentElement;links.push(link);
   }
  }
  return group;
 });
 const sidebar=setupSidebar({querySelectorAll:q=>q==='[data-hub-group]'?groups:links},(...args)=>opened.push(args),()=>false,view=>hints.push(view));
 const expanded=()=>groups.filter(g=>!g.nextElementSibling.hidden).map(g=>g.dataset.hubGroup);
 const current=()=>links.filter(b=>b['aria-current']==='page').map(b=>b.dataset.hubTab||b.dataset.hubView);
 const discord=links.find(b=>b.dataset.hubView==='raid-discord');
 const raid=links.find(b=>b.dataset.hubView==='raid-only');
 sidebar.allowRaid(false);
 assert.ok(discord.hidden&&raid.hidden&&groups.at(-1).parentElement.hidden);
 sidebar.allowAdmin(false);
 assert.ok(groups.find(g=>g.dataset.hubGroup==='admin').parentElement.hidden&&links.find(b=>b.dataset.hubView==='admin').hidden);
 sidebar.select('lw-field-legend');
 assert.deepEqual(expanded(),['developer']);assert.deepEqual(current(),['lw-field-legend']);
 sidebar.select('contributions');
 assert.deepEqual(expanded(),['season-data']);
 const intel=groups.find(g=>g.dataset.hubGroup==='intel');
 assert.deepEqual(hints,[]);
 intel.onclick();assert.deepEqual(expanded(),['intel']);
 assert.deepEqual(hints,['server-top-100','alliance-members','alliance-tech','squads','kills','war-logs','member-logs','total-power','coupons','winwin']);
 assert.deepEqual(current(),['contributions']);assert.deepEqual(opened,[]);
 intel.onclick();assert.deepEqual(expanded(),[]);
 for(const link of links)if(['feedback','portal-updates','developer-access'].includes(link.dataset.hubView))link.hidden=true;
 hints.length=0;
 groups.find(g=>g.dataset.hubGroup==='developer').onclick();
 assert.deepEqual(hints,['lw-field-legend']);
 links.find(b=>b.dataset.hubTab==='Settings').onclick();
 assert.deepEqual(opened,[['trains',{tab:'Settings'}]]);
 sidebar.select('trains','Settings');assert.deepEqual(current(),['Settings']);
 sidebar.tabChanged('trains','History');assert.deepEqual(current(),['History']);
 sidebar.select('winwin');assert.deepEqual(expanded(),['intel']);
 sidebar.tabChanged('trains','Rules');assert.deepEqual(current(),['winwin']);
 sidebar.allowAdmin(true);assert.equal(groups.find(g=>g.dataset.hubGroup==='admin').parentElement.hidden,false);
 assert.ok(discord.hidden&&raid.hidden&&groups.at(-1).parentElement.hidden);
 sidebar.allowRaid(true);assert.ok(!discord.hidden&&!raid.hidden&&!groups.at(-1).parentElement.hidden);
 sidebar.select('raid-only');assert.deepEqual(expanded(),['raid-only']);
 sidebar.select('recruitment');assert.deepEqual(expanded(),['admin']);
 sidebar.select('pvp');sidebar.tabChanged('pvp','members');assert.deepEqual(current(),['members']);
 assert.ok(links.find(b=>b.dataset.hubTab==='members').closest('.hub-event-menu').open);
 sidebar.select('events');assert.deepEqual(current(),['schedule']);
 sidebar.select('events','siege');assert.deepEqual(expanded(),['pve-events']);assert.deepEqual(current(),['siege']);
 sidebar.select('events','canyon');assert.deepEqual(expanded(),['pvp-events']);assert.deepEqual(current(),['canyon']);
 sidebar.select('rampage','reminders');assert.deepEqual(expanded(),['pve-events']);assert.deepEqual(current(),['reminders']);
 sidebar.select('events','boss-64');assert.deepEqual(expanded(),['pve-events']);assert.deepEqual(current(),['boss-64']);
 sidebar.select('events','schedule');assert.deepEqual(expanded(),['planning']);assert.deepEqual(current(),['schedule']);
});

import {setSeasonBadge,seasonLabel} from '../season-context.mjs';
test('only page headings show season badges, independent of the sidebar and other tabs',()=>{
 const rail=sidebarMarkup();
 assert.doesNotMatch(rail,/hub-season-(short|label)|>S\d+<|>Season \d+</);
 assert.match(rail,/data-hub-group="season-data"[^>]*><svg/);
 const node=()=>({classList:{add(){}},setAttribute(key,value){this[key]=value;}});
 const register=node(),contributions=node(),review=node();
 setSeasonBadge(register,'Season 4');setSeasonBadge(contributions,4);setSeasonBadge(review,4);
 assert.equal(register.textContent,'S4');
 setSeasonBadge(contributions,5);
 setSeasonBadge(register,'Season 6');
 assert.equal(register.textContent,'S6');
 assert.equal(contributions.textContent,'S5');
 assert.equal(contributions['aria-label'],'Season 5');
 assert.equal(review.textContent,'S4');
 setSeasonBadge(register,'Preseason');
 assert.equal(register.textContent,'Preseason');
});
test('player season labels preserve unknown values and never invent S4',()=>{
 for(const input of [4,'4','Season 4','S4'])assert.equal(seasonLabel(input),'Season 4');
 assert.equal(seasonLabel('Season 5'),'Season 5');
 assert.equal(seasonLabel('Finals'),'Finals');
 for(const input of [null,undefined,''])assert.equal(seasonLabel(input),'—');
});
test('a translated season badge contains only its season, including later seasons',async()=>{
 const {createTranslator,HUB_LANGUAGES}=await import('../hub-i18n-core.mjs');
 for(const language of Object.keys(HUB_LANGUAGES).filter(code=>code!=='en')){
  const catalog=JSON.parse(await fs.readFile(new URL('../locales/hub/'+language+'.json',import.meta.url),'utf8'));
  const translate=createTranslator(catalog,{language});
  assert.equal(translate('Season 4'),catalog['Season 4']);
  assert.ok(translate('Season 5').includes('5'));
  assert.doesNotMatch(translate('Season 5'),/\n/);
 }
});

import {createPageHints,featureFor} from '../hub-feature-loader.mjs';
import {clearDirectoryCache,readDirectory,directoryRequest,readPreferences,startDirectoryRead} from '../hub-directory-data.mjs';
test('group hints download only static assets, deduplicate shared tools, and honor data saving',()=>{
 const hints=[],queries=[];
 const doc={createElement:()=>({remove(){}}),head:{append:node=>hints.push(node)},
  querySelectorAll:selector=>{queries.push(selector);return [
   {hasAttribute:()=>true,dataset:{href:'loaded.css'}},{hasAttribute:()=>false,dataset:{href:'scores.css'}}
  ];}};
 const sources=new Map([['records','./records.mjs'],['winwin','./win-win.js']]);
 const prepare=createPageHints(doc,sources,{resolve:s=>s+'?canonical'});
 assert.equal(hints.length,0);
 for(const view of ['vs','donations','roster','admin','records']){
  assert.equal(featureFor(view),'records');prepare(view);
 }
 assert.deepEqual(hints.map(link=>[link.rel,link.href,link.as]),[
  ['modulepreload','./records.mjs?canonical',undefined],['preload','scores.css','style']
 ]);
 assert.ok(hints.every(link=>link.fetchPriority==='low'));
 assert.ok(queries.every(q=>q.includes('records')));
 hints[0].onerror();prepare('vs');assert.equal(hints.length,3);
 for(const connection of [{saveData:true},{effectiveType:'2g'}])createPageHints(doc,sources,{connection})('winwin');
 prepare('home');assert.equal(hints.length,3);
});
test('first directory reads share pending work with the selected page, including weekly pagination',async()=>{
 for(const view of ['records','vs','donations']){
  clearDirectoryCache();
  const requests=[],user={uid:'test'};
  const call=async request=>{
   requests.push(request);
   return request.directoryView?{players:[],totalCount:0}:Array.from({length:30},(_,i)=>({key:String(request.page*30+i),totalCount:60}));
  };
  const early=startDirectoryRead(call,view,user);
  const request=directoryRequest({prefs:readPreferences(user),query:'',page:0,rosterOnly:view!=='records',duelOnly:view==='vs',donationsOnly:view==='donations'});
  const displayed=readDirectory(call,request);
  assert.equal(await early,await displayed);
  assert.equal(requests.length,view==='records'?1:2);
  assert.equal(requests[0].duelView,view==='vs');
  assert.equal(requests[0].server,view==='donations'?'1616':'');
  await readDirectory(call,request,true);
  assert.equal(requests.length,view==='records'?2:4);
 }
 clearDirectoryCache();
});
test('only the successful initialization bypasses loading feedback on repeat visits',async()=>{
 let attempts=0;
 const open=createFeatureLoader(async()=>{if(++attempts===1)throw Error('offline');},()=>{});
 assert.equal(open.ready(),false);
 await assert.rejects(open());assert.equal(open.ready(),false);
 await Promise.all([open(),open()]);assert.equal(open.ready(),true);
 await open();assert.equal(attempts,2);
});

import {createFirstRead,canPrepare} from '../hub-feature-loader.mjs';
test('the first waitlist open shares an in-flight read, then refresh bypasses it',async()=>{
 let calls=0;
 const first=createFirstRead(async()=>++calls);
 first.prepare();first.prepare();
 assert.equal(await first.take(),1);
 assert.equal(await first.take(),2);
 for(const hint of [{saveData:true},{effectiveType:'slow-2g'},{effectiveType:'2g'}])assert.equal(canPrepare(hint),false);
 assert.equal(canPrepare(undefined),true);
});
test('an unclaimed or failed waitlist read never traps a later visit',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 let calls=0;
 const first=createFirstRead(async()=>{calls++;if(calls===1)throw Error('offline');return calls;});
 first.prepare();await new Promise(resolve=>setImmediate(resolve));
 first.prepare();await new Promise(resolve=>setImmediate(resolve));
 t.mock.timers.tick(15001);
 assert.equal(await first.take(),3);
});

import {ranked,readPins,guideItems,playerHits,searchDirectoryPlayers} from '../hub-search.mjs';
test('top search reads one authorized directory page, keeps aliases and preserves numeric lookup',async()=>{
 const calls=[],alias={key:'alias',name:'New name'},exact={key:'exact',name:'A B C'};
 const call=async body=>{calls.push(body);return body.directoryView?{players:[alias,exact],totalCount:2}:[exact];};
 assert.deepEqual(playerHits(await searchDirectoryPlayers(call,'A B C'),'A B C'),[exact,alias]);
 assert.deepEqual(calls,[{action:'player-search',query:'A B C',browse:true,directoryView:true,
  page:0,pageSize:50,sort:'name',filter:{mode:'all',children:[]}}]);
 assert.deepEqual(await searchDirectoryPlayers(call,'1234567890123456'),[exact]);
 assert.deepEqual(calls[1],{action:'player-search',query:'1234567890123456'});
 assert.deepEqual(await searchDirectoryPlayers(async()=>({players:[]}), 'other'),[]);
 await assert.rejects(searchDirectoryPlayers(async()=>({error:'denied',players:[]}), 'other'));
 await assert.rejects(searchDirectoryPlayers(async()=>({}), 'other'));
});
test('search prefers an exact title, accepts localized words and preserves source order',()=>{
 const tools=[{name:'Scheduled trains',keywords:'Réglages'},{name:'Trains'},{name:'Trains and awards'}];
 assert.deepEqual(ranked(tools,'TRAINS').map(t=>t.name),['Trains','Trains and awards','Scheduled trains']);
 assert.deepEqual(ranked(tools,'reglages train'),[tools[0]]);
 assert.equal(ranked([{name:'إعدادات القطار'}],'القطار').length,1);
 assert.equal(ranked([{name:'기차 일정'}],'기차').length,1);
 assert.equal(tools[0].name,'Scheduled trains');
});
test('player search ranks exact and prefix matches ahead of partial and alias matches without mutating results',()=>{
 const players=[{key:'alias',name:'Renamed'},{key:'part',name:'Team Radar'},
  {key:'prefix',name:'Radar Day'},{key:'exact',name:'Rádar'},null,{name:'missing key'}];
 assert.deepEqual(playerHits(players,'RADAR').map(p=>p.key),['exact','prefix','part','alias']);
 assert.equal(players[0].key,'alias');
 assert.deepEqual(playerHits([{key:'a',name:'대전팀'},{key:'b',name:'대전'}],'대전').map(p=>p.key),['b','a']);
 assert.deepEqual(playerHits([],'none'),[]);
});

test('favourites are limited to distinct available routes even with corrupt or revoked pins',()=>{
 const tools=['home','trains','vs','roster','events'].map(id=>({id}));
 assert.deepEqual(readPins('bad data',tools),[]);
 assert.deepEqual(readPins('{"admin":true}',tools),[]);
 assert.deepEqual(readPins('["admin","roster","roster","vs","trains","home","events"]',tools),['roster','vs','trains','home']);
 const legend='["admin/lw-field-legend","lw-field-legend/"]';
 assert.deepEqual(readPins(legend,tools),[]);
 assert.deepEqual(readPins(legend,[{id:'lw-field-legend/'}]),['lw-field-legend/']);
});
test('searchable member guide headings link to the same topic and section in every language',async()=>{
 const book=JSON.parse(await fs.readFile(new URL('../member-guides.json',import.meta.url),'utf8'));
 for(const language of Object.keys(book.translations)){
  const rows=guideItems(book,language);
  for(const topic of ['train','pvp']){
   const names=book.translations[language][topic].split('\n').filter(line=>line.startsWith('## '));
   assert.ok(names.length);
   for(const [index,heading] of names.entries()){
    const item=rows.find(r=>r.topic===topic&&r.index===index);
    assert.equal(item.name,heading.slice(3).trim());
    assert.ok(!item.keywords.includes('{cooldownDays}'));
   }
  }
 }
 assert.ok(ranked(guideItems(book,'en'),'golden hammer').some(row=>row.topic==='train'));
});

test('portal release keeps the interactive lists deferred and does not preload private search data',async t=>{
 const [startup,portal,search,hub]=await Promise.all([
  startupInventory(),portalInventory(),fs.readFile(new URL('../hub-search.mjs',import.meta.url),'utf8'),
  fs.readFile(new URL('../alliance-hub.js',import.meta.url),'utf8')
 ]);
 t.diagnostic(JSON.stringify({startup,duplicateBytes:portal.duplicateBytes,deferredStyles:portal.deferredStyles}));
 assert.doesNotMatch(hub,/^import .*hub-search\.mjs/m);
 assert.ok(portal.deferredStyles>=16);
 assert.equal(portal.duplicateBytes,0);
 assert.doesNotMatch(search,/^import .*from .*?(?:nova-bounty-review|alliance-members|recruitment-waitlist|train-dashboard)/m);
 assert.deepEqual(search.match(/localStorage\.setItem\(.*?\)\)/g),['localStorage.setItem(key,JSON.stringify(pins))']);
});

import {startDuelHeader} from '../hub-directory-data.mjs';
import {mountVsComparison} from '../vs-comparison.mjs';
import {mountVsMembership} from '../vs-membership.mjs';
test('Duel preparation reuses all four pages for the actual selected week without fetching history',async()=>{
 clearDirectoryCache();
 const week='2026-11-02',calls=[],user={uid:'test'};
 const call=async request=>{
  calls.push(request);
  return Array.from({length:request.page===3?13:30},(_,i)=>({key:String(request.page*30+i),totalCount:103}));
 };
 const early=startDirectoryRead(call,'vs',user,week);
 const request=directoryRequest({prefs:readPreferences(user),week,rosterOnly:true,duelOnly:true});
 const result=await readDirectory(call,request);
 assert.equal(result,await early);
 assert.equal(result.length,103);
 assert.deepEqual(calls.map(c=>c.page),[0,1,2,3]);
 assert.ok(calls.every(c=>c.week===week&&c.duelView));
 assert.equal(await readDirectory(call,request),result);
 clearDirectoryCache();
 assert.notEqual(await readDirectory(call,request),result);
 clearDirectoryCache();
});
test('Duel header requests overlap, keep the week and handle independent failure',async()=>{
 const week='2026-11-02',calls=[];
 let finish;
 const job=startDuelHeader(request=>{
  calls.push(request);
  return request.kind?Promise.reject(Error('Offline')):new Promise(resolve=>finish=resolve);
 },week);
 assert.deepEqual(calls.map(c=>c.profileOperation||c.kind),['vs-opponents','week-get']);
 assert.ok(calls.every(c=>c.week===week));
 await assert.rejects(job.opponent,/Offline/);
 finish({mode:'win'});
 assert.equal((await job.strategy).mode,'win');
});
function duelFixture(){
 const doc={createElement:tag=>({
  tag,ownerDocument:doc,children:[],dataset:{},isConnected:true,textContent:'',
  setAttribute(){},removeAttribute(){},querySelector(){return null;},querySelectorAll(){return [];},
  append(...children){this.children.push(...children);},replaceChildren(...children){this.children=children;}
 })};
 return doc;
}
test('opponent rows and comparison reads wait for their tabs and are reused until opponent changes',async t=>{
 const doc=duelFixture(),previous=globalThis.document;
 globalThis.document=doc;
 t.after(()=>{if(previous)globalThis.document=previous;else delete globalThis.document;});
 const root=doc.createElement('div'),ownPanel=doc.createElement('div');
 let reads=0,paints=0;
 const view=mountVsComparison(root,{week:'2026-12-07',ownPlayers:[],ownPanel,
  onRosterPaint:()=>paints++,call:async()=>{reads++;throw Error('Offline');}});
 const [home,away,compare]=root.children[0].children[0].children;
 const opponent={opponent:{tag:'Other',server:1605},members:[{name:'One',uid:'1'}]};
 view.setOpponent(opponent);
 assert.equal(paints,0);
 assert.equal(reads,0);
 away.onclick();home.onclick();away.onclick();
 assert.equal(paints,1);
 assert.equal(reads,0);
 compare.onclick();home.onclick();compare.onclick();
 assert.equal(reads,1);
 home.onclick();view.setOpponent(opponent);
 assert.equal(paints,1);
 away.onclick();assert.equal(paints,2);
});
test('the opponent joining an in-flight membership check does not restart the home check',async()=>{
 const root=duelFixture().createElement('div'),calls=[],pending=[];
 const view=mountVsMembership(root,{scopeRoot:root,week:'2026-11-02',ownPlayers:[],
  call:request=>{calls.push(request.alliance);return new Promise(resolve=>pending.push(resolve));}});
 view.setOpponent({opponent:{tag:'Other',server:1605},members:[]});
 assert.deepEqual(calls,['NvSP','Other']);
 for(const resolve of pending)resolve({today:'2026-12-12',notes:[]});
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(calls.length,2);
});

import {prepareDuelHeader,discardDuelHeader} from '../hub-directory-data.mjs';
import {drawWeekOpponent} from '../vs-opponents.mjs';
test('menu, direct navigation and the active banner share a single week-specific pair of reads',async t=>{
 t.after(discardDuelHeader);
 const week='2026-12-07',other='2026-11-30',calls=[];
 const call=async request=>{calls.push(request);return {week:request.week};};
 prepareDuelHeader(call,week);
 prepareDuelHeader(call,week);
 const first=startDuelHeader(call,week);
 assert.equal(calls.length,2);
 assert.equal((await first.opponent).week,week);
 assert.equal((await first.strategy).week,week);
 startDuelHeader(call,week);
 assert.equal(calls.length,4,'consumed previews must not be replayed');
 prepareDuelHeader(call,week);
 const past=startDuelHeader(call,other);
 assert.equal((await past.opponent).week,other);
 assert.equal((await past.strategy).week,other);
 assert.equal(calls.length,8);
});
test('editor saves, rejected reads, explicit refreshes and expired previews cannot supply a stale banner',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 t.after(discardDuelHeader);
 const week='2026-12-07';
 for(const reason of ['save','failure','refresh','timeout']){
  const read=async request=>{
   if(reason==='failure'&&request.kind)throw Error('offline');
   return 'old';
  };
  prepareDuelHeader(read,week);
  await Promise.resolve();
  if(reason==='save')clearDirectoryCache();
  if(reason==='timeout')t.mock.timers.tick(15001);
  const next=startDuelHeader(async()=>'new',week,reason==='refresh');
  assert.equal(await next.opponent,'new',reason);
  assert.equal(await next.strategy,'new',reason);
 }
});
test('the banner has a visible home team while loading and delivers the actual opponent without waiting for scores',async t=>{
 const doc=duelFixture(),previous=globalThis.document,make=doc.createElement;
 doc.createElement=tag=>Object.assign(make(tag),{
  classList:{add(){},remove(){},toggle(){}},addEventListener(){},
  prepend(...children){this.children.unshift(...children);},getContext(){return null;}
 });
 globalThis.document=doc;
 t.after(()=>{if(previous)globalThis.document=previous;else delete globalThis.document;});
 const root=doc.createElement('div'),plan=doc.createElement('section'),loaded=[];
 let finish;
 const initialOpponent=new Promise(resolve=>finish=resolve);
 const box=drawWeekOpponent(root,{week:'2026-12-07',initialOpponent,strategyPanel:plan,
  call:()=>assert.fail('duplicate opponent read'),onLoaded:data=>loaded.push(data)});
 const stage=()=>box.children.find(n=>n.className==='vs-rivalry-stage');
 const team=side=>stage().children.find(n=>n.className==='vs-rivalry-team '+side).children[0].textContent;
 assert.equal(team('own'),'NvSP');
 assert.equal(team('opponent'),'…');
 assert.ok(box.children.find(n=>n.className==='vs-match-tools').children.includes(plan));
 assert.equal(loaded.length,0);
 const matchup={opponent:{tag:'Other',server:1605},members:[]};
 finish(matchup);await new Promise(resolve=>setImmediate(resolve));
 assert.equal(team('opponent'),'Other');
 assert.ok(box.children.find(n=>n.className==='vs-match-tools').children.includes(plan));
 assert.deepEqual(loaded,[matchup]);
});

import {clockFormats,serverClock,utcOffset} from '../hub-clocks.mjs';
import {HUB_LANGUAGES} from '../hub-i18n-core.mjs';

test('top bar shows each clock’s own date, including a server midnight and fractional local offsets',()=>{
 const instant=new Date('2026-12-12T02:01:05Z');
 const server=clockFormats('en',serverClock.resolvedOptions().timeZone);
 const local=clockFormats('en','America/Los_Angeles');
 assert.equal(server.time.format(instant),'00:01:05');
 assert.equal(server.date.format(instant),'Dec 12');
 assert.equal(local.time.format(instant),'18:01:05');
 assert.equal(local.date.format(instant),'Dec 11');
 assert.deepEqual([-210,0,345].map(utcOffset),['UTC−3:30','UTC+0','UTC+5:45']);
 for(const language of Object.keys(HUB_LANGUAGES)){
  const {date,time}=clockFormats(language,'Etc/GMT+2');
  assert.equal(date.resolvedOptions().locale,new Intl.DateTimeFormat(language).resolvedOptions().locale);
  assert.equal(time.resolvedOptions().hourCycle,'h23');
 }
});

test('the hub reserves space for its controls before authentication and feature loading',async()=>{
 const html=await fs.readFile(new URL('../alliance-hub.html',import.meta.url),'utf8');
 const header=html.match(/<header id="hub-topbar">([\s\S]*?)<\/header>/)[1];
 for(const id of ['hub-panel','hub-search','server-time','local-time','server-date','local-date','local-offset','hub-tutorial','hub-language','hub-theme-toggle','hub-avatar']){
  assert.equal(header.split('id="'+id+'"').length,2,id);
 }
 assert.match(header,/role="switch" aria-label="Dark mode"/);
 assert.match(header,/id="hub-search" aria-label="Search players"/);
 assert.match(html,/id="hub-find-players" aria-pressed="true"/);
 assert.match(html,/id="hub-find-tools" aria-pressed="false"/);
});

test('Roster and VS share review flags by player key across renames, filters and redraws',async()=>{
 const doc=duelFixture(),calls=[];
 doc.createElementNS=(ns,tag)=>doc.createElement(tag);
 const players=[
  {key:'a',name:'New name',daily:{vs:{days:{'2026-12-07':0}}}},
  {key:'b',name:'Old name',daily:{vs:{days:{'2026-12-07':1}}}},
  {key:'c',name:'At minimum',daily:{vs:{days:{'2026-12-07':7200000}}}}
 ];
 const history=createVsHistoryState({players,week:'2026-12-07',today:'2026-12-11',loadWeek:async week=>{
  calls.push(week);
  return ['a','c','departed'].map(key=>({key,name:'Old name',daily:{vs:{days:{'2026-12-02':1000}}}}));
 }});
 assert.equal(history.flagFor(doc,players[0]),null);
 await history.start();
 assert.deepEqual(players.map(p=>history.flagFor(doc,p)?.className||null),['vs-rank-review-flag',null,null]);
 assert.equal(history.flagFor(doc,{key:'departed'}),null);
 const review=history.flagFor(doc,{...players[0]});
 assert.equal(review.type,'button');
 assert.equal(typeof review.onclick,'function');
 assert.equal(typeof review.onfocus,'function');
 assert.deepEqual(calls,['2026-11-30']);
});

test('roster flags stay off on failed history and recover with a retry',async()=>{
 const doc=duelFixture(),player={key:'a',name:'Member',daily:{vs:{days:{'2026-12-07':1,'2026-12-08':2}}}};
 doc.createElementNS=(ns,tag)=>doc.createElement(tag);
 let attempts=0;
 const history=createVsHistoryState({players:[player],week:'2026-12-07',today:'2026-12-11',
  loadWeek:async()=>{if(!attempts++)throw Error('Offline');return [];}});
 await history.start();assert.equal(history.flagFor(doc,player),null);
 const retry=history.start();assert.equal(history.pending,true);await retry;
 assert.equal(history.flagFor(doc,player).className,'vs-rank-review-flag');
 assert.equal(attempts,2);
});

import {recentPenalties} from '../leadership-penalties.mjs';
test('Leadership history separates automatic, active and reversed penalties and searches translated reasons and both leaders',()=>{
 const data={players:[{key:'1',name:'Álice'},{key:'2',name:'Bob'}],entries:[
  {day:'2026-12-09',playerKey:'1',category:'vs',automatic:true},
  {day:'2026-12-01',playerKey:'2',category:'dm',recordedBy:'Eli',recordedAt:'2026-12-02T00:00Z',reversed:true,reversedBy:'Ray',reversedAt:'2026-12-11T00:00Z'},
  {day:'2026-12-10',playerKey:'1',category:'shield',recordedBy:'Eli',recordedAt:'2026-12-10T01:00Z'},
  {day:'2026-12-11',playerKey:'3',category:'vs',automatic:true}
 ]};
 const find=(filter,query,translate)=>recentPenalties(data,filter,query,translate).map(e=>e.category);
 assert.deepEqual(find('all'),['dm','shield','vs']);
 assert.deepEqual(find('all','eli'),['dm','shield']);
 assert.deepEqual(find('manual','alice'),['shield']);
 assert.deepEqual(find('automatic'),['vs']);
 assert.deepEqual(find('reversed','ray'),['dm']);
 assert.deepEqual(find('all','bouclier',s=>s==='Missing shield'?'Bouclier manquant':s),['shield']);
});

import {standings,summary,selectStandings} from '../leadership-rankings.mjs';
test('AVR search and filters retain alliance ranks and ties, and never count missing scores as zero',()=>{
 const members=['Ána','Bea','Cam','Dee','Eli'].map((name,key)=>({key,name,passportSummary:{},server:'1616',alliance:'NvSP'}));
 const records={
  0:{overall:80,recent:80,lifetime:80,weeks:3,previous:78.6},
  1:{overall:80,recent:90,lifetime:61.4,weeks:2,previous:88},
  2:{overall:0,recent:0,lifetime:0,weeks:1,previous:0},
  3:{overall:50,recent:30,lifetime:87.1,weeks:6,previous:null}
 };
 const rows=standings(members,records);
 assert.equal(rows[0].member.passportSummary,undefined);
 assert.equal(members[0].rating,undefined);
 assert.deepEqual(summary(rows),{rated:4,average:52.5,up:1,down:1,compared:3});
 assert.equal(summary(standings(members,{})).average,null);
 const select=(field,group='all',q='')=>selectStandings(rows,q,field,group);
 assert.deepEqual(select('overall').map(r=>r.rating?.places.overall),[1,1,3,4,undefined]);
 assert.equal(select('overall','all','dee')[0].rating.places.overall,3);
 assert.equal(select('lifetime')[0].member.name,'Dee');
 assert.equal(select('recent')[0].member.name,'Bea');
 assert.equal(select('gain')[0].delta,1.4);
 assert.equal(select('loss')[0].delta,-8);
 assert.equal(select('recent','up','ana')[0].member.name,'Ána');
 assert.equal(select('gain','down').length,1);
 assert.equal(select('overall','new').length,2);
 assert.equal(select('overall','unrated')[0].member.name,'Eli');
 assert.equal(select('overall','all','not present').length,0);
});

import {keys,limits,differences,shares,stateOf} from '../avr-policy.mjs';
test('AVR editor covers every approved field, keeps the 97 point pool and distinguishes stale proposals',async()=>{
 const sql=await fs.readFile(new URL('../supabase/migrations/20261213011201_avr_policy_versions.sql',import.meta.url),'utf8');
 const config=JSON.parse(sql.match(/values\(1,0,'([^']+)'/)[1]);
 assert.deepEqual([...keys].sort(),Object.keys(config).sort());
 for(const k of keys){const [lo,hi]=limits(k);assert.ok(config[k]>=lo&&config[k]<=hi);}
 assert.deepEqual(shares(config).map(r=>r.points),[40,20,15,22]);
 const rules={...config,neutralStorm:1,progressiveWin:1};
 assert.deepEqual(differences(config,rules),['progressiveWin','neutralStorm']);
 assert.deepEqual(differences(rules,config),['progressiveWin','neutralStorm']);
 assert.deepEqual(shares(config),shares(rules));
 const draft={...config,vs:70};
 assert.deepEqual(differences(config,draft),['vs']);
 assert.ok(Math.abs(shares(draft).reduce((s,r)=>s+r.points,0)-97)<1e-8);
 assert.equal(stateOf({base:1},1),'Pending approval');
 assert.equal(stateOf({base:1},2),'Superseded');
 assert.equal(stateOf({base:1,decided:'date'},1),'Declined');
 assert.equal(stateOf({version:1},2),'Previous');
 assert.equal(stateOf({version:2},2),'Live');
});

import {filterSiege} from '../zombie-siege.mjs';
test('Siege filters include a recorded zero, preserve rank and normalize names',()=>{
 const rows=[{name:'One',wave:20},{name:'Thúy',wave:15},{name:'Three',wave:0}];
 assert.deepEqual(filterSiege(rows,'',true),rows.slice(1));
 assert.deepEqual(filterSiege(rows,'thuy',true),[rows[1]]);
 assert.deepEqual(filterSiege(rows,'one',false),[rows[0]]);
 const z={siegePass:1,siegeMiss:1};
 assert.deepEqual(differences({},z),['siegePass','siegeMiss']);
 assert.deepEqual(differences(z,{}),['siegePass','siegeMiss']);
});

test('VS move confirmation updates the home roster and a corrected date restores it without reloading',async()=>{
 const doc=duelFixture(),root=doc.createElement('div'),make=doc.createElement;
 doc.body=make('body');
 doc.createElement=tag=>Object.assign(make(tag),{showModal(){},close(){this.isConnected=false;}});
 const week='2026-12-14',player={key:'test',sourceUid:'3',name:'Member'},rows=[],requests=[];
 const response=(date,confirmed)=>({today:'2026-12-22',notes:[{
  key:'test',uid:'3',name:'Member',revision:2,events:[{date,confirmed,destination:'OTHER',destinationServer:'1616'}]
 }]});
 const view=mountVsMembership(root,{week,ownPlayers:[player],scopeRoot:root,
  initialMoves:Promise.resolve(response(week,false)),onOwnRoster:players=>rows.push(players),
  call:async r=>{requests.push(r);return response(r.players[0].date,true);}
 });
 await new Promise(resolve=>setImmediate(resolve));
 const panel=root.children[0],history=root.children[1];
 const pending=()=>panel.children[1].children[0],reviewed=()=>history.children[1].children[0];
 const row=()=>pending()||reviewed();
 async function edit(date){
  row().children[2].onclick();
  const form=doc.body.children.at(-1).children[0];
  form.children.find(n=>n.textContent==='First affected game day').children[0].value=date;
  await form.onsubmit({preventDefault(){}});
 }
 assert.equal(panel.hidden,false);
 await edit('2026-12-13');
 assert.equal(pending(),undefined);
 assert.equal(panel.hidden,true);
 assert.equal(history.hidden,false);
 assert.equal(row().children[1].children.at(-1).textContent,'Excluded from this VS week');
 assert.equal(row().children[2].textContent,'Edit move');
 view.paint();
 await edit('2026-12-15');
 assert.deepEqual(rows,[[player],[],[player]]);
 assert.deepEqual(requests.map(r=>[r.operation,r.week,r.alliance]),[['confirm',week,'NvSP'],['confirm',week,'NvSP']]);
});
test('Hub excludes remote game images, proxies and external roster snapshot reads',async()=>{
 const read=name=>fs.readFile(new URL('../'+name,import.meta.url),'utf8');
 const policy=(await read('alliance-hub.html')).match(/Content-Security-Policy" content="([^"]+)"/)[1];
 assert.doesNotMatch(policy,/lastwar|lwservers|wsrv\.nl/i);
 assert.match(policy,/img-src 'self' data: blob: https:\/\/[^ ]+\.supabase\.co/);
 assert.doesNotMatch(await read('nvsp-roster-refresh.mjs'),/fetch\(SNAPSHOT_URL/);
 assert.doesNotMatch(await read('vs-opponents.mjs'),/await refreshOpponentPhotos\(prepared\)/);
});

import {createReadQueue,recoverRead} from '../hub-read-queue.mjs';
import {overviewReader} from '../hub-overview-data.mjs';
import {sampleAccess,sampleNow,sampleRead} from './fixtures/hub-overview.mjs';
test('one document budget covers reports, replacement views and optional checks',async()=>{
 const submit=createReadQueue(),seen=[],pause=Promise.withResolvers(),discard=new AbortController();
 const start=(name,options)=>submit(async()=>{seen.push(name);await pause.promise;},options);
 const first=[start('avatar',{secondary:true}),start('permission',{secondary:true}),
  start('planner'),start('trains'),start('cancelled',{signal:discard.signal})];
 const rejected=assert.rejects(first.pop(),{name:'AbortError'});
 discard.abort();
 const rest=[start('other'),start('roster',{firstPage:true})];
 await Promise.resolve();
 assert.deepEqual(seen,['avatar','planner','trains']);
 pause.resolve();
 await Promise.all([...first,...rest,rejected]);
 assert.deepEqual(seen,['avatar','planner','trains','roster','other','permission']);
});
test('only transient visible reads get one retry, without replaying successful weekly components',async()=>{
 clearDirectoryCache();
 const calls=[];
 const reader=overviewReader({access:sampleAccess,now:Date.parse(sampleNow),call:async body=>{
  calls.push(body);
  if(body.kind==='vs-score-editor'&&calls.filter(b=>b.kind===body.kind).length<=2)
   throw Object.assign(Error('Offline'),{transient:true});
  return sampleRead(body);
 }});
 await assert.rejects(reader.get('vs'),/Offline/);
 assert.equal(calls.filter(b=>b.kind==='vs-score-editor').length,2);
 const [summary,details]=await Promise.all([reader.get('vs'),reader.get('targets')]);
 assert.equal(summary.own.days[0].total,762312000);assert.equal(details.rows.length,46);
 assert.equal(calls.filter(b=>b.kind==='vs-score-editor').length,3);
 for(const key of ['vs-opponents','vs-membership','week-get'])
  assert.equal(calls.filter(b=>(b.kind||b.profileOperation)===key).length,1);
 assert.equal(calls.filter(b=>b.duelView).length,2);
 reader.close();
 for(const [error,visible] of [[{status:401},true],[{status:403},true],[{transient:true},false]]){
  let count=0;
  await assert.rejects(recoverRead(async()=>{count++;throw Object.assign(Error('Stopped'),error);},{visible:()=>visible}),/Stopped/);
  assert.equal(count,1);
 }
 clearDirectoryCache();
});
test('switching identity discards a delayed score and short-circuits queued private work',async()=>{
 let active=true,expirations=0;
 const result=Promise.withResolvers(),started=Promise.withResolvers();
 const reader=overviewReader({access:sampleAccess,now:Date.parse(sampleNow),
  currentSession:()=>active,onExpired:()=>{expirations++;reader.close();},
  call:async()=>{started.resolve();return result.promise;}});
 const job=reader.get('meteorite');
 await started.promise;
 active=false;result.resolve(sampleRead({operation:'meteorite'}));
 await assert.rejects(job,/Access denied/);
 await assert.rejects(reader.get('meteorite'),/Unavailable/);
 assert.equal(expirations,1);
});
test('duplicate or missing pages and the wrong week never become the next score grid',async()=>{
 const week='2026-12-14',request=directoryRequest({week,rosterOnly:true,duelOnly:true});
 const read=async body=>sampleRead(body);
 clearDirectoryCache();
 for(const corrupt of [
  ()=>[],
  rows=>[{...rows[0],key:'m0'},...rows.slice(1)],
  rows=>[{...rows[0],daily:{vs:{week:'2026-12-07'}}},...rows.slice(1)]
 ]){
  const bad=async body=>body.page===1?corrupt(sampleRead(body)):read(body);
  await assert.rejects(readDirectory(bad,request),/Incomplete roster/);
 }
 assert.equal((await readDirectory(read,request)).length,46);
 const denied=async()=>{throw Object.assign(Error('Access denied'),{status:403});};
 await assert.rejects(readDirectory(denied,request,true),/Access denied/);
 await assert.rejects(readDirectory(denied,request),/Access denied/);
 clearDirectoryCache();
});
test('a direct VS request can take over an interrupted overview read',async()=>{
 const week='2026-12-14',request=directoryRequest({week,rosterOnly:true,duelOnly:true});
 const held=Promise.withResolvers(),calls=[];
 clearDirectoryCache();
 const first=readDirectory(()=>held.promise,request);
 const second=readDirectory(async body=>{calls.push(body.page);return sampleRead(body);},request);
 held.reject(new DOMException('View closed','AbortError'));
 await assert.rejects(first,{name:'AbortError'});
 assert.equal((await second).length,46);
 assert.deepEqual(calls,[0,1]);
 clearDirectoryCache();
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync,readdirSync} from 'node:fs';
import {plannerIdentity,plannerRequest,plannerRoute,plannerPath,inboxRequest} from '../pvp-events-beta.mjs';
import {supplementalHistory} from '../deployment/nvsp-history.mjs';
import {newBattle} from '../battle-core.mjs';

const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const folder=new URL('../vendor/nvsp/',import.meta.url);
// The planner is built from the NovaPVP source (npm run build:portal) and copied with deployment/update-nvsp.mjs.
const chunk=prefix=>'vendor/nvsp/'+readdirSync(folder).find(f=>f.startsWith(prefix+'-')&&f.endsWith('.js'));
const allCode=()=>readdirSync(folder).filter(f=>f.endsWith('.js')).map(f=>read('vendor/nvsp/'+f)).join('\n');
test('only one PvP destination and both previous shortcuts redirect to the same board',()=>{
 const shell=read('alliance-hub.html'),hub=read('alliance-hub.js');
 assert.ok(shell.includes('aria-label="Canyon/Desert Storm"'));
 assert.ok(read('hub-navigation.mjs').includes("pvp:['Canyon/Desert Storm'"));
 assert.equal(shell.match(/data-hub-view="pvp"/g).length,1);
 assert.doesNotMatch(shell,/data-hub-view="(battles|storm)"/);
 assert.match(hub,/view==='storm'\|\|view==='battles'/);
 assert.doesNotMatch(hub,/registerFeature\('(storm|battles)'/);
 assert.match(hub,/registerFeature\('pvp','setupPvpEvents'/);
 assert.match(plannerPath,/^\.\/vendor\/nvsp\//);
 for(const tab of ['board','members','stats'])assert.equal(profileRoute({tab}),'#/'+tab);
 assert.equal(profileRoute({tab:'../admin'}),null);
 assert.equal(plannerRoute('#pvp/view/abc-123'),'#/view/abc-123');
 assert.equal(plannerRoute('#pvp/view/../../admin'),'#/board');
});
test('only portal identities with event permission may submit changes',()=>{
 const reader=plannerIdentity({role:'leader',events:false},'fr');
 assert.equal(reader.role,'viewer');
 assert.equal(plannerIdentity({role:'master',events:true},'pt').language,'pt-BR');
 assert.equal(plannerIdentity({role:'master',events:true}).role,'admin');
 assert.throws(()=>plannerRequest({type:'save',revision:1,patch:{}},reader));
 assert.throws(()=>plannerRequest({type:'admin'},reader));
 const req=plannerRequest({type:'load',action:'hub-staff-save',staffEmail:'forged'},reader);
 assert.equal(req.kind,'nvsp-draft');assert.equal(req.action,'hub-content-list');assert.ok(!req.staffEmail);
 const editor=plannerIdentity({events:true});
 assert.equal(plannerRequest({type:'save',revision:1,patch:{settings:{}}},editor).action,'hub-content-save');
});
test('all lazy imports, maps and fonts are local and no external Beta session or database remains',()=>{
 for(const file of readdirSync(folder).filter(s=>/\.(?:m?js|css|html)$/.test(s))){
  const src=read('vendor/nvsp/'+file);
  assert.doesNotMatch(src,/supabase\.co|sb_publishable_|\.auth\.(signIn|signOut)|\.from\(`profiles`|nvsp-draft\.novapvp\.workers\.dev/);
  for(const [,path] of src.matchAll(/(?:from\s*["'`]|import\(["'`]|url\(|(?:src|href)=["']|img:`)\.\/([\w.-]+\.(?:m?js|woff2?|png|jpg|css))/g)){
   assert.ok(existsSync(new URL(path,folder)),file+' refers to absent '+path);
  }
 }
 for(const file of ['canyon_storm.jpg','desert_storm.jpg'])assert.ok(readFileSync(new URL('maps/'+file,folder)).length>100000);
 assert.match(allCode(),/pvp-share\.html#/);
 assert.match(read(chunk('Board')),/map\/\$\{/);
});
test('offline supplement only carries game fields and requires exact event agreement',()=>{
 const event={...newBattle('a','canyon','2026-12-10',{A:'15:00'}),status:'done'};
 const sql=supplementalHistory({version:1,events:{a:event},settings:{},players:{123:{name:'A',uid:'123',email:'private',heroPower:51}},audit:[{id:'a',action:'login',user:'private'}]});
 const src=JSON.parse(Buffer.from(sql.match(/decode\('([^']+)'/)[1],'base64'));
 assert.deepEqual(src.players['123'],{heroPower:51});assert.deepEqual(src.audit,[]);
 assert.match(sql,/doc\.events<>source/);assert.match(sql,/doc\.revision<>1/);
});

import {profileRoute} from '../pvp-events-beta.mjs';
import {summary} from '../player-pvp.mjs';
import {createStormPanel} from '../player-pvp-loader.mjs';
import {runInNewContext} from 'node:vm';
test('profile scores include recorded zero and exclude missing, overlapping and unfinished records',()=>{
 const done={status:'done'};
 assert.deepEqual(summary([{...done,score:0,presence:'attended'},{...done,score:321},
  {...done,presence:'noShow',score:null},{...done,presence:'withdrew'},
  {...done,presence:'attended',score:999,conflict:true},{status:'planning',score:123}]),
  {attended:1,absent:1,scored:2,average:161,best:321});
 assert.equal(summary([done]).average,null);
 assert.equal(summary([{...done,score:0}]).best,0);
});
test('overview and tab share one request per player, allow retry and refresh, and link to local routes only',async()=>{
 let requests=0;
 const {read}=createStormPanel(async input=>{
  assert.deepEqual(input,{action:'hub-content-list',kind:'nvsp-player',playerKey:'fixture'});
  if(++requests===1)return [];
  return {uid:'123',events:[]};
 },'fixture');
 await assert.rejects(read());
 await Promise.all([read(),read()]);assert.equal(requests,2);
 await read(true);assert.equal(requests,3);
 assert.equal(profileRoute({player:'123'}),'#/player/123');
 assert.equal(profileRoute({event:'cs-2'}),'#/board/cs-2');
 assert.equal(profileRoute({player:'../../admin'}),null);
});
test('frame inherits the hub theme and palette before paint and follows changes in place',()=>{
 const root={dataset:{},style:{setProperty(k,v){this[k]=v;}}},host={dataset:{hubTheme:'light'}};
 const palette=Object.assign(['--portal-text','--other'],{getPropertyValue:()=>host.dataset.hubTheme});
 const parent={location:{origin:'https://portal.example'},document:{documentElement:host},getComputedStyle:()=>palette,
  addEventListener(key,fn){this[key]=fn;},removeEventListener(key){delete this[key];}};
 const window={addEventListener(k,fn){this[k]=fn;}};
 runInNewContext(read('vendor/nvsp/portal/theme.js'),{parent,location:parent.location,window,document:{documentElement:root}});
 assert.equal(root.dataset.hubTheme,'light');
 assert.equal(root.style['--portal-text'],'light');assert.equal(root.style['--other'],undefined);
 host.dataset.hubTheme='dark';parent['nova-theme-change']();
 assert.equal(root.dataset.hubTheme,'dark');
 window.pagehide({persisted:false});assert.equal(parent['nova-theme-change'],undefined);
 assert.match(read('vendor/nvsp/index.html'),/theme\.js[\s\S]+light\.css[\s\S]+index-.*\.js/);
});

test('every planner language has the full English key set and preserves template fields',()=>{
 const dictionary=prefix=>{
  const file=readdirSync(folder).find(f=>f.startsWith(prefix+'-')&&f.endsWith('.js'));
  const source=read('vendor/nvsp/'+file);
  const catalog=prefix==='dates'?source.slice(source.indexOf('var _={"app.name"'),source.indexOf('},v=`modulepreload`')):source;
  const entries=catalog.matchAll(/"([\w.-]+)":`((?:\\.|[^`])*)`/g);
  return Object.fromEntries(Array.from(entries,([,key,value])=>[key,value]));
 };
 const en=dictionary('dates'),keys=Object.keys(en);
 assert.ok(keys.length>=1147);
 const fields=value=>[...new Set(value.match(/\{\w+\}/g))].sort();
 for(const code of ['de','es','fr','pt-BR','ko','vi','ar','zh-CN','zh-TW']){
  const dict=dictionary(code);
  for(const key of keys){
   assert.ok(dict[key]?.trim(),code+' missing '+key);
   assert.deepEqual(fields(dict[key]),fields(en[key]),code+' '+key);
  }
 }
});

import {createHash} from 'node:crypto';
test('planner code and recognition assets are local and pinned independently of Beta',()=>{
 const csp=read('vendor/nvsp/index.html');
 assert.match(csp,/script-src 'self' 'wasm-unsafe-eval';/);
 assert.match(csp,/connect-src 'self' data: blob:;/);
 assert.match(csp,/img-src 'self' data: blob:;/);
 const client=read(chunk('src'));
 assert.doesNotMatch(client,/cdn\.jsdelivr\.net/);
 assert.match(client,/workerPath:new URL\(["`]\.\/worker\.min\.js["`],import\.meta\.url\)/);
 const assets=JSON.parse(read('vendor/nvsp/ocr-assets.json'));
 for(const filename of ['worker.min.js',...['eng','kor','chi_sim','vie'].map(x=>x+'.traineddata.gz'),
  ...['','-simd','-relaxedsimd'].map(x=>'tesseract-core'+x+'-lstm.wasm.js')]){
  const hash=createHash('sha256').update(readFileSync(new URL(filename,folder))).digest('hex');
  assert.equal(hash,assets[filename].sha256);
 }
});

import {serverClock} from '../hub-clocks.mjs';
import {participation} from '../player-pvp.mjs';
test('server clock uses the fixed game offset through midnight and seasonal clock changes',()=>{
 for(const [utc,expected] of [['2026-12-12T06:12:00Z','12 04 12'],['2026-06-12T02:00:00Z','12 00 00'],['2026-01-01T01:59:00Z','31 23 59']]){
  const parts=Object.fromEntries(serverClock.formatToParts(new Date(utc)).map(({type,value})=>[type,value]));
  assert.equal([parts.day,parts.hour,parts.minute].join(' '),expected);
 }
 assert.match(read('alliance-hub.html'),/SERVER · UTC−2/);
});
test('only confirmed attendance determines percentage and personal outcomes',()=>{
 const done={status:'done'};
 const p=participation([{...done,presence:'attended',score:10,outcome:'win',lane:'start'},
  {...done,presence:'noShow',outcome:'loss',lane:'sub'},{...done,presence:'withdrew'},
  {...done,score:0},{...done,conflict:true,score:555,presence:'attended'},{status:'planning',lane:'start'}]);
 assert.deepEqual([p.rate,p.starters,p.subs,p.wins,p.losses],[50,1,1,1,0]);
 assert.deepEqual(p.scores.map(e=>e.score),[0,10]);
 assert.equal(participation([done]).rate,null);
});
test('roster-only polling asks the store for roster changes only',()=>{
 assert.equal(plannerRequest({type:'load',rosterRevision:4},{}).rosterRevision,4);
});
test('member management stays in the hub, with a single language and event time control',()=>{
 const members=read(chunk('Members')),code=allCode();
 assert.doesNotMatch(members,/members\.refresh|members\.rankAria|member\.kick|member\.rejoin|members\.demoLoad|lwservers\.com/);
 assert.match(code,/nvsp:member/);assert.match(code,/nvsp:roster/);
 assert.match(read('nova-bounty-review.js'),/showDirectoryProfile\(event.detail,'pvp'\)/);
});

test('Storm data starts before the renderer resolves and is shared across fast tab switches',async()=>{
 let resolveRenderer,resolveHistory,loads=0,requests=0;
 const painted=[];
 const panel=createStormPanel(()=>{
  requests++;
  return new Promise(resolve=>{resolveHistory=resolve;});
 },'one',{load:()=>{
  loads++;
  return new Promise(resolve=>{resolveRenderer=resolve;});
 }});
 assert.equal(loads+requests,0);
 panel.warm();
 const overview={isConnected:true},tab={isConnected:true};
 const first=panel.mount(overview,{}),second=panel.mount(tab,{});
 await Promise.resolve();
 assert.equal(loads,1);assert.equal(requests,1);
 overview.isConnected=false;
 resolveRenderer({renderProfile:async(root,options,history)=>painted.push([root,await history])});
 const data={uid:'1',events:[]};
 resolveHistory(data);
 await Promise.all([first,second]);
 assert.deepEqual(painted,[[tab,data]]);
 assert.equal(requests,1);
});
test('history expires per open profile and Refresh cannot fall back to an outdated score',async()=>{
 let time=0,requests=0;
 const call=async({playerKey})=>{
  requests++;
  if(requests===4)throw Error('offline');
  return {uid:playerKey,events:[{score:requests}]};
 };
 const panel=createStormPanel(call,'first',{now:()=>time});
 const first=await panel.read();
 time=19999;assert.equal(await panel.read(),first);
 const other=createStormPanel(call,'second',{now:()=>time});
 assert.equal((await other.read()).uid,'second');
 time=20000;assert.equal((await panel.read()).events[0].score,3);
 await Promise.all([assert.rejects(panel.read(true),/offline/),assert.rejects(panel.read(),/offline/)]);
 assert.equal((await panel.read()).events[0].score,5);
});
test('a failed renderer can retry without repeating a successful player read',async()=>{
 let requests=0,loads=0;
 const panel=createStormPanel(async()=>{requests++;return {uid:'a',events:[]};},'a',{load:async()=>{
  if(!loads++)throw Error('offline');
  return {renderProfile:async(root,options,history)=>{root.result=await history;}};
 }});
 const root={isConnected:true};
 await assert.rejects(panel.mount(root,{}),/offline/);
 await panel.mount(root,{});
 assert.equal(root.result.uid,'a');assert.equal(requests,1);
});

import {squadStrength, squadPowerRows} from '../squad-power-summary.mjs';

test('each average uses its own assigned players before total rounding', () => {
 const team = {start:[61000000,64800000], sub:[40000000,50000000,60000001]};
 const values = squadStrength(team, value => ({value, estimated:false}));
 assert.equal(values.start.average, 62900000);
 assert.equal(values.sub.average, 150000001 / 3);
 assert.equal(values.total, 275800001);
 const rows = squadPowerRows(values, 'en', 'Team total', String);
 assert.deepEqual(rows.map(([label])=>label), ['Total starters','Avg starters','Total subs','Avg subs','Team total']);
 assert.deepEqual(rows.map(([,value])=>value), ['125800000','62900000','150000001',String(150000001 / 3),'275800001']);
});

test('empty lanes show a dash and estimates stay with the affected lane and team total', () => {
 const format = value => value === null ? '–' : String(value);
 const valuesFor = team => squadPowerRows(
  squadStrength(team, value => ({value, estimated:value === 50})), 'en', 'Team total', format
 ).map(([,value]) => value);
 assert.deepEqual(valuesFor({start:[40,50], sub:[]}), ['≈ 90','≈ 45','0','–','≈ 90']);
 assert.deepEqual(valuesFor({start:[], sub:[40,50]}), ['0','–','≈ 90','≈ 45','≈ 90']);
 assert.deepEqual(valuesFor({start:[70], sub:[50]}), ['70','70','≈ 50','≈ 50','≈ 120']);
 assert.deepEqual(valuesFor({start:[], sub:[]}), ['0','–','0','–','0']);
});

test('Storm slots use 24-hour controls in both modes regardless of browser clock',async()=>{
 const {stormTime}=await import('../storm-time.mjs');
 assert.match(read(chunk('index')),/stormTime\(/,'Retain 24-hour slots when updating NovaPVP');
 const jsx=(type,props)=>({type,...props});
 for(const locale of ['en-US','en-GB','de','ar','zh-TW']){
  let time='15:05';
  const fields=()=>stormTime({jsx,jsxs:jsx},time,'Storm 1',value=>time=value,locale).children;
  const [h,,m]=fields();
  assert.equal(h.value,'15');assert.equal(m.value,'05');
  assert.equal(h.children.length,24);assert.equal(m.children.length,60);
  assert.equal(h.children[0].value,'00');assert.equal(h.children[23].value,'23');
  assert.notEqual(h['aria-label'],m['aria-label']);
  h.onChange({target:{value:'00'}});assert.equal(time,'00:05');
  fields()[2].onChange({target:{value:'59'}});assert.equal(time,'00:59');
  fields()[0].onChange({target:{value:'23'}});assert.equal(time,'23:59');
 }
});

test('upload inbox requests pass only known operations and fields',()=>{
 const reader=plannerIdentity({role:'leader',events:false}),editor=plannerIdentity({events:true});
 const list=plannerRequest({type:'inbox',operation:'inbox',args:{staffEmail:'forged',action:'hub-staff-save'}},reader);
 assert.deepEqual(list,{action:'hub-content-list',kind:'nvsp-inbox',operation:'inbox'});
 assert.throws(()=>plannerRequest({type:'inbox',operation:'inbox-mark',args:{id:'x',state:'applied'}},reader));
 assert.throws(()=>inboxRequest({operation:'drop-table'},editor));
 const mark=plannerRequest({type:'inbox',operation:'inbox-mark',args:{id:'a',state:'applied',target:{eventId:'e1',team:'A',extra:1},staffEmail:'forged'}},editor);
 assert.deepEqual(mark,{action:'hub-content-save',kind:'nvsp-inbox',operation:'inbox-mark',id:'a',state:'applied',target:{eventId:'e1',team:'A'}});
 const key=plannerRequest({type:'inbox',operation:'key-create',args:{label:'x'.repeat(80),days:'30'}},editor);
 assert.equal(key.label.length,60);assert.equal(key.days,30);assert.equal(key.action,'hub-content-save');
});

import {plannerPhoto} from '../pvp-events-beta.mjs';
test('planner photos use the authorized member lookup and hand over image bytes only',async()=>{
 const image=new Blob(['x'],{type:'image/png'}),asked=[];
 const call=async input=>{asked.push(input);return input.uid==='gone'?{}:{key:'k1',name:'A'};};
 const rows=[{current:false,slot:1,copy:'https://files.example/old'},{current:true,slot:2,copy:'https://files.example/other'},{current:true,slot:1,copy:'https://files.example/now'}];
 const fetched=[],options={call,photos:async key=>{assert.equal(key,'k1');return rows;},fetcher:async(url,init)=>{fetched.push([url,init.credentials,init.redirect]);return new Response(image);}};
 const photo=await plannerPhoto('123',options);
 assert.equal(photo.type,'image/png');
 assert.deepEqual(asked,[{action:'hub-content-list',kind:'nvsp-draft',operation:'member',uid:'123'}]);
 assert.deepEqual(fetched,[['https://files.example/now','omit','error']]);
 assert.equal(await plannerPhoto('gone',options),null);
 assert.equal(await plannerPhoto('123',{...options,photos:async()=>[]}),null);
 assert.equal(await plannerPhoto('123',{...options,fetcher:async()=>new Response(new Blob(['<p>'],{type:'text/html'}))}),null);
 await assert.rejects(plannerPhoto('123',{...options,fetcher:async()=>new Response('',{status:400})}));
 await assert.rejects(plannerPhoto('../admin',options));
 assert.equal(fetched.length,1);
 assert.match(allCode(),/IntersectionObserver/);
});

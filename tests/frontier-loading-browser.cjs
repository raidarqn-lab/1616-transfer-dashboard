// Synthetic desk and directory. Intercept all requests before navigating.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const {setTimeout:delay}=require('node:timers/promises');
const baseline=!!process.env.FRONTIER_BASE,size=baseline?1000:4000,total=27601;
// FRONTIER_BASE=1 uses the working branch's HEAD. A previous commit also
// works for replay after release. A saved Lucide script can model a warm CDN.
const oldFiles=new Map();
if(baseline){
 const ref=process.env.FRONTIER_BASE==='1'?'HEAD':process.env.FRONTIER_BASE;
 assert.match(ref,/^(HEAD|[0-9a-f]{7,40})$/);
 for(const file of ['live.html','frontier-directory.mjs','frontier-desk.css','live-session-state.js','supabase-transport.mjs','player-alt.mjs']){
  oldFiles.set(file,execFileSync('git',['show',ref+':'+file],{maxBuffer:4*1024*1024}));
 }
}
const user={id:'fixture@example.test',email:'fixture@example.test',name:'Willow',role:'admin'};
const id=i=>1000000000000+i;
const directory=Array.from({length:total},(_,i)=>({
 id:id(i),name:'Player '+((i*7919)%total+1),general:i>=84,
 server:String(1605+i%32),alliance:'Test',allianceRank:'R2',power:i%3?130.123:null,profession:98,
 kills:150000+i,aliases:i===total-1?['Café Comet']:[],sourceUid:String(id(i)+100000),
 status:i>=84?'Contacted':'Pending',seat:'White',confirmedSeat:'',_rev:5,
 history:[{text:'Source snapshot '+('record '.repeat(97)),when:'2026-12-03T17:30:00Z'}]
}));
const snapshot={identity:user,members:[user],revision:5,players:directory.slice(0,84),role:user.role,access:{},memberRev:1,
 preferences:{},pings:[],shared:{},questions:[],resetRequests:[],contactsDeferred:true};
function pageOf(cursor,revision){
 const key=cursor.startsWith('fd2:')?JSON.parse(cursor.slice(4))[0]:cursor;
 const start=key?Number(key)-id(0)+1:0,end=start+size;
 assert.ok(start>=0&&start%size===0&&start<total);
 const after=String(id(end-1)),ahead=end+size<total?String(id(end+size-1)):null;
 return {players:directory.slice(start,end).filter(p=>p.general),revision,role:user.role,
  next:end>=total?null:baseline||!ahead?after:'fd2:'+JSON.stringify([after,ahead])};
}
async function setup(browser,{mobile=false,scenario=null}={}){
 const page=await browser.newPage({serviceWorkers:'block',viewport:mobile?{width:390,height:844}:{width:1440,height:930},hasTouch:mobile,reducedMotion:mobile?'no-preference':'reduce'});
 page.setDefaultTimeout(35000);
 const errors=[],calls=[];
 let inflight=0,peak=0;
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 await page.addInitScript(phone=>{
  localStorage.setItem('nova-portal-theme',phone?'dark':'light');
  sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'fixture',leaderEmail:'fixture@example.test',role:'r4'}}));
  localStorage.setItem('nova-portal-language','en');
 },mobile);
 await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin==='https://desk.test'){
   const name=url.pathname.slice(1),file=path.resolve(name);
   if(!file.startsWith(process.cwd()+path.sep)||!fs.existsSync(file))return route.abort();
   // The Settings button also checks a fixed owner address. Substitute only that
   // UI constant for this synthetic owner, keeping all permission checks in place.
   if(name==='live.html'&&scenario?.owner)return route.fulfill({contentType:'text/html',
    body:fs.readFileSync(file,'utf8').replace(/const ownerEmail='[^']+'/,"const ownerEmail='"+user.email+"'")});
   if(/\.m?js$/.test(name)&&!scenario)await delay(60);
   return route.fulfill(oldFiles.has(name)?{body:oldFiles.get(name),contentType:name.endsWith('.html')?'text/html':name.endsWith('.css')?'text/css':'text/javascript'}:{path:file});
  }
  if(url.hostname==='unpkg.com'){
   await delay(60);
   if(process.env.FRONTIER_LUCIDE&&url.pathname.endsWith('/lucide.js'))return route.fulfill({path:process.env.FRONTIER_LUCIDE});
   return route.abort();
  }
  if(!url.hostname.endsWith('.supabase.co'))return route.abort();
  if(req.method()==='OPTIONS')return route.fulfill({headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST'}});
  if(req.method()!=='POST')return route.abort();
  const body=req.postDataJSON(),action=body.action||url.pathname.split('/').at(-1);
  calls.push(action);peak=Math.max(peak,++inflight);
  try{
   await delay(scenario?30:350);
   let json;
   if(action==='live.load'){
    if(body.sinceRevision!==undefined){
     assert.equal(body.sinceRevision,5);
     assert.equal(scenario?.refresh,true);
     const player={...directory.at(-1),aliases:['New alias'],_rev:7};
     json={ok:true,data:{...snapshot,revision:7,contactsDeferred:false,delta:true,players:[player],
      playerIds:[...snapshot.players.map(p=>p.id),player.id]}};
    }else{
     assert.equal(body.deferContacts,true);
     json={ok:true,data:scenario?{...snapshot,revision:scenario.revision,players:scenario.players||snapshot.players}:snapshot};
    }
   }else if(action==='live.contacts'){
    if(scenario)json=await scenario.next(body);
    else{
     assert.equal(body.revision,5);
     json={ok:true,data:pageOf(body.cursor,body.revision)};
    }
   }else if(action==='applicants.toolkit.check')json={ok:true,data:{checked:0}};
   else if(action==='player-photos')json={photos:[]};
   else if(action==='live.save'){
    assert(body.changes.every(c=>c.kind==='members'));
    json={ok:true,data:{revision:6,events:body.changes}};
   }else if(action==='hub-messenger-list')json={accounts:[{id:2,accountType:'applicant_messenger',playerName:'Mesa',username:'mesa',state:'active'}]};
   else if(action==='hub-report-list')json={accounts:[{id:3,displayName:'Cove',username:'cove',active:true}]};
   else throw Error('Unexpected API request '+action);
   return await route.fulfill({json,headers:{'Access-Control-Allow-Origin':'*'}});
  }catch(error){errors.push(error.message);console.error(error.message);await route.abort();}
  finally{inflight--;}
 });
 const nav=key=>page.locator('[data-view="'+key+'"]:visible').first();
 const row=pid=>page.locator('[data-view-player="'+pid+'"]:visible').first();
 const started=Date.now();
 await page.goto('https://desk.test/live.html',{waitUntil:'commit'});
 await nav('directory').waitFor({timeout:8500}).catch(async error=>{console.error(await page.locator('#live-loading').textContent({timeout:500}).catch(()=>''));throw error;});
 const navMs=Date.now()-started,initial=calls.slice();
 if(!baseline){
  assert(!calls.some(action=>action.startsWith('hub-')));
  assert(await nav('directory').locator('svg.lucide-book-user').isVisible());
  const missing=await page.locator('.side-rail button:visible').evaluateAll(buttons=>buttons.filter(button=>
   !(button.querySelector('svg')?.getBoundingClientRect().width||button.innerText.trim())
  ).map(button=>button.getAttribute('aria-label')));
  assert.deepEqual(missing,[],'every visible navigation control has an icon or label');
 }
 assert(await nav('directory').isEnabled());
 assert(!calls.includes('live.contacts'));
 return {page,nav,row,calls,errors,navMs,initial,peak:()=>peak};
}
async function measure(browser){
 const {page,nav,row,calls,errors,navMs,initial,peak}=await setup(browser);
 const start=Date.now();
 await nav('directory').click();
 if(!baseline)await page.locator('[data-directory-preview] tbody tr:visible').first().waitFor();
 const firstRowsMs=Date.now()-start;
 await page.locator('[data-view-player]:visible').first().waitFor();
 const directoryMs=Date.now()-start;
 assert.match(await page.locator('[data-results]').innerText(),/^27601\b/);
 const table=page.locator('[data-list] table.roster-table').first();
 assert.equal(Number(await table.getAttribute('data-kills-total')),directory.reduce((sum,p)=>sum+p.kills,0));
 assert.equal(Number(await table.getAttribute('data-power-unknown')),directory.filter(p=>p.power===null).length);
 const search=page.locator('.tools input');
 const t=Date.now();
 await search.fill('cafe comet');
 await row(id(total-1)).waitFor();
 const searchMs=Date.now()-t;
 assert.equal(await page.locator('[data-view-player]:visible').count(),1);
 await search.fill('no such contact');
 await page.locator('[data-list] .empty:visible').waitFor();
 const again=Date.now();
 await search.fill('cafe comet');
 await row(id(total-1)).waitFor();
 const repeatMs=Date.now()-again;
 console.log(JSON.stringify({baseline,navMs,firstRowsMs:baseline?directoryMs:firstRowsMs,directoryMs,searchMs,repeatMs,requests:calls.length,peak:peak(),initial,saves:calls.filter(a=>a==='live.save').length,loads:calls.filter(a=>a==='live.load').length,pages:calls.filter(a=>a==='live.contacts').length,other:calls.filter(a=>!a.startsWith('live.'))}));
 assert.equal(calls.filter(a=>a==='live.load').length,baseline?2:1);
 assert.equal(calls.filter(a=>a==='live.contacts').length,Math.ceil(total/size));
 assert(peak()<=2);
 const show=async account=>{
  await row(account.id).press('Enter');
  const name=page.locator('.profile-popup [data-name]:visible');
  await name.waitFor({timeout:4000});
  assert.equal(await name.innerText(),account.name);
  await page.locator('.profile-popup .profile-close').click();
  assert.equal(await search.inputValue(),account.aliases.length?'cafe comet':'');
  if(!baseline)assert(await row(account.id).evaluate(el=>el===document.activeElement));
 };
 await show(directory.at(-1));
 await page.locator('.roster-search-clear').click();
 assert(await search.evaluate(el=>el===document.activeElement));
 await page.locator('.roster-pager:visible').first().getByRole('button',{name:'Next',exact:true}).click();
 const next=directory.find(p=>p.name==='Player 26');
 await row(next.id).waitFor({timeout:4000});
 await nav('overview').click();
 await nav('directory').click();
 await row(next.id).waitFor({timeout:4000});
 await show(next);
 assert.equal(calls.filter(a=>a==='live.contacts').length,Math.ceil(total/size));
 assert.deepEqual(errors,[]);
 await page.close();
}
async function accountLists(browser){
 const {page,nav,calls,errors}=await setup(browser,{scenario:{revision:5,owner:true}});
 page.setDefaultTimeout(3500);
 await nav('settings').click();
 const tab=name=>page.locator('[data-settings-tab="'+name+'"]');
 assert(!calls.some(a=>a.startsWith('hub-')));
 await tab('access').click();
 await page.locator('#invite-role option[value="applicant_messenger"]').waitFor({state:'attached'});
 await page.locator('#invite-role').selectOption('applicant_messenger');
 await page.getByText('Mesa',{exact:true}).waitFor();
 assert(!calls.includes('hub-report-list'));
 await tab('reports').press('Enter');
 await page.getByText('Cove',{exact:true}).waitFor();
 await tab('access').click();
 await page.getByText('Mesa',{exact:true}).waitFor();
 assert.deepEqual(calls.filter(a=>a.startsWith('hub-')),['hub-messenger-list','hub-report-list']);
 assert.deepEqual(errors,[]);
 await page.close();
}
async function recovery(browser){
 // Hold a real page open while the user searches, navigates and retries.
 const waits=Object.fromEntries(['cancel','switch','search','timeout'].map(mode=>[mode,{started:Promise.withResolvers(),hold:Promise.withResolvers()}]));
 const requests=[];
 const scenario={revision:5,mode:'cancel',async next({cursor,revision}){
  requests.push([this.mode,cursor,revision]);
  const batch=(players,next,role=user.role)=>({ok:true,data:{players,next,role,revision}});
  if(cursor==='')return batch([{...directory[84],id:'lw-1111222233334444',name:this.mode==='fixed'?'Final contact':'Obsolete contact'}],'101');
  assert.equal(cursor,'101');
  const blocked=waits[this.mode];
  if(blocked){blocked.started.resolve();await blocked.hold.promise;return batch([directory[85]],null);}
  if(this.mode==='denied')return {ok:false,error:'Access denied'};
  if(this.mode==='role')return batch([directory[85]],null,'support');
  if(this.mode==='stale'){
   this.mode='fixed';this.revision++;
   this.players=[{...snapshot.players[0],name:'Renamed applicant',_rev:6},...snapshot.players.slice(2)];
   return {ok:true,data:{retry:true}};
  }
  return batch([{...directory[85],id:'7111222233334444',name:'Another contact',aliases:{}}],null);
 }};
 const {page,nav,row,calls,errors}=await setup(browser,{mobile:true,scenario});
 page.setDefaultTimeout(4000);
 const panel=page.locator('[data-directory-progress]'),search=page.locator('.tools input');
 const assertNoPartial=async()=>{
  assert.equal(await page.locator('[data-view-player]:visible').count(),0);
  assert.equal(await page.locator('[data-directory-preview] tr').count(),0);
 };
 for(const mode of ['cancel','switch','search']){
  scenario.mode=mode;
  await nav('directory').tap();
  await panel.waitFor();
  assert.equal(await page.locator('dialog[open]').count(),0);
  await Promise.race([waits[mode].started.promise,delay(3500,null,{ref:false}).then(()=>{throw Error('Second page did not start')})]);
  assert(!await page.locator('[data-add-general]').isVisible());
  await search.fill(directory[1].name);
  await panel.getByText(directory[1].name,{exact:true}).first().waitFor();
  assert(!await page.locator('.view-toolbar').isVisible());
  assert(await nav('overview').isEnabled());
  await search.fill('obsolete');
  await panel.getByText('Obsolete contact',{exact:true}).waitFor();
  assert(await search.evaluate(el=>el===document.activeElement));
  if(mode==='cancel')await panel.getByRole('button',{name:'Cancel'}).tap();
  else if(mode==='switch')await nav('overview').tap();
  else await page.keyboard.press('Escape');
  waits[mode].hold.resolve();
  await assertNoPartial();
 }
 // Keep the last page unresolved and advance just the no-progress watchdog.
 scenario.mode='timeout';
 await page.evaluate(()=>{
  const start=window.setTimeout;
  window.setTimeout=(fn,ms,...args)=>start(fn,ms===20000?700:ms,...args);
 });
 await panel.getByRole('button',{name:'Retry'}).tap();
 await panel.getByRole('button',{name:'Retry'}).waitFor();
 assert.equal(requests.filter(([name])=>name==='timeout').length,2);
 await assertNoPartial();
 waits.timeout.hold.resolve();
 for(const mode of ['denied','role']){
  scenario.mode=mode;
  await panel.getByRole('button',{name:'Retry'}).tap();
  await panel.getByRole('button',{name:'Retry'}).waitFor();
  await assertNoPartial();
  assert.equal(requests.filter(([name])=>name===mode).length,2);
 }
 scenario.mode='stale';
 await search.fill('contact');
 await panel.getByRole('button',{name:'Retry'}).tap();
 await row('lw-1111222233334444').waitFor();
 assert.equal(await search.inputValue(),'contact');
 assert.match(await row('lw-1111222233334444').innerText(),/Final contact/);
 assert.equal(await panel.isVisible(),false);
 assert.equal(await page.locator('[data-view-player]:visible').count(),2);
 assert.deepEqual(requests.slice(-4),[['stale','',5],['stale','101',5],['fixed','',6],['fixed','101',6]]);
 assert.equal(calls.filter(a=>a==='live.load').length,2);
 for(const [id,name] of [['lw-1111222233334444','Final contact'],['7111222233334444','Another contact']]){
  await row(id).tap();
  assert.equal(await page.locator('.profile-popup [data-name]:visible').innerText(),name);
  await page.locator('.profile-popup .profile-close').tap();
  assert(await row(id).evaluate(el=>el===document.activeElement));
 }
 await page.locator('.roster-search-clear').tap();
 assert.match(await page.locator('[data-results]').innerText(),/^85\b/);
 await search.fill('Renamed applicant');
 await row(id(0)).waitFor();
 await search.fill(directory[1].name);
 assert.equal(await row(id(1)).count(),0);
 assert.deepEqual(errors,[]);
 await page.close();
}
async function shortcuts(browser){
 for(const via of ['withdrawn','prospects']){
  const scenario={revision:5,refresh:true,next:async()=>({ok:true,data:{players:[directory.at(-1)],next:null,revision:5,role:user.role}})};
  const {page,nav,row,calls,errors}=await setup(browser,{scenario});
  page.setDefaultTimeout(5000);
  const search=page.locator('.tools input');
  await nav('board').click();
  if(via==='withdrawn'){
   await page.locator('.withdrawn-shortcut').click();
   await page.locator('.reset-all-filters').click();
   assert.match(await page.locator('[data-results]').innerText(),/^85\b/);
   await search.fill('cafe comet');
  }else{
   await search.fill('cafe comet');
   await nav('prospects').click();
  }
  await row(id(total-1)).waitFor();
  assert.equal(calls.filter(a=>a==='live.contacts').length,1);
  if(via==='withdrawn'){
   await page.locator('[data-live-refresh]').click();
   await page.locator('[data-live-status]').filter({hasText:'refreshed'}).waitFor();
   assert.equal(await row(id(total-1)).count(),0);
   await search.fill('new alias');
   await row(id(total-1)).waitFor();
   assert.equal(calls.filter(a=>a==='live.contacts').length,1);
  }
  assert.deepEqual(errors,[]);
  await page.close();
 }
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{
  if(!process.env.FRONTIER_SKIP_TIMING)await measure(browser);
  if(!baseline){
   await accountLists(browser);
   console.log('PASS lazy account lists');
   await shortcuts(browser);
   console.log('PASS directory shortcuts and changed alias on refresh');
   await recovery(browser);
   console.log('PASS phone cancellation, denial, role change and revision retry');
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});

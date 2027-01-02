// Run from the Hub root with Playwright. Every response is local and fictional.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const sleep=ms=>new Promise(done=>setTimeout(done,ms));
const home='https://hub.test/alliance-hub.html';
(async()=>{
 const {sampleNow,sampleRead}=await import('./fixtures/hub-overview.mjs');
 const at=min=>new Date(Date.parse(sampleNow)+min*60000).toISOString();
 const players=[0,1].flatMap(page=>sampleRead({action:'player-search',browse:true,page})).map(({name,key},i)=>{
  const server=['1616','1608','1636','1614','1608','1608','1616','1608'][i]||'1616';
  const status=i<4?'active':i<6?'expired':i<32?'clear':'unknown';
  const observedAt=status==='unknown'?undefined:at(-19-i*77);
  const endsAt=i<4?at(120+i*3120):i<6?at(-18-i*38):undefined;
  const history=endsAt?[{firstSeenAt:at(-780),lastSeenAt:observedAt,endsAt}]:[];
  if(i===1||i===7)history.push({firstSeenAt:at(-7200),lastSeenAt:at(-5400),endsAt:at(-1800),clearedAt:at(-2400)});
  return {key,name:i===3?'AnExtraordinarilyLongPlayerName':name,server,alliance:server==='1616'?'NvSP':i===2?'Wolf':'FOX',status,observedAt,endsAt,history};
 });
 function report({server,alliance,search,status='active',offset=0}){
  const matches=players.filter((p,i)=>(!server||server===p.server)&&(!alliance||alliance.toLowerCase()===p.alliance.toLowerCase())
   &&(!search||p.name.toLowerCase().includes(search.toLowerCase())||search===String(8234510+i)));
  const select=kind=>matches.filter(p=>kind==='all'||p.status===kind||(kind==='history'&&p.history.length));
  const counts=Object.fromEntries(['active','expired','clear','unknown','history'].map(k=>[k,select(k).length]));
  const results=select(status);
  return {allowed:true,asOf:sampleNow,total:results.length,offset,limit:40,counts,rows:results.slice(offset,offset+40)};
 }
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{
 async function open({width=1440,theme='light',language='en',direct=false,outside=false,mode='ok'}={}){
  const mobile=width<650;
  const page=await browser.newPage({viewport:{width,height:mobile?844:960},serviceWorkers:'block',hasTouch:mobile,reducedMotion:theme==='light'?'reduce':'no-preference',colorScheme:theme==='light'?'dark':'light'});
  const calls=[],errors=[],state={mode};
  let pending=0,peak=0;
  page.setDefaultTimeout(6500);
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(({theme,language})=>{
   sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'overview',leaderEmail:'sample@example.invalid',role:'master'}}));
   localStorage.setItem('nova-portal-theme',theme);
   localStorage.setItem('nova-portal-language',language);
  },{theme,language});
  await page.clock.setFixedTime(new Date(sampleNow));
  await page.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin==='https://hub.test'){
    const file=path.resolve('.'+url.pathname);
    if(!file.startsWith(process.cwd()+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.abort();
    return route.fulfill({path:file});
   }
   if(url.pathname.endsWith('nova-transparent.png'))return route.fulfill({path:path.resolve('./vendor/nvsp/nova-blue.png')});
   if(url.hostname!=='dycbjythqwumyzseskfh.supabase.co')return route.abort();
   const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST'};
   if(req.method()==='OPTIONS')return route.fulfill({headers});
   if(req.method()!=='POST')return route.abort();
   const body=req.postDataJSON();calls.push(body);
   peak=Math.max(peak,++pending);
   await sleep(75);pending--;
   const json=(value,status=200)=>route.fulfill({headers,status,json:value});
   if(body.profileOperation==='chat-intelligence'){
    if(state.mode==='malformed'){
     const stale=report(body);
     stale.rows[0]={...stale.rows[0],endsAt:at(-10)};
     return json(stale);
    }
    if(state.mode==='deny')return json({allowed:false});
    if(state.mode==='fail')return json({error:'offline'},503);
    if(state.hold?.when(body)){state.hold.started.resolve();await state.hold.gate.promise;}
    return json(report(body));
   }
   if(outside&&body.action==='hub-access')return json({role:'r4',alliances:['WaE'],events:true,announcements:false});
   if(body.profileOperation==='scout-shields')return json({allowed:true,rows:[],nowMs:Date.parse(sampleNow)});
   if(body.action==='profile'&&body.playerKey&&!body.profileOperation){
    const details=sampleRead({action:'player-search',browse:true,page:0}).find(p=>p.key===body.playerKey);
    return json({key:body.playerKey,revision:1,details:{...details,...players.find(p=>p.key===body.playerKey)},r3Plus:false});
   }
   return json(sampleRead(body));
  });
  const start=performance.now();
  await page.goto(home+(direct?'#chat-intelligence':''),{waitUntil:'domcontentloaded'});
  await page.locator(mobile?'#hub-panel':'[data-hub-group=leadership]:visible').first().waitFor();
  const nav=Math.round(performance.now()-start);
  if(mode==='malformed'||outside){await sleep(1000);return {page,calls,state,errors}}
  await page.locator(direct?'.ci-row':'[data-widget="vs"] .ov-bars').first().waitFor();
  const result=Math.round(performance.now()-start);
  await sleep(1200);
  console.log({width,theme,direct,nav,result,calls:calls.length,peak,errors});
  return {page,calls,state,errors};
 }
 const reportCalls=calls=>calls.filter(b=>b.profileOperation==='chat-intelligence');
 const shot=async(page,name)=>{
  await page.evaluate(()=>document.fonts.ready);
  if(process.env.CHAT_PREVIEW)await page.screenshot({path:path.join(process.env.CHAT_PREVIEW,name+'.png')});
  const spill=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('.ci-report,.ci-panel,.ci-row,.ci-entry,.ci-line,.ci-statuses,.ci-strip,.ci-filters,.ci-coverage,.ci-state')].filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+2).map(e=>[e.className,e.scrollWidth,e.clientWidth]));
  assert.deepEqual(spill,[],name);
 };
 const navigate=async(page,group,view)=>{
  const link=page.locator('#hub-sub-'+group+' [data-hub-view="'+view+'"]');
  if(!await link.isVisible())await page.locator('[data-hub-group="'+group+'"]').click();
  await link.click();
 };
 for(const [width,theme,language] of [[1440,'light','en'],[390,'light','en'],[1440,'dark','en'],[390,'dark','en'],[320,'light','ar'],[768,'dark','de']]){
  const {page,calls,state,errors}=await open({width,theme,language,direct:true});
  const select=kind=>page.locator('[data-ci-status="'+kind+'"]');
  const act=id=>page.locator('[data-ci-action="'+id+'"]');
  const filter=id=>page.locator('[data-ci-filter="'+id+'"]');
  const profile=id=>page.locator('[data-ci-profile="'+id+'"]');
  const history=page.locator('[data-ci-history="m1"]');
  const done=async()=>page.locator('.ci-list[aria-busy=false]').waitFor();
  const rows=async expected=>{
   await page.waitForFunction(keys=>JSON.stringify([...document.querySelectorAll('.ci-list[aria-busy=false] [data-ci-profile]')].map(e=>e.dataset.ciProfile))===JSON.stringify(keys),expected);
  };
  assert.equal(reportCalls(calls).length,1);
  await rows(['m0','m1','m2','m3']);
  assert.equal(await select('active').getAttribute('aria-pressed'),'true');
  assert.equal(await profile('m1').innerText().then(s=>s.includes('1608')),true);
  await shot(page,'chat-'+width+'-'+theme);
  if(language==='en'){
   const activate=locator=>width<650?locator.tap():locator.press('Enter');
   assert.match(await page.locator('.ci-coverage').innerText(),/32 \/ 46/);
   await activate(history.locator('summary'));
   await history.locator('.ci-entry').last().waitFor();
   assert.equal(await history.locator('.ci-entry').count(),2);
   assert.equal(await history.locator('.ci-entry time').last().getAttribute('datetime'),at(-2400));
   await shot(page,'history-'+width+'-'+theme);
   await activate(profile('m1'));
   await page.locator('#directory-profile[open] .player-header h2').filter({hasText:'River Song'}).waitFor();
   assert.equal(calls.filter(b=>b.action==='profile'&&b.playerKey&&!b.profileOperation).at(-1).playerKey,'m1');
   await page.keyboard.press('Escape');await page.locator('#directory-profile[open]').waitFor({state:'hidden'});
   assert.ok(await history.evaluate(e=>e.open));
   await activate(select('expired'));await rows(['m4','m5']);
   await activate(select('history'));await rows(['m0','m1','m2','m3','m4','m5','m7']);
   await filter('server').fill('1608');await rows(['m1','m4','m5','m7']);
   assert.match(await page.locator('.ci-coverage').innerText(),/4 \/ 4/);
   await filter('alliance').fill('FOX');await filter('query').fill('River');await rows(['m1']);
   assert.equal(reportCalls(calls).at(-1).alliance,'FOX');
   assert.equal(await filter('query').evaluate(e=>e===document.activeElement),true);
   await filter('query').fill('NoSuchPlayer');await page.locator('.ci-list .ci-notice').waitFor();
   assert.match(await page.locator('.ci-coverage').innerText(),/—/);
   await activate(act('reset'));await rows(['m0','m1','m2','m3']);
   await activate(select('unknown'));await profile('m32').waitFor();
   assert.equal(await page.locator('.ci-row time,.ci-row details').count(),0);
   await activate(select('clear'));await profile('m7').waitFor();
   assert.equal(await page.locator('.ci-row').filter({has:profile('m7')}).locator('.ci-line time').count(),1);
   await activate(select('all'));await profile('m0').waitFor();
   await activate(act('next'));await profile('m40').waitFor();
   assert.equal(reportCalls(calls).at(-1).offset,40);
   assert.equal(await page.locator('.ci-row').count(),6);
   await activate(act('previous'));await profile('m0').waitFor();
   if(width===390&&theme==='dark'){
    await page.locator('#hub-panel').tap();
    await navigate(page,'news','overview');
    await page.locator('[data-widget="vs"] .ov-bars').first().waitFor();
    await page.locator('#hub-panel').tap();
    await navigate(page,'leadership','chat-intelligence');
    await profile('m0').waitFor();
    assert.equal(await select('all').getAttribute('aria-pressed'),'true');
   }
   if(width===1440&&theme==='light'){
    await filter('query').fill('8234511');await rows(['m1']);
    if(!await history.evaluate(e=>e.open))await history.locator('summary').click();
    await navigate(page,'news','overview');
    await page.locator('[data-widget="vs"] .ov-bars').first().waitFor();
    await navigate(page,'leadership','chat-intelligence');
    await profile('m1').waitFor();await done();
    assert.equal(await filter('query').inputValue(),'8234511');
    assert.ok(await history.evaluate(e=>e.open),'Keep the same history open after returning');
    await act('reset').click();await rows(['m0','m1','m2','m3']);
    state.hold={when:body=>body.server==='1608',gate:Promise.withResolvers(),started:Promise.withResolvers()};
    await filter('server').fill('1608');
    await page.locator('.ci-list[aria-busy=true]').waitFor();
    await Promise.race([state.hold.started.promise,sleep(3000).then(()=>assert.fail('No pending report read'))]);
    await filter('server').fill('1636');await rows(['m2']);
    state.hold.gate.resolve();await sleep(300);await rows(['m2']);
    state.hold={when:body=>body.server==='1608',gate:Promise.withResolvers(),started:Promise.withResolvers()};
    await filter('server').fill('1608');
    await Promise.race([state.hold.started.promise,sleep(3000).then(()=>assert.fail('Pending read never started'))]);
    await navigate(page,'news','overview');
    state.hold.gate.resolve();await page.locator('[data-widget="vs"] .ov-bars').first().waitFor();
    assert.equal(await page.locator('.ci-row').count(),0);
    await navigate(page,'leadership','chat-intelligence');
    await rows(['m1']);
    state.mode='fail';await act('retry').click();
    await page.locator('.ci-summary .ci-notice').filter({hasText:'Unable'}).waitFor();
    await rows(['m1']);
    state.mode='ok';await act('retry').click();await done();
    assert.equal(await page.locator('.ci-summary .ci-notice').count(),0);
    state.mode='deny';await act('retry').click();
    await page.getByText('Access denied',{exact:true}).first().waitFor();
    assert.equal(await page.locator('.ci-row').count(),0);
   }
  }
  assert.deepEqual(errors,[]);await page.close();
 }
 for(let i=0;i<3;i++){
  const {page,calls,errors}=await open();
  assert.equal(reportCalls(calls).length,0);
  if(!i){
   await page.getByRole('button',{name:'Chat Ban Intelligence',exact:true}).click();
   await page.locator('[data-ci-profile=m0]').waitFor();
   assert.equal(reportCalls(calls).length,1);
  }
  assert.deepEqual(errors,[]);await page.close();
 }
 const malformed=await open({mode:'malformed',direct:true});
 await malformed.page.locator('.ci-summary .ci-notice').filter({hasText:'Unable'}).waitFor();
 assert.equal(await malformed.page.locator('.ci-row').count(),0);
 malformed.state.mode='ok';
 await malformed.page.locator('[data-ci-action=retry]').click();
 await malformed.page.locator('[data-ci-profile=m0]').waitFor();
 assert.deepEqual(malformed.errors,[]);await malformed.page.close();
 const denied=await open({outside:true,direct:true});
 assert.equal(reportCalls(denied.calls).length,0);
 assert.equal(await denied.page.locator('[data-hub-view=chat-intelligence]:visible,.ci-row').count(),0);
 assert.deepEqual(denied.errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

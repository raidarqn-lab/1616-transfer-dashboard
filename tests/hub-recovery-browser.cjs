// Offline entry and recovery check with real modules and a fictional leader.
// Simulated latency measures bursts and sequencing, not production speed.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
(async()=>{
 const {sampleRead,sampleNow}=await import('./fixtures/hub-overview.mjs');
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,
  args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{
  for(const mobile of [false,true]){
   const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:940},hasTouch:mobile,serviceWorkers:'block'});
   page.setDefaultTimeout(6500);
   const errors=[],calls=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.routeWebSocket('**/*',socket=>socket.close());
   await page.clock.setFixedTime(new Date(sampleNow));
   await page.addInitScript(phone=>{
    window.entrances=[];
    // Sample the rendered handoff. Starting an animation behind the logo
    // doesn't tell us whether the reader can see it.
    window.phases=[];
    function sample(){
     const title=document.querySelector('.ov-title h1');
     const mark=document.querySelector('#nova-entry img');
     if(title&&mark&&getComputedStyle(mark).visibility==='hidden'){
      phases.push([title,document.querySelector('.ov-reports'),document.querySelector('.ov-card-head')]
       .map(n=>Number(getComputedStyle(n).opacity)));
     }
     if(phases.length<45)requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
    // A chart first rendered below the fold must not show full-size bars
    // while it waits for intersection, then erase them.
    const observe=IntersectionObserver.prototype.observe;
    IntersectionObserver.prototype.observe=function(node){
     if(node.matches('.ov-bars')&&!window.revealChart){
      window.revealChart=()=>observe.call(this,node);
      return;
     }
     return observe.call(this,node);
    };
    const animate=Element.prototype.animate;
    Element.prototype.animate=function(frames,options){
     if(options?.id?.startsWith('hub-enter'))entrances.push([options.id,this.closest('[data-widget]')?.dataset.widget]);
     return animate.call(this,frames,options);
    };
    sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'test',leaderEmail:'leader@example.test',role:'master'}}));
    localStorage.setItem('nova-portal-theme',phone?'dark':'light');
   },mobile);
   let active=0,peak=0,expired=false,deny=false,problem='',access=0,scoreFailures=0,held;
   await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.hostname==='hub.test'){
     const file=path.resolve('.'+url.pathname);
     if(file.startsWith(process.cwd()+path.sep)&&fs.existsSync(file))return route.fulfill({path:file});
     return route.abort();
    }
    if(url.pathname.endsWith('/nova-transparent.png'))return route.fulfill({path:path.resolve('./vendor/nvsp/nova-blue.png')});
    if(url.hostname!=='dycbjythqwumyzseskfh.supabase.co')return route.abort();
    const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST'};
    if(req.method()==='OPTIONS')return route.fulfill({headers});
    if(req.method()!=='POST')return route.abort();
    const body=req.postDataJSON(),key=body.profileOperation||body.kind||body.operation||body.action;
    calls.push(key);peak=Math.max(peak,++active);
    let status=200,json=sampleRead(body);
    try{
     if(key==='hub-access'&&access){status=access;access=0;}
     if(key==='scout-shields'){json={allowed:true,rows:[],nowMs:Date.parse(sampleNow)};if(expired&&mobile)status=401;}
     if(key==='meteorite'){
      if(held)await held.promise;
      if(problem==='offline')status=503;
      if(deny)json={allowed:false};
      if(expired&&!mobile)status=401;
     }
     if(key==='vs-score-editor'&&scoreFailures>0){scoreFailures--;status=503;}
     await pause(85);
    }finally{active--;}
    return route.fulfill({headers,status,json:status!==200?{error:status===401?'Please sign in again.':'Offline'}:json});
   });
   const root=page.locator('#hub-overview'),card=root.locator('[data-widget=meteorite]'),refresh=root.getByRole('button',{name:'Refresh',exact:true});
   const ready=async()=>{
    await root.locator('.ov-bars').waitFor();
    await root.locator('[aria-busy=true]').first().waitFor({state:'hidden'});
    await card.locator('.ov-rank').first().waitFor();
   };
   const hit=locator=>mobile?locator.tap():locator.click();
   const count=key=>calls.filter(k=>k===key).length;
   const url='https://hub.test/alliance-hub.html';
   const start=Date.now();
   await page.goto(url);
   const top=()=>root.locator('[data-widget=vs]').evaluate(n=>n.offsetTop);
   await root.locator('[data-widget=vs][aria-busy=true]').waitFor();
   const pendingTop=await top();
   await ready();
   assert.ok(Math.abs(pendingTop-await top())<=2,'the pending shield watch must reserve its row');
   const reveals=()=>page.evaluate(()=>entrances.filter(([id])=>id==='hub-enter-result').map(([,id])=>id));
   const initial=await reveals();
   assert.equal(initial.filter(id=>id==='vs').length,1);
   assert.equal(initial.filter(id=>id==='meteorite').length,1);
   assert.ok(!initial.includes('shields'));
   const chart=root.locator('.ov-bars .ov-bar i:not(.ov-none)').first();
   await page.waitForFunction(()=>window.revealChart&&phases.length>=4);
   const phases=await page.evaluate(()=>window.phases);
   assert(phases.some(([title,reports,card])=>title<.7&&reports<.55&&card<.45),'the loading screen concealed the entrance');
   assert.equal(await chart.evaluate(n=>n.getBoundingClientRect().height),0,'a complete chart flashed before it started drawing');
   await page.evaluate(()=>revealChart());
   await page.waitForFunction(()=>entrances.some(([id])=>id==='hub-enter-bar'));
   await chart.evaluate(n=>Promise.all(n.getAnimations().map(a=>a.finished)));
   assert(await chart.evaluate(n=>n.getBoundingClientRect().height>0));
   const titles=await page.evaluate(()=>entrances.filter(([id])=>id==='hub-enter-title').length);
   console.log(JSON.stringify({mobile,peak,requests:calls.length,fixtureMs:Date.now()-start,order:calls}));
   assert.ok(peak<=4,'Shield and dashboard requests exceed the startup limit');
   assert.equal(count('nvsp-draft'),1);assert.equal(count('passport-lineup'),1);
   problem='offline';scoreFailures=1;
   await hit(refresh);
   await card.locator('[role=status]').first().waitFor();
   assert.equal(await card.locator('.ov-rank').count(),2);
   const retry=card.getByRole('button',{name:'Try Again'});
   await retry.waitFor();
   // Each failed card owns its own jittered retry and may finish first.
   await root.locator('[data-widget=vs][aria-busy=true]').waitFor({state:'hidden'});
   assert.equal(count('meteorite'),3);
   assert.equal(count('vs-score-editor'),3);
   assert.equal(count('vs-opponents'),2);
   await root.locator('.ov-bars').waitFor();
   assert.equal(await card.locator('.ov-rank').count(),2);
   if(process.env.OVERVIEW_PREVIEW){
    await retry.scrollIntoViewIfNeeded();
    await page.screenshot({path:path.join(process.env.OVERVIEW_PREVIEW,'recovery-'+(mobile?'dark-phone':'light-desktop')+'.png')});
   }
   problem='';if(mobile)await hit(retry);else await retry.press('Enter');
   await ready();
   assert.equal(count('meteorite'),4);
   assert.equal(count('vs-opponents'),2);
   assert.equal(await retry.count(),0);
   assert.deepEqual(await reveals(),initial,'refresh and retry must not replay the grid');
   deny=true;await hit(refresh);await retry.waitFor();
   assert.equal(count('meteorite'),5);
   assert.equal(await card.locator('.ov-rank').count(),0);
   deny=false;
   held=Promise.withResolvers();
   await hit(retry);
   await page.evaluate(()=>document.querySelector('[data-hub-view=home]').click());
   await root.waitFor({state:'hidden'});held.resolve();held=null;
   await page.locator('.leadership-home').waitFor();
   const beforeReturn=await page.evaluate(()=>entrances.length);
   await page.evaluate(()=>document.querySelector('[data-hub-view=overview]').click());
   await ready();
   assert.deepEqual(await reveals(),initial,'returning to an open session must not replay prior results');
   assert(await page.evaluate(i=>entrances.slice(i).some(([id])=>id==='hub-enter-title'),beforeReturn),
    'a new navigation still needs a visible handoff');
   assert(titles>0);
   expired=true;await hit(refresh);
   await page.locator('#hub-access-status a').waitFor();
   assert.equal(await root.locator('.ov-card').count(),0);
   const before=count('hub-access');access=503;expired=false;
   await page.goto(url);await ready();
   assert.equal(count('hub-access'),before+2);
   await page.emulateMedia({reducedMotion:'reduce'});
   await page.reload();await ready();
   assert.deepEqual(await page.evaluate(()=>entrances),[]);
   assert(await chart.evaluate(n=>n.getBoundingClientRect().height>0),'reduced motion must show the final values immediately');
   assert.deepEqual(errors,[]);
   await page.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});

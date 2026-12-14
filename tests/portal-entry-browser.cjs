// Run with Playwright from the repository root. All requests use local fixtures.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true});
 try{
  for(const scenario of ['normal','error','deep','slow']){
   const page=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:390,height:844},reducedMotion:scenario==='deep'?'reduce':'no-preference'});
   page.setDefaultTimeout(5000);
   const documents=[],calls=[],errors=[],illustrations=[];
   page.on('pageerror',e=>errors.push(e.message));
   const scripts=Promise.withResolvers(),access=Promise.withResolvers(),content=Promise.withResolvers();
   const requested=Promise.withResolvers(),loading=Promise.withResolvers();
   await page.addInitScript(()=>sessionStorage.setItem('nova-portal-password-session-v1', JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'fixture',leaderEmail:'leader@example.test',role:'r4'}})));
   const root=path.resolve('.');
   await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.pathname.endsWith('-illustrated.png'))illustrations.push(url.pathname);
    if(req.isNavigationRequest())documents.push(url.pathname);
    if(url.hostname==='portal.test'){
     const file=path.resolve(root,'.'+url.pathname);
     if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return route.abort();
     if(url.pathname==='/alliance-hub.js')await scripts.promise;
     return route.fulfill({path:file});
    }
    if(req.method()!=='POST')return route.abort();
    const {action,kind}=req.postDataJSON();
    calls.push(action);
    if(action==='hub-access'){
     requested.resolve();
     await access.promise;
     if(scenario==='error')return route.fulfill({status:403,json:{error:'Access denied'}});
     return route.fulfill({json:{displayName:'Fixture',role:'r4',alliances:['NvSP']}});
    }
    if(action==='hub-content-list'&&!kind)return route.fulfill({json:[]});
    if(action==='train-load'||kind==='r4-announcements'){
     loading.resolve();
     await content.promise;
    }
    return route.fulfill({json:action==='train-load'?{revision:1,trainToday:'2026-12-14',vipSupported:true,players:[],history:[],published:{mode:'win',rows:[]}}:{posts:[],records:[],players:[]}});
   });
   const screen=page.locator('#nova-entry'),hidden=page.locator('#hub-sidebar');
   const target='/alliance-hub.html';
   await page.goto('https://portal.test'+target+(scenario==='deep'?'#trains':''),{waitUntil:'commit'});
   await screen.waitFor();
   const label=screen.getByRole('status');
   assert(await label.isVisible());
   assert.equal(await label.innerText(),'Loading…');
   await page.waitForSelector('#hub-sidebar',{state:'attached'});
   const orbit=screen.locator('.nova-orbit');
   assert.equal(await orbit.getAttribute('aria-hidden'),'true');
   assert.equal(await orbit.isVisible(),scenario!=='deep');
   assert.deepEqual(await orbit.evaluate(el=>el.getAnimations({subtree:true}).map(a=>a.animationName).sort()),
    scenario==='deep'?[]:['nova-comet','nova-tail']);
   assert.equal(await screen.locator('.nova-track').count(),0);
   assert.equal(await hidden.isVisible(),false);
   assert.equal(await page.locator('#nova-entry a').isVisible(),false);
   if(scenario==='slow'){
    const retry=page.locator('#nova-entry a');
    await retry.evaluate(el=>el.getAnimations().forEach(anim=>anim.finish()));
    assert(await retry.isVisible());
   }
   scripts.resolve();
   await Promise.race([requested.promise,page.waitForTimeout(5000).then(()=>{throw Error('No access request');})]);
   assert(await screen.isVisible());
   assert.equal(await hidden.isVisible(),false);
   access.resolve();
   if(scenario==='normal'||scenario==='slow'||scenario==='deep'){
    await Promise.race([loading.promise,page.waitForTimeout(5000).then(()=>{throw Error('No content request');})]);
    assert(await screen.isVisible());
   }
   if(scenario!=='slow')content.resolve();
   await screen.waitFor({state:'hidden'});
   assert.equal(await orbit.evaluate(el=>el.getAnimations({subtree:true}).length),0);
   if(scenario==='slow')content.resolve();
   assert.equal(await page.locator('#nova-entry a').isVisible(),false);
   await page.locator(scenario==='error'?'#hub-access-status:not(:empty)':scenario==='deep'?'.tl-ledger':'.leadership-home').waitFor();
   assert.equal(await hidden.isVisible(),false);
   assert.deepEqual(illustrations,[]);
   if(scenario==='normal'){
    await page.evaluate(()=>document.querySelector('[data-hub-view="events"]').click());
    await page.locator('#event-add').click();
    await page.locator('#event-dialog[open] select[name=category]').waitFor();
    assert.deepEqual(illustrations,[]);
   }
   assert.deepEqual(documents,[target]);
   assert.equal(calls.filter(c=>c==='hub-access').length,1);
   assert.deepEqual(errors,[]);
   console.log(scenario,'passed');
   await page.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});

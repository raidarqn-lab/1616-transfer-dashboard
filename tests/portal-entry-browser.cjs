// Run with Playwright from the repository root. All requests use local fixtures.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true});
 try{
  for(const scenario of ['normal','error','deep','slow','desktop']){
   const page=await browser.newPage(scenario==='desktop'?{viewport:{width:1366,height:900}}:{isMobile:true,hasTouch:true,viewport:{width:390,height:844},reducedMotion:scenario==='deep'?'reduce':'no-preference'});
   page.setDefaultTimeout(5000);
   const documents=[],calls=[],errors=[],illustrations=[],files=[],kinds=[];
   page.on('pageerror',e=>errors.push(e.message));
   const scripts=Promise.withResolvers(),access=Promise.withResolvers(),content=Promise.withResolvers();
   const requested=Promise.withResolvers(),loading=Promise.withResolvers();
   const profileBundle=Promise.withResolvers(),profileRead=Promise.withResolvers();
   const eventBundle=Promise.withResolvers(),accountBundle=Promise.withResolvers();
   let fullReads=0,trainFailure=0;
   if(scenario==='deep')await page.clock.setFixedTime(new Date('2026-12-17T12:00:00Z'));
   await page.addInitScript(()=>sessionStorage.setItem('nova-portal-password-session-v1', JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'fixture',leaderEmail:'leader@example.test',role:'r4'}})));
   const root=path.resolve('.');
   await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.pathname.endsWith('/assets/nova-transparent.png')&&process.env.NOVA_DARK_LOGO)return route.fulfill({path:process.env.NOVA_DARK_LOGO});
    if(url.pathname.endsWith('-illustrated.png'))illustrations.push(url.pathname);
    if(req.isNavigationRequest())documents.push(url.pathname);
    if(url.hostname==='portal.test'){
     files.push(url.pathname);
     const file=path.resolve(root,'.'+url.pathname);
     if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return route.abort();
     if(url.pathname==='/alliance-hub.js')await scripts.promise;
     if(scenario==='desktop'&&url.pathname==='/nova-bounty-review.js')await profileBundle.promise;
     if(scenario==='slow'&&url.pathname==='/event-history.mjs')await eventBundle.promise;
     if(['normal','desktop'].includes(scenario)&&url.pathname==='/account-menu.mjs')await accountBundle.promise;
     return route.fulfill({path:file});
    }
    if(req.method()!=='POST')return route.abort();
    const {action,kind}=req.postDataJSON();
    calls.push(action);kinds.push(kind);
    if(action==='profile'&&req.postDataJSON().includeActivity){
     fullReads++;profileRead.resolve();
     return route.fulfill({json:{details:{key:'sample',name:'Test Player'},hr:[],activity:[],badges:[]}});
    }
    if(action==='hub-access'){
     requested.resolve();
     await access.promise;
     if(scenario==='error')return route.fulfill({status:403,json:{error:'Access denied'}});
     return route.fulfill({json:{displayName:'Fixture',role:scenario==='desktop'?'master':'r4',alliances:['NvSP'],accountsManage:scenario==='desktop'}});
    }
    if(action==='player-search'&&req.postDataJSON().directoryView){
     return route.fulfill({json:{players:[{key:'sample',name:'Test Player',server:'1616'}],totalCount:1}});
    }
    if(action==='player-search'||action==='hub-content-list'&&!kind)return route.fulfill({json:[]});
    if(action==='train-load'||kind==='r4-announcements'){
     loading.resolve();
     await content.promise;
     if(action==='train-load'&&trainFailure)return route.fulfill({status:trainFailure,json:{error:'Unavailable'}});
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
   // Session verification starts while the main interface is still downloading.
   await Promise.race([requested.promise,page.waitForTimeout(5000).then(()=>{throw Error('No access request');})]);
   assert(await screen.isVisible());
   assert.equal(await hidden.isVisible(),false);
   assert.deepEqual(calls,['hub-access']);
   scripts.resolve();
   if(scenario==='normal')await page.waitForFunction(()=>document.querySelector('.leadership-home'));
   assert(await screen.isVisible());
   access.resolve();
   if(scenario==='normal'||scenario==='slow'||scenario==='deep'){
    await Promise.race([loading.promise,page.waitForTimeout(5000).then(()=>{throw Error('No content request');})]);
   }
   if(scenario==='normal'||scenario==='desktop')content.resolve();
   await screen.waitFor({state:'hidden',timeout:1500});
   assert(!files.includes('/manual-accounts-ui.js'));
   assert(!files.includes('/passport-editor.css'));
   if(scenario==='error')assert.deepEqual(calls,['hub-access']);
   if(scenario==='deep'){
    const picker=page.locator('.train-week-controls input[type=date]');
    await picker.waitFor();
    assert(await picker.isDisabled(),'cannot select a second week during a pending read');
    const week=await picker.inputValue(),top=await picker.evaluate(n=>n.offsetTop);
    content.resolve();
    await page.locator('.tl-ledger').waitFor();
    assert(await picker.isEnabled());
    assert.equal(await picker.inputValue(),week);
    assert.ok(Math.abs(top-await picker.evaluate(n=>n.offsetTop))<4,'week picker moved during loading');
    const tab=page.locator('.train-section-picker');
    for(const status of [403,503]){
     trainFailure=status;
     await picker.fill('2026-12-07');
     await page.locator('.train-workspace-status.is-error').waitFor();
     const reads=calls.filter(action=>action==='train-load').length;
     await tab.selectOption('Rules');await tab.selectOption('Schedule');
     assert.equal(await picker.inputValue(),'2026-12-07');
     assert.equal(await page.locator('.tl-ledger,.train-schedule-actions').count(),0);
     assert.equal(await page.locator('.train-save-state').innerText(),'');
     assert.equal(calls.filter(action=>action==='train-load').length,reads);
     assert.ok(Math.abs(top-await picker.evaluate(n=>n.offsetTop))<4);
     trainFailure=0;
     if(status===403)await picker.fill(week);
     else await page.getByRole('button',{name:'Retry loading',exact:true}).click();
     await page.locator('.tl-ledger').waitFor();
     assert.equal(await picker.inputValue(),status===403?week:'2026-12-07');
    }
   }
   assert.equal(await orbit.evaluate(el=>el.getAnimations({subtree:true}).length),0);
   if(scenario==='slow'){
    assert(!kinds.includes('member-absences'));
    await page.evaluate(()=>{
     window.eventTitles=0;
     const animate=Element.prototype.animate;
     Element.prototype.animate=function(frames,options){
      if(options?.id==='hub-enter-title'&&this.closest('[data-section=events]'))eventTitles++;
      return animate.call(this,frames,options);
     };
    });
    await page.locator('#hub-panel').click();
    await hidden.waitFor();
    await page.evaluate(()=>document.querySelector('[data-hub-view="events"]').click());
    await page.locator('#event-add').waitFor();
    await page.waitForFunction(()=>window.eventTitles===1);
    eventBundle.resolve();
    await page.locator('#siege-results .standings-nav').waitFor({state:'attached'});
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
    assert.equal(await page.evaluate(()=>eventTitles),1,'the first tab cannot restart the page heading');
    content.resolve();
    await page.locator('#hub-overview').waitFor({state:'hidden'});
    assert(await page.locator('#event-add').isVisible());
    await page.evaluate(()=>document.querySelector('[data-hub-view="home"]').click());
    await page.locator('.leadership-empty').waitFor();
    assert.equal(kinds.filter(k=>k==='r4-announcements').length,1);
   }
   assert.equal(await page.locator('#nova-entry a').isVisible(),false);
   await page.locator(scenario==='error'?'#hub-access-status:not(:empty)':scenario==='deep'?'.tl-ledger':scenario==='slow'?'.leadership-home':'#hub-overview .ov-grid').waitFor();
   assert.equal(await hidden.isVisible(),scenario==='desktop');
   assert.deepEqual(illustrations,[]);
   if(scenario==='desktop'||scenario==='normal'){
    const mobile=scenario==='normal';
    await page.evaluate(()=>document.fonts.ready);
    const controls=()=>page.evaluate(()=>['#hub-avatar','#hub-search','.hub-times','main'].map(selector=>{
     const {x,y,width}=document.querySelector(selector).getBoundingClientRect();
     return [x,y,width].map(Math.round);
    }));
    const pending=await controls();
    accountBundle.resolve();
    await page.locator('#hub-account-trigger').waitFor();
    assert.deepEqual(await controls(),pending,'a late account menu moved the controls');
    if(mobile)await page.locator('#hub-panel').click();
    const brand=hidden.locator('.brand');
    await brand.waitFor();
    const toggle=async theme=>{
     await page.evaluate(()=>document.getElementById('hub-theme-toggle').click());
     await page.locator('html[data-hub-theme="'+theme+'"]').waitFor({state:'attached'});
    };
    const light=brand.locator('.nova-on-light'),dark=brand.locator('.nova-on-dark');
    assert.equal(await light.getAttribute('src'),'./assets/sign-in/nova.webp');
    assert(await light.isVisible());assert(await dark.isHidden());
    assert(await light.evaluate(async el=>{await el.decode();return el.naturalWidth===el.naturalHeight&&el.clientWidth===el.clientHeight}));
    if(process.env.NOVA_DARK_LOGO)await brand.screenshot({path:'/private/tmp/nova-light-'+scenario+'.png',animations:'disabled'});
    await toggle('dark');
    assert(await light.isHidden());
    assert.match(await dark.getAttribute('src'),/nova-transparent\.png$/);
    if(!mobile)assert(await dark.isVisible());
    if(process.env.NOVA_DARK_LOGO)await brand.screenshot({path:'/private/tmp/nova-dark-'+scenario+'.png',animations:'disabled'});
    await toggle('light');
    assert(await light.isVisible());assert(await dark.isHidden());
    if(mobile)await page.locator('#hub-dismiss').click();
   }
   if(scenario==='normal'){
    await page.evaluate(()=>document.querySelector('[data-hub-view="records"]').click());
    await page.locator('.all-players-grid tbody tr').waitFor();
    assert(!files.includes('/nova-bounty-review.js'));
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.getByText('Columns',{exact:true}).first().click();
    await page.getByRole('switch',{name:'Kills',exact:true}).click();
    assert.equal(await page.locator('.all-players-grid th[data-roster-column="Kills"]').isVisible(),false);
   }
   if(scenario==='desktop'){
    const select=view=>page.evaluate(view=>document.querySelector('[data-hub-view="'+view+'"]').click(),view);
    await page.getByRole('button',{name:'Search players',exact:true}).click();
    await page.getByRole('searchbox',{name:'Search players'}).fill('Test Player');
    await page.getByRole('button',{name:'Test Player 1616'}).waitFor();
    assert(!files.includes('/nova-bounty-review.js'));
    await page.locator('#hub-search-close').click();
    await page.locator('[data-hub-group="players"]').click();
    const readsBefore=calls.filter(c=>c==='player-search').length;
    await page.evaluate(()=>{
     window.tableEntrances=window.scheduleEntrances=0;
     const animate=Element.prototype.animate;
     Element.prototype.animate=function(frames,options){
      if(this.matches('.records-table-wrap')&&options?.id==='hub-enter-result')tableEntrances++;
      if(this.matches('.train-workspace-body')&&this.querySelector('.tl-ledger')&&options?.id==='hub-enter-result')scheduleEntrances++;
      return animate.call(this,frames,options);
     };
    });
    await select('records');
    await page.locator('.all-players-grid tbody tr').waitFor();
    await page.waitForFunction(()=>window.tableEntrances===1);
    assert.equal(calls.filter(c=>c==='player-search').length,readsBefore+1);
    assert(!files.includes('/nova-bounty-review.js'));
    assert(!files.includes('/score-workspace.css'));
    assert(!files.includes('/passport-editor.css'));
    await page.locator('#directory-query').fill('Test');
    await page.locator('#directory-search button.primary').click();
    await page.locator('#directory-results:not([aria-busy]) .all-players-grid').waitFor();
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
    assert.equal(await page.evaluate(()=>tableEntrances),1,'search must not replay the entrance');
    await page.locator('.all-players-grid .roster-identity').click();
    await Promise.race([profileRead.promise,page.waitForTimeout(3000).then(()=>{throw Error('Player read waited for the records module');})]);
    assert.equal(await page.locator('#directory-profile[open]').count(),0);
    profileBundle.resolve();
    await page.locator('#directory-profile[open] #record-tab-all').waitFor();
    assert.equal(fullReads,1);
    await page.keyboard.press('Escape');
    await select('roster');
    await page.waitForFunction(()=>!document.querySelector('[data-section="records"]').hasAttribute('aria-busy'));
    assert(files.includes('/passport-editor.css'));
    await page.waitForFunction(()=>document.getElementById('directory-title').textContent==='NvSP Roster');
    await select('records');
    await page.locator('.all-players-grid tbody tr').waitFor();
    assert.equal(await page.locator('#directory-query').inputValue(),'Test');
    assert.equal(await page.locator('[data-clear-directory]').count(),1);
    assert(!files.includes('/manual-accounts-ui.js'));
    await select('admin');
    await page.locator('#admin-category-members .member-intake-admin, #admin-category-members form.hub-search').first().waitFor();
    await select('home');
    await select('admin');
    assert.equal(files.filter(file=>file==='/manual-accounts-ui.js').length,1);
    assert.equal(await page.locator('.manual-account-dialog').count(),1);
    await select('trains');
    await page.waitForFunction(()=>window.scheduleEntrances===1);
    const trainTab=name=>page.locator('#hub-sub-trains [data-hub-tab="'+name+'"]').first().click();
    await trainTab('Rules');
    await page.locator('.tl-ledger').waitFor({state:'hidden'});
    await trainTab('Schedule');
    await page.locator('.tl-ledger').waitFor();
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
    assert.equal(await page.evaluate(()=>scheduleEntrances),1,'returning to the first tab must not replay it');
   }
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

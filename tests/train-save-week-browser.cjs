const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),assert=require('node:assert/strict');
const imports=fs.readFileSync('alliance-hub.html','utf8').match(/<script type="importmap">[^]*?<\/script>/)[0];
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,
  args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{
  for(const scenario of ['fresh','existing','win','conserve','manual','unavailable','custom','tie','no-history']){
   const mobile=['existing','conserve'].includes(scenario);
   const page=await browser.newPage({viewport:{width:mobile?390:1280,height:850},serviceWorkers:'block'});
   page.setDefaultTimeout(4000);
   await page.clock.setFixedTime(new Date('2026-12-22T12:00Z'));
   const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',route=>{
    const u=new URL(route.request().url()),file=u.pathname.slice(1);
    if(u.origin!=='https://example.test')return route.abort();
    if(!file)return route.fulfill({contentType:'text/html; charset=utf-8',body:`<!doctype html>
     <html lang="en" data-hub-theme="${mobile?'dark':'light'}">${imports}
     <link rel="stylesheet" href="/hub-theme.css"><link rel="stylesheet" href="/train-dashboard.css">
     <body class="hub-page"><select id="hub-language"></select><span id="hub-language-status"></span>
     <span id="hub-language-code"></span><span id="hub-language-name"></span><main data-section="trains"></main>`});
    if(!/^(locales\/hub\/)?[\w.-]+\.(?:m?js|json|css)$/.test(file)||!fs.existsSync(file))return route.abort();
    return route.fulfill({contentType:file.endsWith('.css')?'text/css':file.endsWith('.json')?'application/json':'text/javascript',body:fs.readFileSync(file)});
   });
   await page.goto('https://example.test/');
   const modeScenario=['tie','no-history'].includes(scenario)?'conserve':scenario;
   await page.evaluate(async({scenario,modeScenario})=>{
    await import('/hub-i18n.js');
    const {setupTrains}=await import('/train-dashboard.js?v=hub-search-1');
    const players=['Highest','Saver','Next','Recent','Joined'].map((name,i)=>({
     name,key:name,vs:100000000-i*1000000,donations:50000-i,rank:'R3',
     lastSaveDays:Object.fromEntries(Array.from({length:6},(_,d)=>['2026-12-'+String(7+d).padStart(2,'0'),7200000+i*100000])),
     vsDays:Object.fromEntries(Array.from({length:6},(_,d)=>['2026-12-'+(14+d),[22000000,7300000,7400000,7200000,7200000][i]]))
    }));
    if(['win','conserve','manual'].includes(modeScenario)){
     players[0].vsDays['2026-12-14']=31000000;
     players[1].vsDays['2026-12-15']=7100000;players[1].vsDays['2026-12-16']=18000000;
     players[4].vsDays['2026-12-14']=29000000;
     delete players[4].vsDays['2026-12-19'];
     for(const p of players)p.vs=Object.values(p.vsDays).reduce((a,b)=>a+b,0);
    }
    if(scenario==='tie')players.push({...players[2],name:'Equal',key:'Equal',vsDays:{...players[2].vsDays,'2026-12-14':30000000}});
    // Avoid reserving the top VS scorer for donations while the plan is unset.
    if(['manual','unavailable'].includes(scenario))players[1].donations=players[0].donations;
    const {weekLimits}=await import('/vs-daily-limits.mjs?v=1');
    const limits=weekLimits();limits.hold[4].min=7400000;
    if(scenario==='custom')players[4].scoreService=[{start:'2026-12-15'}];
    const previousVsPlan=scenario==='custom'?{week:'2026-12-14',mode:'hold',limits}:undefined;
    let draft=scenario==='existing'?{mode:'win',rows:[{day:0,slot:1,playerKey:'Highest',reason:'Personal note',vipPlayerKey:'Recent'}]}:null;
    window.reads=[];window.previousVsPlan=previousVsPlan;
    setupTrains({loadRoster:async()=>[{key:'Joined',scoreService:[{start:'2026-12-15'}]}],call:async req=>{
     if(req.profileOperation==='week-get'){
      window.reads.push(req.week);
      if(scenario==='manual')return {week:req.week,mode:'unset'};
      if(scenario==='unavailable')throw Error('offline');
      return {week:req.week,mode:['win','conserve'].includes(modeScenario)?modeScenario:'hold'};
     }
     if(req.action==='train-publish')throw Error('Publication declined');
     if(req.action==='train-save'){window.saved=req;draft=structuredClone(req.draft);return {};}
     if(req.action!=='train-load')throw Error('Unexpected request '+req.action);
     return {players,lastSaveWeek:scenario==='no-history'?null:{week:'2026-12-07',limits:weekLimits()},previousVsPlan:window.previousVsPlan,week:req.week,revision:1,trainToday:'2026-12-20',vipSupported:true,rotationStart:'2026-12-07',
      draft:structuredClone(draft),history:[{playerKey:'Recent',slot:1,date:'2026-12-10',status:'completed'}]};
    }});
    const detail={};window.dispatchEvent(new CustomEvent('nova-trains-open',{detail}));await detail.ready;
   },{scenario,modeScenario});
   assert.deepEqual(await page.evaluate(()=>window.reads),scenario==='custom'?[]:['2026-12-14']);
   const seat=page.locator('[data-seat="0-1"] .tl-pick');
   if(await seat.getAttribute('aria-pressed')!=='true')await seat.click();
   assert.equal(await page.getByText('Recalculate VS award',{exact:true}).count(),0);
   const strategy=page.locator('.train-strategy select');
   assert.equal(await page.locator('.train-vs-summary').getAttribute('data-mode'),['win','conserve'].includes(modeScenario)?modeScenario:['manual','unavailable'].includes(scenario)?'manual':'hold');
   assert.equal(await page.getByRole('button',{name:'Autofill schedule'}).count(),1);
   if(['manual','unavailable'].includes(scenario)){
   const options=await strategy.locator('option').evaluateAll(rows=>Object.fromEntries(rows.map(row=>[row.value,row.textContent])));
   assert.deepEqual(Object.keys(options).filter(k=>k!=='manual').sort(),['conserve','hold','win']);
   assert.match(options.hold,/Save/i);
   assert.match(options.conserve,/Win.*conserve/i);
   assert.match(options.win,/Win.*push/i);
   }else assert.equal(await strategy.count(),0);
   if(process.env.VS_OUT&&['conserve','win'].includes(scenario)){
    await page.locator('.train-vs-summary').screenshot({path:process.env.VS_OUT+'/train-'+scenario+'.png'});
   }
   if(['tie','no-history'].includes(scenario)){
    assert.doesNotMatch(await seat.innerText(),/Highest|Next|Equal|Saver|Joined|Recent/);
    assert.equal(await page.locator('.tl-recommendations .train-candidate').count(),0);
    assert.match(await page.locator('.tl-recommendations').innerText(),/manual choice/);
    await page.getByRole('button',{name:'Autofill schedule',exact:true}).click();
    assert.doesNotMatch(await seat.innerText(),/Highest|Next|Equal|Saver|Joined|Recent/);
    await page.locator('.train-awards-trigger').press('Enter');
    assert.ok(await page.locator('.train-awards-menu [data-key="Next"]').isEnabled());
    assert.ok(await page.locator('.train-awards-menu [data-key="Saver"]').isDisabled());
    await page.keyboard.press('Escape');
    assert.deepEqual(errors,[]);await page.close();console.log('Passed',scenario);
    continue;
   }
   if(scenario==='manual'){
    for(const mode of ['win','conserve']){
     await strategy.selectOption(mode);
     assert.equal(await page.locator('.train-vs-summary').getAttribute('data-mode'),mode);
     await page.getByRole('button',{name:'Autofill schedule',exact:true}).click();
     assert.match(await seat.innerText(),mode==='win'?/Highest/:/Next/);
    }
    await page.getByText('Save draft',{exact:true}).click();
    await page.waitForFunction(()=>window.saved&&window.reads.length===2);
    const saved=await page.evaluate(()=>window.saved.draft);
    assert.equal(saved.mode,'conserve');
    assert.equal(saved.rows[0].playerKey,'Next');
    assert.equal(await page.locator('.train-vs-summary').getAttribute('data-mode'),'conserve');
    assert.match(await seat.innerText(),/Next/);
    assert.deepEqual(errors,[]);await page.close();console.log('Passed',scenario);
    continue;
   }
   if(scenario==='unavailable'){
    assert.doesNotMatch(await seat.innerText(),/Highest|Saver/);
    assert.equal(await page.locator('.tl-recommendations .train-candidate').count(),0);
    for(const mode of ['conserve','win']){
     await strategy.selectOption(mode);
     assert.equal(await page.locator('.train-vs-summary').getAttribute('data-mode'),mode);
     await page.getByRole('button',{name:'Autofill schedule',exact:true}).click();
     assert.match(await seat.innerText(),/Highest/);
    }
    await strategy.selectOption('hold');
    await page.getByRole('button',{name:'Autofill schedule',exact:true}).click();
    await seat.click();
   }else if(scenario==='existing'){
    assert.match(await seat.innerText(),/Highest/);
    assert.equal(await page.locator('.tl-preview textarea').inputValue(),'Personal note');
    assert.match(await page.locator('.tl-recommendations .train-candidate').first().innerText(),/Saver/);
    assert.equal(await page.locator('.tl-preview textarea').inputValue(),scenario==='existing'?'Personal note':'Keep my draft');
    await page.locator('.tl-recommendations .train-candidate').first().click();
    await page.locator('.tl-preview .tl-use-reason').click();
   }
   if(scenario==='win')assert.match(await seat.innerText(),/Highest/);
   else if(scenario==='conserve'){
    assert.match(await page.locator('.tl-preview textarea').inputValue(),/2026-12-07.*2026-12-12/);
    assert.match(await seat.innerText(),/Next/);
    await page.locator('.train-awards-trigger').press('Enter');
    const option=key=>page.locator('.train-awards-menu [data-key="'+key+'"]');
    for(const k of ['Highest','Saver','Joined'])assert.ok(await option(k).isDisabled(),k);
    assert.ok(await option('Next').isEnabled());
    await page.locator('.train-awards-menu').getByRole('button',{name:'Close',exact:true}).click();
    assert.equal(await page.locator('.train-awards-menu').count(),0);
    assert.equal(await page.locator('.train-awards-trigger').evaluate(el=>document.activeElement===el),true);
    assert.match(await seat.innerText(),/Next/);
    await page.locator('.train-awards-trigger').press('Enter');
    await page.keyboard.press('Escape');
   }
   else if(scenario==='custom'){
    assert.match(await seat.innerText(),/Next/);
    assert.match(await page.locator('.tl-preview textarea').inputValue(),/1,000,000 above 43.4M/);
    const changeFloor=minimum=>page.evaluate(async minimum=>{
     const {weekLimits}=await import('/vs-daily-limits.mjs?v=1');
     const limits=weekLimits();limits.hold[4].min=minimum;
     window.previousVsPlan={week:'2026-12-14',mode:'hold',limits};
     window.dispatchEvent(new CustomEvent('nova-vs-plan',{detail:window.previousVsPlan}));
     const detail={};window.dispatchEvent(new CustomEvent('nova-trains-open',{detail}));await detail.ready;
    },minimum);
    await changeFloor(7200000);
    assert.match(await seat.innerText(),/Saver/,'a new, untouched suggestion updates automatically');
    await page.locator('.tl-preview textarea').fill('Keep my draft');
    await changeFloor(7400000);
    assert.match(await seat.innerText(),/Saver/,'personal edits require explicit recalculation');
    assert.equal(await page.locator('.tl-preview textarea').inputValue(),'Keep my draft');
    assert.match(await page.locator('.tl-recommendations .train-candidate').first().innerText(),/Next/);
    assert.equal(await page.evaluate(()=>window.saved),undefined);
    assert.equal(await page.locator('.tl-preview textarea').inputValue(),scenario==='existing'?'Personal note':'Keep my draft');
    await page.locator('.tl-recommendations .train-candidate').first().click();
    await page.locator('.tl-preview .tl-use-reason').click();
    assert.match(await seat.innerText(),/Next/);
   }else {
    assert.match(await seat.innerText(),/Saver/);
    assert.match(await page.locator('.tl-preview textarea').inputValue(),/600,000 above 43.2M/);
    assert.match(await page.locator('.tl-recommendations .train-candidate').first().innerText(),/Next/);
    assert.equal(await page.locator('.tl-recommendations .train-candidate').count(),1);
   }
   if(scenario==='existing'){
    await page.getByText('Save draft',{exact:true}).click();
    await page.waitForFunction(()=>window.saved&&window.reads.length===2);
    const saved=await page.evaluate(()=>window.saved.draft);
    assert.equal(saved.mode,'hold');assert.equal(saved.rows[0].vipPlayerKey,'Recent');
    assert.equal(saved.rows[0].playerKey,'Saver');assert.equal(saved.rows[2].playerKey,'');
    await page.getByRole('button',{name:'Publish',exact:true}).click();
    await page.getByRole('button',{name:'Publish this week',exact:true}).click();
    await page.waitForFunction(()=>document.activeElement.textContent==='Publication declined');
    assert.ok(await page.getByRole('button',{name:'Publish',exact:true}).isEnabled());
    for(const lang of ['es','de','fr','pt','ko','vi','zh-CN','zh-TW','ar','en']){
     assert.ok(await page.evaluate(l=>NovaHubI18n.setLanguage(l),lang));
     assert.equal(await page.locator('.train-vs-summary').getAttribute('data-mode'),'hold');
     assert.match(await seat.innerText(),/Saver/);
     await page.locator('.train-awards-trigger').press('Enter');
     await page.locator('.train-awards-menu[open]').waitFor();
     await page.keyboard.press('Escape');
    }
   }
   assert.deepEqual(errors,[]);await page.close();console.log('Passed',scenario);
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

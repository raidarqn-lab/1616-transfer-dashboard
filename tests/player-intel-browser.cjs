// Static files and synthetic reads only. Reject all unhandled routes before any network traffic.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,
  args:['--disable-background-networking','--disable-component-update','--no-first-run','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{
  for(const width of [1440,390,320]){
   const page=await browser.newPage({serviceWorkers:'block',hasTouch:width<400,viewport:{width,height:width<400?844:960},reducedMotion:'reduce'});
   page.setDefaultTimeout(7000);
   const errors=[],now=Date.parse('2026-12-17T18:00:00Z');
   const player={key:'sample',name:'Summer Sky',server:'1616',alliance:'NvSP',allianceRank:'R4',power:162.8,gamePower:241573920,hqLevel:35,kills:4291103,sourceUid:'10019879',totalCount:1};
   const series=values=>values.map((value,i)=>({value,observedAt:new Date(now-(values.length-1-i)*86400000).toISOString(),rank:i+1}));
   const powerHistory=series([242611040,244532421,245993276,242075300,243091230,245560026,248080230,249512546,251659002,252831600,231800050,233123847,237864090,241573920]);
   const kills=series([4021343,4029081,4032796,4057110,4092374,4105127,4126789,4134763,4179023,4192983,4238931,4279124,4281332,4291103]);
   let stats={kills,powerHistory,totalPower:powerHistory.at(-1),
    giftLevel:series([12])[0],likes:{value:16892,observedAt:kills[3].observedAt}};
   await page.clock.setFixedTime(new Date(now));
   page.on('pageerror',e=>errors.push(e.message));
   await page.addInitScript(()=>sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'fixture',leaderEmail:'leader@example.test',role:'r4'}})));
   await page.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin==='https://hub.test'){
     const file=path.resolve('.'+url.pathname);
     if(!file.startsWith(process.cwd()+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.abort();
     return route.fulfill({path:file});
    }
    if(req.method()==='OPTIONS')return route.fulfill({headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST'}});
    if(req.method()!=='POST')return route.abort();
    const json=data=>route.fulfill({json:data,headers:{'Access-Control-Allow-Origin':'*'}});
    const b=req.postDataJSON();
    if(b.action==='hub-access')return json({displayName:'Fixture',role:'r4',alliances:['NvSP']});
    if(b.action==='hub-squad-history')return json({history:[],current:null,scoutStats:stats});
    if(b.action==='player-search')return json(b.directoryView?{players:[player],totalCount:1}:[player]);
    if(b.action==='profile')return json({details:player,revision:1,hr:[],activity:[],badges:[],alliances:['NvSP']});
    if(b.kind==='member-absences')return json({canEdit:false,records:[],recorders:[]});
    if(b.action==='hub-content-list')return json(b.kind==='r3-plus'?{kind:'r3-plus',players:[]}:[]);
    return json({});
   });
   try{
    await page.goto('https://hub.test/alliance-hub.html#total-power');
    const roster=page.locator('[data-section="total-power"].hub-section');
    await roster.locator('tbody .growth-player').first().waitFor();
    assert.match(await roster.innerText(),/Summer Sky/);
    if(process.env.PROFILE_PREVIEW)await page.screenshot({path:process.env.PROFILE_PREVIEW+'roster'+width+'.png'});
    await roster.locator('.growth-player').first().click();
    const dialog=page.locator('#directory-profile'),graph=dialog.locator('.ih-surface');
    const capture=async name=>{
     await page.waitForTimeout(180);
     const over=await dialog.evaluate(el=>[el,...el.querySelectorAll('.player-body,.ih-log,.ih-card,.intel-profile,.ih-stats')].filter(n=>n.scrollWidth>n.clientWidth+2).map(n=>[n.className,n.clientWidth,n.scrollWidth]));
     if(process.env.PROFILE_PREVIEW)await dialog.screenshot({path:process.env.PROFILE_PREVIEW+name+width+'.png'});
     assert.deepEqual(over,[]);
    };
    await graph.waitFor();
    assert.match(await dialog.locator('.ih-stats').innerText(),/241,573,920/);
    assert.match(await dialog.locator('.ih-stats').innerText(),/-21,031,550/);
    await capture('power');
    const overview=async()=>{
     await dialog.locator('#record-tab-all').click();
     await dialog.locator('[data-metric=likes]:not([aria-busy])').waitFor();
     assert.equal(await dialog.locator('.record-metric').count(),6);
     assert.equal(await dialog.locator('[data-metric=giftLevel] strong').innerText(),'12');
     assert.equal(await dialog.locator('[data-metric=likes] strong').innerText(),'16,892');
     assert.equal(await dialog.locator('[data-metric=likes] time').getAttribute('datetime'),kills[3].observedAt);
     assert.equal(await dialog.locator('.record-observed').count(),2);
     assert.equal(await dialog.locator('[data-metric=giftLevel] button,[data-metric=likes] button').count(),0);
     // Decorative watermark icons intentionally extend past the card. The text must fit.
     const overflow=await dialog.locator('.record-metrics,.record-metric>strong,.record-observed,.record-metric>span').evaluateAll(ns=>
      ns.filter(n=>n.scrollWidth>n.clientWidth+2).map(n=>[n.className,n.textContent,n.clientWidth,n.scrollWidth]));
     assert.deepEqual(overflow,[]);
    };
    await overview();await capture('overview');
    const search=dialog.locator('.record-search input');
    await search.fill('Gift level');await search.press('Enter');
    await dialog.locator('[data-metric=giftLevel]:focus').waitFor();
    await dialog.locator('#record-tab-total-power').click();await graph.waitFor();
    await graph.press('Home');
    assert.match(await dialog.locator('.ih-readout').innerText(),/242,611,040/);
    await dialog.locator('.intel-profile .po-toggle button').first().click();
    assert.equal(await graph.getAttribute('aria-valuemax'),'8');
    await dialog.locator('.record-theme:visible').click();
    await capture('power-alt');
    await overview();await capture('overview-alt');
    await dialog.locator('#record-tab-kills').click();
    await graph.waitFor();
    assert.match(await dialog.locator('.ih-stats').innerText(),/4,291,103/);
    await capture('kills');
    await dialog.locator('.ih-pager button').last().click();
    assert.equal(await dialog.locator('.ih-log tbody tr').count(),6);
    stats={kills:series([50,100,1])};
    const refresh=dialog.locator('.intel-profile .po-link');
    await refresh.click();
    await dialog.locator('.ih-note').filter({hasText:/Counter decreased/}).first().waitFor();
    stats={kills:series([0]),likes:series([0])[0]};await refresh.click();
    await dialog.getByText(/First reading saved/).first().waitFor();
    await dialog.locator('#record-tab-all').click();
    await dialog.locator('[data-metric=likes]:not([aria-busy])').waitFor();
    assert.equal(await dialog.locator('[data-metric=likes] strong').innerText(),'0');
    assert.equal(await dialog.locator('[data-metric=giftLevel] small').innerText(),'No readings yet');
    await capture('partial');await dialog.locator('#record-tab-kills').click();
    stats=null;await refresh.click();
    await dialog.locator('.ih-empty').waitFor();
    await dialog.locator('#record-tab-all').click();
    await dialog.locator('[data-metric=likes]:not([aria-busy])').waitFor();
    assert.equal(await dialog.locator('[data-metric=likes] strong').innerText(),'—');
    assert.equal(await dialog.locator('[data-metric=giftLevel] strong').innerText(),'—');
    assert.deepEqual(errors,[]);console.log('History graph, roster, keyboard, themes, dates, reset and empty state passed at',width);
   }catch(e){
    console.error(errors,(await page.locator('body').innerText()).slice(-650));
    if(process.env.PROFILE_PREVIEW)await page.screenshot({path:process.env.PROFILE_PREVIEW+'error'+width+'.png'});
    throw e;
   }finally{await page.close();}
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

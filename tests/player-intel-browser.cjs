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
   await page.clock.install({time:new Date(now)});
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
    if(b.action==='profile')return json({key:player.key,profileGender:player.server==='1616'?2:1,details:player,revision:1,hr:[],activity:[],badges:[],alliances:['NvSP']});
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
    // An authorized leader opens another alliance's profile from Hub search.
    await dialog.locator('.player-close').click();
    Object.assign(player,{key:'guest',name:'Frost Hąwk',sourceUid:'10020030',alliance:'WIND',server:width===320?'1616':'1627',preferredLanguage:'fr'});
    const observedAt=kills.at(-1).observedAt;
    const fields=Object.fromEntries(Object.entries({
     name:player.name,tag:player.alliance,role:4,sourceServer:1621,hq:36,professionType:101,professionLevel:99,
     power:250000123,kills:5123456,likes:8746,giftLevel:10,armyPower:123456789,peakPower:265870900,
     troopLosses:98007,wins:198,losses:24,scouts:526,buildingPower:10000000,sciencePower:22000000,squadEquipPower:3300000,dominatorPower:4000000
    }).map(([k,value])=>[k,{value,observedAt}]));
    fields.armyPower.observedAt=kills[1].observedAt;
    stats={boards:{thp:{value:172500000,rank:24,observedAt,previousAt:kills[2].observedAt,previousValue:169000000},
      hero_power:{value:15500000,rank:2,observedAt},overlord:{rank:35,observedAt,value:100002},
      hq:{rank:7,value:36,observedAt,previousAt:kills[3].observedAt,previousValue:35}},profile:{uid:player.sourceUid,server:Number(player.server),fields},likes:fields.likes,giftLevel:fields.giftLevel,
      totalPower:fields.power,powerHistory:[fields.power],kills:[fields.kills],
      gameLanguage:{server:Number(player.server),value:'zh_CN',observedAt}};
    // Keep a legacy 1616 fixture alongside explicitly scoped remote rankings.
    if(width!==320)for(const board of Object.values(stats.boards))board.server=Number(player.server);
    await page.evaluate(member=>window.dispatchEvent(new CustomEvent('nova-search-player-open',{detail:{member}})),player);
    const panel=dialog.locator('.record-facts');
    const toggle=panel.locator('.combat-readings summary');
    await toggle.waitFor();
    assert.equal(await panel.locator('.combat-readings').evaluate(n=>n.open),false);
    const compare=dialog.locator('[data-metric=gamePower] summary');
    await compare.press('Enter');
    await dialog.locator('[data-metric=gamePower] .metric-context').waitFor();
    await compare.press('Space');
    if(width<400)await toggle.tap();else await toggle.press('Enter');
    await panel.locator('[data-stat=armyPower]').waitFor();
    assert.doesNotMatch(await dialog.innerText(),/\bScout\b/i);
    const metric=key=>dialog.locator('[data-metric="'+key+'"] strong').innerText();
    assert.equal(await metric('likes'),'8,746');assert.equal(await metric('giftLevel'),'10');
    assert.equal(await metric('gamePower'),'250,000,123');assert.equal(await metric('kills'),'5,123,456');
    assert.equal(await metric('hqLevel'),'36');
    assert.match(await dialog.locator('[data-metric=gamePower] .metric-reading').textContent(),/241,573,920/);
    assert.equal(await panel.locator('[data-stat]').count(),9);
    const gameLanguage=panel.locator('[data-game-language]');
    assert.equal(await gameLanguage.locator('bdi').innerText(),'简体中文');
    assert.equal(await gameLanguage.locator('time').getAttribute('datetime'),observedAt);
    assert.match(await panel.locator('[data-fact="Preferred language"]').innerText(),/Français/);
    assert.equal(await dialog.locator('[data-board=thp]').innerText(),'S'+player.server+' · #24');
    assert.equal(await panel.locator('[data-board=overlord] dd').innerText(),'#35');
    assert.match(await dialog.locator('[data-metric=power]').innerText(),/\+3,500,000/);
    assert.equal(await panel.locator('[data-stat=sciencePower] dd').innerText(),'22,000,000');
    assert.equal(await panel.locator('[data-stat=scouts]').count(),0);
    assert.equal(await panel.locator('[data-fact=Profession] .profile-reading bdi').innerText(),'Engineer');
    assert.equal(await panel.locator('[data-stat=armyPower] time').getAttribute('datetime'),kills[1].observedAt);
    assert.match(await panel.innerText(),new RegExp(player.sourceUid));
    assert.equal(await dialog.locator('#record-tab-penalties,#record-tab-ranking').count(),0);
    assert.equal(await dialog.locator('#record-tab-total-power').count(),1);
    await dialog.locator('.player-body').evaluate(n=>n.scrollTop=0);
    assert.doesNotMatch(await panel.locator('[data-fact=Profession]').innerText(),/Not recorded/);
    assert.deepEqual(await dialog.locator('.player-name-line .profile-gender-marker').allTextContents(),player.server==='1616'?['♀']:['♂']);
    await capture('outside');
    if(process.env.PROFILE_PREVIEW){
     for(let i=0;i<2;i++){
      const theme=await page.locator('html').getAttribute('data-hub-theme');
      await capture('overview-'+theme+'-');
      await gameLanguage.scrollIntoViewIfNeeded();
      await capture('language-'+theme+'-');
      await panel.locator('.combat-readings').screenshot({path:process.env.PROFILE_PREVIEW+'stats-'+theme+'-'+width+'.png'});
      await dialog.locator('.record-theme:visible').click();
      await dialog.locator('.player-body').evaluate(n=>n.scrollTop=0);
     }
    }
    if(process.env.PROFILE_PREVIEW)await panel.locator('.combat-readings').screenshot({path:process.env.PROFILE_PREVIEW+'combat'+width+'.png'});
    assert.deepEqual(await panel.locator('[data-stat] dd').evaluateAll(ns=>ns.filter(n=>n.clientHeight>32).map(n=>n.textContent)),[]);
    if(process.env.PROFILE_PREVIEW)await panel.screenshot({path:process.env.PROFILE_PREVIEW+'details'+width+'.png'});
    assert.deepEqual(await dialog.locator('.record-facts,.record-facts dl,.record-facts dd,.metric-reading').evaluateAll(ns=>
     ns.filter(n=>n.scrollWidth>n.clientWidth+2).map(n=>n.className)),[]);
    if(width===320){
     for(const lang of ['ar','de','es','fr','ko','pl','pt','vi','zh-CN','zh-TW','en']){
      const expected=lang==='en'?'Game language':JSON.parse(fs.readFileSync('locales/hub/'+lang+'.json','utf8'))['Game language'];
      assert(await page.evaluate(code=>window.NovaHubI18n.setLanguage(code),lang));
      assert.equal(await gameLanguage.locator('dt').innerText(),expected);
      assert.equal(await gameLanguage.locator('bdi').innerText(),'简体中文');
      assert.equal(await gameLanguage.evaluate(node=>node.scrollWidth<=node.clientWidth+2),true);
     }
    }
    const mismatch=Number(player.server)+1;
    stats.gameLanguage.server=mismatch;stats.profile.server=mismatch;
    for(const board of Object.values(stats.boards))board.server=mismatch;
    stats.likes=fields.likes={value:0,observedAt};
    await panel.locator('.stat-refresh').click();
    await dialog.locator('[data-metric=likes] strong').getByText('0',{exact:true}).waitFor();
    assert.equal(await gameLanguage.count(),0);
    assert.equal(await panel.locator('[data-stat],[data-board]').count(),0);
    assert.equal(await dialog.locator('[data-board=thp]').count(),0);
    assert.equal(await metric('power'),'162,800,000');
    assert.equal(await panel.locator('.combat-readings').evaluate(n=>n.open),true);
    stats.gameLanguage={server:Number(player.server),value:'ja',observedAt};
    stats.profile.server=Number(player.server);
    stats.likes=fields.likes={value:23,observedAt};
    await page.clock.fastForward(31000);
    await dialog.locator('[data-metric=likes] strong').getByText('23',{exact:true}).waitFor();
    assert.equal(await gameLanguage.locator('bdi').innerText(),'日本語');
    assert.match(await panel.locator('[data-fact="Preferred language"]').innerText(),/Français/);
    stats=null;
    await panel.locator('.stat-refresh').click();
    await dialog.locator('[data-metric=likes] small').getByText('Unavailable').waitFor();
    assert.equal(await panel.locator('[data-stat]').count(),0);
    assert.equal(await metric('gamePower'),'241,573,920');
    assert.equal(await metric('likes'),'—');
    assert.deepEqual(errors,[]);console.log('Cross-alliance profile, refresh, history graph, roster, keyboard, themes, dates, reset and empty state passed at',width);
   }catch(e){
    console.error(errors,(await page.locator('body').innerText()).slice(-650));
    if(process.env.PROFILE_PREVIEW)await page.screenshot({path:process.env.PROFILE_PREVIEW+'error'+width+'.png'});
    throw e;
   }finally{await page.close();}
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

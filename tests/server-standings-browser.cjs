// Static files and synthetic reads only. Reject all unhandled routes before any network traffic.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const {allianceLabel}=await import('../server-standings.mjs');
 assert.equal(allianceLabel({id:'12345678',tag:'MiXe',name:'Stars'}),'[MiXe] Stars');
 assert.equal(allianceLabel({id:'12345678',leader:'Hawk',count:80}),'R5 · Hawk · 80');
 assert.equal(allianceLabel({id:'12345678',first:'Cloud'}),'Cloud');
 assert.equal(allianceLabel({id:'12345678'}),'—');
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,
  args:['--disable-background-networking','--disable-component-update','--no-first-run','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{
  for(const width of [1440,1155,768,390,320]){
   const page=await browser.newPage({serviceWorkers:'block',hasTouch:width<400,viewport:{width,height:width<400?844:960},reducedMotion:'reduce'});
   page.setDefaultTimeout(7000);
   const errors=[],now=Date.parse('2026-12-17T18:00:00Z');
   const player={key:'sample',name:'Summer Sky',server:'1616',alliance:'NvSP',allianceRank:'R4',power:162.8,gamePower:241573920,hqLevel:35,kills:4291103,sourceUid:'10019879',totalCount:1};
   let denied=false,empty=false;
   const snapshot=b=>{
    const members=b.board==='members',alliances=b.board.startsWith('alliance_');
    const away=b.server===1610;
    if(away)assert((!b.allianceId||b.allianceId==='remote')&&!b.capturedAt);
    const captures=[0,1].map(i=>new Date(now-i*86400000).toISOString());
    const teams=[{id:'test1',tag:'NoVa',name:'Northstar'},{id:'test2',tag:'LA',name:'Light'},
      ...['SeaS','7GS','HeRo','North','TN','B14X','MiXe','Dusk'].map(tag=>({tag,id:'fixture-'+tag}))];
    const results=Array.from({length:members?92:100},(_,i)=>{
     const name=['Summer Sky','Onyx','Artemis','Northwind','Marea','Raven','Evergreen','Amber Dawn','Tundra','Arcadia'][i]||'Pilot '+(i+1);
     const score=(b.board==='kills'?4291103:253728017)-i*27115;
     return {name:b.allianceId==='test2'?'West '+i:name,key:!i&&!alliances?'sample':undefined,rosterId:alliances&&!away&&i===1?'test2':undefined,tag:members?'':['TN','LA','NvSP','W'][i%4],score,rank:i+1,role:members?i?3:5:null,hq:i===3?null:35-i%4,
      professionType:i===3?null:i%2?101:102,professionLevel:i===3?null:93-i%9,
      kills:i===3?null:4155221-i*1119,previousKills:4108192-i*1119,previousHQ:i===2?32:undefined,
      previousScore:i===3?null:score-[11009,9011,5321,-421,0,-3700][i%6],previousRank:i===3?null:i<6?[1,3,2,4,6,5][i]:i+1};
    });
    if(away){
     teams.splice(0,teams.length,{id:'remote',tag:'W',name:'West'});
     results[0]={...results[0],name:'Visitor',tag:'NvSP',key:undefined};
     if(members)delete results.at(-1).score;
    }
    return denied?{allowed:false}:{allowed:true,server:b.server,servers:[1610,1616],board:b.board,captures:empty?[]:captures,observedAt:b.capturedAt||captures[0],previousAt:b.capturedAt?null:captures[1],alliances:teams,allianceId:b.allianceId||teams[0].id,results:empty?[]:results};
   };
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
    if(b.action==='hub-squad-history')return json({history:[],current:null,scoutStats:null});
    if(b.operation==='server-standings')return json(snapshot(b));
    if(b.action==='player-search')return json(b.directoryView?{players:[player],totalCount:1}:[player]);
    if(b.action==='profile')return json({details:player,revision:1,hr:[],activity:[],badges:[],alliances:['NvSP']});
    if(b.kind==='member-absences')return json({canEdit:false,records:[],recorders:[]});
    if(b.action==='hub-content-list')return json(b.kind==='r3-plus'?{kind:'r3-plus',players:[]}:[]);
    return json({});
   });
   try{
    const visit=async key=>{
     await page.goto('https://hub.test/alliance-hub.html?view='+key+'#'+key);
     const panel=page.locator('[data-section="'+key+'"] .sr-shell');
     await panel.locator('tbody tr').first().waitFor();
     return panel;
    };
    async function check(root,name,n){
     assert.equal(await root.locator('tbody tr,.sr-chart-line,.sr-tile').count(),n);
     assert.deepEqual(await root.evaluate(el=>[el,...el.querySelectorAll('.sr-nav,.sr-picker,.sr-podium,.sr-tools,.sr-list,.sr-modes,.sr-sort,.sr-filters,.sr-stat,.sr-chart-line,.sr-tile,td')].filter(n=>n.scrollWidth>n.clientWidth+2).slice(0,4).map(n=>[n.tagName,n.innerText.slice(0,11),n.className,n.clientWidth,n.scrollWidth,getComputedStyle(n).width,getComputedStyle(n.parentElement).gridTemplateColumns])),[]);
     assert(await root.locator('.sr-search input').evaluate(e=>parseFloat(getComputedStyle(e).paddingInlineStart)>=32));
     if(process.env.PROFILE_PREVIEW)await page.screenshot({path:process.env.PROFILE_PREVIEW+name+width+'.png'});
    }
    async function switchBoard(root,key){
     const picker=root.locator('.sr-board-picker select');
     if(await picker.isVisible())await picker.selectOption(key);
     else await root.locator('[data-board="'+key+'"]').click();
     await root.locator('tbody tr').first().waitFor();
     assert.equal(await picker.inputValue(),key);
    }
    const top=await visit('server-top-100');await check(top,'top',100);
    await page.locator('#hub-theme-toggle').click();await check(top,'top-alt',100);
    await top.locator('input').fill('Onyx');assert.equal(await top.locator('tbody tr').count(),1);
    await top.locator('input').fill('');
    for(const k of ['thp','hero_power','alliance_kills','alliance_power','hq','overlord','total_power','kills']){
     await switchBoard(top,k);
     assert.equal(await top.locator('[data-board][aria-pressed="true"]').getAttribute('data-board'),k);
    }
    await top.locator('[data-mode="Chart"]').click();await check(top,'top-chart',100);
    await top.locator('[data-mode="Visual"]').click();await check(top,'top-visual',100);
    await top.locator('[data-mode="Table"]').click();
    await top.locator('select').first().selectOption('1610');
    await top.locator('tbody').getByText('Visitor',{exact:true}).waitFor();
    assert.equal(await top.locator('.sr-home').count(),0);
    await top.locator('select').first().selectOption('1616');
    await top.locator('tbody button').first().waitFor();
    await top.locator('.sr-picker select').last().selectOption({index:2});
    await top.locator('tbody tr').first().waitFor();
    assert.doesNotMatch(await top.locator('.sr-status').innerText(),/Compared with/);
    await top.locator('tbody [data-column=score] button').first().click();
    await page.locator('#directory-profile #record-tab-kills').waitFor();
    await page.keyboard.press('Escape');await page.locator('#directory-profile').waitFor({state:'hidden'});
    const board=await visit('server-top-100');
    await switchBoard(board,'alliance_power');
    assert.equal(await board.locator('tbody button').count(),1);
    await board.locator('.sr-picker select').last().selectOption({index:2});
    await board.locator('tbody tr').first().waitFor();
    await board.locator('input').fill('[LA]');
    await board.locator('tbody button').filter({hasText:'Onyx'}).click();
    const linked=page.locator('.sr-members');
    await linked.locator('tbody').getByText('West 0',{exact:true}).waitFor();
    assert.equal(await linked.locator('.sr-choice select').inputValue(),'test2');
    await linked.locator('.sr-stat .sr-link').click();await page.locator('#directory-profile').waitFor();
    await page.keyboard.press('Escape');await page.locator('#directory-profile').waitFor({state:'hidden'});
    await linked.locator('.sr-return').click();
    await board.locator('tbody tr').first().waitFor();
    assert.equal(await board.locator('input').inputValue(),'[LA]');
    assert.equal(await board.locator('tbody tr').count(),25);
    assert.equal(await board.locator('.sr-picker select').last().inputValue(),new Date(now-86400000).toISOString());
    const roster=await visit('alliance-members');await check(roster,'members',92);
    await page.locator('#hub-theme-toggle').click();await check(roster,'members-alt',92);
    assert.equal(await roster.locator('.sr-choice select option:checked').innerText(),'[NoVa] Northstar');
    assert.equal(await roster.locator('.sr-alliance-tag').textContent(),'[NoVa]');
    if(await roster.locator('.sr-shortcuts').isVisible()){
      assert(await roster.locator('.sr-choice').evaluate(e=>e.offsetHeight<55));
      if(width===1155&&process.env.PROFILE_PREVIEW){
       await roster.locator('.sr-choice select').click();
       await page.screenshot({path:process.env.PROFILE_PREVIEW+'choice.png'});
       await page.keyboard.press('Escape');
      }
      await roster.locator('.sr-shortcuts').getByText('LA',{exact:true}).click();
      await roster.locator('tbody').getByText('West 0',{exact:true}).waitFor();
      await roster.locator('.sr-choice select').selectOption('test1');
      await roster.locator('tbody tr').first().waitFor();
    }
    if(await roster.locator('thead').isVisible()){
     await roster.locator('th[data-column=kills] button').click();
     assert.equal(await roster.locator('th[data-column=kills]').getAttribute('aria-sort'),'descending');
    }
    await roster.locator('.sr-search input').fill('impossible-name');
    await roster.locator('.sr-content > .sr-clear').click();
    await roster.locator('.sr-filter').click();
    await roster.locator('.sr-filters select').nth(1).selectOption('101');
    await roster.locator('.sr-sort select').selectOption('kills');
    await roster.locator('[data-mode="Chart"]').click();
    await roster.locator('.sr-caption select').selectOption('kills');
    await check(roster,'chart',45);
    await roster.locator('.sr-reverse').click();
    assert.equal(await roster.locator('.sr-chart-line .sr-place').first().textContent(),'#92');
    await roster.locator('[data-mode="Visual"]').click();
    await check(roster,'visual',45);
    await roster.locator('.sr-search input').fill('#2');assert.equal(await roster.locator('.sr-tile').count(),1);
    await roster.locator('[data-mode="Table"]').click();
    assert.equal(await roster.locator('tbody .sr-place').first().textContent(),'#2');
    await roster.locator('.sr-filters .sr-clear').click();
    await roster.locator('.sr-filters select').first().selectOption('5');
    assert.equal(await roster.locator('tbody tr').count(),1);
    await roster.locator('.sr-choice select').selectOption('test2');
    await roster.locator('tbody').getByText('West 0',{exact:true}).waitFor();
    await roster.locator('.sr-picker select').first().selectOption('1610');
    await roster.locator('tbody').getByText('Visitor',{exact:true}).waitFor();
    assert.equal(await roster.locator('tbody tr').count(),92);
    assert.equal(await roster.locator('.sr-summary strong').nth(1).textContent(),'—');
    assert.equal(await roster.locator('.sr-number').last().textContent(),'—');
    assert.equal(await roster.locator('.sr-choice select').inputValue(),'remote');
    empty=true;await roster.locator('.sr-refresh').click();await roster.locator('.sr-empty').waitFor();
    assert(await roster.locator('.sr-picker select').first().isVisible());
    denied=true;await roster.locator('.sr-refresh').click();await roster.getByText('Leader access required').waitFor();
    assert.equal(await roster.locator('tbody tr,.sr-stat,.sr-choice option').count(),0);
    assert.deepEqual(errors,[]);console.log('Top 100, movements, linked profiles, filters, alliances and no-access states passed at',width);
   }catch(e){
    console.error(errors,(await page.locator('body').innerText()).slice(-650));
    if(process.env.PROFILE_PREVIEW)await page.screenshot({path:process.env.PROFILE_PREVIEW+'error'+width+'.png'});
    throw e;
   }finally{await page.close();}
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

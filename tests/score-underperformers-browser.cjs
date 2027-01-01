// The complete Hub, using mock endpoints and fictional player records only.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const week='2026-12-14',previous='2026-12-07',today='2026-12-19';
const names=['Meadow','Atlas','River','North Star','Zéphyr','Kestrel','Vega','Summit','Harbor','Echo','Cloud','Rush','Phoenix','Jade'];
const days=[[22,1,14,8,19,4],[7.2,16,19,7.4,21,7.2],[6,0,8,9,12,10],[4,8,7.2,15,8,8],[4,10,8,7.4,5,10],[15,10,7.2,7.2,24,21],[7.2,7.2,7.2,7.2,20,20],[0],[1.3],[2],[3],[5],[6.7],[7.199999]];
const members=names.map((name,i)=>({name,key:'p'+i,server:'1616',alliance:'NvSP',allianceRank:i%2?'R3':'R4',sourceUid:String(10000+i),
 aliases:i===1?['northwind']:[],totalCount:names.length,daily:{vs:{week,days:Object.fromEntries(days[i].map((n,j)=>['2026-12-'+(14+j),Math.round(n*1e6)]))}}}));
const donations=[26750,35000,0,35001,20000,29876,30000,null,12500,34000,500,18000,45000,36000];
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 const page=await browser.newPage({viewport:{width:1440,height:1020},reducedMotion:'reduce',serviceWorkers:'block'});
 const errors=[],requests=[];
 try{
  page.setDefaultTimeout(6000);
  await page.clock.setFixedTime(new Date(today+'T18:00:00Z'));
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
  await page.addInitScript(()=>sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'fixture',leaderEmail:'leader@example.test',role:'r4'}})));
  const plans=new Map([[week,{week,mode:'hold',revision:1}]]);
  let fail=false;
  await page.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.hostname==='hub.test'){
    const file=path.resolve('.'+url.pathname);
    if(!file.startsWith(process.cwd()+path.sep)||!fs.existsSync(file))return route.abort();
    return route.fulfill({path:file});
   }
   if(url.pathname.endsWith('/assets/nova-transparent.png'))return route.fulfill({path:'assets/sign-in/nova.webp'});
   if(req.method()==='OPTIONS')return route.fulfill({headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST'}});
   if(req.method()!=='POST')return route.abort();
   const body=req.postDataJSON();requests.push(body);
   const json=data=>route.fulfill({json:data,headers:{'Access-Control-Allow-Origin':'*'}});
   if(body.action==='hub-access')return json({displayName:'Fixture',role:'r4',alliances:['NvSP']});
   if(body.kind==='member-absences')return json({canEdit:true,records:[],recorders:[]});
   if(body.kind==='vs-membership')return json({today:'2026-12-22',notes:[]});
   if(body.kind==='vs-train-protection')return json({today,days:[]});
   if(body.kind==='vs-opponents')return json({opponent:{tag:'Rival',server:1617},scoresIncluded:true,members:[]});
   if(body.profileOperation==='week-get')return json(plans.get(body.week)??{week:body.week,mode:'win',revision:0});
   if(body.profileOperation==='week-save'){
    assert.equal(body.expectedRevision,plans.get(body.week).revision);
    const saved={week:body.week,mode:body.mode,limits:body.limits,revision:body.expectedRevision+1};
    plans.set(body.week,saved);
    return json(saved);
   }
   if(body.action==='player-search')return json(body.week===previous?members.map(p=>({...p,daily:{vs:{week:previous,days:{[previous]:p.name==='River'?0:20000000}}}})):members);
   if(body.kind==='donation-score-editor')return json({week:body.week,today,players:members.map((p,i)=>({key:p.key,weeklyTotal:donations[i]}))});
   if(body.action==='profile'&&body.includeActivity){
    if(fail)return json({error:'temporary error'});
    const member=members.find(m=>m.key===body.playerKey);
    const activity=Object.entries(member.daily.vs.days).map(([date,score])=>({metric:'vs',date,period:'day',score}));
    activity.push({metric:'vs',period:'day',date:previous,score:member.name==='River'?0:20000000},
     {metric:'donations',period:'week',date:previous,score:member.name==='Meadow'?5000:40000},
     {metric:'donations',period:'week',date:week,score:25000});
    return json({key:member.key,details:member,activity});
   }
   return json([]);
  });
  const panel=page.locator('.score-underperformers'),rows=panel.locator('.su-row'),tabs=page.locator('.score-tabs');
  const click=id=>panel.locator('[data-choice="'+id+'"]').click();
  const wait=async n=>{await page.waitForFunction(n=>document.querySelectorAll('.su-row').length===n,n);};
  const shot=async name=>{if(process.env.SU_PREVIEW)await page.screenshot({path:process.env.SU_PREVIEW+'-'+name+'.png'});};
  const sizes=async(name,widths)=>{
   for(const width of widths){
    await page.setViewportSize({width,height:940});
    await page.waitForTimeout(90);
    await shot(name+'-'+width);
    const overflow=await page.locator('.vs-controls,.score-tabs,.score-underperformers,.su-table,.su-row,.su-stat,.report-tools,.su-guide,.report-mast').evaluateAll(list=>list.filter(el=>el.scrollWidth>el.clientWidth+2).map(el=>[el.className,el.scrollWidth,el.clientWidth]));
    assert.deepEqual(overflow,[],name+' '+width+' '+JSON.stringify(overflow));
   }
  };
  await page.goto('https://hub.test/alliance-hub.html#vs');
  await page.locator('#hub-tutorial').click();
  await page.locator('[data-tutorial="2"]').click();
  assert.match(await page.locator('.nt-description').innerText(),/06:00 train penalty/);
  await page.locator('[data-tutorial="next"]').click();
  assert.match(await page.locator('.nt-description').innerText(),/Underperformers/);
  await page.locator('#nt-language').selectOption('es');
  assert.match(await page.locator('.nt-description').innerText(),/Fuera del objetivo/);
  await page.locator('[data-tutorial="close"]').click();
  await tabs.getByText('Underperformers').click();await wait(13);
  assert.equal(requests.filter(r=>r.includeActivity).length,0);
  assert.equal(await rows.first().locator('bdi').first().textContent(),'Meadow');
  assert.equal(await rows.first().locator('.su-gap bdi').textContent(),'17,400,000');
  await rows.first().locator('.su-toggle').click();
  assert.equal(await panel.locator('.su-records li').count(),3);
  await panel.locator('.su-rescue').click();
  const rescue=panel.locator('.su-legend');
  await rescue.waitFor();
  assert.match(await rescue.innerText(),/blocks all Awards Trains for two weeks/);
  await shot('rescue');
  await page.keyboard.press('Escape');await rescue.waitFor({state:'hidden'});await page.mouse.click(660,190);
  await sizes('vs',[1440,1160,910,760,390,320]);
  await page.setViewportSize({width:1366,height:900});
  await panel.locator('[data-reason=high]').click();await wait(4);
  await panel.locator('input').fill('northwind');await wait(1);
  assert.equal(await rows.first().locator('.su-place').textContent(),'3');
  await panel.locator('input').fill('');
  await panel.locator('[data-reason=all]').click();await wait(13);
  await click('chart');await panel.locator('.su-graph').first().waitFor();
  await sizes('chart',[1366,390]);
  await page.setViewportSize({width:1366,height:900});
  await page.getByRole('button',{name:'Previous week',exact:true}).click();await wait(1);
  assert.equal(await rows.first().locator('bdi').first().textContent(),'River');
  fail=true;await click('life');await panel.getByText('Try Again',{exact:true}).waitFor();fail=false;
  await panel.getByText('Try Again',{exact:true}).click();await wait(13);
  await click('table');
  await panel.locator('select').first().selectOption('win');await wait(1);
  await panel.locator('select').first().selectOption('all');await wait(13);
  for(const format of ['xlsx','pdf','png','jpg']){
   await panel.locator('.su-download').click();
   const event=page.waitForEvent('download');
   await panel.locator('.su-menu button').filter({hasText:new RegExp(format,'i')}).click();
   const download=await event;
   const file=await download.path();
   assert.ok(download.suggestedFilename().endsWith('.'+format));
   assert.ok(fs.statSync(file).size>5000);
   if(process.env.SU_PREVIEW)await download.saveAs(process.env.SU_PREVIEW+'-example.'+format);
  }
  await sizes('life',[1440,1000,820,390,320]);
  await page.evaluate(()=>window.NovaHubI18n.setLanguage('ar'));
  await sizes('rtl',[1440,390,320]);
  await page.evaluate(()=>window.NovaHubI18n.setLanguage('de'));
  await sizes('de',[1120,720,320]);
  await page.evaluate(()=>window.NovaHubI18n.setLanguage('en'));
  await page.setViewportSize({width:1366,height:900});
  await rows.first().locator('.report-link').click();await page.locator('#directory-profile .player-vs-dashboard').waitFor();
  await page.keyboard.press('Escape');
  // Change both bounds without changing the Hold strategy. Check a new
  // miss, a cleared one, a boundary score, lifetime and an untouched week.
  await click('week');await wait(1);
  await page.getByRole('button',{name:'Next week',exact:true}).click();await wait(13);
  await click('life');await wait(13);
  await click('week');await wait(13);
  const vega=rows.filter({hasText:'Vega'}),kestrel=rows.filter({hasText:'Kestrel'});
  assert.equal(await vega.count(),0);assert.equal(await kestrel.count(),1);
  const limits=panel.locator('.su-limits bdi');
  assert.equal(await limits.first().textContent(),'7.2M–14M');
  await panel.locator('.su-edit-limits').click();
  const editor=page.locator('#vs-plan-editor');
  await editor.locator('input').nth(0).fill('8');
  await editor.locator('input').nth(1).fill('22');
  await editor.getByRole('button',{name:'Review changes'}).click();
  await editor.getByRole('button',{name:'Confirm & save'}).click();
  await editor.waitFor({state:'detached'});
  await vega.waitFor();
  assert.equal(await limits.first().textContent(),'8M–22M');
  assert.equal(await kestrel.count(),0);
  assert.equal(await vega.locator('.su-gap bdi').textContent(),'800,000');
  assert.equal(await rows.filter({hasText:'Meadow'}).locator('.su-high bdi').textContent(),'0');
  await vega.locator('.su-toggle').click();
  assert.equal(await panel.locator('.su-range').textContent(),'8M–22M');
  await shot('limits-edited');
  await click('life');await vega.waitFor();
  assert.equal(await vega.locator('.su-gap bdi').textContent(),'800,000');
  assert.equal(await kestrel.count(),0);
  await panel.locator('select').first().selectOption('win');await wait(1);
  assert.equal(await rows.first().locator('bdi').first().textContent(),'River');
  await click('week');await wait(13);
  await page.getByRole('button',{name:'Previous week',exact:true}).click();await wait(1);
  assert.equal(await limits.first().textContent(),'7.2M+');
  await page.getByRole('button',{name:'Next week',exact:true}).click();await vega.waitFor();
  assert.equal(await limits.first().textContent(),'8M–22M');
  await page.locator('[data-hub-view="donations"]').first().click();
  await page.locator('.donation-weekly-grid').waitFor();
  await tabs.getByText('Underperformers').click();await wait(9);
  await panel.locator('select[aria-label="Filter member rank"]').selectOption('R3');
  assert.ok(await rows.count()<9);
  await panel.locator('select[aria-label="Filter member rank"]').selectOption('all');await wait(9);
  await panel.locator('select[aria-label="Sort by"]').selectOption('average');
  assert.equal(await rows.first().locator('bdi').first().textContent(),'Echo');
  await panel.locator('select[aria-label="Sort by"]').selectOption('rank');
  await page.evaluate(()=>document.documentElement.dataset.hubTheme='dark');
  await click('chart');
  await sizes('dn',[1440,800,390,320]);
  await click('table');await click('life');await wait(1);
  assert.equal(await rows.first().locator('bdi').first().textContent(),'Meadow');
  await rows.first().locator('.report-link').click();await page.locator('#directory-profile .dn-history').waitFor();
  assert.deepEqual(errors,[]);
  console.log('PASS score review, scope, profile links, search, plan filters, week changes, retry, four exports, mobile, dark and RTL');
 }catch(e){console.error((await page.locator('.score-underperformers').innerText().catch(()=>'' )).slice(0,440));throw e;}
 finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

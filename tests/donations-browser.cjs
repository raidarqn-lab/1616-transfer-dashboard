const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{
  const page=await browser.newPage({viewport:{width:1366,height:870},reducedMotion:'reduce',serviceWorkers:'block',hasTouch:true});
  page.setDefaultTimeout(5500);
  await page.clock.setFixedTime(new Date('2026-12-24T19:00:00Z'));
  const errors=[],week='2026-12-21';
  const changes=[],excuses=new Map();
  const players=['Alpine','Beacon','Cedar','Cloud','Comet','Evergreen','Falcon','Indigo','Juniper','Luna','Maple','Orion'].map((name,i)=>({name,key:name,server:'1616',alliance:'NvSP',allianceRank:i%3?'R3':'R4',scoreService:i===4?[{start:'2026-12-23'}]:[]}));
  const totals=[42500,26750,35000,null,14700,36900,0,38100,32000,41300,null,35400];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'fixture',leaderEmail:'leader@example.test',role:'r4'}})));
  await page.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.hostname==='hub.test'){
    const file=path.resolve('.'+url.pathname);
    if(!file.startsWith(process.cwd()+path.sep)||!fs.existsSync(file))return route.abort();
    return route.fulfill({path:file});
   }
   if(req.method()==='OPTIONS')return route.fulfill({headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST'}});
   if(req.method()!=='POST')return route.abort();
   const json=data=>route.fulfill({json:data,headers:{'Access-Control-Allow-Origin':'*'}});
   const body=req.postDataJSON();
   if(body.action==='hub-access')return json({displayName:'Fixture',role:'r4',alliances:['NvSP']});
   if(body.kind==='member-absences')return json({canEdit:true,records:[],recorders:[]});
   if(body.action==='profile'&&body.includeActivity)return json({details:players.find(p=>p.key===body.playerKey),activity:[42500,29750,35000,37800,25700,0,39500,41000,36500,31250].map((score,i)=>({metric:'donations',period:'week',score,bounty:'DNW-'+i,date:new Date(Date.parse(week)-7*i*86400000).toISOString().slice(0,10)}))});
   if(body.kind==='vs-train-protection'){
    if(body.action==='hub-content-save'){
     changes.push(body);
     excuses.set(body.playerKey,{playerKey:body.playerKey,date:body.date,protected:body.protected,revision:body.revision+1});
    }
    return json({today:'2026-12-24',days:[...excuses.values()]});
   }
   if(body.kind==='donation-weekly-editor'){
    const index=players.findIndex(p=>p.key===body.playerKey);
    assert.equal(body.period,'week');assert.equal(body.date,week);
    if(body.action==='hub-content-save')totals[index]=body.score;
    return json({version:2,score:totals[index]});
   }
   if(body.kind==='donation-score-editor')return json({week:body.week,today:'2026-12-24',players:players.map((p,i)=>({key:p.key,weeklyTotal:totals[i]}))});
   if(body.action==='player-search')return json(players);
   return json([]);
  });
  await page.goto('https://hub.test/alliance-hub.html#donations');
  const table=page.locator('.donation-weekly-grid'),dialog=page.locator('#directory-profile');
  await table.waitFor();
  // Keep a saved hidden Rank column working after the visible label changes.
  const rankColumn=table.locator('th[data-roster-column="Rank"]');
  assert.equal(await rankColumn.textContent().then(text=>text.replace(' ↕','')),'Member Rank');
  const columns=page.locator('.personal-view-tools').getByText('Columns',{exact:true});
  await columns.click();
  const rankToggle=page.getByRole('switch',{name:'Member Rank',exact:true});
  await rankToggle.uncheck();await rankColumn.waitFor({state:'hidden'});
  await page.reload();await table.waitFor();
  assert.equal(await rankColumn.count(),1);assert(await rankColumn.isHidden());
  await columns.click();assert(!await rankToggle.isChecked());
  await rankToggle.check();await rankColumn.waitFor();await columns.click();
  const shot=async name=>{if(process.env.DN_PREVIEW)await page.screenshot({path:process.env.DN_PREVIEW+'-'+name+'.png'});};
  const summary=page.locator('#directory-results .dn-overview');
  const rows=table.locator('tbody tr:visible');
  const sizes=async (name,selector)=>{
   for(const width of [1366,840,390,320]){
    await page.setViewportSize({width,height:870});
    await shot(name+'-'+width);
    const overflow=await page.locator(selector).evaluateAll(list=>list.filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>[el.className,el.scrollWidth,el.clientWidth]));
    assert.deepEqual(overflow,[],name+' '+width+' '+JSON.stringify(overflow));
   }
   await page.setViewportSize({width:1366,height:870});
  };
  await page.mouse.move(0,0);
  assert.deepEqual(await summary.locator('.dn-metric strong').allTextContents(),['35,000','31,994']);
  await sizes('main','#directory-results,.score-table-scroll,.dn-overview,.vs-controls');
  const filter=(root,tone)=>root.locator('.dn-filters button[data-tone='+tone+']').click();
  for(const [status,count] of [['below',3],['missing',2],['excused',1],['met',6],['all',12]]){
   await filter(summary,status);assert.equal(await rows.count(),count);
  }
  const beacon=rows.filter({hasText:'Beacon'}).locator('.dn-excuse');
  const reason=page.locator('dialog[open] input[name=reason]');
  await beacon.waitFor();
  assert.equal(await rows.locator('.dn-excuse').count(),3,'only recorded below-target totals, including zero');
  await page.setViewportSize({width:390,height:840});
  await beacon.tap();
  await reason.fill('   ');
  await reason.press('Enter');
  assert(await reason.isVisible());
  await reason.press('Escape');
  await reason.waitFor({state:'hidden'});
  assert.equal(changes.length,0);
  await beacon.tap();
  await reason.fill('  Away this week  ');
  await page.getByRole('button',{name:'Save excuse',exact:true}).tap();
  await table.locator('.dn-excuse[aria-pressed=true]').waitFor();
  assert.equal(changes.length,1);
  const {metric,playerKey,date,score,protected:active,reason:note}=changes[0];
  assert.deepEqual([metric,playerKey,date,score,active,note],['donations','Beacon',week,26750,true,'Away this week']);
  await beacon.tap();
  await rows.filter({hasText:'Beacon'}).locator('.dn-excuse[aria-pressed=false]').waitFor();
  assert.equal(changes.length,2);
  assert.equal(changes[1].protected,false);
  assert.equal(changes[1].revision,1);
  await page.setViewportSize({width:1366,height:870});
  await page.locator('.vs-more').click();
  await page.locator('.vs-tools .score-upload-action').waitFor();
  assert.equal(await page.locator(".vs-tools [data-reply-topic=vs]:visible,.vs-tools [data-reply-practice=vs]:visible").count(),0);
  await page.keyboard.press('Escape');
  await table.locator('tbody tr').first().locator('td button').first().click();
  await dialog.locator('[data-section=donations]').waitFor();
  await page.mouse.move(0,0);
  const metrics=dialog.locator('.dn-metric strong');
  assert.deepEqual(await metrics.allTextContents(),['30,722','32,063','56%','35,000']);
  assert.equal(await dialog.locator('.dn-current-week').count(),1);
  await sizes('player','.player-body,.dn-overview,.dn-week');
  assert.equal(await dialog.locator('.dn-week').count(),8);
  await dialog.locator('.dn-more').click();
  assert.equal(await dialog.locator('.dn-week').count(),10);
  await filter(dialog,'below');
  assert.equal(await metrics.first().textContent(),'30,722','status filter preserves the overall average');
  assert.equal(await dialog.locator('.dn-week').count(),4);
  await dialog.locator('.dn-week summary').first().click();
  await dialog.getByText(/DNW-1/).waitFor();
  await filter(dialog,'all');
  await page.setViewportSize({width:390,height:840});
  for(const lang of ['es','ar','de','en']){
   assert(await page.evaluate(l=>window.NovaHubI18n.setLanguage(l),lang));
   assert(await dialog.locator('.player-body').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   assert(await page.locator('.score-table-scroll').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  }
  await dialog.evaluate(d=>d.close());
  await table.getByRole('button',{name:'Edit weekly donations for Cloud'}).click();
  await page.locator('#vs-edit-score').fill('35100');
  await page.getByRole('button',{name:'Save Score'}).click();
  await table.getByText('35,100',{exact:true}).waitFor();
  assert.equal(await summary.locator('.dn-metric strong').last().textContent(),'32,305');
  await filter(summary,'met');
  assert.equal(await rows.count(),7);
  console.log('PASS donation summaries, filters, details, score edits, compact widths and RTL');
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});

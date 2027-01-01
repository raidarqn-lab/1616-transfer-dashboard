// Full VS page, using fictional scores and a deliberately delayed opponent.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{
  const page=await browser.newPage({locale:'en-US',serviceWorkers:'block',viewport:{width:1366,height:920},reducedMotion:'reduce'});
  await page.addInitScript(()=>localStorage.setItem('nova-portal-language','en'));
  let scoutLive,lateOfficial;
  let probes=0,reads=0,minute=1,scoutReady=false,opponentReads=0;
  page.setDefaultTimeout(6000);
  await page.clock.setFixedTime(new Date('2026-12-24T19:00:00Z'));
  const errors=[],opponent=Promise.withResolvers(),week='2026-12-21';
  let rejectMove=true,mode='hold',stored;
  const homeNotes=[
   {uid:'123',key:'Scorer',name:'Scorer',revision:1,events:[{date:'2026-12-22',observedOn:'2026-12-24',destination:'BaDa',confirmed:true,source:'Alliance roster'}]},
   {uid:'456',key:'Former',name:'Former',revision:2,events:[
    {date:'2026-12-21',destination:'NvSP',confirmed:false},
    {date:'2026-12-23',observedOn:'2026-12-23',destination:'BaDa',confirmed:false}]}
  ];
  const protections=new Map(),changes=[];let rejectSave=false;
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'fixture',leaderEmail:'leader@example.test',role:'r4'}})));
  await page.addInitScript(()=>localStorage.setItem('nova-roster-view-v1:fixture:vs',JSON.stringify({
   hidden:['Mon','Thu'],filter:{mode:'all',children:[{field:'name',op:'eq',value:'Nonexistent'}]}
  })));
  await page.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());
   const photoPath='/storage/v1/object/sign/nova-player-photos/game/';
   if(url.pathname.startsWith(photoPath))return route.fulfill({path:'assets/sign-in/nova.webp'});
   if(url.hostname==='hub.test'){
    const file=path.resolve('.'+url.pathname);
    if(!file.startsWith(process.cwd()+path.sep)||!fs.existsSync(file))return route.abort();
    return route.fulfill({path:file});
   }
   if(req.method()==='OPTIONS')return route.fulfill({headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST'}});
   if(req.method()!=='POST')return route.abort();
   const json=data=>route.fulfill({json:data,headers:{'Access-Control-Allow-Origin':'*'}});
   const body=req.postDataJSON();
   if(url.pathname.endsWith('/player-photos'))return json({photos:[{
    slot:1,current:true,name:body.playerKey,url:'https://lastwar-cdn.akamaized.net/metadata.jpg',
    copy:url.origin+photoPath+'80000000-2222-4444-8888-123456789010?token=fixture'
   }]});
   if(body.action==='hub-access')return json({displayName:'Fixture',role:'r4',alliances:['NvSP']});
   if(body.kind==='vs-sync-status'){
    probes++;
    return json({week:body.week,scoutLive,observedOpponent:minute===2?'OTHER':'RIVAL',latest:{day:'2026-12-24',observedAt:'2026-12-24T17:00:00Z',importedAt:'2026-12-24T17:0'+minute+':00Z',partial:false}});
   }
   if(body.kind==='member-absences')return json({canEdit:true,records:[],recorders:[]});
   if(body.action==='profile'&&body.includeActivity&&body.playerKey==='Scorer'){
    return json({details:{server:'1616',alliance:'BaDa'},activity:[{metric:'vs',period:'day',score:500,date:week}]});
   }
   if(body.action==='profile'&&body.includeActivity&&body.playerKey==='Starter'){
    const scores=[
     [16,17,7.2,0],[8.23,6.31,9.43,10.12,18.4,17.71],[11,7.94,9.55,8.28,7.52,9.04],
     [7.2,8.65,9.28,7.199999,10.21,11.57],[10.72,9.64,7.59,9.11,7.85,12.06]
    ];
    return json({details:{server:'1616',alliance:'NvSP',allianceRank:'R3'},activity:scores.flatMap((days,i)=>days.map((score,j)=>({
     metric:'vs',period:'day',score:Math.round(score*1e6),date:new Date(Date.parse(week)+(j-7*i)*86400000).toISOString().slice(0,10)
    })))});
   }
   if(body.profileOperation==='week-save'){
    assert.equal(body.expectedRevision,1);assert.equal(body.week,week);assert.equal(body.confirmed,true);
    stored={week,mode:body.mode,limits:body.limits,note:body.note,revision:2};
    return json(stored);
   }
   if(body.profileOperation==='week-get'&&stored&&body.week===week)return json(stored);
   if(body.profileOperation==='week-get')return json({revision:1,mode:body.week===week?mode:body.week==='2026-12-07'?'unset':'win',note:'Leadership note '+ 'LongWord'.repeat(18)});
   if(body.kind==='vs-opponents'){
    await opponent.promise;
    assert.equal(body.action,'hub-content-list');
    opponentReads++;
    if(!scoutReady)return json({week:body.week,revision:1,opponent:{tag:'Rival',server:1617},members:[]});
    return json({week:body.week,revision:2,rosterSource:'scout',opponent:{tag:'Rival',server:1617},scoresIncluded:true,retrievedAt:'2026-12-24',members:[
     {uid:'880',name:'Maple',linkState:'linked',contactKey:'Maple',daily:{vs:{days:{[week]:21000000,'2026-12-24':10450000}}}}
    ]});
   }
   if(body.kind==='vs-train-protection'&&body.report==='player-notes'){
    assert.equal(body.action,'hub-content-list');
    if(body.playerKey!=='Starter')return json({});
    return json({playerKey:body.playerKey,notes:changes.slice().reverse().map(c=>({
     leader:c.protected?'River':'Lake',at:'2026-12-24T18:30:00Z',date:c.date,protected:c.protected,score:c.protected?c.score:null
    }))});
   }
   if(body.kind==='vs-train-protection'){
    const {action,playerKey,date,protected:protect,revision}=body;
    if(action==='hub-content-save'){
     if(rejectSave)return json({error:'Conflict'});
     changes.push(body);
     protections.set(playerKey+date,{playerKey,date,protected:protect,revision:revision+1});
    }
    return json({today:'2026-12-24',days:[...protections.values()]});
   }
   if(body.kind==='vs-membership'){
    const notes=body.alliance==='NvSP'?homeNotes:[];
    if(body.action==='hub-content-save'){
     assert.equal(body.operation,'confirm');
     const [player]=body.players,note=notes.find(n=>n.key===player.key);
     assert.equal(note.revision,body.revision);
     if(rejectMove)return json({error:'Conflict'});
     assert.equal(player.replaceSightings,true);
     note.events=[{...player,confirmed:true,source:'Leader confirmed'}];note.revision++;
    }
    return json({today:'2026-12-29',notes});
   }
   if(body.action==='player-search'&&body.duelView&&body.week===week){
    reads++;
    const sample=(name,alliance,start,end,points)=>({name,key:name,sourceUid:name==='Scorer'?'123':name==='Former'?'456':name==='Starter'?'9800123456001616':'9800123456001617',server:'1616',totalCount:4,
     alliance,scoreService:[{start,end}],daily:{vs:{week,days:name==='Starter'?{[week]:16000000,'2026-12-22':17000000,'2026-12-23':7200000,'2026-12-24':0,'2026-12-25':100}: {[week]:points,...(name==='Late'?{'2026-12-24':lateOfficial}:{})}}}});
    return json([sample('Starter','NvSP',null,null,0),sample('Late','NvSP',scoutLive?null:'2026-12-23',null,scoutLive?10000000:0),
     sample('Former','BaDa',null,week,0),sample('Scorer','BaDa',null,week,250)]);
   }
   return json([]);
  });
  await page.goto('https://hub.test/alliance-hub.html#vs',{waitUntil:'domcontentloaded'});
  const stage=page.locator('.vs-rivalry-stage');
  const plan=page.locator('.vs-plan'),rules=page.locator('.vs-rules');
  await plan.waitFor();
  async function checkLayout(){
   const boxes=await page.locator('.score-opponent').evaluate(root=>{
    const rect=q=>{const e=root.querySelector(q),{top,bottom,left,right,width,height}=e.getBoundingClientRect();return {top,bottom,left,right,width,height};};
    return {banner:rect('.vs-rivalry-stage'),mark:rect('.vs-rivalry-versus'),name:rect('.own strong'),enemy:rect('.opponent strong'),flag:rect('.vs-plan'),settings:rect('.vs-rescue>button')};
   });
   const {banner,mark,name,flag,settings,enemy}=boxes;
   assert(Math.abs((mark.left+mark.right-banner.left-banner.right)/2)<2&&mark.height>=26,JSON.stringify(boxes));
   assert(mark.top<name.bottom&&mark.bottom>name.top,JSON.stringify(boxes));
   assert(flag.top>=banner.top&&flag.bottom<=banner.bottom,JSON.stringify(boxes));
   for(const control of [flag,settings])for(const team of [name,enemy]){
    assert(control.bottom<=team.top||control.right<=team.left||control.left>=team.right,JSON.stringify(boxes));
   }
   assert(await page.locator('.vs-controls').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  }
  await plan.hover();
  await rules.waitFor();
  assert.match(await rules.innerText(),/Save week/);
  assert.match(await rules.innerText(),/Win .conserve.*Win .push/s);
  await page.keyboard.press('Escape');
  await rules.waitFor({state:'hidden'});
  await checkLayout();
  opponent.resolve();
  await stage.getByText('Rival',{exact:true}).waitFor();
  await page.locator('.vs-performance-grid .roster-identity-name').first().waitFor();
  await page.locator('.vs-performance-grid .roster-identity-photo img').first().waitFor();
  const awaiting=page.locator('.vs-roster-alert');
  await awaiting.getByText(/With sync connected/).waitFor();
  assert.equal(await awaiting.getByRole('button',{name:'Import Roster'}).count(),1);
  await page.locator('.vs-roster-tabs button').nth(1).click();
  await page.getByText('Waiting for the opponent roster.').first().waitFor();
  scoutReady=true;
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await page.locator('.vs-opponent-grid').getByText('Maple',{exact:true}).waitFor();
  await awaiting.waitFor({state:'detached'});
  const finished=opponentReads;
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await page.locator('.vs-roster-tabs button').first().click();
  assert.equal(opponentReads,finished);
  const players=await page.locator('.vs-performance-grid .roster-identity-name').allTextContents();
  assert.deepEqual(players.sort(),['Scorer','Starter']);
  assert.match(await page.locator('.vs-roster-tabs').innerText(),/NvSP · 2/);
  const snapshot=page.locator('.vs-roster-stats'),picker=snapshot.locator('select');
  const values=()=>snapshot.locator('strong').allTextContents();
  const tabs=page.locator('.vs-roster-tabs button');
  assert.equal(await page.locator('#directory-results .personal-view-tools').count(),0);
  assert.equal(await page.locator('.vs-performance-grid thead th:visible').count(),9);
  assert.equal(await picker.inputValue(),'2026-12-24');
  assert.equal(await picker.locator('option').count(),4);
  assert.deepEqual(await values(),['0','0','1','0','0','1']);
  await tabs.nth(1).click();
  assert.deepEqual(await values(),['10.45M','1','0','0']);
  await tabs.nth(2).click();
  assert.equal(await snapshot.isVisible(),false);
  await tabs.first().click();
  await picker.selectOption(week);
  assert.deepEqual(await values(),['16M','0','0','1','0','1']);
  await page.mouse.move(0,0);
  if(process.env.ROSTER_PREVIEW)await page.screenshot({path:process.env.ROSTER_PREVIEW+'-desktop.png'});
  const legend=page.locator('.vs-legend');
  assert.equal(await legend.isVisible(),false);
  await page.locator('.vs-rescue>button').click();
  await legend.waitFor();
  const guide=await legend.locator('.vs-rescue-step').allTextContents();
  assert.match(guide[0],/Rescue this day.*Health.*06:00/);
  assert.match(guide[1],/Undo rescue.*checkmark.*penalty returns/);
  assert.match(await legend.innerText(),/Two unprotected days.*one Save or Win \(conserve\) week/);
  assert.match(await legend.innerText(),/Scores, rank reviews, award eligibility and bookings stay unchanged/);
  if(process.env.VS_SCREENSHOTS)await legend.screenshot({path:process.env.VS_SCREENSHOTS+'-legend.png'});
  await page.keyboard.press('Escape');
  await legend.waitFor({state:'hidden'});
  const row=page.locator('.vs-performance-grid tbody tr').filter({hasText:'Starter'});
  const plus=row.locator('.vs-rescue-button');
  assert.equal(await plus.count(),3,'two overages and a recorded zero, no missing, future or on-target scores');
  assert.match(await plus.first().getAttribute('aria-label'),/Rescue this day.*Starter.*2026-12-21/);
  assert.match(await plus.first().getAttribute('aria-description'),/06:00 train penalty/);
  assert.match(await plus.last().getAttribute('title'),/below the daily minimum carry no train penalty/);
  const badge=row.locator('.vs-over-badge');
  assert.equal(await badge.count(),2);
  const before=await row.locator('.weekly-score').innerText();
  const reason=page.locator('dialog[open] input[name=reason]');
  const saveReason=async value=>{
   assert.equal(await reason.inputValue(),'','new excuses start empty');
   await reason.fill('  '+value+'  ');
   await page.getByRole('button',{name:'Save excuse',exact:true}).click();
   await reason.waitFor({state:'hidden'});
  };
  await plus.first().click();
  await reason.waitFor();
  assert(await reason.evaluate(input=>input===document.activeElement));
  await reason.fill('   ');
  await reason.press('Enter');
  assert(await reason.isVisible());
  await reason.press('Escape');
  await reason.waitFor({state:'hidden'});
  assert.equal(changes.length,0,'blank or cancelled reasons must never write');
  assert(await plus.first().evaluate(button=>button===document.activeElement));
  await plus.first().click();
  await saveReason('Approved absence');
  await row.locator('.vs-rescue-button[aria-pressed=true]').waitFor();
  assert.match(await plus.first().getAttribute('aria-label'),/Undo rescue.*Starter.*2026-12-21/);
  assert.equal(await badge.count(),0);
  assert.equal(await plus.count(),3,'protect a single overage before the second day');
  assert.equal(await row.locator('.weekly-score').innerText(),before);
  assert.equal(changes[0].date,week);
  assert.equal(changes[0].score,16000000);
  assert.equal(changes[0].playerKey,'Starter');
  assert.equal(changes[0].protected,true);
  assert.equal(changes[0].reason,'Approved absence');
  if(process.env.VS_SCREENSHOTS){
   await row.screenshot({path:process.env.VS_SCREENSHOTS+'-grid.png'});
  }
  await plus.first().click();
  await badge.first().waitFor();
  assert.equal(changes[1].revision,1);assert.equal(changes[1].protected,false);
  assert.equal(await badge.count(),2);
  await plus.last().click();
  await saveReason('Travel');
  await row.locator('.vs-rescue-button[aria-pressed=true]').waitFor();
  assert.equal(changes[2].score,0);
  assert.equal(changes[2].reason,'Travel');
  assert.equal(await badge.count(),2);
  if(process.env.VS_SCREENSHOTS)await row.screenshot({path:process.env.VS_SCREENSHOTS+'-over.png'});
  rejectSave=true;
  await plus.first().click();
  await reason.fill('Conflicting edit');
  await page.getByRole('button',{name:'Save excuse',exact:true}).click();
  await page.locator('dialog[open] [role=alert]').waitFor();
  assert.equal(await reason.inputValue(),'Conflicting edit');
  await reason.press('Escape');
  await reason.waitFor({state:'hidden'});
  await page.locator('.vs-protection-status').getByText('Retry').click();
  await row.locator('.vs-rescue-button[aria-disabled=false]').first().waitFor();
  assert.equal(await badge.count(),2,'failed save never clears a penalty');
  assert.equal(await plus.last().getAttribute('aria-pressed'),'true','reload restores saved protection');
  rejectSave=false;
  for(const width of [1366,768,481,480,390,320]){
   await page.setViewportSize({width,height:920});
   await checkLayout();
   if(process.env.ROSTER_PREVIEW)await page.screenshot({path:process.env.ROSTER_PREVIEW+'-'+width+'.png'});
   assert(await snapshot.evaluate(e=>{
    const rect=e.getBoundingClientRect();
    return e.scrollWidth<=e.clientWidth+1&&[...e.querySelectorAll('strong,select')].every(node=>{
     const box=node.getBoundingClientRect();
     return box.width>0&&box.top>=rect.top-1&&box.bottom<=rect.bottom+1&&box.left>=rect.left-1&&box.right<=rect.right+1;
    });
   }),'roster summary fits at '+width);
   assert(await plus.evaluateAll(buttons=>buttons.every(button=>{
    const r=button.getBoundingClientRect(),cell=button.parentElement.getBoundingClientRect();
    const score=button.parentElement.querySelector('.vs-score-cell-button').getBoundingClientRect();
    return r.left>=score.right-1&&r.top>=cell.top-1&&r.top<cell.top+5&&r.right<=cell.right+1&&r.width>=30;
   })),'rescue buttons stay in the top corner at '+width);
   if(process.env.VS_SCREENSHOTS&&[1366,390].includes(width))await stage.screenshot({path:process.env.VS_SCREENSHOTS+'-'+width+'.png'});
  }
  const moves=page.locator('.vs-movement-panel');
  await moves.getByText('1 move needs R4 / leader review.').waitFor();
  assert.equal(await moves.evaluate(e=>e.open),false);
  await moves.locator('summary').click();
  assert.doesNotMatch(await moves.innerText(),/Scorer/);
  assert.match(await moves.innerText(),/First observed · 2026-12-23/);
  assert(await moves.evaluate(panel=>panel.scrollWidth<=panel.clientWidth+1));
  const history=page.locator('.vs-movement-history');
  assert.equal(await history.evaluate(e=>e.open),false);
  assert(await history.evaluate(e=>!!(document.querySelector('.vs-matchup').compareDocumentPosition(e)&Node.DOCUMENT_POSITION_FOLLOWING)));
  await moves.getByRole('button',{name:'Review move'}).click();
  const moveDialog=page.getByRole('dialog',{name:'Review alliance move'});
  const date=moveDialog.locator('input[type=date]'),confirm=moveDialog.getByRole('button',{name:'Confirm move'});
  assert.equal(await date.inputValue(),'2026-12-23');
  await date.fill('2026-12-20');
  const checkbox=moveDialog.getByRole('checkbox');
  await checkbox.waitFor();
  assert.match(await moveDialog.innerText(),/Returned to NvSP · 2026-12-21/);
  assert.equal(await moveDialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
  await confirm.click();
  assert.equal(await checkbox.evaluate(el=>el.validity.valueMissing),true);
  await checkbox.check();
  await confirm.click();
  await moveDialog.getByText('Conflict',{exact:true}).waitFor();
  assert.equal(await moves.locator('.vs-movement-item').count(),1);
  rejectMove=false;
  await confirm.click();
  await moves.waitFor({state:'hidden'});
  await moveDialog.waitFor({state:'hidden'});
  await history.locator('summary').click();
  assert.match(await history.innerText(),/Alliance Roster · 2026-12-22/);
  assert.match(await history.innerText(),/Move date confirmed by leadership · 2026-12-20/);
  await history.getByRole('button',{name:'Edit move'}).last().click();
  assert.equal(await date.inputValue(),'2026-12-20');
  await moveDialog.getByRole('button',{name:'Close'}).click();
  await page.reload({waitUntil:'domcontentloaded'});
  await history.locator('summary').waitFor();
  assert.equal(await moves.isVisible(),false);
  assert.equal(await history.locator('.vs-movement-item').count(),2);
  assert.equal(await history.evaluate(e=>e.open),false);
  const openTrain=name=>page.evaluate(key=>window.dispatchEvent(new CustomEvent('nova-train-player',{detail:{key,name:key,alliance:'NvSP'}})),name);
  await openTrain('Starter');
  const dialog=page.locator('#directory-profile');
  const log=dialog.locator('.th-private-notes');
  await log.waitFor();
  await dialog.locator('.train-history').waitFor();
  assert.equal(await log.locator('li').count(),3);
  assert.match(await log.locator('li').first().innerText(),/2026-12-24 · 0.*Excused by River/s);
  assert.match(await log.locator('li').nth(1).innerText(),/2026-12-21.*Protection removed by Lake/s);
  assert.match(await log.locator('li').last().innerText(),/16,000,000.*Excused by River/s);
  assert(await log.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  if(process.env.VS_SCREENSHOTS)await log.screenshot({path:process.env.VS_SCREENSHOTS+'-notes.png'});
  await dialog.getByRole('tab',{name:'Alliance Duel',exact:true}).click();
  const grid=dialog.locator('.pvs-grid'),first=grid.locator('.pvs-week').first();
  const rescue=first.locator('.vs-rescue-button');
  await first.locator('.vs-over-badge').first().waitFor();
  await grid.locator('[data-mode=unset]').waitFor();
  const summary=dialog.locator('.pvs-summary');
  assert.deepEqual(await summary.locator('strong').allTextContents(),['58.65M','9.81M','89%','18.4M']);
  assert(await summary.evaluate(el=>el.parentElement.firstElementChild===el));
  assert.equal(await first.locator('.pvs-day').count(),6);
  assert.equal(await rescue.count(),3);
  assert.equal(await first.locator('[data-state=missing]').count(),2);
  assert.equal(await first.locator('[data-state=below]').count(),1);
  assert.equal(await rescue.last().getAttribute('aria-pressed'),'true');
  assert.equal(await grid.locator('[data-mode=win]').count(),3);
  assert.equal(await grid.locator('.vs-over-badge').count(),2);
  assert.match(await grid.locator('.pvs-week').nth(3).innerText(),/<7.2M/);
  const prior=page.viewportSize();
  const help=dialog.locator('.pvs-help');
  await help.locator('summary').click();
  assert.deepEqual(await help.locator('.vs-rescue-step').allTextContents(),guide);
  assert.match(await help.innerText(),/Trains tab records each change/);
  await page.mouse.move(0,0);
  for(const width of [1366,900,390,320]){
   await page.setViewportSize({width,height:870});
   if(process.env.PROFILE_DUEL_PREVIEW)await page.screenshot({path:process.env.PROFILE_DUEL_PREVIEW+'-player-'+width+'.png'});
   assert(await dialog.locator('.player-body').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
   assert(await help.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
   assert(await grid.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  }
  for(const lang of ['es','ar','de','en']){
   assert(await page.evaluate(l=>window.NovaHubI18n.setLanguage(l),lang));
   assert(await grid.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
   assert(await help.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  }
  await help.locator('summary').click();
  await dialog.getByRole('button',{name:'Filter',exact:true}).click();
  await dialog.getByLabel('Search VS history').fill('2026-12-21');
  assert.equal(await grid.locator('.pvs-week').count(),1);
  assert.equal(await summary.locator('strong').first().textContent(),'—');
  await dialog.getByLabel('Search VS history').fill('');
  await dialog.getByRole('button',{name:'Filter',exact:true}).click();
  await rescue.first().click();
  await saveReason('Leader approval');
  await first.locator('.vs-over-badge').first().waitFor({state:'detached'});
  assert.equal(await badge.count(),0,'player protection recalculates the main VS board');
  assert.equal(changes.at(-1).revision,2);
  assert.equal(changes.at(-1).score,16000000);
  assert.equal(changes.at(-1).playerKey,'Starter');
  await rescue.first().click();
  await badge.first().waitFor();
  assert.equal(changes.at(-1).protected,false);
  assert.equal(changes.at(-1).revision,3);
  await first.locator('.pvs-day').first().click();
  await dialog.getByText('16,000,000',{exact:true}).waitFor();
  await dialog.getByText('Close details',{exact:true}).click();
  rejectSave=true;
  await rescue.last().click();
  await grid.getByText('Retry').click();
  await first.locator('.vs-rescue-button[aria-disabled=false]').first().waitFor();
  assert.equal(await rescue.last().getAttribute('aria-pressed'),'true');
  rejectSave=false;
  await page.setViewportSize(prior);
  await dialog.evaluate(d=>d.close());
  await openTrain('Scorer');
  await dialog.locator('.train-history').waitFor();
  assert.equal(await log.count(),0);
  await dialog.getByRole('tab',{name:'Alliance Duel',exact:true}).click();
  await grid.locator('[data-state=below]').waitFor();
  assert.equal(await grid.locator('.vs-rescue-button').count(),0,'no NvSP protection controls outside the alliance');
  assert.equal(await dialog.locator('.pvs-help').count(),0);
  await dialog.evaluate(d=>d.close());
  await page.locator('.vs-more').click();
  await page.locator('.vs-tools .score-upload-action').waitFor();
  await page.locator('.vs-tools .score-player-reports').click();
  await page.locator('.score-report-panel').waitFor();
  await page.locator('.vs-manage-opponent').click();
  await page.getByRole('button',{name:'Change Opponent',exact:true}).waitFor();
  await page.keyboard.press('Escape');
  await plan.click();
  await rules.waitFor();
  const anchor=await plan.boundingBox(),popover=await rules.boundingBox();
  assert.ok(popover.y+popover.height<=anchor.y||popover.y>=anchor.y+anchor.height,'rules leave the plan button visible');
  assert(await rules.evaluate(e=>e.getBoundingClientRect().right<=innerWidth));
  await rules.locator('.vs-plan-edit').click();
  await page.locator('.strategy-dialog').waitFor();
  await page.keyboard.press('Escape');
  await page.evaluate(()=>window.NovaHubI18n.setLanguage('es'));
  await page.locator('.vs-rescue>button').click();
  await legend.waitFor();
  assert.match(await legend.innerText(),/Protección del tren/);
  await page.evaluate(()=>window.NovaHubI18n.setLanguage('ar'));
  assert.equal(await page.locator('html').getAttribute('dir'),'rtl');
  assert(await legend.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  await page.evaluate(()=>window.NovaHubI18n.setLanguage('en'));
  await page.keyboard.press('Escape');
  const limitsButton=page.locator('.vs-limits-edit');
  await limitsButton.click();
  const editor=page.locator('#vs-plan-editor');
  await editor.locator('input').nth(1).fill('16');
  await editor.locator('input').nth(4).fill('8');
  if(process.env.ROSTER_PREVIEW)await page.screenshot({path:process.env.ROSTER_PREVIEW+'-editor.png'});
  await editor.getByRole('button',{name:'Review changes'}).click();
  await editor.getByRole('button',{name:'Confirm & save'}).click();
  await editor.waitFor({state:'detached'});
  assert.equal(stored.limits.hold[0].max,16000000);
  assert.equal(stored.limits.hold[2].min,8000000);
  assert.equal(stored.limits.win[2].min,7200000);
  assert.equal(await badge.count(),0);
  assert.equal(await row.locator('[data-band=over]').count(),1);
  assert.equal(await row.locator('[data-band=low]').count(),3);
  await picker.selectOption(week);
  assert.deepEqual(await values(),['16M','1','0','0','0','1']);
  await page.evaluate(()=>{window.print=()=>{window.reportCopy=document.querySelector('.vs-week-print').textContent;window.dispatchEvent(new Event('afterprint'));};});
  const exports=page.locator('.vs-limits-export');
  for(const format of ['xlsx','png','jpg']){
   await exports.click();
   const [download]=await Promise.all([page.waitForEvent('download'),page.locator('.vs-week-exports [data-format='+format+']').click()]);
   assert.equal(download.suggestedFilename(),'NvSP-VS-2026-12-21-hold.'+format);
   const buffer=fs.readFileSync(await download.path());
   assert.ok(buffer.length>4000);
   assert.ok(buffer.toString('hex',0,4).startsWith(({xlsx:'504b',png:'89504e47',jpg:'ffd8'})[format]));
   if(process.env.ROSTER_PREVIEW)await download.saveAs(process.env.ROSTER_PREVIEW+'-weekly.'+format);
  }
  await exports.click();await page.locator('.vs-week-exports [data-format=print]').click();
  const report=await page.evaluate(()=>window.reportCopy);
  assert.match(report,/16,000,000/);
  assert.doesNotMatch(report,/Starter|Scorer|LongWord/);
  assert.equal(await page.locator('.vs-week-print').count(),0);
  stored=null;mode='win';
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.setViewportSize({width:1366,height:900});
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('.vs-rivalry-stage[data-thunderstrike="playing"]').waitFor();
  await page.locator('.vs-rivalry-stage[data-thunderstrike="complete"]').waitFor();
  assert.equal(await page.locator('.vs-rivalry-versus').evaluate(el=>el.style.scale),'');
  await checkLayout();
  assert.match(await plan.innerText(),/win .push/i);
  await page.keyboard.press('Tab');
  await plan.focus();
  await rules.waitFor();
  assert.match(await rules.innerText(),/Save week/);
  assert.doesNotMatch(await rules.innerText(),/Hold weeks\./);
  await page.keyboard.press('Escape');
  await page.locator('.score-tabs button').last().click();
  await page.locator('.score-history').waitFor();
  await page.locator('.score-tabs button').first().click();
  await plan.waitFor();
  await page.locator('.score-week-label').click();
  await page.locator('.score-week-picker').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('#directory-query').fill('Starter');
  await page.locator('#directory-search [type=submit]').click();
  await page.locator('.vs-performance-grid tbody tr').filter({hasText:'Scorer'}).waitFor({state:'detached'});
  await page.locator('.vs-performance-grid tbody tr').filter({hasText:'Starter'}).waitFor();
  assert.equal(await page.locator('.vs-performance-grid tbody tr').count(),1);
  await page.locator('#directory-search [data-clear-directory]').click();
  await page.locator('.vs-performance-grid tbody tr').nth(1).waitFor();
  await page.locator('.vs-rivalry-stage[data-thunderstrike="complete"]').waitFor({timeout:800});
  const bar=page.locator('.vs-sync');
  await bar.getByText(/VS observed/).waitFor();
  assert.equal(await bar.getByRole('checkbox').isChecked(),true);
  await bar.getByRole('checkbox').uncheck();
  // Adjacent UIDs above Number.MAX_SAFE_INTEGER must never share a score.
  const captured={observedAt:'2026-12-24T18:45:00Z',importedAt:'2026-12-24T18:46:00Z'};
  scoutLive={
   day:{...captured,date:'2026-12-24',scores:{'9800123456001616':99999999,'9800123456001617':7100000}},
   week:{...captured,date:week,scores:{'9800123456001617':45678912}}
  };
  await bar.getByRole('button').click();
  const lateRow=page.locator('.vs-performance-grid tbody tr').filter({hasText:'Late'});
  const liveDay=lateRow.locator('td').nth(5),liveWeek=lateRow.locator('td').last();
  await lateRow.locator('[data-live-score]').first().waitFor();
  assert.equal(await row.locator('td').nth(5).getAttribute('data-score'),'0');
  assert.equal(await row.locator('[data-live-score]').count(),0);
  assert.equal(await lateRow.locator('[data-live-score]').count(),2);
  for(const [cell,score] of [[liveDay,'7100000'],[liveWeek,'45678912']]){
   assert.equal(await cell.getAttribute('data-live-score'),score);
   assert.match(await cell.innerText(),/live/i);
  }
  const livePlus=liveDay.locator('.vs-rescue-button');
  await livePlus.waitFor();
  assert.equal(await liveDay.getAttribute('data-band'),'low');
  assert.equal(await liveWeek.locator('.vs-rescue-button').count(),0);
  assert.equal(await liveDay.getAttribute('data-score'),null);
  const themeToggle=page.locator('#hub-theme-toggle');
  for(const dark of [false,true]){
   await page.setViewportSize({width:1366,height:920});
   if(await themeToggle.getAttribute('aria-checked')!==String(dark))await themeToggle.click();
   for(const width of [1366,360]){
    await page.setViewportSize({width,height:820});
    await liveDay.scrollIntoViewIfNeeded();
    assert.ok(await liveDay.isVisible());
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    if(process.env.VS_LIVE_PREVIEW)await page.screenshot({path:process.env.VS_LIVE_PREVIEW+'-'+width+'-'+(dark?'dark':'light')+'.png'});
   }
  }
  await livePlus.focus();
  await page.keyboard.press('Enter');
  await saveReason('Delayed daily score');
  await liveDay.locator('[aria-pressed=true]').waitFor();
  assert.equal(changes.at(-1).reason,'Delayed daily score');
  assert.equal(changes.at(-1).live,true);
  assert.equal(changes.at(-1).playerKey,'Late');
  assert.equal(changes.at(-1).score,7100000);
  assert.equal(changes.at(-1).date,'2026-12-24');
  scoutLive.day.scores['9800123456001617']=7150000;
  await bar.getByRole('button').click();
  await lateRow.locator('[data-live-score="7150000"] [aria-pressed=true]').waitFor();
  assert.equal(await livePlus.count(),1);
  await livePlus.click();
  await liveDay.locator('[aria-pressed=false]').waitFor();
  assert.equal(changes.at(-1).protected,false);
  assert.equal(changes.at(-1).revision,1);
  assert.equal(changes.at(-1).score,7150000);
  lateOfficial=0;
  await bar.getByRole('button').click();
  await lateRow.locator('[data-score="0"] .vs-rescue-button').waitFor();
  assert.equal(await liveDay.getAttribute('data-live-score'),null);
  assert.equal(await liveDay.getAttribute('data-score'),'0');
  assert.equal(await liveDay.locator('.vs-live-badge').count(),0);
  assert.equal(await livePlus.count(),1);
  assert.equal(await liveWeek.getAttribute('data-live-score'),'45678912');
  lateOfficial=undefined;
  scoutLive=undefined;
  const readsBefore=reads;
  await bar.getByRole('button').click();
  await bar.getByRole('button',{name:'Refresh scores'}).waitFor();
  assert.ok(reads>readsBefore);
  await page.locator('.vs-performance-grid [data-live-score]').first().waitFor({state:'detached'});
  await page.clock.install({time:new Date('2026-12-24T19:00:00Z')});
  await bar.getByRole('checkbox').check();
  // A failed live lookup expands this read-only history even without user input.
  await history.evaluate(el=>el.open=true);
  const probed=probes,reloaded=reads;
  await page.clock.fastForward(120001);
  await bar.getByRole('button',{name:'Refresh scores'}).waitFor();
  assert.equal(probes,probed+1);
  assert.equal(reads,reloaded);
  const warning=bar.getByRole('alert');
  assert.equal(await warning.count(),0);
  minute++;
  await page.clock.fastForward(120001);
  await bar.getByRole('button',{name:'Refresh scores'}).waitFor();
  assert.ok(reads>reloaded);
  await warning.waitFor();
  assert.match(await warning.innerText(),/OTHER.*Rival/);
  await page.setViewportSize({width:360,height:740});
  assert.ok(await warning.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().right<=innerWidth+1));
  // Real editing must still pause refresh. Resume without a manual page reload.
  const beforeEdit=probes;
  await page.evaluate(()=>document.body.appendChild(document.createElement('dialog')).showModal());
  await page.clock.fastForward(120001);
  assert.equal(probes,beforeEdit);
  await page.evaluate(()=>document.querySelector('dialog[open]').remove());
  for(let cycle=1;cycle<=6;cycle++){
   await history.evaluate(el=>el.open=true);
   const previousReads=reads;
   if(cycle%2===0)minute++;
   await page.clock.fastForward(120001);
   await bar.getByRole('button',{name:'Refresh scores'}).waitFor();
   assert.equal(probes,beforeEdit+cycle);
   assert.equal(reads>previousReads,cycle%2===0);
   assert.equal(await warning.isVisible(),cycle===1);
  }
  await page.setViewportSize({width:360,height:740});
  assert.ok(await bar.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().right<=innerWidth+1));
  await bar.getByRole('checkbox').uncheck();
  const stopped=probes;
  await page.clock.fastForward(120001);
  assert.equal(probes,stopped);
  await bar.getByRole('checkbox').check();
  await page.evaluate(()=>window.dispatchEvent(new Event('nova-vs-close')));
  assert.equal(await bar.isVisible(),false);
  await page.clock.fastForward(120001);
  assert.equal(probes,stopped);
  assert.deepEqual(errors,[]);
  console.log('PASS: delayed opponent, six viewport sizes, Hold rules, move dates, train protection, undo, failed save, player Duel grid and weekly standings');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

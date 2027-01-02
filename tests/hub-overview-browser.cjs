// Offline shell test. Set OVERVIEW_PREVIEW to a local directory for screenshots.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const {sampleNow,sampleRead,sampleAccess}=await import('./fixtures/hub-overview.mjs');
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true});
 try{
 if(process.env.OVERVIEW_DEMO){
  const page=await browser.newPage({viewport:{width:1360,height:950}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message.slice(0,300)));
  await page.route(/^https?:/,route=>route.abort());
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('Unexpected network request');});
  page.setDefaultTimeout(4500);
  try{
   await page.goto(require('node:url').pathToFileURL(process.env.OVERVIEW_DEMO).href);
   await page.locator('.ov-bars').waitFor();
   for(const [preset,selector] of [['default','.ov-discord-art'],['lead','[data-widget=conduct] .ov-person'],['trains','.ov-week'],['storms','[data-widget=bans] .ov-total']]){
    if(preset!=='default')await page.locator('#preset').selectOption(preset);
    await page.locator(selector).first().waitFor();
    await page.locator('[aria-busy=true]').first().waitFor({state:'hidden'});
    assert.equal(await page.locator('.ov-card .ov-message').count(),0);
    if(process.env.OVERVIEW_PREVIEW)await page.screenshot({path:path.join(process.env.OVERVIEW_PREVIEW,'sample-'+preset+'.png'),fullPage:true});
   }
   await page.locator('[data-widget=canyon]').getByText('Post with image').click();
   await page.locator('#external[open]').waitFor();
  }finally{assert.deepEqual(errors,[]);await page.close();}
  console.log('Offline sample passed');
 }
 for(const [width,theme] of [[1440,"light"],[390,"dark"],[320,"light"],[1280,"dark"],[390,"light"]]){
  const mobile=width<650;
  const page=await browser.newPage({viewport:{width,height:mobile?844:960},reducedMotion:'reduce',serviceWorkers:'block',hasTouch:mobile});
  const errors=[],calls=[],sent=[];

  page.setDefaultTimeout(4500);
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(({width,theme})=>{
   sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'overview',leaderEmail:'sample@example.invalid',role:'master'}}));
   localStorage.setItem('nova-portal-theme',theme);
   localStorage.setItem('nova-portal-language',width===320?'ar':'en');
  },{width,theme});
  await page.clock.setFixedTime(new Date(sampleNow));
  let chatMode='ok',outside=false;
  const at=minutes=>new Date(Date.parse(sampleNow)+minutes*60000).toISOString();
  const chatRows=[
   {key:'m1',name:'River Song',alliance:'NvSP',endsAt:at(2),observedAt:at(-12)},
   {key:'m2',name:'AnExtraordinarilyLongPlayerName',alliance:'',endsAt:at(8400),observedAt:at(-33)},
   {key:'m3',name:'Kestrel',alliance:'WaE',endsAt:at(1),observedAt:at(-90)},
   {key:'m0',name:'Aurora',alliance:'NvSP',endsAt:at(153),observedAt:at(-45)},
   {key:'m5',name:'Northwind',alliance:'NvSP',endsAt:at(3650*1440),observedAt:at(-210)},
   // A stale response may still include history. None belongs on Overview.
   {key:'m6',name:'Briar',alliance:'WaE',endsAt:at(-30),observedAt:at(-90)},
   {key:'m4',name:'Lemon Drop',alliance:'NvSP',endsAt:at(80),observedAt:at(-150),clearedAt:at(-20)},
   {key:'m7',name:'Sage',alliance:'NvSP',endsAt:at(45),observedAt:at(-210),revisedAt:at(-90)}
  ].map(row=>({...row,server:'1616'}));
  let failing=false,restricted=false,moveMode='ok';
  await page.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url());sent.push(url.hostname);
   if(url.hostname==='hub.test'){
    const file=path.resolve('.'+url.pathname);
    if(!file.startsWith(process.cwd()+path.sep)||!fs.existsSync(file))return route.abort();
    return route.fulfill({path:file});
   }
   if(url.pathname.endsWith('nova-transparent.png'))return route.fulfill({path:path.resolve('./vendor/nvsp/nova-blue.png')});
   if(url.hostname!=='dycbjythqwumyzseskfh.supabase.co')return route.abort();
   const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST'};
   if(req.method()==='OPTIONS')return route.fulfill({headers});
   if(req.method()!=='POST')return route.abort();
   const body=req.postDataJSON();calls.push(body);
   if(body.action==='profile'&&body.profileOperation==='overview-chat-bans'){
    if(chatMode==='fail')return route.fulfill({headers,status:503,json:{error:'offline'}});
    return route.fulfill({headers,json:{allowed:chatMode!=='deny',asOf:width===1280?at(-5):sampleNow,rows:chatMode==='empty'?[]:chatMode==='last'?chatRows.slice(0,1):chatRows}});
   }
   if(body.operation==='movement-report'){
    const {results}=sampleRead({operation:'server-standings',board:'server_moves'});
    return route.fulfill({headers,json:{allowed:true,more:false,rows:results.map(row=>({...row,revision:0,reason:null,note:'',kind:null}))}});
   }
   if(body.board==='server_moves'){
    if(moveMode==='fail')return route.fulfill({headers,status:503,json:{error:'offline'}});
    if(moveMode==='deny')return route.fulfill({headers,json:{allowed:false}});
    if(moveMode==='empty')return route.fulfill({headers,json:{...sampleRead(body),results:[],names:[]}});
   }
   if(failing&&body.operation==='meteorite')return route.fulfill({headers,status:503,json:{error:'offline'}});
   if(outside&&body.action==='hub-access')return route.fulfill({headers,json:{role:'r4',alliances:['WaE'],events:true,announcements:false}});
   if(restricted&&body.action==='hub-access')return route.fulfill({headers,json:{role:'r4',alliances:['NvSP'],events:true,announcements:false}});
   if(restricted&&body.operation==='avr-history')return route.fulfill({headers,json:{allowed:false}});
   if(body.profileOperation==='scout-shields')return route.fulfill({headers,json:{allowed:true,rows:[],nowMs:Date.parse(sampleNow)}});
   if(body.action==='profile'&&body.playerKey&&!body.profileOperation){
    const details=sampleRead({action:'player-search',browse:true,page:0}).find(p=>p.key===body.playerKey);
    return route.fulfill({headers,json:{key:body.playerKey,revision:1,details,r3Plus:false}});
   }
   const json=sampleRead(body);
   if(body.action==='train-load'&&width!==1440)json.published.rows[5].departureTime='08:47';
   return route.fulfill({headers,json});
  });
  const root=page.locator('#hub-overview'),d=root.locator('dialog[open]');
  const button=(scope,name)=>scope.getByRole('button',{name,exact:true});
  const click=(scope,name)=>button(scope,name).click();
  const ready=async()=>{
   await root.locator('[data-widget="vs"] .ov-bars').waitFor();
   await root.locator('[aria-busy=true]').first().waitFor({state:'hidden'});
   await page.evaluate(()=>document.fonts.ready);
   await page.evaluate(()=>Promise.all([...document.querySelectorAll('.ov-art')].map(img=>img.decode())));
  };
  const shot=async name=>{
   if(process.env.OVERVIEW_PREVIEW)await page.screenshot({path:path.join(process.env.OVERVIEW_PREVIEW,name+'-'+width+'.png'),fullPage:!mobile&&!await d.count()});
   const spill=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('#hub-overview,.ov-card,.ov-scroll,.ov-modal,.ov-foot')].filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+2).map(e=>[e.className,e.scrollWidth,e.clientWidth]));
   assert.deepEqual(spill,[]);
  };
  await page.goto('https://hub.test/alliance-hub.html');
  await ready();await shot('overview');
  // Prove only portal services and static branding were requested on first paint.
  assert.deepEqual(sent.filter(host=>!['hub.test','dycbjythqwumyzseskfh.supabase.co','raidarqn-lab.github.io','fonts.googleapis.com','fonts.gstatic.com'].includes(host)),[]);
  if(width===1440){
   // A reserved, fictional hostname tests browser enforcement without contacting an actual game host.
   const rejected=await page.evaluate(async()=>{
    const url='https://game-service.invalid/test';
    const blocked=new Set();
    const seen=new Promise(resolve=>{
     const stop=()=>{document.removeEventListener('securitypolicyviolation',listener);resolve([...blocked].sort());};
     function listener(e){
      if(!e.blockedURI.startsWith('https://game-service.invalid'))return;
      blocked.add(e.effectiveDirective);
      if(blocked.size===2)stop();
     }
     document.addEventListener('securitypolicyviolation',listener);
     setTimeout(stop,2000);
    });
    const image=new Image();image.src=url;
    await fetch(url).catch(()=>{});
    return seen;
   });
   assert.deepEqual(rejected,['connect-src','img-src']);
   assert.ok(!sent.includes('game-service.invalid'));
  }
  assert.equal(await root.locator('[data-widget]').count(),10);
  const names=root.locator('[data-widget=names]'),renames=names.locator('.ov-move');
  assert.equal(await renames.count(),3);
  assert.match(await renames.first().textContent(),/Polar Sky.*→.*Aurora.*NvSP/s);
  assert.doesNotMatch(await renames.nth(1).innerText(),/undefined|null|\[\]/);
  assert.equal(await renames.evaluateAll(rows=>rows.every(row=>row.scrollWidth<=row.clientWidth+1)),true);
  await names.evaluate(el=>el.scrollIntoView({block:'center'}));
  if(process.env.OVERVIEW_PREVIEW)await page.screenshot({path:path.join(process.env.OVERVIEW_PREVIEW,'names-'+width+'-'+theme+'.png')});
  if(width!==320){
   assert.equal(await names.locator('h2').innerText(),'Recent name changes');
   await click(names,'View report');
   assert.equal(await d.locator('.ov-move-detail').count(),4);
   assert.doesNotMatch(await d.innerText(),/Edit reason|Movement report/);
   assert.equal(calls.filter(b=>b.board==='server_moves').length,1);
   await shot('names-report-'+theme);
   const row=d.locator('.ov-move').last();
   assert.match(await row.innerText(),/Blue Hawk.*Kestrel/s);
   if(mobile)await row.tap();else if(theme==='dark')await row.click();else await row.press('Enter');
   await page.locator('#directory-profile[open] .player-header h2').filter({hasText:'Kestrel'}).waitFor();
   assert.equal(calls.filter(b=>b.action==='profile'&&b.playerKey&&!b.profileOperation).at(-1).playerKey,'m3');
   assert.equal(await d.count(),0);
   await page.keyboard.press('Escape');
   await page.locator('#directory-profile[open]').waitFor({state:'hidden'});
   await renames.first().waitFor();
  }
  const chat=root.locator('[data-widget=chatBans]');
  const reports=chat.locator('button.ov-chat-player'),badge=chat.locator('.ov-chat-count');
  const chatReads=()=>calls.filter(b=>b.profileOperation==='overview-chat-bans').length;
  assert.equal(chatReads(),1);
  assert.equal(await reports.count(),5);
  if(width!==320)assert.equal(await badge.innerText(),'5');
  if(width!==320)assert.equal(await chat.locator('h2').innerText(),'Recent bans');
  assert.equal(await chat.locator('time[data-state=active]').count(),5);
  assert.doesNotMatch(await chat.textContent(),/Briar|Lemon Drop|Sage|Expired|Cleared|Revised|Last 7 days/);
  const river=reports.filter({hasText:'River Song'});
  const long=reports.filter({hasText:chatRows[1].name});
  assert.doesNotMatch(await long.innerText(),/undefined|null|\[\]/);
  if(width===1280)assert.equal(await river.locator('time').innerText(),'7m'); // server is five minutes behind
  assert.equal(await chat.locator('button,time,.ov-chat-list').evaluateAll(nodes=>nodes.every(n=>n.scrollWidth<=n.clientWidth+1)),true);
  await chat.evaluate(el=>el.scrollIntoView({block:'center'}));
  if(process.env.CHAT_PREVIEW)await page.screenshot({path:path.join(process.env.CHAT_PREVIEW,'recent-bans-'+width+'-'+theme+'.png')});
  if(width!==320){
   const last=mobile&&theme==='light';
   const chosen=last?reports.filter({hasText:'Northwind'}):river;
   if(mobile)await chosen.tap();else if(theme==='dark')await chosen.click();else await chosen.press('Enter');
   await page.locator('#directory-profile[open] .player-header h2').filter({hasText:last?'Northwind':'River Song'}).waitFor();
   assert.equal(calls.filter(b=>b.action==='profile'&&b.playerKey&&!b.profileOperation).at(-1).playerKey,last?'m5':'m1');
   await page.keyboard.press('Escape');
   await page.locator('#directory-profile[open]').waitFor({state:'hidden'});
   await river.waitFor();
   if(width===390&&theme==='light'){assert.deepEqual(errors,[]);await page.close();continue;}
  }
  assert.equal(await root.locator('.ov-card .ov-message').count(),0);
  assert.equal(calls.filter(b=>b.kind==='nvsp-draft').length,1);
  assert.equal(calls.filter(b=>b.kind==='passport-lineup').length,1);
  assert.ok(!calls.some(b=>b.profileOperation==='overview-conduct'||b.kind==='donation-score-editor'));
  if(process.env.OVERVIEW_PREVIEW){
   await root.locator('[data-widget=moves]').screenshot({path:path.join(process.env.OVERVIEW_PREVIEW,'moves-strip-'+width+'.png')});
   await page.screenshot({path:path.join(process.env.OVERVIEW_PREVIEW,'moves-context-'+width+'.png')});
  }
  if(width===320){
   await page.locator('html[dir=rtl]').waitFor({state:'attached'});
   await root.locator('.ov-actions button.primary').click();await shot('custom');
   await page.keyboard.press('Escape');assert.deepEqual(errors,[]);await page.close();continue;
  }
  const moves=root.locator('[data-widget=moves]');
  const reads=()=>calls.filter(b=>b.board==='server_moves').length;
  assert.equal(reads(),1);
  assert.equal(await moves.locator('.ov-move').count(),3);
  assert.match(await moves.locator('.ov-move').first().innerText(),/Aurora.*NvSP.*→.*WaE/s);
  assert.match(await moves.locator('.ov-move').nth(1).innerText(),/River Song.*WaE.*Departed/s);
  await click(moves,'View report');
  assert.equal(await d.locator('.ov-move-detail').count(),4);
  assert.equal(await d.getByRole('button',{name:'Edit reason'}).count(),4);
  assert.equal(reads(),1);
  await shot('moves-report');
  await d.locator('.ov-move').nth(1).press('Enter');
  await page.locator('#directory-profile[open] .player-header h2').filter({hasText:'River Song'}).waitFor();
  assert.equal(calls.filter(b=>b.action==='profile'&&b.playerKey&&!b.profileOperation).at(-1).playerKey,'m1');
  assert.equal(await d.count(),0);
  await page.keyboard.press('Escape');
  await page.locator('#directory-profile[open]').waitFor({state:'hidden'});
  await moves.locator('.ov-move').first().waitFor();
  if(width===1440){
   const tick=async minute=>{
    await page.clock.setFixedTime(new Date(at(minute)));
    await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
   };
   const timer=river.locator('time'),initial=await timer.innerText();
   const count=chatReads();
   await tick(1);
   assert.notEqual(await timer.innerText(),initial);
   assert.equal(await reports.filter({hasText:'Kestrel'}).count(),0); // first deadline reached
   assert.equal(await badge.innerText(),'4');
   await tick(2);
   assert.equal(await river.count(),0);
   assert.equal(await badge.innerText(),'3');
   assert.equal(chatReads(),count);
   await tick(0);
   await click(root,'Refresh');await ready();
   chatMode='fail';await click(root,'Refresh');
   await chat.getByText('Refresh failed.').waitFor();
   assert.equal(await chat.locator('.ov-body[inert] button.ov-chat-player').count(),5);
   chatMode='empty';await click(chat,'Try Again');
   await chat.getByText('No active chat restrictions reported').waitFor();
   assert.equal(await reports.count(),0);
   assert.equal(await badge.innerText(),'0');
   chatMode='last';await click(root,'Refresh');await ready();
   assert.equal(await reports.count(),1);
   const singleRead=chatReads();
   await river.focus();
   await tick(2);
   await chat.getByText('No active chat restrictions reported').waitFor();
   assert.equal(await reports.count(),0);
   assert.equal(await badge.innerText(),'0');
   assert.equal(chatReads(),singleRead);
   assert.equal(await page.evaluate(()=>document.activeElement.id),'ov-chatBans');
   await tick(0);
   chatMode='ok';await click(root,'Refresh');await ready();
   assert.equal(await reports.count(),5);
   const priorChat=chatReads();chatMode='deny';await click(root,'Refresh');await ready();
   await chat.getByText('Access denied').waitFor();
   assert.equal(chatReads(),priorChat+1);
   assert.equal(await chat.locator('button').count(),0);
   assert.equal(await badge.count(),0);
   assert.doesNotMatch(await chat.innerText(),/River Song/);
   chatMode='ok';await click(root,'Refresh');await ready();
   moveMode='fail';await click(root,'Refresh');
   await moves.getByText('Refresh failed.').waitFor();
   assert.equal(await moves.locator('.ov-body[inert] .ov-move').count(),3);
   await names.getByText('Refresh failed.').waitFor();
   moveMode='empty';await click(moves,'Try Again');
   await moves.getByText('No confirmed activity yet').waitFor();
   await click(names,'Try Again');
   await names.getByText('No confirmed activity yet').waitFor();
   assert.equal(await renames.count(),0);
   moveMode='ok';await click(root,'Refresh');await ready();
   assert.equal(await moves.locator('.ov-move').count(),3);
   const prior=reads();moveMode='deny';await click(root,'Refresh');await ready();
   await moves.getByText('Access denied').waitFor();
   await names.getByText('Access denied').waitFor();
   assert.equal(await renames.count(),0);
   assert.equal(reads(),prior+1);
   assert.equal(await moves.locator('button').count(),0);
   moveMode='ok';await click(root,'Refresh');await ready();
  }
  const departure=root.locator('[data-widget="trains"] .ov-next');
  assert.match(await departure.textContent(),width===1440?/Wed.*06:00.*Northwind/s:/Wed.*08:47.*Northwind/s);
  assert.deepEqual(await root.locator('[data-widget="trains"] .ov-when').evaluateAll(rows=>rows.map(row=>row.textContent.slice(0,3))),['Wed','Thu','Thu']);
  assert.equal(Number(await departure.getAttribute('data-departure')),Date.parse(width===1440?'2026-12-17T08:00Z':'2026-12-17T10:47Z'));
  const quick=root.locator('.ov-reports');
  for(const [label,match] of [['VS by player','Rotation delay'],['Weekly donations','35,000'],['On ban','Eligible again'],['Weekly trains','Kestrel'],['Absences','River Song']]){
   await click(quick,label);await d.getByText(match,{exact:false}).first().waitFor();await shot(label.replaceAll(' ','-'));
   if(label==='Weekly trains'&&width!==1440)assert.match(await d.locator('.ov-week').textContent(),/08:47Northwind/);
   if(label==='On ban'){
    await d.locator('.ov-period button').filter({hasText:'CS'}).click();
    await d.getByText('No active bans').waitFor();
    await d.locator('.ov-period button').filter({hasText:'DS'}).click();
    await d.getByText('Lemon Drop').waitFor();
   }
   if(label==='VS by player'){
    await d.locator('.ov-filters button').filter({hasText:'Below target'}).click();
    assert.match(await d.locator('.ov-list').innerText(),/River Song/);
    await click(d,'Previous week');await d.getByText('Dec 7', {exact:false}).first().waitFor();
   }
   await click(d,'Close');
  }
  await click(root,'Customize');await shot('custom');
  await click(d,'Canyon/Desert Storm');
  assert.equal(await d.locator('.ov-choice').first().getAttribute('data-id'),'canyon');
  await click(d,'Cancel');
  assert.equal(await root.locator('[data-widget]').first().getAttribute('data-widget'),'shields');
  await click(root,'Customize');
  await click(d.locator('[data-id="shields"]'),'Unpin');
  await click(d.locator('[data-id="trains"]'),'Wide');
  await click(d.locator('[data-id="trains"]'),'Move up');
  await click(d.locator('[data-id="discord"]'),'Unpin');
  for(const id of ['absences','conduct','penalties','targets','donations','bans','week','news','events'])await d.locator('[data-id="'+id+'"]').click();
  await click(d,'Save changes');await ready();
  await root.getByText('Overdue').first().waitFor();await shot('pinned');
  assert.equal(await root.locator('[data-widget="discord"]').count(),0);
  assert.equal(await root.locator('[data-widget]:not([data-widget=chatBans])').nth(1).getAttribute('data-size'),'2');
  const saved=await page.evaluate(()=>localStorage.getItem('nova-hub-overview-v1:overview'));
  assert.ok(saved&&!saved.includes('Aurora')&&!saved.includes('River Song'));
  await page.reload();await ready();await root.getByText('Overdue').first().waitFor();
  assert.equal(await root.locator('[data-widget]:not([data-widget=chatBans])').nth(1).getAttribute('data-widget'),'trains');
  failing=true;await click(root,'Refresh');await root.getByText('Try Again').waitFor();
  failing=false;await click(root,'Try Again');await ready();
  const cs=root.locator('[data-widget="canyon"]');
  await click(cs,'Lineups');await d.getByText('Registered without a seat').waitFor();
  await click(d,'Post with image');
  await page.locator('#announcement-editor').waitFor();
  assert.match(await page.locator('#announcement-editor input[name=title]').inputValue(),/Canyon Storm/);
  assert.equal(await page.locator('#announcement-image-file').count(),1);
  assert.ok(!calls.some(b=>b.action?.includes('save')||b.command==='approve'));
  if(width===1440){
   // Same browser and uid, reduced access. Stored widget ids confer no rights.
   restricted=true;calls.length=0;
   await page.goto('https://hub.test/alliance-hub.html');await ready();
   await root.locator('[data-widget=absences] .ov-person').first().waitFor();
   assert.equal(chatReads(),1);assert.equal(await reports.count(),5);
   for(const id of ['discord','conduct','penalties'])assert.equal(await root.locator('[data-widget='+id+']').count(),0);
   assert.ok(!calls.some(b=>['overview-discord','overview-conduct'].includes(b.profileOperation)||b.operation==='avr-history'&&!b.accessOnly));
   assert.equal(await root.getByText('Post with image').count(),0);
   await click(root,'Customize');await click(d,'Leadership');
   for(const id of ['discord','conduct','penalties'])assert.equal(await d.locator('[data-id='+id+']').count(),0);
   await click(d,'Cancel');
   await click(moves,'View report');await click(d,'Movement report');
   await page.locator('#move-report [data-move-id=move-20] .mr-name').filter({hasText:'Aurora'}).waitFor();
   assert.equal(new URL(page.url()).hash,'#movement-report');
   assert.equal(await d.count(),0);
   outside=true;calls.length=0;
   await page.goto('https://hub.test/alliance-hub.html');
   await root.locator('[data-widget=events]').waitFor();
   await root.locator('[aria-busy=true]').first().waitFor({state:'hidden'});
   assert.equal(await chat.count(),0);
   assert.equal(await names.count(),0);
   assert.equal(reads(),0);
   assert.equal(chatReads(),0);
   await click(root,'Customize');
   assert.equal(await d.locator('[data-id=chatBans]').count(),0);
   await click(d,'Cancel');
  }
  assert.deepEqual(errors,[]);console.log('Overview passed at',width);await page.close();
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

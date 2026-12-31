const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const baseline=!!process.env.BASELINE, output=process.env.PRESENCE_PREVIEW;
(async()=>{
 const {sampleNow,sampleRead}=await import('./fixtures/hub-overview.mjs');
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 try {
 for(const [width,theme,view,lang,otherAlliance] of [[1440,'dark','roster','en'],[1440,'light','records','en'],[390,'light','roster','en'],[390,'dark','records','en'],[800,'dark','roster','de'],[390,'light','records','ar'],[1440,'light','','en'],[1280,'light','records','en',true]]){
  const p=await browser.newPage({viewport:{width,height:width===390?844:910},hasTouch:width===390,serviceWorkers:'block',reducedMotion:width<800?'reduce':'no-preference'});
  const errors=[],t=Date.parse(sampleNow);
  p.on('pageerror',e=>errors.push(e.message.slice(0,155)));p.setDefaultTimeout(6500);
  await p.clock.install({time:new Date(t)});
  await p.addInitScript(({theme,lang})=>{
   sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'overview',leaderEmail:'sample@example.invalid',role:'master'}}));
   localStorage.setItem('nova-portal-language',lang);localStorage.setItem('nova-portal-theme',theme);
  },{theme,lang});
  const online={online:true,observedMs:t-17000,lastSeenMs:t-17000};
  const seen={online:false,observedMs:t-17000,lastSeenMs:t-780000};
  const names=['Aurora','Briar','Cypress','Distant Star','Eclipse of the Southern Seas','Fern','Glacier','Honey','Indigo','Juniper','Koda','Luna','Meteor','Northwind','Opal','Pilot'];
  const players=names.map((name,i)=>({name,key:'m'+i,server:'1616',alliance:'NvSP',allianceRank:i===0?'R4':'R3',sourceUid:'9007199254741'+String(163+i),power:162.8,hqLevel:35,profession:93,kills:4291103,totalCount:names.length,
    rosterEstimatedTimezone:i===0||i===1?'Asia/Tokyo':null,rosterTimezone:i===0?'Asia/Kathmandu':i===2?'invalid':null,aliases:i===0?['Northern Lights']:[],passportSummary:{version:1,current:null,prefill:null},rosterPresence:[online,seen,null,{...online,observedMs:t-180000,lastSeenMs:t-180000}][i%4]}));
  const report={endsAt:new Date(t+135*60000).toISOString(),observedAt:new Date(t-20000).toISOString(),server:1616};
  const at=hours=>new Date(t+hours*3600000).toISOString();
  const history=[
   {server:1616,firstSeenAt:at(-1),lastSeenAt:at(-1),endsAt:report.endsAt},
   {server:1616,firstSeenAt:at(-2),lastSeenAt:at(-2),endsAt:at(1),revisedAt:at(-1)},
   {server:1616,firstSeenAt:at(-12),lastSeenAt:at(-12),endsAt:at(-6),clearedAt:at(-9)},
   {server:1616,firstSeenAt:at(-24),lastSeenAt:at(-24),endsAt:at(-28)}
  ];
  players[0].chatRestriction=report;
  players[1].chatRestriction={...report,server:1627};
  players[2].chatRestriction={...report,endsAt:new Date(t-1).toISOString()};
  players[3].chatRestriction={...report,endsAt:new Date(t+3569*86400000).toISOString()};
  players[6].chatRestriction={...report,endsAt:new Date(t+29000).toISOString()};
  const activityMs=t-500;
  players[6].rosterTimezone='Europe/Paris';
  players[4].rosterPresence={...online,activityMs};
  players[5].rosterPresence={activityMs};
  players[6].rosterPresence={...seen,activityMs};
  players[7].rosterPresence={...seen,activityMs:seen.observedMs+799};
  let birthdayOverride,requestedBirthday;
  let active=0,peak=0,reads=0,rosterCalls=0,delay=false,deny=false;
  await p.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.hostname==='hub.test'){
    const file=path.resolve('.'+url.pathname);
    if(!file.startsWith(process.cwd()+path.sep)||!fs.existsSync(file))return route.abort();
    return route.fulfill({path:file});
   }
   if(url.pathname.endsWith('nova-transparent.png'))return route.fulfill({path:path.resolve('./vendor/nvsp/nova-blue.png')});
   const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST'};
   if(req.method()==='OPTIONS')return route.fulfill({headers});
   if(req.method()!=='POST')return route.abort();
   const b=req.postDataJSON();reads++;active++;peak=Math.max(active,peak);
   let data=sampleRead(b);
   if(otherAlliance&&b.action==='hub-access')data={...data,role:'r4',alliances:['Other'],accountsManage:false};
   if(b.action==='player-search'&&b.browse){
    rosterCalls++;data=b.directoryView?{players,totalCount:players.length}:players;
   }
   if(b.action==='profile'&&b.playerKey&&!b.profileOperation){
    requestedBirthday=b.includeBirthday;
    const {chatRestriction,rosterPresence,rosterTimezone,rosterEstimatedTimezone,...details}=players.find(v=>v.key===b.playerKey)||players[0];
    data=deny?{error:'Access denied'}:{key:b.playerKey,revision:1,chatRestrictionHistory:b.playerKey==='m0'?history:[],chatRestriction,rosterPresence,rosterTimezone,rosterEstimatedTimezone,profileBirthday:otherAlliance?{month:2,day:29}:b.includeBirthday===true?birthdayOverride??(b.playerKey==='m0'?{month:2,day:29}:b.playerKey==='m1'?{month:2,day:30}:null):null,details,r3Plus:false,directoryAllianceRank:'R4'};
   }
   if(b.kind==='account-ownership'&&b.playerKey)data={version:1,status:'current',name:players.find(v=>v.key===b.playerKey)?.name,server:1616,alliance:'NvSP',moves:[]};
   if(b.kind==='member-absences')data={canEdit:true,records:[],recorders:[]};
   if(b.action==='hub-squad-history')data={history:[],current:null};
   if(b.action==='player-search'&&b.operation==='roster-avr')data={allowed:false};
   await new Promise(r=>setTimeout(r,delay&&b.action==='profile'&&b.playerKey==='m0'?280:25));active--;
   await route.fulfill({headers,json:data??{}});
  });
  const time=Date.now(),$=s=>p.locator(s);
  const shot=async name=>{if(output){await p.waitForTimeout(300);await p.screenshot({path:path.join(output,name+'-'+width+'-'+theme+'-'+lang+'.png')})}};
  try{
   await p.goto('https://hub.test/alliance-hub.html'+(view?'#'+view:''));
   await $('button[data-hub-view=roster]').first().waitFor({state:'attached'});
   const nav=Date.now()-time;
   if(!view){await $('#hub-overview .sh-watch').first().waitFor({state:'attached'});console.log('home',nav,Date.now()-time,reads,peak);continue}
   const nodes=$('#directory-results button:is(.member-profile-link,.roster-identity)');
   await nodes.first().waitFor();let loaded=Date.now()-time;
   await p.waitForTimeout(380);
   console.log(width,theme,lang,view,{nav,loaded,reads,peak,rosterCalls});
   if(baseline)continue;
   const row=name=>nodes.filter({hasText:name}).first();
   assert.equal(await row('Aurora').locator('xpath=ancestor::tr').locator('.estimated-clock').count(),0);
   assert.equal(await row('Briar').locator('xpath=ancestor::tr').locator('.estimated-clock').count(),1);
   const notices=$('#directory-results .reported-chat');
   assert.equal(await notices.count(),otherAlliance?0:3);
   const restriction=name=>row(name).locator('xpath=ancestor::tr').locator('.reported-chat');
   if(!otherAlliance){
    assert.equal(await restriction('Aurora').getAttribute('datetime'),report.endsAt);
    if(lang==='en')assert.equal(await restriction('Aurora').innerText(),'Reported chat restriction · 2h 15m');
    if(lang==='en')assert.match(await restriction('Distant Star').innerText(),/3,569d$/);
    assert.equal(await restriction('Briar').count(),0);assert.equal(await restriction('Cypress').count(),0);
   }
   await shot(view);
   assert.equal(await $('.avr-heading,.avr-cell').count(),0);
   const expected=()=>p.evaluate(()=>new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kathmandu',hour:'2-digit',minute:'2-digit'}).format(new Date()));
   assert.equal(await row('Aurora').locator('xpath=ancestor::tr').locator('[title="Asia/Kathmandu"]').textContent(),await expected());
   assert.equal(await row('Aurora').locator('.player-presence').getAttribute('data-state'),'online');
   assert.equal(await row('Cypress').locator('.player-presence').getAttribute('data-state'),'unknown');
   assert.equal(await row('Distant Star').locator('.player-presence').getAttribute('data-state'),'seen');
   assert.equal(await row('Briar').locator('.player-presence').getAttribute('data-state'),'seen');
   if(lang==='en')assert.match(await row('Briar').innerText(),/Last seen.*13/);
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   const open=async name=>{const b=row(name);if(width<400)await b.tap();else await b.press('Enter');await $('#directory-profile[open] .player-header .player-presence[data-state]').waitFor()};
   const badge=$('#directory-profile[open] .player-presence');
   const state=name=>row(name).locator('.player-presence').getAttribute('data-state');
   assert.equal(await state('Eclipse'),'online');
   assert.equal(await state('Honey'),'seen');
   assert.equal(await state('Fern'),otherAlliance?'unknown':'likely');
   assert.equal(await state('Glacier'),otherAlliance?'seen':'likely');
   if(!otherAlliance&&lang==='en'){
    await row('Glacier').evaluate(n=>n.scrollIntoView({block:'center'}));
    await shot('activity-'+view);
   }
   const chat=$('#directory-profile[open] .reported-chat');
   await open('Glacier');
   assert.equal(await chat.count(),otherAlliance?0:1);
   assert.equal(await badge.getAttribute('data-state'),otherAlliance?'seen':'likely');
   if(!otherAlliance){
    const label=lang==='en'?'Likely online':JSON.parse(fs.readFileSync('locales/hub/'+lang+'.json'))['Likely online'];
    assert.equal(await badge.textContent(),label);
    assert(await badge.evaluate(node=>{
     const outer=node.closest('.player-header'),r=node.getBoundingClientRect();
     const clock=outer.querySelector('.player-local-time').getBoundingClientRect();
     return [...outer.querySelectorAll('.record-window-actions button')].every(b=>b.getBoundingClientRect().bottom<=r.top)&&clock.top>=r.bottom-1;
    }));
    assert((await badge.getAttribute('title')).includes('\n'));
    assert(await badge.evaluate(el=>el.getBoundingClientRect().right<=innerWidth&&el.scrollWidth<=el.clientWidth+1));
    await shot('likely');
    const requests=rosterCalls;
    if(width===1440)await p.evaluate(()=>{
     Object.defineProperty(document,'hidden',{value:true,configurable:true});
     document.dispatchEvent(new Event('visibilitychange'));
    });
    await p.clock.fastForward(30500);
    if(width===1440){
     assert.equal(await chat.count(),1);
     await p.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));});
    }
    assert.equal(await chat.count(),0);
    assert.equal(await restriction('Glacier').count(),0);
    assert.equal(await badge.getAttribute('data-state'),'seen');
    assert.equal(await state('Glacier'),'seen');
    assert.equal(await state('Fern'),'unknown');
    assert.equal(rosterCalls,requests);
   }
   await p.keyboard.press('Escape');await $('#directory-profile[open]').waitFor({state:'hidden'});
   await open('Aurora');
   assert.equal(await badge.getAttribute('data-state'),'online');
   const glow=()=>badge.evaluate(node=>[getComputedStyle(node).textShadow,getComputedStyle(node,'::before').boxShadow]);
   assert((await glow()).every(value=>value!=='none'));
   const birthday=$('#directory-profile[open] .profile-birthday time');
   if(otherAlliance){
    // A stale over-detailed response must not reveal a birthday to another alliance.
    assert.equal(await chat.count(),0);assert.equal(requestedBirthday,undefined);assert.equal(await birthday.count(),0);
    assert.deepEqual(errors,[]);continue;
   }
   assert.equal(requestedBirthday,true);
   assert.equal(await birthday.getAttribute('datetime'),'02-29');
   assert.equal(await birthday.innerText(),new Intl.DateTimeFormat(lang,{month:'long',day:'numeric',calendar:'gregory',timeZone:'UTC'}).format(Date.UTC(2000,1,29)));
   assert.equal(await $('#directory-results .profile-birthday').count(),0);
   assert(await p.evaluate(()=>{const d=document.querySelector('#directory-profile'),r=d.querySelector('.profile-birthday time').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&d.scrollWidth<=d.clientWidth+1;}));
   const local=$('#directory-profile .player-local-time [dir=ltr]');
   assert.equal(await local.textContent(),await expected());
   const checkClock=async()=>{
    await p.evaluate(()=>document.fonts.ready);
    assert(await local.evaluate(node=>{
     const header=node.closest('.player-header'),status=header.querySelector('.player-presence').getBoundingClientRect();
     const controls=[...header.querySelectorAll('.record-window-actions button')].map(b=>b.getBoundingClientRect()).filter(r=>r.width);
     const clock=node.getBoundingClientRect();
     return controls.length===2&&controls.every(r=>r.bottom<=status.top)&&clock.top>=status.bottom-1
       &&clock.right<=innerWidth&&clock.left>=0&&node.scrollWidth<=node.clientWidth+1
       &&getComputedStyle(node).fontFamily.includes('Nova Station Digits')&&document.fonts.check('17px "Nova Station Digits"','01:29');
    }));
   };
   await checkClock();
   assert.equal(await chat.locator('time').getAttribute('datetime'),report.endsAt);
   const exact=await chat.getAttribute('title');
   assert.equal(exact.split('\n').length,2);
   const disclose=chat.locator('summary');
   await shot('profile');
   if(width<400)await disclose.tap();else await disclose.press('Enter');
   assert.equal(await chat.locator('span').innerText(),exact);
   await shot('chat-report');
   await disclose.press('Space');
   assert(!await chat.locator('span').isVisible());
   await p.clock.fastForward(125000);
   assert.deepEqual(await glow(),['none','none']);
   assert.equal(await local.textContent(),await expected());
   assert.equal(await badge.getAttribute('data-state'),'seen');
   await checkClock();
   if(lang==='en')assert.equal(await chat.locator('time').innerText(),'Reported chat restriction · 2h 13m');
   await shot('last-seen');
   await $('#record-tab-ownership').click();
   const reports=$('#directory-profile .chat-history');
   assert.equal(await reports.locator(':scope > div').count(),3);
   assert.equal(await reports.locator('dl').count(),4);
   assert.equal(await reports.locator('dl').last().locator('dd').count(),2);
   const expectedHeading=lang==='en'?'Chat restriction reports':JSON.parse(fs.readFileSync('locales/hub/'+lang+'.json'))['Chat restriction reports'];
   assert.equal(await reports.locator('h3').innerText(),expectedHeading);
   await reports.scrollIntoViewIfNeeded();
   await shot('history');
   assert(await reports.evaluate(n=>n.scrollWidth<=n.clientWidth+1));
   await p.keyboard.press('Escape');await $('#directory-profile[open]').waitFor({state:'hidden'});
   assert.equal(await row('Aurora').locator('.player-presence').getAttribute('data-state'),'seen');
   assert.equal(await $('#directory-profile .profile-birthday').count(),0);
   assert.equal(await reports.count(),0);
   await open('Briar');
   await $('#record-tab-ownership').click();
   assert.equal(await reports.count(),0);
   await $('#record-tab-all').click();
   const estimated=$('#directory-profile .estimated-clock');
   const tokyo=()=>p.evaluate(()=>new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Tokyo',hour:'2-digit',minute:'2-digit'}).format(new Date()));
   if(lang==='en')assert.equal(await estimated.getByRole('img').getAttribute('aria-label'),'Estimated from profile country');
   assert.equal(await estimated.textContent(),'≈'+await tokyo());
   await shot('estimated');
   await p.clock.fastForward(60000);
   assert.equal(await estimated.textContent(),'≈'+await tokyo());
   assert.equal(await birthday.count(),0);
   assert.match(await $('#directory-profile .player-header h2').innerText(),/Briar/);
   assert.equal(await badge.getAttribute('data-state'),'seen');
   await p.keyboard.press('Escape');
   if(width===1440&&view==='roster'){
    delay=true;await row('Aurora').click();await $('#directory-profile[open]').waitFor();
    await p.keyboard.press('Escape');await open('Cypress');await p.waitForTimeout(420);
    assert.equal(await birthday.count(),0);assert.equal(await badge.getAttribute('data-state'),'unknown');await p.keyboard.press('Escape');
    deny=true;await row('Briar').click();await p.waitForTimeout(250);
    assert.equal(await $('#directory-profile[open] .player-presence:is([data-state=online],[data-state=seen],[data-state=likely])').count(),0);
    assert.equal(await birthday.count(),0);await p.keyboard.press('Escape');deny=false;
    birthdayOverride={month:12,day:1};await open('Briar');
    assert.equal(await birthday.innerText(),'December 1');
    await $('#hub-language').selectOption('de');
    await p.waitForFunction(()=>document.querySelector('.profile-birthday time')?.textContent==='1. Dezember');
    await $('#hub-language').selectOption('en');
    await p.waitForFunction(()=>document.querySelector('.profile-birthday time')?.textContent==='December 1');
    await p.keyboard.press('Escape');birthdayOverride=undefined;
    for(const dest of ['records','roster']){
     await p.evaluate(dest=>document.querySelector('[data-hub-view="'+dest+'"]').click(),dest);
     await $(dest==='records'?'#directory-results button.roster-identity .player-presence':'#directory-results button.member-profile-link .player-presence').first().waitFor();
    }
   }
   assert.deepEqual(errors,[]);
  }catch(e){console.log('Errors',errors);console.log((await p.locator('body').innerText()).slice(-420));await shot('failure');throw e}finally{await p.close()}
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack?.slice(0,750));process.exitCode=1})

// Local fixtures only. The browser never contacts live accounts or services.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
 try{
 const page=await browser.newPage({viewport:{width:1250,height:940}});
 page.setDefaultTimeout(6000);
 let denied=false,trainingLoads=0,preference='es';
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{
  if(!location.search.includes('anonymous'))sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'fixture',leaderEmail:'leader@example.test',role:'r4'}}));
  window.drawn=[];
  const paint=CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText=function(...args){
   if(this.canvas.width===1120&&this.canvas.height>500)window.drawn.push(args[0]);
   return paint.apply(this,args);
  };
  Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>window.copied=text}});
 });
 const player={name:'Mira',key:'sample',alliance:'NvSP',server:'1616',allianceRank:'R3'};
 const events={},history=[];
 for(const [i,date] of ['2026-12-17','2026-12-10','2026-11-05'].entries()){
  const id='example'+i;
  events[id]={id,date,status:i?'done':'locked',mode:'canyon',times:{A:'11:00',B:'20:00'},teamIds:['A','B'],
   teams:{A:{start:i===2?['100']:[],sub:[]},B:{start:[],sub:i===1?['100']:[]}},registrations:{100:i===1?null:'A'},noShows:i?['100']:[],manual:[],out:[],maps:{}};
  history.push({id,date,status:events[id].status,mode:'canyon',...(i?{team:i===1?'B':'A',lane:i===1?'sub':'start',presence:'noShow'}:{})});
 }
 for(const date of ['2026-11-12','2026-11-19','2026-12-03']){
  const id='played'+date;
  events[id]={...events.example2,id,date,noShows:[],attended:['100']};
  history.push({id,date,status:'done',mode:'canyon',presence:'attended',team:'A',lane:'start'});
 }
 events.desert1={...events.example0,id:'desert1',mode:'desert',date:'2026-12-18'};
 history.push({id:'desert1',date:'2026-12-18',status:'locked',mode:'desert'});
 const planner={players:{100:{uid:'100',name:player.name,inAlliance:true}},events,settings:{fairness:{banScope:1}},revision:2,rosterRevision:1,version:1,audit:[]};
 await page.route('**/*',route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.hostname==='www.gstatic.com')return route.fulfill({contentType:'text/javascript',headers:{'Access-Control-Allow-Origin':'*'},
   body:'export const getApps=()=>[{}],getAuth=()=>({}),onAuthStateChanged=(_,cb)=>{queueMicrotask(()=>cb(null));return ()=>{}}'});
  if(url.hostname==='portal.test'){
   if(url.pathname==='/hub-reply-practice.mjs')trainingLoads++;
   const file=path.resolve('.'+url.pathname);
   return file.startsWith(process.cwd()+'/')&&fs.existsSync(file)?route.fulfill({path:file}):route.abort();
  }
  if(request.method()!=='POST')return route.abort();
  const {action,kind,operation}=request.postDataJSON();
  if(action==='hub-access'&&denied)return route.fulfill({status:403,json:{error:'Access denied'}});
  const json=action==='hub-access'?{displayName:'Officer',role:'r4',alliances:['NvSP'],events:true}:
   operation==='avr-history'?{allowed:true,today:'2026-12-17',players:[player]}:
   action==='hub-squad-history'?{current:{preferredLanguage:preference}}:
   action==='profile'?{details:player}:kind==='nvsp-player'?{uid:'100',events:history}:kind==='nvsp-draft'?planner:
   action==='train-history'?[{date:'2026-12-09',status:'no-show',playerKey:'sample'}]:
   action==='train-load'?{revision:1,trainToday:'2026-12-24',history:[],rotationOrder:['sample'],players:[player],holdOver:[{playerKey:'sample',week:'2026-12-21',firstDate:'2026-12-21',date:'2026-12-23',firstScore:16000000,score:17000000}]}:
   action==='player-search'?[]:{posts:[],records:[],players:[]};
  return route.fulfill({json});
 });
 const at=s=>page.locator(s);
 const hub='https://portal.test/alliance-hub.html';
 await page.goto(hub+'?anonymous#pvp');
 await at('.hub-sign-in').waitFor();
 assert.equal(await at('[data-reply-practice],.mr-training').count(),0);
 assert.equal(await at('#hub-tutorial').isVisible(),false);
 denied=true;
 await page.goto(hub+'?denied#pvp');
 await page.waitForFunction(()=>document.querySelector('#hub-access-status').textContent.includes('Access denied'));
 assert.equal(await at('[data-reply-practice],.mr-training').count(),0);
 assert.equal(trainingLoads,0);
 denied=false;
 await page.goto(hub+'#pvp');
 await at('#hub-tutorial').click();
 await at('.nt-practice').waitFor();
 const guide=at('dialog.mr-training');
 denied=true;
 await at('.nt-practice').click();
 await at('.nt-practice + [role=status]').waitFor();
 assert.equal(await guide.count(),0);
 assert.equal(trainingLoads,0);
 denied=false;
 await at('.nt-practice').click();
 await guide.waitFor();
 assert.equal(page.url(),hub+'#pvp');
 const mode=guide.locator('#lesson-theme');
 for(const theme of ['light','dark']){
  if(theme==='dark')await mode.click();
  await guide.locator('#guide[data-hub-theme='+theme+']').waitFor();
  for(const width of [1250,375]){
   await page.setViewportSize({width,height:920});
   for(const topic of ['canyon','desert','trains','vs']){
    await guide.locator('[data-mode='+topic+']').click();
    if(topic==='canyon'&&process.env.REPLY_SAMPLE)await guide.screenshot({path:process.env.REPLY_SAMPLE+'-'+theme+width+'.png',animations:'disabled'});
    assert(await guide.evaluate(d=>d.scrollWidth<=d.clientWidth+1));
    await guide.locator('#sample').click();
    const example=at('.mr-preview p').last();
    await example.waitFor();
    assert.match(await example.textContent(),topic==='canyon'?/B sub/:topic==='desert'?/ran out/:/17,000,000/);
    await page.keyboard.press('Escape');
    await at('.member-reply').waitFor({state:'detached'});
   }
  }
 }
 await mode.click();
 await guide.locator('#guide[data-hub-theme=light]').waitFor();
 await page.setViewportSize({width:1250,height:940});
 await guide.locator('[data-mode=canyon]').click();await guide.locator('#practice').click();
 await at('.mr-players button').click();
 assert.equal(await at('.mr-body select').last().inputValue(),'1');
 assert.match(await at('.mr-preview p').last().textContent(),/suspension/);
 await page.keyboard.press('Escape');
 await guide.locator('#exit').click();
 await guide.waitFor({state:'detached'});
 await at('[data-tutorial=close]').click();
 async function eventTraining(location,topic){
  const target=at(location+' [data-reply-practice]');
  await target.click();
  await guide.locator('#case[data-topic='+topic+']').waitFor();
  await guide.locator('#exit').click();
  await guide.waitFor({state:'detached'});
 }
 const stormTopic=at('.mr-storm-topic');
 await eventTraining('.lineup-bar','canyon');
 const frame=page.frameLocator('.pvp-workspace iframe');
 await frame.locator('body').evaluate(body=>body.ownerDocument.defaultView.location.hash='#/board/desert1');
 await page.waitForFunction(()=>document.querySelector('.mr-storm-topic').value==='desert');
 await eventTraining('.lineup-bar','desert');
 await at('.lineup-bar .member-reply-open').click();
 await at('.mr-players button').click();
 await at('.mr-preview article').first().waitFor();
 assert.equal(await at('.mr-fields select').first().inputValue(),'desert');
 await page.keyboard.press('Escape');
 await at('.member-reply').waitFor({state:'detached'});
 await frame.locator('body').evaluate(body=>body.ownerDocument.defaultView.location.hash='#/board/example0');
 await page.waitForFunction(()=>document.querySelector('.mr-storm-topic').value==='canyon');
 await page.setViewportSize({width:375,height:820});
 await stormTopic.selectOption('desert');
 await eventTraining('.lineup-bar','desert');
 assert(await at('.lineup-bar').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 if(process.env.REPLY_SAMPLE)await at('.lineup-bar').screenshot({path:process.env.REPLY_SAMPLE+'-storm.png'});
 await page.setViewportSize({width:1250,height:940});
 await stormTopic.selectOption('canyon');
 await at('.lineup-bar .member-reply-open').click();
 await at('.member-reply [data-reply-practice]').click();
 await guide.waitFor();
 await page.keyboard.press('Escape');
 await guide.waitFor({state:'detached'});
 await at('.mr-players button').click();
 await at('.mr-preview article:nth-child(2)').waitFor();
 const area=at('.mr-fields select').first(),lang=at('.mr-fields select').last(),reason=at('.mr-body select').last();
 assert.equal(await lang.inputValue(),'es');
 assert.equal(await reason.inputValue(),'1');
 assert.equal(await at('.mr-event').textContent(),'Canyon Storm');
 assert.deepEqual(await at('.mr-stat strong').allTextContents(),['A','14','2']);
 assert.deepEqual(await at('.mr-entry:first-child bdi').allTextContents(),['A/B','B']);
 assert.deepEqual(await at('.mr-entry:last-child bdi').allTextContents(),['A','A']);
 const first=at('.mr-preview p').first(),last=at('.mr-preview p').last();
 assert.match(await last.textContent(),/2026-12-10.*B sub/);
 assert.match(await last.textContent(),/Attendance · 3\/5 \(60%\)/);
 assert.match(await last.textContent(),/no-show on 2026-12-10 led to a suspension of 14 days/);
 assert.match(await first.textContent(),/2026-11-05/);
 if(process.env.REPLY_SAMPLE)await at('.member-reply').screenshot({path:process.env.REPLY_SAMPLE+'-dialog.png'});
 await at('.mr-preview button').first().click();
 assert.equal(await page.evaluate(()=>window.copied),await first.textContent());
 const download=page.waitForEvent('download');
 await at('.mr-body .mr-row button').last().click();
 const image=await download;
 const drawn=await page.evaluate(()=>window.drawn.join('\n'));
 assert.match(drawn,/Attendance · 3\/5 \(60%\)/);
 assert.match(drawn,/2026-12-10.*B sub/);
 assert.match(drawn,/2026-11-05.*A titular/);
 assert((await image.path())&&fs.statSync(await image.path()).size>30000);
 if(process.env.REPLY_SAMPLE){
  await image.saveAs(process.env.REPLY_SAMPLE+'.png');

 }
 await page.setViewportSize({width:360,height:780});
 await lang.selectOption('ar');
 assert.equal(await first.getAttribute('dir'),'rtl');
 await page.evaluate(()=>window.NovaHubI18n.setLanguage('ar'));
 assert(await at('.member-reply').evaluate(d=>d.scrollWidth<=d.clientWidth+1));
 assert.match(await last.textContent(),/Recorded no-shows/);
 await lang.selectOption('en');
 assert.equal(await at('.mr-preview article').count(),1);
 await area.selectOption('desert');
 await first.waitFor();assert.doesNotMatch(await first.textContent(),/2026-12-10/);
 for(const choice of ['trains','vs']){
  await area.selectOption(choice);await first.waitFor();
  assert.equal(await reason.inputValue(),'1');
  assert.match(await first.textContent(),/17,000,000/);
  assert.deepEqual(await at('.mr-stat strong').allTextContents(),['16,000,000','15,000,000','17,000,000','15,000,000','06:00']);
  assert.equal(await at('.mr-entry').count(),0);
  assert(await at('.member-reply').evaluate(d=>d.scrollWidth<=d.clientWidth+1));
 }
 await page.keyboard.press('Escape');
 await page.clock.setFixedTime(new Date('2026-12-24T18:00:00Z'));
 await page.goto('https://portal.test/alliance-hub.html?test=train#trains');
 await eventTraining('.train-hero-actions','trains');
 if(process.env.REPLY_SAMPLE)await at('.train-hero-actions').screenshot({path:process.env.REPLY_SAMPLE+'-trains.png'});
 preference='pl';
 await at('.train-hero-actions .member-reply-open').click();
 await at('.mr-players button').click();await first.waitFor();
 assert.equal(await lang.inputValue(),'en');
 assert.equal(await first.getAttribute('lang'),'en');
 assert.match(await at('.mr-body').textContent(),/Polski.*English selected by default/);
 preference='es';
 assert.equal(await area.inputValue(),'trains');
 assert.match(await last.textContent(),/17,000,000/);
 await reason.selectOption('0');assert.match(await last.textContent(),/one full rotation/);
 await reason.selectOption('2');assert.match(await last.textContent(),/2026-12-09/);
 await page.keyboard.press('Escape');
 await page.setViewportSize({width:1250,height:940});
 await page.evaluate(()=>window.NovaHubI18n.setLanguage('en'));
 const queue=at('[data-hub-shortcut=trains][data-hub-tab="Rotation queue"]');
 if(!await queue.isVisible())await at('[data-hub-group=trains]').click();
 await queue.click();
 await at('.train-rotation-queue .member-reply-open').waitFor();
 await eventTraining('.train-hero-actions','trains');
 await at('.train-rotation-queue .member-reply-open').click();
 await last.waitFor();
 assert.match(await last.textContent(),/16,000,000/);
 await page.keyboard.press('Escape');
 await page.setViewportSize({width:360,height:780});
 await page.goto('https://portal.test/alliance-hub.html?test=vs#vs');
 await at('.vs-more').click();
 if(process.env.REPLY_SAMPLE)await at('.vs-tools').screenshot({path:process.env.REPLY_SAMPLE+'-vs.png'});
 await eventTraining('.vs-tools','vs');
 await at('.vs-more').click();await at('.vs-tools .member-reply-open').click();
 await at('.mr-players button').click();await first.waitFor();
 assert.equal(await area.inputValue(),'vs');
 await page.keyboard.press('Escape');
 await page.evaluate(member=>window.dispatchEvent(new CustomEvent('nova-search-player-open',{detail:{member}})),player);
 const training=at('#directory-profile .mr-profile-actions [data-reply-practice]');
 await training.waitFor();
 assert.equal(await training.getAttribute('data-reply-practice'),'canyon');

 await page.setViewportSize({width:1250,height:940});
 await page.evaluate(()=>window.NovaHubI18n.setLanguage('en'));
 for(const [tab,topic] of [['trains','trains'],['vs','vs'],['pvp','canyon'],['penalties','canyon'],['all','canyon']]){
  if(tab==='penalties')await at('#directory-profile [role=tab][data-key=log]').click();
  await at('#directory-profile [role=tab][data-key='+tab+']').click();
  await training.waitFor();
  assert.equal(await training.getAttribute('data-reply-practice'),topic);
  await training.click();
  await guide.locator('#case[data-topic='+topic+']').waitFor();
  await guide.locator('#exit').click();
  await guide.waitFor({state:'detached'});
  assert(await at('#directory-profile').isVisible());
 }
 if(process.env.REPLY_SAMPLE)await at('#directory-profile').screenshot({path:process.env.REPLY_SAMPLE+'-profile.png'});
 await at('#directory-profile .member-reply-open').click();
 await first.waitFor();
 assert.equal(await at('.mr-body bdi').first().textContent(),player.name);
 assert.equal(await area.inputValue(),'canyon');
 await reason.selectOption('2');assert.match(await last.textContent(),/what we recorded/);
 assert.deepEqual(errors,[]);
 console.log('PASS sign-out and denied access, five profile tabs, private training, themes, hub shortcuts, languages, clipboard, RTL, mobile and PNG');
 }finally{await browser.close();}
})();

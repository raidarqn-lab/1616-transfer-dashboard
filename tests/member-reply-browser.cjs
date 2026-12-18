// Local fixtures only. The browser never contacts live accounts or services.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
 try{
 const page=await browser.newPage({viewport:{width:1250,height:940}});
 page.setDefaultTimeout(6000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{
  sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'fixture',leaderEmail:'leader@example.test',role:'r4'}}));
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
 const planner={players:{100:{uid:'100',name:player.name,inAlliance:true}},events,settings:{fairness:{banScope:1}},revision:2,rosterRevision:1,version:1,audit:[]};
 await page.route('**/*',route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.hostname==='portal.test'){
   const file=path.resolve('.'+url.pathname);
   return file.startsWith(process.cwd()+'/')&&fs.existsSync(file)?route.fulfill({path:file}):route.abort();
  }
  if(request.method()!=='POST')return route.abort();
  const {action,kind,operation}=request.postDataJSON();
  const json=action==='hub-access'?{displayName:'Officer',role:'r4',alliances:['NvSP'],events:true}:
   operation==='avr-history'?{allowed:true,today:'2026-12-17',players:[player]}:
   action==='hub-squad-history'?{current:{preferredLanguage:'es'}}:
   action==='profile'?{details:player}:kind==='nvsp-player'?{uid:'100',events:history}:kind==='nvsp-draft'?planner:
   action==='train-history'?[{date:'2026-12-09',status:'no-show',playerKey:'sample'}]:
   action==='train-load'?{revision:1,trainToday:'2026-12-17',history:[],rotationOrder:['sample'],players:[player],holdOver:[{playerKey:'sample',week:'2026-12-14',firstDate:'2026-12-14',date:'2026-12-16',firstScore:15000000,score:17000000}]}:
   action==='player-search'?[]:{posts:[],records:[],players:[]};
  return route.fulfill({json});
 });
 const at=s=>page.locator(s);
 await page.goto('https://portal.test/alliance-hub.html#pvp');
 await at('#hub-tutorial').click();
 await at('.nt-practice').waitFor();
 assert.equal(await at('.nt-practice').getAttribute('href'),'./member-reply-training.html');
 await at('[data-tutorial=close]').click();
 await at('.lineup-bar .member-reply-open').click();
 assert.equal(await at('.member-reply .mr-scene a').getAttribute('href'),'./member-reply-training.html#canyon');
 await at('.mr-players button').click();
 await at('.mr-preview article:nth-child(2)').waitFor();
 const area=at('.mr-fields select').first(),lang=at('.mr-fields select').last(),reason=at('.mr-body select').last();
 assert.equal(await lang.inputValue(),'es');
 await reason.selectOption('1');
 assert.equal(await at('.mr-event').textContent(),'Canyon Storm');
 assert.deepEqual(await at('.mr-stat strong').allTextContents(),['A','14','2']);
 assert.deepEqual(await at('.mr-entry:first-child bdi').allTextContents(),['A/B','B']);
 assert.deepEqual(await at('.mr-entry:last-child bdi').allTextContents(),['A','A']);
 const first=at('.mr-preview p').first(),last=at('.mr-preview p').last();
 assert.match(await last.textContent(),/2026-12-10.*B sub/);
 if(process.env.REPLY_SAMPLE)await at('.member-reply').screenshot({path:process.env.REPLY_SAMPLE+'-dialog.png'});
 await at('.mr-preview button').first().click();
 assert.equal(await page.evaluate(()=>window.copied),await first.textContent());
 const download=page.waitForEvent('download');
 await at('.mr-body .mr-row button').last().click();
 const image=await download;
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
  assert.deepEqual(await at('.mr-stat strong').allTextContents(),['14M','15,000,000','17,000,000','06:00']);
  assert.equal(await at('.mr-entry').count(),0);
  assert(await at('.member-reply').evaluate(d=>d.scrollWidth<=d.clientWidth+1));
 }
 await page.keyboard.press('Escape');
 await page.goto('https://portal.test/alliance-hub.html?test=train#trains');
 await at('.train-hero-actions .member-reply-open').click();
 await at('.mr-players button').click();await first.waitFor();
 assert.equal(await area.inputValue(),'trains');
 assert.match(await last.textContent(),/17,000,000/);
 await reason.selectOption('0');assert.match(await last.textContent(),/one full rotation/);
 await reason.selectOption('2');assert.match(await last.textContent(),/2026-12-09/);
 await page.keyboard.press('Escape');
 await page.goto('https://portal.test/alliance-hub.html?test=vs#vs');
 await at('.vs-more').click();await at('.vs-tools .member-reply-open').click();
 await at('.mr-players button').click();await first.waitFor();
 assert.equal(await area.inputValue(),'vs');
 await page.keyboard.press('Escape');
 await page.evaluate(member=>window.dispatchEvent(new CustomEvent('nova-search-player-open',{detail:{member}})),player);
 const training=at('#directory-profile .mr-profile-actions a');
 await training.waitFor();
 assert.equal(await training.getAttribute('href'),'./member-reply-training.html#canyon');
 assert.equal(await training.getAttribute('rel'),'noopener noreferrer');
 await page.setViewportSize({width:1250,height:940});
 await page.evaluate(()=>window.NovaHubI18n.setLanguage('en'));
 for(const [tab,topic] of [['trains','trains'],['vs','vs'],['pvp','canyon'],['penalties','canyon'],['all','canyon']]){
  await at('#directory-profile [role=tab][data-key='+tab+']').click();
  await training.waitFor();
  assert.equal(await training.getAttribute('href'),'./member-reply-training.html#'+topic);
 }
 if(process.env.REPLY_SAMPLE)await at('#directory-profile').screenshot({path:process.env.REPLY_SAMPLE+'-profile.png'});
 await at('#directory-profile .member-reply-open').click();
 await first.waitFor();
 assert.equal(await at('.mr-body bdi').first().textContent(),player.name);
 assert.equal(await area.inputValue(),'canyon');
 await reason.selectOption('2');assert.match(await last.textContent(),/what we recorded/);
 assert.deepEqual(errors,[]);
 console.log('PASS hub shortcuts, languages, clipboard, RTL, mobile and PNG');
 }finally{await browser.close();}
})();

// Run the portal shell and shipped planner against local fixtures only.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright'),fs=require('fs'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true});
 try{
 const page=await browser.newPage({reducedMotion:'reduce',isMobile:true,hasTouch:true,viewport:{width:390,height:680},deviceScaleFactor:2});
 page.setDefaultTimeout(4000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const html=fs.readFileSync('alliance-hub.html','utf8')
 .replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,'').replace(/<link rel="modulepreload"[^>]+>/g,'')
 .replace('lang="en" data-nova-pending','lang="en" data-hub-theme="dark"')
 .replaceAll('class="hub-page"','class="hub-page hub-panel-hidden"')
 .replace(/data-hub-style="(?:pvp|trains)" data-href=/g,'href=');
 await page.route('**/*',r=>{
  const u=new URL(r.request().url()),f=u.pathname.slice(1);
  if(u.hostname!=='example.test')return r.abort();
  if(!f)return r.fulfill({contentType:'text/html; charset=utf-8',body:html});
  if((f.startsWith('vendor/nvsp/')||f.startsWith('locales/hub/'))&&fs.existsSync(f))return r.fulfill({path:require('node:path').resolve(f)});
  if(!/^[\w.-]+$/.test(f)||!fs.existsSync(f))return r.abort();
  return r.fulfill({contentType:f.endsWith('css')?'text/css':'text/javascript',body:fs.readFileSync(f)});
 });
 await page.clock.setFixedTime(new Date('2026-12-17T16:00:00Z'));
 await page.goto('https://example.test/');
 await page.evaluate(async()=>{
  await import('/hub-i18n.js');
  const m=await import('/train-dashboard.js');
  const names=['Skyline','MountainFox808','COLIBRÍÍ','Mira','Ice Wolf','R i k a','Glass House','CK 씨케이 斯基','TestMemberWithAnUnusuallyLongUnbrokenName','Nova'];
  const players=names.map((name,i)=>({key:String(i),name,rank:i?'R3':null}));
  const history=[3,4,5,6,7,8].map(i=>({date:'2026-12-'+(4+i).toString().padStart(2,'0'),playerKey:String(i),slot:2,status:'completed'}));
  const holdOver=[{playerKey:'9',week:'2026-12-14',firstDate:'2026-12-14',date:'2026-12-16',firstScore:15000000,score:17000000}];
  document.querySelector('[data-section=trains]').hidden=false;
  m.setupTrains({openProfile:p=>window.profile=p.key,call:async({week})=>({week,players,revision:4,trainToday:week,rotationOrder:players.map(p=>p.key),rotationStart:'2026-12-07',history,holdOver})});
  window.dispatchEvent(new CustomEvent('nova-trains-open'));
 });
 await page.locator('.train-section-picker').selectOption('Rotation queue');
 const table=page.locator('.train-queue-table');
 await table.waitFor();
 assert.equal(await table.getByRole('columnheader').count(),4);
 assert.deepEqual((await table.getByRole('columnheader').allTextContents()).slice(0,3),['Position','Member','Member Rank']);
 const search=page.locator('.train-queue-toolbar input');
 for(const [width,lang] of [[390,'en'],[320,'en'],[320,'pt'],[375,'ar'],[430,'de']]){
  await page.setViewportSize({width,height:680});
  await page.evaluate(async lang=>{
   document.documentElement.dataset.hubTheme=lang==='en'?'dark':'light';
   await window.NovaHubI18n.setLanguage(lang);
  },lang);
  assert.equal(await page.locator('html').getAttribute('lang'),lang);
  const expected=lang==='en'?'Member Rank':JSON.parse(fs.readFileSync('locales/hub/'+lang+'.json','utf8'))['Member Rank'];
  assert.equal(await table.getByRole('columnheader').nth(2).textContent(),expected);
  assert(await table.evaluate(t=>{
   const [head,...rows]=t.rows;
   const fits=n=>n.scrollWidth<=n.clientWidth+1;
   return fits(t)&&fits(document.documentElement)&&head.offsetHeight<48&&rows.every(row=>{
    const [position,member,rank,turn]=row.cells,link=member.querySelector('button');
    return [position,member,rank,turn,link].every(fits)&&link.offsetHeight>=44
     &&turn.getBoundingClientRect().top>=member.getBoundingClientRect().bottom-1
     &&[position,member,rank].every((cell,i)=>cell.offsetLeft===head.cells[i].offsetLeft);
   });
  }),width+'px '+lang);
  assert(await search.evaluate(el=>el.offsetWidth===el.parentElement.clientWidth&&el.offsetHeight>=44));
 }
 await page.evaluate(()=>window.NovaHubI18n.setLanguage('en'));
 await search.fill('mountain');
 assert.equal(await table.locator('tr:visible').count(),2);
 assert.equal(await table.locator('tr:visible td').first().innerText(),'2');
 await table.getByRole('button',{name:'MountainFox808'}).tap();
 assert.equal(await page.evaluate(()=>window.profile),'1');
 await search.fill('');
 await page.setViewportSize({width:1200,height:900});
 assert(await table.evaluate(t=>getComputedStyle(t).display==='table'&&t.rows[1].cells[3].offsetTop===t.rows[1].cells[1].offsetTop));
 await page.setViewportSize({width:390,height:680});
 await page.evaluate(async()=>{
  document.querySelector('[data-section=trains]').hidden=true;
  const m=await import('/passport-publish.mjs');
  const players=Object.fromEntries(Array.from({length:16},(_,i)=>[String(100+i),{uid:String(100+i),name:'Player '+(100+i),inAlliance:true}]));
  const events={};
  for(const mode of ['canyon','desert']){
   events[mode]={id:mode,mode,status:'planning',date:mode==='canyon'?'2026-12-17':'2026-12-18',times:{A:'00:00',B:'19:00'},teamIds:['A','B'],teams:{A:{start:['101'],sub:[]},B:{start:['104'],sub:[]}},registrations:{},out:[],maps:{},manual:[],noShows:[]};
  }
  m.setupPvpEvents({access:{events:true},call:async()=>({revision:1,version:1,rosterRevision:1,settings:{},players,events,audit:[]})});
  document.querySelector('.pvp-workspace').hidden=false;
  window.scrollTo(0,0);
 });
 const frame=page.frameLocator('.pvp-workspace iframe');
 await frame.locator('a[href="#/board/desert"]').first().waitFor();

 for(const [width,height] of [[320,568],[390,680],[667,375],[760,1000],[844,390]]){
  await page.setViewportSize({width,height});
  assert(await frame.locator('html').evaluate(h=>h.scrollWidth<=h.clientWidth+1));
  const rect=await page.locator('.pvp-workspace iframe').boundingBox();
  assert.equal(rect.width,width);
  assert(Math.abs(rect.y+rect.height-height)<1,'Planner bottom at '+width+'px');
 }
 assert.deepEqual(errors,[]);
 console.log('Mobile rotation queue, translations, filtering, member links, desktop table and CS/DS frame passed');
 }finally{await browser.close()}
})()

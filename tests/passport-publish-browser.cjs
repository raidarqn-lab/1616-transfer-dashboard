// Uses the shipped planner in an isolated origin. No live accounts or network requests.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
 try{
  const page=await browser.newPage({viewport:{width:1200,height:840}});
  const errors=[],saves=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(5000);
  const players={},teams={A:{start:[],sub:[]},B:{start:[],sub:[]}};
  for(let i=0;i<60;i++){
   const uid=String(100+i);
   players[uid]={uid,name:'Player '+uid,inAlliance:true};
   teams[i<30?'A':'B'][i%30<20?'start':'sub'].push(uid);
  }
  const event={id:'sample2026',mode:'desert',status:'planning',date:'2026-12-18',times:{A:'00:00',B:'19:00'},
   teamIds:['A','B'],teams,registrations:{},out:[],maps:{},manual:[],noShows:[]};
  const planner={revision:1,rosterRevision:1,version:1,settings:{},players,events:{[event.id]:event},audit:[]};
  const draft={id:event.id,digest:'first',mode:event.mode,slots:event.teamIds.map(team=>({
   team,time:event.times[team],date:event.date,signups:['start','sub'].flatMap(lane=>teams[team][lane].map(uid=>({
    name:players[uid].name,seat:lane==='start'?'starter':'sub'})))
  }))};
  const data={week:'2026-12-14',drafts:[draft],published:{}};
  let conflict=false;
  await page.exposeFunction('mockHub',q=>{
   if(q.kind==='nvsp-draft')return planner;
   if(q.action==='hub-content-list')return data;
   saves.push(q);
   if(conflict)return {conflict:true};
   if(q.operation==='publish')data.published.desert={version:'v'+saves.length,slots:structuredClone(draft.slots)};
   else delete data.published.desert;
   return {saved:true};
  });
  await page.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.hostname!=='planner.test')return route.abort();
   if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:`<!doctype html>
    <html lang="en" data-hub-theme="light"><meta name="viewport" content="width=device-width">
    <link rel="stylesheet" href="./hub-theme.css"><link rel="stylesheet" href="./pvp-events-beta.css">
    <link rel="stylesheet" href="./passport-publish.css"><style>body{font:16px system-ui}*{box-sizing:border-box}</style>
    <body class="hub-page"><main><footer></footer></main>
    <script type="module">
     import {setupPvpEvents} from './passport-publish.mjs';
     setupPvpEvents({call:window.mockHub,access:{events:!location.search,role:'r4'}});
     document.querySelector('.pvp-workspace').hidden=false;
    </script>`});
   const file=path.join(process.cwd(),url.pathname);
   if(fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});
   return route.abort();
  });
  await page.goto('https://planner.test/');
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  await page.frameLocator('iframe').locator('a[href="#/board/sample2026"]').first().click();
  await click('Publish lineup');
  await page.locator('.lineup-preview').waitFor();
  assert.equal(await page.locator('dialog li').count(),60);
  assert.deepEqual(await page.locator('dialog h3 bdi:last-child').allTextContents(),['00:00','19:00']);
  for(const width of [1200,320]){
   await page.setViewportSize({width,height:720});
   assert(await page.locator('dialog').evaluate(d=>d.scrollWidth<=d.clientWidth));
   if(process.env.LINEUP_PREVIEW)await page.screenshot({path:process.env.LINEUP_PREVIEW+width+'.png'});
  }
  await click('Publish to Passport');
  await page.getByText('Lineup published to Passport.').waitFor();
  assert.equal(saves[0].digest,'first');assert(!('slots' in saves[0]));
  draft.slots[0].time='01:00';draft.digest='second';
  await click('This week’s lineups');
  await click('Replace published lineup');assert.equal(saves.length,1);
  conflict=true;await click('Replace published lineup');
  await page.getByText('The lineup changed.',{exact:false}).waitFor();
  conflict=false;await click('Retry');
  await click('Replace published lineup');await click('Replace published lineup');
  await page.getByText('Lineup published to Passport.').waitFor();
  assert.equal(saves[2].version,'v1');
  await click('This week’s lineups');
  await click('Withdraw lineup');await click('Cancel');assert.equal(saves.length,3);
  await click('Withdraw lineup');await click('Withdraw lineup');
  await page.getByText('Lineup withdrawn.').waitFor();
  assert.equal(saves[3].operation,'withdraw');
  await click('Close');
  await page.goto('https://planner.test/?viewer');
  await page.locator('iframe').waitFor();
  assert.equal(await page.locator('.lineup-bar').count(),0);
  assert.deepEqual(errors,[]);
  console.log('PASS weekly lineup preview, publish, conflict, replacement, withdrawal and view-only access');
 }finally{await browser.close()}
})();

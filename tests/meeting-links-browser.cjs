// Offline fixture: only the actual module and its Hub styles load. Never use the system clipboard.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const base='https://hub.test/alliance-hub.html';
const records=[
 {id:'f3fc3aae-dcef-47fb-8d18-1d5891eff2fc',date:'2001-01-06',title:'January briefing',start:'23:45',end:'00:15'},
 {id:'d26',date:'2000-12-26',title:'Roster discussion',start:'16:00',end:'17:30'},
 {id:'d19',date:'2000-12-19',title:'Earlier notes'}
];
async function check(browser,width,theme){
 const context=await browser.newContext({viewport:{width,height:844},hasTouch:width<500,timezoneId:'Asia/Seoul',serviceWorkers:'block'});
 const page=await context.newPage(),errors=[],reads=[];
 page.setDefaultTimeout(4000);
 page.on('pageerror',e=>errors.push(e.message));
 await context.route('**/*',route=>{
  const u=new URL(route.request().url());
  if(u.origin!=='https://hub.test')return route.abort();
  if(u.pathname==='/alliance-hub.html')return route.fulfill({contentType:'text/html',body:
    '<!doctype html><html lang="en" data-hub-theme="'+theme+'"><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/hub-theme.css"><link rel="stylesheet" href="/leadership-meetings.css"><body class="hub-page"><main></main><script type="module">import {mountMeetings} from "./leadership-meetings.mjs";mountMeetings(document.querySelector("main"),{rpc:window.rpc})</script></body></html>'});
  if(['/leadership-meetings.mjs','/hub-theme.css','/leadership-meetings.css'].includes(u.pathname))
   return route.fulfill({path:path.resolve(__dirname,'..','.'+u.pathname)});
  return route.abort();
 });
 await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>{window.copied=s}}}));
 await page.exposeFunction('rpc',(operation,args)=>{
  assert.equal(operation,'leadership_meeting_read');
  reads.push(args.p_meeting);
  const m=records.find(r=>r.id===(args.p_meeting||records[0].id));
  if(!m)throw Error('Missing meeting');
  return {meeting_id:m.id,meeting:{...m,notes:[['Decision','Example']],items:[]},meetings:records,tasks:[]};
 });
 const trigger=page.locator('.meeting-trigger'),search=page.locator('.meeting-menu input[type=search]'),results=page.locator('.meeting-results button');
 const activate=el=>width<500?el.tap():el.click();
 const heading=m=>page.locator('.meeting-head h2').filter({hasText:m.title}).waitFor();
 const clipboard=async m=>{
  await activate(page.locator('.meeting-share'));
  await page.waitForFunction(expected=>window.copied===expected,base+'#meetings/'+m.id);
 };
 await page.goto(base+'?unused=1#meetings/d26');
 await heading(records[1]);
 assert.equal(reads[0],'d26');
 assert.match(await page.locator('.meeting-time').innerText(),/16:00.*17:30.*Server time/i);
 assert.match(await page.locator('.meeting-head small').textContent(),/December 26, 2000/);
 await clipboard(records[1]);
 await activate(trigger);
 assert.equal(await results.count(),3);
 await search.fill('xyz-unknown');
 await page.locator('.meeting-no-results').waitFor();
 await search.fill('2000-12-26');
 assert.equal(await results.count(),1);
 assert.equal(await results.first().getAttribute('aria-current'),'true');
 await search.press('Escape');
 assert.equal(await trigger.getAttribute('aria-expanded'),'false');
 assert.ok(await trigger.evaluate(el=>document.activeElement===el));
 await activate(trigger);
 await search.fill('JANUARY briefing');
 await search.press('ArrowDown');await page.keyboard.press('Enter');
 await heading(records[0]);
 assert.match(await page.locator('.meeting-time').innerText(),/23:45.*00:15.*next day/i);
 await clipboard(records[0]);
 await page.goto(base+'#meetings/d26');
 await heading(records[1]);
 await activate(trigger);
 await search.fill('19/12/2000');await activate(results.first());await heading(records[2]);
 assert.match(await page.locator('.meeting-time').innerText(),/Time not recorded/i);
 await clipboard(records[2]);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.reload();await heading(records[2]);
 assert.deepEqual(errors,[]);
 await context.close();
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{for(const width of [390,1440])for(const theme of ['light','dark'])await check(browser,width,theme);}
 finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});

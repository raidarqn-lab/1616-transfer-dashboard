const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright'),fs=require('fs'),assert=require('node:assert/strict');
(async()=>{
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true});
try{
const page=await browser.newPage({isMobile:true,hasTouch:true});
await page.clock.setFixedTime(new Date('2026-12-14T16:00:00Z'));
const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.route('**/*',r=>{
const u=new URL(r.request().url()),f=u.pathname.slice(1);
if(u.hostname!=='example.test')return r.abort();
if(f==='')return r.fulfill({contentType:'text/html; charset=utf-8',body:'<!doctype html><html lang="en" data-hub-theme="light"><link rel="stylesheet" href="/nova-bounty-review.css"><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/hub-theme.css"><link rel="stylesheet" href="/train-dashboard.css"><style>*{box-sizing:border-box}body{font-family:Arial}</style><body class="hub-page"><main data-section="trains"></main>'});
if(!/^[a-zA-Z0-9._-]+$/.test(f)||!fs.existsSync(f))return r.abort();
return r.fulfill({contentType:f.endsWith('css')?'text/css':'text/javascript',body:fs.readFileSync(f)});
});
await page.goto('https://example.test/');
await page.evaluate(async()=>{
const m=await import('/train-dashboard.js');
const names=Array.from({length:14},(_,i)=>'Crew '+(i+1));
const players=names.map((name,i)=>({key:String(i),name:name||'Unknown',rank:'R3',trainTimezone:i===4?null:i%2?'Asia/Seoul':'America/Vancouver'}));
let rows=names.map((name,i)=>({day:i>>1,slot:1+i%2,playerKey:name?String(i):'',name,reason:'Recognition '+i,status:'scheduled',vipPlayerKey:'8'}));
m.setupTrains({call:async req=>{
 const {week,departures}=req;
 if(departures){window.saved=req;rows=rows.map((r,i)=>({...r,departureIndex:departures[i],departureTime:req.departureTimes[departures[i]]}));}
 return {week,players,revision:4,trainToday:week,previousVsPlan:{mode:"win"},departuresSupported:true,departureTimesSupported:true,vipSupported:true,rotationStart:'2026-12-07',published:{mode:'win',rows},draft:{mode:'win',rows},history:[]};
}});
window.dispatchEvent(new CustomEvent('nova-trains-open'));
});
const tap=label=>page.getByRole('button',{name:label,exact:true}).click({timeout:3000});
for(const [theme,width] of [['light',390],['dark',1440],['dark',320],['light',1280]]){
 await page.setViewportSize({width,height:width<500?720:900});
 await page.evaluate(theme=>document.documentElement.dataset.hubTheme=theme,theme);
 await tap('Edit departure times');
 const board=page.locator('.td-timetable'),clocks=board.locator('.td-time');
 assert.equal(await clocks.count(),14);
 assert(await board.evaluate(n=>n.scrollWidth<=n.clientWidth+1));
 const edit=async (i,time)=>{
  if(width<500)await clocks.nth(i).tap();else await clocks.nth(i).press('Enter');
  const clock=page.locator('.td-clock');
  assert(await clock.evaluate(n=>n.scrollWidth<=n.clientWidth+1));
  await clock.locator('input').fill(time);
  await tap('Apply time');
  await clock.waitFor({state:'detached'});
  assert.equal(await clocks.nth(i).textContent(),time);
 };
 await edit(0,'06:00');
 assert(await board.getByText('Publish changes').isDisabled());
 await edit(0,'01:37');
 await tap('Publish changes');
 await board.waitFor({state:'detached',timeout:4000});
 assert.equal(await page.evaluate(()=>window.saved.departureTimes[0]),'01:37');
 assert.match(await page.locator('.train-today-seat').first().textContent(),/01:37.*Crew 1/);
 await tap('Edit departure times');
 await clocks.first().click();
 await page.locator('.td-clock footer button').first().click();
 assert.equal(await clocks.first().textContent(),'00:00');
 await tap('Publish changes');
 await board.waitFor({state:'detached',timeout:4000});
 assert.equal(await page.evaluate(()=>window.saved.departureTimes[0]),'00:00');
}
assert.deepEqual(errors,[]);
console.log('Train clock edits, collision, publish, reopen and reset passed.');
}finally{await browser.close()}
})()

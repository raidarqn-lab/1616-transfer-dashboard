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
const names=['COL Geo222','R i k a','Lord Voldemort7','Black Kais3r','Dookykid','BoomSab',null,'Cērbērus','MWgas','ஐଓCell ෆஐଓ','Lottikarott','Cheengchu','Glass House','CK 씨케이 斯基'];
const players=names.map((name,i)=>({key:String(i),name:name||'Unknown',rank:'R3',trainTimezone:i===4?null:i%2?'Asia/Seoul':'America/Vancouver'}));
let rows=names.map((name,i)=>({day:i>>1,slot:1+i%2,playerKey:name?String(i):'',name,reason:'Recognition '+i,status:'scheduled',vipPlayerKey:'8'}));
m.setupTrains({call:async req=>{
 const {week,departures}=req;
 if(departures){window.saved=req;rows=rows.map((r,i)=>({...r,departureIndex:departures[i]}));}
 return {week,players,revision:4,trainToday:week,departuresSupported:true,vipSupported:true,rotationStart:'2026-12-07',published:{mode:'win',rows},draft:{mode:'win',rows},history:[]};
}});
window.dispatchEvent(new CustomEvent('nova-trains-open'));
});
const tap=label=>page.getByRole('button',{name:label,exact:true}).click({timeout:3000});
const cdp=await page.context().newCDPSession(page);
const touch=async(type,box)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:box?[{x:box.x+box.width/2,y:box.y+box.height/2}]:[]});
for(const width of [320,375,430]){
 await page.setViewportSize({width,height:width===320?640:760});
 await tap('Edit departure times');
 const slots=page.locator('.td-grid button');
 assert.equal(await slots.count(),14);
 assert(await page.locator('.td-board').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
 assert(await page.locator('.td-board').evaluate(n=>n.scrollHeight<=n.clientHeight+1));
 await slots.nth(0).tap();assert.match(await slots.nth(5).innerText(),/01:00/);
 const first=await slots.nth(0).boundingBox(),second=await slots.nth(5).boundingBox();
 await touch('touchStart',first);await touch('touchMove',second);
 await page.locator('.td-target').waitFor({timeout:1500});
 await touch('touchCancel');
 assert.match(await slots.nth(0).innerText(),/COL Geo222/);
 await touch('touchStart',first);await touch('touchMove',second);
 await page.locator('.td-target').waitFor({timeout:1500});
 if(process.env.TRAIN_PREVIEW&&width===375)await page.screenshot({path:process.env.TRAIN_PREVIEW});
 await touch('touchEnd');assert.match(await slots.nth(0).innerText(),/BoomSab/);
 await tap('Undo');assert.match(await slots.nth(0).innerText(),/COL Geo222/);
 await slots.nth(0).click();await slots.nth(6).click();assert.match(await slots.nth(6).innerText(),/COL Geo222/);
 await tap('Undo');
 if(width<430)await tap('Close');
}
await page.locator('.td-grid button').nth(0).click();await page.locator('.td-grid button').nth(5).click();
await tap('Publish changes');
const req=await page.evaluate(()=>window.saved);
assert.deepEqual(req.departures,[5,1,2,3,4,0,6,7,8,9,10,11,12,13]);
assert(!req.draft);
assert.match(await page.locator('.tl-pick').first().innerText(),/BoomSab/);
await tap('Edit train conductors');await tap('Edit departure times');
await page.locator('.td-grid button').nth(0).click();await page.locator('.td-grid button').nth(5).click();await tap('Apply to draft');
assert.match(await page.locator('.tl-pick').first().innerText(),/COL Geo222/);
assert.deepEqual(errors,[]);
console.log('Mobile board, local times, touch drag, cancel, two-tap cross-train move, empty destination, undo, publication and draft passed');
}finally{await browser.close()}
})()

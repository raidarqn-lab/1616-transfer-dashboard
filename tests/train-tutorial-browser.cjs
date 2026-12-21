const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright'),fs=require('fs'),assert=require('node:assert/strict');
(async()=>{
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
try{
for(const width of [390,1440,320]){
const mobile=width<700;
const page=await browser.newPage({serviceWorkers:'block',isMobile:mobile,hasTouch:mobile,viewport:{width,height:width===320?640:850}});
page.setDefaultTimeout(3500);
page.on('pageerror',e=>console.log(e.stack));
await page.clock.setFixedTime(new Date('2026-12-14T16:00:00Z'));
const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.route('**/*',r=>{
const u=new URL(r.request().url()),f=u.pathname.slice(1);
if(u.hostname!=='example.test')return r.abort();
if(f==='')return r.fulfill({contentType:'text/html; charset=utf-8',body:'<!doctype html><html lang="en" data-hub-theme="'+(width===390?'dark':'light')+'"><link rel="stylesheet" href="/nova-bounty-review.css"><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/hub-theme.css"><link rel="stylesheet" href="/train-dashboard.css"><link rel="stylesheet" href="/train-cargo.css"><style>*{box-sizing:border-box}body{font-family:Arial}</style><body class="hub-page"><main data-section="trains"></main>'});
if(/^locales\/hub\/[a-zA-Z-]+\.json$/.test(f)&&fs.existsSync(f))return r.fulfill({contentType:'application/json',body:fs.readFileSync(f)});
if(!/^[a-zA-Z0-9._-]+$/.test(f)||!fs.existsSync(f))return r.abort();
return r.fulfill({contentType:f.endsWith('css')?'text/css':'text/javascript',body:fs.readFileSync(f)});
});
await page.goto('https://example.test/');
await page.evaluate(async()=>{
const m=await import('/train-dashboard.js');
const names=['COL Geo222','R i k a','Lord Voldemort7','Black Kais3r','Dookykid','BoomSab',null,'Cērbērus','MWgas','ஐଓCell ෆஐଓ','Lottikarott','Cheengchu','Glass House','CK 씨케이 斯基'];
const players=names.map((name,i)=>({key:String(i),name:name||'Unknown',rank:'R3',trainTimezone:i===4?null:i%2?'Asia/Seoul':'America/Vancouver'}));
let rows=names.map((name,i)=>({day:i>>1,slot:1+i%2,playerKey:name?String(i):'',name,reason:'Recognition '+i,status:'scheduled',vipPlayerKey:'8'}));
window.calls=[];
window.addEventListener('nova-vs-protection',()=>window.calls.push('live-rescue'));
m.setupTrains({call:async req=>{window.calls.push(req.action);
 const {week,departures}=req;
 if(req.action==='profile')return {week,mode:'win'};
 if(departures){window.saved=req;rows=rows.map((r,i)=>({...r,departureIndex:departures[i]}));}
 return {week,players,revision:4,trainToday:week,departuresSupported:true,vipSupported:true,rotationStart:'2026-12-07',published:{mode:'win',rows},draft:{mode:'win',rows},history:[]};
}});
window.dispatchEvent(new CustomEvent('nova-trains-open'));
});
const tap=label=>page.getByRole('button',{name:label,exact:true}).click({timeout:3000});
const cdp=await page.context().newCDPSession(page);
const touch=async(type,box)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:box?[{x:box.x+box.width/2,y:box.y+box.height/2}]:[]});
const live=page.locator('main'),guide=page.locator('.train-guide'),glow=guide.locator('.tg-glow');
const activate=locator=>mobile?locator.tap():locator.click();
const start=()=>activate(live.locator('.train-tour-start'));
await live.locator('.tl-ledger').waitFor();
await start();
const check=async step=>{
 await guide.locator('.tg-actions span',{hasText:new RegExp('^'+step+' / ')}).waitFor();
 await glow.waitFor();
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
 if(process.env.TRAIN_TUTORIAL_QA&&[12,20,23,31,32,33,38,40].includes(step))await page.screenshot({path:process.env.TRAIN_TUTORIAL_QA+'-'+width+'-'+(await page.locator('html').getAttribute('lang'))+'-'+step+'.png'});
 const visible=await glow.evaluate(node=>{
  const r=node.getBoundingClientRect(),s=node.closest('.tg-stage').getBoundingClientRect();
  const center=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
  return [r.top>=s.top-1&&r.bottom<=s.bottom+1&&r.x>=0&&r.right<=innerWidth+1,
    node.contains(center),getComputedStyle(node).boxShadow!=='none'];
 });
 if(!visible.every(Boolean))console.log('Failed',step,await glow.evaluate(n=>[n.closest('.tg-stage').getBoundingClientRect().toJSON(),n.getBoundingClientRect().toJSON(),n.outerHTML.slice(0,300),document.elementFromPoint(n.getBoundingClientRect().x+n.offsetWidth/2,n.getBoundingClientRect().y+n.offsetHeight/2)?.outerHTML.slice(0,160)]));
 assert.deepEqual(visible,[true,true,true],width+'px step '+step+' '+visible);
};
await check(1);
await activate(glow);
const board=page.locator('.td-board'),slots=board.locator('.td-grid button');
assert.equal(await slots.count(),14);
await activate(slots.nth(0));
assert.match(await board.locator('.tg-glow').innerText(),/Ivy/);
if(mobile){
 await touch('touchStart',await slots.nth(0).boundingBox());
 await touch('touchMove',await slots.nth(3).boundingBox());
 await touch('touchEnd');
}else await activate(slots.nth(3));
assert.match(await slots.nth(3).innerText(),/Sage/);
await activate(board.getByText('Undo',{exact:true}));
assert.match(await slots.nth(0).innerText(),/Sage/);
await activate(slots.nth(0));
await activate(slots.nth(3));
await activate(board.getByText('Continue',{exact:true}));
const total=await guide.locator('progress').evaluate(p=>p.max);
assert.equal(total,49);
const nextStep=()=>activate(guide.locator('.tg-next'));
for(let step=2;step<=total;step++){
 await check(step);
 if(step===5)await glow.selectOption({label:'Willow'});
 else if(step===8){
  await activate(glow);
  const gift=page.locator('.train-gift-dialog');
  await gift.getByLabel('Gifted conductor').selectOption({label:'Willow'});
  await activate(gift.getByText('Continue',{exact:true}));
 }else if(step===12){
  await glow.fill('21');
  await glow.press('Enter');
  await nextStep();
 }else if(step===13){
  await glow.selectOption('demo-14');
 }else if(step===14){
  await glow.fill('Willow');
  assert.equal(await guide.locator('.train-leader-grid label').count(),1);
  await nextStep();
 }else if(step===16){
  await glow.selectOption('demo-13');
 }else if(step===17){
  await glow.selectOption('conductor');
 }else if(step===20){
  await glow.selectOption('hold');
 }else if(step===23){
  await glow.fill('Private sample');
  await nextStep();
 }else if(step===28){
  await glow.fill('Sage');
  assert.equal(await guide.locator('.train-rotation-queue tr:visible').count(),2);
  await nextStep();
 }else if(step>=31&&step<=34){
  const active=step===32||step===34;
  assert.equal(await glow.getAttribute('aria-pressed'),String(active));
  assert.equal(await glow.locator('.vs-rescue-icon.is-protected').count(),Number(active));
  assert.equal(await guide.locator('.tg-verdict').getAttribute('data-penalty'),String(step!==32));
  assert.equal(await guide.locator('.tg-verdict b').innerText(),step===32?'1 / 2':'2 / 2');
  assert.match(await guide.locator('.tg-score').first().innerText(),/15,500,000/);
  assert.equal(await guide.locator('.tg-score').first().locator('span small').innerText(),'7.2M–14M');
  await activate(glow);
 }else if(step===38){
  await glow.selectOption('excused');
 }else if(step===total-1){
  await activate(glow);
  await guide.locator('.tp-detail').getByText('Robbed by',{exact:true}).waitFor();
  await activate(guide.locator('.tg-next'));
 }else if(step===total){
  await activate(glow);
  const passport=guide.locator('.train-passport');
  await passport.getByText('Ivy',{exact:true}).waitFor();
  await activate(passport.getByRole('button',{name:'Close',exact:true}));
  await activate(guide.locator('.tg-next'));
 }else await activate(glow);
}
await guide.waitFor({state:'detached'});
await tap('Edit train conductors');
const real=live.locator('[data-seat="2-2"] .tl-pick');
await activate(real);
await live.locator('.train-person-fields select').first().selectOption('3');
await start();
await activate(guide.getByText('Find tools'));
await check(10);
await activate(guide.getByText('Back',{exact:true}));
await check(9);
await activate(guide.locator('.tg-jumps').getByText('Health · Train rescue',{exact:true}));
await check(31);
await page.keyboard.press('Enter');
await check(32);
await activate(guide.getByText('Back',{exact:true}));
await check(31);
await page.keyboard.press('Escape');
await guide.waitFor({state:'detached'});
if(width===320){
 await page.evaluate(async()=>{
  document.body.insertAdjacentHTML('beforeend','<div hidden><select id="hub-language"></select><span id="hub-language-code"></span><span id="hub-language-name"></span><span id="hub-language-status"></span></div>');
  await import('/hub-i18n.js');
 });
 for(const language of ['ar','de','zh-TW']){
  const dictionary=JSON.parse(fs.readFileSync('locales/hub/'+language+'.json'));
  await page.locator('#hub-language').selectOption(language,{force:true});
  await page.waitForFunction(lang=>document.documentElement.lang===lang,language);
  await start();
  await activate(guide.locator('.tg-jumps').getByText(dictionary['Health · Train rescue'],{exact:true}));
  await check(31);
  assert.equal(await guide.locator('.tg-info h2').innerText(),dictionary['Rescue this day']);
  await activate(glow);
  await check(32);
  assert.equal(await guide.locator('.tg-verdict span').innerText(),dictionary['No rotation penalty']);
  await activate(glow);
  await check(33);
  assert.equal(await guide.locator('.tg-score').last().locator('strong small').innerText(),dictionary['Below target']);
  assert.ok(await guide.evaluate(n=>n.scrollWidth<=n.clientWidth));
  await page.keyboard.press('Escape');
  await guide.waitFor({state:'detached'});
 }
}
assert.match(await real.innerText(),/Black Kais3r/);
assert.deepEqual(await page.evaluate(()=>window.calls),['train-load','profile']);
assert.deepEqual(errors,[]);
console.log(width+'px tutorial passed');
await page.close();
}
}finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

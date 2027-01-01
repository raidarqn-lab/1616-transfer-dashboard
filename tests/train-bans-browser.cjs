// Offline scheduler regression. Use --fixture-only without a local browser.
// Optional QA_DIR writes screenshots of synthetic players in both Hub themes.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const base=path.resolve(__dirname,'..'),origin='https://trains.test';
const week='2027-01-11';
function fixture(){
 const players=Array.from({length:34},(_,i)=>({
  key:'p'+i,name:i===31?'Sage Nightfall':i===17?'Luna Grove':i===0?'Juniper Sky':'Member '+String(i).padStart(2,'0'),
  rank:'R3',leadershipRotation:false,trainTimezone:'Asia/Seoul'
 }));
 const awardBans=players.slice(0,24).map(({key},i)=>({
  playerKey:key,award:'all',reason:'vs-over',start:i<12?'2027-01-04':'2027-01-18',
  end:i<12?'2027-01-18':'2027-02-01',incidents:[{incidentOn:i<12?'2026-12-29':'2027-01-12',reason:'vs-over'}]
 }));
 awardBans.push(
  {playerKey:'p32',award:'all',start:'2026-12-28',end:week,reason:'attendance'},
  {playerKey:'p33',award:'all',start:'2027-01-18',end:'2027-02-01',active:false,reason:'no-show'});
 const rotationPenalties=[players[0],...players.slice(24,32)].map(({key},i)=>({
  id:'turn-'+i,playerKey:key,date:'2027-01-12',incidentOn:'2027-01-11',reason:'vs-under'
 }));
 const rows=Array.from({length:14},(_,i)=>({day:i>>1,slot:1+i%2,playerKey:'',status:'scheduled',reason:''}));
 return {week,players,awardBans,rotationPenalties,rotationOrder:players.map(p=>p.key),rotationStart:'2026-12-07',
  trainToday:'2027-01-13',history:[],revision:1,previousVsPlan:{mode:'win'},draft:{mode:'win',rows},published:{mode:'win',rows}};
}
async function checkFixture(data){
 const {rotationQueue}=await import('../train-rotation.mjs');
 const {trainRestrictions,selectRestrictions}=await import('../train-bans.mjs');
 const queue=rotationQueue({...data,order:data.rotationOrder,rows:data.published.rows,asOf:'2027-01-18'});
 const rows=trainRestrictions({data,week,rotationQueue:queue});
 assert.equal(rows.length,32);
 assert.equal(rows.filter(r=>r.bans.some(b=>!b.next)).length,12);
 assert.equal(rows.filter(r=>r.bans.some(b=>b.next)).length,12);
 assert.equal(rows.filter(r=>r.rotation).length,9);
 assert.equal(rows.find(r=>r.key==='p31').rotation.position,34);
 assert.equal(rows.find(r=>r.key==='p17').bans[0].end,'2027-02-01');
 assert.equal(rows.find(r=>r.key==='p0').bans[0].through,'2027-01-17');
 assert(!rows.some(r=>['p32','p33'].includes(r.key)));
 assert.equal(selectRestrictions(rows,'next','  ＬuNa ')[0].key,'p17');
 assert.equal(selectRestrictions(rows,'current','Luna').length,0);
 assert.equal(selectRestrictions(rows,'rotation','','position')[0].key,'p0');
 assert.equal(selectRestrictions(rows,'rotation','','position',true)[0].key,'p31');
 assert.equal(selectRestrictions(rows,'next','no such player').length,0);
}
async function run(browser,data,width,theme){
 const phone=width<700,key=theme+'-'+width;
 const page=await browser.newPage({viewport:{width,height:phone?844:980},isMobile:phone,hasTouch:phone,
  serviceWorkers:'block',reducedMotion:phone?'reduce':'no-preference'});
 try{
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(5000);
  await page.clock.setFixedTime(new Date('2027-01-14T16:00:00Z'));
  await page.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.origin!==origin||route.request().method()!=='GET')return route.abort();
   if(url.pathname==='/'){
    const styles=['hub-eligibility','hub-theme','nova-bounty-review','train-dashboard','train-cargo','hub-polish','train-bans'].filter(name=>fs.existsSync(path.join(base,name+'.css')));
    return route.fulfill({contentType:'text/html; charset=utf-8',body:'<!doctype html><html lang="en" data-hub-theme="'+theme+
     '"><meta name="viewport" content="width=device-width,initial-scale=1">'+styles.map(name=>'<link rel="stylesheet" href="/'+name+'.css">').join('')+
     '<style>*{box-sizing:border-box}</style><body class="hub-page"><main data-section="trains"></main></body></html>'});
   }
   const file=path.resolve(base,'.'+url.pathname);
   if(!file.startsWith(base+path.sep)||!/[.](?:m?js|css|woff2|webp|png|svg|jpg|json)$/.test(file)||!fs.existsSync(file))return route.abort();
   return route.fulfill({path:file,...(/\.m?js$/.test(file)?{contentType:'text/javascript'}:{})});
  });
  await page.goto(origin+'/');
  await page.evaluate(async data=>{
   const {setupTrains}=await import('/train-dashboard.js');
   window.reads=[];window.opened=[];
   setupTrains({call:async req=>{
    window.reads.push(req.action);
    if(req.action!=='train-load'||req.week!==data.week)throw Error('Unexpected scheduler call');
    return structuredClone(data);
   },openProfile:player=>window.opened.push(player.key)});
   window.dispatchEvent(new CustomEvent('nova-trains-open'));
  },data);
  const panel=page.locator('.train-restrictions'),search=panel.locator('input[type=search]');
  const rows=panel.locator('.tb-row[data-key]:visible'),row=id=>panel.locator('.tb-row[data-key="'+id+'"]');
  const filter=name=>panel.locator('.tb-filter[data-filter="'+name+'"]'),expand=panel.locator('.tb-expand');
  const dialog=page.locator('dialog.train-restriction');
  const click=node=>phone?node.tap():node.click();
  const shot=async name=>{
   if(process.env.QA_DIR)await page.screenshot({path:path.join(process.env.QA_DIR,'train-bans-'+key+'-'+name+'.png')});
  };
  const verify=async count=>{
   assert.equal(await rows.count(),count,key);
   assert(await panel.evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1&&el.getBoundingClientRect().left>=-1),key+' panel width');
  };
  await row('p0').waitFor();
  await verify(32);
  await panel.scrollIntoViewIfNeeded();await shot('list');
  const compact=await panel.evaluate(el=>el.offsetHeight);
  await click(expand);await verify(32);
  assert(await panel.evaluate(el=>el.offsetHeight)>compact,key+' expansion');
  await click(expand);
  await click(filter('current'));await verify(12);
  await search.fill('Luna');await verify(0);
  await click(panel.locator('.tb-reset'));await verify(32);
  assert(await search.evaluate(el=>el===document.activeElement),key+' reset focus');
  await click(filter('next'));await verify(12);
  await search.fill('lUnA');await verify(1);assert.match(await rows.innerText(),/Luna Grove/);
  const toggle=panel.locator('.tb-disclosure');
  if(phone)await click(toggle);else await toggle.press('Space');
  assert.equal(await toggle.getAttribute('aria-expanded'),'false');
  assert(!await search.isVisible());await verify(0);await shot('collapsed');
  if(phone)await click(toggle);else await toggle.press('Enter');
  assert.equal(await toggle.getAttribute('aria-expanded'),'true');
  assert.equal(await search.inputValue(),'lUnA');await verify(1);
  assert.equal(await filter('next').getAttribute('aria-pressed'),'true');
  const luna=row('p17');
  if(phone)await click(luna);else await luna.press('Enter');
  await dialog.waitFor();
  assert.match(await dialog.innerText(),/Luna Grove/);
  assert.match(await dialog.innerText(),/Feb 1, 2027/);
  assert.match(await dialog.innerText(),/Jan 12, 2027/);
  assert.match(await dialog.innerText(),/VS above the limit/);
  assert(!/Juniper Sky|Sage Nightfall/.test(await dialog.innerText()));
  await shot('detail');await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
  assert(await luna.evaluate(el=>el===document.activeElement),key+' restore focus');
  assert.equal(await search.inputValue(),'lUnA');await verify(1);
  await search.fill('nonexistent name');await verify(0);
  await search.fill('');await verify(12);
  await click(filter('rotation'));await verify(9);
  const position=panel.locator('.tb-sort[data-sort=position]');
  if(await position.isVisible()){
   await click(position);assert.equal(await rows.first().getAttribute('data-key'),'p0');
   await click(position);assert.equal(await rows.first().getAttribute('data-key'),'p31');
  }
  await click(row('p31'));await dialog.waitFor();
  assert.match(await dialog.innerText(),/Sage Nightfall/);
  assert.match(await dialog.innerText(),/VS below the minimum/);
  assert.match(await dialog.innerText(),/\b34\b/);
  await click(dialog.getByRole('button',{name:'Close',exact:true}));await dialog.waitFor({state:'detached'});
  assert(await row('p31').evaluate(el=>el===document.activeElement),key+' close focus');
  await click(filter('all'));await verify(32);
  await click(row('p0'));await dialog.waitFor();
  const details=await dialog.innerText();
  for(const part of ['Juniper Sky','VS above the limit','VS below the minimum'])assert(details.includes(part),part);
  await click(dialog.getByRole('button',{name:'Player profile',exact:true}));
  await dialog.waitFor({state:'detached'});
  assert.deepEqual(await page.evaluate(()=>window.opened),['p0']);
  assert.deepEqual(await page.evaluate(()=>window.reads),['train-load']);
  assert.deepEqual(errors,[]);
 }finally{await page.close()}
}
(async()=>{
 const data=fixture();
 await checkFixture(data);
 if(process.argv.includes('--fixture-only'))return console.log('PASS 32 members, 12 current, 12 upcoming, 9 rotation, one overlap and two exclusions.');
 const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,
  args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{
  for(const width of [1440,390])for(const theme of ['light','dark'])await run(browser,data,width,theme);
  console.log('PASS train restrictions in both themes on desktop and phone.');
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});

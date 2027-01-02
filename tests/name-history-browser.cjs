// Offline Hub shell. Every request is intercepted, including failures and deep links.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const hub='https://hub.test/alliance-hub.html',url=hub+'#name-history';
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
(async()=>{
 const {sampleRead,sampleNow}=await import('./fixtures/hub-overview.mjs');
 const players=sampleRead({action:'player-search',browse:true,page:0});
 const rows=Array.from({length:52},(_,i)=>{
  const {name:after,key}=players[i%players.length];
  const before=['Polar Sky','Lake','BeyondTheNorthernLights','Blue Hawk','Lemon','한강','Aster','Mistral'][i]||'Scout '+i;
  const observed=i===51?null:new Date(Date.parse(sampleNow)-(i+1)*15000000).toISOString();
  return {key,before,after,id:'change-'+(i+1),observed,source:i<24?'scout':'history',tag:i===1?null:i%3?'WaE':'NvSP',
   location:i%2?null:{x:123+i,y:456+i,observed:sampleNow}};
 });
 function history(b){
  const day=r=>r.observed&&new Date(Date.parse(r.observed)-7200000).toISOString().slice(0,10);
  const filtered=rows.filter(r=>(!b.query||(r.before+' '+r.after).toLowerCase().includes(b.query.toLowerCase()))&&
    (!b.tag||r.tag?.toLowerCase()===b.tag.toLowerCase())&&(!b.from||day(r)>=b.from)&&(!b.to||day(r)&&day(r)<=b.to));
  if(b.sort==='oldest')filtered.reverse();
  const offset=b.cursor==='page2'?50:0;
  return {allowed:true,server:1616,board:'server_names',asOf:sampleNow,results:filtered.slice(offset,offset+50),next:filtered.length>offset+50?'page2':null};
 }
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,
  args:['--disable-background-networking','--disable-component-update','--no-first-run','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{
 for(const [width,theme,role,alliance] of [[390,'dark','r4','NvSP'],[1440,'light','master','NvSP'],[1280,'dark','alliance_admin','NvSP'],[390,'light','r4','NvSP'],[1440,'light','r4','WaE']]){
  const mobile=width<620,allowed=alliance==='NvSP';
  const page=await browser.newPage({serviceWorkers:'block',hasTouch:mobile,viewport:{width,height:mobile?844:960},reducedMotion:mobile?'reduce':'no-preference'});
  const calls=[],errors=[];
  let mode='',active=0,peak=0;
  page.setDefaultTimeout(5000);
  await page.clock.setFixedTime(new Date(sampleNow));
  page.on('pageerror',err=>errors.push(err.message));
  await page.addInitScript(({role,theme})=>{
   sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'sample',leaderEmail:'leader@example.test',role}}));
   localStorage.setItem('nova-portal-theme',theme);
   localStorage.setItem('nova-portal-language','en');
   Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text;}}});
  },{role,theme});
  await page.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin==='https://hub.test'){
    const file=path.resolve('.'+u.pathname);
    if(!file.startsWith(process.cwd()+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.abort();
    return route.fulfill({path:file});
   }
   if(u.pathname.endsWith('nova-transparent.png'))return route.fulfill({path:path.resolve('vendor/nvsp/nova-blue.png')});
   if(u.hostname!=='dycbjythqwumyzseskfh.supabase.co')return route.abort();
   const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST'};
   if(req.method()==='OPTIONS')return route.fulfill({headers});
   if(req.method()!=='POST')return route.abort();
   const b=req.postDataJSON();calls.push(b);
   const reply=(json,status=200)=>route.fulfill({json,status,headers});
   peak=Math.max(peak,++active);await wait(b.query==='Polar'?850:80);active--;
   if(b.action==='hub-access')return reply({role,alliances:[alliance],displayName:'River Sky'});
   if(b.board==='server_names'){
    if(b.action!=='player-search'||b.operation!=='server-standings'||b.server!==1616)errors.push('Wrong history route');
    if(!allowed||mode==='deny')return reply({allowed:false});
    if(mode==='fail')return reply({error:'Unavailable'},503);
    return reply(history(b));
   }
   if(b.profileOperation==='scout-shields')return reply({allowed:true,rows:[],nowMs:Date.parse(sampleNow)});
   if(b.action==='profile'&&b.playerKey&&!b.profileOperation)return reply({key:b.playerKey,details:players.find(r=>r.key===b.playerKey),revision:1,r3Plus:false});
   return reply(sampleRead(b));
  });
  const root=page.locator('.nh-page'),nav=page.locator('[data-hub-view=name-history]');
  const entries=root.locator('.nh-entry'),reads=()=>calls.filter(b=>b.board==='server_names');
  const field=name=>root.locator('[name="'+name+'"]'),query=field('query');
  const activate=el=>mobile?el.tap():el.click();
  const button=name=>root.getByRole('button',{name,exact:true});
  const has=text=>entries.filter({hasText:text}).first().waitFor();
  const overviewLink=page.locator('[data-widget=names]').getByRole('button',{name:'View report'});
  const full=async()=>{await entries.nth(49).waitFor();assert.equal(await entries.count(),50);};
  try{
   await page.goto(url,{waitUntil:'commit'});
   if(!allowed){
    await page.waitForURL('**#overview');
    await page.locator('[data-widget=events]').waitFor();
    assert.ok(!await nav.isVisible());assert.ok(!await root.isVisible());
    assert.equal(reads().length,0);assert.deepEqual(errors,[]);continue;
   }
   const navMs=await page.locator('[data-hub-group=news]:enabled').first().evaluate(()=>performance.now());
   await full();
   console.log({width,theme,navMs,firstMs:await page.evaluate(()=>performance.now()),calls:calls.length,peak});
   assert.equal(reads().length,1);
   assert.ok(!calls.some(b=>b.board==='server_moves'));
   await page.evaluate(async()=>{await document.fonts.ready;await Promise.all(document.querySelector('.nh-page').getAnimations({subtree:true}).filter(a=>a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));});
   if(process.env.OVERVIEW_PREVIEW)await page.screenshot({path:path.join(process.env.OVERVIEW_PREVIEW,'history-'+width+'-'+theme+'.png')});
   assert.ok(await root.evaluate(el=>[el,document.documentElement,...el.querySelectorAll('.nh-entry')].every(n=>n.scrollWidth<=n.clientWidth+2)));
   assert.match(await entries.first().textContent(),/Polar Sky.*Aurora/s);
   assert.doesNotMatch(await entries.nth(1).textContent(),/undefined|null|123.*456/);
   await activate(entries.first().locator('.nh-copy'));
   assert.equal(await page.evaluate(()=>window.copied),'X:123 Y:456');
   const player=entries.nth(1).locator('.nh-player');
   if(mobile)await player.tap();else if(theme==='dark')await entries.nth(1).locator('.nh-observed').click();else await player.press('Enter');
   await page.locator('#directory-profile[open] .player-header h2').filter({hasText:'River Song'}).waitFor();
   assert.equal(calls.filter(b=>b.action==='profile'&&b.playerKey&&!b.profileOperation).at(-1).playerKey,'m1');
   await page.keyboard.press('Escape');
   await page.locator('#directory-profile[open]').waitFor({state:'hidden'});
   if(width===1440){
    mode='fail';await activate(root.locator('.nh-more'));
    await button('Retry').waitFor();assert.equal(await entries.count(),50);
    mode='';await activate(button('Retry'));
   }else await activate(root.locator('.nh-more'));
   await entries.nth(51).waitFor();
   assert.equal(await entries.count(),52);assert.equal(reads().at(-1).cursor,'page2');
   assert.match(await entries.last().textContent(),/Scout 51/);
   assert.ok(!await root.locator('.nh-more').isVisible());
   if(width===1440){
    const [download]=await Promise.all([page.waitForEvent('download'),activate(button('Export visible rows'))]);
    const csv=fs.readFileSync(await download.path(),'utf8');
    assert.match(csv,/Polar Sky/);assert.match(csv,/Scout 51/);assert.match(csv,/Date unverified/);assert.equal(csv.split('\r\n').length,53);
    await query.fill('Polar');
    await page.waitForRequest(r=>r.method()==='POST'&&r.postDataJSON().query==='Polar');
   }
   await query.fill('Lake');await activate(button('Search'));
   await entries.nth(1).waitFor({state:'hidden'});await has('Lake');
   if(width===1440)await wait(900);
   assert.equal(await entries.count(),1);assert.match(await entries.first().textContent(),/River Song/);
   assert.equal(reads().at(-1).query,'Lake');assert.ok(!reads().at(-1).cursor);
   if(width===1440){
    await activate(button('Reset'));await full();
    await field('tag').fill('NvSP');await activate(button('Search'));
    await entries.nth(18).waitFor({state:'hidden'});await entries.nth(17).waitFor();
    assert.equal(reads().at(-1).tag.toLowerCase(),'nvsp');
    await field('from').fill('2026-12-16');await entries.nth(2).waitFor({state:'hidden'});
    await field('to').fill('2026-12-16');await field('sort').selectOption('oldest');
    await entries.first().filter({hasText:'Blue Hawk'}).waitFor();
    assert.equal(reads().at(-1).sort,'oldest');assert.equal(reads().at(-1).to,'2026-12-16');
    await activate(button('Reset'));await full();
    await query.fill('Missing');await activate(button('Search'));await entries.first().waitFor({state:'hidden'});
    await root.locator('.nh-empty').waitFor();
    mode='fail';await query.fill('Lake');await activate(button('Search'));
    await button('Retry').waitFor();mode='';await activate(button('Retry'));await has('Lake');
    await activate(page.locator('[data-hub-group=news]'));await activate(page.locator('[data-hub-view=overview]'));await activate(overviewLink);
    await page.waitForURL('**#name-history');await has('Lake');
    assert.equal(await query.inputValue(),'Lake');assert.equal(await entries.count(),1);
    mode='deny';const prior=reads().length;await activate(button('Reset'));
    await page.locator('#name-history').getByText('Access denied',{exact:false}).first().waitFor();
    assert.equal(reads().length,prior+1);assert.equal(await entries.count(),0);
    assert.ok(!await button('Retry').isVisible());
    mode='';await page.reload();await full();
   }
   assert.deepEqual(errors,[]);
  }catch(e){console.error(errors,reads().slice(-2),await page.locator('body').innerText().then(s=>s.slice(0,850)));throw e;}
  finally{await page.close();}
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

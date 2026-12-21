// Fully intercepted portal with synthetic messages. Never allow pass-through network requests.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const {sampleRead}=await import('./fixtures/hub-overview.mjs');
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,
  args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{
 for(const width of [1300,390,320,375]){
  const page=await browser.newPage({viewport:{width,height:855},serviceWorkers:'block',reducedMotion:'reduce'});
  const errors=[],unexpected=[],requests=[];
  const rows=Array.from({length:26},(_,i)=>({
    text:i===0?'Please check the map before reset.\n\nWe meet at 19:00 server time. 🌙':i===1?
    'Bring your best squad to the rally. Everyone is welcome!':i===2?'Keep lines intact\n<em>visible</em> & 100%':i===3?'A'.repeat(350):'Meet at the rally point.',
    name:i%2?'Winter Sky':'Evergreen',sent:Date.UTC(2026,11,21,3,12)-i*3600000,ref:String(i+1).padStart(64,'0'),
    playerKey:i%2?'winter':'green',pinned:i===1,edited:i===2,photos:i===0?2:0,private:false,labels:[],version:1
  }));
  let denied=false,canDelete=true,reject=false;
  const deleted=new Set();
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(6500);
  await page.addInitScript(w=>{
   sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'sample',leaderEmail:'sample@example.invalid',role:'master'}}));
   localStorage.setItem('nova-portal-theme',w===390?'dark':'light');
   localStorage.setItem('nova-portal-language',w===375?'ar':'en');
   Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>{window.copied=s;}}});
  },width);
  await page.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin==='https://hub.test'){
    const file=path.resolve('.'+url.pathname);
    if(!file.startsWith(process.cwd()+path.sep)||!fs.existsSync(file))return route.abort();
    return route.fulfill({path:file});
   }
   if(['fonts.googleapis.com','fonts.gstatic.com','raidarqn-lab.github.io'].includes(url.hostname))return route.abort();
   if(url.origin!=='https://dycbjythqwumyzseskfh.supabase.co'){unexpected.push(url.hostname);return route.abort();}
   const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST'};
   if(req.method()==='OPTIONS')return route.fulfill({headers});
   if(url.pathname.startsWith('/storage/v1/object/sign/nova-player-photos/game/')){
    return route.fulfill({path:path.resolve('vendor/nvsp/nova-blue.png'),headers});
   }
   if(req.method()!=='POST')return route.abort();
   const body=req.postDataJSON();requests.push(body);
   if(url.pathname.endsWith('/player-photos')){
    return route.fulfill({headers,json:{photos:[{current:true,slot:1,url:'https://lastwar-cdn.akamaized.net/never-open',
      copy:body.playerKey==='green'?url.origin+'/storage/v1/object/sign/nova-player-photos/game/'+'a'.repeat(36)+'?token=fake':''}]}});
   }
   if(body.kind==='nvsp-announcements'){
    if(denied)return route.fulfill({headers,json:{allowed:false}});
    if(body.action==='hub-content-save'){
     assert.equal(body.staffEmail,undefined);
     if(reject||!canDelete&&body.operation==='delete')return route.fulfill({headers,json:{allowed:false}});
     for(const target of body.targets){
      const post=rows.find(r=>r.ref===target.ref);
      assert.equal(post?.version,target.version);
      if(body.operation==='private')post.private=true;
      if(body.operation==='publish')post.private=false;
      if(body.operation==='add-label')post.labels.push(body.label);
      if(body.operation==='delete')deleted.add(post.ref);
      post.version++;
     }
     return route.fulfill({headers,json:{allowed:true,saved:true,changed:body.targets.length}});
    }
    assert.equal(body.action,'hub-content-list');
    const active=rows.filter(r=>!deleted.has(r.ref));
    const summary={allowed:true,canDelete,canManage:true,labels:[...new Set(active.flatMap(p=>p.labels))],pins:active.filter(r=>r.pinned).map(r=>r.ref)};
    if(body.check)return route.fulfill({headers,json:{...summary,deleted:body.check.filter(ref=>deleted.has(ref))}});
    const all=active.filter(r=>(!body.private||r.private)&&(!body.label||r.labels.includes(body.label))&&(!body.pinned||r.pinned)&&[r.name,r.text].some(x=>x.toLowerCase().includes(body.query.toLowerCase())));
    const start=body.before?all.findIndex(r=>r.ref===body.before)+1:0;
    return route.fulfill({headers,json:{...summary,posts:all.slice(start,start+25),more:all.length>start+25}});
   }
   return route.fulfill({headers,json:sampleRead(body)||{}});
  });
  await page.goto('https://hub.test/alliance-hub.html#alliance-announcements');
  const root=page.locator('#alliance-announcements'),posts=root.locator('.aa-post'),first=posts.first();
  try{
   await first.waitFor();await first.locator('.aa-avatar img').waitFor();
   assert.equal(await posts.count(),25);
   assert.equal(await posts.nth(1).locator('img').count(),0);
   assert.equal(await root.locator('.aa-body em').count(),0);
   if(width===375){
    await page.locator('html[dir=rtl]').waitFor({state:'attached'});
    await root.getByText('إعلانات التحالف',{exact:true}).waitFor();
    assert.equal(await first.locator('.aa-name').textContent(),rows[0].name);
    assert.equal(await first.locator('.aa-body').textContent(),rows[0].text);
   }else assert.equal(await root.locator('.aa-date').first().textContent(),'Dec 21, 2026');
   assert.equal(await first.locator('time').textContent(),'01:12');
   assert.equal(await root.locator('.aa-photo').count(),1);
   assert.equal(await page.locator('[data-hub-view="alliance-announcements"]').count(),1);
   await page.evaluate(()=>document.fonts.ready);
   assert.equal(await root.evaluate(r=>r.scrollWidth<=r.clientWidth+1),true);
   assert.equal(await posts.evaluateAll(nodes=>nodes.every(p=>p.scrollWidth<=p.clientWidth+1)),true);
   const scene=()=>root.locator('.aa-feed').evaluate(el=>getComputedStyle(el,'::after').backgroundImage);
   const toggleTheme=()=>page.locator('#hub-theme-toggle').click();
   const day=/alliance-sky[.]svg/,night=/alliance-night[.]svg/;
   assert.match(await scene(),width===390?night:day);
   await toggleTheme();
   await page.waitForFunction(dark=>document.documentElement.dataset.hubTheme===(dark?'dark':'light'),width!==390);
   assert.match(await scene(),width===390?day:night);
   await toggleTheme();
   await page.waitForFunction(dark=>document.documentElement.dataset.hubTheme===(dark?'dark':'light'),width===390);
   assert.match(await scene(),width===390?night:day);
   if(process.env.NOTICE_SHOTS)await page.screenshot({path:path.join(process.env.NOTICE_SHOTS,'notices-'+width+'.png')});
   await first.locator('.aa-copy').click();assert.equal(await page.evaluate(()=>window.copied),rows[0].text);
   await root.locator('.aa-more').click();await posts.nth(25).waitFor();
   assert.equal(await posts.count(),26);
   const update=()=>page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
   const badge=root.locator('.aa-count');
   assert.equal(await badge.textContent(),'1');
   rows[1].pinned=false;
   await update();await root.locator('.aa-count',{hasText:'0'}).waitFor();
   assert.equal(await root.locator('.aa-pin:visible').count(),0);
   assert.equal(await posts.count(),26);
   rows[1].pinned=true;await update();await posts.nth(1).locator('.aa-pin').waitFor();
   assert.equal(await posts.count(),26);
   const toggle=first.locator('.aa-toggle'),dialog=root.locator('dialog'),menu=root.locator('.aa-menu');
   await toggle.click();await menu.waitFor();
   assert.equal(await menu.evaluate(m=>m.getBoundingClientRect().right<=innerWidth&&m.getBoundingClientRect().left>=0),true);
   if(process.env.NOTICE_SHOTS)await page.screenshot({path:path.join(process.env.NOTICE_SHOTS,'options-'+width+'.png')});
   await page.keyboard.press('Escape');await menu.waitFor({state:'detached'});
   await toggle.click();await menu.locator('.aa-delete').click();await dialog.waitFor();
   assert.equal(await dialog.locator('.aa-quote p').textContent(),rows[0].text);
   if(process.env.NOTICE_SHOTS)await page.screenshot({path:path.join(process.env.NOTICE_SHOTS,'confirm-'+width+'.png')});
   await dialog.locator('button').first().click();await dialog.waitFor({state:'detached'});
   assert.equal(requests.filter(r=>r.action==='hub-content-save').length,0);
   canDelete=false;await update();await page.waitForTimeout(140);
   await toggle.click();await menu.waitFor();
   assert.equal(await menu.locator('.aa-delete').count(),0);
   await page.keyboard.press('Escape');
   const select=root.locator('.aa-filters button').last(),group=root.locator('.aa-bulk');
   const selectPair=async()=>{
    await select.click();
    await posts.nth(3).locator('.aa-choose').check();await posts.nth(4).locator('.aa-choose').check();
   };
   await selectPair();assert.equal(await group.locator('.aa-delete').isVisible(),false);
   await group.locator('button').nth(0).click();await dialog.locator('.aa-apply').click();
   await root.locator('.aa-private').nth(1).waitFor();
   await selectPair();await group.locator('button').nth(2).click();
   await dialog.locator('input').fill('War plan');await dialog.locator('.aa-apply').click();
   await root.locator('.aa-chips').getByText('War plan').nth(1).waitFor();
   await root.locator('.aa-label-filter').selectOption('War plan');
   await posts.nth(2).waitFor({state:'detached'});await first.waitFor();assert.equal(await posts.count(),2);
   await root.locator('.aa-label-filter').selectOption('');await posts.nth(24).waitFor();
   canDelete=true;await update();await page.waitForTimeout(150);
   await selectPair();await group.locator('.aa-delete').click();await dialog.locator('.aa-delete').click();
   await posts.nth(23).waitFor({state:'detached'});assert.equal(deleted.size,2);
   await dialog.waitFor({state:'detached'});deleted.add(rows[6].ref);await update();await posts.nth(22).waitFor({state:'detached'});
   assert.equal(await posts.count(),22);
   await root.locator('.aa-tabs button').last().click();await posts.nth(1).waitFor({state:'detached'});await first.waitFor();
   assert.equal(await posts.count(),1);assert.equal(await root.locator('.aa-name').textContent(),'Winter Sky');
   rows[1].pinned=false;await update();await first.waitFor({state:'detached'});
   assert.equal(await root.locator('.aa-date').count(),0);
   rows[1].pinned=true;await update();await first.waitFor();
   reject=true;await toggle.click();await menu.locator('.aa-delete').click();
   await dialog.locator('.aa-delete').click();await dialog.locator('.aa-error').waitFor();
   assert.equal(await posts.count(),1);
   await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
   reject=false;await toggle.click();await menu.locator('.aa-delete').click();
   await dialog.locator('.aa-delete').click();await first.waitFor({state:'detached'});
   assert.equal(deleted.has(rows[1].ref),true);assert.equal(await badge.textContent(),'0');
   await root.locator('.aa-tabs button').first().click();await posts.nth(2).waitFor();
   await root.locator('input[type=search]').fill('<em>');await posts.nth(1).waitFor({state:'detached'});await first.waitFor();
   assert.equal(await root.locator('.aa-body').textContent(),rows[2].text);
   await page.evaluate(()=>{navigator.clipboard.writeText=async()=>{throw Error('Denied');};});
   await first.locator('.aa-copy').click();
   assert.equal(await page.evaluate(()=>getSelection().toString()),rows[2].text);
   denied=true;await root.locator('.aa-refresh').click();await root.getByText(/leadership access is required|يلزم إذن قيادة/).waitFor();
   assert.equal(await posts.count(),0);
   assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);
   console.log(width,'px, portraits, paging, copy, search, live pins, permissions, cancel, failure and deletion passed');
  }catch(error){console.error(errors,unexpected,requests.map(r=>r.action).slice(0,10));throw error;}
  finally{await page.close();}
 }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

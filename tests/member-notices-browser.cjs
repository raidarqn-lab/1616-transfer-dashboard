// Run from the project root with Playwright. All traffic is local or mocked.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true});
 try{
  for(const [width,lang,theme] of [[1300,'en','light'],[375,'en','light'],[360,'ar','dark'],[320,'de','light']]){
   const page=await browser.newPage({viewport:{width,height:850},locale:lang});
   page.setDefaultTimeout(4500);
   const errors=[],requests=[];
   page.on('pageerror',e=>errors.push(e.message));
   page.on('dialog',d=>d.accept());
   await page.addInitScript(theme=>{
    sessionStorage.setItem('nova-portal-password-session-v1', JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'fixture',leaderEmail:'leader@example.test',role:'r4'}}));
    localStorage.setItem('nova-portal-theme',theme);
   },theme);
   let posts=[{id:'week',kind:'announcement',title:'Weekly awards',status:'published',revision:5,body:'See the schedule for this week’s conductors.',payload:{priority:'important',announcementCategory:'rewards'},updatedAt:'2026-12-14T12:00:00Z'}];
   posts.push({...posts[0],id:'schedule',title:'Supply drop',body:'Check the map before reset.',payload:{announcementCategory:'events',audience:'alliance',imageUrl:'https://portal.test/event-trading-post-opens-illustrated.png'},endsAt:'2026-12-14T21:00Z'});
   posts.push({...posts[0],id:'past',title:'Over',endsAt:'2026-12-14T03:00Z'});
   let fail=true,uploads=0;
   await page.clock.setFixedTime(new Date('2026-12-14T17:00:00Z'));
   await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.hostname==='portal.test'){
     const file=path.resolve('.'+url.pathname);
     if(!file.startsWith(process.cwd()+path.sep)||!fs.existsSync(file))return route.abort();
     return route.fulfill({path:file});
    }
    if(req.method()!=='POST')return route.abort();
    if(req.headers()['content-type'].includes('multipart')){uploads++;return route.fulfill({json:{imagePath:'announcements/test.png',imageUrl:'https://portal.test/event-trading-post-opens-illustrated.png'}});}
    const body=req.postDataJSON();
    if(body.action==='hub-access')return route.fulfill({json:{displayName:'Fixture',role:'r4',alliances:['NvSP'],announcements:true}});
    if(body.action==='hub-content-list'&&!body.kind)return route.fulfill({json:posts});
    if(body.action==='hub-content-save'){
     requests.push(body);
     if(fail){fail=false;return route.fulfill({status:409,json:{error:'Retry this edit'}});}
     const item={...body,id:body.id||'test',revision:body.revision+1};
     posts=[item,...posts.filter(p=>p.id!==item.id)];
     return route.fulfill({json:item});
    }
    return route.fulfill({json:{posts:[],players:[],records:[]}});
   });
   await page.goto('https://portal.test/alliance-hub.html#announcements');
   const root=page.locator('#member-notices'),dialog=root.locator('dialog');
   await root.locator('article').first().waitFor();
   await page.locator('#nova-entry').waitFor({state:'hidden'});
   const snap=async name=>{
    if(process.env.NOTICE_SHOTS)await page.screenshot({path:path.join(process.env.NOTICE_SHOTS,name+'-'+width+'.png')});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   };
   await page.emulateMedia({reducedMotion:'reduce'});
   await snap('manage');
   const labels=await root.locator('.notice-byline span').allTextContents();
   assert.equal(labels.length,2);
   assert.equal(labels[0],labels[1]);
   if(lang==='en')assert.equal(labels[0],'NvSP Members');
   const footer=page.locator('main>footer');
   assert.equal(await footer.locator(':scope > *').count(),4);
   assert(await footer.evaluate(node=>{
    const centres=[...node.children].map(c=>{const r=c.getBoundingClientRect();return r.top+r.height/2;});
    return Math.max(...centres)-Math.min(...centres)<2;
   }));
   if(width>1000)assert(await footer.evaluate(n=>n.scrollWidth<=n.clientWidth));
   const reorder=root.locator('.notice-reorder'),order=root.locator('.notice-sort');
   await reorder.click();
   assert.equal(await order.locator('li').count(),2);
   await order.locator('[data-step="1"]').first().click();
   assert.equal(await order.locator('strong').first().textContent(),'Supply drop');
   await snap('order');
   await order.locator('button:not(.primary)').last().click();
   assert.equal(requests.length,0);
   assert.equal(await root.locator('[data-view=expired] span').textContent(),'1');
   await root.locator('[data-view=expired]').click();
   await root.locator('[data-action=edit]').click();
   await dialog.locator('[value=published]').click();
   assert.equal(requests.length,0);
   await dialog.locator('[data-cancel]').click();
   await root.locator('#announcement-new').click();
   assert.equal(await dialog.locator('[name=audience]').count(),0);
   if(lang==='en')assert.match(await dialog.locator('.notice-preview .notice-meta').textContent(),/NvSP Members/);
   await dialog.locator('[name=title]').fill('Train schedule for Sunday');
   await dialog.locator('[name=body]').fill('Check the conductor list before reset.\nIf you’re away, update your availability in Player Details.');
   await dialog.locator('label[data-topic=trains]').click();
   assert(await dialog.locator('[name=category][value=trains]').isChecked());
   assert.equal(await dialog.getAttribute('data-topic'),'trains');
   assert.equal(await dialog.locator('.notice-category svg').count(),1);
   await dialog.locator('[name=priority]').selectOption('urgent');
   assert.equal(await dialog.locator('h3').textContent(),'Train schedule for Sunday');
   await dialog.locator('[name=expiryMode]').selectOption('custom');
   await dialog.locator('[name=expiryDay]').fill('2026-12-20');
   await dialog.locator('[name=expiryTime]').fill('19:00');
   assert.match(await dialog.locator('[data-preview-time]').textContent(),/19:00|١٩:٠٠/);
   await snap('compose');
   assert(await dialog.evaluate(n=>n.scrollWidth===n.clientWidth));

   await dialog.locator('input[type=file]').setInputFiles({name:'test.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')});
   const warning=dialog.locator('[data-image-info].error');
   await warning.waitFor();
   assert.match(await warning.textContent(),/1 × 1 px/);
   await dialog.locator('[value=draft]').click();
   assert.equal(uploads,0);assert.equal(requests.length,0);
   const input=dialog.locator('input[type=file]');
   await input.setInputFiles({name:'huge.png',mimeType:'image/png',buffer:Buffer.alloc(5242881)});
   await warning.waitFor();
   assert.equal(uploads,0);
   const picture=await page.evaluate(()=>{
    const c=document.createElement('canvas');c.width=1600;c.height=900;
    const context=c.getContext('2d');context.fillStyle='teal';context.fillRect(0,0,c.width,c.height);
    context.font='bold 88px sans-serif';context.fillStyle='white';context.fillText('Sunday Express',100,430);
    context.font='52px sans-serif';context.fillText('NvSP  /  19:00',100,530);
    return c.toDataURL().split(',')[1];
   });
   await input.setInputFiles({name:'hero.png',mimeType:'image/png',buffer:Buffer.from(picture,'base64')});
   await dialog.locator('.notice-preview img').waitFor();
   await snap('artwork');
   await dialog.locator('[value=draft]').click();
   await dialog.locator('[data-result]').filter({hasText:'Retry this edit'}).waitFor();
   assert.equal(await dialog.locator('[name=title]').inputValue(),'Train schedule for Sunday');
   await dialog.locator('[value=draft]').click();
   await root.locator('.notice-chip.draft').waitFor();
   assert.equal(requests.at(-1).payload.imagePath,'announcements/test.png');
   assert.equal(requests.at(-1).payload.priority,'urgent');
   assert.equal(requests.at(-1).payload.audience,'all');
   assert.equal(requests.at(-1).payload.announcementCategory,'trains');
   assert.equal(requests.at(-1).status,'draft');
   assert.equal(requests.at(-1).endsAt,'2026-12-20T21:00:00.000Z');
   assert.equal(uploads,1);
   const action=n=>root.locator('.notice-item').first().locator('button').nth(n).click();
   await action(0);
   assert.equal(await dialog.locator('[name=expiryTime]').inputValue(),'19:00');
   await dialog.locator('[name=expiryMode]').selectOption('never');
   await input.setInputFiles({name:'bad.png',mimeType:'image/png',buffer:Buffer.from('invalid')});
   await warning.waitFor();
   await dialog.locator('[data-remove]').click();
   assert(await dialog.locator('[data-remove]').isVisible());
   await dialog.locator('[data-remove]').click();
   await dialog.locator('[value=published]').click();
   await root.locator('[data-view=published][aria-pressed=true]').waitFor();
   assert.equal(requests.at(-1).payload.imagePath,'');
   assert.equal(requests.at(-1).revision,1);
   await root.locator('.notice-filter').selectOption('trains');
   assert.equal(await root.locator('.notice-item').count(),1);
   await root.locator('.notice-filter').selectOption('');
   assert.equal(requests.at(-1).endsAt,'');
   assert.ok(!requests.at(-1).payload.announcementExpiresAt);
   await root.locator('[type=search]').fill('Sunday');
   await action(1);
   await root.locator('.notice-empty').waitFor();
   await root.locator('[data-view=archived]').click();
   await action(0);
   await root.locator('.notice-chip.draft').waitFor();
   assert.equal(requests.at(-1).status,'draft');
   await root.locator('[data-action=delete]').click();
   await root.locator('.notice-empty').waitFor();
   await root.locator('[data-view=trash]').click();
   assert.equal(await root.locator('.notice-item').count(),1);
   assert.ok(requests.at(-1).payload.announcementDeletedAt);
   await root.locator('[data-action=restore]').click();
   await root.locator('.notice-chip.draft').waitFor();
   await reorder.click();
   if(width>800)await order.locator('li').last().dragTo(order.locator('li').first());
   else await order.locator('[data-step="-1"]').last().click();
   await order.locator('button.primary').click();
   await order.waitFor({state:'detached'});
   await root.locator('[data-view=published][aria-pressed=true]').waitFor();
   assert.equal(await root.locator('.notice-info h2').first().textContent(),'Supply drop');
   assert.equal(requests.at(-2).payload.announcementOrder,1);
   assert.equal(requests.at(-1).payload.announcementOrder,2);
   await root.locator('[data-refresh]').click();
   await reorder.click();
   assert.equal(await order.locator('strong').first().textContent(),'Supply drop');
   await page.keyboard.press('Escape');
   assert.deepEqual(errors,[]);
   console.log('Passed',width,lang,theme);
   await page.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

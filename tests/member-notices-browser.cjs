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
   let posts=[{id:'week',kind:'announcement',title:'Weekly awards',status:'published',revision:5,body:'See the schedule for this week’s conductors.',payload:{priority:'important'},updatedAt:'2026-12-14T12:00:00Z'}];
   let fail=true;
   await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.hostname==='portal.test'){
     const file=path.resolve('.'+url.pathname);
     if(!file.startsWith(process.cwd()+path.sep)||!fs.existsSync(file))return route.abort();
     return route.fulfill({path:file});
    }
    if(req.method()!=='POST')return route.abort();
    if(req.headers()['content-type'].includes('multipart'))return route.fulfill({json:{imagePath:'announcements/test.png',imageUrl:'https://portal.test/assets/favicon.svg'}});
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
   await snap('manage');
   await root.locator('#announcement-new').click();
   await dialog.locator('[name=title]').fill('Train schedule for Sunday');
   await dialog.locator('[name=body]').fill('Check the conductor list before reset.\nIf you’re away, update your availability in Player Details.');
   await dialog.locator('[name=priority]').selectOption('urgent');
   assert.equal(await dialog.locator('h3').textContent(),'Train schedule for Sunday');
   await snap('compose');
   assert(await dialog.evaluate(n=>n.scrollWidth===n.clientWidth));
   await dialog.locator('summary').click();
   await dialog.locator('input[type=file]').setInputFiles({name:'test.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')});
   await dialog.locator('[value=draft]').click();
   await dialog.locator('[data-result]').filter({hasText:'Retry this edit'}).waitFor();
   assert.equal(await dialog.locator('[name=title]').inputValue(),'Train schedule for Sunday');
   await dialog.locator('[value=draft]').click();
   await root.locator('.notice-chip.draft').waitFor();
   assert.equal(requests.at(-1).payload.imagePath,'announcements/test.png');
   assert.equal(requests.at(-1).payload.priority,'urgent');
   assert.equal(requests.at(-1).status,'draft');
   const action=n=>root.locator('.notice-item').first().locator('button').nth(n).click();
   await action(0);
   await dialog.locator('[data-remove]').click();
   await dialog.locator('[value=published]').click();
   await root.locator('[data-view=published][aria-pressed=true]').waitFor();
   assert.equal(requests.at(-1).payload.imagePath,'');
   assert.equal(requests.at(-1).revision,1);
   await root.locator('[type=search]').fill('Sunday');
   await action(1);
   await root.locator('.notice-empty').waitFor();
   await root.locator('[data-view=archived]').click();
   await action(0);
   await root.locator('.notice-chip.draft').waitFor();
   assert.equal(requests.at(-1).status,'draft');
   assert.deepEqual(errors,[]);
   console.log('Passed',width,lang,theme);
   await page.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

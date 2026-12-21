// Offline full-shell synthetic test. Intercept all requests, including assets.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const home=path.resolve(__dirname,'..');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{
  for(const [width,lang,theme] of [[1440,'en','light'],[390,'ar','dark'],[320,'de','light'],[990,'en','dark'],
     [641,'ko','light'],[720,'es','dark'],[768,'pt','light'],[1180,'vi','dark'],
     [1280,'zh-CN','light'],[450,'zh-TW','dark'],[375,'fr','light']]){
   const page=await browser.newPage({viewport:{width,height:940},reducedMotion:'reduce',serviceWorkers:'block'});
   page.setDefaultTimeout(6000);
   const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.addInitScript(({lang,theme})=>{
    sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'fixture',leaderEmail:'fixture@example.invalid',role:'master'}}));
    localStorage.setItem('nova-portal-language',lang);localStorage.setItem('nova-portal-theme',theme);
   },{lang,theme});
   await page.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.hostname==='hub.test'){
     const file=path.resolve(home,'.'+url.pathname);
     if(!file.startsWith(home+path.sep)||!fs.existsSync(file))return route.abort();
     return route.fulfill({path:file});
    }
    if(url.pathname.endsWith('/assets/nova-transparent.png'))return route.fulfill({path:path.join(home,'assets/sign-in/nova.webp')});
    const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST'};
    if(req.method()==='OPTIONS')return route.fulfill({headers});
    if(req.method()!=='POST')return route.abort();
    const json=data=>route.fulfill({json:data,headers});
    const body=req.postDataJSON();
    if(body.action==='hub-access')return json({displayName:'Fixture',role:'master',accountsManage:true,alliances:['NvSP']});
    return json([]);
   });
   await page.goto('https://hub.test/alliance-hub.html#seasonal');
   const root=page.locator('[data-section=seasonal]');
   await root.locator('input').waitFor();
   await page.waitForFunction(lang=>document.documentElement.lang===lang,lang);
   assert.equal(await root.locator('.winterArt').getAttribute('src'),'./christmas-flight.webp');
   await root.locator('.sleighTitle img').evaluate(img=>img.decode());
   await root.locator('.winterArt').evaluate(img=>img.decode());
   await page.evaluate(()=>document.fonts.ready);
   assert.equal(await root.locator('tbody tr').count(),4);
   await root.locator('input').fill('12,345');
   assert.deepEqual(await root.locator('output b').allTextContents(),['4','24']);
   assert.equal(await root.locator('td.sleighSelected').count(),4);
   assert.equal(await root.evaluate(n=>{
    const a=n.querySelector('.winterArt').getBoundingClientRect(),b=n.querySelector('.sleighHero>div').getBoundingClientRect();
    return b.right<=a.left||b.bottom<=a.top;
   }),true,'title and art overlap at '+width);
   if(process.argv[2])await page.screenshot({path:path.resolve(process.argv[2],'hub-'+width+'.png'),fullPage:true});
   assert.equal(await root.evaluate(n=>n.scrollWidth<=n.clientWidth+1),true,'overflow at '+width);
   assert.equal(await page.locator('[data-hub-view=seasonal]').getAttribute('aria-current'),'page');
   if(lang!=='en')assert.doesNotMatch(await root.innerText(),/Christmas Celebration|Sleigh ranking|Deluxe Choice Chest/);
   await root.locator('input').fill('2,000');
   assert.deepEqual(await root.locator('output b').allTextContents(),['2','0']);
   await root.locator('input').fill('-1');
   assert.equal(await root.locator('output').isHidden(),true);
   assert.equal(await root.locator('td.sleighSelected').count(),0);
   assert.equal(await root.locator('input').getAttribute('aria-invalid'),'true');
   assert.deepEqual(errors,[]);
   await page.close();
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

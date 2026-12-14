const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright'),fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true});
 try{
 for(const width of [320,1440]){
  const page=await browser.newPage({viewport:{width,height:800}});
  page.setDefaultTimeout(3500);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
   const u=new URL(route.request().url()),file=u.pathname.slice(1);
   if(u.hostname!=='example.test')return route.abort();
   if(!file)return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="en" data-hub-theme="dark"><link rel="stylesheet" href="/hub-theme.css"><link rel="stylesheet" href="/alliance-player-profile.css"><body class="hub-page"><main id="directory-profile" class="player-profile-dialog"><section class="player-body"><div></div></section></main>'});
   if(!['hub-theme.css','alliance-player-profile.css','player-discord.mjs'].includes(file))return route.abort();
   return route.fulfill({contentType:file.endsWith('css')?'text/css':'text/javascript',body:fs.readFileSync(file)});
  });
  await page.goto('https://example.test/');
  await page.evaluate(async()=>{
   const {showPlayerDiscord}=await import('/player-discord.mjs');
   window.calls=[];
   await showPlayerDiscord(document.querySelector('.player-body>div'),'key',async(k,data)=>{
    window.calls.push([k,data]);
    if(data.discordAction==='disable')throw Object.assign(Error(),{code:'record_changed'});
    return {discordProfile:{username:'long.username_example_for_test_1',version:'v',verified:true,configured:true,requested:data.discordAction==='enable',total:1,recent:[{sentAt:'2026-12-14T08:00:00Z',posted:'123456789123456789'}]}};
   });
  });
  const toggle=page.getByRole('switch');
  assert.equal(await toggle.getAttribute('aria-checked'),'false');
  assert.equal(await page.locator('a').getAttribute('href'),'https://discord.com/channels/1459979477693239328/1581894205918285894/123456789123456789');
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-checked'),'true');
  await toggle.click();
  assert(await toggle.isDisabled());
  assert.match(await page.getByRole('status').innerText(),/Reload/);
  await page.getByText('Reload',{exact:true}).click();
  assert.deepEqual(await page.evaluate(()=>window.calls.map(x=>x[1].discordAction)),['read','enable','disable','read']);
  assert.deepEqual(errors,[]);
  console.log(width+'px leadership switch and activity passed');
  await page.close();
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

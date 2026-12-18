// Public practice must work without a session or any data service.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
 try{
  const page=await browser.newPage({viewport:{width:1220,height:870},reducedMotion:'reduce'});
  const at=s=>page.locator(s),errors=[],base='https://portal.test/member-reply-training.html';
  page.setDefaultTimeout(5000);
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>window.copied=text}}));
  await page.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url()),file=path.resolve('.'+url.pathname);
   if(req.method()!=='GET'||url.origin!=='https://portal.test'||!file.startsWith(process.cwd()+path.sep)||!fs.existsSync(file)||['xhr','fetch'].includes(req.resourceType())){
    errors.push(req.method()+' '+url.href);return route.abort();
   }
   return route.fulfill({path:file});
  });
  const shot=async (name,element=page)=>{
   if(process.env.REPLY_SAMPLE)await element.screenshot({path:process.env.REPLY_SAMPLE+'-'+name+'.png',...(element===page?{fullPage:true}:{})});
  };
  await page.goto(base+'#trains');
  await at('[data-mode=trains][aria-pressed=true]').waitFor();
  await at('#share').click();
  assert.equal(await page.evaluate(()=>window.copied),base+'#trains');
  for(const theme of ['light','dark']){
   if(theme==='dark')await at('#hub-theme-toggle').click();
   await page.reload();
   await at('html[data-hub-theme='+theme+']').waitFor();
   for(const width of [1220,375]){
    await page.setViewportSize({width,height:845});
    for(const topic of ['canyon','desert','trains','vs']){
     await at('[data-mode='+topic+']').click();
     await at('#case[data-topic='+topic+']').waitFor();
     await page.evaluate(()=>document.fonts.ready);
     assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
     if(topic==='canyon')await shot(theme+'-'+width);
     await at('#sample').click();
     await at('.mr-preview article:nth-child(2)').waitFor();
     assert.equal(await at('.mr-fields select').first().inputValue(),topic);
     assert(await at('dialog').evaluate(d=>d.scrollWidth<=d.clientWidth+1));
     const msg=await at('article p').last().textContent();
     assert(msg.length<500);
     assert.match(msg,topic==='canyon'?/B sub/:topic==='desert'?/ran out/:/17,000,000/);
     if(topic==='canyon')await shot('sample-'+theme+'-'+width,at('dialog'));
     await page.keyboard.press('Escape');
    }
   }
  }
  await at('[data-mode=canyon]').click();
  await at('#case[data-topic=canyon]').waitFor();
  await at('#practice').click();
  await at('dialog input').fill('Mir');
  await at('.mr-players button').click();
  await at('.mr-preview p').first().waitFor();
  assert.match(await at('.mr-help').textContent(),/Choose No-show suspension/);
  await at('.mr-body select').last().selectOption('1');
  assert.match(await at('.mr-preview p').last().textContent(),/suspension/);
  const dl=page.waitForEvent('download');
  await at('.mr-save').click();
  assert((await dl).suggestedFilename().endsWith('.png'));
  assert.deepEqual(errors,[]);
  console.log('PASS anonymous practice, no API calls, all four examples, mobile, light/dark persistence, topic link, coaching, bilingual PNG');
 }finally{await browser.close();}
})();

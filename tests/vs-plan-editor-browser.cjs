const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),assert=require('node:assert/strict');
const styles=[...fs.readFileSync('alliance-hub.html','utf8').matchAll(/<link rel="stylesheet"[^>]*href="\.\/([\w-]+\.css)/g)].filter(m=>!m[0].includes('data-hub-style')||m[0].includes('records')).map(m=>m[1]);
if(!styles.includes('vs-plan-editor.css'))styles.push('vs-plan-editor.css');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{
  const page=await browser.newPage({serviceWorkers:'block'});
  page.setDefaultTimeout(4000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
   const url=new URL(route.request().url()),file=url.pathname.slice(1);
   if(url.origin!=='https://example.test')return route.abort();
   if(!file)return route.fulfill({contentType:'text/html; charset=utf-8',body:`<!doctype html>
    <html lang="en" data-hub-theme="light">${styles.map(s=>'<link rel="stylesheet" href="'+s+'">').join('')}
    <body class="hub-page"><select id="hub-language"></select><span id="hub-language-status"></span>
    <span id="hub-language-code"></span><span id="hub-language-name"></span><main class="score-workspace"></main>`});
   if(!/^(locales\/hub\/)?[\w.-]+\.(?:m?js|json|css)$/.test(file)||!fs.existsSync(file))return route.abort();
   return route.fulfill({contentType:file.endsWith('.css')?'text/css':file.endsWith('.json')?'application/json':'text/javascript',body:fs.readFileSync(file)});
  });
  await page.goto('https://example.test/');
  await page.evaluate(async()=>{
   await import('/hub-i18n.js');
   const {openVsPlanEditor}=await import('/vs-plan-editor.mjs');
   window.show=mode=>openVsPlanEditor({week:'2026-12-21',today:'2026-12-25',strategy:{mode,note:'Personal note'},
    players:Array.from({length:83},(_,i)=>({daily:{vs:{days:Object.fromEntries(Array.from({length:6},(_,d)=>['2026-12-'+(21+d),5500000+i*113000+d*210000]))}}})),
    onSave:async changes=>{if(!window.attempted){window.attempted=true;throw Error('Conflict');}window.saved=changes;}
   });
  });
  const dlg=page.locator('#vs-plan-editor');
  for(const [width,lang,theme] of [[1180,'en','dark'],[1180,'en','light'],[390,'en','light'],[390,'en','dark'],[320,'de'],[390,'ar'],[820,'fr']]){
   await page.setViewportSize({width,height:850});
   await page.evaluate(async ({lang,theme})=>{
    document.documentElement.dataset.hubTheme=theme||(innerWidth<400?'dark':'light');
    await window.NovaHubI18n.setLanguage(lang);
    window.show('hold');
   },{lang,theme});
   await dlg.waitFor();
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   if(process.env.VS_OUT&&theme)await dlg.screenshot({path:process.env.VS_OUT+'/editor-'+width+'-'+theme+'.png'});
   if(process.env.VS_SCREENSHOTS)console.log('SCREEN '+(await dlg.screenshot({type:'jpeg',quality:84})).toString('base64'));
   assert(await dlg.evaluate(d=>[d,d.querySelector('.vpe-body'),d.querySelector('.vpe-grid')].every(n=>n.scrollWidth<=n.clientWidth+1)),lang+' layout');
   await page.keyboard.press('Escape'); await dlg.waitFor({state:'detached'});
  }
  await page.evaluate(async()=>{await window.NovaHubI18n.setLanguage('en');window.show('unset');});
  const click=name=>dlg.getByRole('button',{name,exact:true}).click();
  await click('Save week');
  const inputs=dlg.locator('input');
  assert.equal(await inputs.count(),12);
  assert.equal(await dlg.locator('.vpe-total').textContent(),'43.2M');
  await inputs.nth(0).fill('9,2');
  await inputs.nth(1).fill('8');
  await click('Review changes');
  assert(await dlg.locator('[role=alert]').isVisible());
  await inputs.nth(1).fill('');
  const switches=dlg.getByRole('switch');
  await switches.first().press('Space');
  assert(await inputs.nth(1).isDisabled());
  const enabled=()=>switches.evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-checked')==='true'));
  await click('Win (conserve)');
  assert.deepEqual(await enabled(),[true,true,true,true,false,false]);
  assert.equal(await inputs.nth(7).inputValue(),'30');
  await switches.nth(4).click();
  await inputs.nth(9).fill('22');
  await click('Win (push)');
  assert.deepEqual(await enabled(),Array(6).fill(false));
  await switches.nth(1).click();
  assert.equal(await inputs.nth(0).inputValue(),'7.2');
  await inputs.nth(3).fill('20');
  await click('Save week');
  assert.equal(await dlg.locator('.vpe-total').textContent(),'45.2M');
  await click('Table');
  assert.equal(await dlg.locator('.vpe-bar:visible').count(),0);
  const [download]=await Promise.all([page.waitForEvent('download'),click('Download CSV')]);
  const csv=fs.readFileSync(await download.path(),'utf8');
  assert.match(csv,/hold,2026-12-21,9200000,,83,/);
  assert.doesNotMatch(csv,/Personal/);
  await click('Review changes');
  assert.match((await dlg.locator('.vpe-other').allInnerTexts()).join(' '),/20M/);
  await click('Confirm & save');
  await dlg.locator('[role=alert]').waitFor();
  await click('Confirm & save');
  await dlg.waitFor({state:'detached'});
  const changes=await page.evaluate(()=>window.saved);
  assert.deepEqual(changes.limits.hold[0],{min:9200000,max:null});
  assert.deepEqual(changes.limits.win[1],{min:7200000,max:20000000});
  assert.equal(changes.limits.conserve[4].max,22000000);
  assert.equal(changes.note,'Personal note');
  assert.equal(changes.mode,'hold');
  assert.deepEqual(errors,[]);
  console.log('Passed mobile, desktop, RTL, strategy switches, CSV, validation, conflict and save.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

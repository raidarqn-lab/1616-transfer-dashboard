const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
 try{
 for(const width of [1440,360])for(const theme of ['light','dark']){
  const page=await browser.newPage({viewport:{width,height:800},hasTouch:width<400,serviceWorkers:'block'});
  page.setDefaultTimeout(4500);
  await page.route('**/*',route=>{
   const url=new URL(route.request().url()),file=path.resolve('.'+url.pathname);
   if(url.hostname==='hub.test'&&file.startsWith(process.cwd()+path.sep)&&fs.existsSync(file))return route.fulfill({path:file});
   return route.fulfill({headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST'},json:{displayName:'Fixture',role:'r4',alliances:['NvSP'],players:[],totalCount:0}});
  });
  await page.addInitScript(theme=>{
   localStorage.setItem('nova-portal-theme',theme);
   sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'fixture',leaderEmail:'leader@example.test',role:'r4'}}));
  },theme);
  await page.clock.setFixedTime(new Date('2026-12-23T16:30:00Z'));
  await page.goto('https://hub.test/alliance-hub.html#records');
  const trigger=page.locator('.hub-times'),panel=page.locator('#regional-times');
  if(width<400)await trigger.tap();else await trigger.click();
  await panel.waitFor();
  assert.deepEqual(await panel.locator('time').allTextContents(),['23:30:00','01:30:00','10:30:00','17:30:00']);
  assert.deepEqual(await panel.locator("small").allTextContents(),["Wed, Dec 23","Thu, Dec 24","Wed, Dec 23","Wed, Dec 23"]);
  await page.screenshot({path:(process.env.SHOTS||'/tmp')+'/regions-'+width+theme+'.png',clip:{x:width>400?500:0,y:0,width:width>400?780:width,height:390}});
  await page.keyboard.press('Escape');
  await panel.waitFor({state:'hidden'});
  await page.clock.setFixedTime(new Date('2026-07-01T16:30:00Z'));
  await trigger.press('Enter');
  await panel.waitFor();
  assert.deepEqual(await panel.locator('time').allTextContents(),['23:30:00','01:30:00','11:30:00','18:30:00']);
  await page.mouse.click(5,500);
  await panel.waitFor({state:'hidden'});
  await page.close();
 }
 }finally{await browser.close()}
})();

// A fake roster, blocked history reads and no external requests.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{
  const page=await browser.newPage({serviceWorkers:'block'});
  page.setDefaultTimeout(6000);
  const rows=Array.from({length:100},(_,i)=>({key:'p'+i,name:'Test '+i,alliance:'NvSP',server:'1616',totalCount:100}));
  const gate=Promise.withResolvers(),calls=[],errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'fixture',leaderEmail:'leader@example.test',role:'r4'}})));
  await page.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin==='https://hub.test'){
    const file=path.resolve('.'+url.pathname);
    if(!file.startsWith(process.cwd()+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.abort();
    return route.fulfill({path:file});
   }
   const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST'};
   if(req.method()==='OPTIONS')return route.fulfill({headers});
   if(req.method()!=='POST')return route.abort();
   const b=req.postDataJSON(),json=data=>route.fulfill({headers,json:data});
   if(b.action==='hub-access')return json({role:'r4',displayName:'Fixture',alliances:['NvSP']});
   if(b.action==='hub-squad-history'){
    calls.push(b.playerKey);await gate.promise;
    return json({history:[],current:null,scoutStats:{powerHistory:[],kills:[]}});
   }
   if(b.action==='player-search')return json(b.rosterBatch?rows:[]);
   if(b.kind==='r3-plus')return json({kind:'r3-plus',players:[]});
   if(b.kind==='r4-announcements')return json({posts:[]});
   return json([]);
  });
  const visit=view=>page.evaluate(view=>document.querySelector('[data-hub-view="'+view+'"]').click(),view);
  const done=view=>page.locator('[data-section="'+view+'"]:not([hidden]):not([aria-busy]) .growth-results tbody tr').last().waitFor();
  await page.goto('https://hub.test/alliance-hub.html#squads');
  await page.waitForFunction(()=>document.querySelector('.growth-player'));
  await page.waitForTimeout(200);
  assert.equal(calls.length,4);
  await visit('home');await page.locator('.leadership-home').waitFor();
  gate.resolve();await page.waitForTimeout(300);
  assert.equal(calls.length,4,'hidden page started more reads');
  for(const mode of ['kills','squads','total-power']){
   await visit(mode);await done(mode);
   assert.equal(calls.length,100);
   assert.equal(new Set(calls).size,100);
  }
  const panel=page.locator('[data-section="total-power"]');
  await panel.locator('input').fill('Test 88');await visit('total-power');
  assert.equal(await panel.locator('tbody tr').count(),1);
  await panel.locator('.growth-header button').click();await done('total-power');
  assert.equal(calls.length,200,'manual refresh must read fresh data');
  assert.deepEqual(errors,[]);
  console.log('100 members / 3 views: 100 history requests, 4 pending at navigation, no hidden queue, refresh passed');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

// Full VS page, using fictional scores and a deliberately delayed opponent.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1366,height:920},reducedMotion:'reduce'});
  page.setDefaultTimeout(6000);
  await page.clock.setFixedTime(new Date('2026-12-17T19:00:00Z'));
  const errors=[],opponent=Promise.withResolvers(),week='2026-12-14';
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'fixture',leaderEmail:'leader@example.test',role:'r4'}})));
  await page.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.hostname==='hub.test'){
    const file=path.resolve('.'+url.pathname);
    if(!file.startsWith(process.cwd()+path.sep)||!fs.existsSync(file))return route.abort();
    return route.fulfill({path:file});
   }
   if(req.method()==='OPTIONS')return route.fulfill({headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST'}});
   if(req.method()!=='POST')return route.abort();
   const json=data=>route.fulfill({json:data,headers:{'Access-Control-Allow-Origin':'*'}});
   const body=req.postDataJSON();
   if(body.action==='hub-access')return json({displayName:'Fixture',role:'r4',alliances:['NvSP']});
   if(body.profileOperation==='week-get')return json({mode:'hold',note:'Leadership note '+ 'LongWord'.repeat(18)});
   if(body.kind==='vs-opponents'){
    await opponent.promise;
    return json({opponent:{tag:'Rival',server:1617},members:[]});
   }
   if(body.kind==='vs-membership')return json({today:'2026-12-22',notes:[]});
   if(body.action==='player-search'&&body.duelView&&body.week===week){
    const sample=(name,alliance,start,end,points)=>({name,key:name,server:'1616',totalCount:4,
     alliance,scoreService:[{start,end}],daily:{vs:{week,days:{[week]:points}}}});
    return json([sample('Starter','NvSP',null,null,0),sample('Late','NvSP','2026-12-16',null,0),
     sample('Former','BaDa',null,week,0),sample('Scorer','BaDa',null,week,250)]);
   }
   return json([]);
  });
  await page.goto('https://hub.test/alliance-hub.html#vs',{waitUntil:'domcontentloaded'});
  const stage=page.locator('.vs-rivalry-stage');
  await stage.getByText(/Hold weeks\./).waitFor();
  async function checkLayout(){
   const boxes=await stage.evaluate(root=>{
    const rect=e=>{const {top,bottom,left,right}=e.getBoundingClientRect();return {top,bottom,left,right,clipped:e.scrollWidth>e.clientWidth+1};};
    return {banner:rect(root),actions:rect(root.querySelector('.strategy-actions')),rules:[...root.querySelectorAll('.duel-strategy>p')].map(rect)};
   });
   assert.equal(boxes.rules.length,3);
   let bottom=boxes.actions.bottom;
   for(const rule of boxes.rules){
    assert(rule.top>=bottom-1&&rule.bottom<=boxes.banner.bottom+1&&!rule.clipped,JSON.stringify(boxes));
    bottom=rule.bottom;
   }
  }
  await checkLayout();
  opponent.resolve();
  await stage.getByText('Rival',{exact:true}).waitFor();
  await page.locator('.vs-performance-grid .roster-identity-name').first().waitFor();
  const players=await page.locator('.vs-performance-grid .roster-identity-name').allTextContents();
  assert.deepEqual(players.sort(),['Scorer','Starter']);
  assert.match(await page.locator('.vs-roster-tabs').innerText(),/NvSP · 2/);
  for(const width of [1366,768,481,480,390,320]){
   await page.setViewportSize({width,height:920});
   await checkLayout();
   if(process.env.VS_SCREENSHOTS&&[1366,390].includes(width))await stage.screenshot({path:process.env.VS_SCREENSHOTS+'-'+width+'.png'});
  }
  assert.deepEqual(errors,[]);
  console.log('PASS: delayed opponent, six viewport sizes, Hold rules, notes and weekly standings');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

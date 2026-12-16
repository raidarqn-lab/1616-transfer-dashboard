// Local fixtures only. Set JOIN_ROOT when the two checkouts are not siblings.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const root=path.resolve(__dirname,'..'),join=path.resolve(process.env.JOIN_ROOT||path.join(root,'../Join1616'));
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN});
 try{
  for(const [width,lang,role] of [[1366,'en','reviewer'],[390,'ar','reviewer'],[360,'en','owner'],[390,'en','other']]){
   const page=await browser.newPage({viewport:{width,height:900}});
   page.setDefaultTimeout(4500);
   const errors=[],actions=[];
   page.on('pageerror',e=>errors.push(e.stack));
   page.on('dialog',d=>d.accept());
   const report={imageCount:2,id:12,reference:'BUG-12',revision:1,created:'2026-12-15T12:00:00Z',title:'Sample <b>private</b>',details:'Private example',area:'passport',author:'123456789012345678',notes:'',status:'review',assignee:null,published:null};
   let live=[],offline=true,buildRequests=0,imageRequests=0,denySecond=true;
   await page.addInitScript(lang=>{
    sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'fixture',leaderEmail:'fixture@example.invalid',role:'r4'}}));
    localStorage.setItem('nova-portal-language',lang);localStorage.setItem('nova-portal-theme',lang==='ar'?'dark':'light');
   },lang);
   await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(['hub.test','join.test'].includes(url.hostname)){
     const dir=url.hostname==='hub.test'?root:join;
     const file=path.resolve(dir,'.'+url.pathname);
     if(!file.startsWith(dir+path.sep)||!fs.existsSync(file))return route.abort();
     return route.fulfill({path:file});
    }
    if(url.hostname==='api.github.com'){
     buildRequests++;
     const runs=Array.from({length:22},(_,i)=>({run_number:100-i,head_sha:String(i).padStart(40,'0'),
      head_branch:'main',path:'dynamic/pages/pages-build-deployment',event:'dynamic',status:'completed',conclusion:'success',created_at:report.created}));
     return route.fulfill({json:{workflow_runs:runs},headers:{'Access-Control-Allow-Origin':'*'}});
    }
    if(req.method()==='OPTIONS')return route.fulfill({headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST'}});
    if(req.method()!=='POST')return route.abort();
    const json=(data,status=200)=>route.fulfill({status,json:data,headers:{'Access-Control-Allow-Origin':'*'}});
    if(url.pathname.endsWith('/feedback-discord/image')){
     imageRequests++;
     assert.equal(role,'reviewer');
     assert.ok(req.headers()['x-portal-token']);
     const {id,slot}=req.postDataJSON();
     assert.equal(id,report.id);
     if(slot===2&&denySecond&&req.frame().url().includes('?direct')){denySecond=false;return json({},403)}
     return route.fulfill({body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64'),headers:{'Access-Control-Allow-Origin':'*','Content-Type':'image/png'}});
    }
    if(url.pathname.endsWith('/published_feedback')){
     if(offline){offline=false;return json({},503)}
     return json(live);
    }
    const body=req.postDataJSON(),{action,kind,operation}=body;
    if(action==='hub-access')return json({displayName:'Fixture',role:'r4',accountsManage:role==='owner',alliances:['NvSP']});
    if(kind!=='development-desk')return json(action==='player-search'?[]:{posts:[],records:[],players:[]});
    actions.push(operation);
    const access={allowed:role==='reviewer',manager:role==='owner'};
    if(operation==='access'||role==='other')return json(access);
    if(operation==='portal-updates')return json({...access,notes:{100:['Example','Private <b>note</b>']}});
    if(operation==='list')return json({...access,grants:[],candidates:[{name:'Example',role:'r4',id:'12345678-1234-1234-1234-000000000001'}],reports:[report],reviewers:[],total:1});
    if(operation==='save')Object.assign(report,{notes:body.notes,status:body.status});
    if(operation==='publish'){
     report.published={summary:body.summary,status:report.status};
     live=[{...report.published,area:report.area,reference:report.reference,kind:'bug',updated:report.created}];
    }
    if(operation==='withdraw'){report.published=null;live=[]}
    report.revision++;return json({saved:true});
   });
   await page.goto('https://hub.test/portal-updates.html');
   const history=page.locator('#hub-updates');
   if(role==='reviewer'){
    await history.locator('li').first().waitFor();
    assert.equal(await history.locator('li').count(),20);
    assert.equal(await history.locator('li p').first().textContent(),'Private <b>note</b>');
    assert.ok(await history.evaluate(el=>el.scrollWidth<=el.clientWidth+2));
    await history.locator('[data-next]').first().click();
    await page.waitForFunction(()=>document.querySelectorAll('#hub-updates li').length===2);
    assert.equal(buildRequests,1);
    if(width>1000){
     await page.locator('[data-hub-view="feedback"]').click();
     await page.waitForURL('**/alliance-hub.html#feedback');
     assert.equal(await history.locator('li').count(),0);
    }
   }else{
    await page.waitForURL('**/alliance-hub.html#home');
    assert.equal(await page.locator('[data-hub-view="portal-updates"]').isVisible(),false);
    assert.equal(buildRequests,0);
    assert.deepEqual(actions,['access']);
    actions.length=0;
   }
   await page.goto('https://hub.test/alliance-hub.html?direct#feedback');
   const desk=page.locator('.feedback-desk');
   const group=page.locator('[data-hub-group="developer"]');
   if(role==='other'){
    await page.waitForURL('**/alliance-hub.html?direct#home');
    assert.equal(await group.isVisible(),false);
    assert.equal(await desk.count(),0);
    assert.deepEqual(actions,['access']);
    assert.deepEqual(errors,[]);console.log('No menu, no desk and no list request for unauthorized deep link');
    await page.close();continue;
   }
   await desk.waitFor();
   assert.ok(await group.evaluate(btn=>!btn.closest('.hub-nav-group').hidden));
   await page.waitForFunction(()=>document.querySelector('.fd-message')?.textContent!=='Loading…'&&document.querySelector('.feedback-desk fieldset:not(:disabled)'));
   if(role==='reviewer'){
    await desk.locator('.fd-entry').waitFor();
    await desk.locator('.fd-image img').first().waitFor();
    const second=desk.locator('.fd-image').nth(1);
    await second.locator('span').first().waitFor();
    if(!await second.locator('img').count())await second.click();
    await desk.locator('.fd-image img').nth(1).waitFor();
    await desk.locator('.fd-image').first().click();
    await desk.locator('dialog[open] img').waitFor();
    await page.keyboard.press('Escape');
    assert.equal(await desk.locator('dialog[open]').count(),0);
    assert.equal(await desk.locator('h2').textContent(),report.title);
    assert.equal(await desk.locator('h2 b').count(),0);
    assert.equal(await desk.locator('summary').count(),0);
    const settings=desk.locator('article').nth(1),pub=desk.locator('article').nth(2);
    await settings.locator('select').first().selectOption('progress');
    await settings.locator('textarea').fill('internal only');
    await settings.locator('button.fd-primary').click();
    await page.waitForFunction(()=>document.querySelector('.fd-detail textarea')?.value==='internal only'&&document.querySelector('.fd-detail button.fd-primary')?.disabled);
    assert.equal(live.length,0);
    await pub.locator('textarea').fill('Example <b>plain text</b>');
    await pub.locator('button').first().click();
    await pub.locator('button').nth(1).waitFor();
    assert.equal(live[0].status,'progress');
    assert.ok(await desk.evaluate(el=>el.scrollWidth<=el.clientWidth+2));
    await page.goto('https://join.test/feedback/index.html?lang='+lang);
    const refresh=page.locator('#refresh');
    await refresh.click();await page.locator('article').waitFor();
    assert.equal(await page.locator('article p').textContent(),'Example <b>plain text</b>');
    assert.equal(await page.locator('article p b').count(),0);
    assert.ok(!/internal only|Private example|123456789012345678/.test(await page.locator('body').innerText()));
    await page.locator('#area').selectOption('art');assert.equal(await page.locator('article').count(),0);
    await page.locator('#area').selectOption('passport');assert.equal(await page.locator('article').count(),1);
    for(const code of ['en','fr','de','pt','vi','ar','ko','zh-CN','zh-TW','es']){
     await page.locator('#language').selectOption(code);
     assert.equal(await page.locator('html').getAttribute('dir'),code==='ar'?'rtl':'ltr');
     assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    }
    await page.goto('https://hub.test/alliance-hub.html#feedback');
    await pub.locator('button').nth(1).click();
    await pub.locator('button').nth(1).waitFor({state:'detached'});
    assert.equal(live.length,0);
   }else{
    await desk.locator('summary').waitFor();
    assert.equal(await desk.locator('.fd-entry').count(),0);
    assert.equal(await desk.locator('article').count(),0);
   }
   if(role!=='reviewer')assert.equal(imageRequests,0);
   assert.deepEqual(errors,[]);console.log(width,lang,role,actions.join(','));
   await page.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

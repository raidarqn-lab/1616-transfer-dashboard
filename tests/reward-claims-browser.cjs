// Offline full-shell synthetic test. Intercept all requests, including assets.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const home=path.resolve(__dirname,'..');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{
  for(const [width,lang,theme] of [[1440,'en','light'],[390,'ar','dark'],[320,'de','light'],[990,'en','dark']]){
   const page=await browser.newPage({viewport:{width,height:940},reducedMotion:'reduce',serviceWorkers:'block'});
   page.setDefaultTimeout(6000);
   const errors=[],reads=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.addInitScript(({lang,theme})=>{
    sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'fixture',leaderEmail:'fixture@example.invalid',role:'master'}}));
    localStorage.setItem('nova-portal-language',lang);localStorage.setItem('nova-portal-theme',theme);
   },{lang,theme});
   let blocked=false,empty=false,archive=false;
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
    if(body.action==='profile')return json({details:{name:'Juniper',key:'p0'},activity:[],hr:[],bounties:[]});
    if(body.kind==='nvsp-rewards'&&body.analysis){
     const roster=['Aster','Juniper','Raven','Briar','Oak','Lilac','Cedar','Fox','Moss','Lily'].map((name,i)=>({name,uid:String(8000000000000000n+BigInt(i)),key:'p'+i}));
     const lists=Array.from({length:8},(_,i)=>({ref:'ref'+i,category:body.category,observed:Math.floor(Date.now()/1000)-i*7200,
      sender:i%2?'Nightfall':'Nova',label:body.category==='party'?'Christmas Party':'Lucky Gift',
      claims:roster.slice(0,8-i%5).map(({name,uid},j)=>({uid,name,...(body.category==='party'?{time:j+10}:{})}))}));
     return json({allowed:true,category:body.category,roster,lists,more:false});
    }
    if(body.kind==='nvsp-rewards'){
     const {category}=body;reads.push(category);
     const event={category,ref:'one',observed:1797810000,sender:'<Example>',senderUid:'123456789000',label:{gift:'Lucky Gift',party:'Christmas Party',fireworks:'Fireworks Gift'}[category],
      claims:['Juniper','Aster','Jade','Raven','Snow','Tiger','Spring','Briar'].map((name,i)=>({name,uid:String(8000000000000000n+BigInt(i)),
       ...(category==='gift'?{diamonds:80+i}:{time:i<2?12:99+i})}))};
     const screens=archive?['Daybreak','Sunrise'].map((sender,i)=>({
       ref:'screen'+i,day:'2026-05-03',category,sender,shown:20,giftDiamonds:category==='gift'?2000:null,
       claims:['Robin','Finch','Hawk','Falcon'].map((name,j)=>({name,section:j>1?'lower':'opening',row:j%2+1,
          ...(category==='gift'?{diamonds:250+j,lucky:j===2}:{item:'Gold puzzle piece',quantity:1,level:30})}))
     })):[];
     return json(blocked?{allowed:false}:{allowed:true,category,profiles:{'8000000000000000':'p0'},screens,lists:empty?[]:[event,{...event,ref:'two',sender:'Nightfall',observed:1797800000}],more:false});
    }
    return json([]);
   });
   const at=s=>page.locator('.rc-app '+s);
   await page.goto('https://hub.test/alliance-hub.html#rewards');
   try{await at('.rc-detail').waitFor();}catch(e){console.log(errors,reads,await page.title());throw e;}
   assert.match(await at('.rc-detail').textContent(),/<Example>/);
   const rewardsGroup=page.locator('#hub-rewards-menu > button[data-hub-group=rewards]');
   assert.equal(await rewardsGroup.getAttribute('aria-expanded'),'true');
   assert.equal(await page.locator('[data-hub-group=performance]').getAttribute('aria-expanded'),'false');
   assert.equal(await page.locator('#hub-sub-rewards > button[data-hub-tab]').count(),3);
   assert.match(await at('.rc-detail tbody tr').first().textContent(),/#1/);
   assert.equal(await at('.rc-detail tbody tr').first().locator('td').nth(2).textContent(),'2');
   if(width===1440){
    await rewardsGroup.click();
    assert.equal(await rewardsGroup.getAttribute('aria-expanded'),'false');
    await rewardsGroup.click();
    await page.locator('#hub-sub-rewards > [data-hub-tab=gift]').click();
   }else await at('[data-category=gift]').click();
   await at('.rc-detail').waitFor();
   assert.equal(await page.locator('#hub-sub-rewards > [data-hub-tab=gift]').getAttribute('aria-current'),'page');
   assert.equal(await at('.rc-detail tbody tr').count(),8);
   await at('.rc-detail .rc-link').first().waitFor();
   await at('[data-mode=chart]').click();
   assert.equal(await at('.rc-chart meter').count(),8);
   await at('[data-mode=cards]').click();
   assert.equal(await at('.rc-card').count(),8);
   await at('[data-mode=table]').click();
   await at('.rc-tools select').first().selectOption('timed');
   assert.equal(await at('.rc-detail').count(),0);
   await at('.rc-tools select').first().selectOption('all');
   await at('.rc-tools select').last().selectOption('old');
   assert.match(await at('.rc-history button').first().textContent(),/Nightfall/);
   await at('.rc-tools select').last().selectOption('new');
   await at('.rc-history button').last().click();
   assert.match(await at('.rc-detail').textContent(),/Nightfall/);
   await at('input').fill('Juniper');
   assert.equal(await at('.rc-detail tbody tr').count(),8);
   await at('input').fill('');
   await at('.rc-totals summary').click();
   await at('.rc-bottom table').waitFor();
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await page.evaluate(async()=>{await document.fonts.ready;window.scrollTo({top:0,behavior:'instant'});});
   const sizes=await page.evaluate(()=>['.rc-title h2','.rc-design svg','.rc-search','.rc-search input'].map(s=>{const n=document.querySelector(s),c=getComputedStyle(n);return [s,n.clientWidth,n.clientHeight,c.paddingInlineStart,c.fontFamily.slice(0,14)];}));
   assert.ok(sizes[1][1]>=60&&sizes[1][2]>=35);
   assert.ok(await page.evaluate(()=>{
    const icon=document.querySelector('.rc-search svg').getBoundingClientRect();
    const input=document.querySelector('.rc-search input').getBoundingClientRect();
    return icon.right<=input.left||input.right<=icon.left;
   }));
   await at('.rc-pager button').first().click();
   assert.match(await at('.rc-detail').textContent(),/<Example>/);
   await at('.rc-pager button').last().click();
   await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
   if(process.argv[2])await page.screenshot({path:path.join(process.argv[2],'rewards-'+width+'.png')});
   if(width===1440){
    await at('.rc-detail .rc-link').first().click();
    await page.locator('#directory-profile .player-close').click();
    await at('.rc-export summary').click();
    const downloading=page.waitForEvent('download');
    await at('.rc-export button').first().click();
    const download=await downloading;
    assert.match(download.suggestedFilename(),/xlsx$/);
    await download.delete();
   }
   await at('[data-category=party]').click();
   await at('.rc-detail').waitFor();
   if(lang==='en')assert.match(await at('.rc-detail').textContent(),/Christmas Party/);
   assert.deepEqual(reads,['fireworks','gift','party']);
   await at('.rc-switch').click();
   await at('.rc-ledger table').waitFor();
   assert.equal(await at('.rc-ledger tbody tr').count(),10);
   await at('.rc-compare input').fill('Juniper');
   assert.equal(await at('.rc-ledger tbody tr').count(),1);
   assert.match(await at('.rc-spotlight').textContent(),/8 \/ 8/);
   await at('.rc-compare input').fill('');
   await at('.rc-criteria select').last().selectOption('hits');
   assert.match(await at('.rc-ledger tr button').first().textContent(),/Juniper/);
   await at('.rc-ledger tr button').first().click();
   await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
   if(process.argv[2])await page.screenshot({path:path.join(process.argv[2],'share-'+width+'.png')});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   if(width===1440){
    const exported=page.waitForEvent('download');
    await at('.rc-compare .rc-actions > button').click();
    const file=await exported;assert.match(file.suggestedFilename(),/participation.xlsx$/);await file.delete();
   }
   await at('.rc-compare .rc-tools > select').selectOption('zero');
   assert.equal(await at('.rc-ledger tbody tr').count(),2);
   await at('.rc-compare .rc-tools > select').selectOption('members');
   await at('.rc-trail button').first().click();await at('.rc-detail').waitFor();
   empty=true;await at('.rc-refresh').click();await at('.rc-results p').waitFor();
   archive=true;await at('[data-category=gift]').click();
   await at('.rc-detail tbody').waitFor();
   assert.equal(await at('[data-source=screen]').getAttribute('aria-pressed'),'true');
   assert.equal(await at('.rc-export').isVisible(),false);
   assert.equal(await at('.rc-detail .rc-count').count(),0);
   assert.equal(await at('.rc-detail tbody tr').nth(2).locator('b').first().textContent(),'1');
   assert.equal(await at('.rc-bottom tbody tr').count(),4);
   assert.equal(await at('.rc-bottom tbody tr').first().locator('td').nth(1).textContent(),'2');
   assert.equal(await at('.rc-bottom tbody tr').first().locator('.rc-history-rows bdi').count(),2);
   await at('.rc-history button').last().click();
   assert.match(await at('.rc-detail').textContent(),/Sunrise/);
   await at('input').fill('Daybreak');assert.equal(await at('.rc-history button').count(),1);
   await at('input').fill('');
   await at('[data-mode=chart]').click();assert.equal(await at('.rc-chart meter').count(),4);
   await at('[data-mode=cards]').click();assert.equal(await at('.rc-card').count(),4);
   await at('[data-mode=table]').click();
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   if(process.argv[2])await page.screenshot({path:path.join(process.argv[2],'screens-'+width+'.png')});
   await at('[data-source=scout]').click();assert.equal(await at('.rc-detail').count(),0);
   await at('[data-category=party]').click();await at('.rc-detail tbody').waitFor();
   assert.match(await at('.rc-detail').textContent(),/1 ×/);
   empty=false;await at('.rc-refresh').click();await at('.rc-detail tbody').waitFor();
   await at('[data-source=scout]').click();assert.equal(await at('.rc-detail tbody tr').count(),8);
   assert.equal(await at('.rc-export').isVisible(),true);
   await at('[data-source=screen]').click();
   blocked=true;await at('[data-category=gift]').click();
   await page.waitForFunction(()=>!document.querySelector('.rc-refresh').disabled);
   assert.equal(await at('table').count(),0);
   blocked=false;empty=true;
   await page.goto('https://hub.test/alliance-hub.html?rewardTab=gift#rewards');
   await at('.rc-detail tbody').waitFor();
   assert.equal(await at('[data-category=gift]').getAttribute('aria-pressed'),'true');
   assert.equal(await at('[data-source=screen]').getAttribute('aria-pressed'),'true');
   assert.deepEqual(errors,[]);console.log('Verified',width,lang,theme);
   await page.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

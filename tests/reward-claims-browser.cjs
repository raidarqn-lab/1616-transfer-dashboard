// Offline full-shell synthetic test. Intercept all requests, including assets.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const home=path.resolve(__dirname,'..');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{
  for(const [width,lang,theme] of [[1440,'en','light'],[390,'ar','dark'],[320,'de','light'],[990,'en','dark'],[1440,'en','dark'],[390,'en','light']]){
   const page=await browser.newPage({viewport:{width,height:940},hasTouch:width<=390,reducedMotion:'reduce',serviceWorkers:'block'});
   page.setDefaultTimeout(6000);
   const errors=[],reads=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.addInitScript(({lang,theme})=>{
    sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'fixture',leaderEmail:'fixture@example.invalid',role:'master'}}));
    localStorage.setItem('nova-portal-language',lang);localStorage.setItem('nova-portal-theme',theme);
   },{lang,theme});
   let observations=false,reviewing=false,blocked=false,empty=false,archive=false,hold,fail=false,missing=false;
   const watched={category:'fireworks',observed:Math.floor(Date.now()/1000),sender:'Host',fragments:true,
     ref:'watch1',remaining:3,capacity:5,label:'Fireworks observations',claims:[
      {uid:'8000000000000001',name:'Juniper',observerMs:152.5,observerCount:2,observerSpread:55},
      {uid:'8000000000000000',name:'Aster',observerMs:90,observerCount:1,observerSpread:0}]};
   await page.route('**/*',async route=>{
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
    if(body.action==='profile')return json({details:{name:'Aster',key:'p0'},activity:[],hr:[],bounties:[]});
    if(body.kind==='nvsp-rewards'&&body.analysis){
     if(hold){const pending=hold;hold=null;await pending;}
     if(fail)return route.fulfill({status:503,headers,json:{error:'Offline'}});
     if(blocked&&!reviewing)return json({allowed:false});
     const roster=['Aster','Juniper','Raven','Briar','Oak','Lilac','Cedar','Fox','Moss','Lily'].map((name,i)=>({name,uid:String(8000000000000000n+BigInt(i)),key:'p'+i}));
     if(reviewing){
      const {category}=body;
      if(blocked&&category==='dig')return json({allowed:false});
      const lists=Array.from({length:category==='gift'?12:category==='fireworks'?6:0},(_,i)=>({
       category,ref:'review-'+i,observed:Math.floor(Date.now()/1000)-i*60,
       sender:roster[0].name,senderUid:roster[0].uid,label:category==='gift'?'Lucky Gift':'Fireworks Gift',
       claims:roster.slice(0,3+i%6).map(({name,uid},j)=>({uid,name,...(category==='gift'?{diamonds:15}:{time:10-j})}))
      }));
      if(observations&&category==='fireworks')lists.push(watched);
      return json({allowed:true,category,roster,lists,more:false});
     }
     if(missing)roster.splice(1,1);
     const lists=Array.from({length:8},(_,i)=>({ref:'ref'+i,category:body.category,observed:Math.floor(Date.now()/1000)-i*7200,
      sender:i%2?'Nightfall':'Nova',label:body.category==='party'?'Christmas Party':'Lucky Gift',
      claims:roster.slice(0,8-i%5).map(({name,uid},j)=>({uid,name,...(body.category==='party'?{time:j+10}:{})}))}));
     return json({allowed:true,category:body.category,roster,lists,more:false});
    }
    if(body.kind==='nvsp-rewards'){
     const {category}=body;reads.push(category);
     if(observations&&category==='fireworks')return json({allowed:true,category,lists:[watched],more:false});
     const event={category,ref:'one',observed:1797810000,sender:'<Example>',senderUid:'123456789000',label:{gift:'Lucky Gift',party:'Christmas Party',fireworks:'Fireworks Gift'}[category],
      claims:['Aster','Juniper','Raven','Briar','Oak','Lilac','Cedar','Fox'].map((name,i)=>({name,uid:String(8000000000000000n+BigInt(i)),
       ...(category==='gift'?{diamonds:80+i}:{time:i<2?12:99+i})}))};
     if(category==='dig'){
      const item={type:7,id:510035,quantity:20};
      const dig={...event,digTraces:[{mapMs:1797810000000,
       shares:[{uid:'4567',name:'Iris',atMs:1797810002000}],
       squads:[{uid:'123',name:'Dahlia',atMs:1797810000412}]}],label:'Drone dig',sender:'Sequoia',sharedBy:'Iris',sharedByUid:'4567',remaining:0,
       offers:[item,{type:7,id:520017,quantity:4}],claims:event.claims.map((r,i)=>({...r,time:90-i,items:[{...item,quantity:i+1}]}))};
      return json({allowed:true,category,profiles:{'4567':'p1','123456789000':'p2'},lists:[dig,
       {...dig,digTraces:undefined,ref:'two',sender:'',senderUid:undefined,sharedBy:'Oak',label:'Regular dig',remaining:14,claims:[],observed:1797800000}],more:false});
     }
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
   const activate=target=>width<=390?target.tap():target.click();
   const settled=()=>page.waitForFunction(()=>!document.querySelector('.rc-refresh').disabled);
   const checkHistory=async()=>{
    const rows=at('.rc-trail button');
    assert.ok(await rows.count()>1);
    assert.ok(await rows.evaluateAll(buttons=>buttons.every(b=>{
     const row=b.getBoundingClientRect(),name=b.querySelector('.rc-person').getBoundingClientRect();
     return name.top>=row.top&&name.bottom<=row.bottom;
    })),'Each history entry must fit in its own button');
   };
   await page.goto('https://hub.test/alliance-hub.html#rewards');
   try{await at('.rc-detail').waitFor();}catch(e){console.log(errors,reads,await page.title());throw e;}
   assert.match(await at('.rc-detail').textContent(),/<Example>/);
   const rewardsGroup=page.locator('#hub-rewards-menu > button[data-hub-group=rewards]');
   assert.equal(await rewardsGroup.getAttribute('aria-expanded'),'true');
   assert.equal(await page.locator('[data-hub-group=performance]').getAttribute('aria-expanded'),'false');
   assert.equal(await page.locator('#hub-sub-rewards > button[data-hub-tab]').count(),5);
   assert.match(await at('.rc-detail tbody tr').first().textContent(),/#1/);
   assert.equal(await at('.rc-detail tbody tr').first().locator('td').nth(2).locator('strong').textContent(),'2 / 2');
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
   await activate(at('.rc-chart meter').nth(1));
   await at('.rc-spotlight').waitFor();
   assert.equal(await at('.rc-spotlight .rc-person bdi').first().textContent(),'Juniper');
   await at('.rc-switch').click();await at('.rc-chart').waitFor();
   await at('[data-mode=cards]').click();
   assert.equal(await at('.rc-card').count(),8);
   await activate(at('.rc-card .rc-link').first());
   await page.locator('#directory-profile .player-close').click();
   assert.equal(await at('.rc-card').count(),8);
   assert.equal(await at('.rc-ledger').count(),0);
   await at('[data-mode=table]').click();
   await at('.rc-tools select').first().selectOption('timed');
   assert.equal(await at('.rc-detail').count(),0);
   await at('.rc-tools select').first().selectOption('all');
   await at('.rc-tools select').last().selectOption('old');
   assert.match(await at('.rc-history button').first().textContent(),/Nightfall/);
   await at('.rc-tools select').last().selectOption('new');
   await at('.rc-history button').last().click();
   assert.match(await at('.rc-detail').textContent(),/Nightfall/);
   await at('input').fill('Nightfall');
   assert.equal(await at('.rc-detail tbody .rc-rate strong').first().textContent(),'2 / 2');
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
   assert.deepEqual(reads,['fireworks','gift','gift','party']);
   await at('.rc-switch').click();
   await at('.rc-ledger table').waitFor();
   assert.equal(await at('.rc-ledger tbody tr').count(),10);
   await at('.rc-compare input').fill('Juniper');
   assert.equal(await at('.rc-ledger tbody tr').count(),1);
   assert.match(await at('.rc-spotlight').textContent(),/8 \/ 8/);
   await at('.rc-compare input').fill('');
   await checkHistory();
   const second=at('.rc-ledger tbody tr').nth(1);
   const expected=await second.locator('.rc-pick bdi').textContent();
   await activate(second.locator('td').nth(2));
   assert.equal(await second.locator('.rc-pick').getAttribute('aria-pressed'),'true');
   assert.equal(await at('.rc-spotlight .rc-person bdi').first().textContent(),expected);
   await at('.rc-compare .rc-actions select').selectOption('7');
   await settled();
   assert.equal(await at('.rc-spotlight .rc-person bdi').first().textContent(),expected);
   await at('.rc-compare .rc-actions select').selectOption('0');
   await settled();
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
   assert.equal(await at('.rc-bottom tbody tr').first().locator('td').nth(1).locator('strong').textContent(),'2 / 2');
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
   await at('.rc-switch').click();await at('.rc-trail button').first().click();
   await at('.rc-detail tbody').waitFor();
   assert.equal(await at('[data-source=screen]').isVisible(),true);
   assert.equal(await at('[data-source=scout]').getAttribute('aria-pressed'),'true');
   await at('[data-source=screen]').click();
   blocked=true;await at('.rc-switch').click();await settled();
   assert.equal(await at('table').count(),0);
   blocked=false;await at('.rc-refresh').click();await at('.rc-ledger').waitFor();
   await at('.rc-trail button').first().click();await at('.rc-empty button').click();
   await at('[data-source=screen]').waitFor();
   blocked=true;await at('[data-category=gift]').click();
   await page.waitForFunction(()=>!document.querySelector('.rc-refresh').disabled);
   assert.equal(await at('table').count(),0);
   blocked=false;empty=true;
   assert.match(page.url(),/rewardTab=gift/);
   await page.reload();
   await at('.rc-detail tbody').waitFor();
   assert.equal(await at('[data-category=gift]').getAttribute('aria-pressed'),'true');
   assert.equal(await at('[data-source=screen]').getAttribute('aria-pressed'),'true');
   archive=false;empty=false;
   await page.goto('https://hub.test/alliance-hub.html?rewardTab=dig#rewards');
   await at('.rc-pool').waitFor();
   assert.equal(await at('[data-category=dig]').getAttribute('aria-pressed'),'true');
   assert.equal(await page.locator('#hub-sub-rewards > [data-hub-tab=dig]').getAttribute('aria-current'),'page');
   assert.equal(await at('.rc-head .rc-link').count(),2);
   assert.equal(await at('.rc-left strong').textContent(),'0');
   assert.match(await at('.rc-detail tbody tr').first().textContent(),/Fox/);
   assert.equal(await at('.rc-pool [data-item="510035"]').count(),1);
   assert.equal(await at('.rc-detail tbody [data-item="510035"]').count(),8);
   await at('.rc-pool .tp-icon svg').first().waitFor();
   await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
   if(process.argv[2])await page.screenshot({path:path.join(process.argv[2],'dig-'+width+'.png')});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   assert.equal(await at('.rc-detail tbody .rc-rate strong').first().textContent(),'1 / 1');
   await at('.rc-timeline summary').click();
   assert.match(await at('.rc-timeline').textContent(),/412 ms/);
   await at('.rc-jump').click();
   await at('.rc-dispatch select').waitFor({state:'visible'});
   await page.evaluate(()=>document.fonts.ready);
   await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   if(process.argv[2])await page.screenshot({path:path.join(process.argv[2],'dispatch-'+width+'.png')});
   assert.match(await at('.rc-dispatch td').nth(1).textContent(),/1 \/ 1/);
   await at('input').fill('Dahlia');assert.equal(await at('.rc-history button').count(),1);
   await at('input').fill('Iris');assert.equal(await at('.rc-history button').count(),1);
   await at('input').fill('520017');assert.equal(await at('.rc-history button').count(),2);
   await at('input').fill('');
   await at('.rc-tools select').first().selectOption('regular');
   assert.equal(await at('.rc-detail tbody tr').count(),0);
   assert.equal(await at('.rc-left strong').textContent(),'14');
   await at('.rc-tools select').first().selectOption('drone');
   await at('[data-mode=cards]').click();
   assert.equal(await at('.rc-card .rc-stack').count(),8);
   assert.equal(await at('.rc-dispatch .rc-card').count(),1);
   await at('[data-mode=chart]').click();
   assert.equal(await at('.rc-bar .rc-stack').count(),8);
   assert.equal(await at('.rc-dispatch-line meter').evaluate(m=>m.value),1);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   reviewing=true;
   await page.goto('https://hub.test/alliance-hub.html?rewardTab=patterns#rewards');
   await at('.rp-ledger tbody tr').first().waitFor();
   assert.equal(await page.locator('#hub-sub-rewards > [data-hub-tab=patterns]').getAttribute('aria-current'),'page');
   assert.equal(await at('.rp-open').getAttribute('aria-pressed'),'true');
   assert.equal(await at('.rp-categories button').count(),4);
   assert.equal(await at('.rp-categories button[disabled]').count(),2);
   assert.equal(await at('.rp-detail .rp-badges span').count(),3);
   assert.match(await at('.rp-ledger tr').nth(1).textContent(),/12 \/ 12/);
   await activate(second.locator('.rp-hit b').first());
   assert.equal(await second.locator('.rc-pick').getAttribute('aria-pressed'),'true');
   assert.equal(await at('.rp-detail .rc-person bdi').first().textContent(),await second.locator('.rc-pick bdi').textContent());
   await at('.rp-ledger .rc-pick').first().press('Enter');
   assert.equal(await at('.rp-ledger .rc-pick').first().getAttribute('aria-pressed'),'true');
   await page.evaluate(()=>document.fonts.ready);
   await checkHistory();
   if(width>=1200)await page.mouse.move(0,0);
   if(process.argv[2])await page.screenshot({path:path.join(process.argv[2],'selection-'+width+'-'+theme+'.png')});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   if(width===320){
    // Wider fallback fonts can move an offscreen column well past the page edge.
    await at('.rp-ledger').evaluate(n=>n.style.letterSpacing='1.2px');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await at('.rp-ledger').evaluate(n=>n.style.removeProperty('letter-spacing'));
   }
   await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
   if(process.argv[2])await page.screenshot({path:path.join(process.argv[2],'patterns-'+width+'.png')});
   const filters=at('.rp-tools select');
   await filters.nth(0).selectOption('gift');
   await filters.nth(1).selectOption('multiple');
   await filters.nth(3).selectOption('2');
   assert.equal(await at('.rp-ledger tbody tr').count(),1);
   assert.match(await at('.rp-ledger tbody tr').textContent(),/Juniper/);
   await at('.rp-rules summary').click();
   await at('.rp-settings select').first().selectOption('15');
   assert.equal(await at('.rp-ledger tbody tr').count(),0);
   await at('.rp-settings select').first().selectOption('10');
   await at('.rp-rules summary').click();
   await at('.rp-tools input').fill('jun');
   assert.equal(await at('.rp-detail .rc-trail button').count(),12);
   await at('.rp-detail select').selectOption('streak');
   assert.equal(await at('.rp-detail .rc-trail button').count(),12);
   await at('.rp-detail .rc-trail button').first().click();
   await at('.rp-preview .rc-found').waitFor();
   assert.match(await at('.rp-preview .rc-found').textContent(),/Juniper/);
   await page.keyboard.press('Escape');
   if(width===1440){
    const download=page.waitForEvent('download',{timeout:12000});
    await at('.rp-download').click();
    assert.match((await download).suggestedFilename(),/claim-patterns\.xlsx$/);
   }
   await at('.rp-categories button').first().click();
   assert.equal(await at('.rp-categories button').first().getAttribute('aria-pressed'),'true');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await at('[data-category=gift]').click();
   await at('.rc-detail tbody').waitFor();
   assert.match(page.url(),/rewardTab=gift/);
   reviewing=false;
   await at('.rc-history button').last().click();
   await at('.rc-tools input').fill('Nightfall');
   await activate(at('.rc-detail tbody tr').nth(1).locator('td').first());
   await at('.rc-spotlight').waitFor();
   assert.equal(await at('.rc-spotlight .rc-person small').first().textContent(),'8000000000000001');
   assert.equal(await at('.rc-spotlight .rc-person bdi').first().textContent(),'Juniper');
   if(width<=390)assert.ok(await at('.rc-spotlight .rc-person').first().evaluate(n=>{
    const bounds=n.getBoundingClientRect();
    return bounds.top>=document.querySelector('#hub-topbar').getBoundingClientRect().bottom&&bounds.bottom<=innerHeight;
   }));
   await at('[data-category=gift]').click();await settled();
   assert.equal(await at('.rc-history').isVisible(),true);
   assert.equal(await at('.rc-tools input').inputValue(),'Nightfall');
   assert.match(await at('.rc-detail').textContent(),/Nightfall/);
   await at('.rc-totals summary').click();
   await at('.rc-totals select').selectOption('name');
   await activate(at('.rc-totals .rc-count').nth(1));
   await at('.rc-spotlight').waitFor();
   assert.equal(await at('.rc-spotlight .rc-person bdi').first().textContent(),'Briar');
   await at('.rc-switch').click();
   await at('.rc-totals select').waitFor();
   assert.equal(await at('.rc-totals select').inputValue(),'name');
   await at('.rc-switch').click();await at('.rc-ledger').waitFor();
   if(width===1440)await page.locator('#hub-sub-rewards [data-hub-tab=dig]').click();
   else await at('[data-category=dig]').click();
   await at('.rc-pool').waitFor();
   assert.equal(await at('.rc-switch').getAttribute('aria-pressed'),'false');
   assert.equal(await at('.rc-tools input').inputValue(),'');
   if(width===1440){
    let release;
    hold=new Promise(resolve=>release=resolve);
    const started=page.waitForRequest(r=>r.postData()?.includes('"analysis":true'));
    await at('.rc-switch').click();await started;
    await at('[data-category=gift]').click();await at('.rc-detail tbody').waitFor();
    const late=page.waitForResponse(r=>r.request().postData()?.includes('"analysis":true'));
    release();await (await late).finished();
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    assert.equal(await at('.rc-ledger').count(),0);
    assert.equal(await at('.rc-history').isVisible(),true);
    fail=true;await at('.rc-switch').click();await at('.rc-note button').waitFor();
    fail=false;await at('.rc-note button').click();await at('.rc-ledger').waitFor();
    await at('[data-category=gift]').click();await at('.rc-history').waitFor();
    missing=true;await at('.rc-detail .rc-count').nth(1).click();
    await at('.rc-compare .rc-empty').waitFor();
    assert.equal(await at('.rc-spotlight').count(),0);
    missing=false;await at('.rc-compare input').fill('');await at('.rc-ledger').waitFor();
    await at('.rc-compare .rc-actions select').selectOption('7');await settled();
    await at('.rc-trail button').first().click();await at('.rc-empty').waitFor();
    assert.equal(await at('.rc-detail').count(),0);
    assert.equal(await at('.rc-history [aria-pressed=true]').count(),0);
    await at('.rc-history button').last().click();
    assert.match(await at('.rc-detail').textContent(),/Nightfall/);
    assert.equal(await at('.rc-export').isVisible(),true);
   }
   reviewing=true;
   observations=true;
   await at('[data-category=fireworks]').click();
   await at('[data-source=observer]').waitFor();
   assert.equal(await at('[data-source=observer]').getAttribute('aria-pressed'),'true');
   await at('.rc-detail tbody tr').first().waitFor();
   assert.equal(await at('.rc-left strong').textContent(),'3 / 5');
   assert.match(await at('.rc-detail tbody').textContent(),/152.5 ms/);
   assert.match(await at('.rc-detail tbody').textContent(),/55 ms/);
   await page.goto('https://hub.test/alliance-hub.html?rewardTab=patterns#rewards');
   await at('.rp-tools select').first().selectOption('observer');
   await at('.rp-tools input').fill('Juniper');
   assert.equal(await at('.rp-ledger tbody tr').count(),1);
   assert.match(await at('.rp-detail .rp-clocks').textContent(),/152.5 ms/);
   assert.match(await at('.rp-detail .rc-trail').textContent(),/55/);
   assert.equal(await at('.rp-categories button').count(),5);
   await filters.nth(4).selectOption('range');
   assert.equal(await at('.rp-ledger tbody tr').count(),0);
   await filters.nth(4).selectOption('review');
   await at('.rp-ledger tbody tr').first().waitFor();
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
   if(process.argv[2])await page.screenshot({path:path.join(process.argv[2],'timing-'+width+'.png')});
   await filters.first().selectOption('fireworks');
   await at('.rp-rules summary').click();
   await at('.rp-settings select').first().selectOption('5');
   await at('.rp-rules summary').click();
   await filters.nth(4).selectOption('range');
   assert.equal(await at('.rp-ledger tbody tr').count(),1);
   assert.match(await at('.rp-ledger tbody .rc-clock').textContent(),/0 ms/);
   await at('.rp-categories button').nth(1).click();
   assert.equal(await filters.first().inputValue(),'gift');
   assert.equal(await filters.nth(4).inputValue(),'review');
   assert.equal(await at('.rp-ledger tbody tr').count(),1);
   await at('[data-category=gift]').click();
   await at('.rc-detail tbody').waitFor();
   blocked=true;
   await at('.rp-open').click();
   await page.waitForFunction(()=>!document.querySelector('.rc-refresh').disabled);
   assert.equal(await at(':is(.rp-ledger,table)').count(),0);
   assert.deepEqual(errors,[]);console.log('Verified',width,lang,theme);
   await page.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

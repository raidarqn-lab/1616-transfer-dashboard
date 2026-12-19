const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const {sampleNow,sampleRead}=await import('./fixtures/hub-overview.mjs');
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{
 for(const width of [1280,360]){
  const page=await browser.newPage({serviceWorkers:'block',viewport:{width,height:880}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message.slice(0,300)));
  page.setDefaultTimeout(7000);
  await page.addInitScript(()=>{
   sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'overview',leaderEmail:'sample@example.invalid',role:'master'}}));
   localStorage.setItem('nova-portal-language','en');
  });
  await page.clock.install({time:new Date(sampleNow)});
  const t=Date.parse(sampleNow)/1000;
  const row=(uid,name,server,left,nvsp=false,alliance=null)=>({uid,name,server,alliance,key:'m'+uid,seen:(t-100)*1e6,until:t+left,nvsp});
  let rows=[row('1','Aurora',1616,320,true),row('2','Eclipse',1616,70,false,'Blue'),row('3','River Song',1598,231,false,'Fire'),
   row('4','Far away',1616,1100,true),row('5','Winter',1616,165,false,'Wave'),row('6','Sky',1700,55,false,'Blue'),
   row('7','Northwind',1598,105,true),{...row('008','Comet',1700,300),key:null}];
  let allowed=true,calls=0;
  await page.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.hostname==='hub.test'){
    const file=path.resolve('.'+url.pathname);
    if(!file.startsWith(process.cwd()+path.sep)||!fs.existsSync(file))return route.abort();
    return route.fulfill({path:file});
   }
   if(url.pathname.endsWith('nova-transparent.png'))return route.fulfill({path:path.resolve('./vendor/nvsp/nova-blue.png')});
   const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST'};
   if(req.method()==='OPTIONS')return route.fulfill({headers});
   if(req.method()!=='POST')return route.abort();
   const b=req.postDataJSON();
   if(b.profileOperation==='scout-shields'){calls++;return route.fulfill({headers,json:allowed?{allowed,rows,nowMs:t*1000}:{allowed}});}
   if(b.action==='profile'&&b.playerKey==='m1'&&!b.profileOperation)return route.fulfill({headers,json:{key:'m1',name:'Aurora',alliance:'NvSP',server:'1616',details:{sourceUid:'1',name:'Aurora'},scout:{uid:'1',rows:[{id:'12',at:(t-100)*1e6,server:1616,x:2,y:3}],more:false}}});
   return route.fulfill({headers,json:sampleRead(b)});
  });
  try{
   await page.goto('https://hub.test/alliance-hub.html');
   const home=page.locator('#hub-overview .sh-watch'),profile=page.locator('#directory-profile .sh-watch');
   await home.getByText('Aurora').waitFor();
   assert.deepEqual(await home.locator('h3').allTextContents(),['NvSP','S1616','Other servers']);
   assert.deepEqual(await home.locator('button.sh-link').allTextContents(),['Northwind','Aurora','Eclipse','Winter','Sky','River Song']);
   assert.ok(await home.evaluate(n=>n.scrollWidth<=n.clientWidth+1));
   if(process.env.SHIELD_PREVIEW)await home.screenshot({path:path.join(process.env.SHIELD_PREVIEW,'shields-'+width+'.png')});
   const search=home.getByRole('searchbox'),filters=home.locator('select');
   const names=()=>home.locator('li .sh-player bdi').allTextContents();
   assert.equal(await filters.count(),2);
   await filters.nth(0).selectOption('wave');await filters.nth(1).selectOption('fire');
   assert.deepEqual(await names(),['Northwind','Aurora','Winter','River Song']);
   assert.deepEqual(await home.locator('time').allTextContents(),['01:45','05:20','02:45','03:51']);
   await search.fill('  RIVER s1598  ');
   assert.deepEqual(await names(),['River Song']);
   assert.equal(await search.evaluate(n=>n===document.activeElement),true);
   assert.equal(await filters.nth(0).inputValue(),'wave');
   await search.fill('no-such-player');assert.deepEqual(await names(),[]);
   await filters.nth(1).selectOption('unknown');
   await search.fill('008');assert.deepEqual(await names(),['Comet']);
   assert.equal(await home.locator('li button').count(),0);
   await filters.nth(0).selectOption('');await filters.nth(1).selectOption('');
   await search.fill('bLuE');assert.deepEqual(await names(),['Eclipse','Sky']);
   await search.fill('');assert.equal((await names()).length,7);
   assert.equal(calls,1);
   await filters.nth(0).selectOption('blue');
   await search.fill('ecl');
   rows=rows.map(r=>r.uid==='2'?{...r,until:t+90}:r);
   await page.clock.fastForward(18000);
   await home.getByText('01:30').waitFor();
   assert.deepEqual(await names(),['Eclipse']);
   assert.equal(await filters.nth(0).inputValue(),'blue');
   assert.equal(await search.evaluate(n=>n===document.activeElement),true);
   await search.fill('');await filters.nth(0).selectOption('');
   const root=page.locator('#hub-overview'),dialog=root.locator('dialog[open]');
   const customize=()=>root.getByRole('button',{name:'Customize',exact:true}).click();
   const save=()=>dialog.getByRole('button',{name:'Save changes'}).click();
   const config=dialog.locator('[data-id="shields"]');
   assert.equal(await home.getAttribute('data-size'),'3');
   await customize();
   await config.getByRole('button',{name:'Wide',exact:true}).click();
   await config.getByRole('button',{name:'Move down'}).click();
   await save();
   await home.getByText('Aurora').waitFor();
   assert.equal(await home.getAttribute('data-size'),'2');
   assert.equal(await root.locator('[data-widget]').nth(1).getAttribute('data-widget'),'shields');
   await customize();
   await config.getByRole('button',{name:'Unpin'}).click();
   await save();
   assert.equal(await home.count(),0);
   const before=calls;
   await page.clock.fastForward(18000);
   await page.reload();
   await root.locator('[data-widget="vs"]').waitFor();
   assert.equal(await home.count(),0);
   assert.equal(calls,before);
   await customize();
   await dialog.locator('button[data-id="shields"]').click();
   await save();
   await home.getByText('Aurora').waitFor();
   assert.ok(await home.evaluate(n=>n.scrollWidth<=n.clientWidth+1));
   await home.getByText('Aurora').click();
   await profile.locator('time').waitFor();
   assert.equal(await profile.locator('time').textContent(),'05:20');
   if(process.env.SHIELD_PREVIEW)await profile.screenshot({path:path.join(process.env.SHIELD_PREVIEW,'profile-'+width+'.png')});
   rows=[row('1','Aurora',1616,1250,true)];
   await page.clock.fastForward(18000);
   await home.getByText('No observed shields',{exact:false}).waitFor({state:'attached'});
   await profile.getByText('20:50').waitFor();
   rows=[row('1','Aurora',1616,2,true)];
   await page.clock.fastForward(18000);
   await profile.getByText('00:02').waitFor();
   await page.clock.fastForward(3000);
   await profile.waitFor({state:'hidden'});
   assert.equal(await home.locator('time').count(),0);
   allowed=false;
   await page.clock.fastForward(18000);
   await home.waitFor({state:'hidden'});
   assert.ok(calls>=4);
   assert.deepEqual(errors,[]);
   console.log('Passed Hub overview, profile, renewal, expiry and revocation at '+width);
  }catch(e){console.error(errors,calls,(await page.locator('#directory-profile').innerText().catch(()=>''))?.slice(0,220));throw e;}
  finally{await page.close();}
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});

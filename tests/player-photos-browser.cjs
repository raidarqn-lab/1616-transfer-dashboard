// Both real portal entrypoints, with only synthetic API and image fixtures.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const cdn='https://lastwar-cdn.akamaized.net/';
const photoPath='/storage/v1/object/sign/nova-player-photos/game/';
const photos=Array.from({length:7},(_,i)=>({url:cdn+i+'.jpg',current:!i,slot:1,
 name:i>2?'Solstice':'Summer Sky',server:'1616',alliance:i>2?'NOVA':'NvSP',
 recorded:'2026-12-'+(18-i)+'T12:00:00Z',replaced:i?'2026-12-'+(19-i)+'T12:00:00Z':null}));
const player={id:17,key:'17',name:'Summer Sky',avatarUrl:photos[0].url,server:'1616',alliance:'NvSP',allianceRank:'R4',
 power:162.8,gamePower:241573920,hqLevel:35,profession:93,kills:4291103,sourceUid:'10019879',vipLevel:18,
 preferredLanguage:'en',aliases:['Sunny'],previousGameNames:[{name:'Solstice',recordedAt:photos[2].recorded,source:'LWServers'}],
 status:'Pending',seat:'Gold',confirmedSeat:'',history:[],_rev:1};
const user={id:'fixture@example.test',email:'fixture@example.test',name:'Willow',role:'admin'};
const snapshot={identity:user,members:[user],revision:1,players:[player],role:'admin',access:{},memberRev:1,
 preferences:{},pings:[],shared:{},questions:[],resetRequests:[]};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{
 for(const transfer of [false,true])for(const width of [1440,390,320]){
  const page=await browser.newPage({serviceWorkers:'block',viewport:{width,height:width<400?844:930},reducedMotion:'reduce'});
  const errors=[],prefix=process.env.PHOTO_PREVIEW;
  const preview=async(s,n)=>{if(prefix)await s.screenshot({path:prefix+(transfer?'transfer':'hub')+'-'+width+'-'+n+'.png'});};
  page.setDefaultTimeout(5500);page.on('pageerror',e=>{errors.push(e.message);console.log(e.message);});
  await page.addInitScript(w=>{
   sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'fixture',leaderEmail:'fixture@example.test',role:'r4'}}));
   localStorage.setItem('nova-portal-theme',w===390?'dark':'light');
   localStorage.setItem('nova-portal-language',w===320?(location.pathname==='/live.html'?'de':'ar'):'en');
  },width);
  const calls=[];
  await page.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.hostname==='hub.test'){
    const file=path.resolve('.'+url.pathname);
    if(!file.startsWith(process.cwd()+path.sep)||!fs.existsSync(file))return route.abort();
    return route.fulfill({path:file});
   }
   if(url.pathname.startsWith(photoPath)){
    const art=['canyon','train','golden-palace','planning','declaration','train'][Number(url.pathname.at(-1))];
    return art?route.fulfill({path:path.resolve('notice-art/'+art+'.webp')}):route.abort();
   }
   if(req.method()==='OPTIONS')return route.fulfill({headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST'}});
   if(req.method()!=='POST')return route.abort();
   const json=data=>route.fulfill({json:data,headers:{'Access-Control-Allow-Origin':'*'}});
   const body=req.postDataJSON();
   if(url.pathname.endsWith('/player-photos')){
    calls.push(body);
    return json({photos:photos.map((photo,i)=>({...photo,
     copy:i===6?'':url.origin+photoPath+'80000000-2222-4444-8888-12345678901'+i+'?token=fixture'}))});
   }
   if(body.action==='live.save'){
    assert(body.changes.every(c=>c.kind==='members'));
    return json({ok:true,data:{revision:2,events:body.changes}});
   }
   if(body.action==='live.load')return json({ok:true,data:snapshot});
   if(body.action==='hub-access')return json({displayName:'Fixture',role:'r4',alliances:['NvSP']});
   if(body.kind==='nvsp-player')return json({uid:1,events:[]});
   if(body.kind==='member-absences')return json({canEdit:true,records:[],recorders:[]});
   if(body.action==='player-search'&&body.directoryView)return json({players:[player],totalCount:1});
   if(body.action==='profile')return json({details:player,avatarUrl:photos[0].url,hr:[],activity:[],badges:[]});
   return json(body.action==='player-search'||body.action==='hub-content-list'?[]:{});
  });
  await page.goto('https://hub.test/'+(transfer?'live.html':'alliance-hub.html#records'));
  try{
   if(transfer){
    await page.locator('[data-view="directory"]:visible').first().click();
    await page.locator('[data-view-player="17"]:visible').first().click();
    await page.locator('[data-workspace-jump="4"]').click();
   }else{
    await page.locator('.all-players-grid .roster-identity-photo img').waitFor();
    assert.deepEqual(calls,[{playerKey:'17'}]);
    await page.locator('button[aria-label*="Summer Sky"]').first().click();
   }
   const inline=page.locator('.ph-inline'),gallery=page.locator('.ph-viewer');
   await inline.waitFor();await inline.scrollIntoViewIfNeeded();await page.waitForTimeout(200);
   assert.equal(await inline.locator('.ph-thumb').count(),4);
   assert.equal(await inline.locator('.ph-count').textContent(),'7');
   await preview(page,'profile');
   await page.locator('[data-photo-view]').press('Enter');
   await gallery.waitFor();await preview(gallery,'single');
   assert.equal(await gallery.locator('.ph-thumb').count(),7);
   await gallery.locator('.ph-compare').click();
   await gallery.locator('.ph-thumb').nth(3).click();
   await page.waitForTimeout(100);await preview(gallery,'pair');
   assert.equal(await gallery.locator('figure').count(),2);
   assert.equal(await gallery.locator('.ph-compare').getAttribute('aria-pressed'),'true');
   if(width===320)assert.equal(await gallery.locator('h2').textContent(),transfer?'Fotoverlauf':'سجل الصور');
   assert.equal(await gallery.locator('.ph-id bdi').nth(2).textContent(),'Solstice');
   assert.deepEqual(await gallery.evaluate(d=>[d,...d.querySelectorAll('figure,.ph-head,.ph-rail')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className)),[]);
   await gallery.locator('.ph-thumb').last().click();
   await gallery.locator('figure .ph-missing').waitFor();
   await gallery.locator('.ph-compare').click();
   assert.equal(await gallery.locator('figure').count(),1);
   await page.keyboard.press('Escape');await gallery.waitFor({state:'detached'});
   assert(await page.locator('[data-photo-view]').evaluate(e=>e===document.activeElement));
   await inline.locator('.ph-thumb').nth(1).click();
   await gallery.locator('.ph-close').click();
   assert.deepEqual(calls,Array(transfer?1:2).fill({playerKey:'17'}));assert.deepEqual(errors,[]);
   console.log('PASS',transfer?'Transfer':'Alliance',width);
  }catch(error){
   await preview(page,'failed');console.log(await page.locator('body').innerText().then(s=>s.slice(0,350)));throw error;
  }finally{await page.close();}
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

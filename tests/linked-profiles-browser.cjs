// Synthetic profiles only. Intercept every request before opening the Hub.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const players=[
 {key:'former',name:'Birch Leaf',avatarUrl:'https://lastwar-cdn.akamaized.net/never-load.png',server:'1234',alliance:'',hqLevel:29},
 {key:'buyer',name:'Maple',server:'1234',alliance:'Team',hqLevel:34},
 {key:'missing',name:'Maple',server:'1234'},
 {key:'retired',name:'Commander 123',retiredName:'Cloud',server:'1234',hqLevel:31}
];
const byKey=key=>players.find(p=>p.key===key);
const history=key=>{
 const former=key==='former',player=byKey(key);
 const {key:other,name,alliance,server}=byKey(former?'buyer':'former');
 return {name:player.retiredName||player.name,directory:player.name,unavailable:former,
  status:former?'sold':player.retiredName?'deleted':'current',editable:false,version:former?null:'1',moves:[],history:[],
  linkedProfile:player.retiredName?undefined:{former,key:other,name,alliance,server,historicalName:'Birch Leaf',historicalAlliance:'Leaf',inactive:true}};
};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{
  for(const width of [390,1366]){
   const page=await browser.newPage({viewport:{width,height:860},serviceWorkers:'block'});
   page.setDefaultTimeout(5500);
   const errors=[],opened=[],reads=[];
   const photoPath='/storage/v1/object/sign/nova-player-photos/game/';
   page.on('request',request=>{if(request.url().includes('lastwar-cdn'))errors.push('External picture request');});
   page.on('pageerror',error=>errors.push(error.message));
   await page.addInitScript(()=>sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'fixture',leaderEmail:'leader@example.test',role:'r4'}})));
   await page.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.hostname==='portal.test'){
     const file=path.resolve('.'+url.pathname);
     return file.startsWith(process.cwd()+path.sep)&&fs.existsSync(file)?route.fulfill({path:file}):route.abort();
    }
    if(url.pathname.startsWith(photoPath))return route.fulfill({path:'assets/sign-in/nova.webp'});
    if(url.pathname.endsWith('/functions/v1/player-photos')){
     const {playerKey}=req.postDataJSON();reads.push(playerKey);
     const photo=(name,id,current)=>({name,current,slot:1,url:'https://lastwar-cdn.akamaized.net/metadata.png',
      copy:url.origin+photoPath+'80000000-2222-4444-8888-12345678901'+id+'?token=fixture'});
     const photos=playerKey==='retired'?[photo('New owner',4,true),photo('Cloud',3,false)]:
      playerKey==='missing'?[photo('Past',5,false)]:[photo(byKey(playerKey).name,playerKey==='buyer'?2:1,true)];
     return route.fulfill({json:{photos}});
    }
    if(req.method()!=='POST')return route.abort();
    const r=req.postDataJSON(),ok=json=>route.fulfill({json});
    if(r.action==='hub-access')return ok({displayName:'Fixture',role:'r4',alliances:['NvSP']});
    if(r.action==='player-search'&&r.directoryView){
     const results=players.filter(p=>[p.name,p.retiredName].some(n=>n?.toLowerCase().includes(r.query.toLowerCase())));
     return ok({players:results,totalCount:results.length});
    }
    if(r.kind==='account-ownership'){
     if(r.playerKeys)return ok({statuses:[{key:'retired',name:'Commander 123',ownerName:'Cloud',status:'deleted',decision:'deleted'}]});
     return ok(history(r.playerKey));
    }
    if(r.action==='profile'&&r.includeActivity){
     opened.push(r.playerKey);return ok({key:r.playerKey,details:byKey(r.playerKey),r3Plus:false,bounties:[],activity:[]});
    }
    if(r.action==='player-search')return ok([]);
    return ok({posts:[],records:[],players:[],history:[],items:[],entries:[]});
   });
   try{
    await page.goto('https://portal.test/alliance-hub.html#records');
    const profile=page.locator('#directory-profile');
    const title=profile.locator('.player-name-line h2');
    const track=profile.getByRole('tab',{name:'Player history',exact:true});
    const dir=page.locator('.all-players-grid .roster-identity-name').getByText('Cloud',{exact:true});
    await dir.waitFor();
    const faces=page.locator('.all-players-grid .roster-identity-photo');
    for(const [i,id] of [[0,1],[1,2],[3,3]]){
     await faces.nth(i).scrollIntoViewIfNeeded();
     const img=faces.nth(i).locator('img');
     await img.waitFor();assert((await img.getAttribute('src')).endsWith(id+'?token=fixture'));
     assert(await img.evaluate(n=>n.naturalWidth>0));
    }
    assert.equal(await faces.nth(2).textContent(),'');
    assert.equal(await faces.nth(2).locator('svg').count(),1);
    assert.equal(await faces.nth(2).locator('img').count(),0);
    const before=reads.filter(key=>key==='retired').length;
    assert.equal(before,1);
    await page.locator('.all-players-grid .record-status').getByText('Commander 123',{exact:true}).waitFor();
    await page.keyboard.press('Control+k');
    await page.locator('#hub-query').fill('cloud');
    const hit=page.locator('#hub-hits [data-hit]');
    await hit.getByText('Cloud',{exact:true}).waitFor();
    await hit.locator('.roster-identity-photo img').waitFor();
    assert((await hit.locator('.roster-identity-photo img').getAttribute('src')).endsWith('3?token=fixture'));
    assert.equal(reads.filter(key=>key==='retired').length,before);
    assert.match(await hit.innerText(),/Commander 123/);await hit.click();
    await title.getByText('Cloud',{exact:true}).waitFor();
    await profile.locator('.player-close').first().click();
    await page.locator('.all-players-grid').getByText('Birch Leaf',{exact:true}).click();
    for(const [source,destination] of [['Birch Leaf','Maple'],['Maple','Birch Leaf']]){
     await title.getByText(source,{exact:true}).waitFor();
     await track.click();
     const button=profile.getByRole('button',{name:'Open profile · '+destination});
     await button.waitFor();
     assert(!/A unique account ID is required/.test(await profile.innerText()));
     assert(await profile.evaluate(node=>node.scrollWidth<=node.clientWidth+1));
     await button.click();
     await title.getByText(destination,{exact:true}).waitFor();
    }
    await profile.locator('[data-metric="hqLevel"] strong').getByText('29',{exact:true}).waitFor();
    assert.deepEqual(opened,['retired','former','buyer','former']);
    assert.deepEqual(errors,[]);
    console.log('Passed linked profiles and search at',width);
   }catch(e){console.error(errors,opened,(await page.locator('body').innerText()).slice(-950));throw e;}
   await page.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

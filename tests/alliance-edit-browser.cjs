// Run from the repository root. All Hub requests stay in the browser fixture.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true});
 try{
  for(const filtered of [false,true]){
   const page=await browser.newPage({viewport:{width:filtered?390:1366,height:870},reducedMotion:'reduce'});
   page.setDefaultTimeout(5000);
   const player={key:'sample',name:'Sample Player',server:'1616',alliance:'NvSP'};
   const errors=[],saves=[],reads=[],profiles=[],designations=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.addInitScript(filtered=>{
    sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'fixture',leaderEmail:'leader@example.test',role:'r4'}}));
    if(filtered)localStorage.setItem('nova-roster-view-v1:fixture:all-players',JSON.stringify({
     hidden:[],pageSize:25,sort:'alliance',filter:{mode:'all',children:[{field:'alliance',op:'eq',value:'NvSP'}]}
    }));
   },filtered);
   await page.route('**/*',route=>{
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
    if(body.action==='player-search'&&body.directoryView){
     reads.push(body);
     const players=body.filter.children.every(f=>player[f.field]===f.value)?[player]:[];
     return json({players,totalCount:players.length});
    }
    if(body.kind==='r3-plus')designations.push(body);
    if(body.action==='profile'&&body.playerKey===player.key&&!body.operation){
     if(body.profileOperation==='save'){
      saves.push(body);
      Object.assign(player,body.changes);
     }else profiles.push(body);
     return json({key:player.key,details:{...player,allianceRank:'R3'},r3Plus:false,revision:1+saves.length,alliances:['NvSP','BaDa'],activity:[]});
    }
    return json(body.action==='player-search'||body.action==='hub-content-list'?[]:{});
   });
   await page.goto('https://hub.test/alliance-hub.html#records');
   const results=page.locator('#directory-results'),dialog=page.locator('#directory-profile');
   const query=page.locator('#directory-query');
   await results.getByText('NvSP',{exact:true}).waitFor();
   await query.fill('Sample');
   await query.press('Enter');
   await results.getByRole('button',{name:'Open Sample Player profile'}).click();
   await dialog.locator('.overview-edit').click();
   await dialog.locator('.record-save-bar').getByText('Cancel').click();
   await dialog.locator('.overview-edit').waitFor();
   assert.equal(profiles.length,1);
   await dialog.locator('.overview-edit').click();
   await dialog.getByLabel('Alliance',{exact:true}).fill('bada');
   await dialog.locator('.record-save-bar .record-save').click();
   await dialog.locator('.overview-confirm .record-save').click();
   await dialog.locator('.player-header').getByText(/\[BaDa\]/).waitFor();
   await dialog.locator('.player-close').click();
   assert.equal(saves.length,1);
   assert.deepEqual(saves[0].changes,{alliance:'BaDa'});
   assert(!saves[0].includeActivity);
   await results.getByText(filtered?'No players found':'BaDa',{exact:true}).waitFor();
   assert.equal(await query.inputValue(),'Sample');
   assert.equal(reads.at(-1).query,'Sample');
   assert.deepEqual(reads.at(-1),reads.at(-2));
   assert.equal(reads.at(-1).filter.children.length,filtered?1:0);
   assert.equal(designations.length,0);
   assert.equal(reads.length,3);
   assert.deepEqual(errors,[]);
   await page.close();
   console.log('Alliance edit passed',filtered?'with active alliance filter':'with name search');
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

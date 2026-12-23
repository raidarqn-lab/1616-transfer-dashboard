// Run from the repository root. All Hub requests stay in the browser fixture.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true});
 try{
  for(const theme of ['light','dark'])for(const width of [1440,390]){
   const page=await browser.newPage({serviceWorkers:'block',hasTouch:width===390,viewport:{width,height:width<=390?844:920},reducedMotion:width<=390?'reduce':'no-preference'});
   page.setDefaultTimeout(6000);
   const player={key:'sample',name:'Summer Sky',server:'1616',alliance:'NvSP',allianceRank:'R4',power:162.8,gamePower:241573920,hqLevel:35,profession:93,professionType:'Engineer',kills:4291103,sourceUid:'10019879',vipLevel:18,preferredLanguage:'en',aliases:['Sunny','Sierra']};
   const alt={key:'other',name:'Winter Moon',server:'1805',alliance:'Luna',sourceUid:'10019880'};
   const twin={...alt,key:'twin',server:'1616',sourceUid:'10019881'};
   let linkedAccounts=[],canManageAlts=true;
   const errors=[],writes=[];
   let stale,manual=false;
   const passportWrites=[];
   let currentPassport={revision:15,preferredLanguage:'en',planning:{timezone:'Europe/Berlin',hasAlts:false,alts:[],isMainAccount:true,hasGifts:'unknown',blocks:[],hours:[]}};
   page.on('pageerror',e=>errors.push(e.message));
   await page.addInitScript(()=>sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'fixture',leaderEmail:'leader@example.test',role:'master',accountsManage:true}})));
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
    if(body.action==='hub-support-get')return json({record:null,member:{source:'member',access:'shared',contacts:'Sunrise',updatedAt:'2026-12-01'},history:[]});
    if(body.action==='hub-support-save'){
     assert.equal(body.playerKey,'sample');
     assert.equal(body.revision,0);
     assert.equal(body.players,'Winter Moon');
     assert.equal(body.contacts,'Dawn');
     const record={...body,source:'leader',revision:1,updatedAt:'2026-12-02'};
     return json({record,member:{source:'member',access:'shared',contacts:'Sunrise',updatedAt:'2026-12-01'},history:[record]});
    }
    if(body.action==='hub-access')return json({displayName:'Fixture',role:'master',accountsManage:true,alliances:['NvSP']});
    if(body.action==='hub-squad-history')return json({canEditPassport:true,playerName:player.name,current:currentPassport,history:[]});
    if(body.action==='hub-passport-save'){
     passportWrites.push(body);
     currentPassport={...currentPassport,...body.data,revision:16};
     return json({current:currentPassport});
    }
    if(body.report==='discord-admin')errors.push('Unexpected Discord request');
    if(body.action==='player-search'&&body.directoryView){
     if(body.query){
      if(body.server||body.alliance)errors.push('Search restricted by current profile');
      if(body.query==='Older'){stale=()=>json({players:[player],totalCount:1});return;}
      const players=body.query.toLowerCase().includes('winter')?[twin,alt]:[];
      return json({players,totalCount:players.length});
     }
     return json({players:[player],totalCount:1});
    }
    if(body.profileOperation==='link-alt'){
     writes.push(body);
     linkedAccounts=[player,alt].map(p=>({...p,main:p.key===body.mainKey}));
     return json({saved:true,linkedAccounts,altRevision:8});
    }
    if(body.action==='profile'){
     const details=body.playerKey===player.key?player:alt;
     return json({revision:42,sharedPassport:manual,canEditPassportFields:manual,canManageAlts,altRevision:linkedAccounts.length?8:7,details,linkedAccounts,hr:[],activity:[],alliances:['NvSP']});
    }
    return json(body.action==='player-search'||body.action==='hub-content-list'?[]:{});
   });
   await page.addInitScript(theme=>localStorage.setItem('nova-portal-theme',theme),theme);
   await page.goto('https://hub.test/alliance-hub.html#records');
   await page.getByRole('button',{name:'Open Summer Sky profile'}).click();
   const dialog=page.locator('#directory-profile');
   await dialog.locator('.overview-edit').waitFor();
   const support=dialog.locator('.profile-support');
   await support.locator(':scope > summary').click();
   await support.getByText('Sunrise').waitFor();
   await support.locator('select').selectOption('named');
   await support.locator('input').first().fill('Winter Moon');
   await support.locator('input').last().fill('Dawn');
   await support.getByRole('button',{name:'Save',exact:true}).click();
   await support.getByText('Saved',{exact:true}).waitFor();
   await support.getByText('Sunrise').waitFor();
   await support.getByText('History',{exact:true}).click();
   await support.getByText('Winter Moon',{exact:true}).waitFor();
   if(process.env.ALT_SHOTS)await support.screenshot({path:path.join(process.env.ALT_SHOTS,`support-${width}-${theme}.png`)});
   await support.locator(':scope > summary').click();
   await support.getByText('Shared',{exact:true}).waitFor();
   const add=dialog.getByRole('button',{name:'Add alt',exact:true});
   const panel=dialog.locator('.profile-alts'),input=panel.locator('input[type=search]');
   const activate=locator=>width===390?locator.tap():locator.click();
   if(process.env.ALT_SHOTS)await page.screenshot({path:path.join(process.env.ALT_SHOTS,`overview-${width}-${theme}.png`)});
   await activate(add);
   if(width===1440){
    await input.fill('Missing');
    await panel.getByText('No matching players').waitFor();
    await input.fill('Older');
    await page.waitForRequest(req=>req.method()==='POST'&&req.postDataJSON().query==='Older');
   }
   await input.fill('Winter');
   const candidate=panel.getByRole('button',{name:/Winter Moon/}).filter({hasText:'1805'});
   await candidate.waitFor();
   if(stale){
    await stale();
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
   }
   assert.equal(await panel.getByRole('button',{name:/Winter Moon/}).count(),2);
   assert(await panel.evaluate(node=>node.scrollWidth<=node.clientWidth+1));
   await activate(candidate);
   const select=panel.locator('select');
   await select.selectOption(alt.key);
   if(width===1440)await select.selectOption(player.key);
   const mainKey=width===1440?player.key:alt.key;
   assert.equal(writes.length,0);
   if(process.env.ALT_SHOTS)await page.screenshot({path:path.join(process.env.ALT_SHOTS,`link-${width}-${theme}.png`)});
   const save=panel.getByRole('button',{name:'Link accounts',exact:true});
   if(width===390)await save.tap();else await save.press('Enter');
   const group=dialog.locator('.record-linked-accounts');
   await group.getByText(alt.name,{exact:true}).waitFor();
   assert.equal(writes.length,1);
   for(const [key,value] of Object.entries({playerKey:player.key,altKey:alt.key,mainKey,altRevision:7,confirmed:true,expectedRevision:42,altName:alt.name,altServer:alt.server}))
    assert.equal(writes[0][key],value,key);
   const current=group.locator('[aria-current=true]');
   assert.match(await current.textContent(),mainKey===player.key?/Main/:/Alt/);
   await activate(group.getByRole('button',{name:/Winter Moon/}));
   await current.getByText(alt.name,{exact:true}).waitFor();
   assert.match(await current.textContent(),/1805/);
   assert.match(await current.textContent(),mainKey===alt.key?/Main/:/Alt/);
   canManageAlts=false;
   await activate(group.getByRole('button',{name:/Summer Sky/}));
   await current.getByText(player.name,{exact:true}).waitFor();
   assert.equal(await add.count(),0);
   assert.equal(writes.length,1);
   manual=true;linkedAccounts=[];
   await activate(dialog.locator('.player-close'));
   await activate(page.getByRole('button',{name:'Open Summer Sky profile'}));
   await activate(add);
   const editor=dialog.locator('.passport-editor');
   await editor.getByLabel('Alt player name').waitFor();
   if(process.env.ALT_SHOTS)await page.screenshot({path:path.join(process.env.ALT_SHOTS,`manual-${width}-${theme}.png`)});
   await editor.getByLabel('Alt player name').fill('Aurora');
   await editor.getByLabel('Alt server').fill('1835');
   await activate(editor.getByRole('button',{name:'Save Passport'}));
   const card=dialog.locator('.planning-account').filter({hasText:'Aurora'});
   await card.waitFor();
   assert.match(await card.innerText(),/1835/);
   assert.equal(await dialog.locator('#passport-view-planning').getAttribute('aria-selected'),'true');
   await activate(dialog.locator('#record-tab-all'));
   await dialog.locator('.profile-accounts').getByText('Aurora · WZ 1835').waitFor();
   if(process.env.ALT_SHOTS)await page.screenshot({path:path.join(process.env.ALT_SHOTS,`accounts-${width}-${theme}.png`)});
   assert.equal(passportWrites.length,1);
   const [change]=passportWrites;
   assert.equal(change.playerKey,player.key);
   assert.equal(change.revision,15);
   assert.deepEqual(Object.keys(change.data),['planning']);
   assert.equal(change.data.planning.timezone,'Europe/Berlin');
   assert.deepEqual(change.data.planning.alts,[{name:'Aurora',server:'1835',playerId:''}]);
   assert.equal(writes.length,1);
   assert.deepEqual(errors,[]);
   console.log('Profile alts passed',width,theme);
   await page.close();
  }
 }finally{await browser.close()}
})()

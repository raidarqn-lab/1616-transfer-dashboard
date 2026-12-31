// Run from the Hub root. Synthetic data only. All requests are fulfilled locally or blocked.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const shot=process.env.DIRECTORY_PREVIEW;
const reading=(value,day=30)=>({value,observedAt:'2026-12-'+day+'T14:32:00Z'});
const profileReadings={thp:reading(154250000),kills:reading(0),professionLevel:reading(96,29),hq:reading(34),gamePower:reading(258450000)};
const players=[
 {key:'first',name:'Aster',sourceUid:'1122001',server:'1616',alliance:'NvSP',allianceRank:'R4',profileGender:2,profileReadings},
 {key:'manual',name:'Blue River',sourceUid:'1122002',server:'1616',alliance:'NvSP',allianceRank:'R3',profileGender:1,power:126.4,kills:4823117,profession:87,profileReadings},
 {key:'gap',name:'Canyon',sourceUid:'1122003',server:'1616',alliance:'Dawn',allianceRank:'R4',profileGender:null},
 {key:'other',name:'Dust Storm',sourceUid:'1122004',server:'1617',alliance:'Rain',allianceRank:'R2',profileGender:1,profileReadings:{thp:{...reading(142700000),server:1617},hq:{...reading(35),server:1617},gamePower:{...reading(450000000),server:1616},kills:reading(7500000),professionLevel:{...reading(88),server:'1617'}}},
 {key:'partial',name:'Echo',sourceUid:'1122005',server:'1616',alliance:'Dawn',allianceRank:'R3',profileGender:0,profileReadings:{kills:reading(1345678)}},
 {key:'six',name:'Foxglove',sourceUid:'1122006',server:'1616',alliance:'NvSP',allianceRank:'R3',profileGender:2,power:112.78,kills:2810840,profession:92},
];
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,args:['--disable-background-networking','--disable-component-update','--no-first-run','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{
  for(const width of [1440,390,320])for(const theme of ['light','dark']){
   const phone=width<600,tag='directory-'+theme+'-'+width;
   const page=await browser.newPage({serviceWorkers:'block',hasTouch:phone,viewport:{width,height:phone?844:940},reducedMotion:phone?'reduce':'no-preference',timezoneId:'UTC'});
   page.setDefaultTimeout(5500);
   const errors=[],calls=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.clock.setFixedTime(new Date('2026-12-31T16:00:00Z'));
   await page.addInitScript(mode=>{
    localStorage.setItem('nova-portal-theme',mode);
    sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'fixture',leaderEmail:'leader@example.test',role:'r4'}}));
   },theme);
   await page.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.pathname.endsWith('/assets/nova-transparent.png')){
     const logo=path.resolve('../../Join1616/Sapphire/nova-transparent.png');
     return route.fulfill({path:fs.existsSync(logo)?logo:path.resolve('vendor/nvsp/nova-blue.png')});
    }
    if(url.origin==='https://hub.test'){
     const file=path.resolve('.'+url.pathname);
     if(!file.startsWith(process.cwd()+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.abort();
     return route.fulfill({path:file});
    }
    const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST'};
    if(req.method()==='OPTIONS')return route.fulfill({headers});
    if(req.method()!=='POST')return route.abort();
    const json=data=>route.fulfill({json:data,headers});
    const b=req.postDataJSON();calls.push(b);
    if(b.action==='hub-access')return json({displayName:'Fixture',role:'r4',alliances:['NvSP']});
    if(b.action==='player-search'&&b.directoryView){
     const matches=players.filter(p=>p.name.toLowerCase().includes((b.query||'').toLowerCase()));
     return json({players:matches,totalCount:matches.length});
    }
    if(b.action==='profile'){
     const p=players.find(p=>p.key===b.playerKey);
     if(b.profileOperation==='player-tags')return json({badges:[]});
     if(p)return json({key:p.key,profileGender:p.profileGender,details:p,revision:1,hr:[],activity:[],badges:[],alliances:['NvSP']});
    }
    if(b.action==='hub-squad-history')return json({history:[],current:null});
    if(b.kind==='member-absences')return json({records:[],recorders:[]});
    return json(b.action==='player-search'||b.action==='hub-content-list'?[]:{});
   });
   const grid=page.locator('#directory-results .all-players-grid');
   const rows=grid.locator('tbody tr');
   const cell=(i,key)=>rows.nth(i).locator('td[data-roster-column="'+key+'"]');
   const activate=loc=>phone?loc.tap():loc.click();
   const visible=async loc=>{await loc.waitFor({state:'visible'});return loc.innerText()};
   const capture=async suffix=>{
    await page.waitForTimeout(phone?100:280);
    if(shot)await page.screenshot({path:path.join(shot,tag+suffix+'.png')});
    assert.deepEqual(await grid.evaluate((table,small)=>{
     const bad=[];
     for(const row of table.tBodies[0].rows){
      if(!small&&row.getBoundingClientRect().height>105)bad.push('compressed name');
      for(const label of row.querySelectorAll('td:not([hidden]) .record-mobile-label')){
       const box=label.getBoundingClientRect(),cell=label.parentElement.getBoundingClientRect();
       if(small&&(box.right>cell.right+2||label.scrollWidth>cell.width+2))bad.push(label.innerText);
      }
     }
     return bad;
    },phone),[],tag+' '+suffix);
    assert.deepEqual(await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('.record-observed,.personal-view-tools')]
     .filter(n=>n.clientWidth>0&&n.scrollWidth>n.clientWidth+2).map(n=>n.className)),[],tag);
   };
   try{
    await page.goto('https://hub.test/alliance-hub.html#records');
    await rows.nth(5).waitFor();
    assert.equal(await page.locator('html').getAttribute('data-hub-theme'),theme);
    const lookups=calls.filter(b=>b.action==='player-search'&&b.directoryView);
    assert.equal(lookups.length,1);
    assert.equal(lookups[0].duelView,false);assert.equal(lookups[0].browse,true);assert.match(lookups[0].week,/^\d{4}-\d{2}-\d{2}$/);
    assert.equal(calls.filter(b=>b.action==='hub-squad-history'||b.action==='profile').length,0);
    assert.deepEqual(await rows.locator('.profile-gender-marker').allTextContents(),['♀','♂','♂','?','♀']);
    assert.match(await visible(cell(3,'Hero power')),/142\.7M/);
    for(const key of ['Kills','Profession level'])assert.match(await visible(cell(3,key)),/—/);
    await capture('-default');
    assert.match(await visible(cell(0,'Hero power')),/154\.25M/);
    assert.match(await visible(cell(0,'Kills')),/\b0\b/);
    assert.match(await visible(cell(0,'Profession level')),/\b96\b/);
    assert.match(await visible(cell(1,'Hero power')),/126\.4M/);
    assert.match(await visible(cell(1,'Kills')),/4\.82M/);
    assert.match(await visible(cell(1,'Profession level')),/\b87\b/);
    for(const key of ['Hero power','Kills','Profession level']){
     assert.match(await visible(cell(0,key).locator('small.record-observed')),key==='Profession level'?/29/:/30/);
     assert.equal(await cell(1,key).locator('small.record-observed').count(),0);
     assert.match(await visible(cell(2,key)),/—/);
    }
    const extras=['Headquarters','Total Individual Power'];
    for(const key of extras){
     assert.equal(await cell(0,key).getAttribute('hidden'),'');
     assert.equal(await cell(0,key).isVisible(),false);
    }
    const columns=page.locator('#directory-results summary').filter({hasText:'Columns'});
    if(phone)await columns.tap();else await columns.press('Enter');
    for(const key of extras){
     const toggle=page.getByRole('switch',{name:key,exact:true});
     assert.equal(await toggle.isChecked(),false);
     if(phone)await toggle.tap();else await toggle.press('Space');
     assert.equal(await toggle.isChecked(),true);
    }
    await page.keyboard.press('Escape');
    assert.match(await visible(cell(0,extras[0])),/\b34\b/);
    assert.match(await visible(cell(0,extras[1])),/258\.45M|258,450,000/);
    for(const key of extras)assert.match(await visible(cell(0,key).locator('small.record-observed')),/30/);
    assert.equal(calls.filter(b=>b.action==='player-search'&&b.directoryView).length,1);
    assert.match(await visible(cell(3,extras[0])),/35/);
    assert.match(await visible(cell(3,extras[1])),/—/);
    await cell(0,extras[1]).scrollIntoViewIfNeeded();
    await capture('-columns');
    const search=page.locator('#directory-query');
    await search.fill('Blue River');await search.press('Enter');
    await rows.nth(1).waitFor({state:'detached'});
    const pick=page.getByRole('button',{name:'Open Blue River profile'});
    await pick.waitFor();
    assert.match(await visible(cell(0,'Hero power')),/126\.4M/);
    await activate(pick);
    const dialog=page.locator('#directory-profile[open]');
    await dialog.locator('.player-name-line .profile-gender-marker').waitFor();
    assert.equal(await dialog.locator('.player-name-line .profile-gender-marker').textContent(),'♂');
    assert(calls.some(b=>b.action==='profile'&&b.playerKey==='manual'));
    await activate(dialog.locator('.player-close'));
    await dialog.waitFor({state:'hidden'});
    assert.equal(await search.inputValue(),'Blue River');
    await page.reload();
    await rows.nth(5).waitFor();
    for(const key of extras)assert.equal(await cell(0,key).isVisible(),true);
    await activate(page.locator('#directory-results .records-reset'));
    for(const key of extras)await cell(0,key).waitFor({state:'hidden'});
    assert.deepEqual(errors,[]);
    console.log(tag+' passed');
   }catch(error){
    if(shot)await page.screenshot({path:path.join(shot,tag+'-error.png')});
    console.error(tag,errors,await rows.first().innerText({timeout:500}).catch(()=>''));throw error;
   }finally{await page.close()}
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

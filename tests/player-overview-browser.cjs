// Run from the repository root. All Hub requests stay in the browser fixture.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,args:["--host-resolver-rules=MAP * ~NOTFOUND"]});
 try{
  for(const width of [1440,390,320]){
   const page=await browser.newPage({serviceWorkers:"block",hasTouch:width<400,viewport:{width,height:width<=390?844:920},reducedMotion:width<=390?'reduce':'no-preference'});
   page.setDefaultTimeout(6000);
   const player={profileGender:2,key:'sample',name:'Summer Sky',server:'1616',alliance:'NvSP',allianceRank:'R4',power:162.8,gamePower:241573920,hqLevel:35,profession:93,professionType:'Engineer',kills:4291103,sourceUid:'10019879',vipLevel:18,preferredLanguage:'pl',aliases:['Sunny','Sierra']};
   const errors=[],writes=[];
   // A newly verified rank may be visible before the next database pass.
   const observed=width===320?'R3':width===390?'R2':'R4';
   const rankLabel=width===320?'R3+':observed;
   const today=Date.parse('2026-12-17T18:00:00Z');
   await page.clock.setFixedTime(new Date(today));
   const day=n=>new Date(today+n*86400000).toISOString().slice(0,10);
   const hr=[{status:'Open',follow_up:day(-1)},{status:'Resolved',follow_up:day(-3)}];
   page.on('pageerror',e=>errors.push(e.message));
   await page.addInitScript(()=>sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'fixture',leaderEmail:'leader@example.test',role:'r4'}})));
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
    if(body.kind==='nvsp-player')return json({uid:1,events:[{mode:'canyon',status:'done',presence:'attended',score:4320}]});
    if(body.kind==='member-absences')return json({canEdit:true,records:[],recorders:[]});
    if(body.action==='hub-access')return json({displayName:'Fixture',role:'r4',alliances:['NvSP']});

    if(body.action==='hub-squad-history')return json({history:[],canEditPassport:true,playerName:player.name,
     current:{revision:1,preferredLanguage:player.preferredLanguage,profession:'Engineer',coupons:200,totalHeroPower:162800000,
      squads:[{type:'Tank',power:54000000},{type:'Aircraft',power:42000000},{type:'Missile',power:32000000},null]}});
    if(body.action==='player-search'&&body.directoryView)return json({players:[player],totalCount:1});
    if(body.action==='profile'&&body.playerKey===player.key){
     if(body.profileOperation==='player-tags'&&body.tagAction==='summary')return json({badges:[]});
     if(body.profileOperation==='save'){
      writes.push(body);
      if(writes.length===1)return json({error:'Connection lost'});
      Object.assign(player,body.changes);
     }
     return json({key:player.key,profileGender:width===320?null:2,revision:42,directoryAllianceRank:observed,r3Plus:width===320,r3PlusRevision:1,sharedPassport:width===390,canEditPassportFields:true,passportWinWin:true,details:player,hr,viewerName:'Willow',alliances:['NvSP','KOKO','NOVA'],activity:Array.from({length:65},(_,i)=>({metric:'vs',period:'day',date:day(-i),score:Math.round((1.15+.56*Math.sin(i*4)+.16*Math.cos(i))*1e7)})).concat(Array.from({length:9},(_,i)=>({metric:'donations',period:'week',date:day(-3-i*7),score:42000+Math.round(Math.cos(i)*12000)})))});
    }
    return json(body.action==='player-search'||body.action==='hub-content-list'?[]:{});
   });
   if(width===390)await page.addInitScript(()=>localStorage.setItem('nova-portal-theme','dark'));await page.goto('https://hub.test/alliance-hub.html#records');
   const openPlayer=page.getByRole('button',{name:'Open Summer Sky profile'});
   assert.equal(await openPlayer.locator('.profile-gender-marker').textContent(),'♀');
   await openPlayer.click();
   const dialog=page.locator('#directory-profile');
   await dialog.locator('.overview-edit').waitFor();
   const at=s=>dialog.locator(s),search=at('.record-search input'),save=at('.record-save-bar .record-save');
   const find=async query=>{await search.fill(query);await search.press('Enter');};
   async function verify(id){
    await page.waitForTimeout(280);
    if(process.env.PROFILE_PREVIEW)await dialog.screenshot({path:process.env.PROFILE_PREVIEW+'-'+id+width+'.png'});
    const overflow=await dialog.evaluate(e=>[e,...e.querySelectorAll('.player-body,.player-layout,.po-board,.po-head,.po-table,.record-save-bar,.record-edit-grid,.record-search')]
      .filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+2).map(el=>el.className));
    assert.deepEqual(overflow,[],id);
   }
   await verify('home');
   assert.deepEqual(await dialog.locator('.player-name-line .profile-gender-marker').allTextContents(),width===320?[]:['♀']);
   assert.deepEqual(await page.locator('#directory-results .profile-gender-marker').allTextContents(),width===320?[]:['♀']);
   const mode=width===390?'dark':'light';
   for(const target of [mode==='dark'?'light':'dark',mode]){
    await at('.record-theme:visible').click();
    await page.locator('html[data-hub-theme='+target+']').waitFor();
    await verify(target);
   }
   assert.equal(await at('.po-column').count(),6);
   assert.match(await at('.po-due').innerText(),/Overdue 1/);
   await at('.po-column').first().focus();
   await at('.po-tooltip').getByText(/Radar Training/).waitFor();
   await at('.po-column').first().press('Escape');
   await at('.po-toggle [data-view=table]').click();
   assert.equal(await at('.po-table tbody tr').count(),6);
   await verify('table');
   await at('.po-tools select').first().selectOption('weekly');
   assert.equal(await at('.po-table tbody tr').count(),6);
   await at('.po-tools select').first().selectOption('donations');
   await at('.po-tools select').last().selectOption('6');
   assert.equal(await at('.po-table tbody tr').count(),3);
   await at('.po-link').click();
   await at('[data-section=donations]').waitFor();
   await verify('donations');
   await page.keyboard.press('/');
   await at('.record-results').waitFor();
   assert.equal(await at('.record-results').getByText('Penalties').count(),0);
   await search.press('Escape');
   if(width<760){
    await at('.record-browse').click();
    await at('.record-results').getByText('Overview',{exact:true}).click();
   }else await find('overview');
   await at('.po-table').waitFor();
   await search.fill('rank');await verify('search');
   await search.fill('penalties');
   await at('.record-results').getByText('No results').waitFor();
   await search.press('Escape');
   await at('#record-tab-squads').click();
   await at('.passport-footnote').getByText(/Polski/).waitFor();
   await at('.passport-edit-button').click();
   const preferred=at('.passport-editor [aria-label="Preferred language"]');
   assert.equal(await preferred.inputValue(),'Polski');
   assert.equal(await preferred.isEditable(),false);
   await at('.passport-editor').getByText('Cancel',{exact:true}).click();
   await find('growth');
   await at('#passport-view-growth[aria-selected=true]').waitFor();
   await find('uid');
   assert.equal(await page.evaluate(()=>document.activeElement.dataset.fact),'Player UID');
   await find('alias');
   const aliases=at('[data-field=aliases]');
   assert(await aliases.evaluate(e=>e.matches(':focus')));
   assert(await save.isDisabled());
   await aliases.fill('Sunny');
   assert(await save.isEnabled());
   await aliases.fill('Sunny\nSierra');
   assert(await save.isDisabled());
   await aliases.fill('Sunny\nSky');
   await find('kills');
   assert.equal(await aliases.inputValue(),'Sunny\nSky');
   await at('[data-field=kills]').fill('987654');
   assert.equal(await at('.record-changed').count(),2);
   await verify('edit');
   await find('trains');
   await at('.record-discard').getByText('Keep Editing').click();
   await save.click();
   assert.equal(await at('.record-change').count(),2);await verify('review');
   await at('.record-prompt .record-save').click();
   await dialog.getByText(/Not saved\. If this player/).waitFor();
   assert.equal(await aliases.inputValue(),'Sunny\nSky');
   await save.click();
   await at('.record-prompt .record-save').click();
   await at('.po-saved').waitFor();
   assert.equal(writes.length,2);
   assert.equal(writes[1].expectedRevision,42);
   assert.deepEqual(writes[1].changes,{aliases:['Sunny','Sky'],kills:987654});
   const edit=key=>at('[data-edit="'+key+'"]');
   assert.equal(await at('.pr-pencil').count(),15);
   assert.equal(await at('[data-fact="Membership history"] .pr-pencil').count(),0);
   const language=at('[data-field=preferredLanguage]');
   assert.equal(await edit('preferredLanguage').count(),0);
   await at('[data-fact="Preferred language"]').getByText('Polski',{exact:true}).waitFor();
   await find('language');
   assert.equal(await page.evaluate(()=>document.activeElement.dataset.fact),'Preferred language');
   await at('.overview-edit').click();
   assert.equal(await language.count(),0);
   await at('[data-field=professionType]').selectOption('War Leader');
   const numeric={hqLevel:34,homeServer:1615,gamePower:345678912,vipLevel:19,strongestHeroPower:9876543};
   for(const [key,value] of Object.entries(numeric))await at('[data-field='+key+']').fill(String(value));
   await save.click();
   if(width===390)await at('.record-prompt').getByText('Win Win unlocked').waitFor();
   await at('.record-prompt .record-save').click();
   await at('.po-saved').waitFor();
   assert.deepEqual(writes.at(-1).changes,{...numeric,professionType:'War Leader'});
   const info=at('[data-help=aliases]');
   await info.scrollIntoViewIfNeeded();
   if(width<400)await info.tap();else await info.hover();
   await at('[role=tooltip]').getByText(/saved alias/).waitFor();
   await verify('help');
   if(width<400){
    await info.tap();
    await at('.pr-tooltip').waitFor({state:'hidden'});
   }else await page.keyboard.press('Escape');
   assert(await dialog.isVisible());
   await edit('aliases').click();
   assert(await aliases.evaluate(e=>e.matches(':focus')));
   assert(await save.isDisabled());
   await aliases.fill('Sun\nSierra');
   await verify('quick');
   await edit('server').click();
   await at('.record-discard').getByText('Keep Editing').click();
   assert.equal(await aliases.inputValue(),'Sun\nSierra');
   await save.click();
   await at('.record-prompt .record-save').click();
   await at('[data-fact="Nicknames / aliases"] .po-saved').waitFor();
   assert.deepEqual(writes.at(-1).changes,{aliases:['Sun','Sierra']});
   assert(await edit('aliases').evaluate(e=>e.matches(':focus')));
   await edit('power').click();
   await at('.pr-editor [data-field=power]').fill('177.25');
   await verify('metric');
   assert.equal(await dialog.evaluate(el=>el.scrollTop),0);
   await save.click();await at('.record-prompt .record-save').click();
   await at('.record-metrics .po-saved').waitFor();
   assert.deepEqual(writes.at(-1).changes,{power:177.25});
   await edit('alliance').click();
   await at('.pr-editor [data-field=alliance]').click();
   await at('.record-options').getByText('KOKO').click();
   await at('.pr-editor').getByText('Cancel').click();
   await at('.record-discard').getByText('Discard Changes').click();
   assert.equal(await at('[data-fact="Rank"],[data-fact="Alliance rank"],[data-fact="Portal rank"]').count(),0);
   assert.equal(await at('[data-fact="Member Rank"]').count(),1);
   assert.equal(await at('[data-fact="Member Rank"] dd > span').first().innerText(),rankLabel);
   await edit('allianceRank').click();
   assert.equal(await at('.pr-editor select').inputValue(),rankLabel);
   await at('.pr-editor').getByText(/Verified game ranks replace manual changes/).waitFor();
   await at('.pr-editor select').selectOption('R1');
   await verify('rank');
   await at('#record-tab-donations').click();
   await at('.record-discard').getByText('Discard Changes').click();
   await at('[data-help=donations]').focus();
   await at('[role=tooltip]').getByText(/weekly totals/).waitFor();
   await page.keyboard.press('Escape');
   await at('#record-tab-all').click();
   for(const language of ['ar','de','en']){
    assert(await page.evaluate(l=>window.NovaHubI18n.setLanguage(l),language));
    await verify(language);
    const help=at('[data-help="Membership history"]');
    await help.scrollIntoViewIfNeeded();
    await help.click();
    const tip=at('.pr-tooltip');
    await tip.waitFor();
    assert.equal((await tip.innerText()).startsWith('Shows when'),language==='en');
    await verify('history-'+language);
    await help.click();
    await tip.waitFor({state:'hidden'});
    await search.fill(await page.evaluate(()=>window.NovaHubI18n.t('Headquarters')));
    await search.press('Enter');
    assert.equal(await page.evaluate(()=>document.activeElement.dataset.field),'hqLevel');
    await at('.record-save-bar button:not(.record-save)').click();
   }
   await find('overview');
   if(width===1440){
    for(const size of [1024,900,768]){
     await page.setViewportSize({width:size,height:768});await verify('tablet'+size);
    }
   }
   // Outside NvSP the original manual editor remains available.
   Object.assign(player,{alliance:'KOKO',preferredLanguage:'en'});
   await page.reload();
   assert.equal(await openPlayer.locator('.profile-gender-marker').textContent(),'♀');
   await openPlayer.click();
   await edit('preferredLanguage').click();
   assert.equal(await language.inputValue(),'en');
   assert.equal(await language.locator('option').count(),width===390?12:13);
   await language.selectOption('fr');
   await verify('language');
   await save.click();
   await at('.record-prompt').getByText('Français',{exact:true}).waitFor();
   await at('.record-prompt .record-save').click();
   await at('[data-fact="Preferred language"] .po-saved').waitFor();
   assert.deepEqual(writes.at(-1).changes,{preferredLanguage:'fr'});
   await at('[data-fact="Preferred language"]').getByText('Français',{exact:true}).waitFor();
   await find('language');
   assert(await language.evaluate(e=>e.matches(':focus')));
   assert.equal(await language.inputValue(),'fr');
   await at('.record-save-bar button:not(.record-save)').click();
   if(width===390){
    // Player names are protected from translation. Adjacent controls and save feedback still localize.
    await page.goto('https://hub.test/alliance-hub.html#records');
    await page.getByRole('button',{name:'Open Summer Sky profile'}).waitFor();
    await page.evaluate(async()=>{
     const {drawMembers}=await import('./alliance-members.mjs?v=directory-ranks-1');
     const host=document.createElement('div');host.id='test-roster';document.body.prepend(host);
     const element=(tag,text)=>{const el=document.createElement(tag);if(text!=null)el.textContent=text;return el;};
     const member={name:'Rank',key:'sample',server:'1616',alliance:'NvSP',allianceRank:'R3'};
     drawMembers([member],host,{element,openProfile:()=>{},saveRank:async(p,next)=>{
      if(next==='R1')throw Error('Member Rank could not be verified. Refresh the roster before retrying.');
      return {...p,allianceRank:next};
     }});
     await window.NovaHubI18n.setLanguage('zh-CN');
    });
    const roster=page.locator('#test-roster'),field=roster.locator('.member-rank-select');
    const zh=JSON.parse(fs.readFileSync('locales/hub/zh-CN.json','utf8'));
    assert.equal(await roster.locator('.member-identity-text strong').textContent(),'Rank');
    assert.equal(await field.getAttribute('aria-label'),zh['Member Rank for ⟦0⟧'].replace('⟦0⟧','Rank'));
    await field.selectOption('R1');
    await roster.getByText(zh['Member Rank could not be verified. Refresh the roster before retrying.'],{exact:true}).waitFor();
    assert.equal(await field.inputValue(),'R3');
    await field.selectOption('R2');
    await roster.locator('.member-rank-status[data-error="false"]').waitFor();
    assert.equal(await field.inputValue(),'R2');
   }
   assert.deepEqual(errors,[]);
   await page.close();
   console.log('PASS: profile navigation, chart, table, edit, save retry and translations at '+width);
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

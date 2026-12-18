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
   const errors=[],saves=[],reads=[],profiles=[],designations=[],absences=[],discord=[];
   const member={id:'123456789012345678',display:'Snow',username:'snow',nickname:'Snow',global_name:'Snow Day',
    joined_at:'2026-01-14T00:00:00Z',roles:['Member'],role_ids:['1'],state:'approved',player_key:'main',
    revision:7,reachable:true,manual:{},overrides:{},alts:[player]};
   const admin={allowed:true,revision:3,writable:true,settings:{sync:false,nicknames:true},approvedOnly:true,
    players:[player,{...player,key:'main',name:'Main Player'}],accounts:[member],bans:[],
    catalog:[{id:'1',name:'Member'},{id:'2',name:'Scout',ownerAssignable:true,permissions:'0'}],
    events:[{subject:member.id,at:'2026-12-01',event:'set_role'},{subject:'someone-else',at:'2026-12-01',event:'settings'}]};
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
    if(body.action==='hub-access')return json({displayName:'Fixture',role:filtered?'r4':'master',accountsManage:!filtered,alliances:['NvSP']});
    if(body.kind==='member-absences'){
     if(body.action==='hub-content-list')return json({canEdit:true,records:absences,recorders:[{key:'leader',name:'Leader',rank:'R4'}]});
     assert.equal(body.operation,'save');assert.equal(body.playerKey,player.key);
     const record={...body,id:'sample-id',revision:1};absences.push(record);
     return json({ok:true,record});
    }
    if(body.action==='hub-passport-save')return json({discordProfile:{username:'snow',usernameRevision:1,version:'a',configured:true}});
    if(body.report==='discord-admin'){
     discord.push(body);
     if(body.command==='set_role'){
      member.role_ids.push('2');member.roles.push('Scout');
      return json({queued:'job'});
     }
     if(body.command==='progress')return json({outcome:'done'});
     if(body.command==='remove_alt')member.alts=[];
     if(body.command==='approve')Object.assign(member,{player_key:body.value.player,state:'approved'});
     return json(admin);
    }
    if(body.action==='player-search'&&body.directoryView){
     reads.push(body);
     const players=body.filter.children.every(f=>player[f.field]===f.value)?[player]:[];
     return json({players,totalCount:players.length});
    }
    if(body.kind==='r3-plus')designations.push(body);
    if(body.action==='profile'&&body.playerKey===player.key&&!body.operation){
     if(body.profileOperation==='player-tags'&&body.tagAction==='summary')return json({badges:[]});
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
   const absence=dialog.locator('.alert-away');
   assert.equal(await absence.count(),0);
   await dialog.locator('#record-tab-log').click();
   const tab=dialog.getByRole('tab',{name:'Absences',exact:true});
   await tab.click();
   assert.equal(await tab.evaluate(el=>el.previousElementSibling.dataset.key),'hr');
   const panel=dialog.getByRole('tabpanel',{name:'Absences'});
   const add=panel.getByRole('button',{name:'Add Absence',exact:true});
   await panel.getByText('No absences recorded for this member.').waitFor();
   await add.click();
   const editor=page.locator('.member-absence-dialog[open]');
   await editor.getByLabel('Recorded By').selectOption('leader');
   await editor.getByLabel('Absence reason').selectOption('Sick');
   if(process.env.PROFILE_PREVIEW)await page.screenshot({path:process.env.PROFILE_PREVIEW+'-absence-'+filtered+'.png'});
   await editor.getByText('Save Absence',{exact:true}).click();
   await editor.getByText('Saved Absences (1)').waitFor();
   await editor.getByLabel('Close availability').click();
   await absence.getByText('Away').waitFor();
   await panel.getByText('Away Now').waitFor();
   await panel.getByText('Sick').waitFor();
   if(process.env.PROFILE_PREVIEW)await page.screenshot({path:process.env.PROFILE_PREVIEW+'-history-'+filtered+'.png'});
   await add.click();
   await editor.getByRole('heading',{name:'Add Absence'}).waitFor();
   assert.equal(await editor.getByLabel('Recorded By').inputValue(),'');
   await editor.getByLabel('Close availability').click();
   await panel.getByRole('button',{name:'Edit',exact:true}).click();
   await editor.getByRole('heading',{name:'Edit Absence'}).waitFor();
   assert.equal(await editor.getByLabel('Absence reason').inputValue(),'Sick');
   await editor.getByLabel('Close availability').click();
   await dialog.locator('#record-tab-all').click();
   await absence.click();
   await panel.locator('.alert-destination').getByText('Sick').waitFor();
   assert.equal(await editor.isVisible(),false);
   for(const lang of ['es','ar','en']){
    assert(await page.evaluate(l=>window.NovaHubI18n.setLanguage(l),lang));
    assert(await dialog.locator('.player-body').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   }
   assert.equal(absences.length,1);
   await dialog.locator('#record-tab-discord').click();
   await dialog.locator('#pd-username:not([readonly])').waitFor();
   if(filtered){
    assert.equal(discord.length,0);
    assert.equal(await dialog.locator('.family-admin').count(),0);
   }else{
    const panel=dialog.locator('.fa-record');
    await panel.locator('.fa-held').getByText('Member',{exact:true}).waitFor();
    assert.equal(await panel.locator('[data-reviewing]').getAttribute('data-reviewing'),member.id);
    await panel.locator('.fa-discord-facts').getByText('Snow Day',{exact:true}).waitFor();
    assert.equal(await panel.getByText('Changed settings').count(),0);
    for(const width of [1366,390,320,1366]){
     await page.setViewportSize({width,height:870});
     assert(await dialog.locator('.player-body').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
     if(process.env.PROFILE_PREVIEW)await page.screenshot({path:process.env.PROFILE_PREVIEW+'-discord-'+width+'.png'});
    }
    await panel.locator('.fa-record-history>summary').click();
    await panel.getByText('Owner role change').waitFor();
    await panel.locator('.fa-record-history>summary').click();
    await panel.getByText('Manage roles',{exact:true}).click();
    if(process.env.PROFILE_PREVIEW)await page.screenshot({path:process.env.PROFILE_PREVIEW+'-roles.png'});
    await page.getByRole('button',{name:'Add Scout'}).click();
    await page.getByRole('button',{name:'Add role',exact:true}).click();
    await panel.locator('.fa-held').getByText('Scout').waitFor();
    const edits=discord.filter(x=>x.command==='set_role');
    assert.equal(edits.length,1);assert.equal(edits[0].id,member.id);assert.equal(edits[0].revision,7);
    assert.equal(edits[0].value.change.roleId,'2');
    await panel.getByText('Edit links',{exact:true}).click();
    await panel.getByRole('button',{name:'Remove alt'}).click();
    await page.locator('dialog.fa-popup[open]').getByRole('button',{name:'Remove alt'}).click();
    await panel.getByText('No Discord account linked').waitFor();
    assert.equal(await panel.locator('[data-reviewing]').count(),0);
    Object.assign(member,{player_key:null,state:'unmatched'});
    await panel.getByRole('button',{name:'Refresh',exact:true}).click();
    await panel.locator('.fa-box:not([inert])').waitFor();
    await panel.getByLabel('Find Discord member').fill('snow');
    await panel.locator('.fa-match').click();
    await panel.getByText('Approve & link').click();
    const confirm=page.locator('dialog.fa-popup[open]');
    assert(await confirm.getByText('Approve link',{exact:true}).isDisabled());
    await confirm.locator('input[type=checkbox]').check();
    await confirm.getByText('Approve link',{exact:true}).click();
    await panel.getByText('Edit links',{exact:true}).waitFor();
    assert.equal(discord.find(x=>x.command==='approve').value.player,player.key);
   }
   await dialog.locator('#record-tab-all').click();
   await dialog.locator('.overview-edit').click();
   await dialog.locator('.record-save-bar').getByText('Cancel').click();
   await dialog.locator('.overview-edit').waitFor();
   assert.equal(profiles.length,filtered?1:2); // Reload once after Discord links change.
   await dialog.locator('.overview-edit').click();
   const input=dialog.getByLabel('Alliance',{exact:true});
   await input.click();
   await dialog.getByRole('option',{name:'BaDa'}).waitFor();
   if(process.env.PROFILE_PREVIEW)await page.screenshot({path:process.env.PROFILE_PREVIEW+'-picker-'+filtered+'.png'});
   await input.press('Escape');
   await input.fill('New team');
   await dialog.getByRole('option',{name:/Add.*New team/}).click();
   const review=dialog.locator('.record-save-bar .record-save');
   await review.click();
   const popup=dialog.locator('dialog.overview-confirm[open]');
   await popup.getByText('New alliance').waitFor();
   await popup.getByRole('button',{name:'Back to editing'}).click();
   assert.equal(await input.inputValue(),'New team');
   assert.equal(saves.length,0);
   await input.fill('bada');
   if(filtered){await input.press('ArrowDown');await input.press('Enter');}
   else await dialog.getByRole('option',{name:'BaDa'}).click();
   await review.click();
   await popup.getByText('BaDa',{exact:true}).waitFor();
   if(process.env.PROFILE_PREVIEW)await page.screenshot({path:process.env.PROFILE_PREVIEW+'-confirm-'+filtered+'.png'});
   assert(await popup.evaluate(el=>el.matches(':modal')));
   for(const lang of ['ar','de','en']){
    assert(await page.evaluate(l=>window.NovaHubI18n.setLanguage(l),lang));
    assert(await popup.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    assert.equal(await popup.locator('bdi').last().innerText(),'BaDa');
   }
   await popup.getByRole('button',{name:'Confirm & save'}).click();
   await dialog.locator('.player-header').getByText(/\[BaDa\]/).waitFor();
   await dialog.locator('.overview-edit').waitFor();
   assert.equal(await dialog.locator('#record-tab-absences').count(),0);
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
   console.log('Player tools passed',filtered?'with R4 access and alliance filter':'with Discord admin access and name search');
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

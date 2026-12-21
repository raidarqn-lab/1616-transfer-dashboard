// Run from the repository root. All page and API requests use local fixtures.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true});
 try{
  for(const width of [1440,390,320]){
   const mobile=width<700;
   const page=await browser.newPage({viewport:{width,height:mobile?844:950},reducedMotion:'reduce'});
   const errors=[],writes=[];
   page.setDefaultTimeout(6000);
   page.on('pageerror',e=>errors.push(e.message));
   await page.addInitScript(dark=>{
    sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'fixture',leaderEmail:'officer6@example.invalid',role:'master'}}));
    localStorage.setItem('nova-portal-language','en');
    localStorage.setItem('nova-portal-theme',dark?'dark':'light');
   },width===390);
   const names=['Aurora Vale','Atlas','Blue Jay','Cinder','Echo ★','Juniper','Kestrel','Nova Ray','Orion','Péarla','Solstice','Wilder','Zara','Theo','Silver Fox'];
   const staff=names.map((displayName,i)=>({displayName,email:'officer'+i+'@example.invalid',role:i===6?'master':i===1?'alliance_admin':'r4',
    alliances:i===2?['WaE']:i%6===0?['NvSP','NvEM']:['NvSP'],status:i>12?'revoked':'active',bounties:i%3===0,events:i%4===0,
    announcements:i%5===1,transferAccess:i%2===0&&i<=12,accountsManage:i===6,accessVersion:'initial',leadershipAdmin:i===8}));
   const accounts=staff.map(({email,displayName},i)=>({playerKey:i===3?null:'p'+i,targetEmail:email,playerName:displayName,
    alliance:i===2?'WaE':'NvSP',username:i===4?null:displayName.split(' ')[0].toLowerCase(),state:i===4?'needs_setup':i===5?'disabled':'active',
    id:i===4?null:'member'+i,version:4,leadership:true}));
   let fail=false,delegate=false,regular=false;
   await page.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.hostname==='hub.test'){
     const file=path.resolve('.'+url.pathname);
     if(!file.startsWith(process.cwd()+path.sep)||!fs.existsSync(file))return route.abort();
     return route.fulfill({path:file});
    }
    if(req.method()==='OPTIONS')return route.fulfill({headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST'}});
    if(req.method()!=='POST')return route.abort();
    const json=(data,status=200)=>route.fulfill({status,json:data,headers:{'Access-Control-Allow-Origin':'*'}});
    const body=req.postDataJSON(),item=staff.find(s=>s.email===body.email);
    if(body.action==='hub-access'&&regular)return json({displayName:'Juniper',role:'r4',accountsManage:false,leadershipAdmin:false,alliances:['NvSP']});
    if(body.action==='hub-access'&&delegate)return json({displayName:'Orion',role:'r4',accountsManage:false,leadershipAdmin:true,alliances:['NvSP']});
    if(body.action==='hub-access')return json({displayName:'Kestrel',role:'master',accountsManage:true,alliances:['NvSP']});
    if(body.action==='hub-staff-list')return json({staff:delegate?staff.filter(s=>s.role!=='master'&&!s.leadershipAdmin):staff});
    if(body.action==='hub-login-search')return json({accounts:accounts.filter(a=>a.targetEmail===body.query)});
    if(body.action==='hub-login-roster')return json({accounts:accounts.filter(a=>a.playerKey&&a.alliance==='NvSP')});
    if(body.profileOperation==='admin-identities-list')return json(staff.map((s,i)=>({...s,playerName:accounts[i]?.playerName,playerKey:accounts[i]?.playerKey})));
    if(body.action==='hub-leader-invite-list')return json([{name:'Night Owl',rank:'R4',playerKey:'p99'}]);
    if(body.action==='hub-leader-invite-create'){writes.push(body);return json([{name:'Night Owl',token:'offline-sample'}])}
    if(body.action==='hub-login-disable'){
     writes.push(body);
     accounts.find(a=>a.id===body.accountId).state='disabled';
     return json({ok:true});
    }
    if(['hub-login-invite','hub-login-linked-reset'].includes(body.action)){
     writes.push(body);
     return json({ok:true,playerName:'Wilder',username:body.username,temporaryPassword:'fixture-only'});
    }
    if(body.action==='hub-staff-save'){
     if(fail)return json({error:'Fixture unavailable'},503);
     writes.push(body);
     const patch={...body,status:body.hubAccess?'active':'revoked',accessVersion:'v'+writes.length};
     if(item)Object.assign(item,patch);
     else staff.push({...patch,displayName:'New officer'});
     return json({ok:true});
    }
    if(body.action==='hub-staff-delete'){
     if(Object.entries(body.expectedAccess).some(([email,row])=>staff.find(s=>s.email===email)?.accessVersion!==row.version))
      return json({ok:false,conflict:true});
     writes.push(body);
     for(let i=staff.length-1;i>=0;i--)if(Object.hasOwn(body.expectedAccess,staff[i].email))staff.splice(i,1);
     return json({ok:true});
    }
    if(['hub-staff-revoke','hub-staff-restore'].includes(body.action)){
     writes.push(body);
     item.status=body.action==='hub-staff-restore'?'active':'revoked';
     item.leadershipAdmin=false;
     if(body.revokeTransfer)item.transferAccess=false;
     return json({ok:true});
    }
    return json([]);
   });
   const at=selector=>page.locator(selector);
   const click=selector=>at(selector).click();
   const roster=name=>at('.la-row').filter({hasText:name}).click();
   const overflow=async()=>{
    await page.evaluate(()=>document.fonts.ready);
    const spills=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('.la-ui,.la-card,.la-layout,.la-editor,.la-person,.la-actions,.la-options,.la-summary,.la-mast,.la-footer')]
     .filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+2).map(n=>[n.className,n.clientWidth,n.scrollWidth]));
    assert.deepEqual(spills,[]);
   };
   const shot=async name=>{
    await overflow();
    if(process.env.LEADERSHIP_PREVIEW)await page.screenshot({path:process.env.LEADERSHIP_PREVIEW+'-'+name+'-'+width+'.png'});
   };
   await page.goto('https://hub.test/alliance-hub.html#admin');
   await at('.la-row').first().waitFor();
   if(mobile){await shot('roster');await roster(names[0])}
   await at('#la-member-info').getByText('@aurora').waitFor();
   await shot('access');
   assert(await at('#hub-save-access').isDisabled());
   await click('#la-tags');
   await click('[data-key="wae"]');
   await click('#la-done');
   await at('#hub-events').focus();
   await page.keyboard.press('Space');
   await click('#hub-transfer');
   await click('#hub-save-access');
   await at('#la-review').getByText('NvSP, BaDa, WaE',{exact:true}).waitFor();
   assert.equal(await at('#la-review dt').count(),3);
   await shot('review');
   await page.keyboard.press('Escape');
   if(mobile)await page.keyboard.press('Escape');
   else await roster('Atlas');
   await at('#la-review').getByText('Discard unsaved changes?').waitFor();
   await page.keyboard.press('Escape');
   assert.equal(writes.length,0);
   await click('#hub-save-access');
   fail=true;
   await click('#la-review .primary');
   await at('#la-review').getByText('Fixture unavailable').waitFor();
   fail=false;
   await click('#la-review .primary');
   await at('#la-review').waitFor({state:'detached'});
   assert.deepEqual(writes[0],{action:'hub-staff-save',email:staff[0].email,role:'r4',alliances:['NvSP','NvEM','WaE'],bounties:true,events:false,announcements:false,transferAccess:false,accountsManage:false,hubAccess:true,leadershipAdmin:false,expectedVersion:'initial'});
   if(mobile)await roster(names[0]);
   await at('#la-member-actions button').waitFor();
   await click('#la-member-actions button');
   await click('#la-manage .la-revoke');
   await click('#la-review .la-danger');
   await at('#la-review').waitFor({state:'detached'});
   assert.deepEqual(writes.at(-1),{action:'hub-login-disable',accountId:'member0'});
   if(mobile&&!(await at('#admin-leader-dialog').isVisible()))await roster(names[0]);
   await at('#la-member-info').getByText('Password disabled').waitFor();
   if(mobile)await page.keyboard.press('Escape');
   await roster('Kestrel');
   assert(await at('#hub-role').isDisabled());
   assert(await at('#hub-revoke').isHidden());
   assert(await at('#hub-delete').isHidden());
   for(const id of ['hub-enabled','hub-admin','hub-transfer','hub-events'])assert(await at('#'+id).isDisabled());
   if(mobile)await page.keyboard.press('Escape');
   await roster('Echo');
   await at('#la-member-actions').getByText('Create Invitation').click();
   await at('.member-invitation-dialog[open]').getByText('Echo ★').waitFor();
   await page.keyboard.press('Escape');
   if(mobile)await page.keyboard.press('Escape');
   await roster('Atlas');
   await click('#hub-revoke');
   await click('#la-review .la-danger');
   await at('#la-review').waitFor({state:'detached'});
   assert.equal(writes.at(-1).action,'hub-staff-revoke');
   if(mobile)await roster('Atlas');
   assert(await at('#hub-events').isDisabled());
   await click('#hub-revoke');
   await click('#la-review .primary');
   await at('#la-review').waitFor({state:'detached'});
   assert.equal(writes.at(-1).action,'hub-staff-restore');
   await at('#hub-staff-filter').fill('nobody');
   assert.equal(await at('.la-row').count(),0);
   await click('#la-add');
   await at('#leader-login-email').fill('OFFICER0@example.invalid');
   await click('#hub-save-access');
   assert.equal(await at('#leader-login-email').evaluate(n=>n.validity.customError),true);
   await at('#leader-login-email').fill('New@Example.invalid');
   await click('#hub-save-access');
   await click('#la-review .primary');
   await at('#la-review').waitFor({state:'detached'});
   assert.equal(writes.at(-1).email,'new@example.invalid');
   assert.equal(writes.at(-1).transferAccess,false);
   await click('#la-invite');
   await click('.la-invite-row button');
   await click('.la-result button.primary');
   await at('.la-result input').waitFor();
   assert.equal(writes.at(-1).playerKey,'p99');
   await page.keyboard.press('Escape');
   await click('#la-names');
   await at('#admin-identities details').first().waitFor();
   await page.keyboard.press('Escape');
   await roster(names[0]);
   for(const lang of ['es','de','ar','zh-CN','zh-TW','vi','pt','ko','fr','en']){
    await page.evaluate(lang=>window.NovaHubI18n.setLanguage(lang),lang);
    assert.equal(await at('html').getAttribute('lang'),lang);
    assert.equal(await at('#hub-account-email').textContent(),names[0]);
    if(lang==='ar')await shot('rtl');
    await overflow();
   }
   staff[0].events=true;
   await click('#hub-events');
   assert(await at('#hub-delete').isDisabled());
   await click('#hub-save-access');
   await click('#la-review .primary');
   await at('#la-review').getByText('This record changed. Refresh before saving.').waitFor();
   assert.equal(writes.length,6);
   await page.keyboard.press('Escape');
   await click('#la-reset');
   if(mobile)await page.keyboard.press('Escape');
   await click('#la-refresh');
   await at('#la-refresh:enabled').waitFor();
   if(mobile)await roster(names[0]);
   await click('#hub-admin');
   await click('#hub-save-access');
   await at('#la-review dt').getByText('Admin',{exact:true}).waitFor();
   await click('#la-review .primary');
   await at('#la-review').waitFor({state:'detached'});
   assert.equal(writes.at(-1).leadershipAdmin,true);
   assert.equal(writes.at(-1).accountsManage,false);
   await click('[data-filter="admin"]');
   assert.equal(await at('.la-row').count(),3);
   await roster(names[0]);
   await click('#hub-transfer');
   await click('#hub-enabled');
   assert(await at('#hub-admin').isDisabled());
   await click('#hub-save-access');
   assert.equal(await at('#la-review dt').count(),3);
   await click('#la-review .primary');
   await at('#la-review').waitFor({state:'detached'});
   assert.equal(writes.at(-1).leadershipAdmin,false);
   assert.equal(writes.at(-1).hubAccess,false);
   assert.equal(writes.at(-1).transferAccess,true);
   await click('[data-filter="transfer"]');
   await roster(names[0]);
   await click('#hub-revoke');
   await at('#la-review dt').getByText('Transfer Portal',{exact:true}).waitFor();
   await click('#la-review .la-danger');
   await at('#la-review').waitFor({state:'detached'});
   assert.equal(writes.at(-1).revokeTransfer,true);
   // One person, two password credentials, two Google grants and one roster record.
   const primary=staff[11],account=accounts[11];
   Object.assign(primary,{playerKey:account.playerKey,playerName:'Wilder',primaryLogin:primary.email,username:account.username,
    rosterRank:'R3',r3Plus:true,rosterAlliance:'NvSP',linkedPassword:{id:'linked',username:'helper',active:true,
    accountType:'applicant_messenger',version:6,playerKey:account.playerKey,playerName:'Wilder'}});
   for(const email of ['alias@example.invalid','roster-example@members.join1616.invalid']){
    staff.push({...primary,email});
    accounts.push({...account,targetEmail:email,playerKey:null});
   }
   if(mobile&&await at('#admin-leader-dialog').isVisible())await page.keyboard.press('Escape');
   await click('[data-filter="active"]');
   await click('#la-refresh');
   await at('#la-refresh:enabled').waitFor();
   await at('#hub-staff-filter').fill('helper');
   assert.equal(await at('.la-row').count(),1);
   assert.match(await at('.la-row').innerText(),/R3\+/);
   if(mobile)await roster('Wilder');
   await at('#la-extra-password button').waitFor();
   assert.equal(await at('.la-login').count(),3);
   await shot('linked');
   await at('.la-login').filter({hasText:'alias@'}).click();
   assert(await at('#hub-role').isHidden());
   assert(await at('#hub-delete').isHidden());
   await at('.la-login').first().click();
   await at('#la-member-actions button').first().waitFor();
   await at('#la-member-actions .primary').waitFor();
   for(const [button,username,action] of [['#la-member-actions .primary','wilder','hub-login-invite'],['#la-extra-password button','helper','hub-login-linked-reset']]){
    await click(button);
    const popup=at('.member-invitation-dialog[open]');
    const input=popup.locator('[name=username]');
    assert.equal(await input.inputValue(),username);
    assert(await input.evaluate(node=>node.readOnly));
    await popup.locator('[data-generate]').click();
    await popup.locator('textarea').waitFor();
    assert.equal(writes.at(-1).action,action);
    assert.equal(writes.at(-1).username,username);
    assert.equal(writes.at(-1).accountId,username==='helper'?'linked':undefined);
    assert.equal(writes.at(-1).version,username==='helper'?6:4);
    await popup.locator('[data-close]').click();
    await at('#la-extra-password button').waitFor();
   }
   const countBefore=writes.length;
   await click('#hub-delete');
   for(const label of [primary.email,'alias@example.invalid','@helper','@wilder']){
    await at('#la-review .la-delete-logins').getByText(label,{exact:true}).waitFor();
   }
   assert.equal(await page.evaluate(()=>document.activeElement.textContent),'Cancel');
   await shot('delete');
   for(const [lang,label] of [['de','Endgültig löschen'],['ar','حذف نهائي'],['en','Delete permanently']]){
    await page.evaluate(lang=>window.NovaHubI18n.setLanguage(lang),lang);
    await page.getByRole('button',{name:label,exact:true}).waitFor();
    await at('#la-review .la-delete-logins').getByText('@helper',{exact:true}).waitFor();
    await overflow();
   }
   await page.keyboard.press('Escape');
   assert.equal(writes.length,countBefore);
   await click('#hub-delete');
   staff.at(-1).accessVersion='changed';
   await click('#la-review .la-danger');
   await at('#la-review').getByText('This record changed. Refresh before saving.').waitFor();
   assert.equal(writes.length,countBefore);
   await page.keyboard.press('Escape');
   if(mobile)await page.keyboard.press('Escape');
   await click('#la-refresh');
   await at('#la-refresh:enabled').waitFor();
   if(mobile)await roster('Wilder');
   await click('#hub-delete');
   await click('#la-review .la-danger');
   await at('#la-review').waitFor({state:'detached'});
   assert.equal(writes.at(-1).action,'hub-staff-delete');
   assert.equal(writes.at(-1).confirmed,true);
   assert.equal(writes.at(-1).email,primary.email);
   assert.equal(Object.keys(writes.at(-1).expectedAccess).length,3);
   assert.equal(writes.at(-1).expectedAccess['roster-example@members.join1616.invalid'].version,'changed');
   assert.equal(writes.at(-1).expectedAccess[primary.email].linkedUsername,'helper');
   assert.equal(await at('.la-row').count(),0);
   await at('#la-status').getByText('Leadership access deleted.').waitFor();
   await at('#hub-staff-filter').fill('');
   await click('[data-filter="revoked"]');
   await roster('Theo');
   await shot('revoked');
   await click('#hub-delete');
   await click('#la-review .la-danger');
   await at('#la-review').waitFor({state:'detached'});
   assert.equal(writes.at(-1).action,'hub-staff-delete');
   assert.equal(writes.at(-1).email,'officer13@example.invalid');
   assert.equal(await at('.la-row').filter({hasText:'Theo'}).count(),0);
   assert.equal(accounts[13].state,'active');
   delegate=true;
   await page.goto('https://hub.test/alliance-hub.html?adminTab=members#admin');
   await at('.la-row').first().waitFor();
   assert.equal(await at('.la-row').filter({hasText:'Kestrel'}).count(),0);
   await roster('Atlas');
   for(const sel of ['#hub-delete','#la-member-card','#la-admin-card','#la-names','#la-add','#la-invite','#admin-category-members','#hub-sub-admin [data-hub-tab="discord"]'])assert(await at(sel).isHidden(),sel);
   await click('#hub-transfer');
   await click('#hub-save-access');
   await click('#la-review .primary');
   await at('#la-review').waitFor({state:'detached'});
   assert.equal(writes.at(-1).transferAccess,true);
   assert.equal(writes.at(-1).leadershipAdmin,false);
   regular=true;
   await page.goto('https://hub.test/alliance-hub.html?regular#admin');
   await at('[data-section="overview"]:not([hidden])').waitFor({state:'attached'});
   assert(await at('[data-hub-group="admin"]').isHidden());
   assert.equal(await at('.la-row').count(),0);
   assert.deepEqual(errors,[]);
   console.log('Leadership workflows passed at '+width);
   await page.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

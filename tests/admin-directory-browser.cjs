// Run at the portal root with Playwright. No network or real account changes.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const preview=process.env.ADMIN_PREVIEW;
const names=['Aurora Vale','Caldera','Blue Jay','Nova ✦ Raven','Atlas','Fern','Echo','Horizon','Luna','Marigold','River','Skye','Vega','West','Willow','Zenith'];
const roster=names.map((playerName,i)=>({playerName,playerKey:'p'+i,id:i%4?'test'+i:null,username:i%4?'user_'+i:null,
 state:i%4?i===7?'disabled':'active':'needs_setup',temporary:i===3,version:2,submittedAt:i%3?'2026-12-'+String(19-i).padStart(2,'0')+'T10:44:00Z':null}));
const staff=names.slice(0,10).map((displayName,i)=>({displayName,email:'staff'+i+'@example.invalid',playerKey:'p'+i,role:i===3?'master':'r4',
 rosterRank:i===1?'R2':'R4',rosterAlliance:'NvSP',alliances:['NvSP'],status:i===9?'revoked':'active',accountsManage:i===3,
 bounties:i%2===0,events:i%3===0,announcements:i===1,transferAccess:i===4}));
const entries=names.slice(0,6).map((name,i)=>({name,id:'entry'+i,playerKey:i===2?null:'p'+i,currentAlliance:'NvSP',server:'1616',
 status:i===4?'withdrawn':i===5?'joined':'waiting',masked:i===1,notes:[],revision:1,requestDate:'2026-12-1'+i}));
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{
  for(const width of [1440,390,320,920,1024]){
   const page=await browser.newPage({viewport:{width,height:width>600?1000:868},reducedMotion:'reduce',serviceWorkers:'block'});
   const errors=[],requests=[];
   let fail=false,conflict=false,delegate=false;
   const reminders={revision:1,settings:{review:true,conductor:true,vip:true,hold:true,topVS:true,topDonations:true},templates:{},allowed:true,
    players:roster.map(a=>({name:a.playerName,key:a.playerKey}))};
   page.on('pageerror',e=>errors.push(e.message));
   page.setDefaultTimeout(6000);
   await page.addInitScript(theme=>{
    sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'fixture',leaderEmail:'staff3@example.invalid',role:'master'}}));
    localStorage.setItem('nova-portal-language','en');
    localStorage.setItem('nova-portal-theme',theme);
   },width===390||width===920?'dark':'light');
   await page.route('**/*',route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.origin==='https://hub.test'){
     const source=path.resolve('.'+url.pathname);
     if(!source.startsWith(process.cwd()+path.sep)||!fs.existsSync(source)||!fs.statSync(source).isFile())return route.abort();
     return route.fulfill({path:source});
    }
    if(url.pathname.endsWith('/assets/nova-transparent.png'))return route.fulfill({path:'assets/sign-in/nova.webp'});
    if(!url.hostname.endsWith('.supabase.co'))return route.abort();
    const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST'};
    if(request.method()==='OPTIONS')return route.fulfill({headers});
    if(request.method()!=='POST')return route.abort();
    const json=(data,status=200)=>route.fulfill({json:data,headers,status});
    const body=request.postDataJSON();
    requests.push(body);
    if(body.action==='hub-access'&&delegate)return json({displayName:'Delegate',role:'r4',accountsManage:false,leadershipAdmin:true,alliances:['NvSP']});
    if(body.action==='hub-access')return json({displayName:'Kestrel',role:'master',accountsManage:true,alliances:['NvSP']});
    if(body.action==='hub-staff-list')return json({staff:delegate?staff.filter(row=>row.role!=='master'):staff});
    if(body.action==='hub-login-roster')return fail?json({error:'Fixture denied'},403):json({accounts:roster});
    if(body.action==='hub-login-search')return json({accounts:roster.map((a,i)=>({...a,targetEmail:staff[i]?.email}))});
    if(body.kind==='recruitment-waitlist')return json({entries,priorityOrder:entries.slice(0,4).reverse().map(e=>e.id),orderRevision:1,canEdit:true});
    if(body.report==='portal-reminders'){
     if(body.item){
      if(conflict||body.revision!==reminders.revision)return json({allowed:true,conflict:true});
      const group=body.item.endsWith('Draft')?'templates':'settings';
      reminders[group][body.item]=body.value;
      reminders.revision++;
     }
     return json(reminders);
    }
    if(body.action==='profile')return json({key:body.playerKey,details:{key:body.playerKey,name:'Atlas',alliance:'NvSP'},activity:[],hr:[]});
    return json([]);
   });
   const at=s=>page.locator(s);
   const click=s=>at(s).first().click();
   const open=key=>at('#hub-sub-admin [data-hub-tab="'+key+'"]').evaluate(n=>n.click());
   const shot=async name=>{
    await page.evaluate(()=>document.fonts.ready);
    await page.waitForTimeout(90);
    const spills=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('.ad-ui,.ad-counts button,.ad-tools,.hub-directory-grid,.hub-directory-grid tbody tr,.hub-directory-banner,.ad-progress,.ad-compose,.reminder-rule,.reminder-draft,.rw-toolbar,#admin-report')]
     .filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+3).map(n=>[n.className,n.scrollWidth,n.clientWidth]));
    if(preview)await page.screenshot({path:path.join(preview,name+'-'+width+'.png')});
    assert.deepEqual(spills,[],name+' at '+width+' '+JSON.stringify(spills));
   };
   await page.goto('https://hub.test/alliance-hub.html?#admin');
   await at('.la-row').first().waitFor();
   await at('#la-member-actions button').first().waitFor({state:'attached'});
   assert.equal(requests.filter(r=>r.action==='hub-login-roster').length,1);
   await shot('leaders');
   if(width===1440){
    const fields=await at('.la-fields :is(#hub-role,#la-tags)').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect()));
    assert.equal(fields.length,2);
    assert.ok(Math.abs(fields[0].bottom-fields[1].bottom)<2,'Role and alliance controls are aligned');
    assert.match(await at('.la-person').first().evaluate(n=>getComputedStyle(n,'::before').backgroundImage),/admin-landscapes/);
   }
   const menu=at('#hub-sub-admin button svg');
   assert.equal(await menu.count(),8);
   assert.ok(await menu.evaluateAll(nodes=>nodes.every(svg=>
    getComputedStyle(svg).backgroundImage==='none'&&
    [...svg.children].some(shape=>getComputedStyle(shape).display!=='none')
   )), 'Admin uses the standard sidebar line icons');
   assert.match(await at('#admin-category-leadership .ad-pin').evaluate(el=>getComputedStyle(el).backgroundImage),/admin-insignia\.svg/);
   if(width===1440){
    const panel=at('#hub-save-access');
    const rect=await panel.boundingBox();
    assert.ok(rect.y+rect.height<=1000,'The review action must stay in view');
   }
   await click('#hub-tutorial');
   await click('[data-tutorial="8"]');
   await at('.nt-description').getByText(/Compare logins/).waitFor();
   await at('#nt-language').selectOption('ar');
   await at('.nova-tutorial[dir=rtl] .nt-description').waitFor();
   await click('[data-tutorial=next]');
   await at('.nova-tutorial').waitFor({state:'detached'});
   await click('#admin-category-leadership [data-filter=review]');
   assert.equal(await at('.la-row').count(),1);
   await click('#admin-category-leadership [data-filter=active]');
   await click('#admin-category-leadership [data-ad-view=table]');
   await at('.ad-permissions').waitFor();
   await at('#admin-category-leadership .ad-sort').selectOption('name');
   await shot('permissions');
   await click('.ad-permissions .ad-link');
   await at('#admin-leader-dialog[open]').waitFor();
   await page.keyboard.press('Escape');
   await click('#admin-category-leadership .ad-export');
   await at('#admin-report').waitFor();
   assert.doesNotMatch(await at('#admin-report').innerText(),/@|staff3|Aurora|user_/);
   await shot('report');
   if(width===1440){
    for(const ext of ['xlsx','pdf','png','jpg']){
     const download=page.waitForEvent('download');
     await at('.ad-formats button').nth(['xlsx','pdf','png','jpg'].indexOf(ext)).click();
     const file=await download;
     assert.ok(file.suggestedFilename().endsWith('.'+ext));
     const data=fs.readFileSync(await file.path());
     assert.equal(data.subarray(0,2).toString('hex'),{xlsx:'504b',pdf:'2550',png:'8950',jpg:'ffd8'}[ext]);
     if(preview)await file.saveAs(path.join(preview,'summary.'+ext));
    }
   }
   await page.keyboard.press('Escape');
   await open('members');
   await at('.ad-members tbody tr').first().waitFor();
   assert.equal(new URL(page.url()).searchParams.get('adminTab'),'members');
   assert.equal(await at('.ad-members tbody tr').count(),12);
   await shot('members');
   assert.ok(await at('.ad-intake strong').evaluateAll(nodes=>nodes.every(el=>el.clientHeight<32 && el.scrollWidth<=el.clientWidth+1)),'Each roster count fits on one line');
   await click('.member-intake-admin [data-filter=temporary]');
   assert.equal(await at('.ad-members tbody tr').count(),1);
   await click('.member-intake-admin [data-filter=all]');
   await click('.intake-admin-heading button:last-child');
   await at('.ad-lookup[open] input').fill('user_2');
   await click('.ad-lookup form button');
   await at('.ad-lookup .member-account-row').first().waitFor();
   await page.keyboard.press('Escape');
   await click('.ad-members .ad-link');
   await at('#directory-profile[open]').waitFor();
   assert.equal(requests.filter(body=>body.action==='profile').at(-1).playerKey,'p4');
   await page.keyboard.press('Escape');
   await click('.ad-pages button:last-child');
   assert.equal(await at('.ad-members tbody tr').count(),4);
   await click('.member-intake-admin [data-filter=disabled]');
   assert.equal(await at('.ad-members tbody tr').count(),1);
   await click('.ad-members td:last-child button');
   await at('.member-invitation-dialog[open]').getByText('Restore access & set password').waitFor();
   const invitation=at('.member-invitation-dialog[open]');
   const username=await invitation.locator('input[name=username]').boundingBox();
   const choice=await invitation.locator('select[name=passwordMode]').boundingBox();
   assert.ok(Math.abs(username.width-choice.width)<=2&&Math.abs(username.height-choice.height)<=2,'Invitation fields have equal dimensions');
   await shot('invitation');
   await page.keyboard.press('Escape');
   await click('.member-intake-admin [data-filter=all]');
   await at('#ad-member-query').fill('@user_7');
   assert.equal(await at('.ad-members tbody tr').count(),1);
   await at('#ad-member-query').fill('');
   await at('.member-intake-admin .ad-sort').selectOption('recent');
   assert.match(await at('.ad-members tbody tr').first().innerText(),/Caldera/);
   await click('[data-ad-view=cards]');
   await shot('cards');
   await click('.member-intake-admin .ad-export');
   await at('#admin-report').waitFor();
   assert.doesNotMatch(await at('#admin-report').innerText(),/@|staff3|Aurora|user_/);
   await page.keyboard.press('Escape');
   fail=true;
   await click('#ad-reload');
   await at('#ad-reload:enabled').waitFor();
   assert.equal(await at('.ad-members tbody tr').count(),0);
   assert.ok(await at('.member-intake-admin .ad-export').isDisabled());
   fail=false;
   await click('#ad-reload');
   await at('.ad-members tbody tr').first().waitFor();
   for(const lang of ['de','ar','en']){
    await page.evaluate(lang=>window.NovaHubI18n.setLanguage(lang),lang);
    await shot('localized-'+lang);
   }
   await open('game-reminders');
   const text=at('.reminder-compose textarea');
   await text.waitFor();
   await page.evaluate(()=>window.NovaHubI18n.setLanguage('de'));
   assert.match(await text.inputValue(),/Hallo \{player\}/);
   await page.evaluate(()=>window.NovaHubI18n.setLanguage('en'));
   await text.fill('Hi {player}!');
   await click('.reminder-recipients input');
   await at('.reminder-draft p').getByText('Hi Aurora Vale!').waitFor();
   const caption=at('#admin-category-game-reminders .reminder-heading .ad-caption');
   await caption.waitFor();
   assert.ok(await caption.evaluate(node=>{
    const header=node.closest('header').getBoundingClientRect();
    return header.width<=735 || node.getBoundingClientRect().right<=header.x+header.width*.56;
   }),'The reminder instructions stay clear of the bright part of the landscape');
   await page.evaluate(()=>scrollTo(0,0));
   await shot('game');
   await click('.reminder-selected');
   assert.equal(await at('.reminder-recipients input').count(),1);
   await click('.reminder-selected');
   assert.equal(await at('.reminder-recipients input').count(),roster.length);
   await open('portal-reminders');
   await at('.reminder-rule').first().waitFor();
   await shot('rules');
   await click('.reminder-density');
   assert.equal(await at('.reminder-rule p:visible').count(),0);
   await click('.reminder-density');
   assert.equal(await at('.reminder-rule p:visible').count(),14);
   for(const lang of ['fr','ar','en']){
    await page.evaluate(lang=>window.NovaHubI18n.setLanguage(lang),lang);
    await shot('rules-'+lang);
   }
   assert.equal(await at('.reminder-rule').count(),14);
   await click('.rule-categories [data-group="Train departures"]');
   assert.equal(await at('.reminder-rule:visible').count(),3);
   await click('.rule-categories [data-group=""]');
   await click('.ad-states [data-state=on]');
   assert.equal(await at('.reminder-rule:visible').count(),6);
   await at('.reminder-admin .ad-search input').fill('conductor');
   await click('.reminder-rule:visible [role=switch]');
   await at('.reminder-status').filter({hasText:'Saved'}).first().waitFor();
   assert.equal(reminders.settings.conductor,false);
   await open('game-reminders');
   assert.equal(await text.inputValue(),'Hi {player}!');
   assert.equal(await at('.reminder-recipients input:checked').count(),1);
   await click('.reminder-compose button.primary');
   await at('#admin-category-game-reminders .reminder-status').getByText('Saved').waitFor();
   assert.equal(reminders.templates.trainDraft,'Hi {player}!');
   await text.fill('a'.repeat(492)+'{player}');
   assert.ok(await at('.reminder-draft button').isDisabled());
   conflict=true;
   await click('.reminder-compose button.primary');
   await at('.reminder-status button').waitFor();
   assert.ok(await at('.reminder-compose button.primary').isDisabled());
   await click('.reminder-status button');
   await text.waitFor();
   assert.equal((await text.inputValue()).length,500);
   assert.equal(await at('.reminder-recipients input:checked').count(),1);
   await at('[data-hub-view=recruitment]').evaluate(n=>n.click());
   await at('.rw-player-toggle').first().waitFor();
   assert.equal(new URL(page.url()).searchParams.has('adminTab'),false);
   await shot('waiting');
   const otherRank=at('.rw-priority-index bdi');
   assert.ok(await otherRank.first().isVisible());
   assert.deepEqual(await otherRank.allTextContents(),['#4','#3','#2','#1']);
   await click('.rw-switch button:last-child');
   assert.equal(await at('.rw-card').first().getAttribute('data-id'),'entry3');
   assert.deepEqual(await otherRank.allTextContents(),['#4','#3','#2','#1']);
   await shot('priority');
   await click('.rw-switch button:first-child');
   await click('[data-stage=joined]');
   assert.equal(await at('.rw-card').count(),1);
   await click('[data-stage=withdrawn]');
   assert.equal(await at('.rw-card').count(),1);
   await click('[data-stage=waiting]');
   assert.equal(await at('.rw-card').count(),4);
   assert.equal(await at('.rw-direct').count(),2);
   if(width===1440){
    await click('.rw-direct');
    await at('#directory-profile[open]').waitFor();
    assert.equal(requests.filter(body=>body.action==='profile').at(-1).playerKey,'p0');
    await page.keyboard.press('Escape');
   }
   if(width<=600)assert.ok(await at('.rw-toolbar').evaluate(node=>node.clientHeight<225));
   await click('.rw-player-toggle');
   await at('.rw-detail-heading button').getByText('Open profile').waitFor();
   await shot('waitlist');
   await at('.rw-player-toggle').nth(1).click();
   await at('.rw-masked').waitFor();
   assert.equal(await at('.rw-card.is-open .rw-detail-heading button').count(),0);
   if(width===1440){
    delegate=true;
    const rosterReads=requests.filter(r=>r.action==='hub-login-roster').length;
    await page.goto('https://hub.test/alliance-hub.html?adminTab=members#admin');
    await at('.la-row').first().waitFor();
    await click('#la-meta .ad-link');
    await at('#directory-profile[open]').waitFor();
    assert.equal(requests.filter(r=>r.action==='hub-login-roster').length,rosterReads);
    assert.ok(await at('#admin-category-members').isHidden());
   }
   assert.deepEqual(errors,[]);
   console.log('Admin directories, reports, draft safety and waitlist passed at '+width);
   await page.close();
  }
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});

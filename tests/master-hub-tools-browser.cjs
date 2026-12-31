// Run from the portal root. Use local files and intercept every request before opening the Hub.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{
  for(const width of [1440,390]){
   const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
   let role='master',owner=false,delegate=false,allowRaid=false,raidReads=0;
   let legendReads=0,denyLegend=false;
   const errors=[];
   await ctx.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin==='https://hub.test'){
     const file=path.resolve('.'+url.pathname);
     if(!file.startsWith(process.cwd()+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.abort();
     return route.fulfill({path:file});
    }
    if(!url.hostname.endsWith('.supabase.co'))return route.abort();
    if(req.method()==='OPTIONS')return route.fulfill({headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST'}});
    if(req.method()!=='POST')return route.abort();
    const json=(data,status=200)=>route.fulfill({json:data,status,headers:{'Access-Control-Allow-Origin':'*'}});
    const body=req.postDataJSON();
    if(body.action==='hub-access')return json({displayName:'RaidARQN',role,accountsManage:owner,raidOnly:owner,leadershipAdmin:delegate,transferAccess:true,alliances:['NvSP']});
    if(body.action==='hub-staff-list')return json({staff:[{displayName:'Test Leader',email:'leader@example.invalid',role:'r4',alliances:['NvSP'],status:'active',accountsManage:false,leadershipAdmin:false,accessVersion:'sample'}]});
    if(body.action==='hub-login-roster')return json({accounts:[{playerKey:'fake',playerName:'Test member',id:'a',username:'member',state:'active',version:2}]});
    if(body.kind==='raid-only'){
     raidReads++;
     return allowRaid?json({allowed:true,tools:[]}):json({error:'Access denied'},403);
    }
    if(body.kind==='lw-field-legend'){
     legendReads++;
     assert.equal(body.action,'hub-content-list');
     if(denyLegend)return json({error:'Access denied'},403);
     return json({fields:[],codes:[],sources:[],suggestions:{fields:[],codes:[]},meta:{unique:0,contexts:0,version:'1',codes:0,inspected:'2026-01-01'}});
    }
    if(body.kind==='recruitment-waitlist')return json({entries:[],priorityOrder:[],orderRevision:1,canEdit:true});
    if(body.report==='portal-reminders')return json({allowed:true,settings:{},templates:{},players:[],revision:1});
    if(body.report==='discord-admin')return json({allowed:true,settings:{},accounts:[],catalog:[],events:[],players:[],bans:[],departures:[],revision:1});
    if(body.profileOperation==='player-tags')return json({canManage:true,tags:[],folders:[]});
    return json([]);
   });
   const page=await ctx.newPage();
   page.setDefaultTimeout(5000);
   page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)});
   await page.addInitScript(()=>{
    sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'fixture',leaderEmail:'test@example.invalid',role:'master'}}));
    localStorage.setItem('nova-portal-language','en');
    localStorage.setItem('nova-hub-pins:fixture',JSON.stringify(['raid-only/']));
   });
   const at=sel=>page.locator(sel);
   const goto=(id,destination)=>page.goto('https://hub.test/alliance-hub.html?case='+id+'#'+destination);
   const nav=async group=>{
    if(await at('#hub-panel').getAttribute('aria-expanded')==='false')await at('#hub-panel').click();
    const toggle=at('[data-hub-group="'+group+'"]');
    if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
   };
   const overview=()=>at('[data-section="overview"]:not([hidden])').waitFor({state:'attached'});
   const raidGroup=at('[data-hub-group="raid-only"]');
   const legend=at('#hub-sub-developer [data-hub-view="lw-field-legend"]');
   const openLegend=async()=>{
    await nav('developer');
    assert.deepEqual(await at('#hub-sub-developer button:visible').allTextContents(),['LW Fields Legend']);
    await legend.click();
    await at('#hub-field-legend #intro').waitFor();
    assert.equal(await at('#hub-field-legend header h2').textContent(),'LW Fields Legend');
    assert.equal(await page.title(),'Alliance Hub · LW Fields Legend');
    assert.equal(await legend.getAttribute('aria-current'),'page');
    assert.equal(new URL(page.url()).hash,'#lw-field-legend');
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
   };
   await goto('master','raid-only');
   await overview();
   assert(await raidGroup.isHidden());
   assert.equal(raidReads,0);
   await at('#hub-search:enabled').waitFor({state:'attached'});
   assert.equal(await at('#hub-favourites button').count(),0);
   await at('#hub-search').click();
   await at('#hub-find-tools').click();
   await at('#hub-query').fill('lw fields legend');
   const hit=at('#hub-hits [data-hit]').filter({hasText:'LW Fields Legend'});
   assert.equal(await hit.locator('small').textContent(),'Developer Tools');
   await at('#hub-search-close').click();
   await nav('admin');
   assert.equal(await at('#hub-sub-admin button:visible').count(),8);
   assert.equal(await at('#admin-tab-lw-field-legend,[data-hub-tab="lw-field-legend"]').count(),0);
   assert.equal(legendReads,0);
   await openLegend();
   for(const [tab,selector] of [
    ['members','.member-intake-admin tbody button'],
    ['leadership','.la-row'],
    ['tags','#tag-manager-admin .tg-manager h2'],
    ['portal-reminders','#admin-category-portal-reminders [role=switch]'],
    ['game-reminders','#admin-category-game-reminders textarea'],
    ['recruitment','#recruitment-waitlist .rw-empty']
   ]){
    await nav('admin');
    await at('#hub-sub-admin '+(tab==='recruitment'?'[data-hub-view="recruitment"]':'[data-hub-tab="'+tab+'"]')).click();
    await at(selector).first().waitFor();
    assert.equal(await at('#hub-field-legend > *').count(),0);
    if(tab==='leadership')for(const id of ['#la-admin-card','#la-names','#la-add','#la-invite'])assert(await at(id).isHidden());
   }
   for(const [id,view] of [['private','raid-discord'],['legacy&adminTab=discord','admin']]){
    await goto(id,view);
    await overview();
    assert(await raidGroup.isHidden());
    assert.equal(await at('#hub-sub-admin [data-hub-tab="discord"],.family-admin').count(),0);
    assert.equal(raidReads,0);
   }
   role='r4';delegate=true;
   await goto('delegate','admin');
   await at('.la-row').first().waitFor();
   await nav('admin');
   assert.deepEqual(await at('#hub-sub-admin button:visible').allTextContents(),['Leadership & Access']);
   assert(await raidGroup.isHidden());
   delegate=false;
   await goto('regular','admin');
   await overview();
   assert(await at('[data-hub-group="admin"]').isHidden());
   assert(await raidGroup.isHidden());
   await openLegend();
   assert.equal(legendReads,2);
   assert(await at('[data-section="admin"]').isHidden());
   await nav('news');
   await at('[data-hub-view="overview"]').click();
   await overview();
   assert.equal(await at('#hub-field-legend > *').count(),0);
   denyLegend=true;
   await nav('developer');
   await legend.click();
   await at('#hub-field-legend button').waitFor();
   assert.equal(await at('#hub-field-legend #intro').count(),0);
   denyLegend=false;
   await at('#hub-field-legend button').click();
   await at('#hub-field-legend #intro').waitFor();
   await goto('direct','lw-field-legend');
   await at('#hub-field-legend #intro').waitFor();
   assert.equal(await legend.getAttribute('aria-current'),'page');
   assert.equal(await at('[data-hub-group="developer"]').getAttribute('aria-expanded'),'true');
   assert.equal(legendReads,5);
   role='alliance_admin';
   await goto('legacy&adminTab=lw-field-legend','admin');
   await at('#hub-field-legend #intro').waitFor();
   assert.equal(await at('[data-hub-group="developer"]').getAttribute('aria-expanded'),'true');
   assert.equal(new URL(page.url()).hash,'#lw-field-legend');
   assert(!new URL(page.url()).searchParams.has('adminTab'));
   assert.equal(legendReads,6);
   role='member';
   await goto('no-leadership','lw-field-legend');
   await overview();
   assert(await legend.evaluate(link=>link.hidden&&link.closest('.hub-nav-group').hidden));
   assert.equal(legendReads,6);
   role='master';owner=allowRaid=true;
   await page.emulateMedia({reducedMotion:'no-preference'});
   await goto('owner-start','overview');
   await overview();
   await page.addStyleTag({content:'.ad-grid,.ad-heading,.ad-banner{display:none!important}'});
   await nav('admin');
   await at('#hub-sub-admin [data-hub-tab="members"]').click();
   const reset=page.getByRole('button',{name:'Reset / Invite',exact:true}).first();
   await reset.waitFor();
   await at('.member-intake-admin h1').waitFor();
   await reset.click();
   await at('.member-invitation-dialog[open]').waitFor();
   await page.keyboard.press('Escape');
   await goto('owner','raid-only');
   await at('#raid-tools h1').waitFor();
   assert.equal(raidReads,1);
   await at('#hub-favourites button').waitFor({state:'attached'});
   assert.equal(await at('#raid-tools h1').textContent(),'Raid Only');
   assert.equal(await at('#raid-tools button').count(),0);
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
   if(process.env.TEST_PREVIEW)await page.screenshot({path:process.env.TEST_PREVIEW+'/raid-'+width+'.png'});
   await nav('raid-only');
   await at('#hub-sub-raid-only [data-hub-view="raid-discord"]').click();
   await at('#admin-category-discord .family-admin .fa-head').waitFor();
   assert.equal(raidReads,2);
   assert.equal(await at('#admin-tab-discord').count(),0);
   if(process.env.TEST_PREVIEW)await page.screenshot({path:process.env.TEST_PREVIEW+'/discord-'+width+'.png'});
   await nav('admin');
   await at('#hub-sub-admin [data-hub-tab="leadership"]').click();
   await at('.la-row').first().waitFor();
   assert.equal(await at('#raid-tools h1').count(),0);
   allowRaid=false;
   await nav('raid-only');
   await at('#hub-sub-raid-only [data-hub-view="raid-discord"]').click();
   await overview();
   assert.equal(raidReads,3);
   assert.equal(await at('#hub-favourites button').count(),0);
   assert(await raidGroup.isHidden());
   assert.deepEqual(errors,[]);
   console.log('All Admin tools, delegate and regular navigation, private deep links and revocation passed at '+width);
   await ctx.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

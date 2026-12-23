// Run from the portal root. Invented fixtures only; every request is intercepted.
// CATALOG_FIXTURE can point at a private local answer, SHOTS at a folder for screenshots.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const sample={at:'2026-01-05T10:00:00Z',size:90000000,latest:{nova:'2026-01-05T09:00:00Z'},inbox:[{kind:'sample_list',state:'pending',count:3,last:'2026-01-05T09:00:00Z'}],reviews:[],
 tables:[{area:'nova_evidence_private',name:'portal_records',view:false,rows:12,bytes:81920,columns:[['key','text'],['email','text'],['key_hash','text']]},
  {area:'nova_evidence_private',name:'data_inbox',view:false,rows:3,bytes:8192,columns:[['kind','text']]},{area:'nova_scout_private',name:'brand_new',view:false,rows:0,bytes:8192,columns:[['id','bigint']]}],
 catalog:{tables:{portal_records:{d:['Sample directory','Beispielverzeichnis'],s:'h',t:'auto',w:[['records','List','Liste',1],['x:site','Card','Karte',0]]},data_inbox:{d:['Sample entry','Beispieleingang'],s:'m',t:'check',w:[],q:['Still used?','Noch genutzt?']}},
  columns:{key:['Sample key','Beispielschlüssel'],kind:['Kind of list','Art der Liste',1]},sources:{nova:{n:['Sample tool','Beispieltool'],a:['Tool','Tool'],d:['Uploads lists','Lädt Listen hoch']}},
  places:{'x:site':['Sample site','Beispielseite']},edges:[['s:nova','data_inbox','upload','Upload'],['data_inbox','portal_records','automatic','automatisch']],
  stages:[[['Source','Quelle'],['s:nova']],[['Entry','Eingang'],['data_inbox']],[['Main data','Hauptbestand'],['portal_records']]],
  terms:[{n:['Player ID','Spieler-ID'],k:'uid spielerid',re:'^key$',lead:'portal_records → key',x:[['portal_records','key']],h:['Hint','Hinweis']}],
  products:[[['Points','Punkte'],'ok','portal_records','There','Da']],ideas:[['sample','gap','none',['data_inbox'],['Sample idea','Why','What'],['Beispielidee','Warum','Was']]],fields:{}}};
const fixture=process.env.CATALOG_FIXTURE?JSON.parse(fs.readFileSync(process.env.CATALOG_FIXTURE,'utf8')):sample;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{
  await Promise.all([[1440,'de','dark'],[1280,'en','light'],[390,'de','light'],[390,'ar','dark']].map(async([width,lang,theme])=>{
   const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce',serviceWorkers:'block',hasTouch:width<700});
   const errors=[],saves=[];let role='master',leader=false,reads=0,fail=false,conflict=false;
   await ctx.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin==='https://hub.test'){
     const file=path.resolve('.'+url.pathname);
     if(!file.startsWith(process.cwd()+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.abort();
     return route.fulfill({path:file});
    }
    if(!url.hostname.endsWith('.supabase.co'))return route.abort();
    const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST'};
    if(req.method()==='OPTIONS')return route.fulfill({headers});
    if(req.method()!=='POST')return route.abort();
    const json=(data,status=200)=>route.fulfill({json:data,status,headers}),body=req.postDataJSON();
    if(body.action==='hub-access')return json({displayName:'Fixture',role,accountsManage:false,leadershipAdmin:leader,transferAccess:true,alliances:['NvSP']});
    if(body.kind==='data-catalog'){
     if(body.action==='hub-content-save'){
      saves.push(body);
      if(conflict)return json({error:'Someone else changed this entry. Reload to continue.'});
      return json({ok:true,review:body.state?{subject:body.subject,state:body.state,described:body.described,note:body.note,revision:body.revision+1,at:'2026-01-05T11:00:00Z',by:'Test Admin'}:null});
     }
     if(body.operation==='functions')return json({write:['sample_write'],read:['sample_read']});
     reads++;return fail?json({error:'Access denied'},403):json(fixture);
    }
    return json(['hub-content-list'].includes(body.action)?{posts:[],records:[],players:[]}:[]);
   });
   const page=await ctx.newPage();page.setDefaultTimeout(9000);
   page.on('pageerror',e=>errors.push(e.stack));
   await page.addInitScript(([lang,theme])=>{
    sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'fixture',leaderEmail:'test@example.invalid',role:'master'}}));
    localStorage.setItem('nova-portal-language',lang);localStorage.setItem('nova-portal-theme',theme);
   },[lang,theme]);
   const at=sel=>page.locator('[data-section="data-governance"] '+sel);
   const open=id=>page.goto('https://hub.test/alliance-hub.html?case='+id+'#data-governance');
   const view=name=>at('.dg-tabs [data-v="'+name+'"]').click();
   const fits=async label=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),label+' overflows at '+width);
   const shot=async name=>{if(process.env.SHOTS){await page.waitForTimeout(350);await page.screenshot({path:path.join(process.env.SHOTS,[width,lang,theme,name].join('-')+'.png')});}};

   await open('master');await at('.dg-facts').waitFor();
   await page.waitForFunction(()=>window.NovaHubI18n?.language===document.documentElement.lang||document.documentElement.lang.length>1);
   await shot('overview');await fits('overview');
   if(lang==='de')await page.getByText('Woher die Daten kommen').first().waitFor();
   await view('tables');await at('.dg-list').waitFor({state:'attached'});await fits('tables');
   if(width<700)await at('.dg-list [data-v="portal_records"]').click();
   await at('.dg-detail h3').first().waitFor();
   if(width>700){await at('.dg-col').first().scrollIntoViewIfNeeded();await page.waitForTimeout(200);await at('.dg-col').first().hover();await at('.dg-tip').waitFor();await shot('tables');await page.mouse.move(2,2);}
   else await shot('tables');
   await at('.dg-col').first().click();await at('.dg-panel').waitFor();await fits('column');
   await at('[data-act="functions"]').click();await page.getByText('sample_write').waitFor();
   if(width<700){await at('.dg-back').click();await at('.dg-list').waitFor();}

   await view('flow');await at('.dg-map path').first().waitFor({state:'attached'});await fits('flow');
   await at('.dg-node[data-v="data_inbox"]').click();
   assert.equal(await at('.dg-node[data-v="portal_records"]').evaluate(n=>n.classList.contains('on')),true);
   await shot('map');
   await at('[data-act="mode"][data-v="model"]').click();await at('canvas').waitFor();
   const pixels=()=>at('canvas').evaluate(c=>c.toDataURL().length+c.toDataURL().slice(-4000));
   const still=await pixels();await at('canvas').focus();await page.keyboard.press('ArrowRight');assert.notEqual(await pixels(),still);
   await shot('model');await fits('model');

   await view('check');await at('.dg-review').waitFor();
   const subject=await at('.dg-review').getAttribute('data-subject');
   await at('[data-act="review"][data-v="wrong"]').click();assert.equal(saves.length,0);
   await at('textarea').fill('Test note');await shot('check');await fits('check');
   await at('[data-act="review"][data-v="wrong"]').click();
   await page.waitForFunction(old=>document.querySelector('.dg-review')?.dataset.subject!==old,subject);
   assert.deepEqual([saves[0].subject,saves[0].note,saves[0].revision],[subject,'Test note',0]);
   conflict=true;await at('textarea').fill('Keep me');await at('[data-act="review"][data-v="question"]').click();
   await page.waitForFunction(()=>document.querySelector('.dg-review [role="status"]').textContent.length>12);
   assert.equal(await at('textarea').inputValue(),'Keep me');conflict=false;

   await view('ideas');await at('.dg-ideas').waitFor();await shot('ideas');await fits('ideas');
   await at('[data-act="idea"]').first().click();await at('[data-act="review"][data-v="wanted"]').click();
   await page.waitForFunction(()=>!document.querySelector('.dg-review [data-act="review"]:disabled')&&document.querySelectorAll('.dg-ideas>li:first-child .dg-tag').length>1);
   assert.equal(saves.at(-1).state,'wanted');
   await view('tools');await shot('tools');await fits('tools');
   await at('.dg-search input').fill('spielerid');await at('h3').first().waitFor();assert.ok(await at('.hit,[data-hit]').count());await shot('search');await fits('search');

   fail=true;await open('denied');await at('[data-act="reload"]').waitFor();fail=false;
   await at('[data-act="reload"]').click();await at('.dg-facts').waitFor();
   for(const [r,l] of [['r4',false],['r4',true],['alliance_admin',false]]){
    role=r;leader=l;reads=0;await open(r+l);
    await page.locator('[data-section="overview"]:not([hidden])').waitFor({state:'attached'});
    assert.equal(await page.locator('[data-hub-view="data-governance"]').evaluate(n=>n.hidden),true);
    assert.equal(reads,0);
   }
   assert.deepEqual(errors,[],width+' '+lang);
   await ctx.close();
  }));
  console.log('Data Governance browser checks passed');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

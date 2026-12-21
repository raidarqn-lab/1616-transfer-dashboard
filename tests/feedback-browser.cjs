// Local fixtures only. Set JOIN_ROOT when the two checkouts are not siblings.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const root=path.resolve(__dirname,'..'),join=path.resolve(process.env.JOIN_ROOT||path.join(root,'../Join1616'));
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN});
 try{
  for(const [width,lang,role] of [[1366,'en','reviewer'],[390,'ar','reviewer'],[360,'en','owner'],[390,'en','other']]){
   const page=await browser.newPage({viewport:{width,height:900}});
   page.setDefaultTimeout(4500);
   const errors=[],actions=[],queries=[];
   page.on('pageerror',e=>errors.push(e.stack));
   let confirmation='',manager=false,deleted=false;
   page.on('dialog',d=>d.type()==='prompt'?d.accept(confirmation):d.accept());
   const comments=[],reviewers=[{id:'first',name:'Player One'},{id:'second',name:'Player Two'},{id:'third',name:'Player Three'}];
   const report={priority:'normal',support:[],username:'tester',displayName:'Example',imageCount:2,id:12,reference:'BUG-12',revision:1,created:'2026-12-15T12:00:00Z',title:'Sample <b>private</b>',details:'Private example',area:'passport',author:'123456789012345678',notes:'',status:'review',assignee:null,published:null};
   let live=[],offline=true,buildRequests=0,imageRequests=0,denySecond=true;
   await page.addInitScript(lang=>{
    Object.defineProperty(window,'Translator',{configurable:true,value:{
     availability:async()=>'available',create:async()=>({translate:async t=>'Local translation '+t,destroy(){}})
    }});
    sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'fixture',leaderEmail:'fixture@example.invalid',role:'r4'}}));
    localStorage.setItem('nova-portal-language',lang);localStorage.setItem('nova-portal-theme',lang==='ar'?'dark':'light');
   },lang);
   await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(['hub.test','join.test'].includes(url.hostname)){
     const dir=url.hostname==='hub.test'?root:join;
     const file=path.resolve(dir,'.'+url.pathname);
     if(!file.startsWith(dir+path.sep)||!fs.existsSync(file))return route.abort();
     return route.fulfill({path:file});
    }
    if(url.hostname==='api.github.com'){
     buildRequests++;
     const runs=Array.from({length:22},(_,i)=>({run_number:100-i,head_sha:String(i).padStart(40,'0'),
      head_branch:'main',path:'dynamic/pages/pages-build-deployment',event:'dynamic',status:'completed',conclusion:'success',created_at:report.created}));
     return route.fulfill({json:{workflow_runs:runs},headers:{'Access-Control-Allow-Origin':'*'}});
    }
    if(req.method()==='OPTIONS')return route.fulfill({headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST'}});
    if(req.method()!=='POST')return route.abort();
    const json=(data,status=200)=>route.fulfill({status,json:data,headers:{'Access-Control-Allow-Origin':'*'}});
    if(url.pathname.endsWith('/feedback-discord/cleanup'))return json({});
    if(url.pathname.endsWith('/feedback-discord/image')){
     imageRequests++;
     assert.equal(role,'reviewer');
     assert.ok(req.headers()['x-portal-token']);
     const {id,slot}=req.postDataJSON();
     assert.equal(id,report.id);
     if(slot===2&&denySecond&&req.frame().url().includes('?direct')){denySecond=false;return json({},403)}
     return route.fulfill({body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAPAAAAB4CAIAAABD1OhwAAABXElEQVR4nO3SUQkAIBTAwJfNcDaxpyUEYRxcgH1s1j6QMd8L4CFDk2JoUgxNiqFJMTQphibF0KQYmhRDk2JoUgxNiqFJMTQphibF0KQYmhRDk2JoUgxNiqFJMTQphibF0KQYmhRDk2JoUgxNiqFJMTQphibF0KQYmhRDk2JoUgxNiqFJMTQphibF0KQYmhRDk2JoUgxNiqFJMTQphibF0KQYmhRDk2JoUgxNiqFJMTQphibF0KQYmhRDk2JoUgxNiqFJMTQphibF0KQYmhRDk2JoUgxNiqFJMTQphibF0KQYmhRDk2JoUgxNiqFJMTQphibF0KQYmhRDk2JoUgxNiqFJMTQphibF0KQYmhRDk2JoUgxNiqFJMTQphibF0KQYmhRDk2JoUgxNiqFJMTQphibF0KQYmhRDk2JoUgxNiqFJMTQphibF0KQYmhRDk2JoUgxNiqFJMTQphiblAkJ1b+GlYhRRAAAAAElFTkSuQmCC','base64'),headers:{'Access-Control-Allow-Origin':'*','Content-Type':'image/png'}});
    }
    if(url.pathname.endsWith('/published_feedback')){
     if(offline){offline=false;return json({},503)}
     return json(live);
    }
    const body=req.postDataJSON(),{action,kind,operation}=body;
    if(action==='hub-access')return json({displayName:'Fixture',role:'r4',accountsManage:role==='owner',alliances:['NvSP']});
    if(kind!=='development-desk')return json(action==='player-search'?[]:{posts:[],records:[],players:[]});
    actions.push(operation);if(operation==='plan')queries.push(body);
    const access={allowed:role==='reviewer',manager:role==='owner'||manager};
    if(operation==='access'||role==='other')return json(access);
    if(operation==='portal-updates')return json({...access,notes:{100:['Example','Private <b>note</b>']}});
    if(operation==='reviewer-access')return json({...access,grants:[{name:'Owner',role:'master',active:true,id:'12345678-1234-1234-1234-000000000002'}],candidates:[{name:'Example',role:'r4',id:'12345678-1234-1234-1234-000000000001'}]});
    if(operation==='plan'&&body.search==='IDEA-5')return json({...access,reports:[{id:5,reference:'IDEA-5',title:'Example'}],reviewers,total:1});
    if(operation==='create'){
     assert.equal(body.reportType,'bug');assert.equal(body.area,'passport');assert.equal(body.subcategory,'profile');assert.equal(body.priority,'high');
     assert.equal(body.title,'Internal bug');assert.equal(body.details,'Details from the Hub');
     assert.equal(body.author,undefined);assert.ok(body.clientKey);
     return json({saved:true,id:42});
    }
    if(operation==='list'&&body.id===42)return json({...access,reports:[{...report,id:42,reference:'BUG-42',source:'hub',hubAuthor:'Example developer',title:'Internal bug',author:null,username:null,displayName:null,imageCount:0}],reviewers,total:1});
    if(operation==='link')report.links=[{reference:body.reference,title:'Example',relation:body.relation,id:5,incoming:false}];
    if(operation==='unlink')report.links=[];
    if(operation==='delete'){assert.ok(manager);assert.equal(body.confirmation,report.reference);deleted=true}
    if(deleted&&operation==='plan')return json({...access,reports:[],reviewers,total:0});
    if(operation==='list'||operation==='plan')return json({...access,reports:[{target:null,...report}],reviewers,total:1});
    if(operation==='comments')return json({allowed:true,comments});
    if(operation==='comment'){comments.push({body:body.body,pin:body.pin,name:'Example',created:report.created});return json({saved:true})}
    if(operation==='move')report.status=body.status;
    if(operation==='save')Object.assign(report,{subcategory:body.subcategory??report.subcategory,notes:body.notes,status:body.status,assignee:body.assignee,support:body.support,target:body.target,priority:body.priority});
    if(operation==='publish'){
     report.published={summary:body.summary,status:report.status};
     live=[{...report.published,area:report.area,reference:report.reference,kind:'bug',updated:report.created}];
    }
    if(operation==='withdraw'){report.published=null;live=[]}
    report.revision++;return json({saved:true});
   });
   await page.goto('https://hub.test/portal-updates.html');
   const history=page.locator('#hub-updates');
   if(role==='reviewer'){
    await history.locator('li').first().waitFor();
    assert.deepEqual(await page.locator('#hub-sub-developer button:not([hidden])').evaluateAll(links=>links.map(link=>link.dataset.hubView)),['feedback','portal-updates','lw-field-legend']);
    assert.equal(await history.locator('li').count(),20);
    assert.equal(await history.locator('li p').first().textContent(),'Private <b>note</b>');
    assert.ok(await history.evaluate(el=>el.scrollWidth<=el.clientWidth+2));
    await history.locator('[data-next]').first().click();
    await page.waitForFunction(()=>document.querySelectorAll('#hub-updates li').length===2);
    assert.equal(buildRequests,1);
    if(width>1000){
     await page.locator('[data-hub-view="feedback"]').click();
     await page.waitForURL('**/alliance-hub.html#feedback');
     assert.equal(await history.locator('li').count(),0);
    }
   }else{
    await page.waitForURL('**/alliance-hub.html#home');
    assert.equal(await page.locator('[data-hub-view="portal-updates"]').isVisible(),false);
    assert.equal(buildRequests,0);
    assert.deepEqual(actions,['access']);
    actions.length=0;
   }
   await page.goto('https://hub.test/alliance-hub.html?access#developer-access');
   if(role==='owner'){
    await page.locator('.fd-access article').first().waitFor();
    assert.equal(await page.locator('.fd-access article').count(),2);
    assert.ok(!actions.includes('list')&&!actions.includes('plan'));
   }else{
    await page.waitForURL('**/alliance-hub.html?access#home');
    assert.ok(!actions.includes('reviewer-access'));
   }
   actions.length=0;
   await page.goto('https://hub.test/alliance-hub.html?direct#feedback');
   const desk=page.locator('.feedback-desk');
   const group=page.locator('[data-hub-group="developer"]');
   if(role==='other'){
    await page.waitForURL('**/alliance-hub.html?direct#home');
    assert.ok(await group.evaluate(btn=>!btn.closest('.hub-nav-group').hidden));
    assert.deepEqual(await page.locator('#hub-sub-developer button:not([hidden])').allTextContents(),['LW Fields Legend']);
    assert.equal(await desk.count(),0);
    assert.deepEqual(actions,['access']);
    assert.deepEqual(errors,[]);console.log('Legend only, no desk or list request for an R4 without reviewer access');
    await page.close();continue;
   }
   if(role==='owner'){
    await page.waitForURL('**/alliance-hub.html?direct#home');
    assert.equal(await desk.count(),0);
    assert.deepEqual(actions,['access']);
    await page.close();continue;
   }
   await desk.waitFor();
   assert.ok(await group.evaluate(btn=>!btn.closest('.hub-nav-group').hidden));
   await page.waitForFunction(()=>document.querySelector('.fd-message')?.textContent!=='Loading…'&&document.querySelector('.feedback-desk fieldset:not(:disabled)'));
   if(role==='reviewer'){
    const tabs=desk.locator('.fd-tabs button');
    await desk.locator('.fd-list .fd-record').first().waitFor();
    const grouping=desk.locator('.fd-list-group select');
    assert.equal(await grouping.inputValue(),'status');
    if(await grouping.evaluate(s=>getComputedStyle(s).appearance==='base-select')){
     const initialWidth=(await grouping.boundingBox()).width;
     for(const key of ['status','target']){
      await grouping.selectOption(key);
      await grouping.click();
      await desk.locator('.fd-list-group select:open').waitFor();
      assert.equal((await grouping.boundingBox()).width,initialWidth);
      assert.ok(await grouping.evaluate(s=>[...s.options].every(o=>{
       const range=document.createRange();range.selectNodeContents(o);
       return range.getBoundingClientRect().height<=parseFloat(getComputedStyle(o).lineHeight)+1&&o.scrollWidth<=o.clientWidth+1;
      })));
      await page.keyboard.press('Escape');
     }
     await grouping.selectOption('status');
    }
    await desk.locator('.fd-new').click();
    const create=desk.locator('.fd-create');
    assert.equal(await create.locator('select').first().inputValue(),'idea');
    await create.locator('button:not([data-hub-select-button])').first().click();
    assert.ok(!actions.includes('create'));
    await desk.locator('.fd-new').click();
    await create.locator('select').nth(0).selectOption('bug');
    const site=create.locator('.fd-site-picker'),address=create.locator('.fd-site a');
    const urls={transfer:'https://join1616.com/',hub:'https://portal.join1616.com/alliance-hub.html',frontier:'https://portal.join1616.com/live.html',passport:'https://nova.join1616.com/',art:'https://join1616.com/S5bg/'};
    const keys=await site.locator('option').evaluateAll(os=>os.map(o=>o.value));
    assert.equal(keys.at(-1),'other');
    if(lang==='en')assert.deepEqual(keys,[...Object.keys(urls),'other']);
    assert.equal(await site.inputValue(),'hub');
    const category=create.locator('.fd-subcategory');
    assert.equal(await category.locator('option').count(),24);
    await category.selectOption('canyon');
    assert.equal(await address.getAttribute('target'),'_blank');
    for(const [key,url] of Object.entries(urls)){
     await site.selectOption(key);
     assert.equal(await address.getAttribute('href'),url);
     assert.equal(await category.inputValue(),'general');
     assert.equal(await category.locator('[value=canyon]').count(),key==='hub'?1:0);
     assert.equal(await site.locator('option:checked').getAttribute('data-address'),url);
    }
    await site.selectOption('other');
    assert.ok(await address.isHidden());
    assert.equal(await address.getAttribute('href'),null);
    await site.selectOption('passport');
    await category.selectOption('profile');
    await create.locator('select').nth(1).selectOption('high');
    await create.locator('input').fill(' Internal bug ');
    assert.ok(await create.locator('.fd-primary').isDisabled());
    await create.locator('textarea').fill('Details from the Hub');
    await create.locator('.fd-primary').click();
    await desk.getByText('Example developer',{exact:true}).waitFor();
    assert.equal(await desk.locator('.fd-detail h2').textContent(),'Internal bug');
    assert.equal(live.length,0);assert.equal(actions.filter(a=>a==='create').length,1);
    await tabs.nth(0).click();
    await desk.locator('.fd-board .fd-entry').waitFor();
    assert.equal(await desk.locator('.fd-lane').count(),4);
    assert.ok(await desk.evaluate(el=>el.scrollWidth<=el.clientWidth+2));
    if(width>1000){
     await desk.locator('.fd-board .fd-entry').dragTo(desk.locator('[data-stage=planned]'));
     await desk.locator('[data-stage=planned] .fd-entry').waitFor();
     assert.equal(report.status,'planned');
    }
    await desk.locator('.fd-cover img').first().waitFor();
    const review=desk.locator('[data-stage=review]').first();
    assert.ok(await review.evaluate(e=>getComputedStyle(e).getPropertyValue('--tint').trim()===getComputedStyle(e).getPropertyValue('--portal-desk-orange').trim()));
    await tabs.nth(1).click();
    const list=desk.locator('.fd-list'),row=list.locator('.fd-record').first();
    await row.waitFor();
    assert.ok(await desk.evaluate(el=>el.scrollWidth<=el.clientWidth+2));
    assert.equal(await list.locator('.fd-open strong').textContent(),report.title);
    assert.equal(await list.locator('.fd-open strong b').count(),0);
    const more=desk.locator('.fd-more select');
    await desk.locator('.fd-filter-toggle').click();
    await desk.locator('.fd-filters select').first().selectOption('hub');
    await more.nth(0).selectOption('trains');
    await more.nth(1).selectOption('bug');
    await more.nth(2).selectOption('discord');
    await more.nth(3).selectOption('week');
    await more.nth(4).selectOption('yes');
    await desk.locator('.fd-search input').fill('example');
    await desk.locator('.fd-search input').press('Enter');
    await desk.locator('fieldset:not(:disabled)').waitFor();
    const last=queries.at(-1);
    for(const [key,val] of Object.entries({area:'hub',subcategory:'trains',reportType:'bug',source:'discord',due:'week',images:'yes',search:'example'}))assert.equal(last[key],val,key);
    await desk.locator('.fd-filters select').first().selectOption('art');
    assert.equal(await more.first().inputValue(),'');
    await desk.locator('.fd-reset').click();
    await desk.locator('fieldset:not(:disabled)').waitFor();
    for(const key of ['area','subcategory','reportType','source','due','images','search'])assert.equal(queries.at(-1)[key],'');
    await desk.locator('.fd-filter-toggle').click();
    await list.locator('.fd-fold').click();
    assert.ok(await row.isHidden());
    await list.locator('.fd-fold').click();
    for(const key of ['priority','area','lead','target','type','source','subcategory','status','none']){
     await list.locator('.fd-list-group select').selectOption(key);
     assert.equal(await list.locator('.fd-record').count(),1);
     if(key!=='none')assert.equal(await list.locator('.fd-fold').count(),1);
    }
    assert.equal(await list.locator('.fd-fold').count(),0);
    await list.locator('.fd-col-target button').click();
    assert.equal(await list.locator('.fd-col-target').getAttribute('aria-sort'),'ascending');
    await row.locator('.fd-priority-cell').selectOption('low');
    await list.locator('.fd-actions-row button').last().click();
    assert.equal(await row.locator('.fd-priority-cell').inputValue(),'normal');
    report.notes='existing';report.assignee='third';report.support=['second'];
    await row.locator('.fd-priority-cell').selectOption('urgent');
    await row.locator('.fd-status-cell').selectOption('resolved');
    await row.locator('.fd-date-cell').fill('2027-01-24');
    await list.locator('.fd-actions-row .fd-primary').click();
    await list.locator('.fd-actions-row').waitFor({state:'detached'});
    assert.equal(report.priority,'urgent');assert.equal(report.target,'2027-01-24');
    assert.equal(report.status,'resolved');assert.equal(report.notes,'existing');
    assert.equal(report.assignee,'third');assert.deepEqual(report.support,['second']);
    assert.equal(live.length,0);
    await row.locator('.fd-priority-cell').selectOption('low');
    report.revision++;
    await list.locator('.fd-actions-row .fd-primary').click();
    await page.waitForFunction(()=>!document.querySelector('.feedback-desk fieldset').disabled);
    assert.equal(report.priority,'urgent');
    await list.locator('.fd-actions-row button').last().click();
    await row.locator('.fd-open').click();
    await desk.locator('.fd-detail h2').waitFor();
    report.assignee=null;report.support=[];
    await tabs.nth(3).click();
    await desk.locator('.fd-timeline .fd-entry').click();
    await desk.locator('.fd-detail h2').waitFor();
    await tabs.nth(2).click();
    await desk.locator('.fd-queue .fd-entry').waitFor();
    await desk.locator('.fd-image img').first().waitFor();
    const second=desk.locator('.fd-image').nth(1);
    await second.locator('span').first().waitFor();
    if(!await second.locator('img').count())await second.click();
    await desk.locator('.fd-image img').nth(1).waitFor();
    await desk.locator('.fd-image').first().click();
    await desk.locator('dialog[open] img').waitFor();
    await desk.locator('dialog[open] .fd-primary').click();
    await desk.locator('dialog[open] img').click();
    assert.equal(await desk.locator('dialog[open]').count(),0);
    assert.equal(await desk.locator('h2').textContent(),report.title);
    assert.equal(await desk.locator('h2 b').count(),0);
    assert.equal(await desk.locator('summary').count(),0);
    const settings=desk.locator('.fd-detail article').nth(1),pub=desk.locator('.fd-public');
    const discussion=desk.locator('.fd-discussion');
    await discussion.locator('textarea').fill('Internal <b>only</b>');
    await discussion.locator('button.fd-primary').click();
    await discussion.locator('.fd-comment').waitFor();
    assert.equal(await discussion.locator('.fd-comment b').count(),0);
    assert.equal(comments[0].pin.slot,1);
    for(const axis of ['x','y'])assert.ok(Math.abs(comments[0].pin[axis]-.5)<.02);
    await discussion.locator('.fd-pin-link').click();
    await desk.locator('dialog[open] .fd-pin').waitFor();
    await page.keyboard.press('Escape');
    const lead=desk.locator('.fd-role').first().locator('button'),support=desk.locator('.fd-role').nth(1).locator('button');
    await lead.nth(1).click();assert.ok(await support.first().isDisabled());
    await support.nth(1).click();await support.nth(2).click();
    await settings.locator('input[type=date]').fill('2027-01-15');
    await settings.locator('select').nth(1).selectOption('high');
    await settings.locator('select').first().selectOption('progress');
    await settings.locator('select').nth(2).selectOption('profile');
    await settings.locator('textarea').fill('internal only');
    await settings.locator('button.fd-primary').click();
    await page.waitForFunction(()=>document.querySelector('.fd-detail textarea')?.value==='internal only'&&document.querySelector('.fd-detail article:nth-child(2) > button.fd-primary')?.disabled);
    assert.equal(report.subcategory,'profile');
    assert.equal(report.assignee,'first');assert.deepEqual(report.support,['second','third']);
    assert.equal(report.target,'2027-01-15');assert.equal(report.priority,'high');
    assert.equal(live.length,0);
    const help=pub.locator('.fd-tracker-help');
    assert.equal(await help.locator('p').count(),2);
    assert.equal(await help.locator('a').getAttribute('href'),'https://join1616.com/feedback/');
    if(lang==='en')assert.match(await help.innerText(),/without signing in/);
    await pub.locator('textarea').fill('Example <b>plain text</b>');
    await pub.locator('button').first().click();
    await pub.locator('button').nth(1).waitFor();
    assert.equal(live[0].status,'progress');
    assert.equal(await help.locator('p').count(),3);
    assert.ok(await desk.evaluate(el=>el.scrollWidth<=el.clientWidth+2));
    await page.goto('https://join.test/feedback/index.html?lang='+lang);
    const refresh=page.locator('#refresh');
    await refresh.click();await page.locator('article').waitFor();
    assert.equal(await page.locator('article p').textContent(),'Example <b>plain text</b>');
    assert.equal(await page.locator('article p b').count(),0);
    assert.ok(!/internal only|Private example|123456789012345678/.test(await page.locator('body').innerText()));
    await page.locator('#area').selectOption('art');assert.equal(await page.locator('article').count(),0);
    await page.locator('#area').selectOption('passport');assert.equal(await page.locator('article').count(),1);
    for(const code of ['en','fr','de','pt','vi','ar','ko','zh-CN','zh-TW','es']){
     await page.locator('#language').selectOption(code);
     assert.equal(await page.locator('html').getAttribute('dir'),code==='ar'?'rtl':'ltr');
     assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    }
    await page.goto('https://hub.test/alliance-hub.html#feedback');
    await desk.locator('.fd-list .fd-open').first().click();
    await pub.locator('button').nth(1).click();
    await pub.locator('button').nth(1).waitFor({state:'detached'});
    assert.equal(live.length,0);
    const links=desk.locator('.fd-links');
    assert.equal(await links.locator('.fd-delete').count(),0);
    const translate=desk.locator('.fd-translation').first();
    await translate.locator('button').first().click();
    await translate.locator('select').first().selectOption('fr');
    await translate.locator('button').last().click();
    await translate.locator('p').waitFor();
    assert.match(await translate.locator('p').textContent(),/Local translation/);
    assert.equal(await translate.locator('p b').count(),0);
    for(const relation of ['related','addon','duplicate']){
     await links.locator('select').first().selectOption(relation);
     await links.locator('input').fill('IDEA-5');
     await links.locator('input').press('Enter');
     await links.locator('select').last().selectOption('IDEA-5');
     await links.locator('button.fd-primary').click();
     await links.locator('.fd-link-row').waitFor();
     assert.equal(report.links[0].relation,relation);
     assert.equal(await pub.locator('textarea').count(),relation==='related'?1:0);
     await links.locator('.fd-link-row button').last().click();
     await links.locator('.fd-link-row').waitFor({state:'detached'});
    }
    manager=true;
    await desk.locator('.fd-refresh').click();
    await links.locator('.fd-delete').click();
    assert.ok(!actions.includes('delete'));
    confirmation=report.reference;
    await links.locator('.fd-delete').click();
    await desk.locator('.fd-list .fd-sheet tbody td').first().waitFor();
    assert.equal(await desk.locator('.fd-record').count(),0);
    assert.ok(deleted);
   }
   if(role!=='reviewer')assert.equal(imageRequests,0);
   assert.deepEqual(errors,[]);console.log(width,lang,role,actions.join(','));
   await page.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

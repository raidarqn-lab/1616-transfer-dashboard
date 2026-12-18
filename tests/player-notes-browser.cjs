// Run from the repository root. All Hub requests stay in the browser fixture.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true});
 try{
  for(const width of [1366,390,320]){
   const page=await browser.newPage({viewport:{width,height:width<=390?844:920},reducedMotion:width<=390?'reduce':'no-preference'});
   page.setDefaultTimeout(6000);
   const player={key:'sample',name:'Summer Sky',server:'1616',alliance:'NvSP',allianceRank:'R2'};
   const errors=[],writes=[];
   const today=Date.parse('2026-12-17T18:00:00Z');
   await page.clock.setFixedTime(new Date(today));
   const day=n=>new Date(today+n*86400000).toISOString().slice(0,10);
   const entry=(id,title,details,category,status,follow)=>({id,title,details,category,status,follow_up:follow,
    event_date:day(-id),created_at:day(-id)+'T19:00:00Z',revision:1,author_name:id===2?'Willow':'Raven'});
   const hr=[
    entry(1,'Check return date','Away for work through Friday. Confirm availability before we finalize the weekend lineup.','Attendance','In progress',day(-1)),
    entry(2,'Move to the second squad','Check in after the next practice and see how the new role feels.','Roster change','Open',day(3)),
    entry(3,'Helped three new starters','Walked the new members through their first event and shared the rally schedule.','Recognition','Resolved'),
    entry(6,'Weekly progress review','Discussed squad changes and the next set of hero upgrades. '.repeat(10)+'End of note.','Performance','Resolved')
   ];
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
    if(body.action==='hub-access')return json({displayName:'Fixture',role:'r4',alliances:['NvSP']});

    if(body.action==='player-search'&&body.directoryView)return json({players:[player],totalCount:1});
    if(body.action==='profile'&&body.playerKey===player.key){
     if(body.hrOperation){
      writes.push(body);
      if(writes.length===1)return json({error:'Connection lost. Try again.'});
      if(body.hrOperation==='status'){
       const r=hr.find(r=>r.id===body.entryId);
       Object.assign(r,{status:body.status,updated_at:new Date().toISOString(),updated_by:'Willow',revision:r.revision+1});
      }else hr.unshift({...entry(7,body.title,body.details,body.category,body.status,body.followUp),id:writes.length+7,author_name:body.authorName,created_at:new Date().toISOString(),event_date:body.eventDate});
     }
     return json({details:player,hr,viewerName:'Willow',activity:[]});
    }
    return json(body.action==='player-search'||body.action==='hub-content-list'?[]:{});
   });
   await page.goto('https://hub.test/alliance-hub.html#records');
   await page.getByRole('button',{name:'Open Summer Sky profile'}).click();
   const dialog=page.locator('#directory-profile');
   await dialog.getByRole('tab',{name:'Member Log'}).click();
   await dialog.getByRole('tab',{name:'Notes & Follow-Ups',selected:true}).waitFor();
   const root=dialog.locator('.player-notes');
   const click=name=>root.getByRole('button',{name,exact:true}).click();
   await root.getByText('Check return date').waitFor();
   const inspect=async(name)=>{
    console.log('Checking',width,name);
    await root.evaluate(e=>Promise.race([
     Promise.all(e.getAnimations({subtree:true}).filter(a=>a.playState==='running'&&a.effect.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{}))),
     new Promise(resolve=>setTimeout(resolve,2000))
    ]));
    if(process.env.NOTES_PREVIEW)await dialog.screenshot({path:process.env.NOTES_PREVIEW+'-'+width+'-'+name+'.png'});
    const bad=await root.evaluate(e=>[e,e.parentElement,...e.querySelectorAll('.pn-card,.pn-fields,.pn-form,.pn-tools')].filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+2).map(n=>n.className));
    assert.deepEqual(bad,[]);
   };
   await inspect('history');
   await click('Read full note');
   await root.getByText(/End of note/).waitFor();
   await click('Show less');
   const search=root.getByRole('searchbox');
   await search.fill('Willow');assert.equal(await root.locator('.pn-row').count(),1);
   await root.getByLabel('Filter by status').selectOption('Resolved');
   await click('Clear filters');
   await root.getByLabel('Filter by category').selectOption('Attendance');
   assert.equal(await root.locator('.pn-row').count(),1);
   await root.getByLabel('Filter by category').selectOption('');
   await click('Add note');
   const title=root.getByLabel('Title',{exact:true}),details=root.getByLabel('Notes',{exact:true});
   await title.fill('Weekend availability');
   await details.fill('Confirmed for Saturday. Please check in before next week.');
   await root.locator('.pn-form').getByLabel('Category').selectOption('Attendance');
   const status=root.locator('.pn-form').getByLabel('Status');
   const due=root.locator('input[type=date]').last();
   assert.equal(await status.inputValue(),'Resolved');
   await due.fill(day(2));
   assert.equal(await status.inputValue(),'Open');
   await due.fill('');
   assert.equal(await status.inputValue(),'Resolved');
   await status.selectOption('In progress');
   await due.fill(day(2));
   assert.equal(await status.inputValue(),'In progress');
   await status.selectOption('Resolved');
   assert.equal(await due.inputValue(),'');
   await due.fill(day(2));
   await inspect('editor');
   await click('Cancel');
   await dialog.getByText('Keep Editing').click();
   await click('Save note');
   await root.getByText('Connection lost. Try again.').waitFor();
   assert.equal(await title.inputValue(),'Weekend availability');
   await click('Save note');
   await root.getByText('Note saved.').waitFor();
   assert.equal(writes[1].authorName,'Willow');
   assert.equal(writes[1].followUp,day(2));
   assert.equal(writes[1].category,'Attendance');
   assert.equal(writes[1].status,'Open');
   assert.equal(await root.locator('.pn-row').count(),5);
   await root.getByLabel('Status for Check return date').selectOption('Resolved');
   await root.getByText('Status updated.').waitFor();
   assert.equal(writes[2].revision,1);
   assert.equal(await root.locator('.pn-row[data-tone=late]').count(),0);
   assert.equal(await root.locator('.pn-row[data-tone=done]').count(),3);
   await page.evaluate(()=>document.documentElement.dataset.hubTheme='dark');
   await root.evaluate(e=>e.parentElement.scrollTop=0);
   await inspect('dark');
   for(const [choice,caption,tone] of [['Resolved','Record of conversation','done'],['Open','Bring up at next meeting','open'],['In progress','Preparing lineup','working']]){
    await click('Add note');
    assert.equal(await status.inputValue(),'Resolved');
    assert.equal(await due.inputValue(),'');
    await title.fill(caption);await details.fill('A short note.');
    if(choice!=='Resolved')await status.selectOption(choice);
    else await inspect('default');
    await click('Save note');
    await root.getByText('Note saved.').waitFor();
    assert.equal(writes.at(-1).status,choice);
    assert.equal(writes.at(-1).followUp,'');
    assert.equal(await root.locator('.pn-row[data-tone='+tone+']').getByText(caption).count(),1);
   }
   await click('Add note');await details.fill('Unsaved');
   await dialog.getByRole('tab',{name:'Overview'}).click();
   await dialog.getByText('Discard Changes').click();
   await dialog.locator('.overview-edit').waitFor();
   assert.equal(writes.length,6);
   assert.deepEqual(errors,[]);
   await page.close();
   console.log('PASS: notes history, search, filters, draft protection, save retry and status change at '+width);
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

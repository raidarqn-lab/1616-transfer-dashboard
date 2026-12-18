// Run from the repository root. All Hub requests stay in the browser fixture.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true});
 try{
  for(const width of [1440,390,320]){
   const page=await browser.newPage({viewport:{width,height:width<=390?844:920},reducedMotion:width<=390?'reduce':'no-preference'});
   page.setDefaultTimeout(6000);
   const player={key:'sample',name:'Summer Sky',server:'1616',alliance:'NvSP',allianceRank:'R4',power:162.8,gamePower:241573920,hqLevel:35,profession:93,professionType:'Engineer',kills:4291103,sourceUid:'10019879',vipLevel:18,preferredLanguage:'en',aliases:['Sunny','Sierra']};
   const errors=[],writes=[];
   const today=Date.parse('2026-12-17T18:00:00Z');
   await page.clock.setFixedTime(new Date(today));
   const day=n=>new Date(today+n*86400000).toISOString().slice(0,10);
   const hr=[{id:'note',category:'Conduct',title:'Review rally instructions',details:'Review the event plan together. '.repeat(12)+'End of note.',status:'Open',follow_up:day(-1),event_date:day(-3),created_at:day(-3),author_name:'Willow',revision:1,flagToken:null}];
   const entries=[0,8,18].map(n=>({day:day(-n),id:'manual'+n,category:'shield',reversed:false,flagToken:null}));
   entries.push({automatic:true,category:'vs',day:day(-32),value:5310000,flagToken:null});
   const records=[{playerKey:player.key,id:'trip',start:day(14),end:day(18),reason:'Vacation',notes:'Returning after reset.'},
    {playerKey:player.key,id:'future',start:day(21),end:day(24),reason:'Other'}];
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
    if(body.kind==='member-absences')return json({canEdit:true,records,recorders:[]});
    if(body.action==='hub-access')return json({displayName:'Fixture',role:'r4',alliances:['NvSP']});

    if(body.operation==='avr-history')return json({allowed:true,today:day(0),entries});
    if(body.operation==='avr-add'){
     entries.unshift({id:'new-shield',category:body.category,day:body.day,flagToken:null});
     return json({allowed:true,changed:true,today:day(0),entries});
    }
    if(body.operation==='roster-avr')return json({allowed:true,ratings:{sample:{deduction:2}}});
    if(body.action==='player-search'&&body.directoryView)return json({players:[player],totalCount:1});
    if(body.action==='profile'&&body.playerKey===player.key){
     if(body.profileOperation==='banner-flag'){
      writes.push(body);
      const item=[...hr,...entries].find(r=>body.flagRef===(r.automatic?'auto:'+r.day+':'+r.category:r.id));
      assert.equal(body.previousToken,item.flagToken);
      item.flagToken=body.flagged?'token'+writes.length:null;
      return json({flagToken:item.flagToken});
     }
     if(body.hrOperation==='create'){
      assert.equal(body.flagOnProfile,true);
      hr.unshift({...body,id:'new',created_at:day(0),event_date:day(0),revision:1,author_name:'Willow',flagToken:'token-new'});
     }
     return json({revision:42,bannerFlagsEnabled:true,details:player,hr,viewerName:'Willow',alliances:['NvSP','KOKO','NOVA'],activity:Array.from({length:65},(_,i)=>({metric:'vs',period:'day',date:day(-i),score:Math.round((1.15+.56*Math.sin(i*4)+.16*Math.cos(i))*1e7)})).concat(Array.from({length:9},(_,i)=>({metric:'donations',period:'week',date:day(-3-i*7),score:42000+Math.round(Math.cos(i)*12000)})))});
    }
    return json(body.action==='player-search'||body.action==='hub-content-list'?[]:{});
   });
   if(width===390)await page.addInitScript(()=>localStorage.setItem('nova-portal-theme','dark'));await page.goto('https://hub.test/alliance-hub.html#records');
   await page.getByRole('button',{name:'Open Summer Sky profile'}).click();
   const dialog=page.locator('#directory-profile');
   await dialog.locator('.overview-edit').waitFor();
   const at=s=>dialog.locator(s),tab=key=>at('#record-tab-'+key).click();
   const alert=at('.alert-yield'),palm=at('.alert-away'),note=at('.pn-row[data-id=note]'),penalty=at('.penalty-row').last();
   async function snap(id){
    await page.waitForTimeout(350);
    const overflow=await dialog.evaluate(el=>[el,...el.querySelectorAll('.player-body,.player-header,.alert-control,.alert-picker,.pn-card,.penalty-row')].filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+1).map(n=>n.className));
    assert.deepEqual(overflow,[],id);
    if(process.env.PROFILE_PREVIEW)await dialog.screenshot({path:process.env.PROFILE_PREVIEW+'-'+id+width+'.png'});
   }
   await palm.getByText('Upcoming').waitFor();
   assert.equal(await alert.count(),0);
   await palm.click();await at('.record-absences .alert-destination').getByText('Returning after reset.').waitFor();
   await tab('hr');await note.locator('.alert-toggle').click();
   await alert.waitFor();await tab('all');await snap('flagged');
   assert.equal(await alert.evaluate(el=>getComputedStyle(el).animationName),width===1440?'profile-glow':'none');
   await alert.click();
   await note.getByText(/End of note/).waitFor();
   await snap('notes');
   await tab('penalties');
   await at('.penalty-timeline summary').last().click();
   await penalty.locator('.alert-toggle').click();
   await alert.getByText('2').waitFor();await tab('all');await alert.click();
   await snap('picker');
   await at('.alert-choice').getByText('Review rally instructions').click();
   await note.getByText(/End of note/).waitFor();
   await note.locator('.alert-toggle').click();
   await note.getByText('Flag on profile').waitFor();
   await at('.player-close').click();
   await page.getByRole('button',{name:'Open Summer Sky profile'}).click();
   await alert.click();
   await at('.penalty-row.alert-destination').getByText(/Below the daily VS/).waitFor();
   await snap('penalty');
   await penalty.locator('.alert-toggle').click();await alert.waitFor({state:'detached'});
   assert.equal(writes.length,4);
   await tab('hr');
   await dialog.getByRole('button',{name:'Add note'}).click();
   await at('.pn-form').getByLabel('Title',{exact:true}).fill('A new flagged note');
   await at('.pn-form textarea').fill('Check the rally before practice.');
   await at('.alert-compose input').check();
   await at('.pn-form').getByText('Save note').click();await alert.waitFor();
   await tab('all');await alert.click();await at('.pn-row.alert-destination').getByText('A new flagged note').waitFor();
   await tab('penalties');
   await at('.penalty-tile').first().click();
   await at('.penalty-status .alert-toggle').click();
   await alert.getByText('2').waitFor();
   await at('.penalty-timeline .alert-toggle[aria-pressed=true]').click();
   await at('.penalty-status .alert-toggle').getByText('Flag on profile').waitFor();
   assert.deepEqual(errors,[]);
   await page.close();
   console.log('PASS alerts, details, new flagged note, removal and reopen at '+width);
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

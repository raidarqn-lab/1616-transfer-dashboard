// Run from the repository root. All Hub requests stay in the browser fixture.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true});
 try{
  for(const width of [1440,1280,390,320]){
   const page=await browser.newPage({viewport:{width,height:width<=390?844:920},reducedMotion:width<=390?'reduce':'no-preference'});
   page.setDefaultTimeout(6000);
   const player={key:'sample',name:'Summer Sky',server:'1616',alliance:'NvSP',allianceRank:'R4',power:162.8,gamePower:241573920,hqLevel:35,profession:93,professionType:'Engineer',kills:4291103,sourceUid:'10019879',vipLevel:18,preferredLanguage:'en',aliases:['Sunny','Sierra']};
   const errors=[],writes=[];
   const today=Date.parse('2026-12-17T18:00:00Z');
   await page.clock.setFixedTime(new Date(today));
   const day=n=>new Date(today+n*86400000).toISOString().slice(0,10);
   const hr=[{id:'b4918738-7134-4109-aefd-701584e305ee',category:'Conduct',title:'Review rally instructions',details:'Review the event plan together. '.repeat(12)+'End of note.',status:'Open',follow_up:day(-1),event_date:day(-3),created_at:day(-3),author_name:'Willow',revision:1,flagToken:null}];
   const entries=[0,8,18].map(n=>({day:day(-n),id:'manual'+n,category:'shield',reversed:false,flagToken:null}));
   entries.push({automatic:true,category:'vs',day:day(-32),value:5310000,flagToken:null});
   const records=[{playerKey:player.key,id:'trip',start:day(14),end:day(18),reason:'Vacation',notes:'Returning after reset.'},
    {playerKey:player.key,id:'future',start:day(21),end:day(24),reason:'Other'}];
   page.on('pageerror',e=>errors.push(e.message));
   await page.addInitScript(()=>sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'fixture',leaderEmail:'leader@example.test',role:'master',accountsManage:true}})));
   const folders=[{id:'a',name:'Transfers'},{id:'b',parent:'a',name:'Season 4'},{id:'c',name:'Leadership'}];
   const member={...player,rank:'R4',assignedAt:day(-10)};
   const roster=['AriaNight','Storm Wolf','Luna','Skye','Atlas','Vortex','Ember','Nova'].map((name,i)=>({
    name,key:'m'+i,rank:['R1','R2','R3','R4'][i%4],alliance:['NvSP','NvSP','KOKO'][i%3],server:'1616',assignedAt:day(-i-1)
   }));
   const tags=[
    {id:'h',name:'Hard Save S4',folder:'b',description:'Members of the Season 4 hard-save initiative.',tone:'#e8a418',icon:'0',members:[member,...roster]},
    {id:'e',name:'Anticipated leaving 1616 S4',folder:'b',tone:'#3988de',description:'Potential transfer at the end of Season 4',icon:'1',members:roster.slice(0,2)},
    {id:'s',name:'Storm captain',folder:'c',tone:'#8056ce',description:'Leads the event team',icon:'508',members:roster.slice(6)}
   ];
   await page.addInitScript(()=>{Object.defineProperty(navigator,'clipboard',{value:{writeText:async url=>{window.copied=url;}}});});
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
    if(body.action==='hub-access')return json({displayName:'Fixture',role:'master',accountsManage:true,alliances:['NvSP']});

    if(body.profileOperation==='player-tags'){
     const tag=tags.find(t=>t.id===body.tagId);
     if(body.tagAction==='summary')return json({badges:tags.filter(t=>t.members.some(p=>p.key===body.playerKey))});
     if(body.tagAction==='resolve-note')return json({playerKey:player.key});
     if(body.tagAction!=='read')writes.push(body);
     if(body.tagAction==='assign')tag.members.push({...member,note:body.note,linkedNote:body.linkedNote});
     if(body.tagAction==='save-note')Object.assign(tag.members[0],{note:body.note,linkedNote:body.linkedNote});
     if(body.tagAction==='unassign')tag.members=tag.members.filter(m=>m.key!==player.key);
     if(body.tagAction==='save-tag')tags.push({...body,id:'new',folder:body.folderId,members:[]});
     return json({canManage:true,tags:body.playerKey?tags.map(t=>({...t,members:t.members.filter(m=>m.key===body.playerKey)})):tags,folders,tagId:body.tagAction==='save-tag'?'new':body.tagId});
    }
    if(body.operation==='avr-history')return json({allowed:true,today:day(0),entries});
    if(body.action==='player-search')return json(body.directoryView?{players:[player],totalCount:1}:[player]);
    if(body.action==='profile'&&body.playerKey===player.key)return json({details:player,key:player.key,activity:[],hr,bannerFlagsEnabled:true});
    return json(body.action==='hub-content-list'?[]:{});
   });
   if(width===390||width===1280)await page.addInitScript(()=>localStorage.setItem('nova-portal-theme','dark'));
   const base='https://hub.test/alliance-hub.html';
   await page.goto(base+'?adminTab=tags#admin');
   const root=page.locator('#tag-manager-admin'),modal=page.locator('dialog.tg[open]'),dialog=page.locator('#directory-profile');
   const click=(container,name)=>container.getByRole('button',{name,exact:true}).first().click();
   async function check(container,name){
    await page.waitForTimeout(300);
    if(container===root)await container.evaluate(e=>window.scrollBy(0,e.getBoundingClientRect().top-115));
    if(process.env.PROFILE_PREVIEW){
     const path=process.env.PROFILE_PREVIEW+'-'+name+width+'.png';
     // Capture the module with its margin, below the Hub's sticky global navigation.
     if(container===root){
      const bounds=await container.boundingBox(),margin=width>500?18:10;
      const y=await container.evaluate(e=>e.getBoundingClientRect().top+scrollY);
      await page.screenshot({path,fullPage:true,clip:{x:bounds.x-margin,y,width:bounds.width+2*margin,height:bounds.height}});
     }else await container.screenshot({path});
    }
    assert.deepEqual(await container.evaluate(e=>[e,...e.querySelectorAll('.tg,.tg-heading,.tg-main,.tg-library,.tg-rail,.pr-log-tabs,.player-body')]
     .filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+3).map(n=>n.className)),[],name);
   }
   await root.locator('.tg-tag-head').waitFor();
   await check(root,'manager');
   const assigned=root.locator('.tg-sort input');
   assert.ok((await assigned.boundingBox()).width>95);
   await assigned.fill('Summer Sky');
   assert.equal(await root.locator('.tg-members tbody tr').count(),1);
   await assigned.fill('');
   await root.locator('.tg-sort select').selectOption('name');
   await root.locator('.tg-members tbody tr').first().getByText('AriaNight').waitFor();
   await root.locator('.tg-direct').click();
   await root.locator('.tg-report').waitFor();
   await click(root,'Tag library');
   await root.locator('.tg-tag-head').waitFor();
   await root.locator('.tg-tag-head .tg-more').click();
   await click(root,'Edit tag');
   assert.equal(await modal.getByPlaceholder('Tag name').inputValue(),'Hard Save S4');
   await click(modal,'Cancel');
   if(width<500)await root.locator('.tg-browse').click();
   await root.locator('.tg-tree .tg-card').last().click();
   await root.locator('.tg-tag-head').getByText('Storm captain').waitFor();
   await click(root,'New tag');
   await modal.getByPlaceholder('Tag name').fill('Suspected Botter');
   await modal.getByPlaceholder('Description').fill('Review with leadership before taking action.');
   await modal.locator('select[aria-label="Folder"]').selectOption('c');
   await modal.locator('select[aria-label="Animation"]').selectOption('glow');
   await modal.getByPlaceholder('Hex color').fill('#d55b32');
   assert.equal(await modal.locator('.tg-swatch').count(),100);
   assert.equal(await modal.locator('.tg-icons button').count(),520);
   assert.equal(await modal.locator('.tg-icons button svg path').count(),520);
   if(width===1440){
    const png=await page.evaluate(()=>{
     const canvas=document.createElement('canvas');canvas.width=128;canvas.height=128;
     const ctx=canvas.getContext('2d');ctx.fillStyle='red';ctx.fillRect(16,16,96,96);
     return canvas.toDataURL().split(',')[1];
    });
    await modal.locator('input[type=file]').setInputFiles({name:'marker.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
    await modal.locator('.tg-preview .tg-custom').waitFor();
   }
   await modal.locator('[aria-label="bot review"]').click();
   await modal.evaluate(e=>e.scrollTop=0);
   await check(modal,'designer');
   await click(modal,'Save tag');
   await root.locator('.tg-tag-head').getByText('Suspected Botter').waitFor();
   assert.equal(writes[0].icon,'514');assert.equal(writes[0].tone,'#d55b32');
   await click(root,'Add players');
   await modal.locator('input[type=search]').fill('Summer');
   await modal.getByText('Summer Sky').click();
   await modal.locator('.tg-primary').click();
   await root.locator('.tg-table').getByText('Summer Sky').waitFor();
   await click(root,'Reports');
   if(width<500)await root.locator('.tg-mobile-filters').click();
   await root.locator('.tg-bar').first().click();await root.locator('.tg-bar').last().click();
   await root.locator('select[aria-label=Match]').selectOption('all');
   assert.equal(await root.locator('tbody tr').count(),1);
   if(width<500)await root.locator('.tg-mobile-filters').click();
   await check(root,'report');
   await click(root,'Reset');await click(root,'Chart');
   await root.locator('.tg-charts').waitFor();
   await check(root,'chart');
   await root.locator('.tg-ring circle').first().evaluate(e=>e.dispatchEvent(new MouseEvent('click')));
   assert.equal(await root.locator('tbody tr').count(),7);
   await click(root,'Reset');await click(root,'Chart');
   await root.locator('.tg-chart .tg-column').filter({hasText:'KOKO'}).click();
   assert.equal(await root.locator('tbody tr').count(),2);
   await click(root,'Reset');await click(root,'Table');
   await root.locator('.tg-report-data input[type=search]').fill('Summer');
   await root.locator('.tg-link').click();
   await dialog.locator('.tg-assignment').first().waitFor();
   await dialog.locator('.tg-catalog .tg-pick').first().click();
   await modal.locator('textarea').fill('Private note');
   await click(modal,'Add tag');
   await dialog.locator('.tg-note').getByText('Private note').waitFor();
   await dialog.locator('.tg-assignment').filter({hasText:'Private note'}).getByText('Remove').click();
   await click(modal,'Remove');
   await dialog.locator('.tg-assignment').last().getByText('Add note').click();
   await modal.locator('textarea').fill('Check event records before the next review.');
   await modal.locator('select').selectOption(hr[0].id);
   await click(modal,'Save note');
   await dialog.locator('.tg-related').waitFor();
   await page.waitForFunction(()=>document.querySelector('.tg-report-data input[type=search]')?.value==='Summer');
   await dialog.locator('.player-body').evaluate(e=>e.scrollTop=0);
   if(process.env.PROFILE_PREVIEW)await dialog.locator('.tg-toast').waitFor({state:'detached'});
   await check(dialog,'player');
   await dialog.locator('.tg-related').click();
   await dialog.locator('.pn-row.alert-destination').waitFor();
   assert.equal(await dialog.locator('.player-tabs #record-tab-hr').count(),0);
   await check(dialog,'log');
   await dialog.locator('.pn-copy-link').click();
   const url=await page.evaluate(()=>window.copied);
   assert.equal(url,base+'?note='+hr[0].id+'#records');
   await page.goto(url);
   await dialog.locator('.pn-row.alert-destination').getByText(/End of note/).waitFor();
   await dialog.locator('#record-tab-all').click();
   await dialog.locator('.tg-summary .tg-badge').last().waitFor();
   await dialog.locator('.player-close').click();
   await page.getByRole('button',{name:'Filter by tag',exact:true}).click();await modal.locator('.tg-report').waitFor();
   await click(modal,'Close');
   assert.deepEqual(errors,[]);await page.close();console.log('PASS tags, designer, report, linked notes, private deep link, directory at '+width);
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

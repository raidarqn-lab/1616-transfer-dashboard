// Run from the dashboard root. All assets and POST responses are served in memory.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const names=['Aether Vale','Aspen','Atlas','Bluebird','Cinder','Cobalt','Delta','Elio','Emerald','Fern','Golden Hour','Halley','Harbor','Iris','Juniper','Kepler','Lyra','Meridian','Nimbus','Orion','Pearl','Quinn','Rio','Sage','Vega','Willow'];
const tags=['SOL','NvSP','LUNA','VLR','ONYX','ARC','ZEN','DUSK','VEIL','LYRA'];
const teams=['Solaris','Nova Sapphire','Lunar Legion','Valour','Onyx Rising','Arcadia','Zenith','Dusk Raiders','Veil of Dawn','Lyra'];
const people=names.map((name,i)=>({name,key:'p'+i,server:String(i%3?1616:1611),alliance:tags[i%4],allianceRank:'R'+(i%5+1),
 profileFlag:['FR','CA','GB','AU','US','KR','DE','JP','BR'][i%9],power:i===5?null:Math.round((.2+Math.abs(Math.sin(i+3)))*27825)/100,kills:1002000+i*4567436,profession:88-i%12}));
const dates=['2026-12-17','2026-12-10','2026-12-03'];
function meteor(date=dates[0]){
 const results=[];
 for(const round of [1,2]){
  for(const board of ['alliance','player']){
   for(const [i,tag] of tags.entries()){
    const rank=(i+round-1+dates.indexOf(date))%tags.length+1;
    results.push({date,round,board,rank,tag,name:board==='alliance'?teams[i]:names[i],
     ...(board==='player'?{key:i===5?null:'p'+i,server:'1616',score:rank<=3?(2.68-rank*.43).toFixed(2)+'M':(1044-rank*89.13).toFixed(2)+'K'}:{score:String(1579200-rank*113825-round*56025)})});
   }
  }
 }
 return {allowed:true,dates,results};
}
const events=[{event:32,week:'2026-12-07'},{event:31,week:'2026-11-30',inferred:true},{event:30}];
function ceremony(event=32){
 const results=[];
 for(const [i,award] of ['mvp','rush','duel','arena','desert','crusher','healer','destroyer','grind','exercise','assist','sponsor','fire','shining'].entries()){
  for(let slot=1;slot<=(i%3?1:3);slot++){
   const id=(i%5===0?2:i%8)+slot+32-Number(event);
   results.push({award,slot,key:'p'+id,name:names[id],event:Number(event),value:[9580,4032,1,3,134200,302512,240358,7830,3210,137645601,218,32193,235,82495][i]});
  }
 }
 if(Number(event)===30){
  results.splice(0,results.length,{event:30,award:'star90004',name:'Past player',value:64000,slot:1,key:'no-match',linked:false});
 }
 const calendar=[...events.map(e=>({...e,source:e.event===30?'history':'ceremony'})),{event:29,week:'2026-11-16',source:null}];
 return {allowed:true,events:calendar.slice(0,3),event:Number(event),results,calendar};
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{
  for(const width of [1440,390,320,990]){
   const page=await browser.newPage({viewport:{width,height:width<600?844:960},hasTouch:width===390,reducedMotion:'reduce',serviceWorkers:'block'});
   const errors=[],requests=[];
   let records=[{name:'Alder',source:'merge',observed:'2026-10-01T04:00:00Z',also:[{source:'Hub',observed:'2026-09-01T04:00:00Z'}]},
    {name:'Birch',source:'lwservers-roster'},{name:'Alder',source:'scout-map',observed:'2026-11-01T06:00:00Z'},
    {name:'Cedar',source:'scout-profile',observed:'2026-12-01T04:00:00Z'}];
   let bucket='pending',ordered=['Alder','Birch','Alder','Cedar'],orderVersion=1;
   let ownership={editable:true,name:'Alder',status:'current',version:'x',history:[],server:'1616',
    change:{before:'Alder',after:'Aspen',origin:'scout'}};
   page.on('pageerror',e=>errors.push(e.message));
   page.setDefaultTimeout(5000);
   await page.addInitScript(()=>{
    sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'fixture',leaderEmail:'example@example.invalid',role:'master'}}));
    localStorage.setItem('nova-portal-language','en');
    localStorage.setItem('nova-portal-theme','light');
   });
   await page.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.pathname.startsWith('/storage/v1/object/sign/nova-player-photos/game/'))return route.fulfill({path:'assets/sign-in/nova.webp'});
    if(url.hostname==='hub.test'){
     const file=path.resolve('.'+url.pathname);
     if(!file.startsWith(process.cwd()+path.sep)||!fs.existsSync(file))return route.abort();
     return route.fulfill({path:file});
    }
    // The remote sidebar mark is unavailable offline. Use the bundled Hub mark.
    if(url.pathname.endsWith('/assets/nova-transparent.png'))return route.fulfill({path:'assets/sign-in/nova.webp'});
    if(req.method()==='OPTIONS')return route.fulfill({headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST'}});
    if(req.method()!=='POST')return route.abort();
    const json=data=>route.fulfill({json:data,headers:{'Access-Control-Allow-Origin':'*'}});
    const body=req.postDataJSON();requests.push(body);
    if(body.action==='hub-access')return json({displayName:'Kestrel',role:'master',accountsManage:true,alliances:['NvSP']});
    if(body.report==='standings-meteorite')return json({allowed:true,profiles:{'36':{name:'Cedar',key:'p0'}},reports:['19:00','11:00'].map((time,index)=>({
     day:dates[0],time,kind:'meteorite',meta:{total:123456+index*8000,rank:index+1},
     rows:names.slice(0,9).map((name,i)=>({uid:String(i+36),tag:'NvSP',name,rank:i+1,mvp:!i,score:9808-i*845+index}))
    }))});
    if(body.operation==='meteorite')return json(meteor(body.eventDay));
    if(url.pathname.endsWith('/functions/v1/player-photos')){
     const copy=url.origin+'/storage/v1/object/sign/nova-player-photos/game/80000000-2222-4444-8888-123456789012?token=fixture';
     const archived=(name,current)=>({slot:1,recorded:'2026-01-01',name,copy,current,url:'https://lastwar-cdn.akamaized.net/offline-only.png'});
     return json({photos:[archived(people.find(p=>p.key===body.playerKey)?.name,true),archived('Alder',false)]});
    }
    if(body.action==='profile')return json({details:people[1],activity:[],hr:[],bounties:[]});
    if(body.kind==='account-ownership'&&body.operation==='reconcile'){
     const summary={id:'name-1',key:'p1',uid:'8123456789',shared:true,previous:'Alder',following:'Aspen',latest:'Aspen',server:'1616',alliance:'SOL',seen:'2026-11-01T04:00:00Z'};
     if(body.caseId==='name-order'||body.scope==='changed'){
      const before=ordered[0],after=ordered[1],latest=ordered.at(-1);
      const item={...summary,id:'name-order',names:ordered,previous:before,following:after,latest,step:1,remaining:ordered.length-1};
      if(!body.caseId){
       const paged=orderVersion>1;
       return json({pending:paged?21:1,later:0,reviewed:0,focusPage:paged&&body.focusCase===item.id?1:null,
        items:[paged&&body.page===0?summary:item]});
      }
      if(body.action==='hub-content-save'){
       assert.equal(body.version,'order-'+orderVersion);assert.equal(body.decision,'reorder');
       assert.deepEqual(body.nameOrder,[1,4,2,3]);
       records=body.nameOrder.map(i=>records[i-1]);ordered=body.nameOrder.map(i=>ordered[i-1]);orderVersion++;
       return json({saved:true,decision:'reorder'});
      }
      return json({...item,version:'order-'+orderVersion,bucket:'pending',canReorder:true,recordings:records,orderedAt:orderVersion>1?'2026-12-02T00:00:00Z':null,
       origin:orderVersion===1?'history':'manual-order',steps:ordered.slice(1).map((name,i)=>({
        before:ordered[i],after:name,current:i===0,origin:orderVersion===1?'history':'manual-order',
        capture:orderVersion>1&&!i?{before:'Alder',after:'Birch',origin:'history'}:null
       }))});
     }
     if(body.action==='hub-content-save'){
      assert.equal(body.version,'revision-'+bucket);
      bucket=body.decision==='later'?'later':'reviewed';
      return json({saved:true,decision:body.decision});
     }
     const sparse={...summary,id:'name-2',previous:'VeryLongEarlierPlayerHandleForTesting',following:'Linden',latest:'Linden',seen:null,names:['VeryLongEarlierPlayerHandleForTesting','Linden','Cedar','Linden'],step:1};
     if(body.caseId===sparse.id)return json({...sparse,version:'sparse-only',bucket,origin:'history',archive:[],canReorder:true,steps:sparse.names.slice(1).map((after,i)=>({before:sparse.names[i],after,current:!i}))});
     if(body.caseId)return json({...summary,origin:'history',version:'revision-'+bucket,bucket,decision:bucket==='reviewed'?'passed':null,
      previousFacts:{server:'1611',alliance:'ARC',hq:30,power:102430110,kills:1227227,source:'archive',observed:'2026-08-02T02:00:00Z'},
      nextFacts:{server:'1616',alliance:'SOL',hq:31,power:140520052,kills:1710223,source:'Scout',observed:'2026-12-03T02:00:00Z'},
      steps:[{before:'Elm',after:'Alder',origin:'history',decision:'same'},{before:'Alder',after:'Aspen',current:true,origin:'scout',seen:summary.seen}],
      archive:[{name:'Aspen',server:'1616'},{name:'Alder',server:'1611',archived:true}],moves:[]});
     const match=body.query!=='missing';
     return json({pending:0,later:0,reviewed:0,[bucket]:match?1:0,items:body.filter===bucket&&match?[body.scope==='undated'?sparse:summary]:[]});
    }
    if(body.kind==='account-ownership'){
     if(body.playerKeys)return json({statuses:body.playerKeys.includes('p0')?[{key:'p0',name:people[0].name,ownerName:'Vale',status:'deleted',decision:'deleted'}]:[]});
     if(!body.playerKey)return json({total:1,items:[{key:'p1',label:'Aspen',before_name:'Alder',after_name:'Aspen',pending:true,server:'1616'}]});
     if(body.action==='hub-content-save'){
      const decision=body.decision,transfer=decision==='passed';
      ownership={editable:true,name:'Aspen',version:'y',status:transfer||decision==='returned'?'current':decision,
       history:[{decision,name:transfer?'Alder':'Aspen',recorded:transfer?'2026-11-01':'2026-12-18',owner:transfer?'first':'second',next:transfer?'Aspen':null,snapshot:{server:'1616',hq:'31'}},...ownership.history]};
     }
     return json({...ownership,directory:'Aspen',moves:[
      {before:'ARC',after:'NvSP',source:'Scout',server:'1616',observed:'2026-12-11T01:05:00Z'},
      {before:'SOL',after:'ARC',source:'LWServers',observed:'2026-10-01T08:05:00Z'},
      {before:'ZEN',after:'SOL',source:'Reported'},{after:'ZEN',source:'Reported',uncertain:true}]});
    }
    if(body.kind==='nvsp-stars')return json(ceremony(body.event));
    if(body.directoryView){
     const filtered=people.filter(p=>p.name.toLowerCase().includes(body.query.toLowerCase()));
     return json({players:filtered.slice(body.page*body.pageSize,(body.page+1)*body.pageSize),totalCount:filtered.length});
    }
    return json([]);
   });
   const at=selector=>page.locator(selector);
   const go=key=>page.evaluate(key=>document.querySelector('[data-hub-view="'+key+'"]').click(),key);
   const shot=async name=>{
    await page.evaluate(async()=>{
     await document.fonts.ready;
     await Promise.all(document.getAnimations().filter(a=>a instanceof CSSTransition).map(a=>a.finished.catch(()=>{})));
    });
    const spills=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('.hub-report,.report-mast,.report-tools,.as-grid,.as-card,.meteor-day,.records-table-wrap,.personal-view-tools')]
     .filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+2).map(n=>[n.className,n.clientWidth,n.scrollWidth]));
    assert.deepEqual(spills,[],name+' '+width+' '+JSON.stringify(spills));
    const overlaps=await page.evaluate(()=>Array.from(document.querySelectorAll('.meteor-day summary')).some(row=>{
     const bar=row.querySelector('.report-bar').getBoundingClientRect(),text=row.querySelector('bdi').getBoundingClientRect();
     return bar.right>text.left&&bar.left<text.right&&bar.bottom>text.top&&bar.top<text.bottom;
    }));
    assert(!overlaps,'Score and bar overlap in '+name+' '+width);
    if(process.env.REPORT_PREVIEW)await page.screenshot({path:path.join(process.env.REPORT_PREVIEW,name+'-'+width+'.png')});
   };
   const theme=async mode=>{
    await page.evaluate(()=>document.querySelector('#hub-theme-toggle').click());
    await at('html[data-hub-theme="'+mode+'"]').waitFor({state:'attached'});
   };
   async function pair(name){
    await shot(name);
    await theme('dark');await shot(name+'-dark');await theme('light');
   }
   async function compare(root){
    const dates=at(root+' .report-dates');
    await dates.locator('summary').click();
    if(root==='.meteor-board')await shot('event-picker');
    await dates.getByText('Clear',{exact:true}).click();
    assert(await dates.locator('button.primary').isDisabled());
    await dates.locator('input').nth(0).check();
    await dates.locator('input').nth(1).check();
    await dates.locator('button.primary').click();
    await dates.locator('summary b').waitFor();
    assert.equal(await dates.locator('summary b').textContent(),'2');
    await dates.locator('summary').click();
    await dates.getByText('All events',{exact:true}).click();
    await page.keyboard.press('Escape');
    assert.equal(await dates.locator('summary b').textContent(),'2');
   }
   await page.goto('https://hub.test/alliance-hub.html#meteorite');
   await at('.meteor-board tbody tr').first().waitFor();
   await pair('meteorite');
   const round=at('.meteor-rounds button').nth(1);
   await round.click();
   await at('.meteor-board [data-choice=player]').click();
   await at('.meteor-board .report-find input').fill('Aspen');
   assert.equal(await at('.meteor-day .meteor-rank').textContent(),'#3');
   assert.equal(await at('.meteor-day bdi').textContent(),'1.39M');
   await compare('.meteor-board');
   assert.equal(await at('.meteor-day .meteor-rank').count(),2);
   assert.equal(await at('.meteor-day .meteor-rank').nth(1).textContent(),'#4');
   await shot('meteorite-compare');
   await at('.meteor-board .report-find input').fill('');
   await at('.meteor-only input').check();
   assert.equal(await at('.meteor-day tbody tr').count(),2);
   await at('.meteor-only input').uncheck();
   await at('.meteor-board [data-choice=alliance]').click();
   await at('.meteor-day summary').first().click();
   await pair('meteorite-events');
   await page.evaluate(()=>document.querySelector('[data-hub-shortcut=events][data-hub-tab=meteorite]').click());
   await at('.meteor-archive tbody').waitFor();
   await pair('results');
   await compare('.meteor-archive');
   await at('.meteor-archive .report-find input').fill(names[0]);
   assert.equal(await at('.meteor-archive .meteor-mvp').count(),2);
   assert.deepEqual(await at('.meteor-archive tbody .report-link').allTextContents(),['Cedar','Cedar']);
   await at('.meteor-archive .report-tools button').click();
   assert.equal(await at('.meteor-archive tbody').count(),1);
   await go('stars');
   await at('.as-grid .as-card').first().waitFor();
   await at('.as-card .as-photo img').first().waitFor();
   assert((await at('.as-card .as-photo img').first().getAttribute('src')).includes('/object/sign/nova-player-photos/'));
   await pair('stars');
   const archive=at('.as-calendar');
   await archive.locator('summary').click();
   assert.equal(await archive.locator('button').count(),3);
   assert.equal(await archive.getByText('Date only').count(),1);
   await archive.getByText('#30',{exact:true}).click();
   await at('[data-award=star90004]').first().waitFor();
   assert.equal(await at('.as-card button.as-name').count(),0);
   await shot('stars-history');
   await archive.locator('summary').click();
   await archive.locator('button').first().click();
   await at('.as-grid [data-award=mvp]').first().waitFor();
   await compare('.as-board');
   assert.equal(await at('.hub-report .as-stats strong').first().textContent(),'28');
   await at('.as-board .report-find input').fill('Cobalt');
   assert(await at('.as-grid [data-award=mvp] details[open]').count()>0);
   await at('.as-board .report-find input').fill('');
   await at('.as-board [data-choice=winners]').click();
   await pair('stars-compare');
   await at('.as-leaders summary').first().click();
   assert(await at('.as-leaders details[open]>div').first().isVisible());
   await at('.as-board .report-tools select').selectOption('mvp');
   assert.equal(await at('.as-leaders tbody tr').count(),2);
   await go('records');
   await at('.all-players-grid tbody tr').first().waitFor();
   await at('.record-status').filter({hasText:'Vale'}).waitFor();
   await pair('players');
   await at('.personal-view-tools').getByText('Account Ownership',{exact:true}).click();
   await at('.owner-list button').first().click();
   const owner=at('.owner-stack');
   await owner.locator('.owner-picture img').first().waitFor();
   await owner.getByText('Same user with new name').click();
   await owner.getByText('Cancel').click();
   assert.equal(requests.filter(r=>r.action==='hub-content-save').length,0);
   await owner.getByText('New user with different name').click();
   await owner.getByText('Confirm',{exact:true}).click();
   await owner.locator('summary').click();
   await owner.getByText('31',{exact:true}).waitFor();
   await owner.locator('.owner-profile .owner-picture img').waitFor();
   assert.equal(requests.filter(r=>r.action==='hub-content-save').at(-1).decision,'passed');
   assert(await owner.evaluate(n=>n.scrollWidth<=n.clientWidth+2));
   const banner=at('.player-stamp');
   assert.equal(await banner.textContent(),'Account transferred');
   assert.equal(await banner.getAttribute('data-retired'),'false');
   assert.equal(await owner.locator('.event-meta time').first().textContent(),'Dec 10, 2026');
   assert.equal(await owner.locator('.history-earlier .owner-names strong').first().textContent(),'ZEN ?');
   assert.equal(await owner.locator('.player-event[data-kind=alliance]').count(),2);
   await owner.locator('summary').click();
   for(const [decision,label] of [['stale','Retired – Stale'],['sold','Retired – Sold account'],['deleted','Retired – Deleted'],['returned','Returned to game']]){
    await owner.locator('select').selectOption(decision);
    await owner.getByText('Confirm',{exact:true}).click();
    await banner.getByText(label,{exact:true}).waitFor();
    assert.equal(await banner.getAttribute('data-retired'),String(decision!=='returned'));
    await at('.record-status').filter({hasText:label}).first().waitFor({state:'attached'});
    assert(await at('.player-header').evaluate(n=>n.scrollWidth<=n.clientWidth+2));
    if(decision==='stale'&&process.env.STATUS_PREVIEW)await page.screenshot({path:path.join(process.env.STATUS_PREVIEW,'status-'+width+'.png')});
   }
   await owner.getByRole('button',{name:'Alliance history',exact:true}).click();
   assert.equal(await owner.locator('.player-event:visible').count(),2);
   await owner.getByRole('button',{name:'Account Ownership',exact:true}).click();
   assert.equal(await owner.locator('.player-event[data-kind=alliance]:visible').count(),0);
   await at('#directory-profile .player-close').click();
   assert.equal(await at('.all-players-grid tbody tr').count(),25);
   assert((await at('.roster-identity-name').first().evaluate(n=>parseFloat(getComputedStyle(n).fontSize)))>=14);
   await at('.personal-view-tools summary').first().click();
   await at('.filter-builder').getByText('+ Add condition',{exact:true}).click();
   await at('.filter-condition select').first().selectOption('power');
   await at('.filter-condition select').last().selectOption('gte');
   await at('.filter-condition input').fill('150');
   await pair('player-filter');
   await at('.filter-builder').getByText('Apply filters',{exact:true}).click();
   await at('#directory-results:not([aria-busy]) .all-players-grid').waitFor();
   assert.equal(requests.filter(r=>r.directoryView).at(-1).filter.children[0].value,'150');
   await at('.records-reset').click();
   await at('#directory-results:not([aria-busy]) .all-players-grid').waitFor();
   await at('.personal-view-tools summary').last().click();
   await at('.view-column-options input[aria-label="Kills"]').click();
   assert(!await at('.all-players-grid td[data-roster-column=Kills]').first().isVisible());
   await page.keyboard.press('Escape');
   await at('#directory-query').fill('Aspen');
   await at('#directory-search button.primary').click();
   await at('#directory-results:not([aria-busy]) .all-players-grid').waitFor();
   assert.equal(await at('.roster-identity-name').textContent(),'Aspen');
   await at('[data-clear-directory]').click();
   await at('#directory-results:not([aria-busy]) .all-players-grid').waitFor();
   await at('.records-pagination').getByRole('button',{name:'Next',exact:true}).click();
   await at('#directory-results:not([aria-busy]) .all-players-grid').waitFor();
   assert.equal(await at('.roster-identity-name').first().textContent(),'Willow');
   assert.equal(requests.filter(r=>r.directoryView).at(-1).page,1);
   await shot('players-page');
   await at('.records-pagination').getByRole('button',{name:'First',exact:true}).click();
   await at('#directory-results:not([aria-busy]) .all-players-grid').waitFor();
   await page.evaluate(()=>document.querySelector('[data-hub-shortcut="admin"][data-hub-tab="ownership"]').click());
   const recon=at('.reconcile');
   await recon.locator('.rc-row').first().waitFor();
   await recon.getByRole('searchbox').fill('missing');
   await recon.locator('.rc-rows .rc-empty').filter({hasText:'No results'}).waitFor();
   await recon.getByRole('searchbox').fill('8123456789');
   await recon.getByRole('searchbox').press('Enter');
   const sort=recon.getByRole('combobox',{name:'Sort by'}),scope=recon.getByRole('combobox',{name:'Filter',exact:true});
   await sort.selectOption('oldest');await scope.selectOption('undated');
   await recon.locator('[data-id="name-2"]').click();
   await recon.locator('.rc-warning').first().waitFor();
   assert.equal(await recon.locator('.rc-absent').count(),2);
   assert(await recon.locator('[data-mode="chart"]').isDisabled());
   assert.deepEqual(await recon.locator('.rc-stage').allTextContents(),['Earlier','Next']);
   const returnToList=async()=>{if(await recon.locator('.rc-back').isVisible())await recon.locator('.rc-back').click();};
   const reorder=recon.getByRole('button',{name:'Reorder',exact:true});
   const editor=recon.locator('.rc-editor'),saveOrder=editor.getByRole('button',{name:'Save order'});
   await reorder.click();
   assert(await saveOrder.isDisabled());
   assert(await editor.evaluate(n=>n.scrollWidth<=n.clientWidth+2));
   await page.keyboard.press('Escape');
   await returnToList();
   await scope.selectOption('changed');
   const orderCase=recon.locator('[data-id="name-order"]');
   await orderCase.waitFor();
   assert.deepEqual(await orderCase.locator('.rc-trail bdi').allTextContents(),ordered);
   await orderCase.click();
   await reorder.waitFor();
   const chain=recon.locator('.rc-chain');
   assert.deepEqual(await chain.locator('bdi').allTextContents(),ordered);
   assert.equal(await chain.locator('.rc-occurrence:last-child small').textContent(),'Latest');
   assert(await chain.locator('.rc-latest').evaluate(b=>b.offsetHeight<26));
   assert.equal(await recon.locator('.rc-order-title bdi').textContent(),'1 / 3');
   if(process.env.STATUS_PREVIEW)await recon.screenshot({path:path.join(process.env.STATUS_PREVIEW,'sequence-'+width+'.png')});
   const historyButton=recon.getByRole('button',{name:'Review History',exact:true});
   await historyButton.click();
   assert.equal(await recon.locator('.rc-actions, .rc-reorder, .rc-sort-row').count(),0);
   assert.deepEqual(await recon.locator('.rc-record-entry .rc-source').allTextContents(),
     ['Duplicate merge','Alliance Hub','LWServers roster import','Nova Scout map','Nova Scout profile']);
   assert.equal(await recon.locator('.rc-record-entry').count(),4);
   assert.equal(await recon.locator('.rc-record-entry time').count(),4);
   assert.equal(await recon.locator('.rc-record-entry').nth(1).locator('small').textContent(),'Date not recorded');
   if(process.env.STATUS_PREVIEW)await recon.screenshot({path:path.join(process.env.STATUS_PREVIEW,'review-'+width+'.png')});
   await recon.locator('.rc-history .rc-review').click();
   await reorder.click();
   assert.equal(await recon.locator('.rc-actions').count(),0);
   const handles=editor.locator('.rc-handle');
   await editor.locator('.rc-up').nth(2).click();
   assert(await saveOrder.isDisabled());
   await editor.locator('.rc-error').waitFor();
   await editor.getByRole('button',{name:'Cancel'}).click();
   assert.deepEqual(await chain.locator('bdi').allTextContents(),ordered);
   assert.equal(requests.filter(r=>r.decision==='reorder').length,0);
   await reorder.click();
   if(width===1440||width===990){
    await handles.nth(3).dragTo(handles.nth(1));
   }else if(width===390){
    await editor.scrollIntoViewIfNeeded();
    const client=await page.context().newCDPSession(page);
    const source=await handles.nth(3).boundingBox(),target=await handles.nth(1).boundingBox();
    const touch=(type,y)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:y?[{x:source.x+8,y}]:[]});
    await touch('touchStart',source.y+15);
    await touch('touchMove',source.y-18);
    await touch('touchMove',target.y+15);
    await touch('touchEnd');await client.detach();
   }else{
    await editor.locator('.rc-up').nth(3).focus();
    await page.keyboard.press('Enter');await page.keyboard.press('Space');
   }
   assert.deepEqual(await editor.locator('.rc-trail bdi').allTextContents(),['Alder','Cedar','Birch','Alder']);
   assert.deepEqual(await editor.locator('.rc-handle .rc-source').allTextContents(),
     ['Duplicate merge','Alliance Hub','Nova Scout profile','LWServers roster import','Nova Scout map']);
   assert(await editor.evaluate(n=>n.scrollWidth<=n.clientWidth+2));
   if(process.env.STATUS_PREVIEW)await recon.screenshot({path:path.join(process.env.STATUS_PREVIEW,'editor-'+width+'.png')});
   if(width===390||width===1440){
    for(const lang of ['de','ar','en']){
     await at('#hub-language').selectOption(lang);
     await at('html[lang="'+lang+'"]').waitFor({state:'attached'});
     assert(await editor.evaluate(n=>n.scrollWidth<=n.clientWidth+2));
     assert.deepEqual(await editor.locator('.rc-trail bdi').allTextContents(),['Alder','Cedar','Birch','Alder']);
    }
   }
   await saveOrder.click();
   await recon.locator('.rc-observation').filter({hasText:'Manual order'}).waitFor();
   assert.equal(requests.filter(r=>r.focusCase==='name-order').at(-1).page,1);
   assert.deepEqual(await chain.locator('bdi').allTextContents(),['Alder','Cedar','Birch','Alder']);
   assert.deepEqual(await recon.locator('.rc-player').allTextContents(),['Alder','Cedar']);
   assert.deepEqual(await chain.locator('.rc-source').allTextContents(),['Duplicate merge','Nova Scout profile','LWServers roster import','Nova Scout map']);
   await historyButton.click();
   assert.equal(await recon.locator('.rc-history>.rc-stamp .rc-source').textContent(),'Manual order');
   await page.keyboard.press('Escape');
   assert.equal(await recon.locator('.rc-warning').count(),0);
   await recon.locator('summary').click();
   await recon.getByText('Original evidence',{exact:true}).waitFor();
   await returnToList();
   await recon.locator('.rc-clear').click();
   await recon.locator('[data-id="name-1"]').waitFor();
   assert.equal(await sort.inputValue(),'priority');assert.equal(await scope.inputValue(),'all');
   await sort.selectOption('oldest');await scope.selectOption('multi');
   await recon.getByRole('checkbox').check();
   await recon.locator('.rc-row').first().click();
   await recon.locator('.rc-compare').waitFor();
   assert.equal(requests.filter(r=>r.operation==='reconcile'&&!r.caseId).at(-1).scope,'multi');
   assert.equal(requests.filter(r=>r.operation==='reconcile'&&!r.caseId).at(-1).sort,'oldest');
   assert.equal(await recon.locator('.rc-step').textContent(),'Aspen');
   assert.equal(await recon.locator('.rc-evidence').count(),2);
   assert.deepEqual(await recon.locator('.rc-difference dd').allTextContents(),['+1','+38,089,942','+482,996']);
   await recon.locator('.rc-evidence img').first().waitFor();
   assert(await recon.evaluate(n=>n.scrollWidth<=n.clientWidth+2));
   await recon.scrollIntoViewIfNeeded();
   const checkWidth=async where=>{
    const spills=await recon.evaluate(n=>[n,...n.querySelectorAll('.rc-rows,.rc-menus,.rc-person,.rc-mode,.rc-matrix,.rc-chart,.rc-actions,.rc-row,.rc-case-head,.rc-view-tools,.rc-top,.rc-tabs,.rc-menu')].filter(t=>t.clientWidth&&t.scrollWidth>t.clientWidth+2).map(t=>[t.className,t.clientWidth,t.scrollWidth]));
    assert.deepEqual(spills,[],where+' '+width+' '+JSON.stringify(spills));
   };
   const reconShot=async label=>{
    await checkWidth(label);
    if(process.env.STATUS_PREVIEW)await recon.screenshot({path:path.join(process.env.STATUS_PREVIEW,label+'-'+width+'.png')});
   };
   await reconShot('recon');
   const view=mode=>recon.locator('[data-mode="'+mode+'"]').click();
   await view('table');
   assert.equal(await recon.locator('.rc-matrix tbody tr').count(),5);
   assert.equal(await recon.locator('.rc-matrix tbody tr').first().locator('td').last().textContent(),'31');
   await reconShot('table');
   await theme('dark');await view('chart');
   assert.equal(await recon.locator('.rc-bars').count(),3);
   assert.equal(await recon.locator('.rc-bars').first().locator('.rc-bar span').last().evaluate(n=>n.style.width),'100%');
   await reconShot('chart');
   await view('cards');await recon.locator('.rc-evidence img').first().waitFor();
   await reconShot('cards-dark');await theme('light');
   if(width===390||width===1440){
    await recon.getByRole('button',{name:'Open profile',exact:true}).click();
    await at('#directory-profile .owner-stack').waitFor();
    await at('#directory-profile .player-close').click();
    await recon.locator('.rc-compare').waitFor();
   }

   await recon.locator('summary').click();
   assert.equal(await recon.locator('.rc-proof').count(),4);
   await recon.locator('summary').click();
   const hit=word=>recon.locator('.rc-actions').getByRole('button',{name:word,exact:true}).click();
   await hit('Same user with new name');await hit('Cancel');
   assert.deepEqual(requests.filter(r=>r.action==='hub-content-save'&&r.operation==='reconcile').map(r=>r.decision),['reorder']);
   await hit('Review later');await hit('Confirm');
   await recon.locator('.rc-notice').filter({hasText:'Saved'}).waitFor();
   await recon.locator('.rc-tabs button').nth(1).click();
   await recon.locator('.rc-row').first().click();
   await hit('New user with different name');await hit('Confirm');
   await recon.locator('.rc-notice').filter({hasText:'Saved'}).waitFor();
   await recon.locator('.rc-tabs button').nth(2).click();
   await recon.locator('.rc-row').first().click();
   await recon.locator('.rc-saved').waitFor();
   assert.equal(await recon.locator('.rc-actions button').count(),0);assert.equal(await reorder.count(),0);
   if(width===390||width===1440){
    for(const lang of ['de','ar','en']){
     await at('#hub-language').selectOption(lang);
     await at('html[lang="'+lang+'"]').waitFor({state:'attached'});
     await checkWidth('reconciliation '+lang);
    }
   }
   assert.deepEqual(requests.filter(r=>r.action==='hub-content-save'&&r.operation==='reconcile').map(r=>r.decision),['reorder','later','passed']);
   await go('records');
   await at('.all-players-grid tbody tr').first().waitFor();
   if(width===390||width===1440){
    for(const lang of ['de','ar']){
     await at('#hub-language').selectOption(lang);
     await at('html[lang="'+lang+'"]').waitFor({state:'attached'});
     await shot('players-'+lang);
     await go('stars');
     await at('.as-leaders').waitFor();
     await shot('stars-'+lang);
     await go('meteorite');
     await at('.meteor-day summary').first().waitFor();
     await shot('meteorite-'+lang);
     await go('records');
     await at('.all-players-grid tbody tr').first().waitFor();
    }
   }
   assert.deepEqual(errors,[]);
   await page.close();
   console.log('Passed at',width);
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

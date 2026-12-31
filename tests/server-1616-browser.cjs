// Run from the portal root. All assets and service replies are resolved offline.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const url='https://hub.test/alliance-hub.html#server-1616';
const now='2026-12-31T06:30:00Z',captures=['2026-12-31T06:21:00Z','2026-12-30T06:21:00Z'];
const teams=[['NvSP','Nova Sapphire'],['LA','Lunar Alliance'],['TN','True North'],['MiXe','Midnight Express'],['STAR','Starlight'],['Dusk','Dusk Riders'],['SEA','Sea Kings'],['W','West']].map(([tag,name],i)=>({tag,name,id:String(i+1).repeat(32)}));
const names=['Aurora','Blue Jay','Cedar','Daybreak','Echo','Fern','Gale','Hawk','Indigo','Juno','Kestrel','Lark','Meadow','Northwind','Orion','Pine','Quartz','River','Sage','Tundra','Umber','Violet','Wren','Xander','Yarrow','Zephyr','Zinnia'];
const players=names.map((name,i)=>({key:'p'+i,name,server:'1616',alliance:teams[i%teams.length].tag,sourceUid:String(10506100+i),
 rosterEstimatedTimezone:i===1?'Asia/Tokyo':null,rosterTimezone:i===0?'Asia/Kathmandu':i===9?'America/New_York':null,
 directoryAllianceRank:'R'+(i<8?5:3),power:187.5-i,kills:i===2?0:3482510-i*2647,hqLevel:35-i%3}));
// A full captured roster is independent of the paged server-wide directory fixture.
const northRoster=players.filter(p=>p.alliance==='TN');
while(northRoster.length<100){
 const index=northRoster.length;
 northRoster.push({...northRoster[0],name:index===99?'Polar Summit':'North '+(index+1),key:'north'+index,
  sourceUid:String(11304600+index),directoryAllianceRank:'R3'});
}
// The tag-only board can include historic directory records past the 100-row read limit.
const westDirectory=players.filter(p=>p.alliance==='W').concat(Array.from({length:100},(_,i)=>({
 ...players[7],key:'west'+i,name:'West '+(i+1),sourceUid:String(11308600+i),directoryAllianceRank:'R3'
})));
function directory(b){
 const filters=b.filter?.children||[];
 const tag=filters.find(f=>f.field==='alliance')?.value;
 const matches=(tag==='W'?westDirectory:players).filter(p=>(!tag||tag===p.alliance)&&(p.server.includes(b.query)||p.name.toLowerCase().includes((b.query||'').toLowerCase())));
 const start=b.page*b.pageSize;
 return {players:matches.slice(start,start+b.pageSize),totalCount:matches.length};
}
function board(b){
 const members=b.board==='members',prior=b.capturedAt===captures[1];
 const team=teams.find(t=>t.id===b.allianceId);
 const roster=team?.tag==='TN'?northRoster:players.filter(p=>p.alliance===team?.tag);
 const results=members?roster.map((p,i)=>({
  name:prior&&!i?'Old Captain':p.name,key:(prior&&!i)||p.name==='River'||(team.tag!=='NvSP'&&b.linkProfiles!==true)?null:p.key,tag:team.tag,rank:i+1,role:i?3:5,
  rosterTimezone:p.rosterTimezone,rosterEstimatedTimezone:p.rosterEstimatedTimezone,
  thp:prior?null:[105000000,120000000,null,120000000,0][i],
  score:(prior?178012452:182013452)-i*120035,kills:p.kills,hq:p.hqLevel,professionType:101,professionLevel:90,
  ...(!prior&&i?{previousRank:i+1,previousRole:3,previousScore:178012452-i*120035}:{})
 })):teams.map(({id,name,tag},i)=>({name,tag,rosterId:i===7?null:id,rank:i+1,score:13945721234-i*158223155,
  previousRank:i+1,previousScore:13945721234-i*158223155+(i%2?1567846:-4364523)}));
 return {allowed:true,server:1616,board:b.board,allianceId:b.allianceId,...(b.linkProfiles?{}:{servers:[1616],alliances:teams,captures}),
  ...(members&&!prior&&b.linkProfiles===true?{priorResults:board({...b,capturedAt:captures[1]}).results}:{}),
  observedAt:b.capturedAt||captures[0],previousAt:prior?null:captures[1],results};
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,
  args:['--disable-background-networking','--disable-component-update','--no-first-run','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{
 for(const width of [1440,390]){
  const mobile=width<620;
  const page=await browser.newPage({serviceWorkers:'block',hasTouch:mobile,viewport:{width,height:mobile?844:960},reducedMotion:mobile?'reduce':'no-preference'});
  page.setDefaultTimeout(4500);
  const errors=[],calls=[],timings=new Map();
  let failure='',hold,peak=0,active=0;
  const apiDelay=45;
  page.on('pageerror',e=>errors.push(e.message));
  await page.clock.setFixedTime(new Date(now));
  await page.addInitScript(()=>{
   sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'sample',leaderEmail:'leader@example.test',role:'r4'}}));
   localStorage.setItem('nova-portal-theme','light');
   localStorage.setItem('nova-portal-language','en');
  });
  await page.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin==='https://hub.test'){
    const file=path.resolve('.'+u.pathname);
    if(!file.startsWith(process.cwd()+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.abort();
    return route.fulfill({path:file});
   }
   if(u.pathname.endsWith('nova-transparent.png'))return route.fulfill({path:path.resolve('vendor/nvsp/nova-blue.png')});
   if(u.hostname!=='dycbjythqwumyzseskfh.supabase.co'){
    if(!['fonts.googleapis.com','fonts.gstatic.com'].includes(u.hostname))errors.push('Unexpected host '+u.hostname);
    return route.abort();
   }
   const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST'};
   if(req.method()==='OPTIONS')return route.fulfill({headers});
   if(req.method()!=='POST')return route.abort();
   const b=req.postDataJSON();calls.push(b);timings.set(b,{start:Date.now()});
   peak=Math.max(++active,peak);
   try{
    const reply=(json,status=200)=>route.fulfill({json,status,headers});
    await new Promise(resolve=>setTimeout(resolve,apiDelay));
    if(hold?.matches(b))await hold.wait;
    if(b.action==='hub-access')return reply(failure==='access'?{allowed:false}:{role:'r4',alliances:['NvSP'],displayName:'River Sky'});
    if(b.operation==='server-standings'){
     if(b.server!==1616||!['alliance_power','members'].includes(b.board))errors.push('Wrong board');
     if(b.board==='members'&&!teams.some(t=>t.id===b.allianceId))errors.push('Wrong team');
     if(b.capturedAt&&b.capturedAt!==captures[1])errors.push('Wrong capture');
     if(failure==='board')return reply({error:'Unavailable'},503);
     if(failure==='denied')return reply({allowed:false});
     return reply(board(b));
    }
    if(b.directoryView){
     if(failure==='directory')return reply({error:'Unavailable'},503);
     if(failure==='denyDirectory')return reply({error:'Access denied'},403);
     return reply(directory(b));
    }
    if(b.action==='profile'&&b.playerKey&&!b.profileOperation)return reply({key:b.playerKey,details:[...players,...northRoster,...westDirectory].find(p=>p.key===b.playerKey),revision:1,hr:[],activity:[],badges:[],alliances:['NvSP']});
    if(b.action==='hub-squad-history')return reply({history:[],current:null,scoutStats:null});
    if(b.action==='hub-content-list')return reply(b.kind==='r3-plus'?{kind:b.kind,players:[]}:[]);
    if(b.action==='player-search')return reply([]);
    return reply({});
   }finally{active--;timings.get(b).end=Date.now();}
  });
  const pause=matches=>{
   const {promise:wait,resolve:release}=Promise.withResolvers();
   hold={matches,wait};
   const begun=page.waitForRequest(req=>req.method()==='POST'&&matches(req.postDataJSON()));
   return {begun,release:()=>{hold=null;release();}};
  };
  const root=page.locator('[data-section="server-1616"]'),menu=page.locator('#hub-server-1616-menu');
  const retry=root.getByRole('button',{name:'Try Again',exact:true}).first();
  const player=name=>root.locator('[data-s16-player]').filter({hasText:name}).first();
  const team=tag=>root.locator('[data-s16-team]').filter({hasText:tag}).first();
  const submenu=tag=>menu.locator('button[data-server-team]').filter({hasText:tag}).first();
  const input=root.locator('#s16-query');
  const activate=el=>mobile?el.tap():el.click();
  const sidebar=async()=>{
   if(mobile&&await page.locator('#hub-panel').getAttribute('aria-expanded')==='false')await activate(page.locator('#hub-panel'));
   const group=page.locator('[data-hub-group="players"]');
   if(await group.getAttribute('aria-expanded')==='false')await activate(group);
  };
  const expand=async()=>{
   await sidebar();
   if(!await menu.evaluate(el=>el.open))await activate(menu.locator('summary'));
  };
  const shot=async label=>{
   await page.evaluate(async()=>{await document.fonts.ready;await Promise.all(document.querySelector('[data-section=server-1616]').getAnimations({subtree:true}).filter(a=>a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));});
   const spill=await page.evaluate(()=>[document.documentElement,document.querySelector('[data-section="server-1616"]')].filter(el=>el.scrollWidth>el.clientWidth+2).map(el=>[el.className,el.clientWidth,el.scrollWidth]));
   assert.deepEqual(spill,[],label);
   if(process.env.SERVER1616_PREVIEW)await page.screenshot({path:path.join(process.env.SERVER1616_PREVIEW,label+'-'+width+'.png')});
  };
  const profile=page.locator('#directory-profile[open]'),snapshot=page.locator('#s16-snapshot[open]');
  const mini=name=>root.locator('.s16-mini').getByRole('button',{name,exact:true}).first();
  const fullProfile=async(trigger,name,key,keyboard=false)=>{
   const before=calls.length;
   if(keyboard)await trigger.press('Enter');else await activate(trigger);
   await profile.locator('.player-header h2').filter({hasText:name}).waitFor();
   assert.equal(await snapshot.count(),0);
   assert.deepEqual(calls.slice(before).filter(b=>b.action==='profile'&&!b.profileOperation).map(b=>b.playerKey),[key]);
   await page.keyboard.press('Escape');await profile.waitFor({state:'hidden'});
  };
  const snapshotProfile=async(trigger,name,label,keyboard=false)=>{
   const before=calls.length;
   if(keyboard)await trigger.press('Enter');else await activate(trigger);
   await snapshot.locator('h2').filter({hasText:name}).waitFor();
   assert.equal(await profile.count(),0);
   const departed=name==='Old Captain';
   assert.match(await snapshot.locator('.s16-mast bdi').innerText(),/LA/);
   assert.deepEqual(await snapshot.locator('time').evaluateAll(rows=>rows.map(row=>Date.parse(row.dateTime))),
    (departed?[captures[1]]:captures).map(Date.parse));
   const field=label=>snapshot.locator('dt').filter({hasText:label}).first().evaluate(dt=>dt.nextElementSibling.textContent);
   assert.equal(await field('Power'),departed?'178,012,452':'181,773,382');
   assert.equal(await field('Member Rank'),departed?'R5':'R3');
   assert.equal(await field('Profession level'),'90');
   assert.ok(await snapshot.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   if(label)await shot(label);
   if(keyboard)await page.keyboard.press('Escape');else await activate(snapshot.getByRole('button',{name:'Close'}));
   await snapshot.waitFor({state:'hidden'});
   if(keyboard)assert.ok(await trigger.evaluate(el=>el===document.activeElement),'Closing snapshot restores keyboard focus');
   assert.ok(!calls.slice(before).some(b=>b.action==='profile'||b.directoryView),'An unverified name must not trigger a profile lookup');
  };
  const themes=async label=>{
   for(const theme of ['light','dark']){
    const toggle=page.locator('#hub-theme-toggle');
    if((await toggle.getAttribute('aria-checked')==='true')!==(theme==='dark'))await activate(toggle);
    await page.locator('html[data-hub-theme='+theme+']').waitFor({state:'attached'});
    await page.waitForFunction(()=>!document.documentElement.matches(':active-view-transition'));
    await shot(label+'-'+theme);
    const digits=root.locator('.s16-list .player-time-digits').first();
    await digits.waitFor();
    assert(await digits.evaluate(async n=>{
     const font=await document.fonts.load('15px "Nova Station Digits"',n.textContent);
     return font.length===1&&getComputedStyle(n).fontFamily.includes('Nova Station Digits')
       &&n.scrollWidth<=n.clientWidth+1&&n.scrollHeight<=n.clientHeight+1;
    }),'Ticker font loaded and digits fit the display');
    if(mobile){
     await digits.evaluate(n=>n.scrollIntoView({block:'center',inline:'end',behavior:'instant'}));
     await shot(label+'-ticker-'+theme);
     assert(await digits.evaluate(n=>{
      const box=n.getBoundingClientRect(),name=n.closest('tr').cells[0].getBoundingClientRect();
      return box.left>=name.right-1&&box.right<=innerWidth;
     }));
     await root.locator('.s16-results').evaluate(n=>n.scrollLeft=0);
     await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
    }
    if(label==='team'){
     await snapshotProfile(mini('River'),'River','snapshot-'+theme,theme==='light');
     await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
    }
    if(mobile){
     const nameColumn=root.locator('.s16-list th').first();
     await nameColumn.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
     await shot(label+'-rows-'+theme);
     assert.ok((await nameColumn.boundingBox()).width>=85,'Player names need a readable first column');
     assert.ok(await root.locator('.s16-results').evaluate(el=>{
      const first=el.querySelector('th'),start=first.getBoundingClientRect().x;
      el.scrollLeft=el.scrollWidth;
      const end=el.querySelector('th:last-child').getBoundingClientRect().right;
      const fixed=Math.abs(start-first.getBoundingClientRect().x)<2;
      el.scrollLeft=0;
      return fixed&&end<=el.getBoundingClientRect().right+2;
     }),'Mobile table keeps names in view and reaches the last column');
     await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
    }
   }
  };
  try{
   const opened=Date.now();
   await page.goto(url+'/'+teams[1].id,{waitUntil:'domcontentloaded'});
   await page.locator(mobile?'#hub-panel':'[data-hub-group=players]').waitFor();
   const nav=Date.now()-opened;
   await page.waitForFunction(()=>document.querySelector('.s16-list tbody')?.textContent.includes('Blue Jay'));
   const rowsMs=Date.now()-opened;
   await page.waitForFunction(()=>!!document.querySelector('.s16-moves summary'));
   const comparisonMs=Date.now()-opened;
   // Fixed observation window includes the same optional sidebar reads on both builds.
   await page.waitForTimeout(Math.max(0,600-comparisonMs));
   await shot('direct-team');
   const boardCalls=calls.filter(b=>b.board);
   console.log('Team entry',JSON.stringify({width,apiDelay,nav,rowsMs,comparisonMs,requests:calls.length,peak,
    readings:boardCalls.map(b=>[b.board,timings.get(b).start-opened,timings.get(b).end-opened]),
    linked:await root.locator('.s16-mini button').count()}));
   assert.ok(await root.locator('.s16-mini').first().getByRole('button',{name:'Blue Jay'}).isVisible(),'Non-NvSP leaders must open a profile');
   assert.equal(boardCalls.length,2);
   const members=boardCalls.find(b=>b.board==='members'),power=boardCalls.find(b=>b.board==='alliance_power');
   assert.equal(members.linkProfiles,true);
   assert.equal(members.allianceId,teams[1].id);
   assert.ok(timings.get(members).start<timings.get(power).end&&timings.get(power).start<timings.get(members).end,'Direct team and board reads must overlap');
   calls.length=0;peak=0;
   if(!mobile){
    await page.goto(url.replace('.html','.html?records').replace('server-1616','records'));
    await page.locator('#directory-results').getByText('Aurora',{exact:true}).first().waitFor();
    assert.equal(calls.filter(b=>b.board).length,0);
    failure='board';await expand();const menuRetry=menu.locator('[data-server-retry]');
    await menuRetry.waitFor();failure='';await menuRetry.press('Enter');
    await submenu('TN').waitFor();assert.equal(new URL(page.url()).hash,'#records');
    calls.length=0;peak=0;
   }
   const start=Date.now();
   await page.goto(url.replace('.html','.html?direct'),{waitUntil:'domcontentloaded'});
   await page.locator(mobile?'#hub-panel':'[data-hub-group=players]').waitFor();
   const navigationMs=Date.now()-start;
   await player('Aurora').waitFor();await team('LA').waitFor();
   assert.equal(calls.filter(b=>b.board==='alliance_power').length,1);
   assert.equal(calls.filter(b=>b.directoryView).length,1);
   assert.deepEqual(calls.find(b=>b.directoryView).filter,{mode:'all',children:[{field:'server',op:'eq',value:'1616'}]});
   const readyMs=Date.now()-start;
   assert.equal(await root.locator('.s16-list th').nth(4).innerText(),'Local time');
   assert.equal(await root.locator('.s16-list tbody tr').first().locator('td').nth(4).innerText(),'12:15');
   assert.equal(await root.locator('.s16-list thead th').nth(3).innerText(),'THP');
   assert.equal(await root.locator('.s16-list tbody tr').first().locator('td').nth(3).innerText(),'187.5M');
   await themes('server');
   console.log('Server 1616', {width,apiDelay,navigationMs,readyMs,requests:calls.length,peak});
   for(const lang of ['de','ar','en']){
    await page.locator('#hub-language').selectOption(lang,{force:true});
    await page.locator('html[lang="'+lang+'"]').waitFor({state:'attached'});
    if(lang==='ar')assert.equal(await page.locator('html').getAttribute('dir'),'rtl');
    await player('Aurora').waitFor();
    if(lang!=='en'){
     const words=require('../locales/hub/'+lang+'.json');
     await root.getByText(words['All 1616 Players'],{exact:true}).waitFor();
     assert.equal(await input.getAttribute('placeholder'),words['Search by name or alliance']);
     await shot('server-'+lang);
    }
   }
   await activate(root.locator('[data-s16-next]'));await player('Zinnia').waitFor();
   assert.equal(calls.filter(b=>b.directoryView).at(-1).page,1);
   await activate(root.locator('[data-s16-prev]'));await player('Aurora').waitFor();
   await input.fill('Kestrel');await input.press('Enter');await player('Aurora').waitFor({state:'hidden'});
   await player('Kestrel').waitFor();
   assert.equal(calls.filter(b=>b.directoryView).at(-1).query,'Kestrel');
   await player('Kestrel').press('Enter');
   await profile.locator('.player-header h2').filter({hasText:'Kestrel'}).waitFor();
   await page.keyboard.press('Escape');await profile.waitFor({state:'hidden'});
   assert.equal(await input.inputValue(),'Kestrel');
   await activate(team('LA'));
   await player('Blue Jay').waitFor();
   assert.equal(new URL(page.url()).hash,'#server-1616/'+teams[1].id);
   const changes=root.locator('.s16-moves');
   await changes.getByText('Roster changes').waitFor();
   assert.equal(await changes.locator('summary').count(),2);
   assert.equal(calls.filter(b=>b.allianceId===teams[1].id&&b.capturedAt===captures[1]).length,0);
   await themes('team');
   const list=root.locator('.s16-list'),sort=root.locator('.s16-form select');
   const headings=await list.locator('th').allTextContents();
   const timeIndex=headings.indexOf('Local time');
   assert.ok(timeIndex>0);
   const powerIndex=headings.indexOf('Power'),thpIndex=headings.indexOf('THP');
   assert.ok(powerIndex>0&&thpIndex===powerIndex+1,'Power and THP should appear in adjacent columns');
   await sort.selectOption('thp');
   assert.deepEqual(await list.locator('[data-s16-player]').allTextContents(),['Juno','Zephyr','Blue Jay','River']);
   assert.deepEqual(await list.locator('tbody td:nth-child('+(timeIndex+1)+')').allTextContents(),['01:30','—','≈15:30','—']);
   assert.deepEqual(await list.locator('tbody td:nth-child('+(thpIndex+1)+')').allTextContents(),['120M','120M','105M','—']);
   assert.equal(await list.locator('tbody tr').first().locator('td').nth(powerIndex).innerText(),'181.89M');
   await list.locator('th').nth(thpIndex).evaluate(el=>el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'}));
   const bothVisible=await list.evaluate((el,index)=>{
    const cells=el.tHead.rows[0].cells;
    return cells[index-1].getBoundingClientRect().left>=cells[0].getBoundingClientRect().right-1&&
      cells[index].getBoundingClientRect().right<=el.parentElement.getBoundingClientRect().right+1;
   },thpIndex);
   assert.ok(bothVisible,'Power and THP must fit together beside sticky names');
   await shot('team-thp');
   await root.locator('.s16-results').evaluate(el=>el.scrollLeft=0);
   await sort.selectOption('power');
   assert.equal(await list.locator('[data-s16-player]').first().textContent(),'Blue Jay');
   await fullProfile(mini('Blue Jay'),'Blue Jay','p1',true);
   await fullProfile(mini('Juno'),'Juno','p9');
   await snapshotProfile(root.locator('.s16-list').getByRole('button',{name:'River'}),'River','',true);
   await activate(changes.locator('summary').filter({hasText:'Departed'}));await changes.getByText('Old Captain').waitFor();
   await snapshotProfile(changes.getByRole('button',{name:'Old Captain'}),'Old Captain','departed-dark',true);
   await activate(changes.locator('summary').filter({hasText:'Joined'}));await changes.getByText('Blue Jay').waitFor();
   await fullProfile(changes.getByRole('button',{name:'Blue Jay'}),'Blue Jay','p1',true);
   await input.fill('Juno');await input.press('Enter');
   assert.equal(await root.locator('.s16-list tbody tr').count(),1);
   assert.equal(await root.locator('.s16-list [data-s16-player]').textContent(),'Juno');
   await activate(root.locator('.s16-list tbody td').last());
   await profile.locator('.player-header h2').filter({hasText:'Juno'}).waitFor();
   await page.keyboard.press('Escape');await profile.waitFor({state:'hidden'});
   await activate(root.getByRole('button',{name:'Reset',exact:true}));
   assert.equal(await root.locator('.s16-list tbody tr').count(),4);
   await expand();await submenu('TN').waitFor();await shot('menu-dark');
   assert.deepEqual(await menu.locator('button[data-server-team]').evaluateAll(nodes=>nodes.map(n=>n.dataset.serverTeam)),teams.slice(0,6).map(t=>t.id));
   assert.equal(await submenu('LA').getAttribute('aria-current'),'page');
   const beforeNorth=calls.length;
   await activate(submenu('TN'));await player('Cedar').waitFor();
   assert.equal(await player('Blue Jay').count(),0);
   assert.equal(new URL(page.url()).hash,'#server-1616/'+teams[2].id);
   const northRows=root.locator('.s16-list tbody tr');
   assert.equal(await northRows.count(),100,'Alliance members must be one complete list');
   assert.equal(await root.locator('.s16-pager:visible,[data-s16-next]:visible,[data-s16-prev]:visible').count(),0);
   assert.equal(await northRows.last().locator('.s16-place').innerText(),'100');
   assert.equal(await northRows.nth(4).locator('td').nth(thpIndex).innerText(),'0');
   await fullProfile(northRows.last().getByRole('button',{name:'Polar Summit'}),'Polar Summit','north99');
   await input.fill('Polar Summit');await input.press('Enter');
   assert.equal(await northRows.count(),1);assert.equal(await northRows.first().locator('.s16-place').innerText(),'100');
   await activate(root.getByRole('button',{name:'Reset',exact:true}));
   assert.equal(await northRows.count(),100);
   assert.equal(await northRows.last().locator('[data-s16-player]').textContent(),'Polar Summit');
   assert.equal(calls.slice(beforeNorth).filter(b=>b.board==='members').length,1,'Search and reset must reuse the full roster');
   await northRows.last().scrollIntoViewIfNeeded();
   await shot('full-roster-end');
   assert.ok(await northRows.last().locator('.s16-place').evaluate(el=>{
    const text=document.createRange();text.selectNodeContents(el);
    return text.getClientRects().length===1;
   }),'Rank 100 must fit on one line');
   await activate(root.locator('[data-s16-back]'));
   await team('LA').waitFor();
   assert.equal(await input.inputValue(),'Kestrel');
   await player('Kestrel').waitFor();
   await sidebar();await activate(page.locator('[data-hub-view="records"]'));
   await page.locator('#directory-results').getByText('Aurora',{exact:true}).first().waitFor();
   assert.ok(!calls.filter(b=>b.directoryView).at(-1).filter.children.length);
   await expand();await activate(menu.locator('[data-hub-view="server-1616"]'));
   await team('LA').waitFor();
   assert.equal(await input.inputValue(),'Kestrel');
   await player('Kestrel').waitFor();
   await input.fill('Absent');await input.press('Enter');await root.getByText('No players found',{exact:true}).waitFor();
   assert.equal(await root.locator('[data-s16-player]').count(),0);
   if(!mobile){
    await activate(root.getByRole('button',{name:'All alliances',exact:true}));
    const westStart=calls.length;await activate(team('West'));await player('Hawk').waitFor();
    assert.equal(new URL(page.url()).hash,'#server-1616/tag-W');
    assert.deepEqual(calls.filter(b=>b.directoryView).at(-1).filter.children,
     [{field:'server',op:'eq',value:'1616'},{field:'alliance',op:'eq',value:'W'}]);
    assert.deepEqual(calls.slice(westStart).filter(b=>b.directoryView).map(b=>[b.page,b.pageSize]),[[0,100],[1,100]]);
    assert.equal(await root.locator('.s16-list tbody tr').count(),103);
    assert.equal(await root.locator('.s16-pager:visible').count(),0);
    await fullProfile(root.locator('.s16-list tbody tr').last().getByRole('button',{name:'West 100'}),'West 100','west99',true);
    await activate(root.locator('[data-s16-back]'));await team('MiXe').waitFor();
    const slow=pause(slowMatch);
    function slowMatch(b){return b.board==='members'&&b.allianceId===teams[3].id&&!b.capturedAt;}
    await activate(team('MiXe'));await slow.begun;
    await expand();await activate(submenu('STAR'));await player('Echo').waitFor();
    const late=page.waitForResponse(res=>res.request().method()==='POST'&&slowMatch(res.request().postDataJSON()));
    slow.release();await late;await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    assert.ok(await player('Echo').isVisible());assert.equal(await player('Daybreak').count(),0);
    assert.equal(new URL(page.url()).hash,'#server-1616/'+teams[4].id);
    await page.goto(url.replace('.html','.html?link')+'/'+teams[1].id);await player('Blue Jay').waitFor();
    assert.equal(await player('Echo').count(),0);
    const delayed=pause(b=>b.board==='alliance_power');
    await page.goto(url.replace('.html','.html?restart'),{waitUntil:'domcontentloaded'});
    await player('Aurora').waitFor();await delayed.begun;
    assert.ok(await input.isEnabled());
    delayed.release();await team('LA').waitFor();
    failure='directory';await page.reload();await retry.waitFor();
    await team('LA').waitFor();failure='';await activate(retry);await player('Aurora').waitFor();
    failure='board';await page.reload();await retry.waitFor();await player('Aurora').waitFor();
    failure='';await activate(retry);await team('LA').waitFor();
    failure='denyDirectory';await input.fill('Echo');await input.press('Enter');
    await root.getByText('Leader access required',{exact:true}).first().waitFor();
    assert.equal(await root.locator('[data-s16-player],[data-s16-team]').count(),0);
    assert.equal(await menu.locator('[data-server-team]').count(),0);
    assert.equal(calls.filter(b=>b.directoryView&&b.query==='Echo').length,1);
    failure='denied';const beforeBoard=calls.length;await page.reload();
    await root.getByText('Leader access required',{exact:true}).first().waitFor();
    assert.equal(calls.slice(beforeBoard).filter(b=>b.board==='alliance_power').length,1);
    assert.equal(await menu.locator('[data-server-team]').count(),0);
    assert.equal(await root.locator('[data-s16-player],[data-s16-team]').count(),0);
    failure='access';const before=calls.length;await page.reload();await page.locator('#hub-access-status').filter({hasText:'Access denied'}).waitFor();
    assert.ok(!calls.slice(before).some(b=>b.board||b.directoryView));
   }
   assert.deepEqual(errors,[]);
  }catch(e){
   console.error(page.url(),(await root.allInnerTexts()).join('').slice(0,480),errors,calls.slice(-5).map(b=>[b.action,b.operation,b.board,b.query]));
   if(process.env.SERVER1616_PREVIEW)await page.screenshot({path:path.join(process.env.SERVER1616_PREVIEW,'error-'+width+'.png')});
   throw e;
  }finally{await page.close();}
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

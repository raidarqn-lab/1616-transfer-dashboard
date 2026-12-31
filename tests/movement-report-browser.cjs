// Real Hub shell, fictional leadership sessions and intercepted requests only.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const url='https://hub.test/alliance-hub.html#movement-report';
const now='2026-12-31T06:30:00Z';
const fixture=()=>[
 ['Aurora','NvSP','WaE',null,null,''],
 ['Blue Jay','NvSP','TN','strategy','left','Planned move'],
 ['Cedar','TN','NvSP','friends','left','Joined teammates'],
 ['Aurora','WaE','NvSP','activity','unknown','Older move'],
 ['Daybreak','NvSP','WaE','personal','left','Family break']
].map(([name,before,after,reason,kind,note],i)=>({moveId:'move-'+(i+1),key:i===3?'p1':'p'+(i+1),
 name,before,after,reason,kind,note,observed:new Date(Date.parse(now)-(i+1)*86400000).toISOString(),revision:reason?1:0}));
(async()=>{
 const {sampleRead}=await import('./fixtures/hub-overview.mjs');
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,
  args:['--disable-background-networking','--disable-component-update','--no-first-run','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{
 for(const [role,width,alliance] of [['r4',1440,'TN'],['alliance_admin',390,'TN'],['master',1440,'NvSP'],['alliance_admin',390,'NvSP'],['r4',1440,'NvSP']]){
  const mobile=width<620,allowed=alliance==='NvSP';
  const page=await browser.newPage({serviceWorkers:'block',hasTouch:mobile,viewport:{width,height:mobile?844:960},reducedMotion:mobile?'reduce':'no-preference'});
  const calls=[],errors=[],rows=fixture();
  let mode='';
  page.setDefaultTimeout(4500);
  await page.clock.setFixedTime(new Date(now));
  page.on('pageerror',err=>errors.push(err.message));
  await page.addInitScript(({role})=>{
   sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'sample',leaderEmail:'leader@example.test',role}}));
   localStorage.setItem('nova-portal-theme','light');
   localStorage.setItem('nova-portal-language','en');
  },{role});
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
   const b=req.postDataJSON();calls.push(b);
   const reply=(json,status=200)=>route.fulfill({json,status,headers});
   await new Promise(resolve=>setTimeout(resolve,b.operation==='movement-reason'?160:40));
   if(b.action==='hub-access')return reply({role,alliances:[alliance],displayName:'River Sky'});
   if(b.board==='server_moves')return reply({allowed:true,server:1616,board:'server_moves',asOf:now,
    results:rows.map(({moveId,key,name,before,after,observed})=>({moveId,key,name,before,after,observed}))});
   if(b.operation==='movement-report'){
    if(b.action!=='player-search')errors.push('Unexpected read route');
    if(!allowed||mode==='deny-read')return reply({allowed:false});
    if(mode==='failed')return reply({error:'Unavailable'},503);
    const records=rows.filter(row=>(!b.playerKey||row.key===b.playerKey)&&(!b.moveId||row.moveId===b.moveId)&&
     (!b.since||row.observed>=b.since)&&(!b.until||row.observed<=b.until));
    if(mode==='paged'){
     if(!b.cursorId)return reply({allowed:true,rows:records.slice(0,2),more:true});
     if(b.cursorId!==records[1].moveId||b.cursorAt!==records[1].observed)errors.push('Invalid cursor');
     return reply({allowed:true,rows:records.slice(2),more:false});
    }
    return reply({allowed:true,options:rows.some(r=>r.reasons?.some(k=>k.startsWith('custom-')))?{'custom-00000000-0000-0000-0000-000000000001':'Training rotation'}:{},rows:records,more:false});
   }
   if(b.operation==='movement-reason'){
    if(b.action!=='save-review')errors.push('Unexpected save route');
    if(!allowed||mode==='deny-save')return reply({error:'Access denied'},403);
    const row=rows.find(r=>r.key===b.playerKey&&r.moveId===b.moveId);
    if(!row){errors.push('Save targeted the wrong record');return reply({allowed:false});}
    if(mode==='conflict'||row.revision!==b.revision)return reply({allowed:true,conflict:true});
    const options={},reasons=b.selections.map(s=>{
     if(s.reason!=='new')return s.reason;
     assert.equal(s.newReason,'Training rotation');
     const code='custom-00000000-0000-0000-0000-000000000001';
     options[code]=s.newReason;return code;
    });
    Object.assign(row,{note:b.note,reasons,reason:reasons[0],kind:b.kind,revision:row.revision+1});
    return reply({allowed:true,ok:true,revision:row.revision,reasons,options});
   }
   if(b.action==='profile'&&b.playerKey&&!b.profileOperation){
    const row=rows.find(r=>r.key===b.playerKey);
    return reply({key:b.playerKey,details:{key:b.playerKey,name:row?.name,alliance:row?.after,server:'1616'},revision:1,hr:[],activity:[],badges:[],alliances:['NvSP']});
   }
   if(b.action==='hub-squad-history')return reply({history:[],current:null,scoutStats:null});
   if(b.directoryView)return reply({players:[{key:'p1',server:'1616',name:'Aurora',alliance:'WaE'}],totalCount:1});
   return reply(sampleRead(b)||{});
  });
  const root=page.locator('#move-report'),nav=page.locator('[data-hub-view="movement-report"]');
  const filter=root.locator('form').first(),editor=root.locator('.move-editor'),profile=page.locator('#directory-profile[open]');
  const view=key=>root.locator('button[data-mode="'+key+'"]');
  const reviewed=async()=>{await activate(view('reviewed'));await row('Aurora').waitFor();};
  const row=name=>root.locator('tbody tr').filter({hasText:name}).first();
  const activate=el=>mobile?el.tap():el.click();
  const button=(scope,name)=>scope.getByRole('button',{name,exact:true});
  const callsFor=op=>calls.filter(b=>b.operation===op);
  const reads=()=>callsFor('movement-report'),saves=()=>callsFor('movement-reason');
  const named=(scope,name)=>scope.locator('[name="'+name+'"]');
  const choose=async(scope,name,value)=>{
   const field=named(scope,name);
   if(await field.evaluate(el=>el.tagName==='SELECT'))await field.selectOption(value);
   else await field.fill(value);
  };
  const shot=async label=>{
   await page.evaluate(async()=>{await document.fonts.ready;await Promise.all(document.querySelector('#move-report').getAnimations({subtree:true}).filter(a=>a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));});
   assert.ok(await root.evaluate(el=>[el,document.documentElement].every(n=>n.scrollWidth<=n.clientWidth+2)),label+' overflows');
   if(process.env.SERVER1616_PREVIEW)await page.screenshot({path:path.join(process.env.SERVER1616_PREVIEW,'movement-'+label+'-'+width+'.png')});
  };
  const toggle=async theme=>{
   const control=page.locator('#hub-theme-toggle');
   if((await control.getAttribute('aria-checked')==='true')!==(theme==='dark'))await activate(control);
   await page.locator('html[data-hub-theme='+theme+']').waitFor({state:'attached'});
   await page.waitForFunction(()=>!document.documentElement.matches(':active-view-transition'));
  };
  const edit=async name=>{
   await activate(row(name).locator('.mr-edit'));await editor.waitFor();
  };
  const fill=async(reason,kind,note)=>{
   await choose(editor,'reason',reason);await choose(editor,'kind',kind);await editor.locator('textarea').fill(note);
  };
  const save=async(duplicate=false)=>{
   const control=button(editor,'Save');
   const response=page.waitForResponse(r=>r.request().method()==='POST'&&r.request().postDataJSON().operation==='movement-reason');
   if(duplicate){await control.press('Enter');await page.keyboard.press('Enter');}else await activate(control);
   await response;
  };
  try{
   await page.goto(url);
   if(!allowed){
    await page.waitForURL('**#overview');
    assert.ok(!await nav.isVisible());assert.ok(!await root.isVisible());
    assert.equal(reads().length,0);assert.equal(saves().length,0);
    await page.goto(url.replace('.html#movement-report','.html?restricted#records'));
    await activate(page.locator('#directory-results').getByText('Aurora',{exact:true}).first());await profile.waitFor();
    await profile.locator('.player-header h2').filter({hasText:'Aurora'}).waitFor();
    assert.equal(await profile.getByRole('tab',{name:'Alliance moves',includeHidden:true}).count(),0);
    assert.equal(reads().length,0);assert.deepEqual(errors,[]);continue;
   }
   await row('Aurora').waitFor();
   const onScreen=await root.locator('tbody tr').evaluateAll(rs=>rs.filter(r=>r.getBoundingClientRect().bottom<=innerHeight).length);
   console.log(width,'visible moves',onScreen,'calls',calls.length,'ms',await page.evaluate(()=>Math.round(performance.now())));
   assert.equal(onScreen,1);assert.equal(await view('pending').getAttribute('aria-pressed'),'true');
   assert.equal(await row('Blue Jay').count(),0);
   assert.equal(await view('reviewed').locator('bdi').textContent(),'2');
   if(role!=='r4')for(const theme of ['light','dark']){await toggle(theme);await shot('queue-'+theme);}
   await root.evaluate(el=>{
    el.dataset.transitions='0';
    const results=el.querySelector('.mr-results'),animate=results.animate.bind(results);
    results.animate=(...args)=>{el.dataset.transitions=String(Number(el.dataset.transitions)+1);return animate(...args);};
   });
   await activate(view('reviewed'));assert.equal(await row('Aurora').count(),0);
   assert.equal(await root.getAttribute('data-transitions'),mobile?'0':'1');
   assert.equal(await root.locator('tbody tr').count(),2);
   assert.equal(await named(filter,'reason').locator('[value=pending]').evaluate(o=>getComputedStyle(o).display),'none');
   await activate(view('all'));assert.equal(await root.locator('tbody tr').count(),3);
   if(mobile)assert.ok(await root.locator('tbody tr').evaluateAll(rs=>rs.filter(r=>r.getBoundingClientRect().bottom<=innerHeight).length)>=2);

   assert.equal(await root.locator('.mr-clock time, time.mr-clock').getAttribute('datetime'),'04:30');
   assert.equal(await row('Aurora').first().locator('.mr-board-route .mr-spoken').allTextContents().then(a=>a.join('>')),'NvSP>WaE');
   if(role==='master'){
    await page.clock.setFixedTime(new Date(Date.parse(now)+60000));
    await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
    assert.equal(await root.locator('.mr-clock').getAttribute('datetime'),'04:31');
    await page.evaluate(()=>window.NovaHubI18n.setLanguage('de'));
    assert.equal(await root.locator('.mr-sign .mr-spoken').textContent(),'ABFAHRTEN');
    await page.evaluate(()=>window.NovaHubI18n.setLanguage('en'));
    await page.clock.setFixedTime(new Date(now));
    await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
   }
   assert.equal(await nav.getAttribute('aria-current'),'page');
   assert.equal(reads().length,1);assert.ok(!reads()[0].playerKey);
   assert.equal(await named(filter,'fromTag').inputValue(),'NvSP');
   assert.equal(await row('Cedar').count(),0);assert.ok(await row('Blue Jay').isVisible());
   if(role!=='r4'){
    for(const theme of ['light','dark']){await toggle(theme);await shot('report-'+theme);
     if(!mobile){
      const field=named(filter,'fromTag');await field.click();await root.locator('select:open').waitFor();
      assert.ok(await field.evaluate(s=>getComputedStyle(s.selectedOptions[0]).backgroundColor!==getComputedStyle(s.options[0]).backgroundColor));
      await shot('picker-'+theme);await page.keyboard.press('Escape');
     }
    }
   }
   const summary=root.locator('.mr-summary');
   const disclosure=summary.locator('.mr-break');
   assert.equal(await disclosure.getAttribute('aria-expanded'),String(!mobile));
   if(!mobile){await disclosure.press('Enter');assert.ok(await summary.locator('.mr-bars').isHidden());}
   await activate(disclosure);
   const pending=summary.locator('[data-reason=pending]');
   await activate(pending);assert.equal(await root.locator('tbody tr').count(),1);assert.match(await disclosure.innerText(),/1 \/ 3/);
   await activate(pending);assert.equal(await root.locator('tbody tr').count(),3);
   await activate(button(filter,'Filters'));await shot('filters');
   await choose(filter,'toTag','WaE');await row('Blue Jay').waitFor({state:'hidden'});
   await choose(filter,'reason','personal');await row('Aurora').waitFor({state:'hidden'});
   assert.ok(await row('Daybreak').isVisible());
   assert.equal(await view('reviewed').locator('bdi').textContent(),'1');
   assert.equal(await view('all').locator('bdi').textContent(),'1');
   const downloading=page.waitForEvent('download');
   await activate(button(filter,'Export CSV'));
   const file=await downloading,contents=fs.readFileSync(await file.path(),'utf8');
   assert.equal(contents.split('\r\n').length,2);
   assert.match(contents,/Daybreak.*NvSP.*WaE.*Personal reasons/);
   assert.doesNotMatch(contents,/Family break|Aurora|Blue Jay/);
   await activate(button(filter,'Reset'));
   await row('Blue Jay').waitFor();assert.equal(reads().length,1);
   assert.equal(await filter.locator('[name=fromTag]').inputValue(),'');
   await choose(filter,'sort','name');
   assert.equal(await root.locator('tbody tr').last().locator('.mr-name').innerText(),'Daybreak');
   await filter.locator('input[type=search]').fill('Cedar');
   assert.equal(await root.locator('tbody tr').count(),1);await activate(button(filter,'Reset'));
   assert.equal(reads().length,1);
   if(role==='master'){
    mode='paged';
    const range=root.locator('.mr-range');
    await range.locator('input').first().fill('2026-12-24');
    await activate(button(range,'Apply'));await row('Daybreak').waitFor();
    assert.equal(reads().length,3);assert.equal(reads().at(-1).since,'2026-12-24T02:00:00.000Z');
    assert.equal(reads().at(-1).until,'2027-01-01T01:59:59.999Z');mode='';
   }
   await activate(view('pending'));
   await edit('Aurora');
   for(const value of ['unknown','merge','exchange','visit'])await fill(value,'unknown','');
   await fill('friends','left','Joined friends');
   await activate(editor.locator('.mr-add'));await choose(editor,'reason-1','visit');
   assert.ok(await editor.locator('[name=reason-1] option[value=friends]').evaluate(o=>o.disabled));
   assert.ok(await editor.locator('[name=reason-1] option[value=unknown]').evaluate(o=>o.disabled));
   if(role!=='r4')await shot('multi');
   assert.ok(await root.locator('.mr-range').evaluate(el=>el.inert));
   if(role!=='r4')await shot('editor-dark');
   await save(!mobile);await editor.waitFor({state:'hidden'});
   assert.equal(await row('Aurora').count(),0);
   assert.equal(await view('pending').locator('bdi').textContent(),'0');
   assert.equal(saves().length,1);
   const {moveId,playerKey,reason,kind,note,revision}=saves()[0];
   assert.deepEqual({moveId,playerKey,reason,kind,note,revision},{moveId:'move-1',playerKey:'p1',reason:'friends',kind:'left',note:'Joined friends',revision:0});
   assert.deepEqual(saves()[0].selections,[{reason:'friends'},{reason:'visit'}]);
   assert.equal(rows[3].note,'Older move');
   await page.reload();await reviewed();
   await row('Aurora').getByText('Visit',{exact:true}).waitFor();
   if(mobile)await activate(root.locator('.mr-break'));
   await activate(root.locator('[data-reason=visit]'));
   assert.equal(await root.locator('tbody tr').count(),1);
   const multiFile=page.waitForEvent('download');await activate(button(filter,'Export CSV'));
   const multiText=fs.readFileSync(await (await multiFile).path(),'utf8');
   assert.equal(multiText.split('\r\n').length,2);assert.match(multiText,/Moved to friends · Visit/);
   assert.doesNotMatch(multiText,/Joined friends/);
   await activate(root.locator('[data-reason=visit]'));
   await row('Aurora').getByRole('button',{name:'Aurora',exact:true}).press('Enter');
   await profile.locator('.player-header h2').filter({hasText:'Aurora'}).waitFor();
   await activate(profile.getByRole('tab',{name:'Alliance moves',exact:true}));
   await profile.getByText('Joined friends',{exact:true}).first().waitFor();
   assert.equal(reads().at(-1).playerKey,'p1');assert.equal(await profile.getByText('Planned move').count(),0);
   assert.equal(await profile.getByRole('heading',{name:'Alliance moves'}).count(),1);
   if(role!=='r4')await shot('profile');
   const profileRow=profile.locator('[data-move-id="move-1"]');
   await activate(button(profileRow,'Edit reason'));
   const profileEditor=profile.locator('.move-editor');
   assert.equal(await profileEditor.locator('textarea').inputValue(),'Joined friends');
   if(role==='master'){
    await named(profileEditor,'reason').click();
    await profileEditor.locator('select:open').waitFor();
    await profileEditor.evaluate(async el=>Promise.all(el.getAnimations({subtree:true}).map(a=>a.finished.catch(()=>{}))));
    await shot('profile-picker');
    await page.keyboard.press('Escape');await profileEditor.locator('select:open').waitFor({state:'hidden'});assert.ok(await profileEditor.isVisible());
   }
   assert.equal(await named(profileEditor,'reason-1').inputValue(),'visit');
   await activate(profileEditor.locator('.mr-choice').nth(1).getByRole('button',{name:'Remove',exact:true}));
   await choose(profileEditor,'reason','activity');
   await profileEditor.locator('textarea').fill('Requested a break');
   await activate(button(profileEditor,'Save'));await profileEditor.waitFor({state:'hidden'});
   await profileRow.getByText('Requested a break').waitFor();
   assert.equal(saves().length,2);assert.equal(saves()[1].revision,1);
   assert.ok(await page.evaluate(()=>!JSON.stringify([localStorage,sessionStorage,location.href]).includes('Requested a break')));
   assert.equal(saves()[1].moveId,'move-1');assert.equal(saves()[1].playerKey,'p1');
   await page.keyboard.press('Escape');await profile.waitFor({state:'hidden'});
   await row('Aurora').getByText('Requested a break').waitFor();
   await edit('Aurora');assert.equal(await editor.locator('textarea').inputValue(),'Requested a break');
   mode='conflict';await fill('strategy','removed','Conflicting draft');await save();
   await root.getByText(/changed|conflict|updated by/i).first().waitFor();
   assert.equal(rows[0].note,'Requested a break');assert.equal(saves().length,3);
   assert.equal(saves().at(-1).revision,2);
   assert.ok(await button(editor,'Save').isDisabled());await activate(button(editor,'Reload'));
   await row('Aurora').getByText('Requested a break').waitFor();
   mode='deny-save';await page.reload();await reviewed();await edit('Aurora');
   await fill('strategy','removed','Denied draft');await save();
   await row('Aurora').waitFor({state:'hidden'});
   assert.equal(saves().length,4);assert.equal(rows[0].note,'Requested a break');
   const before=reads().length;
   mode='deny-read';await page.reload();await root.getByText(/access|permission|denied/i).first().waitFor();
   assert.equal(reads().length,before+1);assert.equal(await row('Aurora').count(),0);
   mode='failed';await page.reload();const retry=root.getByRole('button',{name:/Try again|Retry/i});
   await retry.waitFor();mode='';await activate(retry);await reviewed();
   await edit('Aurora');await activate(editor.locator('.mr-add'));await choose(editor,'reason-1','new');
   await choose(editor,'newReason-1','Training rotation');await shot('shared');
   await save();await editor.waitFor({state:'hidden'});
   await page.reload();await reviewed();await row('Aurora').getByText('Training rotation').waitFor();
   await row('Aurora').getByText('Inactivity',{exact:true}).waitFor();
   await edit('Daybreak');
   await choose(editor,'reason','custom-00000000-0000-0000-0000-000000000001');
   await activate(button(editor,'Cancel'));
   await activate(button(filter,'Filters'));
   await choose(root.locator('.mr-controls'),'reason','custom-00000000-0000-0000-0000-000000000001');
   assert.equal(await root.locator('tbody tr').count(),1);
   if(role==='master'){
    await row('Aurora').locator('td').nth(1).click();
    await profile.locator('.player-header h2').filter({hasText:'Aurora'}).waitFor();
    mode='deny-read';
    await activate(profile.getByRole('tab',{name:'Alliance moves',exact:true}));
    await profile.getByText('Access denied',{exact:true}).first().waitFor();
    await page.keyboard.press('Escape');await profile.waitFor({state:'hidden'});
    assert.equal(await root.locator('tbody tr').count(),0,'Profile denial must also clear the background report');
    assert.equal(await root.locator('button').count(),0);
   }
   if(role==='r4'){
    await page.goto(url.replace('.html#movement-report','.html?viaOverview#overview'));
    const moves=page.locator('#hub-overview [data-widget=moves]');
    await activate(button(moves,'View report'));
    const detail=page.locator('#hub-overview dialog[open] .ov-move-detail').filter({hasText:'Blue Jay'});
    await button(detail,'Edit reason').press('Enter');
    await editor.waitFor();assert.equal(await editor.locator('textarea').inputValue(),'Planned move');
    assert.equal(new URL(page.url()).hash,'#movement-report/move-2');
    assert.equal(await page.locator('#hub-overview dialog[open]').count(),0);
   }
   assert.deepEqual(errors,[]);console.log('Movement report',role,width,'passed');
  }catch(e){
   console.error(page.url(),errors,{reads:reads().length,saves:saves().length});
   if(process.env.SERVER1616_PREVIEW)await page.screenshot({path:path.join(process.env.SERVER1616_PREVIEW,'movement-error-'+width+'.png')});
   throw e;
  }finally{await page.close();}
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

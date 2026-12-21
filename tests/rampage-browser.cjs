// Offline full-shell test. Use synthetic rankings and intercept every request.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const home=path.resolve(__dirname,'..');
const names=['Arcadia','Sunflare','Cerulean','Equinox','Prairie','Delta','Oasis','Iris','Marigold','Foxglove'];
const tags=['NvSP','SOL','LUNA','NITE','DUNE'];
const day='2026-12-20',boss='1450000000000000099',t=1797751464;
const players=Array.from({length:100},(_,i)=>({name:i===11?'A very long commander name without truncation':names[i%10]+(i>9?' '+i:''),key:'p'+i,
 rank:i+1,tag:tags[i%5],uid:String(8000000000000000n+BigInt(i)),allianceId:'a'+(i%5),score:Math.round(140731102277/(1+i*.075)),power:200000000+i,professionType:101,professionLevel:90}));
const alliances=tags.map((tag,i)=>({rank:i+1,uid:'a'+i,name:['Nova Sapphire','Solstice','Moonward','Night Watch','The Frontier'][i],tag,score:Math.round(1683762272669/(i+1))}));
function power(change=false){
 const rows=players.slice(0,50).map(({uid,name,rank,tag,key},i)=>({
  uid:i<19||change&&i===19?uid:'90000000000000'+i,
  name:i===19?'New arrival':name,rank,tag,key,score:300000000-i
 }));
 return {observed:t-(change?50:500),rows};
}
function payload(req){
 const all=[{period:'player',rows:players,boss,observed:t},{period:'alliance',rows:alliances,observed:t+4},
  {period:'detail',boss,observed:t,rows:alliances.slice(0,3).map(({rank,tag,score})=>({rank,tag,score}))}];
 const captures=[...all,{...all[0],observed:t-400}].map(({rows,...s})=>({...s,count:rows.length}));
 const snapshots=req.asOf===t-400?[{...all[0],observed:t-400,rows:players.slice(0,10)}]:all;
 return {allowed:true,server:1616,thp:power(),days:[day,'2026-12-06'],day:req.day||day,captures,snapshots};
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{
  for(const width of [1440,390,320,990,768]){
   const page=await browser.newPage({viewport:{width,height:width<600?850:970},reducedMotion:'reduce',serviceWorkers:'block'});
   page.setDefaultTimeout(6000);
   const errors=[],reads=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.addInitScript(()=>{
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text;}}});
    sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'fixture',leaderEmail:'fixture@example.invalid',role:'master'}}));
    localStorage.setItem('nova-portal-language','en');localStorage.setItem('nova-portal-theme','light');
   });
   let blocked=false,empty=false,fail=false,named=false,updated=false;
   await page.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.hostname==='hub.test'){
     const file=path.resolve(home,'.'+url.pathname);
     if(!file.startsWith(home+path.sep)||!fs.existsSync(file))return route.abort();
     return route.fulfill({path:file});
    }
    if(url.pathname.endsWith('/assets/nova-transparent.png'))return route.fulfill({path:path.join(home,'assets/sign-in/nova.webp')});
    const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST'};
    if(req.method()==='OPTIONS')return route.fulfill({headers});
    if(req.method()!=='POST')return route.abort();
    const json=data=>route.fulfill({json:data,headers});
    const body=req.postDataJSON();
    if(body.action==='hub-access')return json({displayName:'Kestrel',role:'master',accountsManage:true,alliances:['NvSP']});
    if(body.report==='standings-boss')return json({allowed:true,reports:[{kind:'boss',day,time:'12:00',
     meta:{code:39},rows:[{name:'Test commander',uid:'8000000000000000',score:5000,rank:1}]}]});
    if(body.kind==='nvsp-rampage'){
     reads.push(body);
     if(fail)return route.abort();
     if(named){
      const data=payload(body),old=body.day==='2026-12-06';
      data.snapshots=[2,1,3].map(n=>({...data.snapshots[0],boss:String(300-n),monster:(old?234:235)*10000+n*1000+1}));
      if(old){
       data.snapshots.push({...data.snapshots[0],boss:'0',monster:undefined,observed:t-5});
       data.snapshots[2].rows=players.map((p,i)=>i===44?{...p,uid:data.thp.rows[19].uid}:p);
      }else data.snapshots[0].rows=[...players,{...players[0],uid:data.thp.rows[22].uid}];
      data.captures=data.snapshots.map(({boss,period,observed})=>({boss,period,observed,count:100}));
      return json(data);
     }
     if(updated)return json({...payload(body),thp:power(true)});
     return json(blocked?{allowed:false}:empty?{allowed:true,server:1616,day:null,days:[],captures:[],snapshots:[]}:payload(body));
    }
    if(body.action==='profile')return json({details:{name:'Arcadia',key:'p0'},activity:[],hr:[],bounties:[]});
    return json([]);
   });
   const at=selector=>page.locator(selector);
   const shot=async name=>{
    await page.evaluate(async()=>{await document.fonts.ready;window.scrollTo({top:0,behavior:'instant'});});
    const spills=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('#hub-boss-tabs,#hub-boss-tabs button,.rp,.rp-stage,.rp-follow summary,.rp-follow-list,.rp-follow-list li,.rp-follow-tools,.rp-guide,.rp-coverage,.rp-schedule li,.rp-boards,.rp-board,.rp-table th,.rp-identify,.rp-stats,.rp-ids,.rp-facts,.rp-facts dd,.rp-hint,.rp-line,.rp-results,.rp-chart li,.rp-tile,.rp-copy,.rp-tools,.rp-metric,.rp-item,.rp-rail,.rp-bar,.rp-amount,.rp-amount strong,.rp-table td.rp-end')]
     .filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+2).map(n=>[n.className,n.clientWidth,n.scrollWidth]).slice(0,5));
    const collision=await page.evaluate(()=>{
     const bounds=s=>document.querySelector(s)?.getBoundingClientRect();
     const scene=bounds('.rp-scene'),rail=bounds('.rp-metrics');
     if(scene&&rail&&Math.min(scene.right,rail.right)>Math.max(scene.left,rail.left)+1&&
         Math.min(scene.bottom,rail.bottom)>Math.max(scene.top,rail.top)+1)return 'artwork over metrics';
     if(bounds('.rp-hint')?.width&&getComputedStyle(document.querySelector('.rp-tools input'),'::placeholder').opacity!=='0')
      return 'two visible search hints';
     return '';
    });
    assert.equal(collision,'',name+' '+width+' '+collision);
    if(process.argv[2])await page.screenshot({path:path.join(process.argv[2],name+'-'+width+'.png')});
    assert.deepEqual(spills,[],name+' '+width+' '+JSON.stringify(spills));
   };
   await page.goto('https://hub.test/alliance-hub.html#rampage');
   try{await at('.rp-table').waitFor();}catch(e){console.log(errors,await at('[data-section=rampage]').textContent(),reads);throw e;}
   await at('.rp-art').evaluate(img=>img.decode());
   assert.equal(await at('.rp-table tbody tr').count(),100);
   assert.equal(await at('.rp-toggle').isVisible(),!(await at('.rp-advanced').isVisible()),'Show the filter toggle only when filters are collapsed');
   await shot('light');
   const bossPage=key=>at('#hub-boss-tabs [data-boss-page="'+key+'"]');
   assert.equal(await at('#hub-boss-tabs button').count(),2);
   assert.equal(await bossPage('player').getAttribute('aria-pressed'),'true');
   const checkCaution=async()=>{
    const caution=at('.rp-follow-caution');
    assert.match(await caution.innerText(),/They may have hit below the cutoff\./);
    assert.ok(await caution.evaluate(el=>{
     const style=getComputedStyle(el);
     return Number(style.fontWeight)>=600&&style.backgroundColor!=='rgba(0, 0, 0, 0)'&&el.scrollWidth<=el.clientWidth;
    }));
   };
   await at('[data-choice=reminders]').click();
   await at('section.rp-follow .rp-follow-list').waitFor();
   assert.equal(await at('.rp-table').count(),0);
   assert.equal(await at('[data-hub-tab=reminders]').getAttribute('aria-current'),'page');
   assert.equal(await at('.rp-follow-list li').count(),31);
   await checkCaution();
   await shot('hit-tab');
   await bossPage('player').click();
   await at('.rp-table').waitFor();
   const pending=at('.rp-follow .rp-count');
   assert.equal(await pending.textContent(),'31');
   await at('.rp-follow summary').click();await at('.rp-follow-list').waitFor();
   await checkCaution();
   assert.equal(await at('.rp-follow-list li').count(),31);
   await at('.rp-follow-tools input').fill('#20');
   assert.equal(await at('.rp-follow-list li').count(),1);
   await at('.rp-follow-list .rp-action').click();
   assert.ok(await page.evaluate(()=>window.copied.includes('New arrival')));
   assert.equal(await pending.textContent(),'31');
   await at('.rp-follow-list input').check();
   assert.equal(await pending.textContent(),'30');
   await at('.rp-follow-list input').uncheck();
   await at('.rp-follow-tools input').clear();
   await shot('reminders');
   await at('.rp-follow summary').click();await at('.rp-follow-list').waitFor({state:'detached'});
   await at('.rp-guide-toggle').click();
   assert.equal(await at('.rp-guide p').count(),3);
   await shot('guide');
   await at('.rp-guide-toggle').click();
   assert.equal(await at('.rp-guide').isVisible(),false);
   assert.match(await at('.rp-art').getAttribute('src'),/rampage-onis/);
   assert.equal(await at('.rp-board span').textContent(),'Oni Dōji · Tank heroes');
   assert.equal(await at('.rp-origin').textContent(),'Estimated from schedule');
   assert.equal(await at('.rp-jump').count(),1);
   assert.equal(await at('.rp-saved').filter({hasText:'No saved ranking'}).count(),2);
   assert.deepEqual(await at('.rp-schedule :is(b,.rp-jump)').allTextContents(),['Oni Dōji','Oni Samurai','Oni Tengu']);
   await at('.rp-guide-toggle').click();
   await at('.rp-identify').selectOption('m2342001');
   assert.equal(await at('.rp-board span').textContent(),'Oni Samurai · Aircraft heroes');
   assert.equal(await at('.rp-origin').textContent(),'Manual');
   await at('.rp-identify').selectOption('');
   assert.equal(await at('.rp-origin').textContent(),'Estimated from schedule');
   await at('.rp-guide-toggle').click();
   const geometry=()=>at('.rp-table tbody tr').first().evaluate(tr=>[...tr.cells].map(td=>[td.offsetWidth,td.offsetHeight]));
   const before=await geometry();
   const details=at('.rp-table .rp-expand').first();
   await details.click();
   await at('.rp-facts').first().getByText('8000000000000000').waitFor();
   assert.deepEqual(await geometry(),before,'Details must not move ranking columns');
   assert.equal(await details.getAttribute('aria-expanded'),'true');
   await shot('details');
   await details.press('Enter');
   assert.equal(await at('.rp-detail-row').count(),0);
   if(width===1440){
    await at('.rp-link').first().click();
    await at('#directory-profile .player-close').waitFor();
    await at('#directory-profile .player-close').click();
    await at('.rp-download summary').click();
    const [file]=await Promise.all([page.waitForEvent('download'),at('.rp-formats button').first().click()]);
    assert.ok(file.suggestedFilename().endsWith('.xlsx'));
   }
   await at('.rp-tools input').fill('#12');assert.equal(await at('.rp-table tbody tr').count(),1);
   await at('.rp-clear').click();
   if(await at('.rp-toggle').isVisible())await at('.rp-toggle').click();
   await at('.rp-tools select').nth(0).selectOption('NvSP');assert.equal(await at('.rp-table tbody tr').count(),20);
   await at('[data-choice=chart]').click();assert.equal(await at('.rp-chart li').count(),20);await shot('chart');
   await at('[data-choice=cards]').click();await at('.rp-details summary').first().click();await shot('cards');
   await at('[data-choice=alliance]').click();await at('[data-choice=table]').click();
   assert.equal(await at('.rp-table tbody tr').count(),5);await shot('alliance');
   await at('.rp-table .rp-tag').nth(1).click();
   assert.equal(await at('.rp-tools select').nth(0).inputValue(),'SOL');
   await page.evaluate(()=>document.getElementById('hub-theme-toggle').click());
   await at('[data-choice=rewards]').click();assert.equal(await at('.rp-prize').count(),6);await shot('rewards');
   await at('.rp-prize button').nth(3).click();
   assert.equal(await at('.rp-table tbody tr').count(),7);await at('.rp-clear').click();
   assert.equal(reads.length,1);
   await shot('dark');
   await at('.rp-options select[aria-label="History"]').selectOption(String(t-400));
   await at('.rp-count').getByText('10 / 10').waitFor();
   assert.equal(reads.at(-1).asOf,t-400);
   if([320,390,1440].includes(width)){
    for(const lang of ['es','pt','fr','ar','zh-CN','zh-TW','vi','ko','de','en']){
     await at('#hub-language').selectOption(lang,{force:true});
     await page.waitForFunction(lang=>document.documentElement.lang===lang,lang);
     await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
     await shot(lang);
     assert.equal(await at('.rp-table tbody tr').first().locator('.rp-link').textContent(),'Arcadia');
    }
   }
   if([1440,320].includes(width)){
    await at('.rp-options select[aria-label="History"]').selectOption('');
    await at('.rp-count').getByText('100 / 100').waitFor();
    await bossPage('boss').click();
    await at('.standings-card').waitFor();
    assert.equal(await bossPage('boss').getAttribute('aria-pressed'),'true');
    await at('.standings-card select[aria-label="Code Boss"]').selectOption('39');
    await at('.standings-card').getByText('Test commander').waitFor();
    assert.equal(await at('.standings-nav').isVisible(),false);
    assert.equal(await at('[data-hub-group=pve-events]').getAttribute('aria-expanded'),'true');
    assert.equal(await at('.standings-card th').nth(1).evaluate(el=>getComputedStyle(el).whiteSpace),'nowrap');
    await shot('code-boss');
    if(width===1440){
     if(!await at('#hub-sub-pve-events [data-hub-tab="boss-64"]').isVisible())await at('#hub-sub-pve-events summary').last().click();
     await at('#hub-sub-pve-events [data-hub-tab="boss-64"]').click();
     await page.waitForFunction(()=>document.querySelector('.standings-card select[aria-label="Code Boss"]')?.value==='64');
     if(!await at('#hub-sub-pve-events [data-hub-tab=reminders]').isVisible())await at('#hub-rampage-menu summary').click();
     await at('#hub-sub-pve-events [data-hub-tab=reminders]').click();
    }else{
     await bossPage('player').click();
     await at('[data-choice=reminders]').click();
    }
    await at('section.rp-follow .rp-follow-list').waitFor();
    assert.equal(await at('.rp-follow-list li').count(),31);
    assert.equal(await at('.standings-card').count(),0);
    assert.equal(new URL(page.url()).searchParams.get('bossView'),'reminders');
    if(width===1440){
     await page.reload();
     await at('section.rp-follow .rp-follow-list').waitFor();
     assert.equal(await at('#hub-rampage-menu [data-hub-tab=reminders]').getAttribute('aria-current'),'page');
    }
    await bossPage('player').click();await at('.rp-table').waitFor();
    updated=true;
    await at('.rp-refresh').click();
    await pending.getByText('30').waitFor();
    updated=false;named=true;
    await at('.rp-refresh').click();
    await at('.rp-jump').first().waitFor();
    assert.deepEqual(await at('.rp-board span').allTextContents(),['Plague Ringmaster · Tank heroes','Plague Ravager · Aircraft heroes','Plague Marauder · Missile vehicle heroes']);
    assert.equal(await at('.rp-origin,.rp-identify').count(),0);
    assert.equal(await at('.rp-coverage b').textContent(),'3 / 3');
    assert.match(await at('.rp-art').getAttribute('src'),/rampage-plague/);
    await at('.rp-art').evaluate(img=>img.decode());
    await at('.rp-jump').last().click();
    assert.equal(await at('.rp-board[aria-pressed=true]').textContent(),'Plague Marauder · Missile vehicle heroes');
    await shot('plague');
    await at('.rp-follow summary').click();
    await at('.rp-follow-list').waitFor();
    await at('.rp-follow-list .rp-action').first().click();
    assert.ok(await page.evaluate(()=>window.copied.includes('Plague Marauder')));
    await at('.rp-follow-context select').selectOption('all');
    assert.equal(await pending.textContent(),'30');
    await checkCaution();
    await shot('all-boss-reminders');
    await at('.rp-follow summary').click();
    await at('.rp-options select').first().selectOption('2026-12-06');
    await at('.rp-jump').filter({hasText:'Oni Dōji'}).waitFor();
    assert.match(await at('.rp-art').getAttribute('src'),/rampage-onis/);
    assert.equal(await at('.rp-board[aria-pressed=true]').textContent(),'Individual Ranking');
    assert.equal(await pending.textContent(),'30');
    await at('[data-choice=reminders]').click();
    assert.equal(await at('.rp-follow-context strong').textContent(),'All recorded rankings');
    assert.equal(await at('.rp-follow-list li').count(),30);
    assert.equal(await at('.rp-follow-list').getByText('New arrival').count(),0);
    await at('.rp-follow-tools button').filter({hasText:'Copy names'}).click();
    assert.ok(await page.evaluate(()=>window.copied.includes('Cerulean 22')&&!window.copied.includes('New arrival')));
    await shot('overall-reminders');
    await at('.rp-board').filter({hasText:'Oni Tengu'}).click();
    assert.equal(await pending.textContent(),'30');
    await at('.rp-board').filter({hasText:'Oni Samurai'}).click();
    assert.equal(await pending.textContent(),'31');
    assert.equal(await at('.rp-follow-list').getByText('New arrival').count(),1);
    await at('[data-choice=player]').click();
    assert.equal(await at('.rp-board[aria-pressed=true]').textContent(),'Oni Samurai · Aircraft heroes');
    await shot('onis');
    named=false;
    empty=true;await at('.rp-refresh').click();await at('.rp-note p').getByText(/No standings/).waitFor();
    empty=false;fail=true;await at('.rp-refresh').click();await at('.rp-note button').waitFor();
    blocked=true;fail=false;await at('.rp-note button').click();await at('.rp-note p').getByText(/Access denied/).waitFor();
    assert.equal(await at('.rp-table').count(),0);
   }
   assert.deepEqual(errors,[]);console.log(width,'passed');
   await page.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});

const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{
 for(const width of [1280,390]){
  const page=await browser.newPage({viewport:{width,height:830},colorScheme:width===390?'dark':'light'});
  page.setDefaultTimeout(5000);
  const token='45671234-cccc-4c33-8899-112233445566',base='https://portal.join1616.com',errors=[],calls=[],items={},replies=[];
  const accounts=['Delta','Aster','Pine','Linked','Retired'].map((display,i)=>({
   username:'discord'+i,id:'12345678901234567'+i,revision:1,roles:[['BaDa'],['WaE Alliance'],[],['BaDa'],['BaDa']][i],
   display,state:i===3?'approved':'unmatched',player_key:i===3?'p':null,quit_game:i===4,overrides:{},manual:{}}));
  const data={allowed:true,accounts,settings:{sync:true,nicknames:true},catalog:[],players:[],revision:2,events:[],bans:[]};
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
   sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'fixture',leaderEmail:'fixture@example.invalid',role:'master'}}));
   localStorage.setItem('nova-portal-language','en');
  });
  await page.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin===base){
    const file=path.resolve(process.cwd(),'.'+url.pathname);
    if(!file.startsWith(process.cwd()+'/')||!fs.existsSync(file))return route.abort();
    return route.fulfill({path:file});
   }
   const headers={'Access-Control-Allow-Origin':base,'Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST, OPTIONS'};
   if(req.method()==='OPTIONS')return route.fulfill({headers});
   if(req.method()!=='POST')return route.abort();
   const json=data=>route.fulfill({json:data,headers});
   const b=req.postDataJSON();
   if(url.pathname.endsWith('/nova-family/game-info')){replies.push(b);return json({ok:true})}
   if(b.kind==='raid-only')return json({allowed:true,tools:[]});
   if(b.action==='hub-access')return json({displayName:'Example',role:'master',accountsManage:true,raidOnly:true,alliances:['NvSP']});
   if(b.command==='check')return json({allowed:true,pending:[]});
   if(b.command==='contacts')return json({allowed:true,contacts:[]});
   if(b.command==='game_info'){
    const {op,people}=b.value;calls.push(b.value);
    for(const p of people||[]){
     const link=token.slice(0,-1)+p.id.at(-1);
     if(op==='prepare')items[p.id]={token:link,stage:'draft',message:'Are you still playing Last War?\n\n'+base+'/game-info.html#'+link,
      created:'2026-12-18T00:00:00Z',expires:'2027-01-01T00:00:00Z'};
     if(op==='queue')Object.assign(items[p.id],{stage:'queued',channel:'bot',message:null});
     if(op==='personal')Object.assign(items[p.id],{stage:'sent',channel:'personal',message:null});
     if(op==='record')Object.assign(items[p.id],{stage:'answered',recorded:true,ign:b.value.ign,alliance:b.value.alliance,playing:b.value.playing});
    }
    return json({allowed:true,items,canSend:true});
   }
   if(b.report==='discord-admin')return json(data);
   return json({allowed:true,accounts:[],results:[],feedback:[],members:[],contacts:[],items:[]});
  });
  await page.goto(base+'/alliance-hub.html?adminTab=discord#admin');
  const panel=page.locator('#admin-category-discord'),d=page.locator('dialog.fa-game[open]');
  await panel.locator('.fa-tabs .fa-game-open').click();
  const button=name=>d.getByRole('button',{name});
  await d.locator('.fa-game-person').nth(1).waitFor();
  assert.equal(await d.locator('.fa-game-person').count(),2);
  assert(await button(/Preview messages/).isDisabled());
  await d.locator('select').selectOption('all');
  assert.equal(await d.locator('.fa-game-person').count(),3);
  await d.locator('select').selectOption('tag');
  await d.getByText('Select visible').click();
  await button(/Preview messages/).click();
  await d.locator('.fa-game-message').waitFor();
  assert.equal(calls.at(-1).op,'prepare');assert.equal(calls.at(-1).people.length,2);
  assert(await button(/Review bot/).isDisabled());
  assert(await d.evaluate(el=>el.scrollWidth<=el.clientWidth+2));
  const before=await d.locator('.fa-game-message').textContent();
  await d.locator('select').selectOption(accounts[0].id);
  assert.notEqual(await d.locator('.fa-game-message').textContent(),before);
  assert((await d.getByRole('link').getAttribute('href')).endsWith(accounts[0].id));
  await d.locator('.fa-game-person input').first().check();
  await button(/Review bot/).click();
  assert(!calls.some(c=>c.op==='queue'));
  await button(/Send bot/).click();
  await d.getByText('Queued',{exact:true}).waitFor();
  const queued=calls.find(c=>c.op==='queue');
  assert(queued.confirmed&&queued.people.length===1&&queued.people[0].permission);
  await button('Message preview').click();
  await button('Mark as sent').click();
  await d.getByText('Awaiting reply').waitFor();
  await button('Record reply').click();
  await d.locator('.fa-game-fields input').first().fill('Moon  Night');
  await d.locator('.fa-game-fields input').last().fill('BaDa');
  await button('Save reply').click();
  await d.getByText('Recorded manually').waitFor();
  await button('Review member').click();
  assert.equal(await panel.locator('.fa-contact-search input').inputValue(),'Moon  Night');
  await panel.locator('.fa-contact-search input').fill('');
  await panel.locator('.fa-submitted .fa-game-open').click();
  await d.getByText('Recorded manually').waitFor();await page.keyboard.press('Escape');
  await page.goto(base+'/game-info.html#'+token);
  await page.locator('#lang').selectOption('fr');
  await page.locator('html[lang=fr]').waitFor();
  await page.getByText('Je joue toujours').waitFor();
  await page.locator('input[value=yes]').check();
  assert(await page.locator('button').isDisabled());
  await page.fill('#ign','A  ★');await page.fill('#alliance','BaDa');
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.locator('button').click();
  await page.locator('form[hidden]').waitFor({state:'attached'});
  assert.deepEqual(replies,[{token,playing:true,ign:'A  ★',alliance:'BaDa'}]);
  await page.reload();await page.locator('h1:not(:empty)').waitFor();
  assert(await page.locator('form').isHidden());
  await page.goto(base+'/game-info.html?new#'+token);
  await page.locator('input[value=no]').check();await page.locator('button').click();
  await page.locator('form[hidden]').waitFor({state:'attached'});
  assert.deepEqual(replies[1],{token,playing:false});
  assert.deepEqual(errors,[]);await page.close();
  console.log('Game info owner and member flows passed at '+width);
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

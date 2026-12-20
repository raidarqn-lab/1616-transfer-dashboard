// All HTTP and WebSocket endpoints are local Playwright fixtures.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const {sampleRead}=await import('./fixtures/hub-overview.mjs');
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{
 for(const width of [1280,390]){
  const page=await browser.newPage({viewport:{width,height:900},serviceWorkers:'block'});
  page.setDefaultTimeout(4500);
  const errors=[],calls=[],topic='dd45e019-6b5c-49ab-8302-5c4e2cb96528';
  const person={id:'1',revision:1,state:'pending',username:'seaglass',display:'Sea Glass',ign:'Ocean',server:'1616',alliance:'NvSP',lang:'en',roles:[]};
  const player={key:'one',name:'Ocean',alliance:'NvSP',server:'1616',version:'1',rank:'R3'};
  let client,allowed=true,pending=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
   sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'owner',leaderEmail:'test@example.invalid',role:'master'}}));
   localStorage.setItem('nova-portal-language','en');
  });
  await page.routeWebSocket(/.*/,ws=>{
   const url=new URL(ws.url());
   assert.equal(url.origin+url.pathname,'wss://dycbjythqwumyzseskfh.supabase.co/realtime/v1/websocket');
   assert(!url.href.includes('a'.repeat(64)));
   ws.onMessage(raw=>{
    const msg=JSON.parse(raw);
    if(msg.event==='phx_join'){
     assert.equal(msg.topic,'realtime:'+topic);
     assert.deepEqual(Object.keys(msg.payload),['config']);
     client=ws;
    }else assert.equal(msg.event,'heartbeat');
    ws.send(JSON.stringify({...msg,event:'phx_reply',payload:{status:'ok',response:{}}}));
   });
  });
  await page.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin==='https://hub.test'){
    const file=path.resolve('.'+url.pathname);
    if(!file.startsWith(process.cwd()+path.sep)||!fs.existsSync(file))return route.abort();
    return route.fulfill({path:file});
   }
   if(url.origin!=='https://dycbjythqwumyzseskfh.supabase.co')return route.abort();
   const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST'};
   if(req.method()==='OPTIONS')return route.fulfill({headers});
   if(req.method()!=='POST')return route.abort();
   const body=req.postDataJSON();
   if(body.action==='hub-access')return route.fulfill({headers,json:{...sampleRead(body),raidOnly:true}});
   if(body.kind==='raid-only')return route.fulfill({headers,json:{allowed:true,tools:[]}});
   if(body.report==='discord-admin')return route.fulfill({headers,json:{allowed:true,approvedOnly:true,writable:true,
    accounts:[],catalog:[],events:[],players:[],settings:{welcome:true,guest:false,sync:true,nicknames:true},
    welcomeHealth:{status:'visibility'},revision:1}});
   if(body.report!=='discord-review')return route.fulfill({headers,json:sampleRead(body)});
   calls.push(body.command);
   const json=!allowed?{allowed:false}:body.command==='check'?{allowed,topic,pending}:
    {allowed,account:person,revision:1,settings:{sync:true},approvedOnly:true,players:[player]};
   return route.fulfill({headers,json});
  });
  const check=()=>client.send(JSON.stringify({topic:'realtime:'+topic,event:'broadcast',payload:{event:'check',payload:{id:'ignore-me'}}}));
  const read=()=>page.waitForResponse(r=>r.request().method()==='POST'&&r.request().postDataJSON()?.command==='check');
  const start=read();
  await page.goto('https://hub.test/alliance-hub.html#overview');
  await start;
  await page.locator('#hub-overview [data-requests~="1:1"]').waitFor();
  for(let n=0;n<60&&calls.length<2;n++)await page.waitForTimeout(50);
  assert.deepEqual(calls,['check','check']);
  const dialog=page.locator('dialog.fa-popup[open]');
  pending=[{id:person.id,revision:person.revision}];
  check();await dialog.waitFor();assert.equal(await dialog.count(),1);
  await dialog.getByText('Ocean',{exact:true}).first().waitFor();
  const deferred=read();
  await dialog.getByRole('button',{name:'Later'}).click();
  await deferred;assert.equal(await dialog.count(),0);
  // A revised submission waits for an active editor, then opens on blur.
  await page.evaluate(()=>{const input=document.createElement('input');input.id='typing';document.body.append(input);input.focus()});
  pending[0].revision=++person.revision;
  check();await page.waitForTimeout(300);assert.equal(await dialog.count(),0);
  await page.locator('#typing').blur();await dialog.waitFor();
  assert.equal(calls.filter(cmd=>cmd==='review').length,2);
  // A closed socket must not lose a queued request.
  const refreshed=read();
  await dialog.getByRole('button',{name:'Later'}).click();await refreshed;
  pending[0].revision=++person.revision;
  await client.close();await dialog.waitFor();
  assert.equal(calls.filter(cmd=>cmd==='review').length,3);
  allowed=false;
  const denied=read();
  await dialog.getByRole('button',{name:'Later'}).click();await denied;
  assert.equal(await dialog.count(),0);
  await page.evaluate(dark=>localStorage.setItem('nova-portal-theme',dark?'dark':'light'),width===390);
  await page.goto('https://hub.test/alliance-hub.html?adminTab=discord#admin');
  await page.locator('.fa-settings').click();
  for(const lang of ['es','pt','fr','de','ko','zh-CN','zh-TW','vi','ar']){
   const catalog=require('../locales/hub/'+lang+'.json');
   await page.evaluate(code=>window.NovaHubI18n.setLanguage(code),lang);
   const prompt=dialog.getByRole('switch',{name:catalog['Welcome prompt']});
   await prompt.waitFor();
   assert.equal(await prompt.isChecked(),true);
   await dialog.getByText(catalog['Check that new members can see the welcome channel.']).waitFor();
   assert(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+2));
  }
  await page.keyboard.press('Escape');
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('Live approval, overview, deferral and access revocation passed at '+width+'px');
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

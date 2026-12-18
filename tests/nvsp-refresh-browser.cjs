// Isolated roster dialog with fixture data and simulated network failures.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}});
  page.setDefaultTimeout(4000);
  let downloads=0;
  await page.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.hostname==='lwservers.com'){
    downloads++;
    return route.fulfill({json:[{uid:'123',kills:15}],headers:{'Access-Control-Allow-Origin':'*'}});
   }
   if(url.hostname!=='hub.test')return route.abort();
   if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<main></main>'});
   if(!/^\/nvsp-roster-(import|refresh)\.mjs$/.test(url.pathname))return route.abort();
   return route.fulfill({path:url.pathname.slice(1)});
  });
  await page.goto('https://hub.test/');
  await page.evaluate(async()=>{
   const {addRosterRefresh}=await import('/nvsp-roster-refresh.mjs');
   const calls=window.calls=[];
   addRosterRefresh(document.querySelector('main'),{call:async request=>{
    if(!request.operation)return {canImport:true};
    calls.push(request);
    if(calls.length===1||calls.length===3)throw Error('Check your account access and selected screenshots, then retry.');
    if(request.operation==='preview')return {digest:'test',rows:[{uid:'123',name:'Example',state:'update',patch:{kills:15}}]};
    return {ok:true,updated:1,added:0};
   }});
  });
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  await click('Refresh Roster');
  const input=page.getByLabel('NvSP Roster Export');
  const data=JSON.stringify({nvspRoster:1,wz:1616,at:new Date().toISOString(),members:[{uid:'123',name:'Example'}]});
  await input.fill(data);
  await click('Review Changes');
  await page.getByText(/Nothing was saved/).waitFor();
  assert.equal(await input.inputValue(),data);
  await click('Review Changes');
  await click('Apply 1 Selected');
  await page.getByText(/could not confirm the save/).waitFor();
  await click('Apply 1 Selected');
  await page.getByText('Roster Updated').waitFor();
  const calls=await page.evaluate(()=>window.calls);
  assert.equal(downloads,1);
  assert.deepEqual(calls.map(x=>x.operation),['preview','preview','apply','apply']);
  assert.equal(calls[1].import.members[0].kills,15);
  assert.deepEqual(calls[2],calls[3]);
  console.log('PASS: roster preview retry, single snapshot fetch and identical save retry');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

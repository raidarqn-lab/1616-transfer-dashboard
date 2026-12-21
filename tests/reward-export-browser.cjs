// Synthetic, in-memory browser test. Fail any unrecognized resource before it loads.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..');
const allowed=new Set(['reward-export.mjs','reward-export-sheet.mjs','reward-export-art.mjs','reward-export-worker.mjs',
 'reward-claims.mjs','reward-art.mjs','hub-reports.mjs','hub-i18n-core.mjs','report-export.js','vendor/exceljs/exceljs-4.4.0.min.js']);
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN,
  args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{
  const page=await browser.newPage({serviceWorkers:'block'}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.context().route('**/*',route=>{
   const req=route.request(),url=new URL(req.url()),file=url.pathname.slice(1);
   if(url.origin==='https://hub.test'&&req.method()==='GET'){
    if(!file)return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Offline</title>'});
    if(allowed.has(file))return route.fulfill({contentType:'text/javascript',path:path.join(root,file)});
   }
   errors.push(url.href);return route.abort();
  });
  await page.goto('https://hub.test/');
  for(const lang of ['en','ar']){
   const dict=lang==='en'?{}:JSON.parse(await fs.readFile(path.join(root,'locales/hub/ar.json'),'utf8'));
   await page.evaluate(async({lang,dict})=>{
    const {createTranslator}=await import('./hub-i18n-core.mjs');
    window.NovaHubI18n={language:lang,t:createTranslator(dict,{language:lang})};
   },{lang,dict});
   for(const format of ['xlsx','pdf','png','jpg']){
    const category=lang==='en'?'gift':'party',names=['Silver Dawn','金色の空','Moonlight','النجوم','Orchid'];
    const n=format==='png'&&lang==='ar'?200:format==='pdf'?32:8;
    const claims=Array.from({length:n},(_,i)=>({uid:String(i+1),name:names[i%5]+' '+(i+1),
     ...(lang==='en'?{diamonds:i+60}:{time:Math.floor(i/2),double:i===5})}));
    const selected={category,claims,observed:1797702000,ref:'fixture',label:lang==='en'?'Lucky Gift':'Christmas Party',sender:'Nova'};
    const data={selected,category,lists:[selected],players:claims.map(r=>({...r,total:1}))};
    const [d,name]=await Promise.all([page.waitForEvent('download',{timeout:15000}),
     page.evaluate(async({format,data})=>(await import('./reward-export.mjs')).downloadRewards(format,data),{format,data})]);
    assert.equal(name,d.suggestedFilename());
    const bytes=await fs.readFile(await d.path());
    assert.equal(bytes.subarray(0,2).toString('hex'),{pdf:'2550',png:'8950',jpg:'ffd8',xlsx:'504b'}[format]);
    if(format==='pdf')assert.match(bytes.toString('latin1'),/\/Pages \/Count 3\b/);
    if(format==='png')assert.ok(bytes.readUInt32BE(20)>n*47);
    if(process.env.REWARD_EXPORT_PREVIEW==='1'&&format==='jpg')console.log('data:image/jpeg;base64,'+bytes.toString('base64'));
    if(process.argv[2])await d.saveAs(path.join(process.argv[2],name));
    console.log(lang,format,n,bytes.length);
   }
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

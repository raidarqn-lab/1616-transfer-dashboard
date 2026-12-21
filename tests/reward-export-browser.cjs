// Synthetic, in-memory browser test. Fail any unrecognized resource before it loads.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..');
const allowed=new Set(['reward-timing.mjs','reward-export.mjs','reward-export-sheet.mjs','reward-export-art.mjs','reward-export-worker.mjs',
 'reward-events.mjs','reward-items.mjs','reward-frequency.mjs','train-platform.mjs','train-rewards.mjs','reward-claims.mjs','reward-art.mjs','hub-reports.mjs','hub-i18n-core.mjs','report-export.js','vendor/exceljs/exceljs-4.4.0.min.js']);
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN,
  args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{
  const errors=[];
  // Isolate language runs so a burst of automatic downloads in one page
  // cannot suppress the next page's download events.
  async function offlinePage(){
   const page=await browser.newPage({serviceWorkers:'block'});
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
   return page;
  }
  for(const lang of ['en','ar']){
   const page=await offlinePage();
   const dict=lang==='en'?{}:JSON.parse(await fs.readFile(path.join(root,'locales/hub/ar.json'),'utf8'));
   await page.evaluate(async({lang,dict})=>{
    const {createTranslator}=await import('./hub-i18n-core.mjs');
    window.NovaHubI18n={language:lang,t:createTranslator(dict,{language:lang})};
   },{lang,dict});
   for(const category of [lang==='en'?'gift':'party','dig'])for(const format of ['xlsx','pdf','png','jpg']){
    const names=['Silver Dawn','金色の空','Moonlight','النجوم','Orchid'];
    const dig=category==='dig',empty=dig&&format==='png';
    const n=empty?0:format==='png'&&lang==='ar'?200:format==='pdf'?32:8;
    const pack={type:7,id:510035,quantity:15};
    const claims=Array.from({length:n},(_,i)=>({uid:String(i+1),name:names[i%5]+' '+(i+1),
     ...(category==='gift'?{diamonds:i+60}:{time:Math.floor(i/2),double:i===5}),
     ...(dig?{items:Array.from({length:format==='pdf'&&i===0?16:i%3+1},(_,j)=>({...pack,id:j?510026:510035,quantity:i+1}))}:{})}));
    const selected={category,claims,observed:1797702000,ref:'fixture',label:dig?'Drone dig':lang==='en'?'Lucky Gift':'Christmas Party',
     sender:'Nova',...(dig?{sharedBy:'Eclipse',offers:[pack,{...pack,id:510026}],remaining:0}:{})};
    const data={selected,category,lists:[selected],players:claims.map(r=>({...r,total:1}))};
    const [d,name]=await Promise.all([page.waitForEvent('download',{timeout:60000}),
     page.evaluate(async({format,data})=>(await import('./reward-export.mjs')).downloadRewards(format,data),{format,data})]);
    assert.equal(name,d.suggestedFilename());
    const bytes=await fs.readFile(await d.path());
    assert.equal(bytes.subarray(0,2).toString('hex'),{pdf:'2550',png:'8950',jpg:'ffd8',xlsx:'504b'}[format]);
    if(format==='pdf'&&dig)assert.match(bytes.toString('latin1'),/\/Pages \/Count [4-9]\b/);
    if(format==='pdf'&&!dig)assert.match(bytes.toString('latin1'),/\/Pages \/Count 3\b/);
    if(format==='png')assert.ok(bytes.readUInt32BE(20)>n*47);
    if((process.env.REWARD_EXPORT_PREVIEW==='1'||process.env.REWARD_EXPORT_PREVIEW===category)&&format==='jpg')console.log('data:image/jpeg;base64,'+bytes.toString('base64'));
    if(process.argv[2])await d.saveAs(path.join(process.argv[2],name));
    console.log(lang,category,format,n,bytes.length);
   }
   await page.close();
  }
  const page=await offlinePage();
  const [comparison]=await Promise.all([
   page.waitForEvent('download',{timeout:60000}),
   page.evaluate(async()=>{
    window.NovaHubI18n=null;
    const db={members:2,records:1,claims:2};
    const list={label:'Drone dig',sender:'Owner',sharedBy:'Sharer',offers:[{type:7,id:510026,quantity:8}],
     claims:[{uid:'7',items:[{type:7,id:510035,quantity:3}]},{uid:'8',items:[{type:3,id:132,quantity:2}]}]};
    const selected={name:'Example',uid:'7',total:1,rate:1,share:.5,rank:{known:1,bins:new Map()},
     history:[{list,rank:1,position:2,observed:1797702000}]};
    return (await import('./reward-export.mjs')).downloadComparison({category:'dig',label:'Dig Rewards',
     data:db,days:7,selected,players:[selected],place:1,source:'rank'});
   })
  ]);
  const ExcelJS=require('../vendor/exceljs/exceljs-4.4.0.min.js');
  const workbook=new ExcelJS.Workbook();
  await workbook.xlsx.load(await fs.readFile(await comparison.path()));
  const details=workbook.getWorksheet('Selected'),headers=details.getRow(5).values;
  const value=key=>details.getCell(6,headers.indexOf(key)).value;
  assert.equal(value('Dig owner'),'Owner');
  assert.equal(value('Shared by'),'Sharer');
  assert.match(value('Claimed rewards'),/3/);
  assert.doesNotMatch(value('Claimed rewards'),/132/);
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

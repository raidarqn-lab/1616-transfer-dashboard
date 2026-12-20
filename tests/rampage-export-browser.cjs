// Run with a local Playwright installation. The only origin is fulfilled
// in memory, with no server or external service. Optional argument saves QA files.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..');
const supported=new Set(['/hub-i18n-core.mjs','/rampage-export.mjs','/rampage-model.mjs','/rampage-export-art.mjs','/report-export.js',
  '/rampage-export-sheet.mjs','/rampage-export-worker.js','/vendor/exceljs/exceljs-4.4.0.min.js']);
const names=['Astral Voyager','Blue Finch','金色の空','Sable','Starlight','Silver Birch','맑은하늘','Night Watch','La Tempête','ساكن القمر'];
const tags=['FROST','LUNA','ORCA','SOL'];
const spec={day:'2026-12-20',server:1616,board:'player',scope:'Total damage',observed:1797751165,
  rows:Array.from({length:100},(_,i)=>({
    rank:i+1,name:names[i%10]+(i>=10?' '+i:''),tag:tags[i%4],score:Math.round(164240042276/Math.sqrt(i+1)),
    power:i===4?null:182885350+i,uid:'10000000000000000'+i,allianceName:'Synthetic alliance '+i,
    allianceId:'00004'+i,careerType:i%2?101:102,careerLevel:90+i%10
  })),
  rewardsObserved:1797751239,rewards:[[1,1],[2,2],[3,3],[4,10],[11,50],[51,100]].map(([from,to],i)=>({
    from,to,items:['Skill Medal','Drone Parts','Resource Choice Chest (UR)','Universal Decor Component']
      .map((name,j)=>({id:String(j),type:7,name,quantity:(6-i)*(j+1)*10}))
  }))
};
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,
    args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
  try{
    const page=await browser.newPage({serviceWorkers:'block'});
    const errors=[],requests=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.context().route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.origin==='https://hub.test'&&route.request().method()==='GET'){
        if(url.pathname==='/')return route.fulfill({contentType:'text/html',
          body:'<!doctype html><meta charset="utf-8"><title>Offline export tests</title>'});
        if(supported.has(url.pathname))return route.fulfill({contentType:'text/javascript',path:path.join(root,url.pathname)});
      }
      requests.push(url.href);
      return route.abort();
    });
    await page.goto('https://hub.test/');
    async function check(format,data,stem){
      const [download,filename]=await Promise.all([
        page.waitForEvent('download',{timeout:12000}),
        page.evaluate(async input=>(await import('/rampage-export.mjs')).downloadRampage(input.format,input.data),{format,data})
      ]);
      assert.equal(download.suggestedFilename(),filename);
      const bytes=await fs.readFile(await download.path());
      assert.equal(bytes.subarray(0,2).toString('hex'),{jpg:'ffd8',png:'8950',xlsx:'504b',pdf:'2550'}[format]);
      if(format==='pdf')assert.match(bytes.toString('latin1'),/\/Pages \/Count 8\b/);
      if(process.argv[2])await download.saveAs(path.join(process.argv[2],stem+'.'+format));
      console.log(filename,bytes.length);
    }
    for(const format of ['xlsx','pdf','png','jpg'])await check(format,spec,'individual');
    await check('png',{...spec,day:null,rows:[],rewardsObserved:null,rewardsSource:'Game catalog 41200'},'rewards');
    await check('png',{...spec,board:'alliance',filtered:true,rows:spec.rows.slice(4,7)
      .map((r,i)=>({...r,name:i===1?'International '+'example '.repeat(10):'Aurora Guild '+i,score:1999958081560-i*110000000000}))},'alliance');
    const catalog=JSON.parse(await fs.readFile(path.join(root,'locales/hub/ar.json'),'utf8'));
    await page.evaluate(async catalog=>{
      const {createTranslator}=await import('/hub-i18n-core.mjs');
      window.NovaHubI18n={language:'ar',t:createTranslator(catalog,{language:'ar'})};
    },catalog);
    for(const format of ['xlsx','pdf','png','jpg'])await check(format,{...spec,scope:'Oni Dōji'},'arabic');
    assert.deepEqual(requests,[]);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

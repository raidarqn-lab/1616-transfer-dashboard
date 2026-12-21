// Full Hub with fictional standings. Intercept requests before opening the page.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const home=path.resolve(__dirname,'..');
const rows=Array.from({length:50},(_,i)=>({
 rank:i+1,uid:String(10000001+i),name:'Frost '+String(i+1).padStart(2,'0'),
 tag:i%2?'HILL':'NvSP',popularity:12000-Math.floor(i/2)*250,
 level:i%4+1,likes:i,playerId:'fixture-'+i
}));
Object.assign(rows[1],{name:'<em>Snow</em>',playerId:null,level:null,likes:null});
Object.assign(rows[3],{name:'Snowfall'.repeat(7),tag:''});
Object.assign(rows[5],{name:'Rewards'}); // Never translate an identity.
const snapshot={allowed:true,server:1616,observed:1797837126,rows};
const capture=async(page,file)=>{
 if(process.argv[2])await page.screenshot({path:path.resolve(process.argv[2],file+'.png'),animations:'disabled'});
};

async function shell(browser,{width,lang,theme,role,alliance='NvSP'}){
 const page=await browser.newPage({viewport:{width,height:width<=450?844:900},reducedMotion:'reduce',serviceWorkers:'block'});
 page.setDefaultTimeout(7000);
 const errors=[],reads=[],profiles=[],assets=[];
 const state={snapshot};
 const {sampleRead}=await import('./fixtures/hub-overview.mjs');
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(({lang,theme,role})=>{
  sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'fixture',leaderEmail:'fixture@example.invalid',role}}));
  localStorage.setItem('nova-portal-language',lang);
  localStorage.setItem('nova-portal-theme',theme);
 },{lang,theme,role});
 await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin==='https://hub.test'){
   const file=path.resolve(home,'.'+url.pathname);
   if(!file.startsWith(home+path.sep)||!fs.existsSync(file))return route.abort();
   assets.push(url.pathname);
   return route.fulfill({path:file});
  }
  if(url.pathname.endsWith('/assets/nova-transparent.png'))return route.fulfill({path:path.join(home,'assets/sign-in/nova.webp')});
  if(['fonts.googleapis.com','fonts.gstatic.com','raidarqn-lab.github.io'].includes(url.hostname))return route.abort();
  if(url.origin!=='https://dycbjythqwumyzseskfh.supabase.co'){errors.push(url.hostname);return route.abort()}
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST'};
  if(req.method()==='OPTIONS')return route.fulfill({headers});
  if(req.method()!=='POST')return route.abort();
  const json=(data,status=200)=>route.fulfill({json:data,headers,status});
  const body=req.postDataJSON();
  if(body.action==='hub-access')return json({displayName:'Fixture',role,accountsManage:role==='master',alliances:[alliance]});
  if(body.kind==='nvsp-sleigh'){
   reads.push(body);
   if(state.gate)await state.gate;
   if(!state.snapshot)return json({error:'Unavailable'},503);
   return json(state.snapshot);
  }
  if(body.action==='profile'&&body.includeActivity){
   const player=rows.find(row=>row.playerId===body.playerKey);
   profiles.push(body.playerKey);
   if(!player)return json({error:'Missing'},404);
   const details={key:player.playerId,uid:player.uid,name:player.name,server:'1616',alliance:player.tag,hqLevel:30};
   return json({key:details.key,details,r3Plus:false,bounties:[],activity:[],hr:[],badges:[]});
  }
  if(url.pathname.endsWith('/player-photos'))return json({photos:[]});
  return json(sampleRead(body)||{});
 });
 await page.goto('https://hub.test/alliance-hub.html#seasonal');
 await page.waitForFunction(lang=>document.documentElement.lang===lang,lang);
 const root=page.locator('[data-section=seasonal]'),list=root.locator('.flightList tbody tr');
 return {page,root,list,reads,errors,assets,profiles,state};
}

async function checkResults({page,root,list,profiles,reads,state},width){
 const search=root.locator('[type=search]'),tag=root.locator('[data-alliance]'),sort=root.locator('[data-order]');
 const reverse=root.locator('[data-direction]'),reset=root.locator('[data-clear]'),refresh=root.locator('[data-refresh]');
 const rank=()=>root.locator('.flightRank').allTextContents();
 const value=(index,cell)=>list.nth(index).locator('td').nth(cell).textContent();
 assert.deepEqual(await rank(),rows.map(row=>String(row.rank)));
 assert.equal(await value(0,5),'12,000');
 assert.equal(await value(0,4),'0');
 assert.equal(await value(1,4),'—');
 assert.equal(await value(1,3),'—');
 assert.equal(await list.nth(1).locator('button').count(),0);
 assert.deepEqual(profiles,[]);

 await search.fill('10000007');assert.deepEqual(await rank(),['7']);
 await search.fill('missing player');assert.equal(await list.count(),0);
 assert.equal(await root.locator('[data-count]').textContent(),'0 / 50');
 await search.fill('hill');assert.equal(await list.count(),24);
 await search.fill('fRoSt');await tag.selectOption('NvSP');
 assert.equal(await root.locator('[data-count]').textContent(),'25 / 50');
 await sort.selectOption('likes');
 assert.equal((await rank())[0],'49');
 await reverse.click();assert.equal((await rank())[0],'1');
 const target=list.nth(21).locator('button.flightName');
 await target.evaluate(el=>el.scrollIntoView({block:'center'}));
 const before=await page.evaluate(()=>scrollY);
 assert.ok(before>0);
 await target.click();
 const profile=page.locator('#directory-profile[open]');
 await profile.locator('.player-name-line h2').getByText(rows[42].name,{exact:true}).waitFor();
 await capture(page,'seasonal-profile-'+width);
 await profile.locator('.player-close').first().click();
 await profile.waitFor({state:'hidden'});
 assert.deepEqual(profiles,[rows[42].playerId]);
 assert.equal(await tag.inputValue(),'NvSP');assert.equal(await sort.inputValue(),'likes');
 assert.equal(await search.inputValue(),'fRoSt');assert.equal((await rank())[21],'43');
 assert.ok(Math.abs(await page.evaluate(()=>scrollY)-before)<3,'profile lost scroll at '+width);
 assert.equal(reads.length,1);
 await refresh.click();await list.nth(24).waitFor();
 assert.equal(await tag.inputValue(),'NvSP');assert.equal(await sort.inputValue(),'likes');
 assert.equal(await search.inputValue(),'fRoSt');assert.equal((await rank())[21],'43');
 await reset.press('Enter');
 assert.equal(await tag.inputValue(),'');assert.equal(await search.inputValue(),'');
 assert.equal(await sort.inputValue(),'rank');assert.ok(await reset.isDisabled());
 assert.ok(await search.evaluate(el=>el===document.activeElement));
 await sort.selectOption('popularity');await reverse.click();
 assert.deepEqual((await rank()).slice(0,2),['49','50']); // Keep game order on a tie.
 await sort.selectOption('level');assert.equal((await rank()).at(-1),'2');
 await sort.selectOption('likes');assert.equal((await rank()).at(-1),'2');
 await sort.selectOption('name');
 const ordered=await rank();
 assert.ok(ordered.indexOf('3')>ordered.indexOf('1'));
 await reset.click();assert.equal(reads.length,2);

 // Clear old standings while checking access again, including when a request fails.
 let release;
 state.gate=new Promise(resolve=>{release=resolve});
 state.snapshot={allowed:false};
 await refresh.click();
 await root.locator('#flightRanking[aria-busy=true]').waitFor();
 assert.equal(await list.count(),0);assert.ok(await refresh.isDisabled());
 assert.equal(await root.locator('time').getAttribute('datetime'),null);
 release();state.gate=null;
 await root.getByText('You do not have access to these rankings.').waitFor();
 assert.ok(await search.isHidden());assert.equal(await list.count(),0);
 state.snapshot={allowed:true,server:1616,observed:null,rows:[]};
 await refresh.click();
 await root.getByText('Waiting for the first Server 1616 ranking from Nova Scout.').waitFor();
 state.snapshot=null;
 await root.locator('.flightRetry').click();
 await root.getByText('Could not load the sleigh ranking.').waitFor();
 state.snapshot={...snapshot,rows:[rows[0],{...rows[1],uid:rows[0].uid}]};
 await root.locator('.flightRetry').click();
 await root.getByText('Could not load the sleigh ranking.').waitFor();
 assert.equal(await list.count(),0);
 state.snapshot=snapshot;
 await root.locator('.flightRetry').click();await list.nth(49).waitFor();
 assert.equal(reads.length,7);
}

async function checkPage(browser,width,lang,theme){
 const context=await shell(browser,{width,lang,theme,role:width===990?'r4':width===375?'alliance_admin':'master'});
 const {page,root,list,errors,assets,reads}=context;
 try{
  await list.nth(49).waitFor();
  await page.evaluate(()=>document.fonts.ready);
  assert.deepEqual(reads,[{action:'hub-content-list',kind:'nvsp-sleigh'}]);
  assert.equal(await page.locator('[data-hub-view=seasonal]').getAttribute('aria-current'),'page');
  assert.equal(await root.locator('[data-mode=ranking]').getAttribute('aria-pressed'),'true');
  assert.equal(await root.locator('time').getAttribute('datetime'),new Date(snapshot.observed*1000).toISOString());
  const locale=lang==='en'?{}:require('../locales/hub/'+lang+'.json');
  const local=key=>lang==='en'?key:locale[key];
  await root.getByRole('button',{name:local('Reset'),exact:true}).waitFor();
  await root.getByRole('button',{name:local('Reverse order'),exact:true}).waitFor();
  await root.getByRole('searchbox',{name:local('Search by name, alliance or UID'),exact:true}).waitFor();
  assert.equal(await root.locator('[data-count]').innerText(),(50).toLocaleString(lang));
  assert.equal(await root.locator('time').innerText(),new Intl.DateTimeFormat(lang,{
   month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'Etc/GMT+2'
  }).format(new Date(snapshot.observed*1000))+' UTC−2');
  assert.equal(await list.nth(1).locator('.flightName bdi').innerText(),rows[1].name);
  assert.equal(await list.nth(5).locator('.flightName bdi').innerText(),rows[5].name);
  assert.equal(await root.locator('.flightName em').count(),0);
  assert.equal(await root.locator('#flightRewards input').count(),0);
  const art=theme==='light'?'flight-frontier.webp':'flight-sapphire.webp';
  assert.ok(assets.includes('/'+art));
  await root.locator('.flightArt').evaluate(async el=>{
   const src=getComputedStyle(el).backgroundImage.match(/url\("([^"]+)"\)/)[1];
   const img=new Image();img.src=src;await img.decode();
  });
  assert.equal(await root.evaluate(n=>n.scrollWidth<=n.clientWidth+1),true,'ranking overflow at '+width);
  assert.ok(await root.locator('.flightList td,.flightList th,.flightName').evaluateAll(
    cells=>cells.every(el=>!el.clientWidth||el.scrollWidth<=el.clientWidth+1)),'cell overflow at '+width);
  if(lang!=='en')assert.doesNotMatch(await root.innerText(),/Christmas Celebration|Sleigh ranking/);
  await capture(page,'hub-'+width+'-'+lang);
  if(lang==='en')await checkResults(context,width);

  await root.locator('[data-mode=rewards]').click();
  const rewards=root.locator('#flightRewards'),field=rewards.locator('input'),output=rewards.locator('output');
  await field.waitFor();
  assert.ok(await root.locator('#flightRanking').isHidden());
  assert.equal(await rewards.locator('tbody tr').count(),4);
  const artwork=await rewards.locator('img.sleighItem').evaluateAll(async images=>Promise.all(images.map(async img=>{
   await img.decode();
   return [img.src.split('/').pop(),img.dataset.tier,img.naturalWidth];
  })));
  assert.deepEqual(artwork,[
   ['lyt_icon_xitongcailiaozixuanxiang.png','gold',154],
   ['hero_fragment_orange.png','gold',154],
   ['icon_zhuangshiwutujian.png','gold',154],
   ['icon_baoxiang_zi.png','purple',154],
   ['item200.png','green',150]
  ]);
  assert.equal(await rewards.locator('svg use').count(),0);
  assert.ok(!assets.some(path=>path.endsWith('/train-art/rewards.svg')));
  await field.fill('12,345');
  assert.deepEqual(await output.locator('b').allTextContents(),['4','24']);
  assert.equal(await rewards.locator('td.sleighSelected').count(),4);
  await capture(page,'seasonal-rewards-'+width+'-'+lang);
  assert.ok(await root.evaluate(n=>n.scrollWidth<=n.clientWidth+1),'rewards overflow at '+width);
  if(lang!=='en')assert.doesNotMatch(await rewards.innerText(),/Sleigh ranking|Deluxe Choice Chest/);
  await field.fill('2,000');
  assert.deepEqual(await output.locator('b').allTextContents(),['2','0']);
  await field.fill('-1');
  assert.ok(await output.isHidden());assert.equal(await rewards.locator('td.sleighSelected').count(),0);
  assert.equal(await field.getAttribute('aria-invalid'),'true');
  const count=reads.length;
  await root.locator('[data-mode=ranking]').click();
  assert.equal(await list.count(),50);assert.equal(reads.length,count);
  assert.deepEqual(errors,[]);
  console.log('Passed',width,lang,theme);
 }catch(e){console.error(width,lang,theme,errors);throw e}
 finally{await page.close()}
}

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{
  const matrix=[[1440,'en','light'],[390,'en','dark'],[390,'ar','dark'],[320,'de','light'],[990,'en','dark'],
   [641,'ko','light'],[720,'es','dark'],[768,'pt','light'],[1180,'vi','dark'],
   [1280,'zh-CN','light'],[450,'zh-TW','dark'],[375,'fr','light']];
  for(const scenario of matrix)await checkPage(browser,...scenario);
  const {page,root,reads,errors}=await shell(browser,{width:390,lang:'en',theme:'dark',role:'r4',alliance:'HILL'});
  await page.locator('[data-section=overview]').waitFor();
  assert.ok(await root.isHidden());assert.ok(await page.locator('#hub-seasonal-menu').isHidden());
  await page.locator('#hub-tutorial').click();await page.locator('.nova-tutorial').waitFor();
  assert.equal(await page.locator('[data-tutorial=seasonal]').count(),0);
  assert.deepEqual(reads,[]);assert.deepEqual(errors,[]);
  await page.close();
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1;});

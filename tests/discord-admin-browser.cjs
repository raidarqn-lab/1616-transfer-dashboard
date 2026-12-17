const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true});
 try{
 if(process.env.DISCORD_PREVIEW){
  const page=await browser.newPage({viewport:{width:1140,height:900}});
  page.on('dialog',d=>d.accept());page.setDefaultTimeout(4000);
  page.on('pageerror',e=>console.error(e.message));
  await page.goto(require('node:url').pathToFileURL(process.env.DISCORD_PREVIEW).href);
  await page.getByText('Access preview').waitFor();
  await page.evaluate(()=>Promise.all(document.getAnimations().map(a=>a.finished)));
  await page.screenshot({path:'/private/tmp/discord-admin-sample.png'});
  await page.getByRole('button',{name:'Sky River',exact:false}).click();
  await page.locator('.fa-preview').getByText('R4 WaE',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Aurora',exact:false}).click();
  await page.locator('.fa-preview').getByText('R4 BaDa',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Manage roles'}).click();
  await page.getByRole('button',{name:'Grant Tank Squad'}).click();
  await page.evaluate(()=>Promise.all(document.getAnimations().map(a=>a.finished)));
  await page.screenshot({path:'/private/tmp/discord-admin-roles.png'});
  await page.keyboard.press('Escape');
  await page.locator('#theme').click();
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>Promise.all(document.getAnimations().map(a=>a.finished)));
  await page.screenshot({path:'/private/tmp/discord-admin-phone.png',fullPage:true});
  await page.locator('.fa-expand').click();
  await page.locator('.fa-person').first().click();
  await page.getByText('Roles & permissions',{exact:true}).click();
  await page.locator('.fa-policy').getByText('R4 WaE',{exact:true}).waitFor();
  await page.locator('.fa-policy').getByText('R4 BaDa',{exact:true}).waitFor();
  await page.locator('.fa-roles button').filter({hasText:'WaE Alliance'}).click();
  await page.locator('.fa-profile').getByText('Nightingale').waitFor();
  await page.locator('.fa-settings').click();
  await page.getByRole('switch',{name:'Role sync'}).check();
  await page.getByText('Save settings',{exact:true}).click();
  await page.getByText('Apply settings',{exact:true}).click();
  await page.getByText('Sync active',{exact:true}).waitFor();
  await page.getByText('Activity',{exact:true}).click();
  await page.getByText('Changed settings',{exact:true}).waitFor();
  await page.locator('#lang').selectOption('ar');
  await page.locator('#join').click();
  await page.locator('#intake[open] form button').click();
  await page.locator('dialog[open] select').selectOption('sample2');
  await page.locator('dialog[open] input').check();
  await page.getByText('Verify & link').click();
  await page.getByText('Player linked.').waitFor();
  await page.close();
  console.log('Offline sample passed');
 }
 for(const width of [1280,390]){
 const page=await browser.newPage({viewport:{width,height:870}});
 page.setDefaultTimeout(6500);
 const errors=[],calls=[];
 page.on('pageerror',e=>{console.log(e.message);errors.push(e.message)});
 page.on('dialog',d=>d.accept());
 const player={key:'a',version:'2',name:'R a í n ★',server:'1616',alliance:'NvSP',rank:'R4',uid:'112233',lang:'en'};
 const account={id:'123456789012345678',username:'sample',display:'Rain',ign:player.name,alliance:'NvSP',server:'1616',lang:'vi',state:'pending',revision:1,roles:['Guest'],overrides:{},manual:{},rename:true};
 const game={...player,key:'b',name:'Moon Star',rank:'R3',uid:'445566'};
 const linked={...account,id:'123456789012345679',username:'old',display:'Star',nickname:'Star',global_name:'Moon',state:'approved',ign:null,player_key:'b',manual:{Member:'grant'},roles:['dig']};
 const protectedUser={...linked,id:'123456789012345680',username:'staff',display:'Zed',player_key:null,state:'unmatched',protected:true,manual:{}};
 const data={allowed:true,players:[player,game],settings:{sync:false,nicknames:true},accounts:[account,linked,protectedUser],account,revision:1,events:[],
  catalog:['Tank Squad','Member','Nova Sapphire','Guest','dig'].map(name=>({managed:name!=='dig',name,count:2}))};
 await page.addInitScript(()=>{
  sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'fixture',leaderEmail:'fixture@example.invalid',role:'master'}}));
  localStorage.setItem('nova-portal-language','en');
 });
 await page.route('**/*',route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.hostname==='hub.test'){
   const file=path.resolve(process.cwd(),'.'+url.pathname);
   if(!file.startsWith(process.cwd()+'/')||!fs.existsSync(file))return route.abort();
   return route.fulfill({path:file});
  }
  if(req.method()==='OPTIONS')return route.fulfill({headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST'}});
  if(req.method()!=='POST')return route.abort();
  const json=data=>route.fulfill({json:data,headers:{'Access-Control-Allow-Origin':'*'}});
  const body=req.postDataJSON();
  if(body.action==='hub-access')return json({displayName:'Example',role:'master',accountsManage:true,alliances:['NvSP']});
  if(body.report?.startsWith('discord-')){
   calls.push(body);
   if(body.command==='check')return json({allowed:true,pending:[account]});
   if(body.command==='approve')return json({ok:true});
   if(body.command==='rename'){
    linked.display=linked.nickname=game.name;
    return json({queued:'example'});
   }
   if(body.command==='progress')return json({outcome:'done'});
   return json(data);
  }
  return json(body.action==='player-search'?[]:{staff:[],posts:[],players:[],records:[]});
 });
 await page.goto('https://hub.test/alliance-hub.html?adminTab=discord#admin');
 const panel=page.locator('#admin-category-discord');
 await panel.getByText('Manage roles').waitFor();
 assert(await page.getByRole('tab',{name:'Discord members',exact:true}).isVisible());
 assert.equal(await panel.locator('.fa-person').count(),3);
 await page.evaluate(()=>Promise.all(document.querySelector('#admin-category-discord').getAnimations({subtree:true}).filter(a=>a.effect.getComputedTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{}))));
 await page.screenshot({path:'/private/tmp/discord-inhub-'+width+'.png',fullPage:true});
 assert.equal(await page.locator('dialog.fa-popup[open]').count(),0);
 await panel.getByText('Manage roles').click();
 await page.getByRole('button',{name:'Grant Tank Squad'}).click();
 await page.getByText('Save role changes').click();
 await page.locator('dialog[open]').getByText('Save changes',{exact:true}).click();
 await page.getByText(/Role preferences saved/).waitFor();
 assert.equal(calls.at(-1).value.manual['Tank Squad'],'grant');
 await panel.getByText('Search All Players',{exact:true}).click();
 await page.locator('dialog[open] .fa-match').first().click();
 assert.deepEqual(await panel.locator('.fa-preview .green').allTextContents(),['Member','Nova Sapphire','R4s','R4 Sapphire']);
 assert(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+2));
 const filter=name=>panel.locator('.fa-queues button').filter({hasText:name}).click();
 await filter('Protected');
 assert.equal(await panel.getByText('Manage roles').count(),0);
 await panel.getByText('Search All Players').click();
 const chooser=page.locator('dialog[open]');
 await chooser.locator('input').fill('MoonStar');
 assert(await chooser.locator('.fa-match').isDisabled());
 await chooser.getByText('Cancel').click();
 await filter('Linked');
 await panel.getByText('Manage roles').click();
 await chooser.getByText('Reset overrides').click();
 await chooser.getByText('Save role changes').click();
 await page.locator('dialog[open]').last().getByText('Save changes',{exact:true}).click();
 await page.getByText(/Role preferences saved/).waitFor();
 assert.deepEqual(calls.at(-1).value.manual,{});
 await panel.getByText('Apply roles to Discord',{exact:true}).click();
 assert.equal(await chooser.getByText('dig',{exact:true}).count(),0);
 await chooser.getByText('Cancel').click();
 assert(!calls.some(c=>c.command==='apply'));
 await panel.getByText('Rename in Discord',{exact:true}).click();
 assert(!calls.some(c=>c.command==='rename'));
 await chooser.getByRole('button',{name:'Rename in Discord'}).click();
 await page.getByText('Discord change verified.').waitFor();
 const sent=calls.find(c=>c.command==='rename');
 assert.equal(sent.id,linked.id);assert.deepEqual(sent.value.change,{add:[],remove:[],nick:game.name});
 await panel.getByText('Clear nickname',{exact:true}).click();
 await chooser.getByText('Cancel').click();
 assert(!calls.some(c=>c.command==='clear_nick'));
 await page.locator('#hub-language').selectOption('ar');
 await page.locator('html[dir=rtl]').waitFor();
 assert(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+2));
 await page.locator('#hub-language').selectOption('en');
 await page.locator('html[lang=en]').waitFor();
 await page.goto('https://hub.test/alliance-hub.html?popup#home');
 const dialog=page.locator('dialog.fa-popup');
 await dialog.waitFor();await dialog.locator('select').selectOption('a');
 assert(await dialog.getByRole('button',{name:'Verify & link'}).isDisabled());
 await dialog.locator('input').check();
 await dialog.getByRole('button',{name:'Verify & link'}).click();
 await dialog.getByText('Player linked.').waitFor();
 assert.equal(calls.at(-1).value.player,'a');
 assert.equal(calls.at(-1).value.saveLanguage,true);
 assert.deepEqual(errors,[]);
 await page.close();
 console.log('Discord admin and approval popup passed at '+width+'px');
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

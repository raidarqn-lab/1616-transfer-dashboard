const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright'),fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true});
 const styles=['alliance-hub.css','hub-i18n.css','hub-theme.css','alliance-player-profile.css','hub-layout.css','hub-polish.css','hub-selects.css','player-record.css','hub-responsive.css'];
 try{
 for(const [width,theme] of [[320,'light'],[390,'dark'],[1440,'light']]){
  const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
  page.setDefaultTimeout(4000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
   const u=new URL(route.request().url()),file=u.pathname.slice(1);
   if(u.hostname!=='example.test')return route.abort();
   if(!file)return route.fulfill({contentType:'text/html',body:`<!doctype html><html lang="en" data-hub-theme="${theme}"><meta charset="utf-8">${styles.map(s=>'<link rel="stylesheet" href="/'+s+'">').join('')}<body class="hub-page"><select id="hub-language" hidden></select><span id="hub-language-status" hidden></span><span id="hub-language-name" hidden></span><span id="hub-language-code" hidden></span><dialog id="directory-profile" class="player-profile-dialog" open><section class="player-body"><h2>Discord</h2><div></div></section></dialog>`});
   if(![...styles,'player-discord.mjs','hub-i18n.js','hub-i18n-core.mjs','hub-dom-updates.mjs'].includes(file)&&!/^locales\/hub\/[\w-]+\.json$/.test(file))return route.abort();
   return route.fulfill({contentType:file.endsWith('css')?'text/css':file.endsWith('json')?'application/json':'text/javascript',body:fs.readFileSync(file)});
  });
  await page.goto('https://example.test/');
  await page.evaluate(async()=>{
   await import('/hub-i18n.js');
   const {showPlayerDiscord}=await import('/player-discord.mjs');
   window.calls=[];
   const profile=window.profile={username:null,usernameRevision:0,version:'v',verified:false,configured:true,requested:false,total:1,recent:[{sentAt:'2026-12-14T08:00:00Z',posted:'123456789123456789'}]};
   await showPlayerDiscord(document.querySelector('.player-body>div'),'key',async(k,data)=>{
    window.calls.push([k,data]);
    if(window.fail)throw Object.assign(Error(),{code:window.fail});
    if(data.discordAction==='username'){
     if(profile.usernameRevision!==data.usernameRevision)throw Object.assign(Error(),{code:'record_changed'});
     profile.username=data.username.replace(/^@/,'').toLowerCase()||null;
     profile.usernameRevision++;
    }else if(data.discordAction!=='read'){
     profile.requested=data.discordAction==='enable';
     profile.pending=profile.verified;
     profile.version+='1';
    }
    return {discordProfile:{...profile}};
   });
  });
  const toggle=page.getByRole('switch',{name:'Dig alerts'}),sync=page.locator('#pd-sync');
  const field=page.getByRole('textbox',{name:'Discord username'}),save=page.getByRole('button',{name:'Save username',exact:true});
  const fits=async()=>assert(await page.evaluate(()=>['.player-body','.player-discord','.pd-alerts','.pd-contact'].every(s=>{
   const e=document.querySelector(s);return e.scrollWidth<=e.clientWidth+1;
  })));
  await fits();
  assert.equal(await toggle.isChecked(),false);
  assert((await toggle.boundingBox()).height>=44);
  assert.match(await sync.innerText(),/link Discord/);
  assert.equal(await page.locator('a').getAttribute('href'),'https://discord.com/channels/1459979477693239328/1581894205918285894/123456789123456789');
  assert(await save.isDisabled());
  await field.fill('bad..name');
  await save.click();
  assert.equal(await field.getAttribute('aria-invalid'),'true');
  await field.fill('@Nova.Sage');
  assert(await toggle.isEnabled());
  await toggle.click();
  assert(await toggle.isChecked());
  assert.match(await sync.innerText(),/must verify/);
  assert.equal(await field.inputValue(),'@Nova.Sage');
  assert.deepEqual(await page.evaluate(()=>window.calls[1]),['key',{discordAction:'enable',version:'v'}]);
  await field.press('Enter');
  assert.equal(await field.inputValue(),'nova.sage');
  assert.deepEqual(await page.evaluate(()=>window.calls[2]),['key',{discordAction:'username',username:'@Nova.Sage',usernameRevision:0}]);
  assert.match(await sync.innerText(),/must verify/);
  assert.equal(await page.locator('form').getAttribute('data-record-dirty'),'false');
  await toggle.press('Space');
  assert(!await toggle.isChecked());
  await page.evaluate(()=>window.profile.verified=true);
  await toggle.click();
  assert.match(await sync.innerText(),/Syncing/);
  await page.evaluate(()=>window.profile.pending=false);
  await page.getByText('Reload',{exact:true}).click();
  assert.match(await sync.innerText(),/are on/);
  await field.fill('');
  await save.click();
  assert.equal(await field.inputValue(),'');
  assert(await toggle.isChecked());
  await field.fill('nova.sage');
  await save.click();
  await toggle.click();
  assert(!await toggle.isChecked());
  await page.evaluate(()=>window.profile.pending=false);
  await page.getByText('Reload',{exact:true}).click();
  assert.match(await sync.innerText(),/are off/);
  for(const lang of ['en','de','ar','fr','es','pt','vi','ko','zh-CN','zh-TW','en']){
   assert(await page.evaluate(l=>window.NovaHubI18n.setLanguage(l),lang));
   await fits();
   assert.equal(await page.locator('#pd-username').inputValue(),'nova.sage');
   if(process.env.PD_PREVIEW&&['en','ar'].includes(lang))await page.locator('.player-discord').screenshot({path:process.env.PD_PREVIEW+'-'+width+'-'+lang+'.png'});
  }
  await page.evaluate(()=>window.fail='record_changed');
  await toggle.click();
  assert(await toggle.isDisabled());
  assert(!await toggle.isChecked());
  assert.match(await page.locator('.pd-message').innerText(),/Reload/);
  await page.evaluate(()=>window.fail=null);
  await page.getByText('Reload',{exact:true}).click();
  assert(await toggle.isEnabled());
  await page.evaluate(()=>window.fail='access_denied');
  await toggle.click();
  assert(await field.isHidden());
  assert(await toggle.isHidden());
  assert.deepEqual(errors,[]);
  console.log(width+'px '+theme+' manual contact, verification, switch, sync, failure recovery and translations passed');
  await page.close();
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

// Run from the portal root. All records, storage, and responses are local fixtures.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const key='nvsp-invitation-template-v1';
const oldDefault=`Hi {name}! Your NvSP Player Passport is ready.\n\n{link}\nUsername: {username}\nTemporary password: {password}\n\nPlease add your squads and powers, Total Hero Power, profession, preferred language, and coupon balance. You can change your password in the Password tab and update your details anytime. Keep your login private.`;
const site='https://nova.join1616.com/';
const html=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<link rel="stylesheet" href="hub-theme.css"><link rel="stylesheet" href="alliance-hub.css"><link rel="stylesheet" href="admin-clean.css">
<body class="hub-page"><select id="hub-language"></select><span id="hub-language-code"></span>
<span id="hub-language-name"></span><span id="hub-language-status"></span><main></main>
<script type="module">
 import './hub-i18n.js';
 import {mountMemberIntakeAdmin} from './member-intake-admin.js';
 const account={playerKey:'p1',playerName:'Fern ✨'};
 const tools=mountMemberIntakeAdmin(document.querySelector('main'),async request=>{
  if(request.action==='hub-login-roster')return {accounts:[account]};
  if(request.action!=='hub-login-invite')throw Error('Unexpected action');
  return {...account,ok:true,username:request.username||'fern_1',temporaryPassword:request.password||'LeafRainDawn007'};
 });
 tools.refresh();
</script>`;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,
  args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{
  const page=await browser.newPage({serviceWorkers:'block',locale:'en-US',reducedMotion:'reduce'});
  const errors=[],at=s=>page.locator(s);
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(5000);
  await page.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.origin!=='https://hub.test')return route.abort();
   if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:html});
   const file=path.resolve('.'+url.pathname);
   if(!file.startsWith(process.cwd()+path.sep)||!fs.existsSync(file))return route.abort();
   return route.fulfill({path:file});
  });
  await page.goto('https://hub.test/');
  const edit=at('.intake-admin-heading button').first(),editor=at('.invitation-template-dialog');
  const draft=at('[data-template]'),dialog=at('.member-invitation-dialog'),message=dialog.locator('[data-message]');
  const close=async d=>{await d.locator('[data-close]').click();await d.waitFor({state:'hidden'});};
  const create=async manual=>{
   await at('.member-intake-admin tbody button').click();
   if(manual){
    await dialog.locator('[name=username]').fill('u'.repeat(32));
    await dialog.locator('[name=passwordMode]').selectOption('manual');
    for(const name of ['password','confirmation'])await dialog.locator('[name='+name+']').fill(manual);
   }
   await dialog.locator('[data-generate]').click();
   await message.waitFor();
   const text=await message.inputValue();
   assert.ok(text.length<=500&&await dialog.locator('[data-copy]').isEnabled());
   assert.ok(text.includes(site)&&text.includes(manual||'LeafRainDawn007'));
   assert.ok(text.includes(manual?'u'.repeat(32):'fern_1'));
   assert.ok(text.includes('Fern ✨'));
   assert.doesNotMatch(text,/Password tab|\{(link|username|password|name)\}/);
   await close(dialog);
   await page.waitForFunction(()=>!document.querySelector('[data-message]').value);
   return text;
  };
  await page.evaluate(([k,v])=>localStorage.setItem(k,v),[key,oldDefault]);
  await page.reload();
  await edit.click();
  const original=await draft.inputValue();
  assert.match(original,/Player Details.*More[\s\S]+Total Hero Power[\s\S]+Main Account & Alts.*Update My Passport[\s\S]+Account Details.*[Ss]ign in again/);
  assert.ok((await editor.locator('[data-preview]').textContent()).includes(site));
  await close(editor);
  const english=await create();
  assert.equal(english,original.replace('{name}','Fern ✨').replace('{link}',site).replace('{username}','fern_1').replace('{password}','LeafRainDawn007'));
  const languages=await at('#hub-language option').evaluateAll(opts=>opts.map(o=>o.value));
  for(const lang of languages){
   await page.setViewportSize({width:lang==='en'?1280:390,height:850});
   await page.evaluate(lang=>document.documentElement.dataset.hubTheme=['ar','es','ko','de'].includes(lang)?'dark':'light',lang);
   assert.ok(await page.evaluate(lang=>window.NovaHubI18n.setLanguage(lang),lang));
   const text=await create();
   if(lang!=='en')assert.notEqual(text,english);
   const long=await create('test'.repeat(32));
   if(lang==='en')assert.match(long,/Player Details[\s\S]+Update My Passport[\s\S]+Account Details/);
  }
  await page.evaluate(()=>window.NovaHubI18n.setLanguage('en'));
  const custom='Welcome {name}! {link} / {username} / {password}';
  await edit.click();await draft.fill(custom);await editor.locator('[data-save]').click();await close(editor);
  await page.reload();
  assert.equal(await create(),'Welcome Fern ✨! '+site+' / fern_1 / LeafRainDawn007');
  await edit.click();await editor.locator('[data-default]').click();
  assert.equal(await draft.inputValue(),original);
  await editor.locator('[data-save]').click();await close(editor);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),null);
  assert.equal(await create(),english);
  assert.deepEqual(errors,[]);
  console.log('PASS member invitations, '+languages.length+' languages, manual and generated passwords, custom and restored messages');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

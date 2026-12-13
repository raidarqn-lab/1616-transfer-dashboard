// Run from the repository root with Playwright and Chrome available.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
 const page=await browser.newPage({viewport:{width:390,height:844}});
 page.setDefaultTimeout(10000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.hostname!=='test.local')return r.abort();
  if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:'<link rel="stylesheet" href="./vs-screenshot-import.css"><body></body>'});
  const file=path.resolve('.'+u.pathname);
  return file.startsWith(process.cwd()+'/')&&fs.existsSync(file)?r.fulfill({path:file}):r.abort();
 });
 await page.goto('https://test.local/');
 const results=await page.evaluate(async()=>{
 const {openVsUpload}=await import('./vs-screenshot-import.mjs');
 const canvas=document.createElement('canvas');canvas.width=360;canvas.height=800;
 const ctx=canvas.getContext('2d');
 const result=[];
 for(const variant of ['vs','donations','mixed']){
  const metric=variant==='mixed'?'vs':variant;
  const stream=canvas.captureStream(15);
  const chunks=[],mimeType=metric==='vs'?'video/mp4':'video/webm';
  const rec=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:2000000});
  rec.ondataavailable=e=>chunks.push(e.data);
  const done=new Promise(resolve=>rec.onstop=resolve);
  rec.start();
  for(let i=0;i<26;i++){
   ctx.fillStyle='#213342';ctx.fillRect(0,0,360,800);
   for(let row=0;row<7;row++){
    const n=1+Math.floor(i/9)*6+row;
    ctx.fillStyle=metric==='vs'&&!(variant==='mixed'&&i>=9&&i<18)?'#c8d2e6':'#f5eed0';ctx.fillRect(0,170+row*64,360,57);
    ctx.fillStyle='#141414';ctx.font='bold 20px sans-serif';ctx.fillText(n+'  Player '+n,22,205+row*64);
    ctx.fillText(String(50000-n*90),250,205+row*64);
   }
   await new Promise(r=>setTimeout(r,90));
  }
  rec.stop();await done;stream.getTracks().forEach(t=>t.stop());
  const file=new File(chunks,'scores.'+mimeType.slice(6),{type:mimeType});
  const requests=[],uploads=[];
  const dialog=openVsUpload({metric,week:'2026-12-07',call:async x=>{requests.push(x.action);return {id:'fake'}},upload:async(id,i,f)=>uploads.push([f.name,f.type]),onReady:async()=>{}});
  const dt=new DataTransfer();dt.items.add(file);
  const input=dialog.querySelector('input[type=file]');input.files=dt.files;input.dispatchEvent(new Event('change'));
  for(let i=0;i<350&&!dialog.querySelector('progress').hidden;i++)await new Promise(r=>setTimeout(r,60));
  const status=dialog.querySelector('[role=status]').textContent;
  const count=dialog.querySelectorAll('figure').length;
  const width=dialog.scrollWidth-dialog.clientWidth;
  const pre=requests.length,warning=!dialog.querySelector('[role=alert]').hidden;
  if(count)dialog.querySelector('[type=submit]').click();
  await new Promise(r=>setTimeout(r,60));
  result.push({variant,warning,metric,status,count,width,pre,requests,uploads});dialog.close();
 }
 return result;
 });
 assert.deepEqual(errors,[]);console.log(JSON.stringify(results));
 for(const r of results){assert.equal(r.count,3);if(r.variant!=='vs')assert.ok(r.warning);assert.equal(r.pre,0);assert.equal(r.uploads.length,r.count);assert.ok(r.uploads.every(([,type])=>type==='image/jpeg'));assert.equal(r.width,0)}
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1})

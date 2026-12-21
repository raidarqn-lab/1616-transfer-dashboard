// Exercise the real Frontier Desk. Every request is served locally or blocked.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const applicant=(id,name,group,extra={})=>{
 const server='1592',alliance='DUST',applicationId='APP-EXAMPLE-'+id;
 return {id,name,server,alliance,applicationId,group,receivedAt:'2026-12-10T16:00:00Z',createdAt:'2026-12-10T16:00:00Z',updatedAt:'2026-12-10T16:00:00Z',power:159,profession:100,
  kills:4357509,status:'Pending',seat:'Unknown',confirmedSeat:'',history:[],_rev:1,
  rawApplication:{applicationId,username:name,currentServer:server,alliance,transferGroupName:group,
   transferWithGroup:group?'yes':'no',groupMembers:[],...extra}};
};
const match='991334779887',discord='@sunset.rider';
const lead=applicant(15,'Juniper','Night Train',{expectedAdditionalPlayers:'5',groupMembers:[
 {name:'Red Moon',server:'1592',alliance:'DUST',directoryMatch:match},
 {name:'Aster',server:'1593',alliance:''},
 {name:'High Noon',server:'1592',alliance:''}
]});
const named=applicant(16,'Sunset Rider','Dust Devils',{directoryMatch:match,discordHandle:discord});
const other=applicant(17,'Aster','Night Train');
const manual=applicant(18,'High Noon','');
const contacts=[{id:19,name:'Red Moon',sourceUid:match},{id:20,name:'Sunset Rider',sourceUid:'991334779888'}]
 .map(p=>({...p,server:'1592',alliance:'DUST',general:true,history:[],_rev:1}));
const output=process.env.APPLICATION_PREVIEW;
async function exercise(browser,width,role){
 const phone=width<600;
 const page=await browser.newPage({serviceWorkers:'block',viewport:{width,height:phone?844:960},hasTouch:phone,isMobile:phone,reducedMotion:phone?'reduce':'no-preference'});
 page.setDefaultTimeout(4500);
 const photo=async key=>{
  if(!output)return;
  // Let the mobile browser's tap highlight settle before capturing the dialog.
  if(phone)await page.waitForTimeout(220);
  await page.screenshot({path:path.join(output,'desk-'+role+'-'+width+'-'+key+'.png')});
 };
 const open=async target=>phone?target.tap():target.click();
 const errors=[],calls=[];
 const user={id:'fixture@example.test',email:'fixture@example.test',name:'Willow',role};
 let revision=1;
 const revisedLead={...lead,group:'',rawApplication:{...lead.rawApplication,transferGroupName:'',groupMembers:[lead.rawApplication.groupMembers[2]]}};
 const snapshot=()=>({identity:user,members:[user],revision,players:[revision===3?revisedLead:lead,other,manual,...(revision>1?[named]:[])],
  role,memberRev:1,preferences:{},pings:[],shared:{},questions:[],resetRequests:[],contactsDeferred:true});
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(role=>{
  localStorage.setItem('nova-portal-language',role==='support'?'de':'en');
  sessionStorage.setItem('nova-portal-password-session-v1',JSON.stringify({token:'a'.repeat(64),expiresAt:'2099-01-01',user:{uid:'fixture',leaderEmail:'fixture@example.test',role:'r4'}}));
 },role);
 await page.route('**/*',route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.hostname==='portal.test'){
   const file=path.resolve('.'+url.pathname);
   return file.startsWith(process.cwd()+path.sep)&&fs.existsSync(file)?route.fulfill({path:file}):route.abort();
  }
  if(!url.hostname.endsWith('.supabase.co'))return route.abort();
  if(request.method()==='OPTIONS')return route.fulfill({headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST'}});
  if(request.method()!=='POST')return route.abort();
  const body=request.postDataJSON();
  const json=data=>route.fulfill({json:data,headers:{'Access-Control-Allow-Origin':'*'}});
  const ok=data=>json({ok:true,data});
  if(url.pathname.endsWith('/player-photos'))return json({photos:[]});
  calls.push(body.action);
  if(['hub-messenger-list','hub-report-list'].includes(body.action))return json({accounts:[]});
  if(body.action==='live.load')return ok(snapshot());
  if(body.action==='live.contacts')return ok({players:contacts,role,revision:snapshot().revision,next:null});
  if(body.action==='applicants.toolkit.check')return ok({checked:0});
  if(body.action==='live.save'&&body.changes.every(c=>c.kind==='members'))return ok({events:body.changes,revision:snapshot().revision});
  errors.push('Unexpected request '+body.action);
  return route.abort();
 });
 try{
  await page.goto('https://portal.test/live.html');
  await page.locator('body.live-ready').waitFor();
  await open(page.locator('[data-view="board"]:visible').first());
  const row=id=>page.locator('[data-list] [data-view-player="'+id+'"]:visible').first();
  const flag=id=>row(id).locator('.group-review-flag');
  const profile=page.locator('.profile-popup'),close=profile.locator('.profile-close');
  const review=page.locator('[data-review-link="16"]:visible').first();
  const group=page.locator('[data-application-group="15"]:visible').first();
  const source=profile.locator('[data-group-source]');
  const handle=profile.locator('[data-application-discord]');
  const inside=async loc=>loc.evaluate(el=>{
   const r=el.getBoundingClientRect();
   return r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1&&el.scrollWidth<=el.clientWidth+1;
  });
  const expectProfile=async name=>{
   await profile.waitFor();
   assert.equal(await profile.locator('[data-name]').innerText(),name);
   assert.doesNotMatch(await profile.locator('[data-live-submission]').allTextContents().then(parts=>parts.join(' ')),/directoryMatch|99133477988/);
  };
  await row(15).waitFor();
  assert.equal(await row(16).count(),0);
  assert.equal(await flag(17).count(),0,'same group, wrong server');
  assert.equal(await flag(18).count(),1,'manual name with a matching server');
  revision=2;
  await open(page.locator('[data-live-refresh]'));
  await row(16).waitFor();
  assert.equal(await flag(16).count(),1,'new application, same directory contact, renamed, different groups');
  assert.equal(await flag(15).count(),0);
  assert.equal(await flag(17).count(),0);
  assert.equal(await flag(18).count(),1);
  assert.doesNotMatch(await page.locator('[data-list]').innerText(),/99133477988|sunset\.rider|directoryMatch/);
  if(role==='support')assert.match(await flag(16).innerText(),/Gruppe/);
  await row(16).evaluate(el=>el.scrollIntoView({block:'center',inline:'nearest'}));
  assert(await inside(flag(16)),'flag fits');
  await photo('list');
  assert(await flag(16).evaluate(el=>el.clientHeight<=parseFloat(getComputedStyle(el).lineHeight)*2+1),'flag label fits two lines');
  assert(await row(16).locator('.roster-primary-name').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'ordinary name remains readable');
  if(phone)await open(flag(16));else await row(16).press('Enter');
  await expectProfile('Sunset Rider');
  assert((await handle.innerText()).includes(discord));
  assert((await source.innerText()).includes('Juniper'));
  assert(await inside(handle)&&await inside(source),'contact and related profile link fit');
  await photo('profile');
  if(!phone){
   // Navigation must not silently discard changes to the open record.
   const draft=profile.locator('[data-binder-input="name"]');
   await draft.fill('Unfinished name edit');
   if(await source.isEnabled())await open(source);
   assert.equal(await draft.inputValue(),'Unfinished name edit');
   await draft.fill('Sunset Rider');
  }
  if(phone)await open(source);else await source.press('Enter');
  await expectProfile('Juniper');
  assert.equal(await profile.locator('[data-application-discord]:visible').count(),0,'old handle removed');
  await open(close);
  const partial=role==='support'?'3 / 5 genannt':'3 / 5 named';
  assert((await group.innerText()).includes(partial));
  await open(group);
  const dialog=page.locator('.application-group-dialog');
  await dialog.waitFor();
  assert((await dialog.innerText()).includes(partial));
  assert.equal(await dialog.locator('tbody tr').count(),3,'only three of five group members named');
  assert.equal(await dialog.locator('[data-group-player="17"]').count(),0);
  assert.doesNotMatch(await dialog.innerText(),/99133477988|sunset\.rider|directoryMatch/);
  await photo('group');
  await open(dialog.locator('[data-group-player="16"]'));
  await expectProfile('Sunset Rider');
  assert((await handle.innerText()).includes(discord));
  await open(close);
  assert(!calls.includes('live.contacts'),'flags work before the full directory loads');
  const search=page.locator('.tools input:visible').first();
  await search.fill('Sunset Rider');
  await row(15).waitFor({state:'hidden'});
  assert.equal(await flag(16).count(),1,'filtering the source row out does not lose the flag');
  if(role==='support'){
   assert((await review.count())===0||await review.isDisabled());
  }else{
   await open(review);
   const target=page.locator('[data-match-target]');
   await target.waitFor();
   assert.equal(calls.filter(x=>x==='live.contacts').length,1);
   assert.equal(await target.inputValue(),'','no automatic linking');
   assert.equal(await target.locator('option').nth(1).getAttribute('value'),'19','directory suggestion outranks a different contact with the same name');
   await target.selectOption('19');
   assert((await page.locator('[data-match-context]').innerText()).includes('Red Moon'));
   assert(!(await page.locator('[data-match-identity]').isChecked()));
   const summary=page.locator('.application-match-dialog .application-context');
   assert.match(await summary.innerText(),/Juniper/);
   assert.match(await summary.innerText(),/@sunset\.rider/);
   assert.doesNotMatch(await summary.innerText(),/99133477988|directoryMatch/);
   await photo('review');
   const approve=page.locator('[data-match-approve]');
   if(await approve.isEnabled()){
    await open(approve);
    assert.match(await page.locator('[data-match-error]').innerText(),/identity/i);
    assert(!calls.includes('applications.link'),'identity confirmation required');
   }
   await target.press('Escape');
   await target.waitFor({state:'detached'});
   assert(await review.evaluate(el=>el===document.activeElement));
  }
  await search.fill('');
  await row(15).waitFor();
  await open(group);
  await dialog.waitFor();
  assert.equal(await dialog.locator('[data-group-player="16"]').count(),1);
  assert.equal(await dialog.locator('[data-group-player="19"]').count(),0,'a loaded contact must not displace the actual application');
  await open(dialog.locator('[data-close-group]'));
  await open(page.locator('[data-view="overview"]:visible').first());
  await open(page.locator('[data-view="board"]:visible').first());
  await open(row(17));
  await expectProfile('Aster');
  assert.equal(await profile.locator('.application-context:visible').count(),0);
  await open(close);
  revision=3;
  await open(page.locator('[data-live-refresh]'));
  await flag(16).waitFor({state:'detached'});
  await row(16).waitFor();
  assert.equal(await flag(18).count(),1,'editing a group removes only the affected flag');
  assert.match(await group.innerText(),/1 \/ 5/);
  assert((await group.innerText()).includes(role==='support'?'Gruppenmitglieder':'Group members'));
  await open(group);
  await dialog.waitFor();
  assert.equal(await dialog.locator('header p').innerText(),'Juniper');
  assert.equal(await dialog.locator('tbody tr').count(),1);
  assert.equal(await dialog.locator('[data-group-player="18"]').count(),1);
  await open(dialog.locator('[data-close-group]'));
  assert.deepEqual(errors,[]);
  console.log('PASS recruiter review',width,role);
 }catch(error){
  await photo('failed');
  console.log(await page.locator('body').innerText().then(s=>s.slice(0,400)),calls,errors);
  throw error;
 }finally{await page.close();}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,
  args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{
  await exercise(browser,320,'admin');
  await exercise(browser,1440,'lead');
  await exercise(browser,390,'lead');
  await exercise(browser,390,'support');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

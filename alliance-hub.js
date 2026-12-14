import {createReadCache} from './hub-read-cache.mjs?v=1';
import {hubNavigation,seasonViews,setupSidebar} from './hub-navigation.mjs?v=1';
import {createFeatureLoader,loadSectionStyles,createPageHints,featureFor,createFirstRead,canPrepare} from './hub-feature-loader.mjs?v=5';
import {startHubClocks} from './hub-clocks.mjs?v=2';
import {configureAbsences} from './member-absences.mjs?v=self-absence-2';
import {installAbsenceFlags} from './member-absence-flags.mjs?v=server-utc2-1';
import {setupR4Announcements} from './r4-announcements.mjs?v=entry-1';
import {allianceKey,allianceTag} from './alliance-names.mjs?v=1';
import {createWebsiteProfile} from './website-profile.js?v=leader-avatar-1';
import './site-tutorial.js?v=zh-1';
import {setupMemberHandoff} from './member-handoff.js?v=20261207-domain';
import {setupLeaderInvitations} from './leader-invitations.js?v=portal-theme-1';
import {setupManualAccounts} from './manual-accounts-ui.js?v=loading-1';
import {setupEventSchedule,renderEventSchedule,openEventEditor,eventSaved,eventRecurrencePayload} from './event-schedule.js?v=hub-search-1';
import {user} from './live-session.js?v=shared-1';
import {bountyConnection as config} from './nova-bounty-config.js';

const $=id=>document.getElementById(id);
const lazyFeatures=new Map(),sources=new Map();
const preparePage=createPageHints(document,sources,{
 connection:navigator.connection,resolve:source=>import.meta.resolve?.(source)??source
});
function registerFeature(view,exportName,source){
 sources.set(view,source);
 const button=document.querySelector('[data-hub-view="'+view+'"]');
 const placeholder=document.createElement('section');placeholder.className='hub-section';placeholder.dataset.section=view;placeholder.hidden=true;
 const message=document.createElement('p');message.setAttribute('role','status');message.textContent='Opening this section…';placeholder.append(message);document.querySelector('main>footer').before(placeholder);
 lazyFeatures.set(view,createFeatureLoader(async()=>{
  const [module]=await Promise.all([import(source),loadSectionStyles(document,view)]);return module;
 },module=>{
  module[exportName]({call:hubCall,access,onTabChange:tab=>sidebar.tabChanged(view,tab),openArea:(view,options)=>show(view,options),
   // Overlap the records module and styles with the planner's member lookup.
   preparePlayer:()=>existingFeatures.get('records')().catch(()=>{}),
   openPlayer:async member=>{
    const request=viewRequest;
    if(await ensureExisting('records',view)&&request===viewRequest)
     window.dispatchEvent(new CustomEvent('nova-storm-player-open',{detail:member}));
   }});
  document.querySelectorAll('[data-hub-view="'+view+'"]').forEach(node=>{if(node!==button)node.remove();});
  const actual=[...document.querySelectorAll('[data-section="'+view+'"]')].find(node=>node!==placeholder);
  if(!actual)throw Error('This section could not be opened.');
  sections.splice(sections.indexOf(placeholder),1,actual);placeholder.replaceWith(actual);actual.hidden=location.hash!=='#'+view&&!(view==='pvp'&&location.hash.startsWith('#pvp/view/'));
 }));
}
registerFeature('shop','setupShopCalendar','./shop-calendar.js?v=portal-theme-1');
registerFeature('pvp','setupPvpEvents','./pvp-events-beta.mjs?v=accordion-1');
registerFeature('hive','setupHive','./hive-planner.mjs?v=1');
registerFeature('season','setupSeasonEvents','./season-events.js?v=season-badges-1');
registerFeature('guidelines','setupAllianceGuidelines','./alliance-guidelines.js?v=zh-1');
registerFeature('contributions','setupSeasonContributions','./season-contributions.js?v=season-tabs-20261206');
registerFeature('review','setupSeasonReview','./season-review.js?v=season-badges-1');
registerFeature('responsibilities','setupResponsibilities','./r4-responsibilities.mjs?v=portal-i18n-1');
const loadAnnouncements=setupR4Announcements({call:hubCall});
// Keep each feature's shell and navigation available without downloading its tools.
const existingFeatures=new Map();
function deferSection(view,source,initialize){
 sources.set(view,source);
 existingFeatures.set(view,createFeatureLoader(async()=>{
  const [module]=await Promise.all([import(source),loadSectionStyles(document,view)]);return module;
 },initialize));
}
const waitlist=createFirstRead(()=>hubCall({action:'hub-content-list',kind:'recruitment-waitlist',alliance:'NvSP'}));
deferSection('recruitment','./recruitment-waitlist.mjs?v=privacy-1',module=>module.setupRecruitmentWaitlist({call:hubCall,firstRead:waitlist.take}));
deferSection('winwin','./win-win.js?v=hub-search-1',module=>module.setupWinWin({call:hubCall}));
deferSection('trains','./train-dashboard.js?v=hub-search-1',module=>module.setupTrains({call:hubCall,onTabChange:tab=>sidebar.tabChanged('trains',tab)}));
deferSection('avr','./avr-policy.mjs?v=4',module=>module.setupAvrPolicy({call:hubCall,back:()=>show('rankings')}));
window.addEventListener('nova-avr-guide-request',()=>show('avr'));
deferSection('rankings','./leadership-rankings.mjs?v=4',module=>module.setupRankings({call:hubCall,
 openPlayer:async member=>{const request=viewRequest;if(await ensureExisting('records','rankings')&&request===viewRequest)window.dispatchEvent(new CustomEvent('nova-rankings-player-open',{detail:{member}}));}
}));
deferSection('penalties','./leadership-penalties.mjs?v=3',module=>module.setupLeadershipPenalties({call:hubCall,
 openPlayer:async member=>{const request=viewRequest;if(await ensureExisting('records','penalties')&&request===viewRequest)window.dispatchEvent(new CustomEvent('nova-penalties-player-open',{detail:{member}}));}
}));
deferSection('meteorite','./meteorite.mjs?v=1',module=>module.setupMeteorite({call:hubCall,
 openPlayer:async member=>{const request=viewRequest;if(await ensureExisting('records','meteorite')&&request===viewRequest)window.dispatchEvent(new CustomEvent('nova-meteorite-player-open',{detail:{member}}));}
}));
deferSection('stars','./alliance-stars.mjs?v=1',module=>module.setupStars({call:hubCall,
 openPlayer:async member=>{const request=viewRequest;if(await ensureExisting('records','stars')&&request===viewRequest)window.dispatchEvent(new CustomEvent('nova-stars-player-open',{detail:{member}}));}
}));
deferSection('coupons','./coupons-dashboard.mjs?v=quick-open-1',module=>module.setupCoupons({call:hubCall,
 fetchPassport:async(...args)=>(await import('./player-squads.js?v=portal-theme-1')).fetchRosterPassport(...args),
 openPlayer:async member=>{const request=viewRequest;if(await ensureExisting('records','coupons')&&request===viewRequest)window.dispatchEvent(new CustomEvent('nova-coupon-player-open',{detail:{member}}));}
}));
deferSection('records','./nova-bounty-review.js?v=zh-1',()=>{});
async function ensureExisting(feature,view=feature,destination=view){
 if(existingFeatures.get(feature).ready())return true;
 const root=document.querySelector('[data-section="'+view+'"]');
 let feedback=root.querySelector(':scope > [data-section-loading]');
 if(!feedback){feedback=document.createElement('div');feedback.dataset.sectionLoading='';feedback.setAttribute('role','status');root.prepend(feedback);}
 feedback.hidden=root.hasAttribute('data-list-pending');feedback.textContent='Opening this section…';root.setAttribute('aria-busy','true');
 try{await existingFeatures.get(feature)();feedback.remove();return true;}
 catch(error){if(root.hasAttribute('data-list-pending')){
   root.removeAttribute('data-list-pending');
   if(feature==='records')$('directory-status').textContent='';
   if(feature==='recruitment')$('recruitment-waitlist').textContent='';
  }
  feedback.hidden=false;if(!feedback.isConnected)root.prepend(feedback);feedback.textContent='Could not open this section. '+error.message;const retry=document.createElement('button');retry.type='button';retry.textContent='Try Again';retry.onclick=()=>show(destination);feedback.append(retry);return false;}
 finally{root.removeAttribute('aria-busy');}
}
startHubClocks();
const sections=[...document.querySelectorAll('.hub-section')];
const privateLinks=document.querySelectorAll('[data-hub-view="stars"],[data-hub-view="penalties"],[data-hub-view="rankings"],[data-hub-view="avr"]');
for(const link of privateLinks)link.hidden=true;
const sidebar=setupSidebar($('hub-sidebar'),(view,options)=>show(view,{...options,fromSidebar:true}),()=>{
 if(!document.body.classList.contains('hub-collapsed'))return false;
 $('hub-collapse').click();
 return true;
},view=>{
 const feature=featureFor(view);
 if(!(existingFeatures.get(feature)||lazyFeatures.get(feature))?.ready())preparePage(view);
},group=>{
 // Only explicit menu expansion starts authenticated list reads.
 if(!access||!canPrepare(navigator.connection))return;
 if(group==='performance'){
  if(existingFeatures.get('records').ready())window.dispatchEvent(new Event('nova-vs-prepare'));
  else void import('./hub-directory-data.mjs?v=1').then(({prepareDuelHeader,startDirectoryRead})=>{
   prepareDuelHeader(hubCall);
   return startDirectoryRead(hubCall,'vs',user);
  }).catch(()=>{});
  return;
 }
 if(group!=='players')return;
 if(!existingFeatures.get('recruitment').ready())waitlist.prepare();
 void import('./hub-roster-data.mjs?v=batch-1').then(({loadCurrentRoster})=>loadCurrentRoster(hubCall)).catch(()=>{});
});
let access=null,staff=[],selectedEmail='',content=[];

async function hubCall(body){
 if(!user)throw Error('Sign in to the Portal first.');
 const response=await fetch((body.action?.startsWith('hub-login-')||body.action==='hub-squad-history'||body.action?.startsWith('hub-win-win-'))?config.endpoint.replace('/nova-bounty','/nova-auth'):config.endpoint,{method:'POST',headers:{'Content-Type':'application/json',apikey:config.anonKey,'X-Portal-Token':await user.getIdToken()},body:JSON.stringify(body),signal:AbortSignal.timeout(30000)});
 const data=await response.json();if(!response.ok){const error=Error(data.error||'Unable to complete the Alliance Hub request.');error.confirmed=response.status>=400&&response.status<500&&typeof data.error==='string';throw error;}return data;
}
function setStatus(message,error=false){const node=$('hub-admin-status');node.textContent=message;node.classList.toggle('error',error);document.querySelectorAll('.admin-dialog-status').forEach(n=>{n.textContent=message;n.classList.toggle('error',error);});}
function signInUrl(){return './sign-in.html?returnTo='+encodeURIComponent(location.pathname+location.search+location.hash);}
function showSignIn(){const box=$('hub-access-status');box.className='hub-sign-in';box.innerHTML='<h1>Welcome to the Alliance Hub</h1><p>Sign in with your leadership username and password, or Google account.</p><a class="hub-sign-in-button">Sign in to Alliance Hub →</a><small>You’ll return to this page after signing in.</small>';box.querySelector('a').href=signInUrl();$('hub-identity').textContent='Not signed in';$('hub-role-name').textContent='Sign-in required';$('hub-sidebar').querySelector('nav').hidden=true;}
let viewRequest=0,activeView='';
const positions=new Map();
function restorePosition(view,request){
 const target=positions.get(view)||0;
 // Never pull someone back after they start scrolling while a list is arriving.
 const controller=new AbortController();
 const stop=()=>{observer.disconnect();controller.abort();};
 const observer=new ResizeObserver(()=>{
  if(viewRequest!==request||window.scrollY>=target-1)return stop();
  window.scrollTo({top:target,behavior:'instant'});
 });
 window.scrollTo({top:target,behavior:'instant'});
 if(!target||window.scrollY>=target-1)return;
 observer.observe(document.querySelector('.workspace>main'));
 for(const type of ['wheel','touchstart','keydown','pointerdown'])window.addEventListener(type,stop,{once:true,passive:true,signal:controller.signal});
 setTimeout(stop,3000);
}
window.addEventListener('nova-pvp-open',({detail})=>show('pvp',{pvpTarget:detail}));
// Local browser timing only. Use fixed route names, never search terms or records.
function measureList(view,request){
 const target=['roster','vs','donations','records'].includes(view)?$('directory-results'):view==='recruitment'?$('recruitment-waitlist'):null;
 if(!target||!performance.measure)return;
 const start=performance.now(),name='hub:list:'+view;
 const finish=()=>{
  if(request!==viewRequest)return stop();
  if(target.closest('[data-list-pending]')||target.getAttribute('aria-busy')==='true'||!target.childElementCount)return;
  stop();
  performance.clearMeasures(name);
  const elapsed=performance.now()-start;
  performance.measure(name,{start});
  if(elapsed>1500)console.warn(name,Math.round(elapsed)+'ms');
 };
 const observer=new MutationObserver(finish);
 let frame;
 const stop=()=>{observer.disconnect();clearTimeout(limit);cancelAnimationFrame(frame);};
 const limit=setTimeout(stop,30000);
 observer.observe(target.closest('[data-section]'),{subtree:true,childList:true,attributes:true,attributeFilter:['aria-busy','data-list-pending']});
 frame=requestAnimationFrame(finish);
}
async function show(view,options={}){
 const request=++viewRequest;
 const shared=/^pvp\/view\/[a-zA-Z0-9_-]{1,100}$/.test(view)?view:'';
 if(shared||view==='storm'||view==='battles')view='pvp';
 if(view==='season-data')view=seasonViews[0];
 if(view==='bounties'||view==='score-review')view='vs';
 if(!user){location.href=signInUrl();return;}
 if(view==='admin'&&!access?.accountsManage){if(!user)location.href='./sign-in.html';return;}
 measureList(view,request);
 const changed=activeView!==view;
 if(activeView&&changed)positions.set(activeView,window.scrollY);
 if(changed&&activeView==='avr')window.dispatchEvent(new Event('nova-avr-close'));
 if(changed&&activeView==='rankings')window.dispatchEvent(new Event('nova-rankings-close'));
 if(changed&&activeView==='penalties')window.dispatchEvent(new Event('nova-penalties-close'));
 activeView=view;
 sections.forEach(section=>section.hidden=section.dataset.section!==(['roster','vs','donations'].includes(view)?'records':view));
 sidebar.select(view,options.tab);
 if(options.tab&&view==='admin')$('admin-tab-'+options.tab)?.click();
 if(options.fromSidebar&&matchMedia('(max-width:620px)').matches&&!document.body.classList.contains('hub-panel-hidden')){
  setPanel(false);
 }
 if(changed&&options.fromSidebar&&!options.guide)restorePosition(view,request);
 history.replaceState(null,'','#'+(shared||view));document.title=`Alliance Hub · ${hubNavigation[view]?.[0]||view[0].toUpperCase()+view.slice(1)}`;
 const feature=featureFor(view);
 const loader=existingFeatures.get(feature)||lazyFeatures.get(feature);
 const cold=loader&&!loader.ready();
 // Keep the real heading in place through both the module and data requests.
 const directory=$('directory-title').closest('[data-section]');
 if(view==='roster'&&!$('directory-results').querySelector('.member-list-table')){
  directory.dataset.listPending='roster';
  $('directory-title').textContent=hubNavigation.roster[0];
  $('directory-title').closest('.directory-panel').classList.add('roster-members-panel');
  $('directory-status').textContent='Loading player records…';
 }else if(view==='vs'&&!$('directory-results').querySelector('.vs-matchup')){
  directory.dataset.listPending='vs';
  $('directory-title').textContent=hubNavigation.vs[0];
  $('directory-status').textContent='Loading player records…';
 }else directory.removeAttribute('data-list-pending');
 if(view==='recruitment'&&cold){
  const waitlistRoot=$('recruitment-waitlist');
  waitlistRoot.closest('[data-section]').dataset.listPending='recruitment';
  waitlistRoot.setAttribute('role','status');
  waitlistRoot.textContent='Loading the NvSP waitlist…';
 }
 // Fetch after navigation. Features reuse the pending read and own retries.
 if(cold&&view==='recruitment')waitlist.prepare();
 if(cold&&['coupons','roster','winwin','hive'].includes(view)){
  void import('./hub-roster-data.mjs?v=batch-1').then(({loadCurrentRoster})=>{
   if(request===viewRequest)return loadCurrentRoster(hubCall);
  }).catch(()=>{});
 }
 if(cold&&lazyFeatures.has(view)){
  try{await lazyFeatures.get(view)();if(request!==viewRequest)return;}
  catch(error){if(request!==viewRequest)return;const root=sections.find(section=>section.dataset.section===view);root.replaceChildren();const message=document.createElement('p');message.setAttribute('role','status');message.textContent='Could not open this section. '+error.message;const retry=document.createElement('button');retry.type='button';retry.textContent='Try Again';retry.onclick=()=>show(view,options);root.append(message,retry);return;}
 }

 if(view==='pvp'&&(options.pvpTarget||options.tab))window.dispatchEvent(new CustomEvent('nova-pvp-target',{detail:options.pvpTarget||{tab:options.tab}}));
 if(cold&&['records','vs','donations'].includes(view)){
  void import('./hub-directory-data.mjs?v=1').then(({prepareDuelHeader,startDirectoryRead})=>{
   if(request!==viewRequest)return;
   if(view==='vs')prepareDuelHeader(hubCall);
   return startDirectoryRead(hubCall,view,user);
  }).catch(()=>{}); // The normal page request handles errors and retries.
 }
 const pairs=cold&&view==='winwin'?hubCall({action:'hub-win-win-list'}):null;
 pairs?.catch(()=>{}); // Navigation can be superseded before the listener takes ownership.
 if(cold&&existingFeatures.has(feature)){
  if(!await ensureExisting(feature,view==='admin'?view:feature,view)||request!==viewRequest)return;
 }
 if(['records','roster','vs','donations'].includes(view))window.dispatchEvent(new CustomEvent('nova-records-open',{detail:{roster:view!=='records',duel:view==='vs',donations:view==='donations'}}));
 if(view==='home')return loadAnnouncements();
 if(view==='responsibilities')window.dispatchEvent(new Event('nova-responsibilities-open'));
 if(view==='recruitment')window.dispatchEvent(new Event('nova-recruitment-open'));
 if(view==='guidelines')window.dispatchEvent(new Event('nova-guidelines-open'));
 if(view==='season')window.dispatchEvent(new Event('nova-season-open'));
 if(view==='contributions')window.dispatchEvent(new Event('nova-contributions-open'));
 if(view==='review')window.dispatchEvent(new Event('nova-review-open'));
 if(view==='winwin')window.dispatchEvent(new CustomEvent('nova-winwin-open',{detail:{pairs}}));
 if(view==='avr')window.dispatchEvent(new Event('nova-avr-open'));
 if(view==='rankings')window.dispatchEvent(new Event('nova-rankings-open'));
 if(view==='penalties')window.dispatchEvent(new Event('nova-penalties-open'));
 if(view==='stars')window.dispatchEvent(new Event('nova-stars-open'));
 if(view==='meteorite')window.dispatchEvent(new Event('nova-meteorite-open'));
 if(view==='coupons')window.dispatchEvent(new Event('nova-coupons-open'));
 if(view==='trains'){
  const detail={tab:options.tab,guide:options.guide};
  window.dispatchEvent(new CustomEvent('nova-trains-open',{detail}));
  return detail.ready;
 }
 if(view==='shop')window.dispatchEvent(new Event('nova-shop-open'));
 if(view==='admin'){loadStaff();window.dispatchEvent(new Event('nova-initiatives-open'));}
 const reports=$('siege-results');
 reports.replaceChildren();
 if(view==='events'){
  void Promise.all([import('./zombie-siege.mjs?v=1'),loadSectionStyles(document,'events')]).then(([module])=>{
   if(request!==viewRequest)return;
   module.mountSiege(reports,hubCall,async member=>{
    if(await ensureExisting('records','events')&&request===viewRequest)
     window.dispatchEvent(new CustomEvent('nova-rankings-player-open',{detail:{member}}));
   });
  }).catch(()=>{if(request===viewRequest)reports.textContent='Could not load the report.';});
 }
 if(view==='events'||view==='announcements'){
  await loadContent(false);
  if(options.eventId&&request===viewRequest){
   const item=scheduledEvents(content).find(row=>String(row.id)===options.eventId&&row.status==='published');
   if(item)window.dispatchEvent(new CustomEvent('nova-find-event',{detail:item}));
  }
 }
}
const mobile=matchMedia('(max-width:620px)');
let desktopOpen=true;
function setPanel(open){
 const button=$('hub-panel'),label=open?'Hide sidebar':'Show sidebar';
 document.body.classList.toggle('hub-panel-hidden',!open);
 button.setAttribute('aria-expanded',String(open));
 button.setAttribute('aria-label',label);button.title=label;
 const drawer=mobile.matches&&open;
 $('hub-shade').hidden=!drawer;
 document.querySelector('.workspace').inert=drawer;
 if(drawer){
  if(document.body.classList.contains('hub-collapsed'))$('hub-collapse').click();
  $('hub-dismiss').focus({preventScroll:true});
 }else if(mobile.matches&&document.activeElement?.closest('#hub-sidebar'))button.focus({preventScroll:true});
 if(!mobile.matches)desktopOpen=open;
}
$('hub-panel').onclick=()=>setPanel(document.body.classList.contains('hub-panel-hidden'));
$('hub-shade').onclick=$('hub-dismiss').onclick=()=>setPanel(false);
window.addEventListener('keydown',event=>{
 if(event.key==='Escape'&&!$('hub-shade').hidden&&!document.querySelector('dialog[open]'))setPanel(false);
});
mobile.addEventListener('change',()=>setPanel(!mobile.matches&&desktopOpen));
if(mobile.matches)setPanel(false);
$('hub-collapse').onclick=()=>{const collapsed=document.body.classList.toggle('hub-collapsed');$('hub-collapse').setAttribute('aria-expanded',String(!collapsed));$('hub-collapse').setAttribute('aria-label',collapsed?'Expand Sidebar':'Collapse Sidebar');$('hub-collapse').title=collapsed?'Expand Sidebar':'Collapse Sidebar';};

function staffRow(item){
 const tr=document.createElement('tr');
 tr.innerHTML=`<td><strong>${escapeHtml(item.displayName||'Leadership')}</strong><br><small>${escapeHtml((item.alliances||[]).map(allianceTag).join(' · ')||'No alliance assigned')}</small></td><td><span class="hub-role ${item.role==='master'?'master':''} ${item.status==='revoked'?'revoked':''}">${escapeHtml(item.status==='revoked'?'REVOKED':item.role)}</span></td><td>${item.transferAccess?'Transfer + Alliance':'Alliance only'}</td><td><button type="button">Manage</button></td>`;
 tr.querySelector('button').onclick=()=>selectStaff(item);return tr;
}
function escapeHtml(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function paintStaff(){const body=$('hub-staff-rows'),query=$('hub-staff-filter').value.trim().toLowerCase();body.replaceChildren();for(const item of staff.filter(row=>!query||`${row.displayName||'Leadership'} ${(row.alliances||[]).map(allianceTag).join(' ')}`.toLowerCase().includes(query)))body.append(staffRow(item));if(!body.children.length){const tr=document.createElement('tr');tr.innerHTML='<td colspan="4">No matching leadership account.</td>';body.append(tr);}}
function selectStaff(item){
 selectedEmail=item.email;$('leader-login-fields').hidden=true;$('hub-revoke').hidden=false;$('hub-save-access').textContent='Save permissions';setStatus('');$('admin-leader-dialog').showModal();$('hub-revoke').disabled=item.role==='master';$('hub-account-empty').hidden=true;$('hub-account-panel').hidden=false;$('hub-account-email').textContent=item.displayName||'Leadership';$('hub-role').value=item.role;$('hub-role').disabled=item.role==='master';$('hub-role').querySelector('[value=master]').disabled=item.role!=='master';$('hub-alliances').value=(item.alliances||[]).map(allianceTag).join(', ');$('hub-bounties').checked=!!item.bounties;$('hub-events').checked=!!item.events;$('hub-announcements').checked=!!item.announcements;$('hub-accounts').checked=!!item.accountsManage;$('hub-transfer').checked=!!item.transferAccess;$('hub-revoke').textContent=item.status==='revoked'?'Restore R4 access':'Revoke R4 access';$('hub-revoke').dataset.restore=String(item.status==='revoked');
}
async function loadStaff(){
 try{setStatus('Loading Alliance Hub permissions…');const data=await hubCall({action:'hub-staff-list'});staff=data.staff||[];paintStaff();setStatus(`${staff.length} leadership account${staff.length===1?'':'s'} loaded.`);}catch(error){setStatus(error.message,true);}
}
$('hub-staff-filter').oninput=paintStaff;
$('hub-save-access').onclick=async()=>{
 const adding=!$('leader-login-fields').hidden;
 if(adding){const input=$('leader-login-email');if(!input.reportValidity())return;selectedEmail=input.value.trim().toLowerCase();if(staff.some(item=>item.email.toLowerCase()===selectedEmail)){setStatus('This leader already has an account. Close this form and choose Manage beside their name.',true);return;}}
 if(!selectedEmail)return;const alliances=$('hub-alliances').value.split(',').map(x=>allianceKey(x.trim())).filter(Boolean);
 if(!alliances.length){setStatus('Enter at least one alliance, such as NvSP.',true);return;}
 if(!confirm(`${adding?'Add leader access':'Save permissions'} for ${adding?'this sign-in account':staff.find(x=>x.email===selectedEmail)?.displayName||'this leader'}?\nAlliance Hub: ${alliances.map(allianceTag).join(', ')}\nTransfer Portal: ${$('hub-transfer').checked?'Included':'Not included'}\nAdmin: owner only`))return;
 try{setStatus('Saving leadership permissions…');await hubCall({action:'hub-staff-save',email:selectedEmail,role:$('hub-role').value,alliances,bounties:$('hub-bounties').checked,events:$('hub-events').checked,announcements:$('hub-announcements').checked,accountsManage:$('hub-accounts').checked,transferAccess:$('hub-transfer').checked});setStatus('Leadership permissions saved and audited.');await loadStaff();$('admin-leader-dialog').close();}catch(error){setStatus(error.message,true);}
};
$('hub-revoke').onclick=async()=>{if(!selectedEmail)return;const restore=$('hub-revoke').dataset.restore==='true';if(!confirm(`${restore?'Restore':'Revoke'} Alliance Hub access for ${staff.find(x=>x.email===selectedEmail)?.displayName||'this leader'}?`))return;try{await hubCall({action:restore?'hub-staff-restore':'hub-staff-revoke',email:selectedEmail});await loadStaff();setStatus(`${restore?'Restored':'Revoked'} access for ${staff.find(x=>x.email===selectedEmail)?.displayName||'this leader'}.`);}catch(error){setStatus(error.message,true);}};
$('hub-reset-username').onclick=async()=>{const id=$('hub-member-id').value,username=$('hub-member-username').value.trim();if(!id||!username)return;try{await hubCall({action:'hub-member-rename',accountId:id,username});setStatus('Member username updated and existing sessions revoked.');}catch(error){setStatus(error.message,true);}};
$('hub-member-revoke').onclick=async()=>{const id=$('hub-member-id').value;if(!id)return;if(!confirm('Revoke this member account and all active sessions?'))return;try{await hubCall({action:'hub-member-revoke',accountId:id});setStatus('Member access revoked and sessions closed.');}catch(error){setStatus(error.message,true);}};

function eventLocationLabel(payload={}){return ['x','y','level'].filter(key=>payload[key]!==null&&payload[key]!==undefined&&payload[key]!=='').map(key=>` · ${key==='level'?'Lv':key.toUpperCase()} ${escapeHtml(payload[key])}`).join('');}
let announcementView='active';
function contentCard(item){const card=document.createElement('article');card.className='announcement-manage-card';const deleted=!!item.payload?.announcementDeletedAt;card.innerHTML=`<span class="announcement-state">${deleted?'Deleted':escapeHtml(item.status)}</span><h3>${escapeHtml(item.title)}</h3><small>${escapeHtml(allianceTag(item.alliance)||'All Sapphire members')}</small><div class="hub-actions"></div>`;const actions=card.querySelector('.hub-actions');const add=(label,fn)=>{const button=document.createElement('button');button.type='button';button.textContent=label;button.onclick=fn;actions.append(button);};if(!deleted)add('Edit',()=>{fillContent(item);$('announcement-editor').scrollIntoView({block:'nearest',behavior:'smooth'});});if(item.status==='archived'||deleted)add('Restore as draft',()=>changeAnnouncement(item,'restore'));else add('Archive',()=>changeAnnouncement(item,'archive'));if(!deleted)add('Delete',()=>changeAnnouncement(item,'delete'));return card;}
async function changeAnnouncement(item,action){const dialog=document.createElement('dialog');dialog.className='announcement-confirm';const labels={archive:'Archive announcement',delete:'Delete announcement',restore:'Restore as draft'};dialog.innerHTML=`<h2>${labels[action]}?</h2><p>${escapeHtml(item.title)}</p><p>${action==='delete'?'This removes it from the member site and moves it to Trash. It can be restored later.':action==='archive'?'This removes it from the member site and keeps it in Archived for future use.':'This returns it to your active list as a draft. It will not publish automatically.'}</p><p role="status"></p><div class="hub-actions"><button data-cancel>Cancel</button><button data-confirm>${labels[action]}</button></div>`;dialog.addEventListener('close',()=>dialog.remove());dialog.querySelector('[data-cancel]').onclick=()=>dialog.close();dialog.querySelector('[data-confirm]').onclick=async()=>{dialog.querySelectorAll('button').forEach(b=>b.disabled=true);try{const payload={...item.payload};if(action==='delete'){payload.announcementDeletedAt=new Date().toISOString();}else delete payload.announcementDeletedAt;await hubCall({action:'hub-content-save',id:item.id,revision:item.revision,kind:'announcement',status:action==='restore'?'draft':'archived',alliance:item.alliance||'NvSP',title:item.title,body:item.body||'',startsAt:item.startsAt||'',endsAt:item.endsAt||'',payload});const form=$('announcement-editor');if(form.dataset.id===item.id){form.reset();delete form.dataset.id;delete form.dataset.revision;}dialog.close();await loadContent();setStatus(action==='delete'?'Announcement moved to Trash.':action==='archive'?'Announcement archived.':'Announcement restored as a draft.');}catch(error){dialog.querySelector('[role="status"]').textContent='Not saved. '+error.message;dialog.querySelectorAll('button').forEach(b=>b.disabled=false);}};document.body.append(dialog);dialog.showModal();}
function paintContent(){
 const events=scheduledEvents(content),announcements=content.filter(item=>item.kind==='announcement');
 renderEventSchedule(events);$('event-count').textContent=events.filter(item=>item.status==='published').length;$('announcement-count').textContent=announcements.filter(item=>item.status==='published'&&!item.payload?.announcementDeletedAt).length;
 for(const [id,items] of [['announcement-list',announcements.filter(item=>announcementView==='trash'?!!item.payload?.announcementDeletedAt:!item.payload?.announcementDeletedAt&&(announcementView==='archived'?item.status==='archived':item.status!=='archived'))]]){const out=$(id);out.classList.toggle('hub-empty',!items.length);out.replaceChildren();if(!items.length)out.textContent='No announcements in this view.';else items.forEach(item=>out.append(contentCard(item)));}
}
function fillContent(item){const form=$(item.kind==='event'?'event-editor':'announcement-editor');form.dataset.id=item.id;form.dataset.revision=item.revision;for(const field of form.elements){if(!field.name)continue;if(field.name==='startsAt'||field.name==='endsAt')field.value=item[field.name]?new Date(item[field.name]).toISOString().slice(0,16):'';else field.value=item[field.name]??item.payload?.[field.name]??'';}if(item.kind==='announcement')previewAnnouncementImage();if(item.kind==='event'){paintEventType();openEventEditor(item);}}
const scheduledEvents=content=>content.filter(item=>item.kind==='event'&&!item.payload?.pvpEvent&&!item.payload?.pvpRoster&&!item.payload?.hivePlan&&!item.payload?.shopEvent&&!item.payload?.stormPlan&&!item.payload?.dsCore&&!item.payload?.dsPenalties&&!item.payload?.seasonEvent&&!item.payload?.seasonAvailability);
const contentCache=createReadCache({limit:1});
let contentRequest=0;
const readContent=()=>contentCache.load('schedule',()=>hubCall({action:'hub-content-list'}));
async function loadContent(force=true){
 const request=++contentRequest;
 if(force)contentCache.clear();
 try{
  const next=await readContent();
  if(request===contentRequest&&next!==content){content=next;paintContent();}
 }catch(error){if(request===contentRequest)setStatus(error.message,true);}
}
async function saveContent(event){event.preventDefault();const form=event.currentTarget;if(form.dataset.saving==='true')return;const kind=form.id==='event-editor'?'event':'announcement',values=Object.fromEntries(new FormData(form)),id=form.dataset.id||'',revision=Number(form.dataset.revision||0);let recurrence;if(kind==='event'&&!id){try{recurrence=eventRecurrencePayload(form);}catch(error){document.querySelector('#event-dialog .admin-dialog-status').textContent=error.message;return;}}const payload=kind==='event'?{...JSON.parse(form.dataset.payload||'{}'),category:values.category,...eventLocationPayload(values),...(!id?{recurrence}:{})}:{...(content.find(item=>item.id===id)?.payload||{}),priority:values.priority,audience:values.audience,imagePath:values.imagePath||'',imageUrl:values.imagePath?'':values.imageUrl?.trim()||'',imageAlt:values.imageAlt?.trim()||''};const eventFeedback=kind==='event'?document.querySelector('#event-dialog .admin-dialog-status'):null;if(eventFeedback)eventFeedback.textContent='';if(kind==='event'&&values.endsAt&&values.endsAt<=values.startsAt){eventFeedback.textContent='End must be after start.';return;}if(kind==='event'&&!confirm((id?'Save changes to ':'Schedule ')+values.category+' at '+values.startsAt.replace('T',' ')+' UTC'+(!id&&values.repeatFrequency!=='once'?' · '+recurrence.count+' occurrences':'')+'?'))return;form.dataset.saving='true';const submit=form.querySelector('[type=submit]');submit.disabled=true;try{if(kind==='announcement'){const file=$('announcement-image-file').files[0];if(file){const uploaded=await uploadAnnouncementImage(file);payload.imagePath=uploaded.imagePath;payload.imageUrl='';form.elements.imagePath.value=uploaded.imagePath;form.elements.imageUrl.value=uploaded.imageUrl;$('announcement-image-file').value='';previewAnnouncementImage();}}await hubCall({action:'hub-content-save',id,revision,kind,status:values.status,alliance:'NvSP',title:kind==='event'?values.category:values.title,body:values.body||'',startsAt:values.startsAt?`${values.startsAt}:00Z`:'',endsAt:values.endsAt?`${values.endsAt}:00Z`:'',payload});form.reset();delete form.dataset.id;delete form.dataset.revision;await loadContent();if(kind==='event')eventSaved();setStatus(`${kind==='event'?'Event':'Announcement'} saved. Published content is now available to signed-in members on nova.join1616.com.`);}catch(error){if(eventFeedback){eventFeedback.textContent='Not saved. '+error.message;eventFeedback.scrollIntoView({block:'nearest'});}else setStatus(error.message,true);}finally{delete form.dataset.saving;submit.disabled=false;}}
$('announcement-view').onchange=event=>{announcementView=event.target.value;paintContent();};$('announcement-new').onclick=()=>{const form=$('announcement-editor');form.reset();delete form.dataset.id;delete form.dataset.revision;form.elements.title.focus();};
$('event-editor').onsubmit=saveContent;$('announcement-editor').onsubmit=saveContent;

// Retry search independently of workspace access.
async function enableSearch(open=false){
 const trigger=$('hub-search');
 trigger.disabled=true;
 try{
  const {setupHubSearch}=await import('./hub-search.mjs?v=players-1');
  setupHubSearch({uid:user.uid||user.email,searchPlayers:query=>hubCall({action:'player-search',query}),
  prepareRecord:()=>existingFeatures.get('records')(),
  events:async()=>scheduledEvents(await readContent()).filter(item=>item.status==='published')});
  if(open)trigger.click();
 }catch{
  trigger.disabled=false;
  trigger.title=window.NovaHubI18n?.t('Try again')||'Try again';
  trigger.onclick=()=>enableSearch(true);
 }
}
(async()=>{try{access=await hubCall({action:'hub-access'});const absences=configureAbsences(hubCall);installAbsenceFlags(absences);absences.load().catch(()=>{});$('hub-identity').textContent=access.displayName||'Leadership';createWebsiteProfile({request:async(action,image)=>{const r=await fetch(config.endpoint.replace('/nova-bounty','/nova-avatar'),{method:'POST',headers:{'Content-Type':'application/json',apikey:config.anonKey,'X-Portal-Token':await user.getIdToken()},body:JSON.stringify({action,image}),signal:AbortSignal.timeout(20000)});const data=await r.json();if(!r.ok)throw Error(data.error);return data;}}).mount({target:$('hub-avatar'),name:access.displayName||'Leadership',key:user.uid});$('hub-master-name').textContent=access.displayName||'Leadership';$('hub-role-name').textContent=access.role==='master'?'Master administrator':'Alliance leader';sidebar.allowAdmin(access.accountsManage);
 // Only check visibility here. The ledger is loaded on demand and independently authorized.
 hubCall({action:'player-search',operation:'avr-history',leadership:true,accessOnly:true})
  .then(data=>{
   for(const link of privateLinks)link.hidden=data?.allowed!==true;
   if(data?.allowed===true)window.dispatchEvent(new Event('nova-navigation-updated'));
  }).catch(()=>{});
 const opening=show(location.hash.slice(1)||'home');
 void enableSearch();
 await Promise.race([opening,new Promise(resolve=>setTimeout(resolve,2200))]);
 }catch(error){
  $('hub-access-status').textContent=error.message;
  sections.forEach(section=>section.hidden=true);
  if(!user)showSignIn();
 }finally{
  document.documentElement.removeAttribute('data-nova-pending');
 }
})();

const eventTypeSelect=document.querySelector('#event-editor [name="category"]');
const locationEventTypes=new Set(["Marshall's Guard (MG)",'City Capture','Trading Post','Trading Post Capture','Stronghold Capture','Trading Post Opens']);
function eventLocationPayload(values){if(!locationEventTypes.has(values.category))return {x:null,y:null,level:null};return Object.fromEntries(['x','y','level'].map(key=>[key,values[key]===''||values[key]==null?null:Number(values[key])]));}
function paintEventType(){document.querySelector('#event-editor [name="title"]').value=eventTypeSelect.value;const location=$('event-location');location.hidden=!locationEventTypes.has(eventTypeSelect.value);location.disabled=location.hidden;location.querySelectorAll('input').forEach(input=>input.required=!location.hidden);document.querySelectorAll('[data-event-type]').forEach(button=>{const selected=button.dataset.eventType===eventTypeSelect.value;button.classList.toggle('active',selected);button.setAttribute('aria-pressed',String(selected));});}
document.querySelectorAll('[data-event-type]').forEach(button=>button.onclick=()=>{eventTypeSelect.value=button.dataset.eventType;paintEventType();eventTypeSelect.focus();});
eventTypeSelect.addEventListener('change',paintEventType);
document.getElementById('event-editor').addEventListener('reset',()=>setTimeout(paintEventType,0));
paintEventType();

window.addEventListener('nova-admin-name-changed',async()=>{const identity=await hubCall({action:'hub-access'});$('hub-identity').textContent=identity.displayName||'Leadership';$('hub-master-name').textContent=identity.displayName||'Leadership';loadStaff();});

// Organize existing controls without changing account or initiative permissions.
function organizeAdmin(){
 const root=document.querySelector('[data-section="admin"]'),layout=root.querySelector('.hub-admin-layout'),cards=[...layout.children];
 const tabs=document.createElement('div');tabs.className='admin-category-tabs';tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Administration categories');
 const configs=[['members','Logins & passwords','Member logins, usernames and account recovery'],['leadership','Leadership & Access','Leadership accounts, author names and portal permissions'],['initiatives','Player Initiatives','Hard-save orders and season departure plans']];
 const panels=configs.map(([key,label,description])=>{const panel=document.createElement('section');panel.id='admin-category-'+key;panel.className='admin-category-panel';panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby','admin-tab-'+key);const intro=document.createElement('p');intro.className='admin-category-description';intro.textContent=description;panel.append(intro);const button=document.createElement('button');button.id='admin-tab-'+key;button.type='button';button.textContent=label;button.setAttribute('role','tab');button.setAttribute('aria-controls',panel.id);button.onclick=()=>select(key);tabs.append(button);return panel;});
 const select=key=>{sidebar.tabChanged('admin',key);setStatus('');configs.forEach(([id],i)=>{const active=id===key;panels[i].hidden=!active;tabs.children[i].setAttribute('aria-selected',String(active));tabs.children[i].tabIndex=active?0:-1;});};
 tabs.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();let i=[...tabs.children].indexOf(document.activeElement);i=e.key==='Home'?0:e.key==='End'?configs.length-1:(i+(e.key==='ArrowRight'?1:configs.length-1))%configs.length;select(configs[i][0]);tabs.children[i].focus();};
 const memberGrid=document.createElement('div');memberGrid.className='admin-member-grid';
 cards[3].querySelector('h2').textContent='Find a member';cards[3].querySelector('p').textContent='Search an existing account, then select it to manage the username or recovery options.';
 cards[4].id='admin-member-detail';cards[4].hidden=true;const memberEmpty=document.createElement('div');memberEmpty.id='admin-member-empty';memberEmpty.className='admin-selection-empty';memberEmpty.textContent='Select a member to view their account.';
 const detailWrap=document.createElement('div');detailWrap.append(memberEmpty,cards[4]);memberGrid.append(cards[3],detailWrap);
 const create=document.createElement('details');create.className='admin-secondary-task';const createTitle=document.createElement('summary');createTitle.textContent='Add a new member login';create.append(createTitle,cards[0]);panels[0].append(memberGrid,create);
 const leaderGrid=document.createElement('div');leaderGrid.className='admin-leader-grid';leaderGrid.append(cards[1],cards[2]);const identities=document.createElement('details');identities.className='admin-secondary-task';const identityTitle=document.createElement('summary');identityTitle.textContent='Manage names shown on notes & entries';identities.append(identityTitle,$('admin-identities'));
 cards[1].querySelector('h2').textContent='Leadership accounts';cards[2].classList.add('admin-permission-editor');panels[1].append($('hub-admin-status'),leaderGrid,identities,root.querySelector('.hub-admin-note'));
 panels[2].append($('player-initiatives-admin'));layout.replaceWith(...panels);root.querySelector('.hub-overview').after(tabs);select('members');
}
organizeAdmin();

// Focused account workflows: lists remain readable, editing opens on demand.
function refineAdminWorkflows(){
 const modal=(id,title,card)=>{const d=document.createElement('dialog');d.id=id;d.className='admin-edit-dialog';d.setAttribute('aria-label',title);const bar=document.createElement('div');bar.className='admin-dialog-bar';const label=document.createElement('strong');label.textContent=title;const close=document.createElement('button');close.type='button';close.className='admin-close';close.setAttribute('aria-label','Close '+title);close.textContent='×';close.onclick=()=>d.close();bar.append(label,close);const feedback=document.createElement('p');feedback.className='admin-dialog-status';feedback.setAttribute('role','status');d.append(bar,card,feedback);document.body.append(d);d.addEventListener('close',()=>{if(id==='admin-member-dialog'){$('hub-reset-output').hidden=true;$('hub-reset-code').textContent='';}});return d;};
 const memberPanel=$('admin-category-members'),leaderPanel=$('admin-category-leadership');
 const memberCard=$('hub-member-search').closest('.hub-card');
 modal('admin-member-dialog','Member account',$('admin-member-detail'));
 memberPanel.querySelector('.admin-member-grid').replaceWith(memberCard);$('admin-member-empty')?.remove();const placeholder=document.createElement('span');placeholder.id='admin-member-empty';placeholder.hidden=true;memberPanel.append(placeholder);
 const createDetails=memberPanel.querySelector('.admin-secondary-task'),createCard=createDetails.querySelector('.hub-card');
 const identityDetails=leaderPanel.querySelector('.admin-secondary-task'),identityCard=$('admin-identities');
 modal('admin-leader-dialog','Leadership permissions',$('hub-account-panel').closest('.hub-card'));
 const leaderCard=$('hub-staff-filter').closest('.hub-card');leaderPanel.querySelector('.admin-leader-grid').replaceWith(leaderCard);
 const switcher=(panel,labels,views)=>{const row=document.createElement('div');row.className='admin-workflow-tabs';row.setAttribute('role','group');row.setAttribute('aria-label','Choose task');labels.forEach((name,i)=>{const b=document.createElement('button');b.type='button';b.textContent=name;b.setAttribute('aria-pressed',String(i===0));b.onclick=()=>{views.forEach((v,j)=>{v.hidden=i!==j;row.children[j].setAttribute('aria-pressed',String(i===j));});};row.append(b);views[i].hidden=i!==0;});panel.querySelector('.admin-category-description').after(row);};
 const createDialog=modal('admin-create-member-dialog','Add member login',createCard);createDialog.classList.add('member-create-dialog');createDetails.remove();identityDetails.replaceWith(identityCard);
 const memberToolbar=document.createElement('div');memberToolbar.className='member-admin-toolbar';const existing=document.createElement('strong');existing.textContent='Existing accounts';const add=document.createElement('button');add.type='button';add.className='primary';add.textContent='+ Add member login';add.onclick=()=>{createDialog.showModal();$('member-create-query').focus();};memberToolbar.append(existing,add);memberCard.before(memberToolbar);
 switcher(leaderPanel,['Portal access','Entry names'],[leaderCard,identityCard]);
 const leaderToolbar=document.createElement('div');leaderToolbar.className='member-admin-toolbar';
 const leaderHeading=document.createElement('strong');leaderHeading.textContent='Leader portal access';
 const addLeader=document.createElement('button');addLeader.type='button';addLeader.className='primary';addLeader.textContent='+ Add leader access';
 leaderToolbar.append(leaderHeading,addLeader);leaderCard.prepend(leaderToolbar);
 leaderCard.querySelector('h2').hidden=true;
 const guidance=document.createElement('p');guidance.className='admin-search-hint';guidance.textContent='Give an R4 or R5 access to the Alliance Hub here. Member logins are managed separately. The Admin area remains exclusive to RaidARQN.';leaderToolbar.after(guidance);
 const loginFields=document.createElement('div');loginFields.id='leader-login-fields';loginFields.className='hub-form-grid';loginFields.style.gridTemplateColumns='1fr';loginFields.hidden=true;loginFields.innerHTML='<label>Leader’s portal sign-in email<input id="leader-login-email" style="width:100%;box-sizing:border-box" type="email" required autocomplete="off" placeholder="Email used to sign in to the portal"></label><p class="admin-search-hint">Use the account they will sign in with. This is private account setup, not their public author name. Set their in-game name and link their player profile under Entry names after adding access.</p>';
 $('hub-account-email').after(loginFields);
 const explanation=document.createElement('p');explanation.className='admin-search-hint';explanation.textContent='Alliance Hub access includes player records and reports for the assigned alliances. Choose the extra tools this leader can manage below.';$('hub-account-panel').querySelector('.hub-checks').before(explanation);
 $('hub-role').querySelector('[value="r4"]').textContent='Alliance leader (R4 / R5)';$('hub-role').querySelector('[value="alliance_admin"]').textContent='Alliance manager (no Admin access)';
 addLeader.onclick=()=>{selectedEmail='';setStatus('');$('hub-account-empty').hidden=true;$('hub-account-panel').hidden=false;loginFields.hidden=false;$('leader-login-email').value='';$('hub-account-email').textContent='Add a leader';$('hub-role').value='r4';$('hub-role').disabled=false;$('hub-role').querySelector('[value="master"]').disabled=true;$('hub-alliances').value='NvSP';for(const id of ['hub-bounties','hub-events','hub-announcements','hub-accounts','hub-transfer'])$(id).checked=false;$('hub-revoke').hidden=true;$('hub-save-access').textContent='Review & add access';$('admin-leader-dialog').showModal();$('leader-login-email').focus();};
 memberCard.querySelector('h2').textContent='Member accounts';memberCard.querySelector('p').textContent='Find a player to update their username, help them sign in, or revoke access.';
 const hint=document.createElement('p');hint.className='admin-search-hint';hint.textContent='Search by in-game name or member username.';$('hub-member-results').before(hint);
 const status=$('hub-admin-status');document.querySelector('.admin-category-tabs').after(status);
 $('hub-accounts').disabled=true;$('hub-accounts').closest('label').hidden=true;
 const note=document.createElement('p');note.className='admin-owner-note';note.textContent='Administration is reserved to RaidARQN.';$('hub-account-panel').append(note);
 $('hub-reset-password').textContent='Create recovery code';$('hub-reset-username').classList.add('primary');
 const dangerous=document.createElement('div');dangerous.className='admin-danger-zone';dangerous.append($('hub-member-revoke'));$('admin-member-detail').append(dangerous);
 const leaderDanger=document.createElement('div');leaderDanger.className='admin-danger-zone';leaderDanger.append($('hub-revoke'));$('hub-account-panel').append(leaderDanger);
}
refineAdminWorkflows();
setupLeaderInvitations({call:hubCall});
setupMemberHandoff({call:hubCall});

setupEventSchedule({reload:loadContent,edit:fillContent,save:hubCall,name:()=>access?.displayName||'Leadership'});

setupManualAccounts({call:hubCall});



function previewAnnouncementImage(){const form=$('announcement-editor'),box=form.querySelector('[data-announcement-preview]'),img=box.querySelector('img'),message=box.querySelector('[data-image-message]'),url=form.elements.imageUrl.value.trim();box.hidden=!url;if(!url){img.removeAttribute('src');return;}try{if(new URL(url).protocol!=='https:')throw Error();message.textContent='Loading preview…';img.onload=()=>{message.textContent=`${img.naturalWidth} × ${img.naturalHeight} px · Recommended 1600 × 900 px`;};img.onerror=()=>{message.textContent='Image could not load. Use a direct, accessible HTTPS image link.';};img.src=url;}catch{img.removeAttribute('src');message.textContent='Use a valid HTTPS image URL.';}}
$('announcement-editor').elements.imageUrl.addEventListener('input',()=>{$('announcement-editor').elements.imagePath.value='';$('announcement-image-file').value='';previewAnnouncementImage();});
$('announcement-editor').addEventListener('reset',()=>{setTimeout(previewAnnouncementImage,0);});

let announcementObjectUrl='';
$('announcement-image-file').addEventListener('change',()=>{const file=$('announcement-image-file').files[0];if(announcementObjectUrl)URL.revokeObjectURL(announcementObjectUrl);if(!file){previewAnnouncementImage();return;}if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024){$('announcement-image-file').value='';setStatus('Choose a JPG, PNG or WebP image under 5 MB.',true);return;}const form=$('announcement-editor'),box=form.querySelector('[data-announcement-preview]'),img=box.querySelector('img');announcementObjectUrl=URL.createObjectURL(file);box.hidden=false;img.onload=()=>{box.querySelector('[data-image-message]').textContent=`${img.naturalWidth} × ${img.naturalHeight} px · Ready to upload when saved`;};img.onerror=()=>{$('announcement-image-file').value='';box.querySelector('[data-image-message]').textContent='This image could not be read. Choose another file.';};img.src=announcementObjectUrl;});
async function uploadAnnouncementImage(file){if(!user)throw Error('Sign in to the Portal before uploading an image.');setStatus('Uploading announcement image…');const form=new FormData();form.set('action','hub-announcement-image');form.set('file',file);const response=await fetch(config.endpoint,{method:'POST',headers:{apikey:config.anonKey,'X-Portal-Token':await user.getIdToken()},body:form,signal:AbortSignal.timeout(60000)});const result=await response.json();if(!response.ok)throw Error(result.error||'Image upload failed. Your announcement has not been saved.');return result;}

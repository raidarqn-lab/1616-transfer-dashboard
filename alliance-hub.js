import {createReadCache} from './hub-read-cache.mjs?v=1';
import {enterSection,leaveSection} from './hub-content-flow.mjs?v=members-1';
import {hubNavigation,seasonViews,setupSidebar,setupBossArea} from './hub-navigation.mjs?v=1';
import {createFeatureLoader,loadSectionStyles,createPageHints,featureFor,createFirstRead,canPrepare} from './hub-feature-loader.mjs?v=6';
import {startHubClocks} from './hub-clocks.mjs?v=2';
import {configureAbsences} from './member-absences.mjs?v=self-absence-2';
import {installAbsenceFlags} from './member-absence-flags.mjs?v=server-utc2-1';
import {setupR4Announcements} from './r4-announcements.mjs?v=entry-1';
import {createWebsiteProfile} from './website-profile.js?v=leader-avatar-1';
import {setupMemberHandoff} from './member-handoff.js?v=20261207-domain';
import {setupEventSchedule,renderEventSchedule,openEventEditor,eventSaved,eventRecurrencePayload} from './event-schedule.js?v=feedback-1';
import {user,signOut} from './live-session-state.js?v=remember-1';
import {initialAccess,hubCall,currentSession} from './hub-entry.mjs?v=recovery-1';
import {createReadQueue} from './hub-read-queue.mjs?v=1';
import {bountyConnection as config} from './nova-bounty-config.js';

const $=id=>document.getElementById(id);
const tutorialButton=$('hub-tutorial');
function enableHubTutorial(){
 tutorialButton.hidden=false;
 tutorialButton.addEventListener('click',async()=>{
  if(tutorialButton.hasAttribute('aria-busy'))return;
  tutorialButton.setAttribute('aria-busy','true');
  try{
   const {openTutorial}=await import('./site-tutorial.js?v=hub-lessons-1');
   openTutorial();
  }catch{
   $('hub-language-status').textContent=window.NovaHubI18n?.t('Try Again')||'Try Again';
  }finally{tutorialButton.removeAttribute('aria-busy');}
 });
 document.addEventListener('click',async event=>{
  const button=event.target.closest('[data-reply-practice]');
  if(!button||button.hasAttribute('aria-busy'))return;
  const host=button.closest('dialog[open],.hub-section:not([hidden])');
  if(!host)return;
  const topic=button.dataset.replyPractice;
  button.setAttribute('aria-busy','true');
  try{
   // Recheck the session even when the Hub has been open for a long time.
   const current=await hubCall({action:'hub-access'});
   if(!current?.role||current.allowed===false)throw Error();
   const [training]=await Promise.all([
    import('./hub-reply-practice.mjs?v=reply-entry-1'),loadSectionStyles(document,'reply-practice')
   ]);
   if(button.isConnected&&host.matches('dialog[open],.hub-section:not([hidden])'))await training.openPractice(topic);
  }catch{
   const status=document.createElement('span');
   status.setAttribute('role','status');status.textContent='This section could not be opened.';
   button.after(status);
   setTimeout(()=>status.remove(),5000);
  }finally{button.removeAttribute('aria-busy');}
 });
}
const lazyFeatures=new Map(),sources=new Map();
const preparePage=createPageHints(document,sources,{
 connection:navigator.connection,resolve:source=>import.meta.resolve?.(source)??source
});
function opening(view){
 const status=document.createElement('div');
 status.dataset.sectionLoading='';status.setAttribute('role','status');
 const name=document.createElement('strong');
 name.textContent=view==='trains'?'Alliance trains':hubNavigation[view]?.[0]||'';
 const label=document.createElement('span');label.textContent='Opening this section…';
 status.append(name,label);
 if(view==='overview'||view==='trains'){
  const blocks=document.createElement('div');
  blocks.className='hub-opening-slots';blocks.setAttribute('aria-hidden','true');
  if(view==='overview'){
   const tools=document.createElement('div');tools.className='hub-opening-tools';
   tools.setAttribute('aria-hidden','true');status.append(tools);
  }
  const count=view==='overview'?3:2;
  for(let i=0;i<count;i++)blocks.append(document.createElement('i'));
  status.append(blocks);
 }
 return status;
}
function registerFeature(view,exportName,source){
 sources.set(view,source);
 const button=document.querySelector('[data-hub-view="'+view+'"]');
 const placeholder=document.createElement('section');placeholder.className='hub-section';placeholder.dataset.section=view;placeholder.hidden=true;
 placeholder.append(opening(view));document.querySelector('main>footer').before(placeholder);
 lazyFeatures.set(view,createFeatureLoader(async()=>{
  const [module]=await Promise.all([import(source),loadSectionStyles(document,view)]);return module;
 },module=>{
  module[exportName]({call:hubCall,access,onTabChange:tab=>selectTab(view,tab),openArea:(view,options)=>show(view,options),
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
registerFeature('shop','setupShopCalendar','./shop-calendar.js?v=desk-2');
registerFeature('pvp','setupPvpEvents','./passport-publish.mjs?v=reply-entry-1');
registerFeature('hive','setupHive','./hive-planner.mjs?v=1');
registerFeature('season','setupSeasonEvents','./season-events.js?v=season-badges-1');
registerFeature('guidelines','setupAllianceGuidelines','./alliance-guidelines.js?v=editor-2');
registerFeature('contributions','setupSeasonContributions','./season-contributions.js?v=season-tabs-20261206');
registerFeature('review','setupSeasonReview','./season-review.js?v=season-badges-1');
registerFeature('responsibilities','setupResponsibilities','./r4-responsibilities.mjs?v=portal-i18n-1');
const loadAnnouncements=setupR4Announcements({call:hubCall});
// Defer section tools.
const existingFeatures=new Map();
function deferSection(view,source,initialize){
 sources.set(view,source);
 existingFeatures.set(view,createFeatureLoader(async()=>{
  const [module]=await Promise.all([import(source),loadSectionStyles(document,view)]);return module;
 },initialize));
}
const waitlist=createFirstRead(()=>hubCall({action:'hub-content-list',kind:'recruitment-waitlist',alliance:'NvSP'}));
// The legend shares the Developer Tools menu but uses Hub leadership access.
const deskViews=new Set(['feedback','portal-updates','developer-access']);
const dashboardReads=createReadQueue();
const backgroundRead=read=>dashboardReads(read,{secondary:true});
let refreshNotices,desk,updates,reviewerAccess,overview;
function expireOverview(){
 if(activeView!=='overview')return;
 overview.close();leaveSection();
 access=null;viewRequest++;
 sections.forEach(section=>section.hidden=true);
 showSignIn();
}
let chatReport;
deferSection('chat-intelligence','./chat-intelligence.mjs?v=1',module=>{
 chatReport=module.createReport(document.querySelector('[data-section="chat-intelligence"]'),{
  call:hubCall,schedule:dashboardReads,currentSession,
  profile:member=>openPlayer('chat-intelligence',member,'all')
 });
});
deferSection('meetings','./leadership-meetings.mjs?v=3',module=>module.mountMeetings(document.querySelector('[data-section="meetings"]'),{
 currentSession,
 rpc:async(name,params)=>{
  const action=name==='leadership_meeting_read'?'hub-content-list':'hub-content-save';
  const result=await hubCall({action,kind:'leadership-meeting',alliance:'NvSP',...params});
  if(result?.error)throw Error(result.error);
  return result;
 }
}));
deferSection('overview','./hub-overview.mjs?v=1',module=>{
 overview=module.createOverview($('hub-overview'),{
  call:hubCall,access,uid:user.uid||user.email,openDiscord:openDiscordContacts,
  schedule:dashboardReads,currentSession,onExpired:expireOverview,
  canReview:()=>!document.querySelector('[data-hub-view="penalties"]').hidden,
  openRecord:({key,name,noteId},penalty)=>openPlayer('overview',{key,name},penalty?'penalties':noteId?'hr':'all',noteId),
  events:async force=>scheduledEvents(await readContent(force)),
  navigate:(view,options)=>show(view,{...options,fromSidebar:true})
 });
});
deferSection('developer-access','./reviewer-access.mjs?v=1',module=>{
 reviewerAccess=module.createAccess(document.querySelector('[data-section="developer-access"]'),hubCall);
});
deferSection('portal-updates','./hub-updates.mjs?v=7',module=>{
 updates=module.createUpdates($('hub-updates'),hubCall);
});
deferSection('feedback','./development-desk.mjs?v=remember-1',module=>{
 desk=module.createDesk(document.querySelector('[data-section="feedback"]'),hubCall);
});
let announcementHistory;
deferSection('alliance-announcements','./alliance-announcements.mjs?v=2',module=>{
 announcementHistory=module.createAnnouncementHistory($('alliance-announcements'),{
  call:hubCall,
  async portrait(post,signal){
   const {loadPhotos,displayCopy}=await import('./player-photos.mjs?v=1');
   if(signal.aborted)return;
   const rows=await loadPhotos(user,post.playerKey,signal);
   const current=rows.find(row=>row.current===true&&row.slot===1);
   if(current?.copy)return node=>displayCopy(node,current.copy);
  }
 });
});
deferSection('announcements','./member-notices.mjs?v=moves-1',module=>{
 refreshNotices=module.setupMemberNotices({call:hubCall,upload:file=>module.uploadAnnouncementImage(file,user,config),invalidate:()=>contentCache.clear()});
});
deferSection('recruitment','./recruitment-waitlist.mjs?v=privacy-1',module=>module.setupRecruitmentWaitlist({call:hubCall,firstRead:waitlist.take,openProfile:member=>openPlayer('recruitment',member,'all')}));
deferSection('winwin','./win-win.js?v=hub-search-1',module=>module.setupWinWin({call:hubCall}));
deferSection('trains','./train-dashboard.js?v=hub-search-1',module=>module.setupTrains({
 canReviewTrainEvidence:()=>Boolean(user&&access?.allowed!==false&&(access?.role==='master'||(['r4','alliance_admin'].includes(access?.role)&&access.alliances?.includes('NvSP')===true))),
 call:hubCall,onTabChange:tab=>selectTab('trains',tab),
 loadRoster:async()=> (await import('./hub-roster-data.mjs?v=batch-1')).loadCurrentRoster(hubCall),
 openProfile:(person,overview)=>openPlayer('trains',{key:person.key,name:person.name},overview?'all':'trains')
}));
deferSection('avr','./avr-policy.mjs?v=4',module=>module.setupAvrPolicy({call:hubCall,back:()=>show('rankings')}));
window.addEventListener('nova-avr-guide-request',()=>show('avr'));
deferSection('rankings','./leadership-rankings.mjs?v=4',module=>module.setupRankings({call:hubCall,
 openPlayer:member=>openPlayer('rankings',{...member},'ranking')
}));
deferSection('penalties','./leadership-penalties.mjs?v=3',module=>module.setupLeadershipPenalties({call:hubCall,
 openPlayer:member=>openPlayer('penalties',{...member},'penalties')
}));
let rewardView,seasonalView;
deferSection('seasonal','./seasonal-events.mjs?v=items-3',module=>{
 seasonalView=module.showChristmas(document.querySelector('[data-section="seasonal"]'),hubCall,
   member=>openPlayer('seasonal',member,'all'));
});
deferSection('rewards','./reward-claims.mjs?v=6',module=>{
 rewardView=module.setupRewards(document.querySelector('[data-section="rewards"]'),hubCall,
   tab=>{
    selectTab('rewards',tab);
    const url=new URL(location.href);
    url.searchParams.set('rewardTab',tab);
    history.replaceState(history.state,'',url);
   },member=>openPlayer('rewards',member,'all'));
});
deferSection('rampage','./rampage.mjs?v=2',module=>module.setupRampage({
 root:document.querySelector('[data-section="rampage"]'),call:hubCall,
 onTabChange:tab=>{
  selectTab('rampage',tab);
  bossArea('rampage',tab,rampageAllowed);
  const url=new URL(location.href);
  url.searchParams.delete('eventTab');
  if(tab==='reminders')url.searchParams.set('bossView','reminders');
  else url.searchParams.delete('bossView');
  history.replaceState(null,'',url);
 },
 openPlayer:member=>openPlayer('rampage',member,'squads')
}));
deferSection('meteorite','./meteorite.mjs?v=event-menus-1',module=>module.setupMeteorite({call:hubCall,onTabChange:tab=>selectTab('meteorite',tab),
 openPlayer:member=>openPlayer('meteorite',member,'meteorite')
}));
let warLogs;
deferSection('war-logs','./war-logs.mjs?v=17',module=>{
 warLogs=module.mountWarLogs(document.querySelector('.hub-section[data-section="war-logs"]'),{
  call:hubCall,openPlayer:member=>openPlayer('war-logs',member,'war-logs')
 });
});
let memberLogs;
deferSection('member-logs','./member-logs.mjs?v=1',module=>{
 memberLogs=module.mountMemberLogs(document.querySelector('.hub-section[data-section="member-logs"]'),{
  call:hubCall,openPlayer:member=>openPlayer('member-logs',member,'member-logs')
 });
});
deferSection('stars','./alliance-stars.mjs?v=1',module=>module.setupStars({call:hubCall,
 openPlayer:member=>openPlayer('stars',member,'stars')
}));
deferSection('coupons','./coupons-dashboard.mjs?v=quick-open-1',module=>module.setupCoupons({call:hubCall,
 fetchPassport:async(...args)=>(await import('./player-squads.js?v=portal-theme-1')).fetchRosterPassport(...args),
 openPlayer:member=>openPlayer('coupons',member,'squads')
}));
deferSection('data-governance','./data-governance.mjs?v=1',module=>module.setupDataGovernance({
 root:document.querySelector('[data-section="data-governance"]'),call:hubCall,
 openPage:(view,tab)=>show(view,{tab,fromSidebar:true})
}));
deferSection('alliance-tech','./alliance-tech.mjs?v=1',module=>module.setupAllianceTech({
 root:document.querySelector('[data-section="alliance-tech"]'),call:hubCall,
 openDonations:()=>show('donations',{fromSidebar:true})
}));
let serverPage,moves,nameHistory;
const namesView='name-history';
deferSection(namesView,'./name-history.mjs?v=name-history-1',m=>{
 const authorized=()=>activeView===namesView&&currentSession()&&canSeeScoutActivity();
 nameHistory=m.createNameHistory({root:$(namesView),call:hubCall,authorized,
  openPlayer:key=>authorized()&&openPlayer(namesView,{key},'all')});
 const checkSession=()=>{if(!currentSession())nameHistory.close(true);};
 window.addEventListener('storage',checkSession);
 window.addEventListener('pageshow',checkSession);
});
const report='movement-report';
deferSection(report,'./movement-report.mjs?v=multi-964',m=>{
 moves=m.createReport($('move-report'),hubCall,p=>openPlayer(report,p,'all'));
});
const serverView='server-1616';
deferSection(serverView,'./server-1616.mjs?v=3',m=>{
 serverPage=m.mountServer({hubCall,currentSession,dashboardReads,allowed:()=>access?.role&&access.allowed!==false,
  prepareProfile:()=>preparePage('records'),
  openTeam:id=>show(serverView,{team:id,fromSidebar:true}),
  openPlayer:member=>openPlayer(serverView,member,'all')});
});
const serverNav=$('hub-server-1616-menu');
serverNav.addEventListener('toggle',()=>{
 if(serverNav.open)existingFeatures.get(serverView)().catch(()=>serverNav.open=false);
});
for(const view of ['server-top-100','alliance-members']){
 deferSection(view,'./server-standings.mjs?v=loading-1',module=>module.setupServerStandings({
  view,call:hubCall,root:document.querySelector('[data-section="'+view+'"]'),
  openRoster:target=>show('alliance-members',{roster:target}),
  returnToBoard:()=>show('server-top-100',{resume:true}),
  openPlayer:(member,mode)=>openPlayer(view,member,mode?intelTab(mode):'all')
 }));
}
const intelTab=mode=>['kills','total-power'].includes(mode)?mode:'squads';
for(const mode of ['squads','kills','total-power'])deferSection(mode,'./player-growth.mjs?v=loading-1',module=>module.setupPlayerGrowth({
 call:hubCall,mode,root:document.querySelector('[data-section="'+mode+'"]'),
 openPlayer:member=>openPlayer(mode,member,intelTab(mode))
}));
let directoryView,profileRequest=0,showPlayer;
// Share the selected profile read for this click only.
async function preparePlayer(member,view){
 const selection=++profileRequest,request=viewRequest,key=member.key;
 if(!user||!key||!access?.role||access.allowed===false)return;
 const leader=canSeeScoutActivity();
 const read=hubCall({action:'profile',playerKey:key,includeActivity:true,...(leader?{includeBirthday:true}:{})});
 read.catch(()=>{}); // Loading may fail or a different selection may win.
 if(view){
  if(!await ensureExisting('records',view))return;
 }else await existingFeatures.get('records')();
 if(selection!==profileRequest||request!==viewRequest||key!==member.key)return;
 return (tab='all',noteId)=>showPlayer(member,tab,noteId,read);
}
async function openPlayer(view,member,tab,noteId){
 const open=await preparePlayer(member,view);
 if(open)return open(tab,noteId);
}
const canSeeScoutActivity=()=>access?.allowed!==false&&(access?.role==='master'||(['r4','alliance_admin'].includes(access?.role)&&access.alliances?.includes('NvSP')));
deferSection('directory','./all-players.mjs?v=speed-1',module=>{
 directoryView=module.createAllPlayers({user,call:hubCall,canSeeActivity:canSeeScoutActivity(),canTag:access.accountsManage||access.role==='master'||(access.role==='r4'&&access.alliances?.includes('NvSP')),
  openProfile:(member,tags)=>openPlayer('records',member,tags==='ownership'?'ownership':tags?'tags':'all')
 });
});
// Role membership opens the tools. Ownership and delegated access stay independent.
const announcementsAllowed=()=>masterTools()||(access?.allowed!==false&&['r4','r5','alliance_admin'].includes(access?.role)&&access?.alliances?.includes('NvSP')===true);
const masterTools=()=>access?.role==='master'&&access.allowed!==false;
const canReadLegend=()=>access?.allowed!==false&&['master','alliance_admin','r4'].includes(access?.role);
const raidTools=()=>masterTools()&&access.accountsManage===true&&access.raidOnly===true;
const discordEditors={login:account=>editPlayerLogin(account),leadership:item=>leadership.open(item),ready:()=>openAdmin()};
deferSection('records','./nova-bounty-review.js?v=zh-1',m=>{showPlayer=m.configurePlayerTools(access,raidTools()?discordEditors:null,hubCall);});
let editPlayerLogin,leadership,memberDirectory;
const openAdminProfile=member=>openPlayer('admin',member,'all');
const openAdmin=createFeatureLoader(()=>Promise.all([
 masterTools()?existingFeatures.get('records')():null,
 access.accountsManage?import('./manual-accounts-ui.js?v=leadership-1'):
  masterTools()?import('./member-intake-admin.js?v=leadership-1'):null,
 import('./leadership-access.mjs?v=admin-access-1'),
 loadSectionStyles(document,'admin')
]),([,accounts,leaders])=>{
 if(accounts?.setupManualAccounts)editPlayerLogin=accounts.setupManualAccounts({call:hubCall,openProfile:openAdminProfile,onMemberTools:tools=>{memberDirectory=tools}});
 else if(accounts){
  const panel=$('admin-category-members');
  panel.replaceChildren();
  memberDirectory=accounts.mountMemberIntakeAdmin(panel,hubCall,{openProfile:openAdminProfile});
 }
 leadership=leaders.mountLeadership($('admin-category-leadership'),{call:hubCall,members:memberDirectory,openProfile:openAdminProfile,owner:access.accountsManage===true});
});
async function ensureExisting(feature,view=feature,destination=view,open=existingFeatures.get(feature)){
 if(open.ready())return true;
 const root=document.querySelector('[data-section="'+view+'"]');
 let feedback=root.querySelector(':scope > [data-section-loading]');
 if(!feedback||feedback.querySelector('button')){
  feedback?.remove();feedback=opening(destination);root.append(feedback);
 }
 feedback.hidden=root.hasAttribute('data-list-pending');root.setAttribute('aria-busy','true');
 try{await open();feedback.remove();return true;}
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
const sidebar=setupSidebar($('hub-sidebar'),(view,options)=>{
 // Preserve drafts on repeat taps.
 if(view===activeView&&location.hash==='#'+view&&!options.tab&&!options.guide&&!options.eventId&&
    !['admin','raid-only','raid-discord','lw-field-legend','developer-access'].includes(view)){
  if(mobile.matches)setPanel(false);
  return;
 }
 return show(view,{...options,fromSidebar:true});
},()=>{
 if(!document.body.classList.contains('hub-collapsed'))return false;
 $('hub-collapse').click();
 return true;
},view=>{
 // Menu hints are static only.
 if(['roster','vs','donations','admin'].includes(view))return;
 const feature=view==='records'?'directory':featureFor(view);
 if(!(existingFeatures.get(feature)||lazyFeatures.get(feature))?.ready())preparePage(feature);
},group=>{
 if(group==='admin'&&masterTools()&&canPrepare(navigator.connection)&&!existingFeatures.get('recruitment').ready())waitlist.prepare();
});
let access=null,content=[],rampageAllowed=false;
const bossArea=setupBossArea($('hub-boss-tabs'),(view,tab)=>show(view,{tab}));

function setStatus(message,error=false){const node=$('hub-admin-status');node.textContent=message;node.classList.toggle('error',error);document.querySelectorAll('.admin-dialog-status').forEach(n=>{n.textContent=message;n.classList.toggle('error',error);});}
function signInUrl(){return './sign-in.html?returnTo='+encodeURIComponent(location.pathname+location.search+location.hash);}
function showSignIn(){const box=$('hub-access-status');box.className='hub-sign-in';box.innerHTML='<h1>Welcome to the Alliance Hub</h1><p>Sign in with your leadership username and password, or Google account.</p><a class="hub-sign-in-button">Sign in to Alliance Hub →</a><small>You’ll return to this page after signing in.</small>';box.querySelector('a').href=signInUrl();$('hub-identity').textContent='Not signed in';$('hub-role-name').textContent='Sign-in required';$('hub-sidebar').querySelector('nav').hidden=true;}
let viewRequest=0,activeView='',activeTab='',initialTab;
function selectTab(view,tab){
 sidebar.tabChanged(view,tab);
 if(activeView!==view||!tab||tab===activeTab)return;
 if(!activeTab)initialTab?.(tab);
 else enterSection(sections.find(section=>!section.hidden),view,tab,true);
 activeTab=tab;
}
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
window.addEventListener('hashchange',()=>{
 if(access&&location.hash==='#name-history')show(namesView);
 if(access&&/^#(?:server-1616|movement-report)(?:\/|$)/.test(location.hash))show(location.hash.slice(1));
 if(access&&activeView!=='meetings'&&/^#meetings\/[a-zA-Z0-9_-]{1,100}$/.test(location.hash))show(location.hash.slice(1));
});
async function show(view,options={}){
 const request=++viewRequest;
 const moveLink=/^movement-report\/((?:move|exit)-[a-f0-9]+)$/.exec(view);
 if(moveLink)view=report;
 if(view===report&&$('move-link').hidden)view='overview';
 const serverLink=/^server-1616\/([A-Za-z0-9_%.-]{1,180})$/.exec(view);
 if(serverLink){view=serverView;options={...options,team:serverLink[1]};}
 const meetingLink=/^meetings\/[a-zA-Z0-9_-]{1,100}$/.test(view)?view:'';
 if(meetingLink)view='meetings';
 const shared=/^pvp\/view\/[a-zA-Z0-9_-]{1,100}$/.test(view)?view:'';
 if(shared||view==='storm'||view==='battles')view='pvp';
 if(view==='season-data')view=seasonViews[0];
 if(view==='bounties'||view==='score-review')view='vs';
 if(!user){location.href=signInUrl();return;}
 if(!access)return;
 if(view==='events'&&!options.tab&&!options.fromSidebar&&!options.eventId){
  const target=new URLSearchParams(location.search).get('eventTab');
  if(['boss','boss-39','boss-64','boss-87'].includes(target))options={...options,tab:target};
 }
 if(['alliance-announcements','war-logs','member-logs'].includes(view)&&!announcementsAllowed())view='overview';
 if((view==='rampage'||view==='rewards'||view==='seasonal')&&!rampageAllowed)view='overview';
 if(view==='rampage'&&!options.tab&&new URLSearchParams(location.search).get('bossView')==='reminders')
  options={...options,tab:'reminders'};
 // Existing bookmarks and overview links must pass the same private checks.
 const adminTab=view==='admin'&&(options.tab||new URLSearchParams(location.search).get('adminTab'));
 if(adminTab==='discord'||adminTab==='lw-field-legend'){
  view=adminTab==='discord'?'raid-discord':'lw-field-legend';
  options={...options,tab:undefined};
  const url=new URL(location.href);
  url.searchParams.delete('adminTab');
  history.replaceState(history.state,'',url);
 }
 if(view===namesView&&(!currentSession()||!canSeeScoutActivity()))view='overview';
 if(view==='chat-intelligence'&&!canSeeScoutActivity())view='overview';
 if(view==='lw-field-legend'&&!canReadLegend())view='overview';
 if((view==='raid-only'||view==='raid-discord')&&!raidTools())view='overview';
 if(view==='data-governance'&&!masterTools())view='overview';
 if(view==='admin'&&!masterTools()){
  if(access.leadershipAdmin!==true)view='overview';
  else options={...options,tab:'leadership'};
 }
 if(deskViews.has(view)&&document.querySelector('[data-hub-view="'+view+'"]').hidden)view='home';
 measureList(view,request);
 const changed=activeView!==view;
 if(changed&&activeView===report)moves?.close();
 if(changed&&activeView===namesView)nameHistory?.close(!currentSession()||!canSeeScoutActivity());
 if(changed&&activeView===serverView)serverPage?.close();
 if(changed&&activeView==='admin')stopReconciliation();
 if(changed&&activeView==='lw-field-legend')$('hub-field-legend').replaceChildren();
 if(changed&&activeView==='chat-intelligence')chatReport?.close();
 if(changed&&activeView==='records')directoryView?.close();
 if(changed&&['squads','kills','total-power'].includes(activeView))window.dispatchEvent(new Event('nova-'+activeView+'-close'));
 if(changed&&activeView==='alliance-announcements')announcementHistory?.close();
 if(changed&&activeView==='seasonal')seasonalView?.close();
 if(changed&&activeView==='rewards')rewardView?.close();
 if(changed&&activeView==='rampage')window.dispatchEvent(new Event('nova-rampage-close'));
 if(changed&&activeView==='vs')window.dispatchEvent(new Event('nova-vs-close'));
 if(activeView&&changed)positions.set(activeView,window.scrollY);
 if(changed&&activeView==='war-logs')warLogs?.close();
 if(changed&&activeView==='member-logs')memberLogs?.close();
 if(changed&&activeView==='raid-discord')$('admin-category-discord').replaceChildren();
 if(changed&&activeView==='raid-only')$('raid-tools').replaceChildren();
 if(changed&&activeView==='developer-access')reviewerAccess?.close();
 if(changed&&activeView==='overview')overview?.close();
 if(changed&&activeView==='feedback')desk?.close();
 if(changed&&activeView==='portal-updates')updates?.close();
 if(changed&&activeView==='avr')window.dispatchEvent(new Event('nova-avr-close'));
 if(changed&&activeView==='rankings')window.dispatchEvent(new Event('nova-rankings-close'));
 if(changed&&activeView==='data-governance')window.dispatchEvent(new Event('nova-data-governance-close'));
 if(changed&&activeView==='alliance-tech')window.dispatchEvent(new Event('nova-alliance-tech-close'));
 if(changed&&activeView==='penalties')window.dispatchEvent(new Event('nova-penalties-close'));
 if(changed){leaveSection();activeTab='';initialTab=null;}
 activeView=view;
 sections.forEach(section=>section.hidden=section.dataset.section!==(['roster','vs','donations'].includes(view)?'records':view));
 sidebar.select(view,options.tab);
 bossArea(view,options.tab,rampageAllowed);
 if(view!=='rewards'&&location.search.includes('rewardTab=')){
  const url=new URL(location.href);url.searchParams.delete('rewardTab');history.replaceState(history.state,'',url);
 }
 if(view!=='rampage'&&location.search.includes('bossView=')){
  const url=new URL(location.href);url.searchParams.delete('bossView');history.replaceState(null,'',url);
 }

 if(options.fromSidebar&&matchMedia('(max-width:620px)').matches&&!document.body.classList.contains('hub-panel-hidden')){
  setPanel(false);
 }
 if(changed&&options.fromSidebar&&!options.guide)restorePosition(view,request);
 if(view!=='admin'&&location.search.includes('adminTab=')){
  const url=new URL(location.href);
  url.searchParams.delete('adminTab');
  history.replaceState(history.state,'',url);
 }
 history.replaceState(null,'','#'+(meetingLink||shared||(view===report&&moveLink?.[0])||(view===serverView&&options.team?view+'/'+options.team:view)));document.title=`Alliance Hub · ${hubNavigation[view]?.[0]||view[0].toUpperCase()+view.slice(1)}`;
 const feature=view==='records'?'directory':featureFor(view);
 const loader=view==='admin'?openAdmin:existingFeatures.get(feature)||lazyFeatures.get(feature);
 const cold=loader&&!loader.ready();
 if(cold)preparePage(feature,{dependenciesOnly:true});
 // Keep the real heading in place through both the module and data requests.
 const directory=$('directory-title').closest('[data-section]');
 if(view==='records'&&cold){
  $('directory-title').textContent=hubNavigation.records[0];
  $('directory-status').textContent='Loading player records…';
  $('records-page').parentElement.hidden=true;
  document.querySelector('.records-toolbar').hidden=true;
 }else if(view==='roster'&&!$('directory-results').querySelector('.member-list-table')){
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
 if(changed)initialTab=enterSection(sections.find(section=>!section.hidden),view,activeTab);
 if(cold&&['records','vs','donations'].includes(view)){
  void import('./hub-directory-data.mjs?v=1').then(({prepareDuelHeader,startDirectoryRead})=>{
   if(request!==viewRequest)return;
   if(view==='vs')prepareDuelHeader(hubCall);
   return startDirectoryRead(hubCall,view,user);
  }).catch(()=>{}); // The normal page request handles errors and retries.
 }
 if(view==='records'){
  if(cold&&!await ensureExisting('directory','records'))return;
  if(request===viewRequest){
   const listing=directoryView.open();
   const url=new URL(location.href),noteId=url.searchParams.get('note');
   if(!noteId)return listing;
   url.searchParams.delete('note');history.replaceState(history.state,'',url);
   await listing;
   if(request!==viewRequest)return;
   try{
    if(!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(noteId))throw Error();
    const {playerKey}=await hubCall({action:'profile',profileOperation:'player-tags',tagAction:'resolve-note',linkedNote:noteId});
    if(!playerKey)throw Error();
    if(request===viewRequest&&await ensureExisting('records','records')&&request===viewRequest)
     window.dispatchEvent(new CustomEvent('nova-search-player-open',{detail:{member:{key:playerKey},noteId}}));
   }catch{if(request===viewRequest)$('directory-status').textContent='Note unavailable';}
  }
  return;
 }
 const pairs=cold&&view==='winwin'?hubCall({action:'hub-win-win-list'}):null;
 pairs?.catch(()=>{}); // Navigation can be superseded before the listener takes ownership.
 if(cold&&existingFeatures.has(feature)){
  if(!await ensureExisting(feature,view==='admin'?view:feature,view,loader)||request!==viewRequest)return;
 }
 if(['roster','vs','donations'].includes(view))window.dispatchEvent(new CustomEvent('nova-records-open',{detail:{roster:view!=='records',duel:view==='vs',donations:view==='donations'}}));
 if(view==='raid-only'||view==='raid-discord')return openRaidTools(request,view);
 if(view==='lw-field-legend')return openFieldLegend($('hub-field-legend'));
 if(view===report)return moves.open(moveLink?.[1]);
 if(view===namesView)return nameHistory.open();
 if(view===serverView)return serverPage.open(options.team||'');
 if(view==='chat-intelligence')return chatReport.open();
 if(view==='overview')return overview.open();
 if(view==='home')return loadAnnouncements();
 if(view==='developer-access')return reviewerAccess.open();
 if(view==='feedback')return desk.open();
 if(view==='portal-updates')return updates.open();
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
 if(view==='war-logs')return warLogs.open();
 if(view==='member-logs')return memberLogs.open();
 if(view==='stars')window.dispatchEvent(new Event('nova-stars-open'));
 if(view==='seasonal')return seasonalView.open();
 if(view==='rewards')return rewardView.open(options.tab||new URLSearchParams(location.search).get('rewardTab'));
 if(view==='rampage')window.dispatchEvent(new CustomEvent('nova-rampage-open',{detail:{tab:options.tab}}));
 if(view==='meteorite')window.dispatchEvent(new CustomEvent('nova-meteorite-open',{detail:{tab:options.tab}}));
 if(view==='alliance-members')window.dispatchEvent(new CustomEvent('nova-alliance-members-open',{detail:options.roster}));
 if(view==='server-top-100')window.dispatchEvent(new CustomEvent('nova-server-top-100-open',{detail:{resume:options.resume}}));
 if(['squads','kills','total-power','alliance-tech','data-governance'].includes(view))window.dispatchEvent(new Event('nova-'+view+'-open'));
 if(view==='coupons')window.dispatchEvent(new Event('nova-coupons-open'));
 if(view==='trains'){
  const detail={tab:options.tab,guide:options.guide,switchTab:!changed&&options.fromSidebar&&!!options.tab};
  window.dispatchEvent(new CustomEvent('nova-trains-open',{detail}));
  return detail.ready;
 }
 if(view==='shop')window.dispatchEvent(new Event('nova-shop-open'));
 if(view==='admin'){const target=new URLSearchParams(location.search).get('adminTab');
  if(options.tab)$('admin-tab-'+options.tab)?.click();
  else if(['members','leadership','ownership','portal-reminders','game-reminders','tags'].includes(target))$('admin-tab-'+target)?.click();
  else $('admin-tab-leadership').click();
  if(masterTools())window.dispatchEvent(new Event('nova-initiatives-open'));}
 const reports=$('siege-results');
 reports.replaceChildren();
 if(view==='events'){
  const section=reports.closest('[data-section]');
  const setScheduleVisible=visible=>{
   section.querySelector('.event-schedule').hidden=!visible;
   section.querySelector('.hub-overview').hidden=!visible;
  };
  setScheduleVisible(true);
  void Promise.all([import('./event-history.mjs?v=boss-days-1'),loadSectionStyles(document,'events')]).then(([module])=>{
   if(request!==viewRequest)return;
   const selected=options.eventId?'schedule':options.tab||(!options.fromSidebar&&new URLSearchParams(location.search).get('eventTab'));
   return module.mountEventHistory(reports,hubCall,async member=>{
    if(request===viewRequest)await openPlayer('events',{...member},'ranking');
   },selected,kind=>{
    if(request!==viewRequest)return;
    const schedule=kind==='schedule';
    setScheduleVisible(schedule);
    selectTab('events',kind);
    bossArea('events',kind,rampageAllowed);
    const url=new URL(location.href);
    if(schedule)url.searchParams.delete('eventTab');else url.searchParams.set('eventTab',kind);
    history.replaceState(null,'',url);
   });
  }).catch(()=>{if(request===viewRequest)reports.textContent='Could not load the report.';});
 }
 if(view==='alliance-announcements')return announcementHistory.open();
 if(view==='announcements')return refreshNotices(options.notice);
 if(view==='events'){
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

function paintContent(){
 const events=scheduledEvents(content);
 renderEventSchedule(events);
 $('event-count').textContent=events.filter(item=>item.status==='published').length;
}
function fillContent(item){const form=$('event-editor');form.dataset.id=item.id;form.dataset.revision=item.revision;for(const field of form.elements){if(!field.name)continue;if(field.name==='startsAt'||field.name==='endsAt')field.value=item[field.name]?new Date(item[field.name]).toISOString().slice(0,16):'';else field.value=item[field.name]??item.payload?.[field.name]??'';}paintEventType();openEventEditor(item);}
const scheduledEvents=content=>content.filter(item=>item.kind==='event'&&!item.payload?.pvpEvent&&!item.payload?.pvpRoster&&!item.payload?.hivePlan&&!item.payload?.shopEvent&&!item.payload?.stormPlan&&!item.payload?.dsCore&&!item.payload?.dsPenalties&&!item.payload?.seasonEvent&&!item.payload?.seasonAvailability);
const contentCache=createReadCache({limit:1});
let contentRequest=0;
const readContent=(force=false)=>contentCache.load('schedule',()=>hubCall({action:'hub-content-list'}),{force});
async function loadContent(force=true){
 const request=++contentRequest;
 if(force)contentCache.clear();
 try{
  const next=await readContent();
  if(request===contentRequest&&next!==content){content=next;paintContent();}
 }catch(error){if(request===contentRequest)setStatus(error.message,true);}
}
$('event-editor').onsubmit=async event=>{
 event.preventDefault();
 const form=event.currentTarget;
 if(form.dataset.saving==='true')return;
 const values=Object.fromEntries(new FormData(form)),id=form.dataset.id||'',revision=Number(form.dataset.revision||0);
 const feedback=document.querySelector('#event-dialog .admin-dialog-status');
 feedback.textContent='';
 let recurrence;
 if(!id){try{recurrence=eventRecurrencePayload(form);}catch(error){feedback.textContent=error.message;return;}}
 if(values.endsAt&&values.endsAt<=values.startsAt){feedback.textContent='End must be after start.';return;}
 if(!confirm((id?'Save changes to ':'Schedule ')+values.category+' at '+values.startsAt.replace('T',' ')+' UTC'+(!id&&values.repeatFrequency!=='once'?' · '+recurrence.count+' occurrences':'')+'?'))return;
 const payload={...JSON.parse(form.dataset.payload||'{}'),category:values.category,...eventLocationPayload(values),...(!id?{recurrence}:{})};
 form.dataset.saving='true';
 const submit=form.querySelector('[type=submit]');submit.disabled=true;
 try{
  await hubCall({action:'hub-content-save',id,revision,kind:'event',status:values.status,alliance:'NvSP',title:values.category,body:values.body||'',startsAt:values.startsAt?values.startsAt+':00Z':'',endsAt:values.endsAt?values.endsAt+':00Z':'',payload});
  form.reset();delete form.dataset.id;delete form.dataset.revision;await loadContent();eventSaved();
  setStatus('Event saved. Published content is now available to signed-in members on nova.join1616.com.');
 }catch(error){feedback.textContent='Not saved. '+error.message;feedback.scrollIntoView({block:'nearest'});}
 finally{delete form.dataset.saving;submit.disabled=false;}
};

// Retry search independently of workspace access.
async function enableSearch(open=false){
 const trigger=$('hub-search');
 trigger.disabled=true;
 try{
  const {setupHubSearch,searchDirectoryPlayers}=await import('./hub-search.mjs?v=directory-2');
  setupHubSearch({uid:user.uid||user.email,searchPlayers:query=>searchDirectoryPlayers(hubCall,query),
  prepareRecord:member=>preparePlayer(member),
  events:async()=>scheduledEvents(await readContent()).filter(item=>item.status==='published')});
  if(open)trigger.click();
 }catch{
  trigger.disabled=false;
  trigger.title=window.NovaHubI18n?.t('Try again')||'Try again';
  trigger.onclick=()=>enableSearch(true);
 }
}
(async()=>{try{
 // Prepare static files only until authorized.
 const initialView=location.hash.startsWith('#meetings/')?'meetings':location.hash.slice(1)||'overview';
 if(user&&!deskViews.has(initialView)){
  preparePage(initialView==='records'?'directory':initialView);
  if(initialView==='overview'&&canPrepare(navigator.connection)){
   const font=document.createElement('link');
   font.rel='preload';font.as='font';font.type='font/woff2';font.crossOrigin='anonymous';
   font.href='./assets/sign-in/bevan-Bevan-Regular.woff2';document.head.append(font);
  }
 }
 access=await initialAccess;
 if(access?.role&&access.allowed!==false)enableHubTutorial();
 installAbsenceFlags(configureAbsences(hubCall));
 $('hub-identity').textContent=access.displayName||'Leadership';
 const avatar=async(action,image)=>{
  const r=await fetch(config.endpoint.replace('/nova-bounty','/nova-avatar'),{method:'POST',headers:{'Content-Type':'application/json',apikey:config.anonKey,'X-Portal-Token':await user.getIdToken()},body:JSON.stringify({action,image}),signal:AbortSignal.timeout(20000)});const data=await r.json();if(!r.ok)throw Error(data.error);return data;
 };
 createWebsiteProfile({request:(action,image)=>action==='get'?backgroundRead(()=>avatar(action)):avatar(action,image)})
  .mount({target:$('hub-avatar'),name:access.displayName||'Leadership',key:user.uid});
 import('./account-menu.mjs?v=1').then(menu=>menu.setupAccountMenu({account:$('hub-account'),access,call:hubCall,signOut:()=>{nameHistory?.close(true);return signOut();}})).catch(()=>{});$('hub-role-name').textContent=access.role==='master'?'Master administrator':'Alliance leader';sidebar.allowAdmin(masterTools()||access.leadershipAdmin===true);
 rampageAllowed=masterTools()||(access.allowed!==false&&['r4','alliance_admin'].includes(access.role)&&access.alliances?.includes('NvSP')===true);
 document.querySelector('[data-hub-view="name-history"]').hidden=!canSeeScoutActivity();
 document.querySelector('[data-hub-view="chat-intelligence"]').hidden=!canSeeScoutActivity();
 document.querySelector('[data-hub-view="war-logs"]').hidden=!announcementsAllowed();
 document.querySelector('[data-hub-view="member-logs"]').hidden=!announcementsAllowed();
 document.querySelector('[data-hub-view="alliance-announcements"]').hidden=!announcementsAllowed();
 $('hub-rampage-menu').hidden=!rampageAllowed;
 $('hub-rewards-menu').hidden=!rampageAllowed;
 $('hub-seasonal-menu').hidden=!rampageAllowed;
 $('move-link').hidden=!(masterTools()||(['r4','alliance_admin'].includes(access.role)&&access.alliances?.includes('NvSP')));
 const legendLink=document.querySelector('[data-hub-view="lw-field-legend"]');
 legendLink.hidden=!canReadLegend();
 if(!legendLink.hidden)legendLink.closest('.hub-nav-group').hidden=false;
 sidebar.allowRaid(raidTools());
 if(!access.accountsManage)$('admin-identities').remove();
 if(!masterTools()){
  for(const link of document.querySelectorAll('#hub-sub-admin button'))link.hidden=link.dataset.hubTab!=='leadership';
  document.querySelector('.admin-category-tabs').hidden=true;
  $('admin-category-members').hidden=true;
 }
 const needsDeveloper=deskViews.has(location.hash.slice(1));
 const checkDeveloper=()=>dashboardReads(()=>hubCall({action:'hub-content-list',kind:'development-desk',operation:'access'}),{secondary:!needsDeveloper}).then(data=>{
  if(data?.allowed===true||data?.manager===true){
   const link=document.querySelector('[data-hub-view="feedback"]');
   link.hidden=data.allowed!==true;
   document.querySelector('[data-hub-view="developer-access"]').hidden=data.manager!==true;
   document.querySelector('[data-hub-view="portal-updates"]').hidden=data.allowed!==true;
   link.closest('.hub-nav-group').hidden=false;
   window.dispatchEvent(new Event('nova-navigation-updated'));
  }
 }).catch(()=>{});
 // The ledger checks access again when opened.
 document.body.classList.add('reply-pending');
 const checkAvr=()=>backgroundRead(()=>hubCall({action:'player-search',operation:'avr-history',leadership:true,accessOnly:true}))
  .then(data=>{
   for(const link of privateLinks)link.hidden=data?.allowed!==true;
   document.body.classList.toggle('can-reply',data?.allowed===true);
   if(data?.allowed===true)window.dispatchEvent(new Event('nova-navigation-updated'));
  }).catch(()=>{}).finally(()=>document.body.classList.remove('reply-pending'));
 // Navigation must stay responsive during initial reads.
 if(needsDeveloper)await checkDeveloper();
 const opening=show(location.hash.slice(1)||'overview');
 const firstRequest=viewRequest;
 // Give the active section priority over optional sidebar visibility reads.
 const secondary=()=>{if(!needsDeveloper)void checkDeveloper();void checkAvr();};
 if(window.requestIdleCallback)window.requestIdleCallback(secondary,{timeout:900});
 else setTimeout(secondary,100);
 opening.catch(error=>{
  if(viewRequest===firstRequest)$('hub-access-status').textContent=error.message;
 });
 void enableSearch();
 if(['master','alliance_admin','r4'].includes(access.role)){
  const contacts=raidTools()?openDiscordContacts:null;
  const reviewCall=body=>body.command==='check'?backgroundRead(()=>hubCall(body)):hubCall(body);
  import('./discord-review.mjs?v=join-1').then(m=>m.watchDiscord(reviewCall,60000,contacts)).catch(()=>{});
 }
 }catch(error){
  $('hub-access-status').textContent=error.message;
  sections.forEach(section=>section.hidden=true);
  if(!user||!currentSession()||error.status===401)showSignIn();
  else if(error.transient){
   const retry=document.createElement('button');
   retry.type='button';retry.textContent='Try Again';
   retry.onclick=()=>location.reload();
   $('hub-access-status').append(' ',retry);
  }
 }finally{
  document.documentElement.removeAttribute('data-nova-pending');
 }
})();

const eventTypeSelect=document.querySelector('#event-editor [name="category"]');
const locationEventTypes=new Set(["Marshall's Guard (MG)",'City Capture','Trading Post','Trading Post Capture','Stronghold Capture','Trading Post Opens']);
function eventLocationPayload(values){if(!locationEventTypes.has(values.category))return {x:null,y:null,level:null};return Object.fromEntries(['x','y','level'].map(key=>[key,values[key]===''||values[key]==null?null:Number(values[key])]));}
function paintEventType(){document.querySelector('#event-editor [name="title"]').value=eventTypeSelect.value;const location=$('event-location');location.hidden=!locationEventTypes.has(eventTypeSelect.value);location.disabled=location.hidden;location.querySelectorAll('input').forEach(input=>input.required=!location.hidden);document.querySelectorAll('[data-event-type]').forEach(button=>{const selected=button.dataset.eventType===eventTypeSelect.value;button.classList.toggle('active',selected);button.setAttribute('aria-pressed',String(selected));});}
eventTypeSelect.addEventListener('change',paintEventType);
document.getElementById('event-editor').addEventListener('reset',()=>setTimeout(paintEventType,0));
paintEventType();

window.addEventListener('nova-admin-name-changed',async()=>{const identity=await hubCall({action:'hub-access'});$('hub-identity').textContent=identity.displayName||'Leadership';leadership?.refresh();});

let discordReady,discordHost;
async function openDiscordContacts(id,command){
 if(!raidTools())return;
 await show('raid-discord',{fromSidebar:true});
 const focusMember=await discordReady;
 if(activeView==='raid-discord'&&raidTools()&&discordHost?.isConnected)await focusMember?.(id,command);
}
// Recheck on every entry, including when returning to an already loaded directory.
async function openRaidTools(request,view){
 const discord=view==='raid-discord';
 const panel=discord?$('admin-category-discord'):$('raid-tools');
 panel.replaceChildren();
 const status=document.createElement('p');
 status.setAttribute('role','status');
 status.textContent='Opening this section…';
 panel.append(status);
 try{
  const index=await hubCall({action:'hub-content-list',kind:'raid-only',operation:'index'});
  if(request!==viewRequest)return;
  if(index?.allowed!==true||!Array.isArray(index.tools))throw Error();
  if(discord){
   const [module]=await Promise.all([import('./discord-admin.mjs?v=game-info-1'),openAdmin()]);
   if(request!==viewRequest)return;
   if(!discordHost){
    discordHost=document.createElement('div');
    discordHost.className='family-admin';
    discordHost.textContent='Loading Nova Family…';
    panel.replaceChildren(discordHost);
    discordReady=module.mountDiscord(discordHost,hubCall,discordEditors);
   }else panel.replaceChildren(discordHost);
   await discordReady;
   return;
  }
  const {mountRaidTools}=await import('./raid-only.mjs?v=1');
  if(request===viewRequest)mountRaidTools(panel,index.tools);
 }catch(error){
  if(request!==viewRequest)return;
  panel.replaceChildren();
  if(discord){discordHost=null;discordReady=null;}
  if(error.confirmed){
   access.raidOnly=false;
   sidebar.allowRaid(false);
   window.dispatchEvent(new Event('nova-navigation-updated'));
   return show('overview');
  }
  status.textContent='This section could not be opened.';
  const retry=document.createElement('button');
  retry.type='button';retry.textContent='Try again';
  retry.onclick=()=>show(view);
  panel.append(status,retry);
 }
}

async function openFieldLegend(panel){
 if(activeView!=='lw-field-legend'||!canReadLegend()||panel.firstChild)return;
 const status=document.createElement('p');
 status.setAttribute('role','status');
 status.textContent='Opening this section…';
 panel.append(status);
 try{
  const [{mountLegend},data]=await Promise.all([
   import('./lw-field-legend.mjs?v=2'),
   hubCall({action:'hub-content-list',kind:'lw-field-legend'})
  ]);
  if(!status.isConnected||activeView!=='lw-field-legend'||!canReadLegend())return;
  const host=document.createElement('div');
  mountLegend(host,data);
  status.replaceWith(host);
 }catch{
  if(!status.isConnected)return;
  status.textContent='This section could not be opened.';
  const retry=document.createElement('button');
  retry.type='button';retry.textContent='Try again';
  retry.onclick=()=>{panel.replaceChildren();openFieldLegend(panel);};
  panel.append(retry);
 }
}
let reconciliation;
function stopReconciliation(){
 reconciliation?.abort();reconciliation=null;
 $('admin-category-ownership')?.replaceChildren();
}
async function openReconciliation(panel){
 if(activeView!=='admin'||!masterTools()||panel.firstChild)return;
 const controller=reconciliation=new AbortController();
 const status=document.createElement('p');status.setAttribute('role','status');status.textContent='Opening this section…';panel.append(status);
 try{
  const {mountReconciliation}=await import('./ownership-reconciliation.mjs?v=insignia-1');
  if(controller.signal.aborted||activeView!=='admin'||!masterTools())return;
  mountReconciliation(panel,{user,call:hubCall,signal:controller.signal,openProfile:async member=>{
   const request=viewRequest;
   if(await ensureExisting('records','records')&&request===viewRequest&&!controller.signal.aborted)
    window.dispatchEvent(new CustomEvent('nova-search-player-open',{detail:{member,tags:'ownership'}}));
  }});
 }catch{
  if(controller.signal.aborted)return;
  const retry=document.createElement('button');retry.type='button';retry.textContent='Try again';
  retry.onclick=()=>{stopReconciliation();openReconciliation(panel);};panel.replaceChildren(retry);
 }
}
// Preserve legacy admin links.
function organizeAdmin(){
 const root=document.querySelector('[data-section="admin"]');
 const tabs=document.createElement('div');
 tabs.className='admin-category-tabs';
 tabs.setAttribute('role','tablist');
 tabs.setAttribute('aria-label','Administration categories');
 const configs=[
  ['members','Logins & passwords'],['leadership','Leadership & Access'],
  ['ownership','Ownership Reconciliation'],['tags','Tag Manager'],
  ['portal-reminders','Portal Reminders'],['game-reminders','In-Game Reminders']
 ];
 const panels=configs.map(([key,label])=>{
  const panel=document.createElement('section'),button=document.createElement('button');
  panel.id='admin-category-'+key;
  panel.className='admin-category-panel';
  panel.setAttribute('role','tabpanel');
  button.id='admin-tab-'+key;
  button.type='button';
  button.textContent=label;
  button.setAttribute('role','tab');
  button.setAttribute('aria-controls',panel.id);
  panel.setAttribute('aria-labelledby',button.id);
  button.onclick=()=>select(key);
  tabs.append(button);
  return panel;
 });
 const select=key=>{
  if(access&&!masterTools()&&key!=='leadership')return;
  $('hub-admin-status').hidden=key==='ownership';
  if(key==='ownership')void openReconciliation($('admin-category-ownership'));
  else stopReconciliation();
  if(key==='leadership')leadership?.refresh();
  if(key==='tags'&&masterTools())window.dispatchEvent(new Event('nova-tag-admin'));
  if(key==='portal-reminders'||key==='game-reminders'){
   const panel=panels[configs.findIndex(([id])=>id===key)];
   let host=panel.querySelector('.reminder-host');
   if(!host||host.dataset.stale){
    host?.remove();host=document.createElement('div');host.className='reminder-host';panel.append(host);
    import('./portal-reminders.mjs?v=insignia-1').then(m=>m.mountReminders(host,key==='game-reminders',hubCall))
     .catch(()=>{host.textContent='Unable to load reminder settings.';host.dataset.stale='true'});
   }
  }
  if(access&&activeView==='admin'){
   const url=new URL(location.href);
   if(key==='leadership')url.searchParams.delete('adminTab');
   else url.searchParams.set('adminTab',key);
   history.replaceState(history.state,'',url);
  }
  selectTab('admin',key);setStatus('');configs.forEach(([id],i)=>{const active=id===key;panels[i].hidden=!active;tabs.children[i].setAttribute('aria-selected',String(active));tabs.children[i].tabIndex=active?0:-1;});
  if(key==='members'&&masterTools())memberDirectory?.refresh();
 };
 tabs.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();let i=[...tabs.children].indexOf(document.activeElement);i=e.key==='Home'?0:e.key==='End'?configs.length-1:(i+(e.key==='ArrowRight'?1:configs.length-1))%configs.length;select(configs[i][0]);tabs.children[i].focus();};
 root.prepend(tabs);
 root.append(...panels);
 $('admin-category-leadership').append($('admin-identities'));
 $('admin-category-tags').append($('tag-manager-admin'));
 select('members');
}
organizeAdmin();
setupMemberHandoff({call:hubCall});

setupEventSchedule({reload:loadContent,edit:fillContent,save:hubCall,name:()=>access?.displayName||'Leadership'});

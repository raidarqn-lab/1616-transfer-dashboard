import {mountTrainBans} from './train-bans.mjs?v=3';
import {serverDay} from './member-absences-core.mjs?v=server-utc2-1';
import {pointLabel,weekLimits} from './vs-daily-limits.mjs?v=1';
import {replyButton,replyTrainingButton} from './member-reply-button.mjs?v=1';
import {renderReview,manifestReader} from './train-review.mjs?v=options-1';
import {renderTrainStats} from './train-stats.mjs?v=options-1';
import {conductorKey,setGift,editGift} from './train-gifts.mjs?v=1';
import {trainToday,editDepartures,departureIndex,departureTime,customTimes,departureDay,departureSlot,byDeparture,mixedTimes} from './train-departures.mjs?v=times-1';
import {initialSeat,setDraftVip,vipField,isStandout,standoutCaption,standoutChoices} from './train-ledger.mjs?v=swaps-1';
import {awardsWarning,previousStandouts,suggestedAwards,refreshTurnDates,applyAwardReason} from './train-awards-picker.mjs?v=save-award-1';
import {saveTrainSetting,settingsAvailable,leadershipRoster,leadershipEditor} from './train-settings.mjs?v=swaps-1';
import {mountMemberRuleGuide} from './member-rule-guide.mjs?v=zh-1';
import {awardsHolds,blockedAward,inLeadershipRotation,weekendTurn,weekdayAward,AWARDS_PLAN,weekendSwap,awardSuggestion,fillPerformanceAwards,saveWeekScore,conserveResult,conserveReview,previousVsPlan,trainAwardMode} from './train-awards-plan.mjs?v=rotation-vip-1';
import {appendAbsenceFlag} from './member-absence-flags.mjs?v=20261206';
import {normalizeTrainRows,trainKey,trainLabel,trainRowLabel,isGoldenHammer} from './train-schedule.mjs?v=golden-hammer-1';
import {withDefaultVips,rotationQueue,fillRotation,rotationWarning,qualifiedHold} from './train-rotation.mjs?v=protection-1';
import {buildTrainMessage,departureFor} from './train-messages.mjs?v=times-1';
import {renderTrainHistory} from './train-history.js?v=portal-theme-1';
import {completionControl,rotationCompletionCandidates} from './train-attendance.mjs?v=swaps-1';
import {createTrainTour} from './train-tour.mjs?v=options-1';
import {createCrewPortraits} from './train-portraits.mjs?v=1';

const days=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const e=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
// Decorative icons accompany the visible award names; selection remains text-based.
function awardIcon(row){
 const shapes={
  hammer:[['path',{d:'M4 3h14v6H4zM9 9v12h4V9',transform:'rotate(-35 12 12)'}]],
  trophy:[['path',{d:'M7 4h10v5a5 5 0 0 1-10 0V4ZM7 6H3v2a4 4 0 0 0 4 4m10-6h4v2a4 4 0 0 1-4 4M12 14v6M8 21h8'}]],
  coins:[['ellipse',{cx:12,cy:5,rx:8,ry:3}],['path',{d:'M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6'}]],
  star:[['path',{d:'m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z'}]],
  dice:[['rect',{x:3,y:3,width:18,height:18,rx:3}],...[[8,8],[16,8],[12,12],[8,16],[16,16]].map(([cx,cy])=>['circle',{cx,cy,r:1,fill:'currentColor',stroke:'none'}])],
  shield:[['path',{d:'m12 3 8 3v5c0 4.8-4.5 8.3-8 10-3.5-1.7-8-5.2-8-10V6ZM8 12l3 3 5-6'}]]
 };
 const kind=isGoldenHammer(row)?'hammer':row.slot===1?['trophy','coins','star','dice','star','shield','shield'][row.day]:null;
 if(!kind)return null;
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
 for(const [key,value] of Object.entries({viewBox:'0 0 24 24',width:'24',height:'24',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',focusable:'false',class:'train-award-icon'+(kind==='hammer'?' is-golden':'')}))svg.setAttribute(key,value);
 for(const [tag,attributes] of shapes[kind]){const shape=document.createElementNS(ns,tag);for(const [key,value] of Object.entries(attributes))shape.setAttribute(key,String(value));svg.append(shape);}return svg;
}
export const shift=(date,n)=>new Date(Date.parse(date+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
export function eligible(player,date,rows=[],history=[],cooldownDays=14){
 return !rows.some(r=>Number(r.slot??1)===1&&r.playerKey===player.key)
  &&!cooldownInfo(player.key,date,history,cooldownDays);
}
export function cooldownInfo(key,date,history=[],cooldownDays=14){
 if(weekendTurn({date}))return null;
 const r=history.filter(r=>weekdayAward(r)&&r.playerKey===key&&['scheduled','completed','recorded'].includes(r.status)
  &&Math.abs((new Date(date)-new Date(r.date))/86400000)<cooldownDays).sort((a,b)=>b.date.localeCompare(a.date))[0];
 return r?{date:r.date,until:shift(r.date,cooldownDays),future:r.date>date}:null;
}
const dateLabel=date=>new Date(date+'T00:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
function monday(value=trainToday()){
 const d=new Date(value+'T00:00:00Z');
 d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);
 return d.toISOString().slice(0,10);
}
export function setupTrains({canReviewTrainEvidence=()=>false,call,onTabChange,openProfile,loadRoster}){
 return mountTrains({canReviewTrainEvidence,root:document.querySelector('[data-section=trains]'),call,onTabChange,openProfile,loadRoster});
}

function mountTrains({canReviewTrainEvidence=()=>false,root,call,onTabChange,openProfile,practice,loadRoster}){
 const crew=createCrewPortraits(loadRoster);
 let guide,starRequest,selectedSeat;
 const shortlistStates=new Map();
 const banView={};
 let previousPlan='unset',limits,serviceByKey=new Map(),planChange=0,autoPreview=false;
 const suggestedNotes=new WeakMap();
 const reasonText=row=>row.selectionSource==='suggested-award'?(window.NovaHubI18n?.t(row.reason)||row.reason):row.reason;
 const loadStars=()=>practice?Promise.resolve(null):starRequest??=previousStandouts(call,week).catch(error=>{starRequest=null;throw error;});
 if(!root)return;
 const query=new URLSearchParams(location.search);
 const legacyReport=query.get('trainTab')==='Stats'&&query.get('report')==='cargo';
 const startTab=legacyReport?'History':query.get('trainTab');
 let reviewStart=legacyReport?'visual':startTab==='History'?query.get('review'):null;
 let savingSettings=false,reading=false,readFailure=null;
 let week=monday(),data={},draft=null,savedDraft=null,dirty=false,busy=false,loading=0,tab=!practice&&(['Rules','Settings'].includes(startTab)||['History','Stats'].includes(startTab))?startTab:'Schedule',editing=false;
 const button=(label,fn,cls)=>{const b=e('button',label,cls);b.type='button';b.onclick=fn;return b;};
 const field=(label,options,value,onchange)=>{const wrap=e('label'),title=e('span',label),input=e('select');input.setAttribute('aria-label',label);for(const [key,name] of options){const o=e('option',name);o.value=key;input.append(o);}input.value=value??'';input.onchange=()=>onchange(input.value);wrap.append(title,input);return {wrap,input};};
 const lookup=key=>data.players?.find(p=>p.key===key);
 const vipLabel=row=>{
  const name=e('span',row.vipPlayerKey?playerName(row.vipPlayerKey,row.vipName):'Not assigned');
  if(row.vipPlayerKey)name.translate=false;
  return name;
 };
 function updateStatus(badge,row){
  const status=row.playerKey?row.status:'unassigned';
  badge.dataset.status=status;
  badge.title=({completed:'Completed',scheduled:'Scheduled','no-show':'No-show',excused:'Excused'})[status]||'Unassigned';
  badge.setAttribute('aria-label',badge.title);
  badge.textContent=({completed:'✓','no-show':'!',excused:'−'})[status]||'';
 }
 const playerName=(key,fallback)=>lookup(key)?.name||fallback||'To be announced';
 const conductorName=row=>playerName(conductorKey(row),row.giftName||row.currentName||row.name);
 const giftLine=row=>{
  const line=e('small',null,'train-gift-line'),name=e('bdi',playerName(row.playerKey,row.name));
  name.translate=false;line.append(e('span','Gift from'),' · ',name);return line;
 };
 const playerOptions=(players,empty='Choose conductor')=>[['',empty],...players.map(p=>[p.key,p.name])];
 const legacyHold=h=>qualifiedHold(h)&&(!Array.isArray(data.rotationPenalties)||h.week<"2026-12-28");
 const context=()=>({limits,published:data.published,awardBans:data.awardBans||[],rotationPenalties:data.rotationPenalties||[],lastSaveWeek:data.lastSaveWeek,players:data.players||[],order:data.rotationOrder||[],holdOver:(data.holdOver||[]).filter(legacyHold),today:data.trainToday,history:data.history||[],startDate:data.rotationStart||'2026-12-07',week});
 const overLabel='One isolated VS or donation violation brings a warning. Repeated violations move you to the back of the queue once that week and suspend all Awards Trains for 7, 14 or 21 days from Monday.';
 const legacyLabel='Two unprotected days over the daily VS maximum in one Save or Win (conserve) week move you to the back of the 06:00 train queue for one rotation. Existing bookings stand. The delay starts at your next regular turn.';
 const protectedTurn='Keep that week’s booking. At your next regular turn, move to the back for one full rotation.';
 const turnNote=over=>over.policy==='eligibility'?overLabel:over.protected?protectedTurn:'Check this turn and reassign it to the next member in the queue.';
 const policyReason=reason=>({'vs-over':'VS above the limit','vs-under':'VS below the minimum','donations-under':'Donations below the minimum',performance:'Performance'}[reason]||'Train rotation');
 const overScores=over=>over.policy==='eligibility'?policyReason(over.reason):dateLabel(over.firstDate)+' · '+Number(over.firstScore).toLocaleString()+' VS / '+dateLabel(over.date)+' · '+Number(over.score).toLocaleString()+' VS';
 function overBadge(event,row){
  const label=event.policy==='eligibility'?'HOLD':'OVER';
  const badge=e('span',label,'vs-over-badge');
  badge.title=overScores(event);
  badge.translate=false;
  // The VS warning belongs to the turn owner, even if another player conducts.
  if(row?.giftPlayerKey){
   const owner=playerName(event.playerKey||row.playerKey,row.name);
   badge.replaceChildren(e('bdi',owner),' · '+label);
   badge.title=owner+' · '+badge.title;
  }
  return badge;
 }
 const warningFor=(row,rows)=>rotationWarning(row,{...context(),rows});
 function awardWarningFor(row){
  if(row.slot!==1||!row.playerKey)return;
  const ctx=context(),held=awardsHolds(ctx,row.day);
  if(blockedAward(row,ctx,held))return awardsWarning({restricted:true});
  const prior=held.get(String(row.playerKey));
  if(prior&&!prior.restricted)return awardsWarning(prior);
 }
 const displayRows=()=>editing||!data.published?draft.rows:normalizeTrainRows(data.published.rows);
 const changed=()=>{dirty=true;autoPreview=false;
  const indicator=body.querySelector('.train-planner-state');if(indicator)indicator.textContent='Unsaved changes';
  state.textContent='Unsaved changes';state.dataset.state='dirty';for(const action of root.querySelectorAll('.train-completion-action:not(:disabled)')){action.disabled=true;action.title='Save or publish your edits before recording attendance.';action.nextElementSibling.textContent=action.title;}};
 const announce=(text,error=false)=>{message.textContent=text;message.classList.toggle('is-error',error);};
 const heading=e('header',null,'train-workspace-heading'),title=e('h1','Alliance trains');
 const heroActions=e('div',null,'train-hero-actions');heroActions.append(button('Train tutorial',()=>tour.start(),'train-tour-start'),button('Jump to today',async()=>{if(savingSettings)return;if(dirty){announce('Save or discard your edits before jumping to today.',true);return;}tab='Schedule';editing=false;await navigate(monday());
  if(!draft||reading||readFailure)return;
  const today=displayRows().find(r=>shift(week,departureDay(r))===data.trainToday);
  if(today){selectedSeat=trainKey(today);paint();}
  const mobile=body.querySelector('.tl-phone-nav');
  (mobile?.getClientRects().length?mobile:root.querySelector('[data-train-date="'+data.trainToday+'"]'))?.scrollIntoView({block:'start'});},'train-today-link'));
 const art=e('img',null,'train-hero-art');if(!practice)art.src='https://join1616.com/S5bg/assets/133.webp';art.alt='';art.width=640;art.height=320;art.decoding='async';
 if(!practice)heroActions.prepend(replyButton(call,'trains'),replyTrainingButton('trains'));
 heading.append(art,title,heroActions);
 const controls=e('div',null,'train-week-controls'),date=e('input');date.type='date';date.value=week;date.setAttribute('aria-label','Schedule week');date.onchange=()=>navigate(monday(date.value));
 controls.dataset.tour='week';const range=e('strong'),state=e('span',null,'train-save-state');controls.append(button('← Previous week',()=>navigate(shift(week,-7))),date,button('Next week →',()=>navigate(shift(week,7))),button('This week',()=>navigate(monday())),button('Reload',()=>navigate(week)),range,state);
 const nav=e('nav',null,'train-workspace-tabs');nav.setAttribute('aria-label','Train workspace');const body=e('div',null,'train-workspace-body'),message=e('p',null,'train-workspace-status');message.setAttribute('role','status');
 const trainTabs=['Schedule','Rotation queue','History','Stats','Rules','Messages','Settings'];
 const openPlayer=(p,overview=false)=>openProfile?openProfile(p,overview):window.dispatchEvent(new CustomEvent('nova-train-player',{detail:p}));

 let loadManifest;
 const sectionPicker=e('select',null,'train-section-picker');
 sectionPicker.setAttribute('aria-label','Train workspace');
 const changeTab=label=>{
  if(savingSettings||(tab===label&&tab!=='History')){sectionPicker.value=tab;return;}
  tab=label;
  paint();
 };
 for(const label of trainTabs){
  sectionPicker.append(new Option(label,label));
  const item=button(label,()=>changeTab(label));
  item.dataset.trainTab=label;
  nav.append(item);
 }
 sectionPicker.onchange=()=>changeTab(sectionPicker.value);
 if(!practice)heading.insertBefore(sectionPicker,heroActions);
 const todaySpotlight=e('section',null,'train-today-spotlight');todaySpotlight.setAttribute('aria-label','Today’s conductors');todaySpotlight.hidden=true;
 root.replaceChildren(heading,todaySpotlight,nav,controls,message,body);
 // The tutorial gets a separate renderer, sample rows and no live API or global listeners.
 if(practice){
  week=practice.week;
  acceptResult(practice);
  data.published=structuredClone(draft);
  // A settings input can submit its form on Enter, even with the other
  // controls inert. Sample edits never submit or invoke site actions.
  root.addEventListener('submit',event=>{event.preventDefault();event.stopPropagation();},true);
  // Guided history uses only synthetic journeys and never invokes the Hub API.
  return ({page='Schedule',edit=false,seat='0-1',gifted=false,review,details=false})=>{
   root.classList.toggle('tg-menu',page==='Menu');
   if(page==='Menu'){
    body.replaceChildren();
    for(const item of nav.children)item.removeAttribute('aria-current');
    return;
   }
   if(review){
    const panel=e('div',null,'train-history train-stats tr-history');
    body.replaceChildren(panel);
    return renderReview(panel,{e,button,initial:review,practice:true,today:week,
     loadManifest:async()=>({trips:practice.trips}),openPlayer:()=>{},records:()=>{}});
   }
   setGift(data.published.rows[0],gifted?lookup('demo-14'):null);
   tab=page;
   editing=edit;
   selectedSeat=seat;

   // Show attendance actions even if another exercise changed the sample draft.
   dirty=false;
   const ready=paint();

   return ready;
  };
 }
 const tour=createTrainTour({
  renderSample:(root,practice)=>mountTrains({root,practice}),
  practiceGift:(sample,done)=>editGift({row:sample.published.rows[0],players:sample.players,
   when:trainRowLabel(sample.published.rows[0]),cooldownDays:14,e,button,practice:done}),
  practiceSwap:(sample,done)=>editDepartures({...sample,today:sample.week,e,button,trainLabel,practice:done}),
  week:()=>week
 });
 async function navigate(next){if(busy||savingSettings){date.value=week;return;}if(dirty&&!confirm('Discard unsaved train changes?')){date.value=week;return;}if(next!==week)selectedSeat=null;week=next;date.value=week;await load();}
 function trainPlayers(players){
  const roster=leadershipRoster(players||[],data.leadershipOverrides,data.leadershipOrder,week);
  for(const p of roster)if(serviceByKey.has(String(p.key)))p.scoreService=serviceByKey.get(String(p.key));
  return roster;
 }
 function acceptResult(result){
  shortlistStates.clear();
  crew.reset(result.players||[]);loadManifest=practice?undefined:manifestReader(call);
  data=result;data.players=trainPlayers(data.players);
  const saved=data.draft||data.published;
  draft={...saved,schemaVersion:2,rows:withDefaultVips(normalizeTrainRows(saved?.rows||[]),data.defaultVipPlayerKey,data.vipSupported&&week>=data.rotationStart)};
  savedDraft=data.draft?structuredClone(draft):null;
  draft.mode=trainAwardMode(previousPlan,saved?.mode);
  autoPreview=false;
  dirty=false;
 }
 async function load(){
  starRequest=null;readFailure=null;const ticket=++loading;busy=reading=true;
  date.disabled=true;
  announce('Loading train schedule…');paint();
  try{
   const result=await call({action:'train-load',week});
   if(ticket!==loading)return;
   if(result?.allowed===false)throw Object.assign(Error('This section could not be opened.'),{status:403});
   if(!Array.isArray(result?.players)||result.error||(result.week&&result.week!==week))throw Error('This section could not be opened.');
   const plan=await previousVsPlan(call,week,result.previousVsPlan);
   if(ticket!==loading)return;
   // The existing portrait roster includes the same service dates as the VS board.
   const roster=!result.previousVsPlan&&plan?.mode!=='win'&&loadRoster?await loadRoster().catch(()=>[]):[];
   if(ticket!==loading)return;
   serviceByKey=new Map(roster.filter(p=>p.scoreService).map(p=>[String(p.key),p.scoreService]));
   previousPlan=plan?.mode??null;limits=plan?.limits;
   acceptResult(result);planChange=0;
   if(!data.published)editing=true;
   let note='';
   if(!data.draft&&!data.published&&data.vipSupported){
    const auto=fillPerformanceAwards(draft.rows,{...context(),cooldownDays:data.cooldownDays,mode:draft.mode});
    draft.rows=auto.rows;dirty=auto.filled>0;autoPreview=true;
    note=(auto.filled?'Previous-week performance awards filled. Review and save the draft. ':'')+auto.notes.join(' ');
   }else if(data.draft&&!data.published){
    const result=refreshRecommendations();
    dirty=result.updated;note=result.note;
   }
   reading=false;announce(note);paint();return true;
  }catch(error){
   if(ticket!==loading)return;
   // A tab switch must never restore the previous week's people or actions.
   shortlistStates.clear();banView.week=null;banView.query='';data={};draft=savedDraft=selectedSeat=null;dirty=editing=autoPreview=false;
   planChange=0;serviceByKey.clear();crew.reset([]);loadManifest=undefined;
   reading=false;readFailure=error;announce(error.message,true);paint();
  }
  finally{if(ticket===loading){busy=reading=false;date.disabled=false;}}
 }
 function paintToday(){
  todaySpotlight.replaceChildren();todaySpotlight.hidden=!data.trainToday;if(!data.trainToday)return;
  const rows=data.trainToday>=week&&data.trainToday<=shift(week,6)?normalizeTrainRows(data.published?.rows||[]).filter(r=>shift(week,departureDay(r))===data.trainToday):(data.history||[]).filter(r=>(r.week&&r.departureIndex!=null?shift(r.week,departureDay(r)):r.date)===data.trainToday);
  const header=e('div',null,'train-today-heading'),title=e('div');title.append(e('span','ON THE RAILS TODAY','train-today-eyebrow'),e('h2','Today’s conductors'));
  const day=e('time',dateLabel(data.trainToday),'train-today-date');day.dateTime=data.trainToday;header.append(title,day);
  const cards=e('div',null,'train-today-seats');
  for(const [slot,label] of [[1,'Awards Train'],[2,'Alliance Rotation Train']]){
   const row=rows.find(r=>departureSlot(r)===slot&&r.trainType!=='purchased'),card=e('div',null,'train-today-seat');card.dataset.slot=row?.slot??slot;
   card.append(e('span',(row?trainLabel(row):label)+(isGoldenHammer(row||{slot,date:data.trainToday})?' · Golden Hammer Award':''),'train-today-type'),e('small',departureFor(row||slot),'train-today-type'),e('strong',row?.playerKey?conductorName(row):'To be announced','train-today-name'));cards.append(card);
  }
  todaySpotlight.append(header,cards);
 }
 function paint(){
  sectionPicker.value=tab;
  root.classList.toggle('tl-schedule',tab==='Schedule');
  onTabChange?.(tab);
  controls.hidden=tab==='Settings'||tab==='Stats'||tab==='History';
  range.textContent=dateLabel(week)+' – '+dateLabel(shift(week,6));
  delete body.dataset.tour;for(const b of nav.children)b.setAttribute('aria-current',b.dataset.trainTab===tab?'page':'false');body.replaceChildren();
  todaySpotlight.removeAttribute('aria-busy');
  if(reading||readFailure){
   state.replaceChildren();delete state.dataset.state;
   todaySpotlight.hidden=tab!=='Schedule';
   const header=e('div',null,'train-today-heading');
   header.append(e('h2','Today’s conductors'));
   if(reading){
    todaySpotlight.setAttribute('aria-busy','true');
    todaySpotlight.replaceChildren(header,e('div',null,'train-today-seats'));
   }else{
    todaySpotlight.replaceChildren(header,e('span','Unavailable'));
    if(![401,403].includes(readFailure.status))body.append(button('Retry loading',load));
   }
   return;
  }
  if(controls.hidden)todaySpotlight.hidden=true;else paintToday();
  state.textContent=dirty?'Unsaved changes':data.published?'Published schedule'+(JSON.stringify(data.draft)!==JSON.stringify(data.published)?' · separate draft saved':''):savedDraft?'Draft saved · not published':'New draft';state.dataset.state=dirty?'dirty':data.published?'published':'draft';
  if(!draft)return;
  if(tab==='Rules'){paintRules();return;}
  if(tab==='Stats'){
   const panel=e('div',null,'train-history train-stats');
   body.append(panel);
   if(practice)return renderTrainStats(panel,{loadManifest:async()=>({trips:practice.trips}),data,openPlayer:()=>{},e});
   renderTrainStats(panel,{loadManifest,data,openPlayer,e});
   return;
  }
  if(tab==='History'){
   body.dataset.tour='history';
   const records=(panel,manifest,onCargo)=>{
    renderHoldHistory(panel);
    renderTrainHistory(panel,data.history||[],openPlayer,undefined,manifest,onCargo);
   };
   if(practice){records(body);return;}
   const panel=e('div',null,'train-history train-stats tr-history');
   body.append(panel);
   renderReview(panel,{e,button,loadManifest,openPlayer,records,initial:reviewStart,
    today:data.trainToday,profile:key=>call({action:'profile',playerKey:key})});
   reviewStart=null;
   return;
  }
  if(tab==='Rotation queue'){paintQueue();return;}if(tab==='Messages'){paintMessages();return;}if(tab==='Settings'){paintSettings();return;}
  const rows=displayRows(),assigned=rows.filter(r=>r.playerKey),completed=assigned.filter(r=>r.status==='completed').length;
  const toolbar=e('div',null,'train-view-toolbar'),toolbarCopy=e('div');toolbarCopy.append(e('h2',editing?'Plan this week':'Weekly schedule'),e('p',editing?'Save draft keeps edits private. Publish updates the member Passport after review.':'Conductors, VIPs and attendance at a glance.','train-help'));
  const viewAction=button(editing?'Back to schedule':'Edit train conductors',()=>{if(editing&&dirty){announce('Save or discard your edits before leaving the planner.',true);return;}editing=!editing;paint();},'train-edit-toggle');
  const viewActions=e('div',null,'train-view-actions'),promo=button('Export week image',async()=>{
   if(promo.disabled)return;promo.disabled=true;promo.setAttribute('aria-busy','true');
   try{const {openTrainPromo}=await import('./train-promo-export.mjs?v=times-1');await openTrainPromo({week,published:data.published,players:data.players},{opener:promo});}
   catch(error){announce(error.message,true);}finally{promo.disabled=!data.published;promo.removeAttribute('aria-busy');}
  },'train-export-week');promo.disabled=!data.published;promo.title=data.published?'Preview both published trains as a PNG.':'Publish this week’s schedule before exporting.';
  const times=button('Edit departure times',()=>{
   if(busy)return;
   const revision=data.revision,chosenWeek=week,request=loading,original=data;
   editDepartures({rows,week,today:data.trainToday,players:data.players,editing,e,button,trainLabel,canRetime:data.departureTimesSupported,save:async (departures,departureTimes)=>{
    const current=()=>week===chosenWeek&&data===original&&loading===request&&data.revision===revision;
    if(!current())throw Error('Another leader updated this week. Reload before saving');
    if(editing){
     draft.rows.forEach((r,i)=>{r.departureIndex=departures[i];if(departureTimes)r.departureTime=departureTimes[departures[i]];});
     changed();paint();return;
    }
    const result=await call({action:'train-publish',week,revision,departures,...(departureTimes?{departureTimes}:{})});
    if(!current())return;
    if(!result||result.error||result.allowed===false||!Array.isArray(result.players)||!Array.isArray(result.published?.rows)||(result.week&&result.week!==chosenWeek))
     throw Error('Could not open the schedule.');
    const published=normalizeTrainRows(result.published.rows);
    if(published.some((row,i)=>departureIndex(row)!==departures[i]||(departureTimes&&departureTime(row)!==departureTimes[departures[i]])))
     throw Error('Another leader updated this week. Reload before saving');
    acceptResult(result);paint();announce('Departure times published.');
   }});
  },'train-edit-toggle');
  times.dataset.tour='times';
  viewAction.dataset.tour='conductors';
  const autofill=button('Autofill schedule',autofillSchedule,'train-primary train-week-fill');
  autofill.dataset.tour='autofill';
  autofill.title='Fill open Awards and Rotation seats in the private draft. Existing assignments stay in place.';
  viewActions.append(autofill);
  if(!editing||data.published)viewActions.append(viewAction);
  if(data.departuresSupported)viewActions.append(times);
  viewActions.append(promo);toolbar.append(toolbarCopy,viewActions);body.append(toolbar);
  if(!practice)mountTrainBans(body,{data,week,openPlayer,state:banView,
   rotationQueue:rotationQueue({...context(),asOf:serverDay()})});
  paintVsSummary();
  if(editing)paintPlanner();
  else if(data.published&&data.draft&&JSON.stringify(data.draft)!==JSON.stringify(data.published)){const note=e('div',null,'train-draft-notice');note.append(e('span','A private draft has changes waiting for review.'),button('Review draft',()=>{editing=true;paint();}),button('Publish',()=>{editing=true;paint();save(true);},'train-primary'));body.append(note);}
  const summary=e('div',null,'tl-summary');summary.dataset.tour='overview';
  summary.append(e('strong',completed+' / '+assigned.length+' completed'),e('span',(14-assigned.length)+' conductor '+(14-assigned.length===1?'seat':'seats')+' still open'));
  const footer=e('div',null,'tl-footer');
  if(data.defaultVipPlayerKey){
   const name=e('strong',playerName(data.defaultVipPlayerKey));name.translate=false;
   const defaultSeat=e('span',null,'tl-default');
   defaultSeat.append(e('span','DEFAULT VIP'),' ',name);summary.append(defaultSeat);
  }
  if(!editing){const due=rotationCompletionCandidates(rows,{week,today:data.trainToday,published:data.published,supported:data.quickCompletionSupported,dirty}),bulkAction=e('div',null,'train-completion');bulkAction.dataset.tour='attendance';const bulkButton=button('Confirm all completed'+(due.length?' ('+due.length+')':''),()=>confirmRotationCompletion(),'train-completion-action');bulkButton.dataset.rotationComplete='true';bulkButton.disabled=!due.length;bulkAction.append(bulkButton,e('small',due.length?due.length+' scheduled through today · review before saving':'No scheduled Rotation trains to confirm through today'));footer.append(bulkAction);}
  if(!selectedSeat)selectedSeat=initialSeat([...rows].sort(byDeparture),week,data.trainToday);
  const ledger=e('section',null,'tl-ledger'),table=e('div',null,'tl-week');
  const roles=e('span',null,'tl-roles');
  roles.append(e('span','Conductor','tl-cap'),e('span','VIP','tl-crown'));
  summary.prepend(roles);
  ledger.setAttribute('aria-label','Weekly train schedule');
  const varied=customTimes(rows),swapped=mixedTimes(rows);
  const head=e('div',null,'tl-row tl-head');
  head.append(e('span','Day'));
  for(const slot of [1,2]){
   const column=e('div',null,slot===2?'tl-rotation':'tl-awards');
   if(varied)column.append(e('strong',swapped?'Server time':trainLabel({slot})));
   else if(swapped)column.append(e('strong',departureFor(slot)));
   else column.append(e('strong',trainLabel({slot})),e('small',departureFor(slot)));
   head.append(column);
  }
  table.append(head);
  for(let day=0;day<7;day++){
   const trainDate=shift(week,day),line=e('div',null,'tl-row'),dateBox=e('div',null,'tl-day');
   line.dataset.trainDate=trainDate;
   const when=e('time',new Date(trainDate+'T00:00Z').toLocaleDateString(document.documentElement.lang||'en',{day:'numeric',month:'short',timeZone:'UTC'}));
   when.dateTime=trainDate;when.translate=false;
   dateBox.append(e('strong',days[day]),when);
   if(trainDate===data.trainToday){line.classList.add('tl-today');dateBox.append(e('b','Today'));}
   line.append(dateBox);
   for(const row of rows.filter(r=>departureDay(r)===day).sort(byDeparture)){
    const key=trainKey(row),cell=e('div',null,'tl-cell');
    cell.dataset.seat=key;
    const weekend=row.slot===1&&weekendTurn(row);
    if(weekend)cell.classList.add('tl-leadership');
    const pick=button('',event=>openSeat(row,false,event.pointerType),'tl-pick');
    pick.setAttribute('aria-pressed',String(key===selectedSeat));
    const name=e('strong',row.playerKey?conductorName(row):'Choose conductor','tl-name');
    if(row.playerKey)name.translate=false;
    const badge=e('span',null,'tl-mark');
    badge.setAttribute('role','img');updateStatus(badge,row);
    const info=e('span',null,'tl-award');
    const copy=e('span',null,'tl-award-copy');
    copy.append(e('span',(mixedTimes(rows)?trainLabel(row)+' · ':'')+row.award,'tl-category'));
    const over=warningFor(row,rows);
    if(row.giftPlayerKey)copy.append(e('span','Gifted','tl-exempt'));
    if(over)copy.append(overBadge(over,row));
    if(weekend)copy.append(e('span','1 per week','tl-exempt'));
    info.append(copy);updateCaption(row,info);
    const identity=e('span',null,'tl-identity');
    if(varied)identity.append(e('time',departureTime(row),'tl-departure'));
    identity.append(name,info);
    if(row.playerKey)identity.append(e('span',editing?'Edit seat':'View details','tl-seat-action'));
    pick.append(crew.portrait(row,name.textContent),identity,badge);
    const vip=button('',event=>openSeat(row,true,event.pointerType),'tl-vip');
    vip.disabled=!data.vipSupported;
    const guest=vipLabel(row);guest.className='tl-guest';
    vip.append(crew.portrait(row,guest.textContent,true),e('b','VIP','tl-accessible'),guest);
    if(data.vipSupported){
     vip.title='Edit VIP · '+trainRowLabel(row);
     vip.append(e('span','Edit','tl-accessible'));
    }
    cell.append(pick,vip);line.append(cell);
   }
   table.append(line);
  }
  const active=rows.find(r=>trainKey(r)===selectedSeat);
  const preview=e('aside',null,'tl-preview');
  preview.style.setProperty('--tl-row',String(departureDay(active)+3));
  preview.append(scheduleCard(active));
  ledger.append(table,preview);
  body.append(summary);
  if(!practice)body.append(phoneNavigator(rows,active));
  body.append(ledger,footer);
  crew.hydrate(ledger);
 }
 function phoneNavigator(rows,active){
  const nav=e('nav',null,'tl-phone-nav'),dates=e('div',null,'tl-phone-days'),trains=e('div',null,'tl-phone-trains');
  nav.setAttribute('aria-label','Weekly train schedule');
  const current=departureDay(active);
  function go(row,selector){
   selectedSeat=trainKey(row);
   paint();
   body.querySelector(selector)?.focus({preventScroll:true});
  }
  for(let day=0;day<7;day++){
   const group=rows.filter(r=>departureDay(r)===day);
   const next=group.find(r=>r.slot===active.slot)||group.find(r=>departureSlot(r)===departureSlot(active))||group[0];
   const date=new Date(shift(week,day)+'T00:00Z');
   const open=group.filter(r=>!r.playerKey).length;
   const b=button('',()=>go(next,'[data-phone-day="'+day+'"]'));
   b.dataset.phoneDay=day;b.setAttribute('aria-pressed',String(day===current));
   b.setAttribute('aria-label',dateLabel(shift(week,day))+' · '+open+' open seats');
   b.append(e('span',date.toLocaleDateString(document.documentElement.lang||'en',{weekday:'short',timeZone:'UTC'})),e('strong',String(date.getUTCDate())));
   if(open)b.classList.add('has-open');
   dates.append(b);
  }
  for(const row of rows.filter(r=>departureDay(r)===current).sort(byDeparture)){
   const key=trainKey(row);
   const b=button('',()=>go(row,'[data-phone-seat="'+key+'"]'));
   b.dataset.phoneSeat=key;b.setAttribute('aria-pressed',String(key===selectedSeat));
   const name=e('span',row.playerKey?conductorName(row):'Unassigned');if(row.playerKey)name.translate=false;
   b.append(e('strong',row.slot===1?'Awards':'Rotation'),' · '+departureTime(row),name);
   trains.append(b);
  }
  nav.append(dates,trains);return nav;
 }
 function updateCaption(row,info=body.querySelector('[data-seat="'+trainKey(row)+'"] .tl-award')){
  const caption=standoutCaption(row);
  info.querySelector('.tl-brief')?.remove();
  if(!caption)return;
  const brief=e('span',caption,'tl-brief');
  info.querySelector('.tl-award-copy').append(brief);
 }
 function openSeat(row,vip=false,pointerType){
  selectedSeat=trainKey(row);
  const choosing=!vip&&!row.playerKey;
  if(vip||choosing)editing=true;
  paint();
  const target=body.querySelector(vip?'.tl-preview [data-vip]':'.tl-cell[data-seat="'+selectedSeat+'"] .tl-pick');
  if(pointerType==='touch'||pointerType==='pen'){
   const tapped=body.querySelector('.tl-cell[data-seat="'+selectedSeat+'"] '+(vip?'.tl-vip':'.tl-pick'));
   tapped?.classList.add('tl-reveal');
   setTimeout(()=>tapped?.classList.remove('tl-reveal'),1800);
  }
  target?.focus({preventScroll:true});
  const preview=body.querySelector('.tl-preview');
  const rect=preview.getBoundingClientRect();
  if(rect.top<0||rect.top>innerHeight-180||vip)preview.scrollIntoView({block:'start'});
 }
 function editVip(row,key){
  if(!setDraftVip(draft.rows,row,key,data.players||[]))return;
  selectedSeat=trainKey(row);editing=true;changed();paint();
  body.querySelector('.tl-preview [data-vip]')?.focus({preventScroll:true});
 }
 function paintVsSummary(){
  const panel=e('section',null,'train-vs-summary');
  panel.dataset.tour='planning';panel.dataset.mode=draft.mode;
  const strategies={hold:'Save week',conserve:'Win (conserve)',win:'Win (push)'};
  const title=e('div',null,'train-vs-label');
  const confirmed=Object.hasOwn(strategies,previousPlan);
  title.append(e('span',confirmed?'Previous week’s VS strategy':'VS strategy for this draft'),
   e('small',dateLabel(shift(week,-7))+' – '+dateLabel(shift(week,-2))));
  panel.append(title);
  if(!confirmed&&editing){
   const strategy=field('Previous week’s VS strategy',[...Object.entries(strategies),...(draft.mode==='manual'?[['manual','Not set']]:[])],draft.mode,value=>{
    draft.mode=value;
    const result=refreshRecommendations();
    changed();paint();announce(result.note||'Strategy updated. Use Autofill schedule for open seats.');
   });
   strategy.wrap.className='train-strategy';title.append(strategy.wrap);
  }else title.append(e('strong',strategies[draft.mode]||'Not set'));
  if(previousPlan===null)title.append(e('small','Saved plan unavailable.','train-warning'));
  if(strategies[draft.mode]){
   const rules=weekLimits(limits)[draft.mode];
   const grid=e('table',null,'train-vs-limits');
   grid.setAttribute('aria-label',confirmed?'Daily VS limits':'Draft daily VS limits');
   const headings=e('tr'),low=e('tr'),high=e('tr');
   headings.append(e('td',''));
   for(const [line,label] of [[low,'Min'],[high,'Max']]){
    const th=e('th',label);th.scope='row';line.append(th);
   }
   rules.forEach(({min,max},i)=>{
    const th=e('th',new Date(shift(week,i-7)+'T00:00Z').toLocaleDateString(document.documentElement.lang||'en',{weekday:'short',timeZone:'UTC'}));
    th.scope='col';headings.append(th);
    low.append(e('td',pointLabel(min)));
    high.append(e('td',max===null?'No cap':pointLabel(max)));
   });
   grid.append(headings,low,high);panel.append(grid);
  }
  body.append(panel);
 }
 function paintPlanner(){
  const actions=e('div',null,'train-schedule-actions');
  actions.append(e('span',dirty?'Unsaved changes':'Private draft','train-planner-state'),button('Discard edits',()=>{acceptResult(data);editing=!data.published;paint();announce('Unsaved edits discarded.');}),button('Save draft',()=>save(false)),button('Publish',()=>save(true),'train-primary'));body.append(actions);
 }

 function changeGift(row){
  if(busy||practice)return;
  const revision=data.revision,chosenWeek=week;
  const ctx=context(),held=awardsHolds(ctx,row.day);
  const allowed=key=>!blockedAward({...row,giftPlayerKey:key},ctx,held);
  editGift({row,players:data.players.filter(p=>p.key===row.playerKey||p.key===row.giftPlayerKey||allowed(p.key)),editing,cooldownDays:data.cooldownDays,button,e,
   when:dateLabel(shift(week,departureDay(row)))+' · '+departureFor(row),
   save:async recipientKey=>{
    if(chosenWeek!==week||data.revision!==revision)throw Error('Another leader updated this week. Reload before saving');
    if(recipientKey&&blockedAward({...row,giftPlayerKey:recipientKey},context()))throw Error('Ineligible for this Awards Train.');
    if(editing){setGift(row,lookup(recipientKey));changed();paint();return;}
    if(dirty||!data.published)throw Error('Save or publish your edits before recording attendance.');
    const {day,slot,playerKey}=row;
    const result=await call({action:'train-publish',week,revision,gift:{day,slot,playerKey,recipientKey}});
    acceptResult(result);paint();announce('Published. Members can see these conductors and VIPs.');
   }});
 }
 // Leadership evidence stays out of saved reasons, messages and member responses.
 function conserveEvidence(row){
  if(canReviewTrainEvidence()!==true)return null;
  if(row.day!==0||row.slot!==1||draft.mode!=='conserve')return null;
  const p=lookup(row.playerKey),save=data.lastSaveWeek;
  const box=e('div',null,'train-help');
  const range=start=>start+' – '+shift(start,5);
  box.append(e('strong','Win (conserve) · '+range(shift(week,-7))));
  if(!p){
   box.append(e('p','Meet all six daily limits to qualify. The lowest excess above the six daily minimums in the last Save Week wins. Ties and missing evidence need review.'));
   return box;
  }
  if(saveWeekScore(p,week,limits,'conserve')===null){
   box.append(e('p','Qualification unconfirmed. Check for missing scores or a day outside the limits.','train-warning'));
   return box;
  }
  box.append(e('p',(p.name||row.name)+' met the daily limits on all six days. This week’s total does not decide the award.'));
  const result=conserveResult(p,week,limits,save);
  if(result.review||!result.qualified){
   box.append(e('p',result.review?conserveReview:'This player missed a Save Week limit. Review the selection.','train-warning'));
   return box;
  }
  const rows=displayRows().map(r=>r.day===0&&r.slot===1?{...r,playerKey:''}:r);
  const pick=fillPerformanceAwards(rows,{...context(),cooldownDays:data.cooldownDays,mode:'conserve'}).rows.find(r=>r.day===0&&r.slot===1);
  box.append(e('strong','Save Week · '+range(result.saveDate)),
   e('p','+'+result.vs.toLocaleString()+' VS above the six daily minimums combined. '+(pick?.playerKey===p.key?
    'This was the smallest excess among eligible players.':pick?.playerKey?'Another player is recommended. Check eligibility and cooldowns.':'No clear winner. Review ties, availability and missing scores.')));
  return box;
 }
 function scheduleCard(row){
  const card=e('section',null,'train-schedule-card');
  const title=e('div',null,'tl-title');title.append(e('strong',days[departureDay(row)]),e('span',departureFor(row)));
  card.append(title,e('div',trainLabel(row),'tl-section-name'));
  card.dataset.slot=row.slot;card.setAttribute('aria-label',trainRowLabel(row));if(editing&&isGoldenHammer(row))card.append(e('p','Golden Hammer Award · chosen by leadership · no Awards cooldown','train-card-note'));const caption=e('div',null,'train-assignment-caption'),awardText=e('strong',row.award),attendanceText=e('span',row.status==='scheduled'?(row.playerKey?'Scheduled':'Unassigned'):row.status);attendanceText.dataset.status=row.status;const awardTitle=e('span',null,'train-award-title'),icon=awardIcon(row);if(icon)awardTitle.append(icon);awardTitle.append(awardText);caption.append(awardTitle,attendanceText);card.append(caption);
  if(row.giftPlayerKey){
   card.append(giftLine(row));
   if(editing){const actual=e('strong',conductorName(row),'train-conductor-name');actual.translate=false;card.append(actual);}
  }
  if(data.giftsSupported&&row.playerKey&&row.status==='scheduled'&&shift(week,departureDay(row))>=data.trainToday
     &&(editing||data.published)){
   const gift=button(row.giftPlayerKey?'Edit gift':'Gift train',()=>changeGift(row),'train-gift-action');
   gift.dataset.tour='gift';card.append(gift);
  }
  const hold=awardWarningFor(row);
  if(hold)card.append(e('p',hold,'train-warning'));
  const over=warningFor(row,displayRows());
  if(over){
   const note=e('p',null,'train-warning');
   note.append(overBadge(over,row),' ',overScores(over)+' ',e('span',turnNote(over)));
   card.append(note);
  }
  if(row.slot===1&&weekendTurn(row))card.append(e('p','Leadership Rotation members can conduct one Awards Train from Monday through Sunday, including weekend turns.','train-card-note'));
  if(!editing){
   card.classList.add('is-reading');if(!row.playerKey)card.classList.add('is-unassigned');
   const conductor=e('h3',row.playerKey?conductorName(row):'To be announced','train-conductor-name');
   if(row.playerKey)conductor.translate=false;
   const lead=e('div',null,'tl-detail-person');
   lead.append(crew.portrait(row,conductor.textContent),conductor);
   card.append(lead);
   if(data.vipSupported){
    const pending=draft.rows.find(item=>trainKey(item)===trainKey(row));
    if((pending.vipPlayerKey||'')===(row.vipPlayerKey||'')){
     const guest=e('div',null,'tl-detail-person');
     guest.append(crew.portrait(row,vipLabel(row).textContent,true),vipField(row,data.players||[],key=>editVip(row,key)));
     card.append(guest);
    }else{
     const line=e('div',null,'train-vip-line');
     line.append(e('span','VIP'),vipLabel(row),button('Edit',()=>openSeat(row,true),'train-vip-edit'));
     const guest=e('div',null,'tl-detail-person');
     guest.append(crew.portrait(row,vipLabel(row).textContent,true),line);card.append(guest);
    }
   }
   const published=data.published?.rows?.find(r=>r.day===row.day&&(r.slot??1)===row.slot),completion=completionControl(row,{week,today:data.trainToday,published,supported:data.quickCompletionSupported,dirty});
   if(!completion.disabled){const quick=e('div',null,'train-completion'),complete=button(completion.label,()=>recordCompletion(row),'train-completion-action'+(row.status==='completed'?' is-undo':''));complete.setAttribute('aria-label',completion.label+' · '+trainRowLabel(row));complete.dataset.completionKey=row.day+'-'+row.slot;quick.append(complete,e('small',row.status==='completed'?'Attendance saved':'Saves immediately'));card.append(quick);}
   else card.append(e('p',!row.playerKey?'Awaiting a conductor':shift(week,departureDay(row))>data.trainToday?'Upcoming · attendance opens on the scheduled day':completion.reason,'train-card-note'));
   if(!row.playerKey){const assign=button('Assign conductor',()=>{openSeat(row);},'train-assign-link');card.append(assign);}appendAbsenceFlag(card,conductorKey(row),shift(week,departureDay(row)));
   const evidence=conserveEvidence(row);
   if(evidence||row.reason&&(row.slot===1||isGoldenHammer(row))){const reason=e('section',null,'train-read-reason');reason.append(e('strong','Why this member?'),evidence||e('p',row.reason));card.append(reason);}
   return card;
  }
  const names=data.players||[],options=names.filter(p=>row.slot===2?!inLeadershipRotation(p)||p.key===row.playerKey:(row.day<5||inLeadershipRotation(p))||p.key===row.playerKey);
  if(row.playerKey&&!options.some(p=>p.key===row.playerKey))options.push({active:false,key:row.playerKey,name:(row.name||'Former member')+' · no longer on roster'});
  const fields=e('div',null,'train-person-fields');
  const label=trainRowLabel(row)+' conductor';
  const select=(key,reason)=>{
   if(key&&blockedAward({...row,playerKey:key,giftPlayerKey:null},context())){announce('Ineligible for this Awards Train.',true);return;}
   if(!key&&row.playerKey){
    if((row.giftPlayerKey||row.reason?.trim()&&!row.selectionSource)&&!confirm('Clear this conductor, gift and reason from the draft? The VIP stays assigned.'))return;
    row.reason='';delete row.selectionSource;suggestedNotes.delete(row);
   }
   if(row.slot===1){
    if(row.day===0&&['Top VS Score','Save Week VS'].includes(row.award))row.award=draft.mode==='hold'?'Save Week VS':'Top VS Score';
    const alternative=applyAwardReason(row,reason);
    if(alternative)suggestedNotes.set(row,alternative);else suggestedNotes.delete(row);
   }
   if(key!==row.playerKey){setGift(row,null);shortlistStates.delete(trainKey(row));}
   row.playerKey=key;row.name=lookup(key)?.name||'';changed();paint();
   const anchor=body.querySelector('.tl-preview .tl-current-conductor,.tl-preview .train-person-fields select');
   anchor?.focus({preventScroll:true});
   if(anchor&&anchor.getBoundingClientRect().top<65)body.querySelector('.tl-preview').scrollIntoView({block:'start'});
  };
  if(row.slot===1&&row.day>=5){
   const swap=weekendSwap(names,row.day,{week,rows:draft.rows,adjacentAwards:data.adjacentAwards,awardBans:data.awardBans,holdOver:context().holdOver});
   if(swap?.review||swap?.player&&row.playerKey&&row.playerKey!==swap.player.key)card.append(e('p','Weekend swap needs review.','train-warning'));
   else if(swap?.player){
    const note=e('p',null,'train-card-note'),pair=e('strong',swap.player.name+' ↔ '+swap.partner.name);
    pair.translate=false;note.append(e('span',swap.label),' · ',pair);card.append(note);
    options.splice(0,options.length,...options.map(p=>p.key===swap.player.key?{...p,weekendPriority:[-1,-1]}:p));
   }
  }
  const pickerArgs={awardBans:data.awardBans,holdOver:context().holdOver,lastSaveWeek:data.lastSaveWeek,label,row,week,players:options,rankPlayers:names,rows:draft.rows,mode:draft.mode,limits,
   history:data.history||[],cooldownDays:data.cooldownDays??14,loadStars,select};
  if(row.slot===1){
   const current=e('div',null,'tl-current-conductor');current.tabIndex=-1;
   const name=e('strong',row.playerKey?(lookup(row.playerKey)?.name||row.name):'Unassigned');
   if(row.playerKey)name.translate=false;
   current.append(e('span','Conductor'),name);fields.append(current);
   if(!shortlistStates.has(trainKey(row)))shortlistStates.set(trainKey(row),{view:'suggested',offset:0,query:''});
   pickerArgs.state=shortlistStates.get(trainKey(row));
  }
  else {
   const conductor=field(label,playerOptions(options),row.playerKey,select);
   conductor.wrap.querySelector('span').textContent='Conductor';fields.append(conductor.wrap);
  }
  if(data.vipSupported)fields.append(vipField(row,names,key=>editVip(row,key)));
  card.append(fields);
  if(row.playerKey&&row.status==='scheduled'){
   const clear=button('Clear seat',()=>{
    select('','');
    if(row.playerKey)return;
    body.querySelector('.tl-preview .tl-current-conductor,.tl-preview .train-person-fields select')?.focus({preventScroll:true});
    announce('Seat cleared in the draft. Choose a conductor or use Autofill schedule.');
   },'train-edit-toggle');
   clear.dataset.tour='clear-seat';card.append(clear);
  }
  const selected=lookup(row.playerKey),trainDate=shift(week,row.day);appendAbsenceFlag(card,conductorKey(row),shift(week,departureDay(row)));
  if(row.slot===2&&inLeadershipRotation(selected))card.append(e('p','Choose someone outside the Leadership Rotation for a new Rotation train.','train-warning'));
  const evidence=row.playerKey&&conserveEvidence(row);
  if(evidence)card.append(evidence);
  if(row.slot===1&&row.day===0&&row.playerKey&&draft.mode==='hold'&&saveWeekScore(selected||{},week,limits,'hold')===null)card.append(e('p','Outside the Save Week targets. Check all six scores against the previous week’s daily limits.','train-warning'));
  if(row.slot===1&&row.playerKey){const reserved=[...(data.history||[]).filter(h=>h.date<week||h.date>shift(week,6)),...draft.rows.filter(r=>r!==row&&r.playerKey).map(r=>({...r,date:shift(week,r.day)}))];const c=cooldownInfo(row.playerKey,trainDate,reserved,data.cooldownDays??14);if(c)card.append(e('p',c.future?'Awards conflict with '+c.date:'Awards cooldown until '+c.until,'train-warning'));}
  const inlineReason=row.slot===1&&row.playerKey;
  if(row.slot===1)card.append(suggestedAwards(pickerArgs));
  const details=e('section',null,'train-assignment-details'),detailFields=e('div',null,'train-detail-fields');
  details.append(detailFields);card.append(details);
  const award=e('label'),awardInput=e('input');award.append(e('span',row.slot===1?'Award':'Selection'));awardInput.value=row.award;awardInput.maxLength=80;awardInput.setAttribute('aria-label',trainRowLabel(row)+' award');awardInput.oninput=()=>{delete row.selectionSource;row.award=awardInput.value;awardText.textContent=row.award;
   body.querySelector('[data-seat="'+trainKey(row)+'"] .tl-category').textContent=row.award;
   updateCaption(row);updateShortcuts();
   changed();};award.append(awardInput);detailFields.append(award);
  const reason=e('label'),text=e('textarea');
  reason.append(e('span','Reason · visible to members'),text);
  text.rows=2;text.maxLength=1000;text.value=reasonText(row)||'';
  if(row.selectionSource==='suggested-award')text.dataset.suggested='true';
  text.placeholder=row.slot===2&&!isGoldenHammer(row)?'Alliance member rotation.':'What is this member being recognized for?';
  text.setAttribute('aria-label',trainRowLabel(row)+' reason');
  function updateShortcuts(){
   const existing=card.querySelector('.tl-shortcuts');
   if(!isStandout(row)||row.reason?.trim()){existing?.remove();return;}
   if(existing)return;
   const shortcuts=e('div',null,'tl-shortcuts');
   for(const label of standoutChoices)shortcuts.append(button(label,()=>{
    row.reason=label;row.selectionSource='suggested-award';
    text.value=reasonText(row);text.dataset.suggested='true';
    shortcuts.remove();updateCaption(row);changed();text.focus();
   }));
   card.insertBefore(shortcuts,details);
  }
  text.oninput=()=>{
   row.reason=text.value;
   delete row.selectionSource;delete text.dataset.suggested;
   suggestedNotes.delete(row);card.querySelector('.tl-use-reason')?.remove();updateCaption(row);updateShortcuts();changed();
  };
  if(inlineReason){
   card.insertBefore(reason,details);updateShortcuts();
   const alternative=suggestedNotes.get(row);
   if(alternative){
    const use=button('Use suggested reason',()=>{
     row.reason=alternative;row.selectionSource='suggested-award';suggestedNotes.delete(row);
     text.value=reasonText(row);text.dataset.suggested='true';use.remove();updateCaption(row);changed();text.focus();
    },'tl-use-reason');
    use.append(e('span',alternative));card.insertBefore(use,details);
   }
  }else detailFields.append(reason);
  const attendance=field(trainRowLabel(row)+' attendance',[['scheduled','Scheduled'],['completed','Completed'],['excused','Excused'],['no-show','No-show']],row.status,status=>{row.status=status;row.attendanceSource='manual';attendanceText.textContent=status;attendanceText.dataset.status=status;
   const marker=body.querySelector('[data-seat="'+trainKey(row)+'"] .tl-mark');
   updateStatus(marker,row);
   const assigned=draft.rows.filter(item=>item.playerKey);
   body.querySelector('.tl-summary strong').textContent=assigned.filter(item=>item.status==='completed').length+' / '+assigned.length+' completed';
   changed();});attendance.wrap.querySelector('span').textContent='Attendance';detailFields.append(attendance.wrap);

  return card;
 }
 async function recordCompletion(row){
  if(busy)return;
  const published=data.published?.rows?.find(r=>r.day===row.day&&(r.slot??1)===row.slot),control=completionControl(row,{week,today:data.trainToday,published,supported:data.quickCompletionSupported,dirty});
  if(control.disabled){announce(control.reason,true);return;}
  await persistAttendance({attendance:{day:row.day,slot:row.slot,playerKey:row.playerKey,previousStatus:published.status,status:control.status}},trainRowLabel(row)+(control.status==='completed'?' marked completed.':' completion undone.'),'[data-completion-key="'+row.day+'-'+row.slot+'"]');
 }
 async function confirmRotationCompletion(){
  if(busy||dirty)return;
  const rows=rotationCompletionCandidates(displayRows(),{week,today:data.trainToday,published:data.published,supported:data.quickCompletionSupported,dirty});if(!rows.length)return;
  const confirmed=await new Promise(resolve=>{
   const dialog=e('dialog',null,'train-publish-review'),title=e('h2','Confirm Rotation completions');title.id='train-completion-title';dialog.setAttribute('aria-labelledby',title.id);
   dialog.append(title,e('p','Mark these '+rows.length+' Alliance Rotation train'+(rows.length===1?'':'s')+' as completed?'),e('p','Week of '+dateLabel(week)+'. Future trains, Awards trains and attendance exceptions stay unchanged. You can undo each completion on its card.','train-help'));
   const list=e('ul',null,'train-completion-review-list');for(const row of rows)list.append(e('li',dateLabel(shift(week,departureDay(row)))+' · '+conductorName(row)));dialog.append(list);
   const footer=e('footer'),close=value=>{dialog.close();dialog.remove();resolve(value);},cancel=button('Cancel',()=>close(false));footer.append(cancel,button('Mark '+rows.length+' Rotation train'+(rows.length===1?'':'s')+' completed',()=>close(true),'train-primary'));dialog.append(footer);dialog.addEventListener('cancel',event=>{event.preventDefault();close(false);});root.append(dialog);dialog.showModal();cancel.focus();
  });
  if(!confirmed){root.querySelector('[data-rotation-complete]')?.focus();return;}
  await persistAttendance({attendanceBatch:rows.map(row=>({day:row.day,slot:2,playerKey:row.playerKey,previousStatus:'scheduled',status:'completed'}))},rows.length+' Alliance Rotation trains marked completed.','[data-rotation-complete]');
 }
 async function persistAttendance(update,confirmation,focusSelector){
  if(busy)return;busy=true;const controls=[...root.querySelectorAll('button,input,select,textarea')].map(node=>({node,disabled:node.disabled}));controls.forEach(({node})=>node.disabled=true);
  const trigger=root.querySelector(focusSelector),label=window.NovaHubI18n?.source(trigger)||trigger?.textContent,accessibleLabel=window.NovaHubI18n?.attributeSource(trigger,'aria-label')||trigger?.getAttribute('aria-label'),hint=trigger?.nextElementSibling,hintText=window.NovaHubI18n?.source(hint)||hint?.textContent;
  if(trigger){trigger.textContent='Saving…';trigger.setAttribute('aria-label','Saving attendance…');trigger.setAttribute('aria-busy','true');}if(hint)hint.textContent='Please wait for confirmation';
  announce('Saving attendance…');
  try{
   const result=await call({action:'train-save',week,revision:data.revision,...update});
   acceptResult(result);paint();announce(confirmation+' Saved to the published schedule and history.');
   const focus=root.querySelector(focusSelector);if(focus&&!focus.disabled)focus.focus();else {message.tabIndex=-1;message.focus();}
  }catch(error){announce(error.message.replace(/\.?$/,'.')+' Attendance was not confirmed; reload before retrying.',true);message.tabIndex=-1;message.focus();}
  finally{busy=false;controls.forEach(({node,disabled})=>node.disabled=disabled);if(trigger?.isConnected){trigger.textContent=label;trigger.removeAttribute('aria-busy');if(accessibleLabel===null)trigger.removeAttribute('aria-label');else trigger.setAttribute('aria-label',accessibleLabel);if(hint)hint.textContent=hintText;}}
 }
 function refreshRecommendations(){
  const eligibleRows=draft.rows.filter(r=>r.slot===1&&r.status==='scheduled'&&!r.giftPlayerKey&&
   ((r.day===0&&r.selectionSource==='previous-week-vs')||(r.day===1&&r.selectionSource==='previous-week-donations')));
  if(data.published||!eligibleRows.length)return {updated:false,note:''};
  let updated=false;
  const notices=[];
  // Retain every other reservation, including the other performance seat.
  for(const row of eligibleRows){
   const rows=draft.rows.filter(r=>r===row||r.playerKey).map(r=>r===row?{...r,playerKey:''}:r);
   const auto=fillPerformanceAwards(rows,{...context(),cooldownDays:data.cooldownDays,mode:draft.mode});
   const pick=auto.rows.find(r=>r.day===row.day&&r.slot===1);
   if(!pick?.playerKey){
    notices.push('Review '+days[row.day]+' · '+(auto.notes.find(n=>n.startsWith(row.day?'Top Donations':'Top VS'))||'No clear winner. Current booking kept.'));
   }else if(row.playerKey!==pick.playerKey||row.reason!==pick.reason||row.award!==pick.award){
    Object.assign(row,pick);updated=true;
    notices.push(days[row.day]+' recommendation updated · '+pick.name);
   }
  }
  return {updated,note:notices.join(' ')};
 }
 function autofillSchedule(){
  if(busy||savingSettings||reading||!draft)return;
  const before=draft.rows;
  const ctx=context();
  ctx.players=ctx.players.filter(p=>p.active!==false);
  const auto=fillPerformanceAwards(before,{...ctx,cooldownDays:data.cooldownDays,mode:draft.mode});
  for(const row of auto.rows){
   if(row.slot!==1||row.day<5||row.playerKey)continue;
   const pool=ctx.players.filter(p=>eligible(p,shift(week,row.day),auto.rows));
   const swap=weekendSwap(ctx.players,row.day,{...ctx,rows:auto.rows,adjacentAwards:data.adjacentAwards});
   if(swap?.review){auto.notes.push('Weekend swap needs review.');continue;}
   const {player}=swap||awardSuggestion(pool,row.day,ctx);
   if(player)Object.assign(row,{playerKey:player.key,name:player.name,reason:'Leadership Rotation'});
  }
  const next=fillRotation(auto.rows,ctx);
  const added=next.filter((r,i)=>r.playerKey&&!before[i].playerKey);
  const awards=added.filter(r=>r.slot===1).length;
  const open=next.filter(r=>!r.playerKey);
  editing=true;
  if(added.length){draft.rows=next.map((r,i)=>before[i].playerKey||!r.playerKey?before[i]:r);changed();}
  if(open.length)selectedSeat=trainKey(open[0]);
  paint();
  const remaining=open.map(r=>days[r.day]+' · '+(isGoldenHammer(r)?'Golden Hammer':r.slot===2?'Rotation':r.award));
  announce([added.length?'Added to draft · Awards '+awards+' · Rotation '+(added.length-awards)+'.':'No new seats filled.',
   remaining.length?'Still open · '+remaining.join(', ')+'.':'All seats assigned.',...auto.notes].join(' '));
  body.querySelector('.train-week-fill')?.focus({preventScroll:true});
 }
 function renderHoldHistory(parent){
  const incidents=(data.holdOver||[]).filter(legacyHold);
  if(!incidents.length)return;
  const panel=e('details',null,'train-operator-rules');
  panel.append(e('summary','VS Hold · Rotation history'));
  for(const over of incidents.reverse()){
   const row=e('p'),name=e('strong',playerName(over.playerKey));
   name.translate=false;
   row.append(name,' ',overBadge(over),' '+overScores(over)+' · ',
    e('span',over.booked?protectedTurn:'Back of queue for one full rotation'));
   panel.append(row);
  }
  parent.append(panel);
 }
 function paintQueue(){
  body.dataset.tour='queue';
  const queue=rotationQueue({...context(),rows:displayRows(),asOf:shift(week,7)});
  body.append(e('h2','Alliance Rotation queue'),e('p','Order after the week of '+dateLabel(week)+'. Scheduled turns are reserved; the queue continues across months. Golden Hammer Awards, VIP seats and Awards trains never move this queue.','train-help'));
  body.append(e('strong','Default limits'),e('p',data.rotationPenalties?overLabel:legacyLabel,'train-help'));
  const toolbar=e('div',null,'train-queue-toolbar'),search=e('input'),count=e('span');search.type='search';search.placeholder='Find a member in the queue…';search.setAttribute('aria-label','Find a member in the rotation queue');toolbar.append(search,count);body.append(toolbar);
  const table=e('table',null,'train-queue-table train-rotation-queue'),head=e('tr');
  // Keep table semantics when narrow screens lay out each row as a grid.
  table.setAttribute('role','table');
  head.setAttribute('role','row');
  for(const label of ['Position','Member','Member Rank','Last completed Rotation turn']){
   const th=e('th',label);th.scope='col';th.setAttribute('role','columnheader');head.append(th);
  }
  table.append(head);
  const matches=[];
  queue.forEach((p,i)=>{
   const tr=e('tr'),name=e('td'),profile=button(p.name,()=>openPlayer(p));
   profile.translate=false;name.append(profile);
   if(p.holdOver){
    name.append(' ',overBadge(p.holdOver),e('small',' '+overScores(p.holdOver)));
    if(p.holdOver.policy==='eligibility')name.append(' · ',e('small',dateLabel(p.holdOver.date)));
    else name.append(' · ',e('small',p.pendingSkips?'Full rotation starts at next turn':'Back of queue for one full rotation'));
    if(!practice)name.append(' ',replyButton(call,'trains',p));
   }
   const last=(data.history||[]).filter(h=>h.playerKey===p.key&&Number(h.slot)===2&&!isGoldenHammer(h)&&['completed','recorded'].includes(h.status)).map(h=>h.date).sort().at(-1);
   const turn=e('td',last?dateLabel(last):'No completed turn recorded');
   if(last){
    const label=e('span','Last Rotation train','train-turn-label');
    label.setAttribute('aria-hidden','true');turn.prepend(label);
   }
   tr.setAttribute('role','row');
   tr.append(e('td',i===0?'1 · Next':i+1),name,e('td',p.rank||'—'),turn);
   for(const cell of tr.cells)cell.setAttribute('role','cell');
   table.append(tr);matches.push({tr,name:p.name.toLocaleLowerCase()});
  });
  const update=()=>{const query=search.value.trim().toLocaleLowerCase();let shown=0;for(const item of matches){item.tr.hidden=!item.name.includes(query);if(!item.tr.hidden)shown++;}count.textContent=(query?shown+' of ':'')+queue.length+' eligible members · '+(data.players||[]).filter(p=>inLeadershipRotation(p)).length+' in Leadership Rotation';};search.oninput=update;update();body.append(table,e('p','Names are linked to the same player record, so a rename never creates an extra turn. Members rejoin the queue when they leave the Leadership Rotation.','train-help'));
 }
 async function reviewPublication(){
  return new Promise(resolve=>{
   const dialog=e('dialog',null,'train-publish-review'),title=e('h2','Review publication');title.id='train-publish-title';dialog.setAttribute('aria-labelledby',title.id);
   dialog.append(title,e('p',dateLabel(week)+' – '+dateLabel(shift(week,6))),e('p','Publish this week updates the member Passport. Empty seats appear as “To be announced.”','train-help'));
   let lastEdited;
   const wrap=e('div',null,'train-review-table-wrap'),table=e('table',null,'train-queue-table'),head=e('tr');for(const label of (mixedTimes(draft.rows)?['Day','Server time','Server time']:['Day','Awards Train','Alliance Rotation Train']))head.append(e('th',label));table.append(head);
   table.classList.add('tl-review');
   for(let day=0;day<7;day++){
    const tr=e('tr');tr.append(e('th',days[day]));
    for(const row of draft.rows.filter(r=>departureDay(r)===day).sort(byDeparture)){
     const cell=e('td'),name=e('strong',conductorName(row));
     if(row.playerKey)name.translate=false;
     const hold=awardWarningFor(row);
     if(hold)cell.append(e('p',hold,'train-warning'));
     const over=warningFor(row,draft.rows);
     if(over)cell.append(overBadge(over,row),e('span',turnNote(over)));
     cell.append(e('small',departureTime(row)+(mixedTimes(draft.rows)?' · '+trainLabel(row):'')));
     const originalSeat={...row};
     if(row.giftPlayerKey)cell.append(giftLine(row));
     cell.append(name,vipField(originalSeat,data.players||[],key=>{
      if(setDraftVip(draft.rows,originalSeat,key,data.players||[])){
       lastEdited=trainKey(row);changed();
      }
     }));
     tr.append(cell);
    }
    table.append(tr);
   }
   wrap.append(table);dialog.append(wrap);
   const missing=draft.rows.filter(r=>r.playerKey&&!String(r.reason||'').trim());if(missing.length)dialog.append(e('p','Add a reason before publishing: '+missing.map(trainRowLabel).join('; ')+'.','train-warning'));
   const footer=e('footer'),close=value=>{
    dialog.close();dialog.remove();
    if(lastEdited){
     selectedSeat=lastEdited;paint();
     if(!value)body.querySelector('.tl-preview [data-vip]')?.focus();
    }
    resolve(value);
   },cancel=button('Back to editing',()=>close(false)),publish=button('Publish this week',()=>close(true),'train-primary');publish.disabled=missing.length>0;footer.append(cancel,publish);dialog.append(footer);dialog.addEventListener('cancel',event=>{event.preventDefault();close(false);});root.append(dialog);dialog.showModal();cancel.focus();
  });
 }
 async function save(publish){
  if(busy||practice)return;
  if(!data.vipSupported){announce('The new scheduler is awaiting its database update. Your changes have not been submitted.',true);return;}
  const owners=new Map();
  for(const r of draft.rows){
   if(r.slot!==1||!r.playerKey)continue;
   if(blockedAward(r,context())){announce(days[r.day]+' · '+awardsWarning({restricted:true}),true);return;}
   const other=owners.get(r.playerKey);
   if(other&&![other,r].every(item=>data.published?.rows?.some(old=>old.day===item.day&&old.slot===1&&old.playerKey===item.playerKey))){
    announce('A player can only conduct one Awards train per week',true);return;
   }
   owners.set(r.playerKey,r);
  }
  const revision=data.revision,chosenWeek=week;
  if(publish&&!await reviewPublication())return;
  if(busy||week!==chosenWeek||data.revision!==revision){announce('Another leader updated this week. Reload before saving',true);return;}
  busy=true;
  const buttons=[...root.querySelectorAll('button,input,select,textarea')].filter(b=>!b.disabled);
  buttons.forEach(b=>b.disabled=true);
  announce(publish?'Publishing schedule…':'Saving draft…');
  try{
   await call({action:publish?'train-publish':'train-save',week,revision,
    draft:{schemaVersion:2,mode:draft.mode,rows:draft.rows.map(r=>({...r,...(data.departureTimesSupported?{departureIndex:departureIndex(r),departureTime:departureTime(r)}:{}),backupKey:'',backupName:null}))}});
   dirty=false;
   if(publish)editing=false;
   if(await load())announce(publish?'Published to the member Passport.':'Draft saved. The published member schedule is unchanged.');
  }catch(error){announce(error.message,true);message.tabIndex=-1;message.focus();}
  finally{busy=false;buttons.forEach(b=>b.disabled=false);}
 }
 function paintMessages(){body.append(e('h2','Train messages'),e('p','Check the schedule before copying. Copying does not send or publish anything.','train-help'));if(!savedDraft&&!data.published){body.append(button('Save draft first',()=>save(false)));return;}const controls=e('div',null,'train-message-controls');let kind='weekly',day=0,slot=1;const preview=e('textarea');preview.rows=18;preview.className='train-message-preview';preview.setAttribute('aria-label','Train message preview');
  let assignments=normalizeTrainRows((data.published||savedDraft).rows);
  const refresh=()=>preview.value=buildTrainMessage({week,rows:assignments,players:data.players,kind,day,slot}).split('\n').map(line=>window.NovaHubI18n?.t(line)||line).join('\n');
  const trainField=()=>field('Train',assignments.filter(r=>departureDay(r)===day).sort(byDeparture)
   .map(r=>[String(departureSlot(r)),departureTime(r)+' · '+(window.NovaHubI18n?.t(trainLabel(r))||trainLabel(r))]),String(slot),v=>{slot=Number(v);refresh();}).wrap;
  let train=trainField();
  function updateTrain(){const next=trainField();train.replaceWith(next);train=next;refresh();}
  if(data.published&&savedDraft&&JSON.stringify(data.draft)!==JSON.stringify(data.published)){
   controls.append(field('Schedule',[['published','Published schedule'],['draft','Private draft']],'published',v=>{
    assignments=normalizeTrainRows((v==='published'?data.published:savedDraft).rows);updateTrain();
   }).wrap);
  }else controls.append(e('strong',data.published?'Published schedule':'Private draft'));
  controls.append(field('Message type',[['weekly','Weekly schedule'],['daily','Daily announcement'],['conductor','Conductor reminder']],kind,v=>{kind=v;refresh();}).wrap,
   field('Day',days.map((d,i)=>[String(i),d]),'0',v=>{day=Number(v);updateTrain();}).wrap,train);
  body.append(controls,preview,button('Copy message',async()=>{try{await navigator.clipboard.writeText(preview.value);announce('Copied. Ready to paste into game chat or Discord.');}catch{preview.focus();preview.select();announce('Message selected. Use Copy on your device.');}}));refresh();}
 function paintRules(){
  body.dataset.tour='rules';
  mountMemberRuleGuide(body,{cooldownDays:data.cooldownDays??14,guide});guide=undefined;
  const details=e('details',null,'train-operator-rules'),summary=e('summary','Scheduler controls & leadership notes'),content=e('div');
  details.append(summary,content);body.append(details);paintSchedulerRules(content);
 }
 function paintSchedulerRules(body){
  body.dataset.tour='rules';
  body.append(e('h2','Train rules'),e('p','Two separate conductor systems, with one VIP seat on each train. These rules explain the choices and checks used by this scheduler.','train-help'));
  const grid=e('div',null,'train-rules-grid');
  const ruleCard=(title,items)=>{const card=e('section',null,'train-rule-card'),list=e('ul');card.append(e('h3',title));items.forEach(item=>list.append(e('li',item)));card.append(list);grid.append(card);};
  ruleCard('Awards Train',[
   departureFor(1),
   overLabel,
   'Leadership Rotation members can conduct one Awards Train from Monday through Sunday, including weekend turns. Everyone else can still win one weekday award per week. The 06:00 Rotation Train and VIP seats are separate. If a weekday winner has a weekend turn, the planner suggests a swap with next week’s leader for the same day if both qualify. Leadership reviews conflicts. Published bookings stand.',
   AWARDS_PLAN[0].description,
   'Save Week needs six daily scores. A high score cannot make up for a missed target.',
   (data.cooldownDays??14)+' days between weekday Awards. Weekend turns have no cooldown.',
   'Weekend turns follow the leadership rotation order.',
   'Autofill uses the previous week’s VS plan and donation totals. It keeps assigned seats. Awards picks skip members on cooldown or restricted on the scheduled day. Review ties and missing scores manually.'
  ]);
  ruleCard('Alliance Rotation Train',[
   departureFor(2),'Default limits',overLabel,
   'Monday is the Golden Hammer Award. Leadership selects its recipient manually; autofill never chooses this seat.',
   'From Tuesday through Sunday, members take turns. Leadership Rotation members conduct on the Awards train instead.',
   'This train, including Monday’s Golden Hammer Award, never starts or blocks the Awards cooldown.',
   'Golden Hammer recipients keep their regular rotation turn. Monday never moves them to the back of the queue.',
   'The queue continues until everyone has had a turn. It never restarts at the beginning of a new month.',
   'Scheduled turns reserve a place and move that conductor to the back. Completed and imported recorded turns count too; excused and no-show turns do not.',
   'Departed members drop out. Newly eligible members join the queue. Name changes keep the same member’s turn history.',
   'Autofill schedule fills Tuesday–Sunday in queue order and preserves existing assignments. Choose Monday’s Golden Hammer manually.'
  ]);
  ruleCard('VIP on both trains',[
   'Current default: '+playerName(data.defaultVipPlayerKey)+'. The default VIP is assigned to both train types.',
   'A VIP seat is separate from conducting. It never uses a Rotation turn or starts an Awards cooldown.',
   'Leaders can change either train’s VIP manually. Saved manual choices are preserved when the default changes.',
   'Fritz’s conductor turns belong in the Leadership Rotation; he remains the default VIP on both train types.'
  ]);
  ruleCard('Saving, publishing & attendance',[
   'The original winner keeps the cooldown. The recipient’s cooldown stays unchanged.',
   'Save draft keeps edits private. Publish updates the member Passport after review.',
   'An assigned conductor needs a reason before publication. Unfilled conductor slots remain “To be announced.”',
   'Use Mark completed on a published train to save attendance immediately. Undo completion reverses it. Future trains cannot be marked completed. Use Edit train conductors for other attendance options.',
   'Confirm all completed reviews and completes eligible published Alliance Rotation trains through today in the selected week. It skips future trains, Awards trains, unassigned slots and attendance exceptions.',
   'After a week ends, unchanged scheduled assignments are assumed completed. History labels this assumption; explicit attendance choices, including Undo, are preserved.',
   'Older published assignments stay in history even when a member’s rank changes. Leadership Rotation members can keep past published Rotation assignments.'
  ]);
  body.append(grid,e('h3','Default weekly Awards plan'));
  const table=e('table',null,'train-queue-table');for(const rule of AWARDS_PLAN){const tr=e('tr');tr.append(e('th',days[rule.day]),e('td',rule.award),e('td',rule.description));table.append(tr);}body.append(table,e('p','Leadership can edit the award label for a particular week. Purchased trains are arranged separately and do not consume the Alliance Rotation queue.','train-help'));
 }
 function paintSettings(){
  const bindings=[];
  const head=e('div',null,'train-settings-head'),reload=button('Reload',async()=>{
   if(savingSettings||busy)return;
   savingSettings=true;bindings.forEach(update=>update());reload.disabled=true;reload.textContent='Loading…';
   try{
    const result=await call({action:'train-load',week});
    if(!settingsAvailable(result))throw Error('Reload train settings and try again.');
    // Refresh global settings without replacing an unsaved weekly draft.
    for(const key of ['canConfigure','settingsRevision','cooldownDays','defaultVipPlayerKey','leadershipOverrides','leadershipOrder'])data[key]=result[key];
    data.players=trainPlayers(result.players);
    savingSettings=false;announce('');paint();
   }catch(error){announce(error.message,true);}
   finally{savingSettings=false;bindings.forEach(update=>update());reload.disabled=false;reload.textContent='Reload';}
  });
  head.append(e('h2','Train settings'),reload);body.append(head);
  if(!settingsAvailable(data)){body.append(e('p','Reload train settings and try again.','train-warning'));return;}
  if(!data.canConfigure)body.append(e('p','Only the portal owner can change these settings.','train-help'));
  const cards=e('div',null,'train-settings-cards');body.append(cards);
  const cooldown=e('input');
  cooldown.type='number';cooldown.min=0;cooldown.max=365;cooldown.step=1;cooldown.required=true;
  cooldown.inputMode='numeric';cooldown.value=data.cooldownDays;
  const label=e('label');label.append(e('span','Weekday Awards cooldown in days'),cooldown);
  const savedDays=e('strong',null,'train-cooldown-value');savedDays.setAttribute('aria-live','polite');
  function showDays(){
   savedDays.replaceChildren();
   if(data.cooldownDays===0)savedDays.append(e('span','Off'));
   else savedDays.append(e('span',String(data.cooldownDays)),e('span',data.cooldownDays===1?'day':'days'));
  }
  showDays();
  const vipOptions=playerOptions(data.players,'No default VIP');
  if(data.defaultVipPlayerKey&&!lookup(data.defaultVipPlayerKey))vipOptions.push([data.defaultVipPlayerKey,'Former member']);
  const vip=field('Default VIP for both trains',vipOptions,data.defaultVipPlayerKey,()=>{});
  function card(title,fieldName,input,control,action,help,marker){
   const form=e('form',null,'train-settings-form'),header=e('div',null,'train-settings-head');
   header.append(e('h3',title));if(marker)header.append(marker);
   const save=e('button',action,'train-primary'),status=e('p',null,'train-setting-status');
   save.type='submit';status.setAttribute('role','status');
   const description=e('p',help,'train-help');description.id='train-help-'+fieldName;
   input.setAttribute('aria-describedby',description.id);
   form.append(header,description,control,save,status);cards.append(form);
   const value=()=>input===cooldown?input.valueAsNumber:input.value;
   function sync(){
    input.disabled=!data.canConfigure||savingSettings;
    save.disabled=input.disabled||!input.validity.valid||value()===(data[fieldName]??'');
   }
   input.oninput=input.onchange=()=>{status.textContent='';sync();};
   bindings.push(sync);sync();
   form.onsubmit=async event=>{
    event.preventDefault();
    if(busy||savingSettings||!data.canConfigure||save.disabled||!form.reportValidity())return;
    const next=value();
    savingSettings=true;bindings.forEach(update=>update());reload.disabled=true;
    form.setAttribute('aria-busy','true');save.textContent='Saving…';status.textContent='';
    try{
     const result=await saveTrainSetting(call,data,fieldName,next);
     Object.assign(data,result);showDays();
     status.classList.remove('train-warning');status.textContent='Saved';
    }catch(error){
     status.classList.add('train-warning');status.textContent=error.message;
    }finally{
     savingSettings=false;reload.disabled=false;form.removeAttribute('aria-busy');
     save.textContent=action;bindings.forEach(update=>update());
    }
   };
  }
  card('Alliance Awards Train','cooldownDays',cooldown,label,'Save cooldown',
   'Set 0–365 days between weekday Awards. Weekend leadership turns are exempt.',savedDays);
  card('VIP','defaultVipPlayerKey',vip.input,vip.wrap,'Save default VIP',
   'The VIP default applies to new assignments. It never replaces a manually selected VIP.');
  if(data.leadershipOverrides){
   const editor=leadershipEditor(data,{e,button,save:async value=>{
    savingSettings=true;bindings.forEach(update=>update());reload.disabled=true;
    try{
     Object.assign(data,await saveTrainSetting(call,data,'leadershipOverrides',value));
     data.players=leadershipRoster(data.players,data.leadershipOverrides,data.leadershipOrder,week);
    }finally{savingSettings=false;reload.disabled=false;bindings.forEach(update=>update());}
   }});
   cards.append(editor.form);bindings.push(()=>editor.sync(savingSettings));
  }
  const note=e('p',null,'train-settings-note');
  note.append(e('span','Rotation trains and VIP seats are exempt.'),' ',e('span','Saved changes update the member rules. Published schedules stay unchanged.'));
  label.before(note);
  const details=e('details',null,'train-operator-rules'),table=e('table',null,'train-queue-table');
  for(const rule of AWARDS_PLAN){
   const tr=e('tr');tr.append(e('th',days[rule.day]),e('td',rule.award),e('td',rule.description));table.append(tr);
  }
  details.append(e('summary','Default weekly Awards plan'),table);body.append(details);
 }
 window.addEventListener('nova-language-change',()=>{
  refreshTurnDates(root);
  const input=body.querySelector('.tl-preview textarea[data-suggested]');
  const row=input&&draft?.rows.find(r=>trainKey(r)===selectedSeat);
  if(row)input.value=reasonText(row);
 });
 // Keep an unsaved draft intact when the VS tab changes a rotation penalty.
 window.addEventListener('nova-eligibility-updated',()=>{if(!draft||practice)return;
  planChange++;
  if(!busy&&!reading&&body.querySelector('.train-restrictions')?.getClientRects().length)refreshDraftRotation();});
 window.addEventListener('nova-vs-plan',({detail})=>{
  if(!draft||practice||detail.week>week)return;
  // Earlier weeks can change the queue even when they do not decide Monday.
  planChange++;
  if(detail.week!==shift(week,-7))return;
  previousPlan=detail.mode;limits=detail.limits;draft.mode=trainAwardMode(previousPlan,draft.mode);
  announce('VS strategy updated. Manual bookings are unchanged.');
 });
 window.addEventListener('nova-vs-protection',({detail:{playerKey,week:changedWeek,hold}})=>{
  if(!draft)return;
  planChange++;
  data.holdOver=(data.holdOver||[]).filter(h=>h.playerKey!==playerKey||h.week!==changedWeek);
  if(hold&&hold.date<=data.trainToday&&hold.date<=shift(week,6))data.holdOver.push(hold);
 });
 let refreshTicket=0;
 async function refreshDraftRotation(){
  // Never replace unsaved selections or the revision used to detect conflicts.
  const before=draft,version=planChange,ticket=++refreshTicket;
  try{
   const fresh=await call({action:'train-load',week});
   if(before!==draft||version!==planChange||ticket!==refreshTicket||busy)return;
   if(fresh?.allowed===false)throw Object.assign(Error('Access denied.'),{status:403});
   if(!Array.isArray(fresh?.players)||fresh.error||fresh.week&&fresh.week!==week)throw Error('Invalid schedule');
   if(fresh.revision!==data.revision){announce('The saved schedule changed. Review your draft before reloading.',true);return;}
   {
    const plan=await previousVsPlan(call,week,fresh.previousVsPlan);
    if(before!==draft||version!==planChange||ticket!==refreshTicket||busy)return;
    if(!plan||!Array.isArray(fresh.history))throw Error('Invalid strategy');
    previousPlan=plan.mode;limits=plan.limits;
    draft.mode=trainAwardMode(previousPlan,draft.mode);
   }
   data.history=fresh.history;data.cooldownDays=fresh.cooldownDays;
   data.holdOver=fresh.holdOver||[];
   data.rotationPenalties=fresh.rotationPenalties;
   data.trainWarnings=fresh.trainWarnings;
   data.awardBans=fresh.awardBans;
   data.players=trainPlayers(fresh.players);
   data.lastSaveWeek=fresh.lastSaveWeek;
   const result=refreshRecommendations();
   planChange=0;paint();if(result.note)announce(result.note);
  }catch(error){
   if(before!==draft||ticket!==refreshTicket)return;
   if([401,403].includes(error?.status)){
    banView.week=null;banView.query='';data={};draft=savedDraft=selectedSeat=null;dirty=editing=autoPreview=false;
    crew.reset([]);serviceByKey.clear();loadManifest=starRequest=undefined;readFailure=error;
    announce('Could not open the schedule.',true);paint();return;
   }
   announce('Could not refresh recommendations. Your draft is unchanged.',true);
  }
 }
 window.addEventListener('nova-trains-open',event=>{if(savingSettings){onTabChange?.(tab);return;}guide=event.detail?.guide;if(trainTabs.includes(event.detail?.tab))tab=event.detail.tab;
  if(reading||(readFailure&&event.detail?.switchTab)){paint();return;}
  // A sidebar tab switch should be as immediate as the in-page controls.
  // Only regenerate an untouched preview. Once a leader edits a seat, a
  // gift or a note, update the criteria and queue without replacing the draft.
  if(planChange&&autoPreview&&!busy){
   const opening=load();
   if(event.detail)event.detail.ready=opening;
   return;
  }
  if(dirty&&draft&&!busy&&!practice&&(planChange||(!event.detail?.switchTab&&!data.published&&draft.rows.some(r=>r.selectionSource?.startsWith('previous-week-'))))){
   paint();
   const opening=refreshDraftRotation();
   if(event.detail)event.detail.ready=opening;
   return;
  }
  if(event.detail?.switchTab&&draft&&!busy&&!planChange){paint();return;}
  if(!dirty&&!busy){
   const opening=load();
   if(event.detail)event.detail.ready=opening;
  }else if(draft)paint();});window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue='';}});
}

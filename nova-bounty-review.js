import {profileGenderMarker,reconcileProfileGender} from './profile-gender.mjs?v=1';
import {playerClock} from './roster-time.mjs?v=1';
import {appendChatHistory,presenceLabel,mountChatRestriction,reconcileChatRestriction} from './player-presence.mjs?v=chat-1';
import {attachOwnership,openOwnershipQueue} from './account-ownership.mjs?v=1';
import {profileHelp,explainProfileSection} from './profile-guidance.mjs?v=scout-rank-1';
import {replyButton,replyTrainingButton} from './member-reply-button.mjs?v=1';
import {vsPopover} from './vs-popover.mjs?v=compact-1';
import {loadSectionStyles} from './hub-feature-loader.mjs?v=6';
import {directoryRank} from './directory-rank.mjs?v=1';
import {profileFlagBadge} from './profile-flag-badge.mjs?v=2';
import {drawViewTools,rosterColumnLabel,drawRecords,applyRosterVisibility,bindDirectorySearch} from './all-players.mjs?v=speed-1';
import {inScoreService} from './score-service.mjs?v=1';
import {coverage,checkScoreOrder} from './score-coverage.mjs?v=scan-1';
import {preparePenaltyTab,incidentName} from './player-penalties.mjs?v=3';
import {createStormPanel} from './player-pvp-loader.mjs?v=1';
import {startDirectoryRead,prepareDuelHeader,discardDuelHeader,startDuelHeader,clearDirectoryCache,readDirectory,directoryRequest,mondayOf,playerViewKey,readPreferences,withoutPlanFilters} from './hub-directory-data.mjs?v=tag-library-1';
import {createVsHistoryState} from './vs-history-loading.mjs?v=service-1';
import {renderPlayerVs} from './player-vs-dashboard.mjs?v=averages-1';
import {mountVsMembership,markMovementCell} from './vs-membership.mjs?v=week-start-1';
import {readNvSPMoves} from './vs-week-roster.mjs?v=1';
import {rosterIdentity,rosterPhotoUrl,playerImage,portraitPlaceholder} from './roster-photo.mjs?v=profile-flags-1';
import {profileStatsFromPassport,PASSPORT_LANGUAGES,PLAYER_LANGUAGES} from './passport-edit-core.mjs?v=zh-1';
import {DONATION_WEEKLY_MINIMUM,donationWeekPerformance,mergeDonationScores,renderDonationOverview,renderPlayerDonations,donationScore,donationStatus} from './donations-performance.mjs?v=1';
import {buildOverview} from './player-overview.mjs?v=tags-1';
import {addLocationHistory} from './scout-profile.mjs?v=1.0.0';
import {profileAlts} from './profile-alts.mjs?v=1';
import {profileActions,profileSearch,editableTargets,locateField,recordIcon,renderRecordAbsences,recordMetrics,attachScoutProfile,refineRecordOverview,canLeaveRecord,alliancePicker,confirmPlayerChanges} from './player-record-ui.mjs?v=1';
import {loadCurrentRoster,invalidateCurrentRoster} from './hub-roster-data.mjs?v=batch-1';
import {openPlayerScoreEditor,openDailyTotalEditor} from './vs-score-editor.mjs?v=donations-daily-1';
import {VS_DAILY_MINIMUM} from './vs-performance.mjs?v=service-1';
import {visibleReviewRows,reviewOverview,acceptReviewedReading} from './score-review-core.mjs?v=auto-scores-1';
import {createScoreEvidenceDeck} from './score-review-evidence.mjs?v=continuous-2';
import {applyAutomaticRosterMatches,scoreRosterCandidates,rosterScopeForRow,scoreRowConfirmed,conflictingScoreRows,readableScore,assessRosterMatch} from './vs-auto-match.mjs?v=auto-scores-1';
import {mountVsComparison,matchesScoreSearch,weeklyPodium} from './vs-comparison.mjs?v=roster-stats-1';
import {mountVsSync} from './vs-sync.mjs?v=live-limits-1';
import {drawWeekOpponent,getWeekOpponent,opponentMatchingRoster} from './vs-opponents.mjs?v=roster-photos-2';
import {portalRoster,vsCandidates,availablePlayer,loadFullPortalRoster,loadWeeklyPortalRoster,vsRowCandidates} from './vs-import-core.mjs?v=week-start-1';
import {openVsUpload} from './vs-screenshot-import.mjs?v=donations-daily-1';
import {isNvSPMember,searchDonationPlayers,scopeDonationRows} from './donation-review.mjs?v=1';
import {openVsPlayerPicker} from './vs-player-picker.mjs?v=weekly-retention-1';
import {showPlayerDiscord} from './player-discord.mjs?v=4';
import {profileAlerts} from './profile-alerts.mjs?v=1';
import {getAbsenceStore} from './member-absences.mjs?v=self-absence-2';
import {mountSupport} from './profile-support.mjs?v=1';
import {passportCall,loadPlayerSquads,fetchPlayerPassport,fetchRosterPassport,savePlayerPassport} from './player-squads.js?v=portal-theme-1';
import {isR3Plus, r3PlusBadge, loadR3Plus} from './r3-plus.mjs?v=r3-pill-20261206';
import {drawMembers,saveMemberRank,currentMembers,previousMemberNames,isPreviousMemberName} from './alliance-members.mjs?v=directory-ranks-1';
import {membershipLabels} from './player-membership.js?v=20261004';
const renderPlayerContributions=async(...args)=>(await import('./season-contributions.js?v=season-tabs-20261206')).renderPlayerContributions(...args);
import {renderScreenshotLaneEvidence} from './screenshot-lanes.js?v=lanes-20261004';
import {openRosterPublisher} from './toolkit-roster-publisher.js?v=dated-20261004';
import {rosterCandidates,validateMatchingRosters,rosterMatchAvailability} from './toolkit-roster-matches.js?v=dated-20261004';
import {openRosterMatchPicker} from './roster-match-picker.js?v=lanes-20261004';
import {nameReadings,mergeReread,unresolvedEvidence,approvalReward} from './review-safety.js?v=workflow-20261003';
import {planPageConfirmation} from './page-confirmation.js?v=workflow-20261003';
import {assessCandidates} from './match-confidence.js?v=workflow-20261003';
const renderSeasonHistory=async(...args)=>(await import('./season-events.js?v=portal-theme-1')).renderSeasonHistory(...args);
import {loadTiers,tierOf,powerOf} from './season-events-core.js?v=20260930';
import {allianceGroup,allianceGroups,correctAlliance} from './nova-review-alliances.js?v=set-20260929';
const loadStormHistory=async(...args)=>(await import('./storm-profile.js?v=portal-i18n-1')).loadStormHistory(...args);
const loadTrainHistory=async(...args)=>(await import('./train-history.js?v=portal-theme-1')).loadTrainHistory(...args);
const renderReports=async(...args)=>(await import('./player-reports.js?v=directory-ranks-1')).renderReports(...args);
import {user} from './live-session.js?v=shared-1';
import {attachPhotos,displayCopy} from './player-photos.mjs?v=1';
import {bountyConnection as config} from './nova-bounty-config.js';
import {createLeaderboardOcr,mergeNativeNameReadings} from './nova-bounty-ocr.js?v=native-names-1';

const $=id=>document.getElementById(id);
const el=(tag,text)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;return node;};
const clean=value=>String(value??'').trim();
const status=message=>{const node=$('status');node.textContent=message;node.dataset.reviewError=String(/could not|unable|failed|not saved|stopped|unavailable|retry|error/i.test(message));};
const profileCache=new Map();
let onlyAttention=false;
let active=null,draft=null,dirty=false,selected=-1,currentPage=1,extracting=false,reviewBusy=false;
let rosterPublishAccess=null;
let imageRequest=0,openRequest=0;const saveJobs=new Map();

import {startHubClocks} from './hub-clocks.mjs?v=2';
startHubClocks();
window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue='';}});

async function call(body){
 if(!user)throw Error('Sign in to the Portal first.');
 const response=await fetch(config.endpoint,{method:'POST',headers:{'Content-Type':'application/json',apikey:config.anonKey,'X-Portal-Token':await user.getIdToken()},body:JSON.stringify(body),signal:AbortSignal.timeout(body.action==='matching-rosters'?60000:30000)});
 if([401,403].includes(response.status)&&['master-passport-read','eligibility-preview','member-preview-save'].includes(body.operation))return {allowed:false};
 const data=await response.json();
 if(!response.ok)throw Object.assign(Error(data.error||'Unable to save. Reload the review if another reviewer changed it.'),{status:response.status});
 if(!data.error&&(body.profileOperation==='week-save'||body.action==='hub-content-save'&&['vs-score-editor','vs-opponents'].includes(body.kind)))
  window.dispatchEvent(new Event('nova-scores-changed'));
 return data;
}

function normalizeRow(row){
 const migrated=!!row.checked;
 return {...row,rank:Number(row.rank)||0,page:Number(row.page)||1,score:clean(row.score),name:clean(row.name),alliance:clean(row.alliance),playerAlliance:clean(row.playerAlliance),playerName:clean(row.playerName),playerKey:clean(row.playerKey),playerChecked:row.playerChecked??migrated,allianceChecked:row.allianceChecked??false,scoreChecked:row.scoreChecked??migrated,excluded:!!row.excluded};
}
const scoreMetric=()=>isDonationReview()?'donations':isVsReview()?'vs':null;
function rowConfirmed(row){if(isVsReview())return scoreRowConfirmed(row)&&!conflictingScoreRows(draft?.rows||[]).has(row);return !!(!unresolvedEvidence(row)&&/^\d{1,12}$/.test(row.score)&&clean(row.alliance)&&row.playerKey&&row.playerChecked&&row.allianceChecked&&row.scoreChecked);}
function pageRows(page=currentPage){return (draft?.rows||[]).filter(row=>row.page===page);}
function pageConfirmed(page){const rows=pageRows(page);return rows.length>0&&rows.every(row=>row.excluded||rowConfirmed(row));}
function issues(rows){
 const included=rows.filter(row=>!row.excluded),keys=new Set(),ranks=new Set();let duplicates=0;
 for(const row of included){if((row.rank>0&&ranks.has(row.rank))||(row.playerKey&&keys.has(row.playerKey)))duplicates++;if(row.rank>0)ranks.add(row.rank);if(row.playerKey)keys.add(row.playerKey);}
 return {included,duplicates,unmatched:included.filter(row=>!row.playerKey).length,pending:included.filter(row=>!rowConfirmed(row)).length};
}
function rewardPoints(){const input=$('bounty-points');return input.value.trim()===''?NaN:Number(input.value);}
function validReward(){const n=rewardPoints();return Number.isInteger(n)&&n>=0&&n<=10000;}
function decisionReady(){
 if(reviewBusy||!active||!draft||!validReward())return false;
 const report=issues(draft.rows),allPages=Array.from({length:active.fileCount},(_,index)=>pageConfirmed(index+1)).every(Boolean);
 return report.included.length>0&&report.pending===0&&report.duplicates===0&&allPages&&(isVsReview()||[...document.querySelectorAll('.final-check')].every(input=>input.checked));
}
function renderDecision(){
 if(isVsReview()){ $('approve-review').hidden=true; $('reject-review').disabled=!!draft?.scoreSync?.publishedCount; const report=draft?reviewOverview(draft.rows,active.fileCount):null; $('decision-help').textContent=dirty?'Saving approved scores…':report?.missingPages.length?'Approved scores are saved. '+report.missingPages.length+' screenshots still need reading.':draft?.scoreSync?.state==='approved'?'All approved scores are saved. Screenshots are queued for Google Drive.':'Approved scores are added automatically for '+(active?.gameDate||'this date')+'.';return;}
 const ready=decisionReady(),button=$('approve-review');if(!button)return;
 button.disabled=!ready;
 const unread=active?Array.from({length:active.fileCount},(_,i)=>i+1).filter(p=>!pageRows(p).length):[];
 $('decision-help').textContent=isVsReview()&&unread.length?'Read the remaining '+unread.length+' screenshot'+(unread.length===1?'':'s')+' before publishing.':ready?'Ready to save both alliances’ player histories and publish the NvSP leaderboard.':isVsReview()?'Resolve the remaining exceptions, then publish the matched scores.':'Confirm every included row, screenshot and final review check before publishing.';
}
let scoreSaveTimer;
function markChanged(){dirty=true;renderSummary();renderPages();if(isVsReview()&&!extracting&&!reviewBusy){clearTimeout(scoreSaveTimer);const batch=active,review=draft;scoreSaveTimer=setTimeout(async()=>{if(active!==batch||draft!==review||!dirty)return;try{await saveDraft();status('Changes saved automatically.');}catch(error){status('Changes could not be saved. '+error.message+' Open Advanced Tools and choose Save to retry.');}},650);}}
function resetConfirmations(row,...keys){for(const key of keys)row[key]=false;}
function formatScore(value){if(value==null||String(value).trim()==='')return '';const number=Number(String(value).replace(/,/g,''));return Number.isFinite(number)?number.toLocaleString():clean(value);}

function alliancesReady(){return !!draft?.rows?.length&&draft.rows.filter(r=>!r.excluded).every(r=>r.allianceSet&&clean(r.alliance)&&clean(r.allianceServer));}
const isDonationReview=()=>/^DN[DW]-/.test(active?.bounty||'');
const isVsReview=()=>/^(VS|DN)[DW]/.test(active?.bounty||'');
function renderSetAlliances(){
 if(isVsReview()){
  const area=$('batch-alliance'),wasOpen=area.querySelector('details')?.open,tools=el('details'),summary=el('summary','Matching sources'),body=el('div');tools.className='score-match-sources';tools.open=!!wasOpen;body.className='score-source-body';
  const rosters=matchingRosterState.rosters;summary.append(el('span',rosters.map(r=>r.tag+' · '+r.members.length).join(' / ')||'Loading rosters…'));
  body.append(el('p','Matches include current names, aliases and previous names. Clear matches are accepted automatically.'));
  const reload=el('button','Refresh Rosters');reload.type='button';reload.disabled=matchingRosterState.status==='loading';reload.onclick=async()=>{await loadMatchingRosters(true);suggestPageMatches();};
  const alliances=el('button','Correct Screenshot Alliances');alliances.type='button';alliances.onclick=()=>confirmAlliancesForMatch(null);body.append(reload);if(!isDonationReview())body.append(alliances);
  if(matchingRosterState.status==='error'){tools.open=true;body.append(el('p',matchingRosterState.error));}
  tools.append(summary,body);area.replaceChildren(tools);return;
 }
 const area=$('batch-alliance');area.replaceChildren();area.append(el('span','Step 1 · Confirm the participating alliances'));area.append(el('small','Match against the selected alliances’ dated Toolkit rosters. Saved player matches and confirmed scores stay in place.'));
 const groups=allianceGroups(draft.rows.filter(r=>!r.excluded));for(const group of groups){const wrap=el('div');wrap.className='r4-set-alliance';const label=el('strong',group.label+' · Server '+(group.rows.find(r=>r.allianceServer)?.allianceServer||'not set')+' · '+group.rows.length+' rows'),edit=el('button','Edit alliance');edit.type='button';const confirmed=group.rows.every(r=>r.allianceSet),confirmGroup=el('button',confirmed?'✓ Alliance confirmed':'Confirm alliance');confirmGroup.type='button';confirmGroup.disabled=confirmed||group.key==='unknown';confirmGroup.onclick=()=>{if(!group.rows.every(r=>r.allianceServer)){confirmAlliancesForMatch(null);return;}for(const r of group.rows){r.alliance=group.label;r.allianceSet=true;}candidateCache.clear();markChanged();renderRows();status(alliancesReady()?'Alliances confirmed. Match players within their alliance, then save your review draft.':'Confirm the remaining alliance before matching players.');suggestPageMatches();};wrap.append(label,confirmGroup,edit);edit.onclick=()=>confirmAlliancesForMatch(null);area.append(wrap);}
 const source=el('div');source.className='r4-toolkit-source';source.setAttribute('role','status');
 const refresh=el('button',matchingRosterState.status==='loading'?'Loading published rosters…':matchingRosterState.status==='ready'?'Reload published rosters':'Load published rosters');refresh.type='button';refresh.disabled=!alliancesReady()||matchingRosterState.status==='loading';refresh.onclick=async()=>{matchingRequest++;candidateCache.clear();await loadMatchingRosters(true);renderRows();suggestPageMatches();};
 source.append(refresh);
 if(rosterPublishAccess===true){const publish=el('button','Publish roster export');publish.type='button';publish.className='r4-roster-publish';publish.onclick=()=>openRosterPublisher({call,onPublished:async()=>{matchingRequest++;candidateCache.clear();await loadMatchingRosters(true);renderRows();suggestPageMatches();}});source.append(publish);}
 if(rosterPublishAccess===null){rosterPublishAccess='loading';call({action:'hub-access'}).then(access=>{rosterPublishAccess=!!access?.accountsManage;if(draft)renderSetAlliances();}).catch(()=>{rosterPublishAccess=false;});}

 if(matchingRosterState.key===matchingRosterKey()&&matchingRosterState.status==='ready'){
  for(const roster of matchingRosterState.rosters){source.append(el('small','Dated Toolkit roster · '+roster.tag+' · Server '+roster.server+' · '+roster.members.length+' members · Retrieved '+new Date(roster.retrievedAt).toLocaleString()));source.append(el('small',roster.sourceTime?'Source observation: '+new Date(roster.sourceTime).toLocaleString():'This is a dated snapshot. The source does not report when membership was last observed.'));for(const warning of roster.warnings||[])source.append(el('small',typeof warning==='string'?warning:warning.message||'Source membership may be historical.'));}
 }else source.append(el('small',matchingRosterState.key===matchingRosterKey()&&matchingRosterState.status==='error'?matchingRosterState.error:'Load the published snapshots to see their dates and match players. Your saved review is kept.'));
 area.append(source);
 if(groups.length>2)area.append(el('small','More than two alliance labels were detected. Correct the extra groups to one of the two participating alliances.'));
}
function renderSummary(){
 if(!draft)return;
 const reward=document.querySelector('.r4-reward b');if(reward)reward.textContent='+'+(draft.rewardEligible===false?0:validReward()?rewardPoints():'—');
 const report=issues(draft.rows),reviewed=Array.from({length:active.fileCount},(_,index)=>index+1).filter(pageConfirmed).length;
 $('counts').textContent=isVsReview()?`${report.included.length-report.pending} ready · ${report.pending} need review · ${draft.rows.filter(r=>r.matchSource==='automatic-roster'&&!r.excluded).length} auto-matched · ${draft.rows.filter(r=>r.autoDuplicate&&r.excluded).length} repeated rows grouped`:`${draft.rows.length} suggested rows · ${report.included.length} included · ${report.unmatched} unmatched · ${report.pending} awaiting confirmation · ${report.duplicates} duplicate conflicts`;
 if(isVsReview()){
  const counts=$('counts');counts.replaceChildren();counts.className='r4-wide score-review-metrics score-simple-progress';
  const badge=el('strong',draft.rows.length?(report.pending+' Left'):'Ready to Read');counts.append(badge);
  const progress=el('progress');progress.max=Math.max(report.included.length,1);progress.value=report.included.length-report.pending;progress.setAttribute('aria-label',(report.included.length-report.pending)+' of '+report.included.length+' rows ready');counts.append(progress);
  const audit=coverage(draft.rows,active.fileCount);
  if(draft.rows.length){
   const list=el('div');list.className='score-coverage';
   for(const [label,value] of [['Ranks seen',audit.range],['Rank gaps',audit.gaps.join(', ')],['Unreadable ranks',audit.unknown],['Repeated rows',audit.repeats],['Unread pages',audit.empty.join(', ')]])if(value){
    const line=el('div');line.append(el('span',label),el('b',String(value)));list.append(line);
   }
   if(list.childElementCount)counts.append(list);
  }
  $('batch-title').textContent=draft.rows.length&&(audit.empty.length||audit.gaps.length||audit.unknown)&&!report.pending?'Check coverage':report.pending?'Match the Players':draft.rows.length?(isDonationReview()?'Donations Up to Date':'Scores Up to Date'):'Review Screenshots';
  $('batch-meta').textContent=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(active.gameDate+'T12:00:00Z'))+' · '+active.fileCount+' screenshots';
  $('extract').hidden=!!draft.rows.length;
  $('extract-status').hidden=!!draft.rows.length&&!extracting;
  const saved=$('score-save-state');if(saved)saved.textContent=dirty?'Saving changes…':draft.scoreSync?draft.scoreSync.publishedCount+(isDonationReview()?' donation totals saved':' scores saved'):'All changes saved';
  document.querySelector('.r4-data h2').textContent=onlyAttention?'Needs Review':'All Rows';
  $('score-needs-review').textContent='Needs Review'+(report.pending?' · '+report.pending:'');
  document.querySelector('.r4-page-action-bar').hidden=true;
 }
 $('coverage').textContent=`${active.fileCount} uploaded files · ${draft.rows.length} leaderboard rows found · ${reviewed} pages fully confirmed · ${report.duplicates} possible overlaps or duplicate conflicts.`;
 $('page-progress').textContent=`${reviewed} / ${active.fileCount} screenshots ${isVsReview()?'ready':'reviewed'}`;
 $('save').textContent=dirty?'Save Changes':'Changes Saved';
 renderSetAlliances();const pagePlan=planPageConfirmation(pageRows(),draft.rows,r=>candidateCache.get(candidateKey(r)),rowConfirmed),readyCount=pagePlan.ready.length;$('confirm-page').disabled=!alliancesReady()||!readyCount;$('confirm-page').textContent=pageConfirmed()?'✓ Page confirmed':'Confirm all on this page'+(readyCount?' ('+readyCount+')':'');let pageHelp=$('confirm-page-help');if(!pageHelp){pageHelp=el('p');pageHelp.id='confirm-page-help';pageHelp.setAttribute('role','status');$('confirm-page').after(pageHelp);}pageHelp.textContent=pageConfirmed()?'All included rows confirmed.':readyCount+' ready · '+pagePlan.unresolved+' need attention. Confirms selected players and unique exact matches; saves the draft.';if(!isVsReview()&&!alliancesReady())$('extract-status').textContent='Confirm the participating alliances above before matching players.';
 const confirmed=pageConfirmed(currentPage),indicator=$('page-state');
 indicator.className=`review-indicator ${confirmed?'approved':'pending'}`;
 indicator.firstChild.nodeValue=confirmed?'✓':'●';
 indicator.querySelector('.review-tooltip').textContent=confirmed?'Confirmed':'Needs confirmation';
 renderDecision();
}

async function evidence(page){
 if(isVsReview())return;
 const batch=active,request=++imageRequest;
 const current=()=>request===imageRequest&&active===batch&&currentPage===page;
 $('image').replaceChildren();$('image-status').textContent=`Loading page ${page}…`;
 try{
  const {url}=await call({action:'evidence',batchId:batch.id,sequence:page});if(!current())return;
  const image=el('img');image.dataset.batch=batch.id;image.dataset.page=String(page);image.alt=`Submitted leaderboard screenshot page ${page}`;
  image.onload=()=>{if(current()){$('image-status').textContent=`Original file ${page} of ${batch.fileCount}`;renderLaneEvidence();}};
  image.onerror=()=>{if(current())$('image-status').textContent='Image unavailable. Select the page again to retry.';};
  image.crossOrigin='anonymous';image.src=url;$('image').replaceChildren(image);
 }catch(error){if(current())$('image-status').textContent=error.message;}
}
async function evidenceUrl(page,batchId=active?.id){return (await call({action:'evidence',batchId,sequence:page})).url;}

function renderPages(){
 const pages=$('pages');pages.replaceChildren();
 if(!active)return;
 if(isVsReview()){pages.hidden=true;return;}pages.hidden=false;
 for(let page=1;page<=active.fileCount;page++){
  if(isVsReview()&&onlyAttention&&draft?.rows?.length&&pageConfirmed(page)&&page!==currentPage)continue;
  const button=el('button',`Page ${page}`),indicator=el('span',pageConfirmed(page)?'✓':'●');
  indicator.className=`review-indicator ${pageConfirmed(page)?'approved':'pending'}`;indicator.title=pageConfirmed(page)?'Confirmed':'Pending review';button.append(indicator);
  if(page===currentPage)button.classList.add('active');button.setAttribute('aria-pressed',String(page===currentPage));
  button.onclick=()=>selectPage(page);pages.append(button);
 }
}
const candidateCache=new Map();let matchingRequest=0;
let matchingRosterState={key:'',status:'idle',rosters:[],error:'',promise:null};
function matchingSelections(){return allianceGroups((draft?.rows||[]).filter(r=>!r.excluded)).map(group=>({server:Number(group.rows[0].allianceServer),tag:group.key==='nvsp'?'NvSP':String(group.label).match(/\[([^\]]+)\]/)?.[1]||String(group.label).trim()}));}
function matchingRosterKey(){if(isVsReview())return JSON.stringify([active?.id,'score-rosters',active?.gameDate]);return JSON.stringify([active?.id,matchingSelections().sort((a,b)=>a.server-b.server||a.tag.localeCompare(b.tag))]);}
async function loadMatchingRosters(force=false){
 if(!active||!draft||(!isVsReview()&&!alliancesReady()))return false;
 const key=matchingRosterKey(),batch=active,review=draft,selections=matchingSelections();
 if(matchingRosterState.key===key){if(matchingRosterState.status==='loading')return matchingRosterState.promise;if(!force)return matchingRosterState.status==='ready';}
 const state={key,status:'loading',rosters:[],error:'',promise:null};matchingRosterState=state;candidateCache.clear();
 state.promise=(async()=>{try{
  const result=isVsReview()?(/^VS/.test(batch.bounty)?await loadWeeklyPortalRoster(call,mondayOf(batch.gameDate+'T00:00:00Z')):await loadFullPortalRoster(call)):await call({action:'matching-rosters',batchId:batch.id,selections});
  if(active!==batch||draft!==review||matchingRosterState!==state||matchingRosterKey()!==key)return false;
  state.rosters=isVsReview()?[result]:validateMatchingRosters(result,selections);
  if(isVsReview()&&/^VS/.test(batch.bounty)){const weekData=await getWeekOpponent(call,mondayOf(batch.gameDate+'T00:00:00Z'));if(active!==batch||draft!==review||matchingRosterState!==state)return false;state.opponent=weekData.opponent;const opponent=opponentMatchingRoster(weekData);if(opponent)state.rosters.push(opponent);}
  state.status='ready';return true;
 }catch(error){if(matchingRosterState===state){state.status='error';state.error=error.message+' Retry the roster refresh; saved matches are kept.';}return false;
 }finally{if(active===batch&&draft===review&&matchingRosterState===state)renderSummary();}})();
 renderSummary();return state.promise;
}
function candidatesWithinRoster(row,{query,browse=false}={}){
 if(isVsReview()){if(matchingRosterState.status!=='ready')throw Error('Refresh the roster before matching.');return scoreRosterCandidates(matchingRosterState.rosters,row,{query,browse});}
 if(matchingRosterState.key!==matchingRosterKey()||matchingRosterState.status!=='ready')throw Error('The selected LW Toolkit roster is unavailable. Load the roster above before matching.');
 const tag=matchingSelections().find(s=>s.server===Number(row.allianceServer)&&allianceGroup(s.tag)===allianceGroup(row.alliance))?.tag;
 return rosterCandidates(matchingRosterState.rosters,{server:row.allianceServer,tag,names:query===undefined?nameReadings(row):[query],browse});
}
function rowMatchingRoster(row){return matchingRosterState.rosters.find(r=>allianceGroup(r.tag)===allianceGroup(row.alliance)&&(!row.allianceServer||String(r.server)===String(row.allianceServer)));}
function candidateKey(row){return JSON.stringify([active?.id,nameReadings(row),row.alliance,row.allianceServer,row.score,row.rank]);}
function setScoreReviewFilter(value){onlyAttention=value;document.querySelector('#score-needs-review')?.setAttribute('aria-pressed',String(value));document.querySelector('#score-all-rows')?.setAttribute('aria-pressed',String(!value));}
async function suggestPageMatches({jump=false}={}){
 if(!active||!draft||(!isVsReview()&&!alliancesReady()))return;
 const request=++matchingRequest,batch=active,review=draft;
 if(!await loadMatchingRosters())return;
 if(request!==matchingRequest||active!==batch||draft!==review)return;
 if(isVsReview()){
  const scopeChanges=isDonationReview()?scopeDonationRows(draft.rows,matchingRosterState.rosters[0]):0;
  const result=applyAutomaticRosterMatches(draft.rows,matchingRosterState.rosters);result.changed+=scopeChanges;
  for(const row of draft.rows.filter(r=>!r.excluded&&!rowConfirmed(r)))candidateCache.set(candidateKey(row),candidatesWithinRoster(row));
  if(jump&&onlyAttention){const first=draft.rows.find(r=>!r.excluded&&!rowConfirmed(r));if(first&&first.page!==currentPage){currentPage=first.page;selected=-1;evidence(currentPage);}}
  if(result.changed)markChanged();renderPages();renderRows();
  const remaining=issues(draft.rows).pending;$('extract-status').textContent=draft.rows.length?`${remaining?remaining+' items need review.':'All detected rows are matched.'} Clear roster matches are accepted automatically; use All Rows to inspect them.`:'Read the screenshots to find player names and scores.';
  if(result.changed||!draft.scoreSync&&draft.rows.length){try{await saveDraft();status('Approved scores saved for '+batch.gameDate+'. '+remaining+' items need review.');}catch(error){status('Matches are ready but could not be saved: '+error.message+' Use Save review draft to retry.');}}
  return;
 }
 for(const row of pageRows().filter(r=>!r.playerKey&&!r.excluded))candidateCache.set(candidateKey(row),candidatesWithinRoster(row).filter(p=>p.key));
 renderRows();$('extract-status').textContent='Roster matches ready. Confirm exact matches; compare possible matches before choosing.';
}
function acceptSelectedScorePlayer(row,profile,source='selected-roster'){if(isDonationReview()&&!isNvSPMember(profile))throw Error('Choose an NvSP member for donations.');delete row.publicationError;
 Object.assign(row,{playerKey:profile.key,playerName:profile.name,playerAlliance:profile.alliance||'',matchSource:source,autoMatchBlocked:false});
 if(isDonationReview()||source!=='player-search'||!row.allianceSet){row.alliance=profile.alliance||row.alliance;row.allianceServer=String(profile.server||row.allianceServer||'');}
 row.allianceSet=!!row.alliance&&!!row.allianceServer;row.playerChecked=true;row.allianceChecked=row.allianceSet;row.scoreChecked=readableScore(row);
}

function attachCandidate(row,profile){
 if(!draft?.rows.includes(row)||row.excluded)return false;
 let verified;try{verified=rosterMatchAvailability(candidatesWithinRoster(row,{browse:true}),draft.rows,row).find(p=>p.key===profile.key&&p.uid===profile.uid);}catch(error){status(error.message);return false;}
 if(!verified?.key||verified.linkState!=='linked'||verified.alreadyMatched){status('This player is already matched or is no longer available in this alliance roster. Reopen the player list.');return false;}
 if(isVsReview()){acceptSelectedScorePlayer(row,verified);markChanged();renderRows();saveDraft().catch(error=>status(error.message));return true;}
 document.querySelector('.r4-match-dialog')?.close?.();profileCache.set(verified.key,verified);row.playerKey=verified.key;row.playerName=verified.name;row.playerAlliance=verified.alliance||'';resetConfirmations(row,'playerChecked','allianceChecked');markChanged();renderRows();status('Linked '+verified.name+'. Check the score and screenshot alliance, then confirm and save draft.');return true;
}
function selectPage(page){if(reviewBusy)return;matchingRequest++;currentPage=page;selected=-1;renderPages();renderRows();renderSummary();evidence(page);$('editor').replaceChildren(el('p','Select a player name to search its LW Toolkit roster.'));suggestPageMatches();}

function checkbox(key,label,row,index){
 const wrapper=el('label'),input=el('input');wrapper.className='r4-row-confirm';input.type='checkbox';input.checked=!!row[key];
 wrapper.onclick=event=>event.stopPropagation();input.onclick=event=>event.stopPropagation();input.onchange=()=>{row[key]=input.checked;markChanged();renderRows();};wrapper.append(input,document.createTextNode(label));return wrapper;
}
function editable(label,value,onchange,type='text'){
 const wrapper=el('label',label),input=el('input');input.type=type;input.value=value??'';input.onclick=event=>event.stopPropagation();
 input.oninput=()=>{onchange(input.value);markChanged();};input.onblur=()=>renderRows();wrapper.append(input);return wrapper;
}
const scoreEvidence=createScoreEvidenceDeck({loadUrl:(page,batch)=>evidenceUrl(page,batch)});
function renderLaneEvidence(){
 if(isVsReview()&&active&&draft){scoreEvidence.observe({batchId:active.id,holders:document.querySelectorAll('.r4-lane-evidence[data-row]'),getRow:holder=>draft.rows[Number(holder.dataset.row)],getPageRows:page=>pageRows(page)});return;}
 const candidate=$('image')?.querySelector('img'),image=candidate?.dataset.batch===active?.id&&candidate?.dataset.page===String(currentPage)?candidate:null;
 for(const holder of document.querySelectorAll('.r4-lane-evidence[data-row]')){
  const row=draft?.rows[Number(holder.dataset.row)];if(!row||row.page!==currentPage)continue;
  renderScreenshotLaneEvidence({container:holder,row,rows:pageRows(),image,onOpen:()=>{const full=document.querySelector('.r4-full-evidence');if(full)full.open=true;$('image').scrollIntoView({block:'nearest'});}});
 }
}
function renderRows(){
 if($('rows')?.contains(document.activeElement)&&document.activeElement?.tagName==='INPUT'){renderSummary();return;}
 const tbody=$('rows'),anchor=isVsReview()?[...tbody.querySelectorAll('tr[data-row]')].filter(tr=>tr.getBoundingClientRect().bottom>90).map(tr=>({index:tr.dataset.row,top:tr.getBoundingClientRect().top})):[],editor=$('editor');if(editor&&tbody.contains(editor)){tbody.closest('.r4-data').append(editor);editor.hidden=true;}tbody.replaceChildren();if(!draft)return;
 const readyRows=new Set(planPageConfirmation(pageRows(),draft.rows,r=>candidateCache.get(candidateKey(r)),rowConfirmed).ready.map(item=>item.row));
 const query=$('filter').value.toLowerCase(),continuous=isVsReview(),visibleSet=continuous?new Set(visibleReviewRows(draft.rows,{onlyAttention,query})):null;let visible=0;
 draft.rows.forEach((row,index)=>{
 if(continuous?!visibleSet.has(row):row.page!==currentPage||(onlyAttention&&(rowConfirmed(row)||row.excluded))||query&&!`${row.name} ${row.alliance} ${row.playerName}`.toLowerCase().includes(query))return;visible++;
 const tr=el('tr');tr.dataset.row=String(index);tr.className=`${rowConfirmed(row)?'confirmed':'pending'}${index===selected?' selected':''}${row.excluded?' excluded-row':''}`;
 const data=el('td'),line=el('div');line.className='r4-single-row';
 const group=allianceGroups(draft.rows).find(g=>g.key===allianceGroup(row.alliance));const alliance=el('span',group?.label||row.alliance||'Not detected');alliance.className='r4-alliance-value';alliance.title='Detected: '+row.alliance+'. Edit this alliance for the whole set above.';
 const ready=readyRows.has(row),suggested=assessCandidates(candidateCache.get(candidateKey(row))||[]).candidate;
 const player=el('button');player.append(el('span',row.playerName||(ready?suggested?.name:null)||row.name||'Unnamed player'));const badge=el('span',rowConfirmed(row)?(row.matchSource==='automatic-roster'?'✓ Auto-matched':'✓ Matched'):row.playerKey?'Change player':ready?'✓ Exact match · ready':'⌕ Match player');badge.className=rowConfirmed(row)?'r4-confirmed-badge':'r4-match-prompt';player.append(badge);player.setAttribute('aria-label',(row.playerName||row.name)+' — '+(rowConfirmed(row)?'Confirmed; change match':row.playerKey?'Change match':'Match player'));player.type='button';player.className='r4-inline-player';player.title=row.playerKey?'Linked player — click to change':'Click to match this player';player.disabled=false;player.onclick=()=>selectRow(index);
 const score=editable(isVsReview()?'Score':'Suggested score',formatScore(row.score),value=>{delete row.publicationError;row.score=value.replace(/,/g,'');row.scoreResolved=true;resetConfirmations(row,'scoreChecked');});score.className='r4-inline-field r4-inline-score';score.querySelector('input').setAttribute('aria-label','Score for '+(row.playerName||row.name||'unreadable player'));if(isVsReview())score.querySelector('input').onblur=()=>{if(acceptReviewedReading(row))markChanged();};
 const actions=el('div');actions.className='r4-inline-actions';
 const issue=row.excluded?'Excluded row':row.publicationError?row.publicationError:isVsReview()&&conflictingScoreRows(draft.rows).has(row)?'Conflicting duplicate player or leaderboard position':unresolvedEvidence(row)?'Resolve the screenshot reading below':!/^\d{1,12}$/.test(row.score)?'Correct the score':!clean(row.alliance)?'Correct the alliance':'';
 const confirm=el('button',rowConfirmed(row)?'✓ Confirmed':'Confirm');confirm.type='button';confirm.disabled=row.excluded||rowConfirmed(row);confirm.title=issue||'Confirm player, alliance and score';confirm.onclick=async()=>{if(!isVsReview()&&!alliancesReady()){confirmAlliancesForMatch(index);return;}if(issue){status(issue+' before confirming this row.');score.querySelector('input')?.focus();return;}if(!row.playerKey){const profile=assessCandidates(candidateCache.get(candidateKey(row))||[]).candidate;if(!profile||Number(profile.nameSimilarity)!==1){selectRow(index);return;}if((!isVsReview()&&String(profile.server)!==String(row.allianceServer))||draft.rows.some(r=>r!==row&&!r.excluded&&r.playerKey===profile.key)){status('This suggestion needs review because its server or another assigned row conflicts.');selectRow(index);return;}row.playerKey=profile.key;row.playerName=profile.name;row.playerAlliance=profile.alliance||'';profileCache.set(profile.key,profile);}if(isVsReview()){const profile=candidatesWithinRoster(row,{browse:true}).find(p=>p.key===row.playerKey);if(profile)acceptSelectedScorePlayer(row,profile);}if(group&&group.key!=='unknown')row.alliance=group.label;row.playerChecked=row.allianceChecked=row.scoreChecked=true;markChanged();renderRows();status('Saving confirmed row…');try{if(await saveDraft())status(dirty?'Confirmed row saved. Newer edits still need saving.':'✓ '+(row.playerName||row.name)+' confirmed and draft saved.');}catch(error){status('Row is checked but could not be saved. '+error.message+' Use Save review draft to retry.');}};
 const more=el('button','Details');more.type='button';more.setAttribute('aria-expanded','false');
 const details=el('div');details.className='r4-inline-details';details.hidden=true;more.onclick=()=>{if(isVsReview())currentPage=row.page;details.hidden=!details.hidden;more.setAttribute('aria-expanded',String(!details.hidden));};
 if(row.publicationError){const warning=el('p',row.publicationError);warning.className='score-publication-error';score.append(warning);}
 details.append(el('p',issue||'Player, alliance and score are ready to confirm.'));
 if(!isVsReview()&&unresolvedEvidence(row)){details.hidden=false;more.setAttribute('aria-expanded','true');}
 if(row.ocrScoreConflict&&!row.scoreResolved){details.append(el('p',row.singleReading?'Check the score against the image.':row.orderWarning?'Scores rise at a lower rank. Check both positions and scores.':'The readers disagree about the score. Compare the original and choose a value, or type a correction above.'));for(const value of [...new Set([row.score,...(row.ocrScoreAlternatives||[])])]){const use=el('button','Use '+formatScore(value));use.onclick=()=>{row.score=value;row.scoreResolved=true;row.scoreChecked=false;if(isVsReview())acceptReviewedReading(row);markChanged();renderRows();};details.append(use);}}
 if(row.ocrRankConflict&&!row.rankResolved){details.append(el('p','The readers disagree about leaderboard position.'));for(const value of [...new Set([row.rank,...(row.ocrRankAlternatives||[])])]){const use=el('button',value?'Position '+value:'Position unreadable');use.onclick=()=>{row.rank=value;row.rankResolved=true;if(isVsReview())acceptReviewedReading(row);markChanged();renderRows();};details.append(use);}}
 if(row.layoutUncertain&&!row.layoutChecked){const checked=el('button','I checked this row against the screenshot');checked.onclick=()=>{row.layoutChecked=true;if(isVsReview())acceptReviewedReading(row);markChanged();renderRows();};details.append(el('p','Screenshot layout could not be detected reliably.'),checked);}
 if(row.rereadScore&&String(row.rereadScore)!==String(row.score)){const alternate=el('button','Use reread score '+formatScore(row.rereadScore));alternate.onclick=()=>{row.score=String(row.rereadScore);row.scoreResolved=true;row.scoreChecked=false;if(isVsReview())acceptReviewedReading(row);markChanged();renderRows();};details.append(el('p','A reread found a different score. Your saved value is kept until you choose.'),alternate);}
 details.append(el('p','Screenshot name: '+row.name+(row.playerKey?' · Linked to '+row.playerName+' · Current alliance: '+row.playerAlliance:'')));
 if(isVsReview()&&!row.excluded){
  const label=el('label','Leaderboard position'),field=el('input'),apply=el('button','Apply');
  field.type='number';field.min=1;field.max=9999;field.value=row.rank||'';label.append(field);apply.type='button';
  apply.onclick=()=>{
   if(!field.reportValidity())return;
   row.rank=Number(field.value)||0;row.rankResolved=true;
   delete row.publicationError;
   acceptReviewedReading(row);markChanged();renderRows();
  };
  details.append(label,apply);
 }else details.append(el('p',row.rank>0?'Leaderboard position: '+row.rank+' · read from screenshot':'Leaderboard position unreadable · optional; player and score can still be confirmed.'));
 const editName=editable('Screenshot name',row.name,value=>{row.name=value;row.autoMatchBlocked=true;resetConfirmations(row,'playerChecked');});details.append(editName);

 const exclude=el('button',row.excluded?'Include row':'Exclude duplicate / pinned row');exclude.type='button';exclude.onclick=()=>{row.excluded=!row.excluded;markChanged();renderRows();};details.append(exclude);
 if(!row.playerKey&&!isVsReview()){const candidates=candidateCache.get(candidateKey(row))||[];for(const profile of candidates){const pick=el('button','Use '+profile.name+' · '+profile.alliance+' · '+profile.strength);pick.type='button';pick.onclick=()=>attachCandidate(row,profile);details.append(pick);}}
 const state=el('span',row.excluded?'Excluded':rowConfirmed(row)?'✓ Confirmed':!alliancesReady()?'Confirm alliances to start':row.playerKey||ready?'Ready to confirm':'Needs a match');state.className='r4-row-state '+(rowConfirmed(row)?'is-confirmed':row.playerKey||ready?'is-ready':'is-unmatched');state.setAttribute('role','status');const undo=el('button','Undo');undo.type='button';undo.className='r4-lane-undo';undo.hidden=!rowConfirmed(row);undo.onclick=()=>{resetConfirmations(row,'playerChecked','allianceChecked','scoreChecked');row.checked=false;row.autoMatchBlocked=true;markChanged();renderRows();status('Confirmation removed. The player match and score are kept. Save the draft to keep this change.');};actions.append(state,confirm,undo,more);const playerCell=el('div');playerCell.className='r4-player-suggestions';playerCell.append(player);const reading=el('small','Screenshot text: '+(row.name||'Unreadable'));reading.dir='auto';playerCell.append(reading);if(row.playerKey){const remove=el('button','Remove match');remove.type='button';remove.className='r4-remove-match';remove.setAttribute('aria-label','Remove match for '+(row.playerName||row.name));remove.onclick=()=>{const previous=row.playerName||row.name;row.playerKey='';row.playerName='';row.playerAlliance='';row.checked=false;row.autoMatchBlocked=true;resetConfirmations(row,'playerChecked','allianceChecked','scoreChecked');markChanged();renderRows();status('Match removed for '+previous+'. Original screenshot name and score retained. Save review draft to keep this change.');};playerCell.append(remove);}if(!row.playerKey&&!row.excluded&&(isVsReview()||alliancesReady())){const candidates=candidateCache.get(candidateKey(row));if(candidates){const assessment=assessCandidates(candidates),best=assessment.candidate;playerCell.append(el('small',assessment.label));for(const partial of (isVsReview()?[]:candidates.filter(p=>p.partialMatch).slice(0,3))){const option=el('button','Partial “'+partial.matchedFragment+'” · Compare '+partial.name);option.type='button';option.className='r4-suggested-player';option.onclick=()=>selectRow(index);playerCell.append(option);}if(best&&!ready){const suggestion=el('button','Compare '+best.name);suggestion.type='button';suggestion.className='r4-suggested-player';suggestion.setAttribute('aria-label','Compare possible player: '+best.name);suggestion.onclick=()=>selectRow(index);playerCell.append(suggestion);}}else playerCell.append(el('small',matchingRosterState.status==='error'?'Roster unavailable — saved matches kept':'Finding closest roster names…'));}const evidence=el('div');evidence.className='r4-lane-evidence';evidence.dataset.row=String(index);const match=el('div');match.className='r4-lane-match';
 if(isVsReview()){
  const picker=el('button',row.playerName||'Choose Player');picker.type='button';picker.className='score-row-player';picker.disabled=row.excluded;picker.setAttribute('aria-label','Match player for '+(row.name||'unreadable name'));picker.setAttribute('aria-expanded',String(index===selected));picker.onclick=()=>selectRow(index);playerCell.prepend(picker);
 }
 if(isVsReview()){
  const picker=playerCell.querySelector('.score-row-player');
  for(const child of [...playerCell.children])if(child!==picker){if(child===player||child.classList.contains('r4-suggested-player')||child.classList.contains('score-closest'))child.remove();else details.append(child);}
  const identity=el('small',(row.playerKey?row.alliance+' · ':'')+(row.playerKey?(row.matchSource==='automatic-roster'?'Auto-matched':'Selected match'):'Read: '+(row.name||'Unreadable name')));identity.className='score-match-context';identity.title=row.name||'';if(row.rank)identity.prepend('#'+row.rank+' · ');playerCell.append(identity);

  state.textContent=row.excluded?'Excluded':rowConfirmed(row)?'✓ Ready':!row.playerKey?'Choose Player':!readableScore(row)?'Check Reading':conflictingScoreRows(draft.rows).has(row)?'Duplicate':'Check Score';
  details.prepend(el('p',row.matchReviewReason||row.exclusionReason||issue||'Match details'));
  details.append(undo);confirm.hidden=rowConfirmed(row)||row.excluded||!row.playerKey||!readableScore(row);confirm.textContent='Accept';
  more.textContent=!readableScore(row)&&!row.excluded?'Fix Reading':'Details';more.className='score-row-details';more.setAttribute('aria-label',more.textContent+' for '+(row.playerName||row.name));
  actions.replaceChildren(state,confirm,more);
 }
 match.append(alliance,playerCell,score);line.append(evidence,match,actions);data.append(line,details);tr.append(data);tbody.append(tr);
 });
 if(!visible){const tr=el('tr'),td=el('td');td.className='score-review-empty';const next=continuous?null:draft.rows.find(r=>r.page!==currentPage&&!r.excluded&&!rowConfirmed(r));td.append(el('strong',query?'No matching rows in this upload.':!draft.rows.length?'Ready to read your screenshots':next?'This screenshot is ready.':(!dirty&&draft.scoreSync?.pendingCount===0?'All approved scores are saved.':'All rows are matched.')));td.append(el('p',!draft.rows.length?'Read the upload once; clear roster matches will be handled automatically.':query?'Try another name or clear the filter.':next?'Continue to the next item that needs your attention.':'Switch to All Rows to inspect accepted matches. Approved scores save automatically.'));if(next&&!query){const button=el('button','Next To Review →');button.type='button';button.className='primary';button.onclick=()=>selectPage(next.page);td.append(button);}tr.append(td);tbody.append(tr);}renderLaneEvidence();renderSummary();if(isVsReview()){const keep=anchor.find(a=>tbody.querySelector('tr[data-row="'+a.index+'"]'));if(keep){const top=tbody.querySelector('tr[data-row="'+keep.index+'"]').getBoundingClientRect().top;window.scrollBy(0,top-keep.top);}}
}

function profileLine(label,value){const p=el('p');p.append(el('strong',`${label}: `),document.createTextNode(clean(value)||'Unknown'));return p;}
function profileCard(profile,row={}){
 const card=el('div');card.className='profile-card';card.append(profileLine('Alliance',row.playerAlliance||profile.alliance),profileLine('Server',profile.server),profileLine('Profession',profile.profession),profileLine('Hero power',profile.power),profileLine('Known names',[profile.translatedName,...(profile.aliases||[]),...previousMemberNames(profile)].filter(Boolean).join(' · ')));return card;
}
function renderProfile(row,profile={}){
 const card=profileCard(profile,row);
 $('profile-heading').textContent=row.playerName||profile.name||row.name||'Player profile';$('profile-preview').replaceChildren(card.cloneNode(true));return card;
}

// The pencil and bulk edit paths use the same validation, review and revision checks.
function profilePencils(body,profile,full,onSaved){
 let active;
 const buttons=new Map();
 function start(key,button,anchor){
  if(active&&active.key===key){active.host.querySelector('[data-field]').focus();return;}
  if(!canLeaveRecord(body,()=>start(key,button,anchor)))return;
  active?.close();
  if(!button){editPlayerOverview(body,profile,full,updated=>onSaved(updated,true));return;}
  const metric=!!anchor.dataset.metric,host=el(metric?'div':'dd');
  host.className='pr-editor-host';
  if(metric)anchor.parentElement.append(host);
  else anchor.append(host);
  anchor.classList.add('pr-active');
  active={key,button,host,metric,close(){
   host.remove();anchor.classList.remove('pr-active');
   button.setAttribute('aria-expanded','false');active=null;
   button.focus({preventScroll:true});
  }};
  editPlayerOverview(body,profile,full,updated=>onSaved(updated,key),active);
 }
 body.querySelector('.overview-edit').onclick=()=>start();
 for(const [key,label] of editableProfileFields(full)){
  const fact=body.querySelector('[data-fact="'+label+'"]');
  const anchor=fact||body.querySelector('[data-metric="'+key+'"]');
  if(!anchor)continue;
  const button=el('button');button.type='button';button.className='pr-pencil';
  button.dataset.edit=key;button.setAttribute('aria-expanded','false');
  const text=el('span','Edit');text.className='pr-sr';
  const name=el('span',label);name.className='pr-sr';
  button.append(recordIcon('edit'),text,' ',name);
  button.onclick=()=>start(key,button,anchor);
  buttons.set(key,button);
  if(fact){
   const detail=fact.querySelector('dd'),value=el('span');
   if(detail.getAttribute('translate')==='no'){detail.removeAttribute('translate');value.translate=false;}
   value.append(...detail.childNodes);detail.append(value,button);detail.className='pr-value';
  }else anchor.append(button);
 }
 for(const row of body.querySelectorAll('[data-fact]')){
  const label=row.dataset.fact;
  const field=profileFields.find(([,name])=>name===label);
  if(field?.[0]==='preferredLanguage'&&gameLanguage(full))continue;
  const locked=passportChoices.has(field?.[0])&&full.sharedPassport&&!full.canEditPassportFields;
  const tip=profileHelp(locked?'passportLocked':field?.[0]||label,label);
  if(tip)row.querySelector('dt').append(tip);
 }
 return buttons;
}

// Keep the Hub's R3+ designation only while Scout still shows R3.
function profileRank(profile,full){
 const rank=directoryRank(profile);
 return full.r3Plus&&rank==='R3'?'R3+':rank;
}

const profileFields=[
 ['name','Player name'],['translatedName','Translated name'],['preferredLanguage','Preferred language'],['aliases','Nicknames / aliases'],
 ['alliance','Alliance'],['server','Server'],['allianceRank','Member Rank'],['homeServer','Home server'],
 ['power','Hero power (M)'],['gamePower','Game Power'],['strongestHeroPower','Strongest hero power'],
 ['professionType','Profession'],['profession','Profession level'],['kills','Kills'],['hqLevel','Headquarters'],['vipLevel','VIP']
];
const profileNumbers=new Set(['power','gamePower','strongestHeroPower','profession','kills','hqLevel','vipLevel','homeServer']);
const passportChoices=new Set(['preferredLanguage','professionType']);
const gameLanguage=full=>currentMembers([full.details||{}]).length>0;
const editableProfileFields=full=>profileFields.filter(([key])=>
 !(key==='preferredLanguage'&&gameLanguage(full))&&
 !(full.sharedPassport&&!full.canEditPassportFields&&passportChoices.has(key)));
const professionName=value=>({engineer:'Engineer',warleader:'War Leader'})[String(value||'').toLowerCase().replaceAll(' ','')]||value;
function profileChoice(key,value){
 if(key==='preferredLanguage')return PASSPORT_LANGUAGES[value]||value;
 if(key==='professionType')return professionName(value);
 if(key==='aliases')return (value||[]).join(' · ');
 return value;
}

function editPlayerOverview(body,profile,full,onSaved,quick=null){
 const canDesignate=full.r3PlusRevision!=null&&currentMembers([full.details]).length>0;
 const oldValue=key=>key==='allianceRank'?profileRank(profile,full):
  key==='professionType'?professionName(full.details?.professionType):
  key==='preferredLanguage'?full.details?.preferredLanguage??profile.preferredLanguage:full.details?.[key];
 const form=el('form'),inputs=new Map(),fieldGroups={};
 const fields=editableProfileFields(full).filter(([key])=>!quick||key===quick.key);
 form.id='overview-inline-edit';
 if(quick){
  form.className='pr-editor';
  quick.host.append(form);
  quick.button.setAttribute('aria-expanded','true');
 }else{
  form.className='overview-inline-actions';
  body.dataset.editing='true';
  const editGrid=el('div'),intro=el('div');
  editGrid.className='record-edit-groups';intro.className='record-edit-intro';
  for(const label of ['Identity','Alliance Membership','Server Statistics']){
   const fieldset=el('fieldset');fieldset.className='record-edit-grid';
   fieldset.append(el('legend',label));editGrid.append(fieldset);fieldGroups[label]=fieldset;
  }
  intro.append(el('h3','Edit Player Details'),el('p','Identity, membership and server statistics. Changes stay linked to the same player.'));
  form.append(intro,editGrid);
  body.querySelector('.player-info-grid').hidden=true;
  body.querySelector('.overview-edit').hidden=true;
 }
 for(const [key,label] of fields){
  const input=el(key==='aliases'?'textarea':key==='allianceRank'||passportChoices.has(key)?'select':'input');
  input.setAttribute('aria-label',label);input.dataset.field=key;input.setAttribute('form',form.id);
  if(key==='aliases'){
   input.rows=3;input.maxLength=8050;input.placeholder='One nickname or alternate name per line';
  }else if(passportChoices.has(key)){
   const choices=key==='preferredLanguage'?Object.entries(PASSPORT_LANGUAGES):[['Engineer','Engineer'],['War Leader','War Leader']];
   const current=oldValue(key);
   if(current&&!choices.some(([code])=>code===current))choices.unshift([current,current]);
   if(!full.sharedPassport||!current)choices.unshift(['','Not recorded']);
   for(const [code,name] of choices){
    const option=el('option',name);option.value=code;
    if(code&&key==='preferredLanguage'){option.translate=false;option.lang=code;option.dir='auto';}
    input.append(option);
   }
   input.required=!!full.sharedPassport&&!!current;
  }else if(key==='allianceRank'){
   for(const rank of ['','R1','R2','R3',...(canDesignate?['R3+']:[]),'R4','R5']){
    const option=el('option',rank||'Not recorded');option.value=rank;input.append(option);
   }
  }else{
   input.type=profileNumbers.has(key)?'number':'text';input.maxLength=160;
   if(input.type==='number'){input.min=key==='homeServer'?'1':'0';input.max=({hqLevel:'100',homeServer:'999999'})[key]||'1000000000000000';
    input.step=key==='power'?'any':'1';input.inputMode=key==='power'?'decimal':'numeric';}
  }
  input.value=key==='aliases'?(full.details?.aliases||[]).join('\n'):oldValue(key)??'';
  if(['name','server'].includes(key))input.required=true;
  if(key==='server')input.pattern='[0-9]{1,6}';
  const field=el('label'),caption=el('span',label);
  field.append(caption,input);
  if(full.sharedPassport&&passportChoices.has(key))field.append(el('small','Saving this field also updates the player’s current Passport.'));
  if(key==='aliases'){
   field.className='record-alias-field';
   field.append(el('small','One nickname or alternate name per line'));
  }
  const group=['name','translatedName','preferredLanguage','aliases'].includes(key)?'Identity':['alliance','server','allianceRank','homeServer'].includes(key)?'Alliance Membership':'Server Statistics';
  const parent=quick?form:fieldGroups[group];
  parent.append(field);
  if(!quick||quick.metric){
   const tip=profileHelp(key,label);
   if(tip){
    // Keep interactive help outside the native label so opening it never focuses the input.
    const wrap=el('div');wrap.className='pr-field';
    field.before(wrap);wrap.append(field,tip);
   }
  }
  inputs.set(key,input);
 }
 inputs.get('allianceRank')?.parentElement.append(el('small','Verified game ranks replace manual changes across the Hub.'));
 const checkAlliance=inputs.has('alliance')?alliancePicker(inputs.get('alliance'),full.alliances):()=>false;
 const save=el('button','Review & save'),cancel=el('button','Cancel');
 save.className='record-save primary';cancel.type='button';
 const stopEditing=()=>{
  if(quick){quick.close();return;}
  form.remove();delete body.dataset.editing;
  body.querySelector('.player-info-grid').hidden=false;
  const edit=body.querySelector('.overview-edit');edit.hidden=false;edit.focus();
 };
 cancel.onclick=()=>{if(canLeaveRecord(body,stopEditing))stopEditing();};const feedback=el('p');feedback.setAttribute('role','status');const actions=el('div');actions.className='record-save-bar';const unsaved=el('span','No changes');unsaved.className='record-edit-status';feedback.className='record-save-message';
 unsaved.setAttribute('role','status');
 actions.append(unsaved,feedback,cancel,save);form.append(actions);
 const readValue=(key,input)=>passportChoices.has(key)?input.value||null:key==='aliases'?[...new Set(input.value.split('\n').map(v=>v.trim()).filter(Boolean))]:input.type==='number'?(input.value===''?null:Number(input.value)):input.value.trim();
 const baseline=new Map([...inputs].map(([key,input])=>[key,JSON.stringify(readValue(key,input))]));
 const changed=(key,input)=>JSON.stringify(readValue(key,input))!==baseline.get(key)||input.validity.badInput;
 function sync(){
  let count=0;
  for(const [key,input] of inputs){
   const dirty=changed(key,input);
   input.parentElement.classList.toggle('record-changed',dirty);
   if(dirty)count++;
  }
  if(count)form.dataset.recordDirty='true';else delete form.dataset.recordDirty;
  save.disabled=!count;
  unsaved.textContent=count?'Unsaved changes · '+count:'No changes';
  feedback.textContent='';
 }
 form.oninput=form.onchange=sync;sync();
 if(quick){
  inputs.get(quick.key).focus({preventScroll:true});
  const box=form.getBoundingClientRect(),viewport=body.getBoundingClientRect();
  if(box.bottom>viewport.bottom-12)body.scrollTop+=Math.min(box.top-viewport.top-12,box.bottom-viewport.bottom+12);
  else if(box.top<viewport.top)body.scrollTop+=box.top-viewport.top-12;
 }else{
  body.querySelector('.player-info-grid').after(form);body.scrollTop=0;inputs.get('name').focus();
 }
 form.onsubmit=async event=>{
  event.preventDefault();
  if(save.disabled)return;
  const allowNewAlliance=checkAlliance();
  if(allowNewAlliance===null)return;
  const changes={},lines=[];
  for(const [key,label] of fields){
   const input=inputs.get(key),value=readValue(key,input),old=oldValue(key);
   if(changed(key,input)){
    changes[key]=value;
    lines.push({label:key==='alliance'&&allowNewAlliance?'New alliance':label,before:String(profileChoice(key,old)??''),after:String(profileChoice(key,value)??'')});
   }
  }
  if(changes.professionType==='War Leader'&&full.sharedPassport&&full.passportWinWin){
   const t=key=>window.NovaHubI18n?.t(key)||key;
   lines.push({label:'Win Win unlocked',before:t('Yes'),after:t('No')});
  }
  if(canDesignate&&Object.hasOwn(changes,'allianceRank'))changes.r3PlusRevision=full.r3PlusRevision;
  if(!lines.length){sync();return;}
  feedback.textContent='';
  if(!await confirmPlayerChanges(body,profile.name,lines)||!form.isConnected)return;
  save.disabled=true;cancel.disabled=true;form.dataset.recordSaving='true';
  for(const input of inputs.values())input.disabled=true;
  unsaved.textContent='Saving shared player record…';
  try{
   const saved=await call({action:'profile',playerKey:profile.key,profileOperation:'save',confirmed:true,allowNewAlliance,expectedRevision:full.revision,changes});
   if(saved?.error||!saved?.details)throw Error(saved?.error||'Unable to save.');
   candidateCache.clear();matchingRequest++;
   delete form.dataset.recordDirty;delete form.dataset.recordSaving;
   window.dispatchEvent(new CustomEvent('nova-roster-imported',{detail:{photosChanged:false}}));
   onSaved({...profile,...saved.details});suggestPageMatches();
  }catch(error){
   unsaved.textContent='Unsaved changes';
   feedback.textContent='Not saved. If this player changed elsewhere, reopen the profile before trying again. '+error.message;
  }finally{
   delete form.dataset.recordSaving;
   for(const input of inputs.values())input.disabled=false;
   save.disabled=false;cancel.disabled=false;
  }
 };
}

function confirmPlanChange(title,lines){return new Promise(resolve=>{const dialog=el('dialog');dialog.className='strategy-dialog';dialog.setAttribute('aria-label',title);dialog.append(el('h2',title));for(const line of lines)dialog.append(el('p',line));const foot=el('footer'),cancel=el('button','Cancel'),save=el('button','Confirm & save');cancel.type=save.type='button';save.className='primary';cancel.onclick=()=>dialog.close();save.onclick=()=>{resolve(true);dialog.close();};dialog.onclose=()=>{resolve(false);dialog.remove();};foot.append(cancel,save);dialog.append(foot);document.body.append(dialog);dialog.showModal();});}
function planFormField(label,type,value){const wrap=el('label',label),input=el(type==='textarea'?'textarea':'input');if(type!=='textarea')input.type=type;if(type==='checkbox'){input.checked=!!value;wrap.prepend(input);}else{input.value=value||'';wrap.append(input);}input.setAttribute('aria-label',label);return {wrap,input};}
const tagModule=()=>import('./tag-manager.mjs?v=1');
const openTaggedPlayer=player=>showDirectoryProfile(player,'tags');
window.addEventListener('nova-tag-admin',async()=>{
 const host=$('tag-manager-admin');
 try{
  const module=await tagModule();
  if(host.isConnected)module.mountTagManager(host,call,openTaggedPlayer);
 }catch{host.replaceChildren(el('p','Unable to load. Try again.'));}
});

function drawPlayerBounties(body,full){
 const history=(full.bounties||[]).filter(item=>item.submittedByPlayer);
 body.append(el('p','This player’s submissions only. Scores recorded in someone else’s screenshots appear under the relevant activity tab.'));
 if(!history.length){const box=el('div');box.className='player-empty';box.append(el('h3','No personal bounty submissions'),el('p','Being listed in a leaderboard does not create a submission or award bounty points.'));body.append(box);return;}
 const tools=el('div');tools.className='hr-tools';const search=el('input');search.type='search';search.placeholder='Search bounty or date';search.setAttribute('aria-label','Search bounty history');const filter=el('select');filter.setAttribute('aria-label','Bounty status');for(const v of ['All statuses','approved','submitted','rejected']){const o=el('option',v);filter.append(o);}tools.append(search,filter);body.append(tools);const list=el('div'),pager=el('div');body.append(list,pager);let page=0;
 const render=()=>{list.replaceChildren();pager.replaceChildren();const rows=history.filter(r=>(filter.value==='All statuses'||r.state===filter.value)&&[r.bounty,r.gameDate].join(' ').toLowerCase().includes(search.value.trim().toLowerCase()));page=Math.min(page,Math.max(0,Math.ceil(rows.length/10)-1));
 for(const item of rows.slice(page*10,page*10+10)){const card=el('details');card.className='bounty-history-row';card.append(el('summary',`${item.bounty} · ${item.gameDate||'—'} · ${item.state} · ${item.pointsAwarded??0} points awarded`));card.append(profileLine('Submitted',item.submittedAt?new Date(item.submittedAt).toLocaleString():'Not submitted'),profileLine('Screenshots',String(item.fileCount||0)),profileLine('Reviewed',item.reviewedAt?new Date(item.reviewedAt).toLocaleString():'Awaiting review'));if(item.reviewNote)card.append(el('p',item.reviewNote));list.append(card);}
 if(!rows.length)list.append(el('p','No submissions match these filters.'));const prev=el('button','Previous'),next=el('button','Next');prev.disabled=page===0;next.disabled=(page+1)*10>=rows.length;prev.onclick=()=>{page--;render();};next.onclick=()=>{page++;render();};pager.append(prev,el('span',` ${rows.length} submissions · Page ${page+1} of ${Math.max(1,Math.ceil(rows.length/10))} `),next);};search.oninput=filter.onchange=()=>{page=0;render();};render();
}

function setPlayerPhoto(container,value,name){
 const source=rosterPhotoUrl(value?.startsWith?.('data:')?value:null);
 if(container.photoSource===source)return;
 container.photoSource=source;
 container.title='';
 const fallback=()=>portraitPlaceholder(container);
 if(!source){fallback();container.title='No profile photo saved';return;}
 const image=playerImage(source,document,false);
 image.alt=(name||'Player')+' profile photo';
 image.addEventListener('load',()=>{if(container.photoSource===source)container.replaceChildren(image);},{once:true});
 image.onerror=()=>{if(container.photoSource===source){fallback();container.title='Profile photo unavailable';}};
}

function drawPlayerHR(body,profile,full,alerts,alertId){
 const root=el('div','Loading…');
 root.className='player-notes';
 const heading=body.querySelector('h2');
 body.append(root);
 const open=async()=>{
  try{
   const [notes]=await Promise.all([import('./player-notes.mjs?v=1'),loadSectionStyles(document,'player-notes')]);
   if(full.refreshExcuseNotes){
    const fresh=await call({action:'profile',playerKey:profile.key,includeActivity:true});
    if(!root.isConnected)return;
    if(fresh.key!==profile.key||!Array.isArray(fresh.hr)||fresh.error)throw Error('Notes unavailable');
    full.hr=fresh.hr;delete full.refreshExcuseNotes;
   }
   if(root.isConnected)notes.mountPlayerNotes(root,{heading,profile,full,call,canLeaveRecord,alerts,alertId});
  }catch{
   if(!root.isConnected)return;
   const retry=el('button','Try again');retry.type='button';
   retry.onclick=()=>{root.textContent='Loading…';void open();};
   root.replaceChildren(el('p','Notes could not be opened.'),retry);
  }
 };
 void open();
}

const playerTools={};
import {launchPassport} from './passport-launch.mjs?v=1';
let stopPassport;
function clearMemberView(){
 stopPassport?.();
 stopPassport=null;
}
window.addEventListener('pagehide',clearMemberView);
// Only the leadership profile response carries this date. Do not merge it
// into directory records, editable details, player caches or exports.
function paintBirthday(node){
 const [month,day]=node.dateTime.split('-').map(Number);
 const locale=document.documentElement.lang||'en';
 node.textContent=new Intl.DateTimeFormat(locale,{month:'long',day:'numeric',calendar:'gregory',timeZone:'UTC'}).format(Date.UTC(2000,month-1,day));
}
function showBirthday(title,birthday){
 const {month,day}=birthday||{};
 if(!Number.isInteger(month)||!Number.isInteger(day)||month<1||month>12||
    day<1||day>new Date(Date.UTC(2000,month,0)).getUTCDate())return;
 const note=el('span'),date=el('time');
 note.className='profile-birthday';
 date.dateTime=String(month).padStart(2,'0')+'-'+String(day).padStart(2,'0');
 date.setAttribute('translate','no');date.dir='auto';
 paintBirthday(date);
 note.append(el('span','Birthday'),' ',date);
 title.querySelector('p').append(note);
}
function clearBirthday(){
 document.querySelector('#directory-profile .profile-birthday')?.remove();
}
window.addEventListener('nova-language-change',()=>{
 const date=document.querySelector('#directory-profile[open] .profile-birthday time');
 if(date)paintBirthday(date);
});
window.addEventListener('pagehide',clearBirthday);
export function configurePlayerTools(access,editors,hubCall){
 clearBirthday();
 for(const item of document.querySelectorAll(".reported-chat,.chat-history"))item.remove();
 clearMemberView();
 playerTools.previewAccess={role:access.role,allowed:access.allowed};
 playerTools.hubCall=hubCall;
 playerTools.protect=access.role==='master'||(access.role==='r4'&&access.alliances?.includes('NvSP'));
 playerTools.scout=playerTools.protect||(access.role==='alliance_admin'&&access.alliances?.includes('NvSP'));
 playerTools.tags=!!(playerTools.protect||access.accountsManage);
 playerTools.absences=access.role==='master'||!Array.isArray(access.alliances)||access.alliances.includes('NvSP');
 playerTools.replyButton=(topic,member)=>replyButton(hubCall,topic,member);
 scoreWorkspace.tools.append(playerTools.replyButton('vs'),replyTrainingButton('vs'));
 playerTools.discord=editors?async(host,profile)=>{
  const [admin]=await Promise.all([import('./discord-admin.mjs?v=game-info-1'),loadSectionStyles(document,'discord')]);
  if(host.isConnected)await admin.mountDiscord(host,hubCall,editors,profile);
 }:null;
 return (member,tab,noteId,read)=>showDirectoryProfile(member,tab,null,false,false,noteId?{alertId:noteId}:null,read);
}
async function showDirectoryProfile(profile,initialTab='all',matchContext=null,fromDiscord=false,saved=false,initialJump=null,initialRead=null){
 clearMemberView();
 profileCache.set(profile.key,profile);const out=$('directory-profile');out.profileAlerts?.dispose();out.photos?.dispose();if(out.parentElement!==document.body)document.body.append(out);out.classList.toggle('discord-drawer',fromDiscord||(out.open&&out.classList.contains('discord-drawer')));out.replaceChildren();
 const header=el('header'),identity=el('div'),avatar=el('div'),title=el('div'),heading=el('h2',profile.name||'Player profile');header.className='player-header';identity.className='player-identity';avatar.className='player-avatar';portraitPlaceholder(avatar);const nameLine=el('div');nameLine.className='player-name-line';heading.setAttribute('translate','no');heading.title=heading.textContent;nameLine.append(heading);
 const paintGender=record=>{
  nameLine.querySelector('.profile-gender-marker')?.remove();
  const marker=profileGenderMarker(record);
  if(marker)heading.after(marker);
 };
 const paintFlag=value=>{nameLine.querySelector('.profile-flag-badge')?.remove();const badge=profileFlagBadge(value);if(badge)nameLine.append(badge);};paintFlag(profile.profileFlag);title.append(nameLine,el('p',`[${profile.alliance||'Unknown'}] · Server ${profile.server||'—'}`));
 const presenceSlot=el('span');presenceSlot.className='player-presence';presenceSlot.setAttribute('aria-hidden','true');
 const availability=el('div');availability.className='player-availability';availability.append(presenceSlot);identity.append(avatar,title);header.append(identity);
 const close=el('button');close.className='player-close';close.setAttribute('aria-label','Close');close.append(recordIcon('close'));
 close.onclick=()=>{if(canLeaveRecord(out,()=>out.close()))out.close?out.close():out.replaceChildren();};
 out.oncancel=event=>{if(!canLeaveRecord(out,()=>out.close()))event.preventDefault();};
 out.oninput=event=>{
  const form=event.target.form;
  if(form&&form.id!=='overview-inline-edit'&&!form.classList.contains('mp-fields'))form.dataset.recordDirty='true';
 };
 const actions=profileActions(close);actions.append(availability);header.append(actions);out.append(header);out.setAttribute('aria-label',`${profile.name||'Player'} profile`);if(out.showModal&&!out.open)out.showModal();
 const layout=el('div'),tabs=el('nav'),body=el('section');layout.className='player-layout';tabs.className='player-tabs';tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Player profile sections');body.className='player-body';body.setAttribute('role','tabpanel');layout.append(tabs,body);out.append(layout);body.textContent='Loading player record…';let passportRequest;const readPassport=()=>passportRequest||(passportRequest=fetchPlayerPassport(profile.key).catch(error=>{passportRequest=null;throw error;}));
 if(profile.avatarUrl?.startsWith('data:image/'))setPlayerPhoto(avatar,profile.avatarUrl,profile.name);
 if(initialTab==='squads')void readPassport().catch(()=>{});
 const storm=createStormPanel(call,profile.key);
 if(['all','pvp','desert_storm','canyon_storm'].includes(initialTab))storm.warm();
 try{const {profileBirthday,...full}=await (initialRead??call({action:'profile',playerKey:profile.key,includeActivity:true,...(playerTools.scout?{includeBirthday:true}:{})}));if(!heading.isConnected||!out.open)return;const matched=Boolean(profile.key&&full.key===profile.key&&full.details&&!full.error&&full.ok!==false);
  if((full.key!=null&&full.key!==profile.key)||full.error||full.ok===false){
   reconcileProfileGender({key:profile.key,profileGender:null});
   throw Error('Unable to load player record');
  }
  const report=matched&&playerTools.scout?full.chatRestriction:null;
  reconcileChatRestriction(profile.key,report);
  if(report)mountChatRestriction(title,{key:profile.key,server:full.details.server,chatRestriction:report},true);
  const status=matched?full.rosterPresence:null;
  presenceSlot.replaceWith(presenceLabel(status,null,matched&&playerTools.scout&&isNvSPMember({...full.details,key:full.key})));
  if(matched&&(full.rosterTimezone||full.rosterEstimatedTimezone)){
   const clock=playerClock(el,{server:full.details.server,rosterTimezone:full.rosterTimezone,rosterEstimatedTimezone:full.rosterEstimatedTimezone});
   if(clock.title){
    const line=el('span');line.className='player-local-time';
    line.append(el('span',full.rosterTimezone?'Local time':'Estimated local time'),clock);availability.append(line);
   }
  }
  if(full.discordBanned){const warning=el('strong','Banned from Discord');warning.className='record-discord-ban';header.after(warning)}Object.assign(profile,full.details||{});
  // Only the authorized, matching response can display this setting.
  profile.profileGender=matched?full.profileGender:null;
  reconcileProfileGender(profile);
  paintGender(profile);
  if(gameLanguage(full))profile.preferredLanguage=full.details.preferredLanguage;else if(!Object.hasOwn(full.details||{},'preferredLanguage'))profile.preferredLanguage??=profile.memberIntake?.preferredLanguage;if(Object.hasOwn(full,'directoryAllianceRank'))profile.directoryAllianceRank=full.directoryAllianceRank;else delete profile.directoryAllianceRank;if(Object.hasOwn(full,'profileFlag'))profile.profileFlag=full.profileFlag;paintFlag(profile.profileFlag);heading.textContent=profile.name||'Player profile';heading.title=heading.textContent;setPlayerPhoto(avatar,full.avatarUrl?.startsWith('data:image/')?full.avatarUrl:null,profile.name);const badges=el('div');badges.className='profile-access-badges';const rankValue=profileRank(profile,full);const rank=el('span',rankValue||'Member Rank not recorded');rank.className=rankValue?'alliance-rank-badge':'rank-unrecorded';rank.title='Member Rank (R1–R5). Account access is shown separately.';badges.append(rank);if(['R4','R5'].includes(rankValue))badges.append(el('span','Leader'));title.querySelector('p').textContent=`[${profile.alliance||'Unknown'}] · Server ${profile.server||'—'}`;const portal=full.portalAccess;for(const [label,key] of [['Alliance Hub','allianceHub'],['Transfer Portal','transferPortal']]){const badge=el('span',label+': '+(portal?.linked?portal[key]:'Not linked'));badge.className='record-access-badge';badge.title=portal?.linked?'Verified account access. Roster-based leadership access is limited to the Alliance Hub.':'No admin account has been linked to this player yet.';badges.append(badge);}title.append(badges);if(profile.allianceRank==='R3'){
  if(full.r3Plus===true)badges.prepend(r3PlusBadge());
  else if(typeof full.r3Plus!=='boolean')loadR3Plus(call).then(players=>{if(badges.isConnected&&players.some(p=>p.key===profile.key&&isR3Plus(p)))badges.prepend(r3PlusBadge());}).catch(()=>{});
 }
 if(Number(profile.server)>=1573&&Number(profile.server)<=1700){const tierBadge=el('span','Power class: loading…');badges.append(tierBadge);loadTiers().then(b=>{tierBadge.textContent='Power class: '+tierOf(powerOf(profile),b);tierBadge.title='LWServers THP bands · '+b.generatedAt.slice(0,10)+' · not a spending classification';});}
 if(matched&&playerTools.scout)showBirthday(title,profileBirthday);
 const photos=out.photos=attachPhotos({avatar,key:profile.key,name:profile.name,user});
 if(!avatar.photoSource)photos.available?.then(rows=>{
  if(avatar.isConnected&&out.photos===photos)displayCopy(avatar,rows.find(r=>r.current&&r.slot===1)?.copy);
 });
 out.onclose=()=>{if(!out.open){clearMemberView();clearBirthday();title.querySelector('.reported-chat')?.remove();body.querySelector('.chat-history')?.remove();out.photos?.dispose();}};
 let linksChanged=false,tagSummary;
 const sapphire=isNvSPMember(profile);
 const permission=playerTools.previewAccess;
 const viewKey=profile.key;
 const masterView=matched&&sapphire&&permission?.role==='master'&&permission.allowed!==false;
 const showAbsences=sapphire&&playerTools.absences;
 const choices=[
  ['all','Overview'],...(playerTools.scout?[['ownership','Player history']]:[]),['squads','Passport'],
  ...(sapphire||playerTools.discord?[['discord','Discord']]:[]),
  ['log','Member Log'],['hr','Notes & Follow-Ups'],...(playerTools.scout?[['movement-report','Alliance moves']]:[]),
  ...(showAbsences?[['absences','Absences']]:[]),
  ...(sapphire?[['penalties','Penalties']]:[]),
  ...(playerTools.tags?[['tags','Player tags']]:[]),
  ['vs','Alliance Duel'],['donations','Alliance Donations'],
  ['kills','Kill history'],...(playerTools.scout?[['total-power','Total Individual Power']]:[]),
  ...(sapphire?[['ranking','Ranking']]:[]),['reports','Reports'],
  ['pvp','Canyon/Desert Storm'],
  ...(document.querySelector('[data-hub-view="war-logs"]:not([hidden])')?[['war-logs','War logs']]:[]),
  ...(document.querySelector('[data-hub-view="member-logs"]:not([hidden])')?[['member-logs','Alliance membership']]:[]),
  ['trains','Trains'],['meteorite','Meteorite'],
  ['season','Season Events'],['contributions','Season Contributions'],
  ...(document.querySelector('[data-hub-view="stars"]:not([hidden])')?[['stars','Alliance Stars']]:[]),
  ...((full.bounties||[]).length?[['bounties','Legacy Bounties']]:[])
 ];
 const facts=(label,values)=>{const section=el('section');section.className='player-info-card';section.append(el('h3',label));const list=el('dl');for(const [key,value] of values){const pair=el('div');pair.dataset.fact=key;const detail=el('dd',value===undefined||value===null||value===''?'Not recorded':String(value));if(value!=null&&value!==''&&['Player name','Translated name','Preferred language','Nicknames / aliases','Previous in-game names','Player UID','Alliance','Server','Home server'].includes(key))detail.setAttribute('translate','no');pair.append(el('dt',key),detail);list.append(pair);}section.append(list);return section;};
 const empty=(title,description)=>{const box=el('div');box.className='player-empty';box.append(el('h3',title),el('p',description));body.append(box);};
 const mountPvp=async(panel,overview)=>{
  try{
   await storm.mount(panel,{overview,aliases:profile.aliases,open:detail=>{
    out.close();window.dispatchEvent(new CustomEvent('nova-pvp-open',{detail}));
   }});
  }catch{const retry=el('button','Try Again');retry.onclick=()=>mountPvp(panel,overview);panel.replaceChildren(retry);}
 };
 const activityDetails=item=>{
  const details=el('details');
  details.append(el('summary','Full details'));const evidence=(full.bounties||[]).find(b=>b.bounty===item.bounty&&b.gameDate===item.date);details.append(profileLine('Source',item.bounty),profileLine('Record','Confirmed leaderboard score · no bounty reward for being listed'));if(evidence){details.append(profileLine('Screenshots',String(evidence.fileCount||0)),profileLine('Review status',evidence.state),profileLine('Reviewed',evidence.reviewedAt?new Date(evidence.reviewedAt).toLocaleString():'Not recorded'));if(evidence.reviewNote)details.append(el('p',evidence.reviewNote));}
  return details;
 };
 let alerts;
 const penalties=sapphire?preparePenaltyTab(call,profile.key,data=>alerts.penalties(data),playerTools.scout&&!playerTools.protect):null;
 const preferences={};
 const logKeys=new Set(['hr','absences']);
 const logTabs=el('div');logTabs.className='pr-log-tabs';
 logTabs.setAttribute('role','tablist');logTabs.setAttribute('aria-label','Member Log');
 const ownership=playerTools.scout?attachOwnership({call,key:profile.key,header,badges,photos:photos.available,open:()=>draw('ownership')}):null;
 const draw=(key,jump=null)=>{
 if(key==='log')key='hr';
 if(key==='desert_storm'||key==='canyon_storm')key='pvp';if(!choices.some(c=>c[0]===key))key='all';
 if(body.querySelector('[data-record-saving=true]'))return;
 if(body.dataset.editing&&editableTargets.has(jump?.target)){locateField(body,jump);return;}
 if(!canLeaveRecord(body,()=>draw(key,jump)))return;
 if(key==='all'&&linksChanged)return showDirectoryProfile(profile,'all',matchContext,false,false,jump);
 const inLog=logKeys.has(key);
 body.classList.remove('participation-reports');body.replaceChildren();
 for(const bar of [tabs,logTabs]){
  for(const button of bar.querySelectorAll('[role=tab]')){
   const active=button.dataset.key===(bar===tabs&&inLog?'log':key);
   button.setAttribute('aria-selected',String(active));button.tabIndex=active?0:-1;
  }
 }
 tabs.querySelector('[aria-selected=true]')?.scrollIntoView({inline:'nearest',block:'nearest'});
 if(inLog)body.append(logTabs);
 body.dataset.section=key;delete body.dataset.editing;body.scrollTop=0;body.setAttribute('aria-labelledby','record-tab-'+key);const name=choices.find(c=>c[0]===key)[1];body.append(el('h2',name));
 explainProfileSection(body.querySelector('h2'),key,name);
 if(jump||!out.contains(document.activeElement)){body.tabIndex=-1;body.focus({preventScroll:true});}
 if(key==='squads'&&masterView){
  const labels={
   en:['Open as player','Allow pop-ups and try again.'],de:['Als Spieler öffnen','Pop-ups zulassen und erneut versuchen.'],
   fr:['Ouvrir en tant que joueur','Autorisez les fenêtres contextuelles et réessayez.'],
   pt:['Abrir como jogador','Permita pop-ups e tente novamente.'],es:['Abrir como jugador','Permite ventanas emergentes y vuelve a intentarlo.'],
   vi:['Mở với tư cách người chơi','Cho phép cửa sổ bật lên rồi thử lại.'],ko:['플레이어로 열기','팝업을 허용하고 다시 시도하세요.'],
   pl:['Otwórz jako gracz','Zezwól na wyskakujące okna i spróbuj ponownie.'],ar:['فتح بصفة اللاعب','اسمح بالنوافذ المنبثقة وحاول مجددًا.'],
   'zh-CN':['以玩家身份打开','请允许弹出窗口后重试。'],'zh-TW':['以玩家身分開啟','請允許彈出視窗後重試。'],
   id:['Buka sebagai pemain','Izinkan pop-up dan coba lagi.']
  };
  const [caption,blocked]=labels[document.documentElement.lang]||labels.en;
  const actions=el('span'),launch=el('button',caption+' ↗'),notice=el('span');
  actions.className='mr-profile-actions';
  launch.type='button';launch.className='primary';
  launch.title=caption+' · nova.join1616.com · 15 min';
  notice.setAttribute('role','status');
  actions.append(launch,notice);
  body.querySelector('h2').append(actions);
  launch.onclick=()=>{
   const owner=user;
   const active=()=>!!owner&&user===owner&&out.open&&heading.isConnected&&profile.key===viewKey&&permission===playerTools.previewAccess;
   if(!active())return;
   clearMemberView();
   stopPassport=launchPassport({playerKey:viewKey,active,call,
    manage:()=>draw('penalties',{target:'eligibility'}),
    onSaved:current=>{
     passportRequest=null;
     const stats=profileStatsFromPassport(current);
     if(current.profession)stats.professionType=current.profession;
     Object.assign(profile,stats);Object.assign(full.details,stats);
     full.passportWinWin=current.winWinUnlocked;
     clearDirectoryCache();invalidateCurrentRoster();
     if(body.dataset.section==='squads'&&!body.querySelector('[data-record-dirty=true],[data-record-saving=true]'))draw('squads');
    }});
   notice.textContent=stopPassport?'':blocked;
  };
 }
 if(key==='absences'){renderRecordAbsences(body,profile,jump?.alertId);return;}
 if(['all','trains','vs','pvp','penalties'].includes(key)){
  const topic=['trains','vs'].includes(key)?key:'canyon';
  const actions=el('span');
  actions.className='mr-profile-actions';
  actions.append(replyTrainingButton(topic));
  if(sapphire&&playerTools.replyButton)actions.append(playerTools.replyButton(topic,profile));
  body.querySelector('h2').append(actions);
 }
 if(key==='discord'){
  if(playerTools.discord){
   const host=el('div');host.className='family-admin fa-record';body.append(host);
   const load=()=>{
    host.textContent='Loading Nova Family…';
    playerTools.discord(host,{key:profile.key,
     open:member=>{
      const next=()=>showDirectoryProfile({...member});
      if(canLeaveRecord(out,next))next();
     },
     updated:({banned,linksChanged:changed})=>{
      if(!heading.isConnected)return;
      const warning=out.querySelector('.record-discord-ban');
      if(banned===false)warning?.remove();
      else if(banned&&!warning){const marker=el('strong','Banned from Discord');marker.className='record-discord-ban';header.after(marker);}
      if(changed){passportRequest=null;linksChanged=true;}
     }
    }).catch(()=>{
     const retry=el('button','Retry');retry.type='button';retry.onclick=load;
     host.replaceChildren(el('p','Could not load Discord management.'),retry);
    });
   };
   load();
  }
  if(sapphire){
   const panel=el('div');body.append(panel);showPlayerDiscord(panel,profile.key,savePlayerPassport);
  }
  return;
 }
 if(key==='kills'||key==='total-power'){
  const panel=el('section');panel.className='intel-profile';body.append(panel);
  const load=async(force=false)=>{
   if(force)passportRequest=null;
   panel.replaceChildren(el('p','Loading history…'));
   try{
    const [module,record]=await Promise.all([import('./player-intel-history.mjs?v=1'),readPassport()]);
    if(panel.isConnected)module.renderIntelHistory(panel,record,key,()=>load(true));
   }catch{
    const retry=el('button','Try again');retry.type='button';retry.onclick=()=>load(true);
    panel.replaceChildren(el('p','Could not load this history.'),retry);
   }
  };
  load();return;
 }
 if(key==='squads'){const panel=el('div');body.append(panel);loadPlayerSquads(panel,profile.key,{read:readPassport,gameLanguage:gameLanguage(full),addAlt:jump?.target==='add-alt',updated:record=>{passportRequest=record?Promise.resolve(record):null;if(record?.current){const stats=profileStatsFromPassport(record.current);
  if(gameLanguage(full)||record.current.preferredLanguage)stats.preferredLanguage=record.current.preferredLanguage;
  if(record.current.profession)stats.professionType=record.current.profession;
  full.passportAccounts=record.current.planning;full.passportWinWin=record.current.winWinUnlocked;
  Object.assign(profile,stats);Object.assign(full.details,stats);full.revision=record.playerRevision??full.revision;}}}).then(()=>{
  if(panel.isConnected&&jump?.target)panel.querySelector('#passport-view-'+jump.target)?.click();
 });return;}
 if(key==='pvp'){
  const panel=el('section');body.append(panel);mountPvp(panel);
  const archive=el('details');archive.className='pp-archive';archive.append(el('summary','Enrollment history'));
  const history=(full.activity||[]).filter(row=>['desert_storm','canyon_storm'].includes(row.metric));
  for(const row of history){
   const line=el('p');line.append(el('strong',row.metric==='desert_storm'?'Desert Storm':'Canyon Storm'),' · ',row.date,' · ',formatScore(row.score));archive.append(line);
  }
  archive.ontoggle=()=>{if(archive.open){archive.ontoggle=null;loadStormHistory(archive,call,profile.key);}};
  body.append(archive);return;
 }
 if(key==='season'){const panel=el('section');body.append(panel);renderSeasonHistory(panel,call,profile.key,profile.power);return;}
 if(key==='contributions'){const panel=el('section');body.append(panel);renderPlayerContributions(panel,call,profile.key);return;}
 if(key==='trains'){const panel=el('section');body.append(panel);loadTrainHistory(panel,call,profile.key);return;}
 if(key==='reports'){const panel=el('section');body.append(panel);renderReports(panel,{...full,key:profile.key,scoreService:full.scoreService||profile.scoreService});return;}
 if(key==='ranking'||key==='penalties'){
  const panel=el('section');body.append(panel);
  if(key==='ranking')penalties.ranking(panel);else penalties.mount(panel,jump?.alertId);return;
 }
 if(key==='movement-report'&&playerTools.scout){
  const panel=el('div','Loading…');body.append(panel);
  Promise.all([import('./movement-report.mjs?v=multi-964'),loadSectionStyles(document,key)]).then(([m])=>{
   if(!panel.isConnected||!out.open)return;
   const report=m.createReport(panel,playerTools.hubCall,null,profile.key);
   out.addEventListener('close',report.close,{once:true});
   return report.open();
  }).catch(()=>{panel.textContent='Unavailable';});
  return;
 }
 if(key==='ownership'){
  ownership(body);
  if(matched&&playerTools.scout)appendChatHistory(body,full.chatRestrictionHistory,full.details.server);
  return;
 }
 if(key==='war-logs'||key==='member-logs'){
  if(typeof profile.key!=='string'||!profile.key.trim()){body.append(el('p','No results'));return;}
  const panel=el('section','Loading…');body.append(panel);
  Promise.all([key==='member-logs'?import('./member-logs.mjs?v=1'):import('./war-logs.mjs?v=17'),loadSectionStyles(document,key)]).then(([module])=>{
   if(!panel.isConnected||!out.open)return;
   const mount=key==='member-logs'?module.mountMemberLogs:module.mountWarLogs;
   mount(panel,{call:playerTools.hubCall,playerKey:profile.key,
    openPlayer:member=>{if(canLeaveRecord(out,()=>showDirectoryProfile(member,key)))showDirectoryProfile(member,key);}
   }).open();
  }).catch(()=>{if(panel.isConnected)panel.textContent='Could not open this section.';});
  return;
 }
 if(key==='stars'){
  const panel=el('section','Loading…');body.append(panel);
  import('./alliance-stars.mjs?v=1').then(module=>module.playerStars(panel,call,profile.key))
   .catch(()=>{if(panel.isConnected)panel.textContent='Could not load awards.';});
  return;
 }
 if(key==='meteorite'){
  import('./meteorite.mjs?v=1').then(({renderMeteoriteHistory})=>{
   if(body.isConnected&&body.dataset.section===key)return renderMeteoriteHistory(body,call,profile.key);
  }).catch(()=>{if(body.dataset.section===key)empty('Meteorite','Try Again');});return;
 }
 if(key==='donations'){
  renderPlayerDonations(body,{...full,scoreService:full.scoreService||profile.scoreService},activityDetails);
  return;
 }
 if(key==='vs'){
  renderPlayerVs(body,{...full,key:profile.key,name:profile.name,scoreService:full.scoreService||profile.scoreService},{
   call:sapphire&&playerTools.protect?call:null,
   onProtectionSaved(week,response){
    full.refreshExcuseNotes=true;
    const header=renderedDuel?.history.header;
    if(header?.week===week)header.receiveProtection?.(response);
   }
  });
  return;
 }
 if(key==='tags'){
  tagSummary=null;
  const panel=el('section');body.append(panel);
  tagModule().then(m=>{if(panel.isConnected)m.mountPlayerTags(panel,call,profile.key,full.hr||[],id=>draw('hr',{alertId:id}));})
   .catch(()=>{panel.textContent='Unable to load. Try again.';});
  return;
 }
 if(key==='hr'){drawPlayerHR(body,profile,full,alerts,jump?.alertId);return;}
 if(key==='bounties'){drawPlayerBounties(body,full);return;}
 if(key==='all'){body.append(recordMetrics(profile,playerTools.scout));const edit=el('button','Edit Player Details');edit.className='overview-edit';body.append(edit);const grid=el('div');grid.className='player-info-grid';grid.append(facts('Player details',[['Player name',profile.name],['Translated name',profile.translatedName],['Preferred language',PLAYER_LANGUAGES[profile.preferredLanguage]],['Membership history',membershipLabels(profile.membershipEvents).join(' · ')],['Alliance',profile.alliance],['Member Rank',profileRank(profile,full)],['Server',profile.server],['Nicknames / aliases',(profile.aliases||[]).join(' · ')],['Previous in-game names',(profile.previousGameNames||[]).filter(isPreviousMemberName).map(n=>typeof n==='string'?n:[n.name,n.date?new Date(n.date).toLocaleDateString():null].filter(Boolean).join(' · ')).join(' / ')]]),facts('Game statistics',[['Hero power (M)',profile.power],['Profession level',profile.profession],['Kills',profile.kills==null?null:formatScore(profile.kills)],['Player UID',profile.sourceUid],['HQ',profile.hqLevel],['Game power',profile.gamePower==null?null:formatScore(profile.gamePower)],['Profession',professionName(profile.professionType)],['VIP',profile.vipLevel],['Strongest hero power',profile.strongestHeroPower==null?null:formatScore(profile.strongestHeroPower)],['Home server',profile.homeServer]]));body.append(grid);refineRecordOverview(body,profile,full);
 photos.mount(grid.querySelector('.player-info-card'));
 const pencils=profilePencils(body,profile,full,(updated,field)=>showDirectoryProfile(updated,'all',matchContext,false,field));
 buildOverview(body,profile,full,draw,preferences,playerTools.tags&&loadTagSummary);
 profileAlts(body,profile,full,call,draw);
 if(sapphire&&playerTools.scout)mountSupport(body,String(profile.key),passportCall);
 addLocationHistory(body,profile,full,call);
 // Keep editable directory values separate from the timestamped Scout readings.
 for(const [field,section] of [['kills','kills'],['gamePower','total-power']]){
  if(!choices.some(([id])=>id===section))continue;
  const card=body.querySelector('.record-metric[data-metric="'+field+'"]');
  if(!card)continue;
  const link=el('button','View history');link.className='intel-link';link.type='button';
  link.append(recordIcon('arrow'));link.onclick=()=>draw(section);card.append(link);
 }
 if(playerTools.scout)attachScoutProfile(body,profile,force=>{
  if(force)passportRequest=null;
  return readPassport();
 });
 async function loadTagSummary(detail){
  try{
   tagSummary??=call({action:'profile',profileOperation:'player-tags',tagAction:'summary',playerKey:profile.key}).catch(error=>{tagSummary=null;throw error;});
   const {badges}=await tagSummary;
   if(detail.isConnected&&badges?.length)(await tagModule()).showTagSummary(detail,badges);
  }catch{/* Keep the shortcut usable if the private summary is unavailable. */}
 }
 const pvp=el('section');grid.before(pvp);mountPvp(pvp,()=>draw('pvp'));
 if(jump?.target)locateField(body,jump);
 if(saved){
  const pencil=pencils.get(saved);saved=false;
  const notice=el('div','Profile saved.');notice.className='po-saved';notice.setAttribute('role','status');
  if(pencil){
   const row=pencil.closest('[data-fact],[data-metric]');
   if(row.dataset.metric)row.parentElement.append(notice);
   else {
    const slot=el('dd');slot.className='pr-confirmed';
    slot.append(notice);row.append(slot);setTimeout(()=>slot.remove(),5000);
   }
   // Keep the profile header fixed. Only the content pane should scroll.
   pencil.focus({preventScroll:true});
   body.scrollTop+=row.getBoundingClientRect().top-body.getBoundingClientRect().top-body.clientHeight/3;
  }else body.querySelector('.record-section-heading h2').after(notice);
  setTimeout(()=>notice.remove(),5000);
 }
 return;}
 };
 const groups={all:'Player',log:'Leadership',vs:'Performance',pvp:'Events'};for(const [key,label] of choices){const bar=logKeys.has(key)?logTabs:tabs;if(groups[key]){const group=el('span',groups[key]);group.className='record-nav-group';group.setAttribute('aria-hidden','true');tabs.append(group);}const button=el('button');button.append(recordIcon(key==='ownership'?'log':key==='pvp'?'desert_storm':key==='total-power'?'gamePower':key==='war-logs'?'kills':key==='member-logs'?'log':key),el('span',label));button.type='button';button.dataset.key=key;button.id='record-tab-'+key;button.setAttribute('role','tab');button.setAttribute('aria-controls','record-panel');button.onclick=()=>draw(key);
 if(key==='penalties'||key==='ranking')penalties.gate(button);
 if(key==='pvp'){
  const prepare=()=>{if(body.dataset.section!=='pvp')storm.warm();};
  button.addEventListener('pointerenter',prepare);
  button.addEventListener('focus',prepare);
 }
 button.onkeydown=event=>{const list=[...bar.querySelectorAll('[role=tab]:not([hidden])')],index=list.indexOf(button);let next;if(['ArrowDown','ArrowRight'].includes(event.key))next=(index+1)%list.length;else if(['ArrowUp','ArrowLeft'].includes(event.key))next=(index+list.length-1)%list.length;else if(event.key==='Home')next=0;else if(event.key==='End')next=list.length-1;else return;event.preventDefault();list[next].click();list[next].focus();};bar.append(button);}body.id='record-panel';body.setAttribute('aria-labelledby','record-tab-'+initialTab);profileSearch(out,tabs,choices,groups,draw,logTabs);
 alerts=out.profileAlerts=profileAlerts({
  dialog:out,badges,profile,full,store:showAbsences?getAbsenceStore():null,open:draw,incidentName,
  refreshAbsences(){if(body.dataset.section==='absences')renderRecordAbsences(body,profile);}
 });
 draw(initialTab,initialJump);
 }catch(error){if(!heading.isConnected)return;title.querySelector('.reported-chat')?.remove();body.querySelector('.chat-history')?.remove();reconcileChatRestriction(profile.key,null);const retry=el('button','Try again');retry.type='button';retry.onclick=()=>showDirectoryProfile(profile,initialTab,matchContext);body.replaceChildren(el('h2','Unable to load player record'),el('p',error.message),retry);}

 if(matchContext){const attach=el('button','Select this player');attach.type='button';attach.className='primary directory-attach';const select=()=>{if(matchContext.select()!==false)out.close();};attach.onclick=()=>{if(canLeaveRecord(out,select))select();};out.append(attach);}
}

let recordsPage=0,recordsQuery='',rosterOnly=false,duelOnly=false,donationsOnly=false,directoryRequestId=0;
let rosterMetric='members',vsRosterView='nvsp';
let renderedDirectoryKey='',renderedRoster=null,renderedPlayers=null;
const rosterWorkspace={},savedLists=new Map();
let currentList='';
const loadDirectory=(request,force)=>readDirectory(call,request,force);
let rosterWeek=mondayOf(),renderedDuel=null;
window.addEventListener('nova-vs-prepare',()=>{
 if(!user)return;
 if(!renderedDuel||Date.now()-renderedDuel.opened>=30000)prepareDuelHeader(call,rosterWeek);
 void startDirectoryRead(call,'vs',user,rosterWeek).catch(()=>{});
});
import {openVsPlanEditor} from './vs-plan-editor.mjs?v=1';
import {renderPlanSummary} from './vs-plan-summary.mjs?v=1';
import {minimumTotal,weekLimits} from './vs-daily-limits.mjs?v=1';
import {serverDay} from './member-absences-core.mjs?v=server-utc2-1';
import {TRAIN_PENALTY_START,protectionRule,mountTrainProtection,mountDonationExcuses} from './vs-train-protection.mjs?v=weeks-1';
function drawDuelStrategy(results,week,header){
 const box=el('section');box.className='duel-strategy';box.setAttribute('aria-label','Weekly Alliance Duel strategy');box.append(el('span','Loading weekly strategy…'));results.append(box);
 let strategy;
 const labels={unset:'Not set',hold:'Save week',conserve:'Win (conserve)',win:'Win (push)'};
 const descriptions={unset:'Choose the plan for this week.',hold:'Save Week needs six daily scores. A high score cannot make up for a missed target.',conserve:'Meet all six daily limits to qualify. Among qualifiers, the best saver from the last recorded Save Week wins.',win:'These limits flag scores. The highest eligible weekly total wins.'};
 const render=()=>{
  box.replaceChildren();box.dataset.mode=strategy.mode;
  header.holdMode=strategy.mode;
  header.plan=strategy;
  header.limits=weekLimits(strategy.limits);
  header.updateLimitKey();
  renderPlanSummary(header,editStrategy);
  header.updateOver?.();
  const plan=el('button'),rules=el('div'),edit=el('button',strategy.mode==='unset'?'Set strategy':'Change');
  plan.className='vs-plan strategy-pennant';rules.className='vs-rules';edit.className='vs-plan-edit';
  const star=el('sup','∗');star.setAttribute('aria-hidden','true');
  const flag=document.createElementNS('http://www.w3.org/2000/svg','svg'),path=document.createElementNS('http://www.w3.org/2000/svg','path');
  flag.setAttribute('viewBox','0 0 24 24');flag.setAttribute('aria-hidden','true');
  path.setAttribute('d','M4 22V3m0 0c4-4 8 4 12 0v10c-4 4-8-4-12 0');flag.append(path);
  const caption=el('span');caption.append(el('small','WEEKLY PLAN'),el('strong',labels[strategy.mode]),star);
  plan.append(flag,caption);
  edit.type='button';edit.setAttribute('aria-label','Change weekly strategy');edit.title='Change weekly strategy';edit.onclick=editStrategy;
  box.append(plan,rules);
  vsPopover(plan,rules,{hover:true});
  const heading=el('div');heading.append(el('h3','Weekly strategy'),edit);rules.append(heading);
  for(const mode of ['hold','conserve','win']){
   const line=el('p');line.dataset.active=String(strategy.mode===mode);
   line.append(el('strong',labels[mode]),el('span',descriptions[mode]));rules.append(line);
  }
  rules.append(el('small','Daily limits apply to the selected week.'));
  if(['hold','conserve'].includes(strategy.mode)&&week>=TRAIN_PENALTY_START)rules.append(el('p',protectionRule));
  if(strategy.note){
   const note=el('button','Leadership note'),content=el('div');
   note.className='vs-leader-note';note.title='Leadership note';content.className='vs-note-body';
   content.append(el('strong','Leadership note'),el('p',strategy.note));
   box.append(note,content);vsPopover(note,content,{hover:true});
  }
 };
 const editStrategy=()=>openVsPlanEditor({
  strategy,week,players:header.players,today:serverDay(),
  onSave:async({mode,limits,note})=>{
   const value=await call({action:'profile',profileOperation:'week-save',week,mode,limits,note,expectedRevision:strategy.revision,confirmed:true});
   if(value?.mode!==mode||!value.limits||JSON.stringify(weekLimits(value.limits))!==JSON.stringify(weekLimits(limits)))
    throw Error('Weekly strategy could not be saved. Reload and try again.');
   strategy=value;header.strategy=Promise.resolve(value);
   discardDuelHeader();renderedRoster=null;
   if(box.isConnected)render();
   window.dispatchEvent(new CustomEvent('nova-vs-plan',{detail:{week,mode,limits}}));
  }
 });
 header.editStrategy=editStrategy;
 header.strategy.then(value=>{if(!box.isConnected)return;strategy=value;render();header.strategyReady=true;}).catch(()=>{box.replaceChildren(el('p','Weekly strategy could not be loaded. Refresh the roster to retry.'));});
 return box;
}
const viewStorageKey=metric=>playerViewKey(user,metric);
function rosterPreferences(){const fallback={hidden:[],filter:{mode:'all',children:[]}};try{const value=JSON.parse(localStorage.getItem(viewStorageKey(rosterMetric))||'null');return value&&Array.isArray(value.hidden)&&value.filter?.children?{...value,filter:withoutPlanFilters(value.filter)}:fallback;}catch{return fallback;}}
function saveRosterPreferences(prefs){try{localStorage.setItem(viewStorageKey(rosterMetric),JSON.stringify(prefs));}catch{}}
function rosterFilterFields(){const common=[['name','Player name','text'],['allianceRank','Member Rank','text'],['alliance','Alliance','text'],['server','Server','text'],['power','Hero power (M)','number'],['kills','Kills','number'],['profession','Profession level','number'],['weekly','Weekly total','number']];return [...common,['target','Weekly target met','boolean']];}
function rosterFilterValue(player,key){
 if(key==='weekly')return donationWeekPerformance(player,rosterWeek).total;
 if(key==='target'){
  const total=donationWeekPerformance(player,rosterWeek).total;
  return total==null?null:total>=DONATION_WEEKLY_MINIMUM;
 }
 return player[key]??null;
}
function rosterMatches(player,node,depth=0){if(depth>3)return true;if(Array.isArray(node.children)){if(!node.children.length)return true;return node.mode==='any'?node.children.some(n=>rosterMatches(player,n,depth+1)):node.children.every(n=>rosterMatches(player,n,depth+1));}const field=rosterFilterFields().find(f=>f[0]===node.field);if(!field)return true;const value=rosterFilterValue(player,node.field),empty=value==null||value==='';if(node.op==='empty')return empty;if(node.op==='notempty')return !empty;if(empty)return false;const a=field[2]==='number'?Number(value):String(value).toLowerCase(),b=field[2]==='number'?Number(node.value):String(node.value??'').toLowerCase();return ({eq:()=>a===b,ne:()=>a!==b,contains:()=>String(a).includes(b),notcontains:()=>!String(a).includes(b),gt:()=>a>b,gte:()=>a>=b,lt:()=>a<b,lte:()=>a<=b}[node.op]||(()=>true))();}
function drawDonationViewTools(results,prefs,config){
 drawViewTools(results,prefs,{...config,
  filterFields:rosterFilterFields,save:saveRosterPreferences,
  reset:()=>{try{localStorage.removeItem(viewStorageKey(rosterMetric));}catch{}config.redraw();}});
}
function finishRosterTable(table,results,prefs){
 const header=table.querySelector('tr');
 const labels=Array.from(header.children,th=>th.dataset.rosterColumn||th.firstChild?.textContent||th.textContent);
 for(const row of table.rows)Array.from(row.cells).forEach((cell,i)=>cell.dataset.rosterColumn=labels[i]);
 Array.from(header.children).forEach((th,col)=>{const label=th.textContent,button=el('button');button.className='score-sort';button.type='button';button.setAttribute('aria-label','Sort by '+label);while(th.firstChild)button.append(th.firstChild);button.append(el('span',' ↕'));th.append(button);let descending=col!==0;button.onclick=()=>{const rows=[...table.querySelectorAll('tr')].filter(r=>r!==header),parent=rows[0]?.parentElement;if(!parent)return;table.querySelectorAll('th').forEach(h=>h.removeAttribute('aria-sort'));th.setAttribute('aria-sort',descending?'descending':'ascending');rows.sort((a,b)=>{const av=a.children[col]?.dataset.liveScore??a.children[col]?.dataset.score??a.children[col]?.textContent.trim()??'',bv=b.children[col]?.dataset.liveScore??b.children[col]?.dataset.score??b.children[col]?.textContent.trim()??'',an=Number(av.replaceAll(',','')),bn=Number(bv.replaceAll(',',''));const result=av&&bv&&Number.isFinite(an)&&Number.isFinite(bn)?an-bn:av.localeCompare(bv,undefined,{numeric:true});return descending?-result:result;});rows.forEach(r=>parent.append(r));descending=!descending;};});
 const scroll=el('div');scroll.className='score-table-scroll';scroll.tabIndex=0;scroll.setAttribute('aria-label','Player scores; scroll horizontally for more days');scroll.append(table);results.append(scroll);if(prefs)applyRosterVisibility(results,prefs);}

async function refreshEditedVsScores(){clearDirectoryCache();invalidateCurrentRoster();profileCache.clear();candidateCache.clear();matchingRequest++;matchingRosterState.key='';renderedDirectoryKey='';await searchDirectory();}
function editVsPlayerScore(player,date,alliance='NvSP',server='1616'){return openPlayerScoreEditor({call,player,date,alliance,server,metric:donationsOnly?'donations':'vs',onSaved:refreshEditedVsScores});}
function drawWeeklyDonations(allPlayers,players,results,prefs){
 const excuses=[];
 $('directory-status').textContent='';
 drawDonationViewTools(results,prefs,{columns:['Player','Rank','Weekly total','Status'],redraw:()=>searchDirectory(),count:players.length+' of '+allPlayers.length+' NvSP players'});
 const table=el('table');table.className='r4-table contacts-table roster-grid donation-weekly-grid';table.setAttribute('aria-label','Weekly alliance donations');
 const head=el('tr');for(const key of ['Player','Rank','Weekly total','Status']){const th=el('th',rosterColumnLabel(key));th.dataset.rosterColumn=key;head.append(th);}const thead=el('thead');thead.append(head);table.append(thead);const tbody=el('tbody');
 for(const player of players){const stats=donationWeekPerformance(player,rosterWeek),row=el('tr'),name=el('td'),score=el('td'),status=el('td');
 name.append(rosterIdentity(player,{flagBadge:profileFlagBadge(player.profileFlag),protectName:true,onOpen:()=>showDirectoryProfile(player,'donations')}));
 row.dataset.tone=stats.status;
 score.append(donationScore(stats,{name:player.name,open:()=>openPlayerScoreEditor({
  call,player,date:rosterWeek,alliance:'NvSP',server:'1616',metric:'donations',period:'week',onSaved:refreshEditedVsScores
 })}));
 status.append(donationStatus(stats));
 if(stats.status==='below')excuses.push({status,player,total:stats.total});
 row.append(name,el('td',player.allianceRank||'—'),score,status);tbody.append(row);}
 table.append(tbody);finishRosterTable(table,results,prefs);results.querySelector('.score-table-scroll').setAttribute('aria-label','Weekly alliance donations');
 if(playerTools.protect)mountDonationExcuses(results,rosterWeek,excuses,call);
 renderDonationOverview(allPlayers.map(player=>donationWeekPerformance(player,rosterWeek)),results);
}
function mountDuelHeader(results,header){
 const context=header.context=el('div');
 context.className='score-context-grid';
 results.append(context);
 header.bindProtection=mountTrainProtection(context,header,call);
 drawWeekOpponent(context,{week:header.week,call,initialOpponent:header.opponent,
  strategyPanel:drawDuelStrategy(context,header.week,header),
  onLoaded:data=>{
   if(context.isConnected)vsSync?.opponent(header.week,data.opponent?.tag);
   header.opponentReady=true;
   header.matchup=data;
   header.updateTeams?.(data);
  },
  onSaved:()=>{discardDuelHeader();matchingRequest++;matchingRosterState.key='';candidateCache.clear();}
 });
}
function drawRoster(players,results,performanceHistory={ready:true}){
 rosterMetric=donationsOnly?'donations':duelOnly?'vs':'members';
 const allPlayers=rosterMetric==='donations'?players.filter(isNvSPMember):players;
 if(donationsOnly)scoreWorkspace.updateWeek(rosterWeek,allPlayers,{today:performanceHistory.today});
 document.querySelector('.directory-panel')?.classList.toggle('roster-members-panel',rosterMetric==='members');
 if(rosterMetric==='members'){$('directory-status').textContent='';drawMembers(allPlayers,results,{canSeeActivity:playerTools.scout,workspace:rosterWorkspace,element:el,openProfile:showDirectoryProfile,fetchPlayerPassport:fetchRosterPassport,designationCall:call,designationRead:performanceHistory.designationRead,onRosterSaved:async()=>{window.dispatchEvent(new Event('nova-roster-photos-refreshed'));clearDirectoryCache();invalidateCurrentRoster();profileCache.clear();candidateCache.clear();renderedDirectoryKey='';await searchDirectory();},vsHistory:performanceHistory.memberHistory,saveRank:async(member,rank)=>{const saved=await saveMemberRank(member,rank,call);clearDirectoryCache();invalidateCurrentRoster();profileCache.clear();candidateCache.clear();matchingRequest++;return saved;}});return;}
 if(donationsOnly){
  const prefs=rosterPreferences();
  const visible=allPlayers.filter(p=>rosterMatches(p,prefs.filter)&&matchesScoreSearch(p,recordsQuery));
  drawWeeklyDonations(allPlayers,visible,results,prefs);return;
 }
 const header=performanceHistory.header,week=header.week,ownPanel=el('div');
 let comparisonView;
 // Keep the full list in Alliance moves. Only the eligible list feeds the
 // score grid, reports, podium, counts and comparison.
 const movementView=mountVsMembership(header.context,{
  scopeRoot:results,week,call,ownPlayers:allPlayers,initialMoves:header.homeMoves,
  onOpenPlayer:p=>showDirectoryProfile(p,'vs'),
  onOwnRoster:eligible=>{
   if(!duelOnly||rosterWeek!==week||renderedDuel?.history!==performanceHistory)return;
   header.players=eligible;
   if(!comparisonView){
    comparisonView=mountVsComparison(results,{plan:header.plan,ownPlayers:eligible,ownPanel,week,query:recordsQuery,activeView:vsRosterView,
     onRosterPaint:()=>movementView.paint(),onSelect:view=>{vsRosterView=view;},
     onStatus:text=>{performanceHistory.status=text;$('directory-status').classList.add('vs-player-count');$('directory-status').textContent=text;},
     onOpenPlayer:profile=>showDirectoryProfile(profile,'vs'),call,
     onOpenScore:(player,date)=>editVsPlayerScore(player,date,player.alliance,player.server),
     onEditTotal:args=>openDailyTotalEditor({call,...args,onSaved:refreshEditedVsScores})});
    header.updateStats=plan=>comparisonView.setPlan(plan);
    if(header.opponentReady)comparisonView.setOpponent(header.matchup);
   }else{
    comparisonView.setOwnPlayers(eligible);
    matchingRequest++;matchingRosterState.key='';candidateCache.clear();
   }
   scoreWorkspace.updateWeek(week,eligible,{header,members:allPlayers,today:performanceHistory.today});
   ownPanel.replaceChildren();
   drawVsTable(eligible,ownPanel,performanceHistory);
  }
 });
 header.updateTeams=data=>{comparisonView?.setOpponent(data);movementView.setOpponent(data);};
 if(header.opponentReady)header.updateTeams(header.matchup);
}
function drawVsTable(allPlayers,results,performanceHistory){
 let weeklyRanks=new Map();
 const rankUpdates=[];
 const updateRanks=()=>{weeklyRanks=performanceHistory.header.holdMode?weeklyPodium(allPlayers,rosterWeek,{mode:performanceHistory.header.holdMode,limits:performanceHistory.header.limits,today:performanceHistory.today}):new Map();for(const update of rankUpdates)update();};
 updateRanks();
 const players=allPlayers.filter(p=>matchesScoreSearch(p,recordsQuery));
 const flagUpdates=[],overUpdates=[],liveCells=[];
 performanceHistory.header.updateProtection=()=>{
  for(const update of overUpdates)update();
  for(const item of liveCells)item.update?.();
 };
 const totalUpdates=[],header=performanceHistory.header;
 header.updateOver=()=>{
  performanceHistory.setPlan(header.week,header.plan);
  header.updateProtection();updateRanks();
  for(const update of totalUpdates)update();
  performanceHistory.update();header.updateStats?.(header.plan);
 };
 const warning=el('div');warning.className='vs-rank-history-warning';warning.setAttribute('role','status');results.append(warning);
 performanceHistory.update=()=>{
  warning.replaceChildren();warning.hidden=performanceHistory.ready;
  if(!performanceHistory.ready){warning.append(el('span',performanceHistory.pending?'Loading previous-week scores…':'Previous-week scores could not be loaded. Demotion flags are unavailable until you retry.'));if(!performanceHistory.pending){const retry=el('button','Retry');retry.type='button';retry.onclick=()=>{clearDirectoryCache();invalidateCurrentRoster();searchDirectory();};warning.append(retry);}}
  for(const update of flagUpdates)update();
 };
 performanceHistory.update();
 const count=6,minimum=VS_DAILY_MINIMUM;
 const scoreKey=performanceHistory.header.context.querySelector('.vs-score-key');
 if(scoreKey)scoreKey.textContent='Two or more days below the daily minimum across this week and the previous week.';
 const table=el('table');table.className='r4-table contacts-table roster-grid vs-performance-grid';const thead=el('thead'),head=el('tr');head.append(el('th','Player'),el('th','Member Rank'));for(let i=0;i<count;i++){const d=new Date(rosterWeek+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+i);const th=el('th',['Mon','Tue','Wed','Thu','Fri','Sat','Sun'][i]);th.append(el('small',d.toISOString().slice(5,10)));head.append(th);}head.append(el('th','Weekly total'));thead.append(head);table.append(thead);const tbody=el('tbody');
 for(const profile of players){const row=el('tr'),name=el('td'),open=rosterIdentity(profile,{flagBadge:profileFlagBadge(profile.profileFlag),protectName:true,weeklyRank:weeklyRanks.get(profile),onOpen:()=>showDirectoryProfile(profile,donationsOnly?'donations':'vs')});name.append(open);let identity=open;rankUpdates.push(()=>{const next=rosterIdentity(profile,{flagBadge:profileFlagBadge(profile.profileFlag),protectName:true,weeklyRank:weeklyRanks.get(profile),onOpen:()=>showDirectoryProfile(profile,donationsOnly?'donations':'vs')});identity.replaceWith(next);identity=next;});const rankSlot=el('span');name.append(rankSlot);const updateFlag=()=>{
   const flag=performanceHistory.flagFor(document,profile);
   rankSlot.replaceChildren(...(flag?[flag]:[]));
  };flagUpdates.push(updateFlag);updateFlag();const membershipChanges=membershipLabels(profile.membershipEvents,rosterWeek);for(const text of membershipChanges){const change=el('small',text);change.className='membership-change';change.style.display='block';name.append(change);}if(duelOnly&&!membershipChanges.length&&!['nvsp','novasapphire','nvspnovasapphire'].includes(String(profile.alliance||'').toLowerCase().replace(/[^a-z0-9]/g,''))){const membership=el('small',`Now ${profile.alliance||'tagless'} · Retained for this VS week`);membership.style.display='block';name.append(membership);}row.append(name,el('td',profile.allianceRank||'—'));const summary=profile.daily?.[rosterMetric];let total=0,confirmed=0;for(let i=0;i<count;i++){const d=new Date(rosterWeek+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+i);const key=d.toISOString().slice(0,10),score=summary?.days?.[key],cell=el('td');if(score===undefined||score===null){cell.textContent='—';cell.className='score-missing';cell.title='Not confirmed';}else{const n=Number(score);total+=n;confirmed++;cell.dataset.score=String(n);cell.textContent=formatScore(n);cell.className=n>=minimum?'score-good':'score-low';cell.title=n>=minimum?'At or above daily target':'Below daily target';}const edit=el('button',cell.textContent);edit.type='button';edit.className='vs-score-cell-button';edit.setAttribute('aria-label','Edit '+profile.name+' score for '+key);edit.onclick=()=>editVsPlayerScore(profile,key);cell.replaceChildren(edit);
 if(duelOnly){
  markMovementCell(cell,profile,'NvSP',key);
  if(!inScoreService(profile,key,{score})){
   cell.classList.remove('score-good','score-low');cell.classList.add('score-missing');
   edit.append(' · ',el('small','Excused'));cell.title='Excused';
  }else if(score!=null){
   const update=performanceHistory.header.bindProtection(cell,edit,profile,key,score);
   overUpdates.push(update);update();
  }else liveCells.push({target:edit,cell,uid:profile.sourceUid,period:'day',date:key,
   bindProtection:value=>header.bindProtection(cell,edit,profile,key,value,{live:true})});
 }
 row.append(cell);}const weekly=summary?.weeklyTotal,hasWeekly=weekly!==undefined&&weekly!==null,shownTotal=hasWeekly?Number(weekly):total;const totalCell=el('td',hasWeekly||confirmed?formatScore(shownTotal):'—');
 if(hasWeekly||confirmed)totalCell.dataset.score=String(shownTotal);
 const updateTotal=()=>{
  const target=minimumTotal(header.holdMode,header.limits);
  totalCell.className='weekly-score '+(hasWeekly||confirmed===count?(shownTotal>=target?'score-good':'score-low'):'score-missing');
  totalCell.title=hasWeekly?'Confirmed weekly score · Weekly target '+formatScore(target):`${confirmed}/${count} days confirmed · Weekly target ${formatScore(target)}`;
 };
 totalUpdates.push(updateTotal);updateTotal();
 if(hasWeekly)totalCell.append(el('small','Confirmed weekly'));else if(confirmed<count&&confirmed)totalCell.append(el('small',`Partial · ${confirmed}/${count} days`));if(!inScoreService(profile,rosterWeek,{days:6})){
  totalUpdates.pop();totalCell.className='weekly-score score-missing';totalCell.title='Partial week · Excused';
  totalCell.append(el('small','Partial week · Excused'));
 }else if(!hasWeekly&&confirmed<count)liveCells.push({target:totalCell,cell:totalCell,uid:profile.sourceUid,period:'week',date:rosterWeek});
 row.append(totalCell);tbody.append(row);}table.append(tbody);finishRosterTable(table,results);
 if(duelOnly&&playerTools.protect)vsSync?.bind(rosterWeek,liveCells,formatScore);
}
const vsSync=$('records-page')&&mountVsSync({
 call,active:()=>currentList==='vs'&&location.hash==='#vs'&&playerTools.protect,
 editing:auto=>$('directory-results').hasAttribute('aria-busy')||!!document.querySelector('dialog[open]')||
  // Failed lookups expand movement history automatically. Its editor is a dialog, guarded above.
  (auto&&!!document.querySelector('.directory-panel :is(details[open]:not(.vs-movement-history),textarea:focus,select:focus,input:focus:not([type=checkbox]),[contenteditable=true]:focus)')),
 refresh:async()=>{
  const expected=directoryRequestId+1;
  clearDirectoryCache();profileCache.clear();candidateCache.clear();matchingRequest++;matchingRosterState.key='';
  await searchDirectory(null,false,true);
  return directoryRequestId===expected&&renderedDuel?.syncRequest===expected;
 }
});
async function searchDirectory(event,returning=false,syncRefresh=false){
 if($('records-page')&&!currentList)return;
 if(duelOnly&&playerTools.protect)vsSync?.open(rosterWeek);
 $('directory-status').classList.remove('vs-player-count');
 const requestId=++directoryRequestId;event?.preventDefault();if(event){recordsPage=0;recordsQuery=clean($('directory-query').value);}
 const button=$('directory-search').querySelector('button'),results=$('directory-results');button.disabled=true;results.setAttribute('aria-busy','true');if(!rosterOnly&&$('records-page'))$('records-page').parentElement.hidden=true;$('directory-status').textContent='Loading player records…';$('directory-profile').replaceChildren();
 try{const prefs=readPreferences(user),request=directoryRequest({prefs,query:recordsQuery,page:recordsPage,week:rosterWeek,rosterOnly,duelOnly,donationsOnly});const key=JSON.stringify(request);if(renderedDirectoryKey!==key){results.replaceChildren();renderedDirectoryKey='';renderedRoster=null;renderedPlayers=null;renderedDuel=null;}else $('directory-status').textContent='Refreshing player records…';
 // Never queue the previous week's pages ahead of the selected week's scores.
 // The opponent and plan depend only on the week, not on the roster response.
 const reusable=duelOnly&&returning&&renderedDuel?.query===recordsQuery&&
  renderedDuel.history.header.opponentReady&&renderedDuel.history.header.strategyReady&&
  (renderedDuel.history.ready||renderedDuel.history.pending)&&results.querySelector('.vs-matchup');
 const header=duelOnly&&!reusable?startDuelHeader(call,request.week,!!event):null;
 if(header)header.homeMoves=readNvSPMoves(call,request.week).catch(error=>({error:error.message||'lookup'}));
 if(header&&!results.childElementCount){
  // Show the selected week immediately. Score pagination must not hold the
  // banner behind the whole-directory loading state.
  results.classList.add('roster-results');
  results.classList.remove('all-players-results');
  results.closest('[data-section]')?.removeAttribute('data-list-pending');
  mountDuelHeader(results,header);
 }
 const donationRequest=donationsOnly?call({action:'hub-content-list',kind:'donation-score-editor',operation:'week',week:request.week}).then(value=>({value}),error=>({error})):null;
 const memberList=rosterOnly&&!duelOnly&&!donationsOnly;
 const designationRead=memberList&&(!renderedRoster||event)?loadR3Plus(call):null;
 designationRead?.catch(()=>{}); // The user can leave before the roster arrives.
 let data=memberList?await loadCurrentRoster(call,{force:!!event}):await loadDirectory(request,!!event);
 if(requestId!==directoryRequestId)return;
 if(syncRefresh&&(!duelOnly||location.hash!=='#vs'||document.hidden||document.querySelector('dialog[open]')))return;
 if(reusable&&renderedDuel?.data===data){
  $('directory-status').classList.add('vs-player-count');
  $('directory-status').textContent=renderedDuel.history.status;
  return;
 }
 if(returning&&!rosterOnly&&data===renderedPlayers&&results.childElementCount){
  $('records-page').parentElement.hidden=false;
  $('directory-status').textContent=Number(data.totalCount||0).toLocaleString()+' matching players';
  return;
 }
 // Object identity is stable only while the shared roster cache remains valid.
 if(memberList&&!event&&data===renderedRoster&&results.querySelector('.member-list-table')&&!results.querySelector('.r3-plus-help[data-error]')){
  $('directory-status').textContent='';return;
 }
 const performanceHistory={ready:true,week:request.week,today:serverDay(),designationRead};
 if(memberList&&data.length){
  // The roster carries the live week even when VS was last browsing an older one.
  // Reuse the exact VS cache keys for the previous week and on-demand history.
  performanceHistory.memberHistory=createVsHistoryState({
   players:data,week:data[0].daily?.vs?.week||mondayOf(),today:performanceHistory.today,
   loadPlan:week=>call({action:'profile',profileOperation:'week-get',week}),
   loadWeek:week=>loadDirectory(directoryRequest({week,rosterOnly:true,duelOnly:true}),!!event)
  });
 }
 if(donationsOnly){const loaded=await donationRequest;if(loaded.error)throw loaded.error;if(loaded.value.error)throw Error(loaded.value.error);if(requestId!==directoryRequestId)return;data=mergeDonationScores(data.filter(isNvSPMember),loaded.value);performanceHistory.today=loaded.value.today;}

 if(duelOnly){
  performanceHistory.header=header||startDuelHeader(call,request.week);
  const loadWeek=week=>loadDirectory({...request,week,page:0},!!event);
  const history=createVsHistoryState({players:data,week:request.week,today:performanceHistory.today,
   loadPlan:week=>week===request.week?performanceHistory.header.strategy:call({action:'profile',profileOperation:'week-get',week}),
   loadWeek,isCurrent:()=>renderedDuel?.history===performanceHistory});
  Object.assign(performanceHistory,history);
  history.onChange=()=>{Object.assign(performanceHistory,history);performanceHistory.update?.();};
  renderedDuel={data,history:performanceHistory,query:recordsQuery,opened:Date.now(),syncRequest:requestId};
  void history.start();
 }
 // Leave an early banner connected so the lightning animation runs only once.
 if(!performanceHistory.header?.context){
  results.replaceChildren();
  if(duelOnly)mountDuelHeader(results,performanceHistory.header);
 }
 renderedDirectoryKey=key;document.querySelector('.records-toolbar')?.setAttribute('hidden','');if(rosterOnly){results.classList.add('roster-results');results.classList.remove('all-players-results');$('directory-status').textContent=duelOnly?'Checking this week’s alliance moves…':`${data.length} NvSP players`;drawRoster(data,results,performanceHistory);renderedRoster=memberList?data:null;if($('records-page'))$('records-page').parentElement.hidden=true;return;}results.classList.remove('roster-results');results.classList.add('all-players-results');if(!Array.isArray(data.players))throw new Error('Directory update is not available yet. Please refresh shortly.');const total=Number(data.totalCount)||0,pages=Math.max(1,Math.ceil(total/prefs.pageSize));if(recordsPage>=pages){recordsPage=pages-1;return searchDirectory();}$('directory-status').textContent=`${total.toLocaleString()} matching players`;drawRecords(data.players,total,results,prefs,{user,recordsPage,showDirectoryProfile,canSeeActivity:playerTools.scout,readStatuses:playerTools.scout?call:null,setPage:page=>{recordsPage=page;searchDirectory();}});
 if(playerTools.tags){
  const button=el('button','Filter by tag');button.type='button';button.className='tg-directory';
  button.prepend(recordIcon('tags'));button.onclick=async()=>{
   try{(await tagModule()).openTagReport(call,openTaggedPlayer);}
   catch{$('directory-status').textContent='Unable to load. Try again.';}
  };
  results.querySelector('.personal-view-tools').append(button);
 }
 if(playerTools.scout){
  const review=el('button','Account Ownership');review.type='button';
  review.onclick=()=>openOwnershipQueue(call,player=>showDirectoryProfile(player,'ownership'));
  results.querySelector('.personal-view-tools')?.append(review);
 }
 renderedPlayers=data;
 }catch(error){
  if(requestId===directoryRequestId){
   $('directory-status').textContent=error.message;
   if(duelOnly||donationsOnly)scoreWorkspace.weekFailed();
  }
 }finally{if(requestId===directoryRequestId){button.disabled=false;results.removeAttribute('aria-busy');results.closest('[data-section]')?.removeAttribute('data-list-pending');}}
}
function bindScoreSearch(){
 bindDirectorySearch(searchDirectory,()=>{recordsQuery='';recordsPage=0;searchDirectory();});
}
if($('records-page')){window.addEventListener('nova-records-open',event=>{
 if(event.detail?.directory){
  ++directoryRequestId;
  if(currentList)savedLists.set(currentList,{query:recordsQuery,page:recordsPage});
  currentList='';renderedDirectoryKey='';renderedRoster=renderedDuel=renderedPlayers=null;
  configureScoreWorkspace(false);
  return;
 }
 bindScoreSearch();
 if(currentList)savedLists.set(currentList,{query:recordsQuery,page:recordsPage});
 currentList=event.detail?.donations?'donations':event.detail?.duel?'vs':event.detail?.roster?'roster':'records';
 const saved=savedLists.get(currentList);
 recordsQuery=saved?.query||'';recordsPage=saved?.page||0;
 $('directory-query').value=recordsQuery;
 rosterOnly=!!event.detail?.roster;duelOnly=!!event.detail?.duel;donationsOnly=!!event.detail?.donations;rosterMetric=donationsOnly?'donations':duelOnly?'vs':'members';configureScoreWorkspace(duelOnly||donationsOnly);document.querySelector('.directory-panel')?.classList.toggle('roster-members-panel',rosterOnly&&!duelOnly&&!donationsOnly);document.querySelector('.directory-panel')?.classList.toggle('all-players-panel',!rosterOnly);$('directory-title').textContent=donationsOnly?'Alliance Donations':duelOnly?'Alliance Duel / VS':rosterOnly?'NvSP Roster':'All Players';searchDirectory(null,true);});}

function allianceLookupField(group,position){
 const wrap=el('section');wrap.className='r4-alliance-lookup';const label=el('label',group.rows.length+' screenshot rows · Alliance'),input=el('input');input.value=group.key==='unknown'?'':group.label;input.required=true;input.maxLength=100;input.autocomplete='off';input.placeholder='Start typing an alliance name or tag';input.setAttribute('aria-label','Alliance '+position);label.append(input);
 const serverLabel=el('label','Server'),server=el('input');server.inputMode='numeric';server.pattern='[0-9]{1,6}';server.maxLength=6;server.required=true;server.placeholder='Select an alliance or enter its server';server.value=group.rows.find(r=>r.allianceServer)?.allianceServer||'';server.setAttribute('aria-label','Server for alliance '+position);serverLabel.append(server);
 const feedback=el('p'),results=el('div');results.className='r4-alliance-options';feedback.setAttribute('role','status');let timer,version=0,chosen=server.value?{name:input.value,server:server.value}:null;
 const search=async(initial=false)=>{const request=++version,q=input.value.trim();results.replaceChildren();if(q.length<2){feedback.textContent='Type at least 2 letters to find an existing alliance.';return;}feedback.textContent='Finding alliances…';try{const items=await call({action:'player-search',operation:'alliance-lookup',query:q});if(request!==version||!wrap.isConnected)return;if(!Array.isArray(items))throw Error('Lookup unavailable');const exact=items.filter(x=>allianceGroup(x.name)===allianceGroup(q));if(initial&&!server.value&&exact.length===1&&exact[0].server){server.value=exact[0].server;chosen={name:input.value,server:server.value};}feedback.textContent=items.length?'Select an alliance and server below.':'No existing alliance found. Check the spelling, or enter the alliance and server shown in the game.';for(const item of items){const option=el('button',item.name+' · Server '+(item.server||'unknown')+' · '+item.members+' contacts');option.type='button';option.className='r4-alliance-option';option.onclick=()=>{++version;clearTimeout(timer);input.value=item.name;server.value=item.server||'';chosen=item;results.replaceChildren();feedback.textContent='Selected '+item.name+' · Server '+(item.server||'unknown — enter below');if(!item.server)server.focus();};results.append(option);}}catch(error){if(request===version)feedback.textContent='Alliance search could not load. Try typing again, or enter the verified alliance and server.';}};
 input.oninput=()=>{++version;chosen=null;server.value='';clearTimeout(timer);results.replaceChildren();feedback.textContent='Searching…';timer=setTimeout(()=>search(),300);};wrap.append(label,serverLabel,feedback,results);return {wrap,input,server,start:()=>search(true)};
}
function confirmAlliancesForMatch(index){
 if(isDonationReview())return;
 const dialog=el('dialog');dialog.className='r4-match-dialog';dialog.setAttribute('aria-label','Confirm alliances before matching');
 const content=el('div');content.className='r4-alliance-setup';content.append(el('h3','Confirm the alliances and servers'),el('p','Search an existing alliance by name or tag. Your selection applies to its rows throughout this screenshot set.'));
 const fields=allianceGroups(draft.rows.filter(r=>!r.excluded)).map((group,i)=>{const field=allianceLookupField(group,i+1);content.append(field.wrap);return {group,...field};});
 const feedback=el('p'),cancel=el('button','Cancel'),proceed=el('button',index==null?'Confirm alliances':'Confirm alliances and find player');cancel.type=proceed.type='button';cancel.onclick=()=>dialog.close();proceed.onclick=()=>{if(fields.some(({input,server})=>!input.reportValidity()||!server.reportValidity()||!input.value.trim()))return;for(const {group,input,server} of fields){for(const row of group.rows){if(row.alliance!==input.value.trim()||row.allianceServer!==server.value.trim())row.allianceChecked=false;row.alliance=input.value.trim();row.allianceServer=server.value.trim();row.allianceSet=true;}}candidateCache.clear();markChanged();dialog.close();renderRows();if(index!=null)selectRow(index);else {status('Alliance names and servers updated. Save draft to retain them.');suggestPageMatches();}};content.append(feedback,cancel,proceed);dialog.append(content);dialog.onclose=()=>dialog.remove();document.body.append(dialog);dialog.showModal();fields.forEach(field=>field.start());
}
async function selectRow(index){
 if(!isVsReview()&&!alliancesReady()){confirmAlliancesForMatch(index);return;}
 const batch=active,review=draft,row=draft.rows[index],scope=matchingRosterKey();selected=index;if(isVsReview()&&row)currentPage=row.page;
 if(!row||row.excluded)return;
 if(!await loadMatchingRosters()){status(matchingRosterState.error||'Load the selected LW Toolkit roster before matching.');return;}
 const isCurrent=()=>active===batch&&draft===review&&matchingRosterKey()===scope&&draft.rows.includes(row)&&!row.excluded;
 if(!isCurrent())return;
 renderRows();const container=document.createElement('div');container.className='r4-lane-picker-mount';$('rows').querySelector('tr[data-row="'+index+'"] td').append(container);
 if(isVsReview()){openVsPlayerPicker({container,row,roster:rowMatchingRoster(row)||{tag:isDonationReview()?'NvSP':'Both Alliances',server:isDonationReview()?1616:0,members:[]},getCandidates:options=>candidatesWithinRoster(row,options),getRows:()=>draft.rows,isCurrent,call,scopeLabel:isDonationReview()?'NvSP':'',searchPlayers:isDonationReview()?query=>searchDonationPlayers(call,query):undefined,onClose:()=>{selected=-1;const field=$('rows').querySelector('tr[data-row="'+index+'"] .score-row-player');field?.setAttribute('aria-expanded','false');field?.focus({preventScroll:true});},onSelect:(p,external)=>{if(!availablePlayer(p,draft.rows,row))return;acceptSelectedScorePlayer(row,p,external?'player-search':'selected-roster');markChanged();renderRows();saveDraft().catch(error=>status(error.message));}});return;}
 openRosterMatchPicker({container,row,getRows:()=>draft.rows,getCandidates:options=>candidatesWithinRoster(row,options),isCurrent,onSelect:profile=>attachCandidate(row,profile),onViewProfile:(profile,select)=>showDirectoryProfile(profile,'all',{select})});
}

async function openBatch(batch){
 if(reviewBusy){status('Finishing the current review. Please wait.');return;}
 if(dirty&&!confirm('Discard unsaved review changes?'))return;
 const request=++openRequest;
 try{
  const data=await call({action:'review-draft',batchId:batch.id});if(request!==openRequest)return;matchingRequest++;matchingRosterState={key:'',status:'idle',rosters:[],error:'',promise:null};candidateCache.clear();profileCache.clear();active=batch;draft={...data,...(batch.id.startsWith('staff-')?{rewardEligible:false}:{}),rows:(data.rows||[]).map(normalizeRow)};dirty=false;selected=-1;currentPage=draft.rows[0]?.page||1;$('workspace').hidden=false;document.querySelector('.r4-layout').classList.remove('r4-show-queue');$('lane-queue-toggle').textContent='Show Upload Queue';$('workspace').classList.toggle('score-review-work',isVsReview());
  $('bounty-points').value=String(isVsReview()?0:data.rewardPoints??10);setScoreReviewFilter(isVsReview());document.querySelector('.r4-checks').hidden=isVsReview();$('bounty-points-code').textContent=batch.bounty;
  document.querySelectorAll('.final-check').forEach(input=>input.checked=false);$('review-note').value=data.reviewNote||'';
  $('batch-title').textContent=/^VSD/.test(batch.bounty)?'Daily Alliance Duel leaderboard':/^VSW/.test(batch.bounty)?'Weekly Alliance Duel leaderboard':/^DN/.test(batch.bounty)?'Alliance donations':'Bounty evidence review';$('batch-meta').textContent=`${batch.gameDate} · ${batch.fileCount} uploaded screenshots · Submitted by ${batch.profileName||'Member'}`;
  $('evidence-title').textContent=`${batch.bounty} · ${batch.gameDate}`;$('evidence-meta').textContent=`${batch.fileCount} screenshots · ${batch.profileName||'Member'}`;$('evidence-code').textContent=batch.bounty;
  document.querySelectorAll('.r4-queue-item').forEach(button=>button.classList.toggle('active',button.dataset.batch===batch.id));
  $('rows').replaceChildren();renderPages();renderRows();renderSummary();evidence(currentPage);suggestPageMatches({jump:true}).then(()=>recoverNativeNames()).catch(error=>status(error.message));status('Upload opened. Matching roster names and showing only exceptions.');return true;
 }catch(error){status(error.message);return false;}
}
let queueLoading=false;
async function load(){
 if(queueLoading)return;queueLoading=true;$('refresh').disabled=true;$('queue-count').textContent='…';status('Loading submissions for R4 review…');
 try{
  const all=await call({action:'review-list'}),rows=all.filter(r=>scoreBatchMatches(r,donationsOnly?'donations':'vs'));$('queue').replaceChildren();$('queue-count').textContent=rows.length;
  rows.forEach((row,index)=>{row.profileName=row.profileName||'Member';const button=el('button');button.className='r4-queue-item';button.dataset.batch=row.id;button.append(el('span','Pending review'),el('strong',scoreBatchLabel(row)),el('small',`${row.gameDate} · ${row.fileCount} screenshots · ${row.profileName}`));button.onclick=()=>openBatch(row);$('queue').append(button);});
  status(`${rows.length} live submission${rows.length===1?'':'s'} awaiting review.`);if(!rows.length){$('queue').append(el('p','No submissions are awaiting review.'));}
 }catch(error){$('queue-count').textContent='unavailable';$('queue').replaceChildren(el('p','The review queue could not be loaded. This does not mean there are no submissions.'));status('Unable to load submissions. Click Refresh queue to retry. If this continues, sign in again. Saved screenshots are not affected.');}
 finally{queueLoading=false;$('refresh').disabled=false;}
}

async function saveDraft(){
 if(!active||!draft||!validReward())throw Error('The score review settings could not be loaded. Reopen this upload.');
 const batch=active,reviewDraft=draft;
 if(saveJobs.has(batch.id)){await saveJobs.get(batch.id);if(active!==batch||draft!==reviewDraft)return null;return saveDraft();}
 const rows=JSON.stringify(reviewDraft.rows),points=rewardPoints(),note=$('review-note').value;
 const promise=call({action:'save-review',batchId:batch.id,revision:reviewDraft.revision,rows:JSON.parse(rows),reviewNote:note,rewardPoints:points,rewardRevision:reviewDraft.rewardRevision??0,autoPublish:isVsReview()});saveJobs.set(batch.id,promise);
 try{
  const saved=await promise;
  reviewDraft.revision=saved.revision;reviewDraft.rewardRevision=saved.rewardRevision??reviewDraft.rewardRevision;
  reviewDraft.rewardEligible=batch.id.startsWith('staff-')?false:saved.rewardEligible??reviewDraft.rewardEligible;reviewDraft.rewardPoints=saved.rewardPoints??points;reviewDraft.reviewNote=saved.reviewNote??note;
  if(active!==batch||draft!==reviewDraft)return null;
  dirty=JSON.stringify(reviewDraft.rows)!==rows||rewardPoints()!==points||$('review-note').value!==note;
  if(saved.scoreSync){reviewDraft.scoreSync=saved.scoreSync;batch.state=saved.scoreSync.state;const sent=JSON.parse(rows);for(let i=0;i<sent.length;i++){const row=reviewDraft.rows[i];if(JSON.stringify(row)!==JSON.stringify(sent[i]))continue;delete row.publicationError;const blocked=saved.scoreSync.blocked?.find(b=>b.index===i);if(blocked)row.publicationError=blocked.message;}clearDirectoryCache();invalidateCurrentRoster();profileCache.clear();}
  // Do not replace row objects: pending callbacks and newer edits belong to this draft.
  renderRows();return reviewDraft;
 }finally{if(saveJobs.get(batch.id)===promise)saveJobs.delete(batch.id);}
}
$('review-note').oninput=markChanged;
$('bounty-points').oninput=()=>{dirty=true;renderSummary();};
$('save').onclick=async()=>{try{$('save').disabled=true;if(await saveDraft())status(dirty?'Earlier changes saved. Newer edits still need saving.':'Approved scores saved automatically.');}catch(error){status(error.message);}finally{$('save').disabled=false;}};
const rereadNames=el('button','Re-read unmatched names on this page');rereadNames.type='button';rereadNames.id='reread-names';$('extract').after(rereadNames);
const refreshMatches=el('button','Refresh player suggestions');refreshMatches.type='button';refreshMatches.id='refresh-player-matches';rereadNames.after(refreshMatches);
refreshMatches.onclick=async()=>{if(!active||!draft)return;if(!isVsReview()&&!alliancesReady()){confirmAlliancesForMatch(null);return;}matchingRequest++;candidateCache.clear();profileCache.clear();refreshMatches.disabled=true;renderRows();try{await suggestPageMatches();}finally{refreshMatches.disabled=false;}};
$('extract').onclick=async()=>{
 if(extracting||!active)return;if(reviewBusy)return;
 extracting=true;$('extract').disabled=true;renderSummary();const suggestions=[];let ocr,readingPage=0;const batch=active,reviewDraft=draft,emptyPages=[];$('extract-status').textContent='Loading OCR engine and language files. The first run may take longer…';
 try{
  ocr=await createLeaderboardOcr((stage,percent)=>{$('extract-status').textContent=readingPage?`Reading screenshot ${readingPage} of ${batch.fileCount} · ${stage} ${percent}% · ${suggestions.length} rows found`:`Preparing OCR · ${stage} ${percent}%`;},{metric:scoreMetric(),needsNameReview:row=>!assessRosterMatch(scoreRosterCandidates(matchingRosterState.rosters,row,{browse:true})).profile});
  const opponent=/^VS/.test(batch.bounty)?(await getWeekOpponent(call,mondayOf(batch.gameDate+'T00:00:00Z'))).opponent:null;
  for(let page=1;page<=batch.fileCount;page++){
   if(active!==batch||draft!==reviewDraft)throw Error('The selected submission changed. Return to this submission to continue.');
   readingPage=page;$('extract-status').textContent=`Reading screenshot ${page} of ${batch.fileCount} · ${suggestions.length} rows found…`;
   const rows=await ocr.read(await evidenceUrl(page,batch.id),page);if(!rows.length)emptyPages.push(page);
   suggestions.push(...rows.map(normalizeRow).map(r=>isVsReview()?{...r,alliance:/^DN/.test(batch.bounty)?'NvSP':r.alliance||'',allianceServer:/^DN/.test(batch.bounty)?'1616':r.allianceServer||(allianceGroup(r.alliance)==='nvsp'||/^DN/.test(batch.bounty)?'1616':opponent&&allianceGroup(r.alliance)===allianceGroup(opponent.tag)?String(opponent.server):''),allianceSet:allianceGroup(r.alliance)==='nvsp'||/^DN/.test(batch.bounty)||!!opponent&&allianceGroup(r.alliance)===allianceGroup(opponent.tag)}:r));
   // Reread results stay separate until every requested page has finished.
  }
  if(active!==batch||draft!==reviewDraft)throw Error('The selected submission changed; its draft was not replaced.');
  if(isVsReview())checkScoreOrder(suggestions);
  if(suggestions.length){reviewDraft.rows=mergeReread(reviewDraft.rows,suggestions);markChanged();selected=-1;candidateCache.clear();renderRows();}
  $('extract-status').textContent=suggestions.length?`OCR complete: ${suggestions.length} unconfirmed rows from ${batch.fileCount} screenshots.${emptyPages.length?' No rows detected on pages '+emptyPages.join(', ')+'. Check those originals manually.':''} Matching names against ${isDonationReview()?'the NvSP roster':'both full rosters'}…`:'OCR finished but could not detect leaderboard rows. Your existing draft has been kept. Check the screenshot layout or add rows manually.';
  if(suggestions.length)await suggestPageMatches({jump:true});if(dirty)await saveDraft();
 }
 catch(error){$('extract-status').textContent=`OCR stopped on screenshot ${readingPage||1} of ${batch.fileCount}. ${suggestions.length} rows were read${suggestions.length?' in a temporary reading only':''}. ${error.message} Your existing draft and confirmations were kept. Nothing was confirmed or awarded.`;}
 finally{try{await ocr?.terminate();}catch{}extracting=false;$('extract').disabled=false;renderSummary();}
};
function returnToUnresolved(){
 $('preview-dialog').close();setScoreReviewFilter(true);$('filter').value='';renderRows();const first=$('rows').querySelector('.score-row-player,button');first?.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});first?.focus({preventScroll:true});
}
function showPreview(){
 if(!active||!draft)return;const report=reviewOverview(draft.rows,active.fileCount),out=$('preview-content'),dialog=$('preview-dialog');dialog.classList.add('score-publish-dialog');dialog.setAttribute('aria-labelledby','score-publish-title');out.replaceChildren();
 const title=el('h2',report.canPublish?'Scores Up to Date':'Review in Progress');title.id='score-publish-title';
 const date=new Intl.DateTimeFormat(undefined,{month:'long',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(active.gameDate+'T12:00:00Z'));
 const period=el('p',scoreBatchLabel(active)+' · '+date);period.className='score-publish-period';out.append(el('span','UPLOAD SUMMARY'),title,period);
 const metrics=el('div');metrics.className='score-publish-metrics';for(const [value,label]of [[draft.scoreSync?.publishedCount??0,'Saved to Scores'],[report.pending,'To Resolve'],[active.fileCount,'Screenshots']]){const item=el('div');item.append(el('b',String(value)),el('small',label));metrics.append(item);}out.append(metrics);
 const description=el('div');description.className='score-publish-impact';description.append(el('strong',report.canPublish?'Saved Automatically':'What remains'));
 description.append(el('p',report.canPublish?'Approved scores are saved to the selected day and player histories. Completed uploads are queued for filing in Google Drive.':report.pending+' unresolved item'+(report.pending===1?'':'s')+' remain in the review list. Approved scores are already saved.'));
 if(report.missingPages.length)description.append(el('p','No rows were read from screenshot'+(report.missingPages.length===1?' ':'s ')+report.missingPages.join(', ')+'. Reread these originals to complete the upload.'));
 if(report.excluded)description.append(el('small',report.excluded+' excluded or repeated rows are retained with their original evidence.'));out.append(description);
 const footer=el('footer'),back=el('button',report.canPublish?'Keep Reviewing':'Return to Unresolved Items');back.type='button';back.onclick=report.canPublish?()=>dialog.close():returnToUnresolved;footer.append(back);
 out.append(footer);dialog.showModal();
}
$('preview').onclick=showPreview;$('decision-preview').onclick=showPreview;$('close-preview').onclick=()=>$('preview-dialog').close();
document.querySelectorAll('.final-check').forEach(input=>input.onchange=renderDecision);
$('approve-review').onclick=showPreview;
async function publishReviewedScores(){
 if(!decisionReady())return;
 if(isVsReview()){$('bounty-points').value='0';dirty=true;}
 const batch=active,reviewDraft=draft;reviewBusy=true;const button=$('approve-review');button.disabled=true;$('workspace').inert=true;
 try{
  if(dirty)await saveDraft();if(active!==batch||draft!==reviewDraft||dirty)throw Error('Save all current edits before approval.');
  const result=await call({action:'approve-review',batchId:active.id,revision:draft.revision,rewardRevision:draft.rewardRevision??0,note:clean($('review-note').value)});
  clearDirectoryCache();invalidateCurrentRoster();profileCache.clear();dirty=false;active=null;draft=null;$('workspace').hidden=true;
  status(`Approved. ${result.published} NvSP scores published; ${result.opponentRowsRetained} opponent scores saved to private player histories. Screenshots queued for Google Drive filing.`);await load();
 }catch(error){status(error.message);}finally{reviewBusy=false;$('workspace').inert=false;renderDecision();}
}
$('reject-review').onclick=async()=>{
 const note=clean($('review-note').value);if(note.length<3){status('Add a review note explaining why the submission is rejected.');$('review-note').focus();return;}
 if(!confirm('Reject this submission? No scores will be published.'))return;
 const button=$('reject-review');button.disabled=true;
 try{await call({action:'reject-review',batchId:active.id,note});clearDirectoryCache();invalidateCurrentRoster();profileCache.clear();dirty=false;active=null;draft=null;$('workspace').hidden=true;status('Submission rejected. No scores were published.');await load();}
 catch(error){status(error.message);}finally{button.disabled=false;}
};
$('filter').oninput=renderRows;$('add').onclick=()=>{draft.rows.push(normalizeRow({rank:0,name:'New row',alliance:'',score:'0',page:currentPage,playerKey:'',excluded:false}));markChanged();selected=draft.rows.length-1;renderRows();selectRow(selected);};
const pageActionBar=el('div');pageActionBar.className='r4-page-action-bar';
pageActionBar.style.cssText='display:flex;flex-wrap:wrap;align-items:center;gap:12px;padding:14px 0;position:sticky;top:0;background:var(--portal-surface,#08232f);z-index:2';
const pageAction=$('confirm-page');pageAction.style.cssText='background:var(--portal-surface,#04d3dc);color:var(--portal-accent,#00232d);border:0;border-radius:9px;padding:12px 18px;font-weight:700';
const rowTable=$('rows').closest('table');rowTable.before(pageActionBar);pageActionBar.append(pageAction);
if($('confirm-page-help'))pageActionBar.append($('confirm-page-help'));
$('confirm-page').onclick=async()=>{
 if(!alliancesReady())return;
 const plan=planPageConfirmation(pageRows(),draft.rows,r=>candidateCache.get(candidateKey(r)),rowConfirmed);if(!plan.ready.length)return;
 const page=currentPage;for(const {row,profile} of plan.ready){if(profile){row.playerKey=profile.key;row.playerName=profile.name;row.playerAlliance=profile.alliance||'';profileCache.set(profile.key,profile);}row.playerChecked=row.allianceChecked=row.scoreChecked=true;}
 markChanged();renderRows();$('confirm-page').disabled=true;status('Saving '+plan.ready.length+' confirmed rows…');
 try{if(!await saveDraft())return;status((dirty?'Newer edits still need saving. ':'')+'✓ '+plan.ready.length+' rows confirmed and draft saved on page '+page+'.'+(plan.unresolved?' '+plan.unresolved+' still need attention.':' Page complete.')+' Approved scores save automatically.');}
 catch(error){status('Rows are checked but could not be saved. '+error.message+' Use Save review draft to retry.');renderRows();}
};
$('clear-page').onclick=()=>{for(const row of pageRows()){row.playerChecked=false;row.allianceChecked=false;row.scoreChecked=false;row.autoMatchBlocked=true;}markChanged();renderRows();status('Confirmation checks cleared for this screenshot page.');};
$('refresh').onclick=load;
if(!$('records-page'))bindScoreSearch();
// Review submissions load only when Uploads & Review is opened.



async function loadAdminIdentities(){const root=$('admin-identities');if(!root||location.hash!=='#admin')return;root.replaceChildren(el('p','Loading admin usernames…'));try{const rows=await call({action:'profile',profileOperation:'admin-identities-list'});renderAdminIdentities(root,rows);}catch(error){root.replaceChildren(el('p','Unable to load admin usernames. '+error.message));}}
function renderAdminIdentities(root,rows){root.replaceChildren(el('h2','Entry author names'),el('p','Only people with active Alliance Hub leadership access appear here. Choose their in-game name for notes and saved entries, and link their player profile. Historical author names are preserved when access ends.'));for(const row of rows){const card=el('details');card.className='plan-card';card.append(el('summary',row.displayName+' · '+(row.playerName?'Linked to '+row.playerName:'Player not linked')));const form=el('form');form.className='plan-form';const name=planFormField('In-game username','text',row.displayName);name.input.required=true;name.input.minLength=2;name.input.maxLength=100;let playerKey=row.playerKey||'';const linked=el('p',row.playerName?'Linked player: '+row.playerName+' · '+(row.alliance||'Unknown alliance'):'No linked player'),search=planFormField('Find player to link','search',''),find=el('button','Find player'),matches=el('div'),unlink=el('button','Unlink player'),save=el('button','Review name changes'),feedback=el('p');find.type=unlink.type='button';save.type='submit';feedback.setAttribute('role','status');unlink.onclick=()=>{playerKey='';linked.textContent='No linked player';};find.onclick=async()=>{if(search.input.value.trim().length<2){feedback.textContent='Enter at least two characters.';return;}find.disabled=true;try{const players=await call({action:'player-search',query:search.input.value.trim()});matches.replaceChildren();for(const p of players){const choose=el('button',`${p.name} · ${p.alliance||'Unknown alliance'} · Server ${p.server||'Unknown'}`);choose.type='button';choose.onclick=()=>{playerKey=p.key;linked.textContent='Linked player: '+p.name+' · '+(p.alliance||'Unknown alliance');matches.replaceChildren();};matches.append(choose);}if(!players.length)matches.append(el('p','No matching players.'));}catch(error){feedback.textContent=error.message;}finally{find.disabled=false;}};form.append(name.wrap,linked,search.wrap,find,matches,unlink,save,feedback);form.onsubmit=async event=>{event.preventDefault();if(name.input.value.includes('@')){feedback.textContent='Use an in-game username, not an email address.';return;}if(!await confirmPlanChange('Confirm admin identity',[row.displayName+' → '+name.input.value,linked.textContent,'Existing and future author labels will use this in-game name. Portal permissions stay the same.']))return;save.disabled=true;try{const next=await call({action:'profile',profileOperation:'admin-identity-save',id:row.id,displayName:name.input.value,playerKey,expectedRevision:row.revision,confirmed:true});profileCache.clear();window.dispatchEvent(new Event('nova-admin-name-changed'));renderAdminIdentities(root,next);}catch(error){feedback.textContent='Not saved. Reload if another admin changed this account. '+error.message;}finally{save.disabled=false;}};card.append(form);root.append(card);}}
window.addEventListener('nova-initiatives-open',loadAdminIdentities);window.addEventListener('hashchange',loadAdminIdentities);loadAdminIdentities();

window.addEventListener('nova-storm-player-open',event=>{
 if(user&&event.detail?.key&&!$('directory-profile').open)showDirectoryProfile(event.detail,'pvp');
});
window.addEventListener('nova-train-player',event=>showDirectoryProfile(event.detail,'trains'));



import {attachEnhancedNames} from './enhanced-name-review.js?v=portal-theme-1';
const enhancedNames=el('button','Read difficult names');enhancedNames.type='button';
async function recoverNativeNames(){
 if(!isVsReview()||!draft||extracting)return;
 const batch=active,review=draft,pending=review.rows.filter(r=>!r.playerKey&&!r.excluded&&!r.autoMatchBlocked&&r.nativeNameVersion!==1);
 if(!pending.length)return;extracting=true;let reader;
 try{
  reader=await createLeaderboardOcr((stage,percent)=>{$('extract-status').hidden=false;$('extract-status').textContent=stage+' · '+percent+'%';},{metric:scoreMetric(),namesOnly:true,needsNameReview:row=>!assessRosterMatch(scoreRosterCandidates(matchingRosterState.rosters,row,{browse:true})).profile});
  for(const page of [...new Set(pending.map(r=>r.page))]){
   if(active!==batch||draft!==review)return;
   const originals=pending.filter(r=>r.page===page),readings=await reader.readNames(await evidenceUrl(page,batch.id),page,originals);
   if(active!==batch||draft!==review)return;
   let changed=false;for(const reading of readings){const target=originals.find(r=>r.ocrSlot===reading.ocrSlot&&r.name===reading.nativeOriginalName);if(target&&review.rows.includes(target))changed=mergeNativeNameReadings(target,reading)||changed;}
   if(changed){candidateCache.clear();markChanged();await suggestPageMatches();if(dirty)await saveDraft();}
  }
 }catch(error){status('Extra name reading could not finish. Existing matches are saved. '+error.message);}
 finally{try{await reader?.terminate();}catch{}extracting=false;if(active===batch&&draft===review){renderRows();renderSummary();}}
}
async function readNamesLocally(context,careful=false){
 if(extracting)throw Error('Screenshot reading is already running.');extracting=true;$('extract').disabled=true;let reader;
 try{reader=await createLeaderboardOcr((stage,percent)=>{$('extract-status').textContent='Reading on this device · '+stage+' '+percent+'%';},{metric:scoreMetric(),careful});return {rows:await reader.read(await evidenceUrl(context.page,context.batchId),context.page)};}
 finally{try{await reader?.terminate();}catch{}extracting=false;$('extract').disabled=false;}
}
const nameReadContext=()=>active&&draft&&!extracting?{batchId:active.id,page:currentPage,draft,rows:pageRows()}:null;
const applyNameReadings=count=>{candidateCache.clear();markChanged();renderRows();status(count+' screenshot readings changed by your selection. Player profiles and scores were kept. Save draft to retain the readings.');suggestPageMatches();};
attachEnhancedNames({button:enhancedNames,label:'Read difficult names on this device',getContext:nameReadContext,read:context=>readNamesLocally(context,true),onApply:applyNameReadings});
attachEnhancedNames({button:rereadNames,label:'Review new screenshot readings',getContext:nameReadContext,read:context=>readNamesLocally(context,false),onApply:applyNameReadings});
// Keep the normal review path clear; repair actions remain available on demand.
const readingTools=el('details'),readingToolsTitle=el('summary','Advanced Tools'),readingToolsBody=el('div');
readingTools.className='r4-reading-tools';readingToolsBody.className='r4-reading-tools-body';
readingToolsBody.append(el('p','Reread difficult names, refresh roster matches, or add a missed row. Existing selections and score edits are kept.'),rereadNames,enhancedNames,refreshMatches,$('add'));
readingTools.append(readingToolsTitle,readingToolsBody);$('extract').closest('.r4-toolbar').append(readingTools);
const rereadUpload=el('button','Reread All Screenshots');rereadUpload.type='button';rereadUpload.onclick=()=>$('extract').click();readingToolsBody.append(rereadUpload);
$('extract').textContent='Read Screenshots';
const readingToolsStyle=el('style');readingToolsStyle.textContent='.r4-reading-tools{flex-basis:100%;margin-top:6px;border-top:1px solid #284854;padding-top:12px}.r4-reading-tools>summary{display:list-item;cursor:pointer;color:#9dbbc6;font-size:13px;font-weight:600;list-style-position:inside;padding:8px 0}.r4-reading-tools>summary:focus-visible{outline:2px solid #04d3dc;outline-offset:3px}.r4-reading-tools-body{display:flex;flex-wrap:wrap;gap:10px;padding:8px 0}.r4-reading-tools-body p{flex-basis:100%;margin:0 0 4px;color:#9dbbc6;font-size:13px}.r4-reading-tools-body button{font-size:13px;padding:9px 13px}';document.head.append(readingToolsStyle);

$('lane-queue-toggle').onclick=()=>{const layout=document.querySelector('.r4-layout');const shown=layout.classList.toggle('r4-show-queue');$('lane-queue-toggle').textContent=shown?'Hide Upload Queue':'Show Upload Queue';};

// Clear shared reads before any active view starts its refresh.
window.addEventListener('nova-roster-imported',()=>{
 clearDirectoryCache();profileCache.clear();
 if(location.hash==='#roster')searchDirectory();
},true);

function openScoreUpload(){return openVsUpload({week:rosterWeek,metric:rosterMetric,call,upload:async(batchId,sequence,file)=>{const form=new FormData();form.set('action','vs-upload');form.set('batchId',batchId);form.set('sequence',sequence);form.set('file',file);const response=await fetch(config.endpoint,{method:'POST',headers:{apikey:config.anonKey,'X-Portal-Token':await user.getIdToken()},body:form,signal:AbortSignal.timeout(60000)});const data=await response.json();if(!response.ok)throw Error(data.error||'Screenshot upload failed.');return data;},onReady:async batch=>{setScoreTab('uploads');if(!await openBatch(batch))throw Error('Screenshots are saved. Reopen this submission from Review Uploads to continue.');$('extract').click();}});}

import {installScoreWorkspace,scoreBatchMatches,scoreBatchLabel} from './score-workspace.mjs?v=portal-i18n-1';
const scoreWorkspace=installScoreWorkspace({call,load,openBatch,onShowScores:async()=>{try{if(active&&draft&&(dirty||saveJobs.has(active.id)))await saveDraft();await searchDirectory();}catch(error){status('Scores could not refresh. '+error.message);}},getWeek:()=>rosterWeek,onWeekChange:week=>{rosterWeek=week;searchDirectory();},onUpload:openScoreUpload,onProfile:showDirectoryProfile,onOpenReport:player=>showDirectoryProfile(player,'reports'),getContext:()=>({metric:donationsOnly?'donations':'vs',active,dirty,extracting,reviewBusy}),getSummary:()=>issues(draft?.rows||[])});
function configureScoreWorkspace(enabled){scoreWorkspace.configure(enabled);}
if(location.hash==='#records')configureScoreWorkspace(false);
function setScoreTab(tab){scoreWorkspace.select(tab);}

window.addEventListener('score-review-filter',event=>{setScoreReviewFilter(!!event.detail);renderPages();renderRows();});


window.addEventListener('nova-search-player-open',event=>{if(user&&event.detail?.member?.key)showDirectoryProfile(event.detail.member,event.detail.noteId?'hr':event.detail.tags==='ownership'?'ownership':event.detail.tags?'tags':'all',null,!!event.detail.fromDiscord,false,event.detail.noteId?{alertId:event.detail.noteId}:null);});
window.addEventListener('nova-rankings-player-open',event=>{if(user&&event.detail?.member?.key)showDirectoryProfile({...event.detail.member},'ranking');});
window.addEventListener('nova-penalties-player-open',event=>{if(user&&event.detail?.member?.key)showDirectoryProfile({...event.detail.member},'penalties');});
window.addEventListener('nova-stars-player-open',event=>{if(user&&event.detail?.member?.key)showDirectoryProfile(event.detail.member,'stars');});
window.addEventListener('nova-meteorite-player-open',event=>{if(user&&event.detail?.member?.key)showDirectoryProfile(event.detail.member,'meteorite');});
window.addEventListener('nova-coupon-player-open',event=>{if(user&&event.detail?.member?.key)showDirectoryProfile(event.detail.member,['kills','total-power'].includes(event.detail.mode)?event.detail.mode:'squads');});


document.documentElement.dataset.hubRecordsReady='true';
window.dispatchEvent(new Event('nova-records-ready'));



window.addEventListener('nova-passport-saved',()=>{clearDirectoryCache();profileCache.clear();candidateCache.clear();renderedDirectoryKey="";if(location.hash==="#roster")searchDirectory();});

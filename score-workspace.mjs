import {createUnderperformers} from './score-underperformers.mjs?v=1';
import {vsPopover} from './vs-popover.mjs?v=compact-1';
import {createScoreWeekNavigation} from './score-week-navigation.mjs?v=dashboard-1';
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
export const scoreBatchMatches=(batch,metric)=>!/^manual-(vs|donations)-/.test(String(batch.id||''))&&(metric==='donations'?/^DN[DW]-/.test(batch.bounty||''):/^VS[DW]/.test(batch.bounty||''));
export const scoreBatchLabel=batch=>/^DND/.test(batch.bounty||'')?'Daily Donations':/^DNW/.test(batch.bounty||'')?'Weekly Donations':/^VSW/.test(batch.bounty||'')?'Weekly VS':'Daily VS';
export function installScoreWorkspace({call,load,openBatch,getContext,getWeek,onWeekChange,onUpload,onOpenReport,onProfile,onShowScores}){
 const $=id=>document.getElementById(id),panel=document.querySelector('.directory-panel'),root=document.querySelector('[data-section="score-review"]');
 const title=panel.firstElementChild;title.classList.add('score-page-heading');
 const tabs=el('nav');tabs.className='score-tabs';tabs.setAttribute('aria-label','Score workspace');title.after(tabs);
 const results=$('directory-results'),search=$('directory-search'),count=$('directory-status'),pager=$('records-page').parentElement;
 const upload=el('button','Scan leaderboard');upload.type='button';upload.className='primary score-upload-action';upload.onclick=onUpload;upload.hidden=true;title.append(upload);
 let reportPlayers=[];const reportPanel=el('div');reportPanel.className='score-report-panel';reportPanel.hidden=true;
 const weekNav=createScoreWeekNavigation({week:getWeek(),onChange:week=>{reportPanel.hidden=true;under.update(null);onWeekChange(week);},onReports:()=>{if(!reportPanel.hidden){reportPanel.hidden=true;return;}reportPanel.replaceChildren();const label=el('label','Player Report'),select=el('select'),open=el('button','Open Report');select.setAttribute('aria-label','Player for report');for(const player of reportPlayers){const option=el('option',player.name);option.value=player.key;select.append(option);}open.type='button';open.onclick=()=>{const player=reportPlayers.find(p=>String(p.key)===select.value);if(player)onOpenReport(player);};label.append(select);reportPanel.append(label,open);reportPanel.hidden=false;}});
 weekNav.element.hidden=true;tabs.after(weekNav.element,reportPanel);
 const searchLabel=search.querySelector('label').firstChild,originalSearchLabel=window.NovaHubI18n?.source(searchLabel)||searchLabel.textContent;const searchInput=$('directory-query'),originalPlaceholder=window.NovaHubI18n?.attributeSource(searchInput,'placeholder')||searchInput.placeholder;

 const review=el('section');review.className='score-review-panel';review.hidden=true;const bar=el('div');bar.className='score-review-top';bar.append(el('h3','Uploaded Screenshots'),$('refresh'));review.append(bar,$('status'),root.querySelector('.r4-layout'));panel.append(review);
 const history=el('section');history.className='score-history';history.hidden=true;panel.append(history);
 root.remove();let enabled=false,tab='scores',metric='vs',historyTicket=0;
 const under=createUnderperformers({call,onProfile,onRetry:onShowScores,onScope:lifetime=>{weekNav.element.hidden=lifetime;}});
 panel.append(under.root);
 const buttons={};for(const [key,label] of [['scores','Scores'],['under','Underperformers'],['uploads','Uploads & Review'],['history','History']]){const b=el('button',label);b.type='button';b.onclick=async()=>{await select(key);if(key==='scores')await onShowScores?.();};buttons[key]=b;tabs.append(b);}
 document.querySelector('.r4-queue .hint').textContent='Choose an upload to check players and scores. Completed reviews appear in History.';
 document.querySelector('.r4-reward').hidden=true;$('bounty-points').closest('label').hidden=true;$('bounty-points-help').hidden=true;
 const checks=document.querySelectorAll('.final-check');checks[1].parentElement.lastChild.textContent=' Score period and game date checked';
 document.querySelector('.r4-summary .eyebrow').textContent='SCORE UPLOAD';document.querySelector('.r4-decision h2').textContent='Saved Automatically';$('approve-review').hidden=true;$('reject-review').textContent='Reject Upload';
 document.querySelector('.r4-data>p').textContent='Choose a player below. Approved scores are added to the selected period automatically.';
 const filter=document.querySelector('.r4-filter');filter.firstChild.textContent='';$('filter').placeholder='Filter names…';$('filter').setAttribute('aria-label','Filter all review rows');$('preview').hidden=true;$('decision-preview').textContent='Upload Summary';
 const evidenceHeader=document.querySelector('.r4-evidence .r4-section-head');evidenceHeader.querySelector('h2').textContent='Screenshots';evidenceHeader.querySelector('.pill').remove();
 const coverage=document.querySelector('.r4-coverage'),coverageDetails=el('details');coverageDetails.className='score-coverage-details';coverage.before(coverageDetails);coverageDetails.append(el('summary','Coverage & Overlaps'),coverage);coverage.querySelector('.r4-warning').textContent='Identical player and score repeats are grouped automatically. Their original rows and screenshots remain available in All Rows.';
 const note=$('review-note').closest('label'),noteDetails=el('details');noteDetails.className='score-review-note';note.before(noteDetails);noteDetails.append(el('summary','Add Review Note'),note);$('review-note').rows=2;
 document.querySelector('.r4-single-head').replaceChildren(...['Screenshot','Player / Score','Review'].map(text=>el('span',text)));
 document.querySelector('.r4-data .r4-actions').hidden=true;
 const uploadOptions=el('details');uploadOptions.className='score-upload-options';uploadOptions.append(el('summary','Upload Options'),$('reject-review'));document.querySelector('.r4-decision').append(uploadOptions);
 const summaryTools=document.querySelector('.r4-summary .r4-toolbar'),advanced=document.querySelector('.r4-reading-tools-body');advanced.append($('batch-alliance'),$('save'),$('decision-preview'),$('clear-page'));$('clear-page').hidden=true;
 const saved=el('small','All changes saved');saved.id='score-save-state';summaryTools.prepend(saved);
 const attention=el('button','Needs Review'),allRows=el('button','All Rows');attention.id='score-needs-review';allRows.id='score-all-rows';for(const b of [attention,allRows])b.type='button';attention.setAttribute('aria-pressed','true');allRows.setAttribute('aria-pressed','false');attention.onclick=()=>window.dispatchEvent(new CustomEvent('score-review-filter',{detail:true}));allRows.onclick=()=>window.dispatchEvent(new CustomEvent('score-review-filter',{detail:false}));document.querySelector('.r4-filter').append(attention,allRows);

 // Use the same controls and handlers when switching between VS, donations
 // and the player directory. Both score views group secondary actions in More.
 const toolbar=el('section'),more=el('button','More'),tools=el('div');
 toolbar.className='vs-controls';more.className='vs-more';tools.className='vs-tools';
 const reports=weekNav.element.querySelector('.score-player-reports');
 const closeTools=vsPopover(more,tools,{end:true});
 function layoutScores(active){
  panel.classList.toggle('vs-workspace',active);
  closeTools();
  if(active){
   if(!toolbar.isConnected){
    title.before(toolbar);
    toolbar.append(title,tabs,weekNav.element,search,more,tools);
    tools.append(reports,upload,buttons.uploads);
   }
   searchInput.placeholder='Search';
   searchInput.title='Name, alias, previous name or player ID';
  }else if(toolbar.isConnected){
   toolbar.before(title,tabs,weekNav.element);
   reportPanel.after(search);
   weekNav.element.append(reports);
   buttons.history.before(buttons.uploads);
   title.append(upload);
   searchInput.removeAttribute('title');
   toolbar.remove();
  }
 }
 function configure(on){enabled=on;upload.hidden=!on;weekNav.element.hidden=!on;reportPanel.hidden=true;searchLabel.textContent=on?'Search Players':originalSearchLabel;searchInput.placeholder=on?'Name, alias, previous name or player ID':originalPlaceholder;const next=getContext().metric;if(!on||next!==metric)under.reset();if(next!==metric){metric=next;tab='scores';historyTicket++;}panel.classList.toggle('score-workspace',on);panel.classList.toggle('donations-workspace',on&&metric==='donations');layoutScores(on);tabs.hidden=!on;review.hidden=history.hidden=true;search.hidden=false;count.hidden=false;results.hidden=false;if(on)select(tab);}
 async function select(next){if(!enabled)return;tab=next;
  reports.hidden=tab!=='scores';
  more.setAttribute('aria-pressed',String(tab==='uploads'));for(const [key,b] of Object.entries(buttons))b.setAttribute('aria-pressed',String(key===tab));search.hidden=count.hidden=results.hidden=weekNav.element.hidden=tab!=='scores';if(tab==='under')under.show();else under.hide();
  reportPanel.hidden=true;pager.hidden=true;review.hidden=tab!=='uploads';history.hidden=tab!=='history';if(tab==='uploads'){const active=getContext().active;$('workspace').hidden=!active||!scoreBatchMatches(active,metric);document.querySelector('.r4-layout').classList.toggle('r4-show-queue',!active||!scoreBatchMatches(active,metric));await load();}if(tab==='history')await loadHistory();}
 async function loadHistory(){const ticket=++historyTicket;history.replaceChildren(el('p','Loading completed reviews…'));try{const rows=(await call({action:'review-list',scope:'history'})).filter(r=>scoreBatchMatches(r,metric));if(ticket!==historyTicket)return;history.replaceChildren(el('h3','Review History'));if(!rows.length)history.append(el('p','No completed reviews yet.'));for(const r of rows){const card=el('details'),summary=el('summary');summary.append(el('strong',r.gameDate+' · '+scoreBatchLabel(r)),el('span',r.state));card.append(summary,el('p',r.fileCount+' screenshots · '+(r.reviewNote||'No review note')));if(r.state==='approved')card.append(el('p',r.archiveState==='verified'?'✓ Filed in Google Drive':r.archiveState==='retry'?'Drive filing needs attention. Your screenshots are safely stored.':r.archiveState==='processing'?'Filing screenshots in Google Drive…':'Queued for Google Drive filing'));const page=el('select');page.setAttribute('aria-label','Screenshot page');for(let n=1;n<=r.fileCount;n++){const o=el('option','Screenshot '+n);o.value=n;page.append(o);}const view=el('button','View Screenshot');view.type='button';view.onclick=async()=>{view.disabled=true;try{const {url}=await call({action:'evidence',batchId:r.id,sequence:Number(page.value)});const a=el('a','Open Original Screenshot ↗');a.href=url;a.target='_blank';a.rel='noopener';card.querySelector('a')?.remove();card.append(a);}catch(e){card.append(el('p',e.message));}finally{view.disabled=false;}};if(r.fileCount)card.append(page,view);history.append(card);}}catch(e){if(ticket===historyTicket)history.replaceChildren(el('p','History unavailable. '+e.message));}}
 return {tools,configure,select,
  weekFailed:()=>under.update({failed:true}),
  updateWeek(week,players,context={}){
   weekNav.update(week);reportPlayers=players;reportPanel.hidden=true;
   under.update({metric,week,players,members:players,...context});
  }
 };
}


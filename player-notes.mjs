import {flagControl,revealAlert} from './profile-alerts.mjs?v=1';
// Notes and flags arrive with the authorized profile. Keep draft text in the form only.
const categories=['General','Attendance','Performance','Recognition','Conduct','Roster change'];
// Keep the established API values while naming the action in the UI.
const states=['Resolved','Open','In progress'];
const stateLabels={Resolved:'Closed',Open:'Follow-up','In progress':'In progress'};
const prompts=[
 'What happened? What should the next leader know?',
 'Dates affected, availability and agreed return date…',
 'Observed results, agreed targets and support offered…',
 'Contribution or achievement to recognize…',
 'What happened, discussion and agreed follow-up…',
 'Change, effective date and handover details…'
];
const localDay=()=>new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
const dayLabel=value=>new Date(value+'T00:00:00Z').toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
const stamp=value=>new Date(value).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});
const overdue=(r,today)=>r.status!=='Resolved'&&r.follow_up&&r.follow_up<today;
const recent=(a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at);
export function noteGroups(records,{today=localDay(),query='',status='',category=''}={}){
 const active=[],resolved=[],term=query.trim().toLocaleLowerCase();
 for(const r of records){
  if(category&&category!==r.category)continue;
  if(status&&(status==='Overdue'?!overdue(r,today):status!==r.status))continue;
  if(term&&![r.title,r.details,r.author_name,r.category,r.event_date,r.follow_up].join(' ').toLocaleLowerCase().includes(term))continue;
  (r.status==='Resolved'?resolved:active).push(r);
 }
 // Dates are calendar days, never timestamps. Undated items stay visible.
 active.sort((a,b)=>(a.follow_up||'9999').localeCompare(b.follow_up||'9999')||recent(a,b));
 resolved.sort(recent);
 return {active,resolved};
}

function node(tag,cls,text){
 const e=document.createElement(tag);
 if(cls)e.className=cls;
 if(text!=null)e.textContent=text;
 return e;
}
function raw(tag,cls,text){
 const e=node(tag,cls,text);e.translate=false;e.dir='auto';return e;
}
function icon(name){
 const paths={
  add:'M12 5v14M5 12h14',search:'M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-2 6 6 6',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l3 2',
  done:'m5 12 4 4L19 6',note:'M5 3h14v14l-4 4H5ZM9 8h6m-6 4h4m2 9v-4h4',
  calendar:'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16',
  arrow:'m6 9 6 6 6-6',alert:'M12 7v6m0 4v.1M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z'
 };
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
 const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',paths[name]);
 svg.append(path);return svg;
}
function button(label,cls){
 const b=node('button',cls,label);b.type='button';return b;
}
function select(label,options,first){
 const s=node('select');s.setAttribute('aria-label',label);
 if(first)s.append(new Option(first,''));
 for(const name of options)s.append(new Option(stateLabels[name]||name,name));
 return s;
}
function field(label,control){
 const wrap=node('label');wrap.append(node('span','',label),control);return wrap;
}
function feedback(){
 const p=node('div','pn-feedback');p.setAttribute('role','status');return p;
}
function message(host,text,error=false){
 host.dataset.error=String(error);host.textContent=text;
}
export function mountPlayerNotes(root,{heading,profile,full,call,canLeaveRecord,alerts,alertId}){
 const author=full.viewerName||'Leadership';
 const head=node('div','pn-head'),add=button('Add note','pn-primary');
 add.prepend(icon('add'));add.setAttribute('aria-controls','pn-editor');
 head.append(heading,add);
 const editor=node('div','pn-editor'),clip=node('div'),form=node('form','pn-form');
 editor.id='pn-editor';clip.append(form);editor.append(clip);
 const intro=node('div','pn-intro'),by=node('span');
 by.append(node('span','','Adding as'),raw('b','',author));
 intro.append(node('h3','','New note'),by);
 const title=node('input'),details=node('textarea'),eventDay=node('input'),due=node('input');
 title.type='text';title.maxLength=160;title.required=true;title.placeholder='Short summary';
 details.maxLength=8000;details.required=true;details.rows=4;
 eventDay.type=due.type='date';eventDay.required=true;
 const category=select('Category',categories),fields=node('div','pn-fields');
 category.onchange=()=>{details.placeholder=prompts[categories.indexOf(category.value)];};
 const initialStatus=select('Status',states),hint=node('div','pn-hint');
 hint.setAttribute('role','status');
 let autoFlag=false;
 function describeStatus(){
  hint.textContent=initialStatus.value==='Resolved'?'Goes straight to history. Add a date to schedule a follow-up.':
   initialStatus.value==='In progress'?'Listed under Needs attention until you close it.':
   due.value?'Follow-up due '+dayLabel(due.value)+'.':'Follow-up without a deadline.';
 }
 initialStatus.onchange=()=>{
  autoFlag=false;
  if(initialStatus.value==='Resolved')due.value='';
  describeStatus();
 };
 due.oninput=()=>{
  if(due.value&&initialStatus.value==='Resolved'){initialStatus.value='Open';autoFlag=true;}
  if(!due.value&&autoFlag){initialStatus.value='Resolved';autoFlag=false;}
  describeStatus();
 };
 fields.append(field('Category',category),field('Event date',eventDay),field('Status',initialStatus),field('Follow-up date (optional)',due));
 const flag=node('input'),flagLabel=node('label','alert-compose');
 flag.type='checkbox';flagLabel.append(flag,node('span','','Flag on profile'));
 flagLabel.title='Show this entry in the profile banner';
 const actions=node('div','pn-actions'),cancel=button('Cancel','pn-quiet'),save=button('Save note','pn-primary');
 save.type='submit';
 const state=node('span','record-edit-status'),problem=feedback();
 actions.append(state,cancel,save);
 form.append(intro,field('Title',title),field('Notes',details),fields,hint);
 if(full.bannerFlagsEnabled)form.append(flagLabel);
 form.append(problem,actions);

 const tools=node('div','pn-tools'),finder=node('div','pn-search'),search=node('input');
 search.type='search';search.placeholder='Search notes, titles or authors';search.setAttribute('aria-label',search.placeholder);
 finder.append(icon('search'),search);
 const scope=select('Filter by status',[...states,'Overdue'],'All statuses');
 const topic=select('Filter by category',categories,'All categories');
 tools.append(finder,scope,topic);
 const notice=feedback(),history=node('div','pn-history');
 root.replaceChildren(head,editor,notice,tools,history);
 let saving=false,expanded=new Set();
 function toggle(open,focus=true){
  editor.inert=!open;editor.dataset.open=String(open);add.hidden=open;
  add.setAttribute('aria-expanded',String(open));
  if(open){
   form.reset();category.onchange();eventDay.value=localDay();initialStatus.onchange();
   state.textContent='';message(problem,'');message(notice,'');
   for(const input of [title,details])input.setCustomValidity('');
   if(focus)title.focus({preventScroll:true});
  }else{
   delete form.dataset.recordDirty;
   if(focus)add.focus({preventScroll:true});
  }
 }
 add.onclick=()=>toggle(true);
 cancel.onclick=()=>{if(canLeaveRecord(root,()=>toggle(false)))toggle(false);};
 for(const input of [title,details])input.oninput=()=>input.setCustomValidity('');
 function clearFilters(){
  search.value=scope.value=topic.value='';
 }
 function showGroup(label,records,done,today,highlight){
  if(!records.length)return;
  const group=node('section','pn-group'),h=node('h3','pn-group-title',label);
  h.append(node('span','pn-count',records.length));
  group.append(h);
  if(!done){
   const count=records.filter(r=>overdue(r,today)).length;
   if(count)h.append(node('span','pn-late-count',count+' overdue'));
  }
  const list=node('ol','pn-list');group.append(list);history.append(group);
  for(const r of records){
   const late=overdue(r,today),now=!done&&r.follow_up===today;
   const tone=done?'done':late?'late':now?'today':r.status==='In progress'?'working':'open';
   const row=node('li','pn-row'),marker=node('span','pn-marker'),card=node('article','pn-card');
   row.dataset.tone=tone;row.dataset.id=r.id;
   marker.append(icon(done?'done':late?'alert':r.follow_up?'clock':'note'));
   row.append(marker,card);list.append(row);
   const line=node('div','pn-line'),summary=node('div','pn-summary');
   const label=raw('h4','',r.title);
   const meta=node('div','pn-meta');
   meta.append(node('span','pn-category',r.category),raw('span','',r.author_name));
   const time=node('time','',dayLabel(r.event_date));time.dateTime=r.event_date;time.title='Event date';
   meta.append(time);
   summary.append(label,meta);
   const status=select('Status',states);status.value=r.status;
   status.className='pn-status';status.setAttribute('aria-label','Status for '+r.title);
   status.disabled=saving;
   line.append(summary,status);card.append(line);
   const copy=raw('p','pn-copy',r.details);
   card.append(copy);
   const extra=node('div','pn-extra'),inside=node('div'),audit=node('div','pn-audit');
   audit.append(node('span','','Added '+stamp(r.created_at)));
   if(r.revision>1&&r.updated_at)audit.append(raw('span','','Updated '+stamp(r.updated_at)+(r.updated_by?' · '+r.updated_by:'')));
   inside.append(audit);extra.append(inside);
   const foot=node('div','pn-foot');
   if(r.follow_up){
    const date=node('span','pn-due');
    date.append(icon('calendar'),node('span','',now?'Due today':(late?'Overdue · ':'Follow-up · ')+dayLabel(r.follow_up)));
    foot.append(date);
   }
   const more=button('','pn-more');
   more.setAttribute('aria-controls','pn-info-'+r.id);extra.id='pn-info-'+r.id;
   const long=r.details.length>260||r.details.split('\n').length>3;
   const paint=()=>{
    const open=expanded.has(r.id);
    row.dataset.expanded=String(open);extra.inert=!open;
    more.setAttribute('aria-expanded',String(open));
    more.replaceChildren(node('span','',open?'Show less':long?'Read full note':'Details'),icon('arrow'));
    copy.textContent=!open&&long?r.details.split('\n').slice(0,3).join('\n').slice(0,255).trimEnd()+'…':r.details;
   };
   more.onclick=()=>{
    const animate=long&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
    const from=animate?copy.offsetHeight:0;
    expanded.has(r.id)?expanded.delete(r.id):expanded.add(r.id);paint();
    if(animate)copy.animate([{height:from+'px'},{height:copy.scrollHeight+'px'}],{duration:220,easing:'ease-out'});
   };
   paint();
   if(full.bannerFlagsEnabled)foot.append(flagControl({entry:r,source:'note',playerKey:profile.key,call,changed:alerts.paint,busy}));
   const link=button('Copy link','pn-more pn-copy-link');
   link.title='Sign-in and permission to view this note are required.';
   link.onclick=async()=>{
    const url=new URL('./alliance-hub.html',location.href);
    url.searchParams.set('note',r.id);url.hash='records';
    try{
     await navigator.clipboard.writeText(url.href);
     link.textContent='Copied';setTimeout(()=>link.textContent='Copy link',2200);
    }catch{window.prompt(trCopy(),url.href);}
   };
   function trCopy(){return window.NovaHubI18n?.t('Copy link')||'Copy link';}
   foot.append(link,more);
   const error=feedback();card.append(foot,extra,error);
   status.onchange=()=>write({hrOperation:'status',entryId:r.id,revision:r.revision,status:status.value},error,status);
   if(r.id===highlight)row.classList.add('pn-changed');
  }
 }
 function render(highlight){
  const all=full.hr||[],today=localDay();
  const {active,resolved}=noteGroups(all,{today,query:search.value,status:scope.value,category:topic.value});
  tools.hidden=!all.length;
  history.replaceChildren();
  showGroup('Needs attention',active,false,today,highlight);
  showGroup('Note history',resolved,true,today,highlight);
  if(!active.length&&!resolved.length){
   const empty=node('div','pn-empty');
   empty.append(icon(all.length?'search':'note'),node('h3','',all.length?'No matching notes':'No notes yet'));
   if(all.length){
    const reset=button('Clear filters','pn-quiet');
    reset.onclick=()=>{clearFilters();render();search.focus();};empty.append(reset);
   }else empty.append(node('span','','Add a note to start this player’s history.'));
   history.append(empty);
  }
 }
 search.oninput=scope.onchange=topic.onchange=()=>{message(notice,'');render();};
 function busy(value){
  saving=value;
  if(value)form.dataset.recordSaving='true';else delete form.dataset.recordSaving;
  for(const control of root.querySelectorAll('input,textarea,select,button:not([data-hub-select-button])'))control.disabled=value;
 }
 async function write(request,error,control){
  if(saving)return;
  const creating=request.hrOperation==='create';
  busy(true);message(notice,'');message(error,'Saving…');
  try{
   const result=await call({action:'profile',playerKey:profile.key,...request});
   if(result?.error)throw Error(result.error);
   if(!Array.isArray(result?.hr))throw Error('Save could not be confirmed. Reopen the profile to check.');
   const previous=full.hr||[];
   full.hr=result.hr;
   alerts?.paint();
   const known=creating?new Set(previous.map(r=>r.id)):null;
   const id=creating?full.hr.find(r=>!known.has(r.id))?.id:request.entryId;
   message(error,'');
   if(creating){clearFilters();toggle(false,false);}
   render(id);
   const changed=[...history.querySelectorAll('.pn-row')].find(row=>row.dataset.id===String(id));
   message(notice,creating?'Note saved.':'Status updated.');
   busy(false);
   if(creating||!changed)add.focus({preventScroll:true});
   else changed.querySelector('select').focus({preventScroll:true});
   changed?.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  }catch(e){
   if(control)control.value=full.hr.find(r=>r.id===request.entryId)?.status||'Open';
   message(error,e.message||'Unable to save. Please try again.',true);
   busy(false);
  }
 }
 form.onsubmit=event=>{
  event.preventDefault();
  for(const input of [title,details]){
   if(!input.value.trim()){input.setCustomValidity('Enter text before saving.');input.reportValidity();return;}
  }
  void write({hrOperation:'create',authorName:author,category:category.value,title:title.value.trim(),
   details:details.value.trim(),eventDate:eventDay.value,status:initialStatus.value,followUp:due.value,
   ...(full.bannerFlagsEnabled&&flag.checked?{flagOnProfile:true}:{})},problem);
 };
 const target=alertId&&(full.hr||[]).find(r=>String(r.id)===alertId);
 if(target)expanded.add(target.id);
 toggle(false,false);render();
 if(target)revealAlert([...history.querySelectorAll('.pn-row')].find(row=>row.dataset.id===alertId));
}

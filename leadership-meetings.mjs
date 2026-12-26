const tr=s=>window.NovaHubI18n?.t(s)||s;
const date=(value,opts)=>new Date(value).toLocaleString(document.documentElement.lang||undefined,opts);
function node(tag,text,props={}){
 const el=Object.assign(document.createElement(tag),props);
 if(text!=null)el.textContent=text;
 return el;
}

export function mountMeetings(root,{rpc,currentSession=()=>true}){
 root.innerHTML=`<div class="meeting-board">
 <div class="meeting-bar"><select class="meeting-history" aria-label="Meeting history"></select><button class="meeting-new" type="button">New meeting</button><button class="meeting-refresh" type="button">Refresh</button><span class="meeting-status" role="status"></span></div>
 <section class="meeting-editor" hidden><h2>New meeting</h2><form>
 <label>Meeting title<input name="title" required maxlength="160"></label><label>Date<input type="date" name="date" required></label>
 <fieldset class="meeting-topics"><legend>Meeting notes</legend></fieldset><button type="button" class="add-topic">Add topic</button>
 <fieldset class="meeting-items"><legend>Action items</legend></fieldset><button type="button" class="add-task">Add task</button>
 <p role="alert"></p><button type="submit">Save meeting</button> <button type="button" class="cancel">Cancel</button>
 </form></section>
 <header class="meeting-head" hidden><div><small></small><h2></h2><p></p><a href="#meeting-topics">Read notes</a></div><div class="meeting-progress"><strong></strong><progress aria-label="Completed assignments"></progress></div></header>
 <section class="meeting-grid" hidden>
 <aside class="meeting-notes" id="meeting-topics" tabindex="-1"><h3>Meeting notes</h3></aside>
 <div class="meeting-work"><div class="meeting-tools"><h3>Action items</h3><select class="meeting-owner" aria-label="Filter by owner"></select><select class="meeting-state" aria-label="Task status"><option value="">All tasks</option><option value="open">Open</option><option value="done">Finished</option></select></div>
 <div class="meeting-list"></div><div class="meeting-empty" hidden><p></p><button type="button">Reset filters</button></div></div>
 </section></div>`;
 const q=s=>root.querySelector(s),list=q('.meeting-list'),filter=q('.meeting-owner'),state=q('.meeting-state'),status=q('.meeting-status'),refresh=q('.meeting-refresh'),notes=q('.meeting-notes'),grid=q('.meeting-grid'),head=q('.meeting-head'),history=q('.meeting-history'),editor=q('.meeting-editor'),form=q('.meeting-editor form'),create=q('.meeting-new');
 const rows=new Map(),views=new Map();
 let stopped=false,epoch=0,reading=false,saving=false,updated='',timer,id='',pending='',creation,initialized=false,retry=false;
 const showRecord=visible=>{head.hidden=grid.hidden=!visible};
 function resetRecord(){
  rows.clear();list.replaceChildren();filter.replaceChildren();notes.replaceChildren(node('h3',tr('Meeting notes')));
  head.querySelectorAll('small,h2,p,strong').forEach(e=>e.textContent='');q('progress').value=0;
  state.value='';updated='';id='';showRecord(false);
 }
 function clear(){
  epoch++;reading=saving=false;clearTimeout(timer);resetRecord();views.clear();history.replaceChildren();
  editor.hidden=true;form.reset();q('.meeting-editor [role=alert]').textContent='';creation=null;initialized=false;
  editor.querySelectorAll('.meeting-fields').forEach(e=>e.remove());pending='';
  status.textContent=tr('Access unavailable. Sign in again.');lock(false);
 }
 function remember(){
  if(id)views.set(id,{owner:filter.value,state:state.value,topics:[...notes.querySelectorAll('details')].map(e=>e.open),
   tasks:new Map([...rows].map(([key,r])=>[key,{draft:r.draft.value,open:r.details.open}]))});
 }
 function applyFilter(){
  let shown=0;
  for(const row of rows.values()){
   row.card.hidden=!!(filter.value&&!row.item.owner.split(' & ').includes(filter.value)||state.value&&row.task.done!==(state.value==='done'));
   if(!row.card.hidden)shown++;
  }
  q('.meeting-empty').hidden=shown>0;
  q('.meeting-empty p').textContent=tr(rows.size?'No matching tasks':'No action items');
  q('.meeting-empty button').hidden=!rows.size;
  q('.meeting-tools h3').textContent=tr('Action items')+' ('+shown+')';
 }
 filter.onchange=state.onchange=applyFilter;
 q('.meeting-empty button').onclick=()=>{filter.value=state.value='';applyFilter();filter.focus()};
 q('.meeting-head a').onclick=e=>{e.preventDefault();notes.focus();notes.scrollIntoView({block:'start'})};
 function add(item){
  const card=node('article',null,{className:'meeting-task'}),label=node('label'),box=node('input',null,{type:'checkbox'});
  label.translate=false;label.append(box,node('span',item.title));
  const details=node('details'),summary=node('summary'),log=node('ol',null,{translate:false}),form=node('form');
  summary.setAttribute('aria-label',tr('Comments')+' · '+item.title);
  const draft=node('textarea',null,{rows:2,maxLength:1000,required:true,placeholder:tr('Leave a comment')});
  draft.setAttribute('aria-label',tr('Leave a comment')+' · '+item.title);
  const submit=node('button',tr('Add comment'),{type:'submit'});
  form.append(draft,submit);details.append(summary,log,form);
  const meta=node('small');meta.translate=false;meta.append(node('b',item.owner),node('span',item.due));
  card.append(label,meta,details);list.append(card);
  const row={item,details,card,box,summary,log,draft,submit};
  rows.set(item.id,row);
  const prior=views.get(id)?.tasks.get(item.id);
  if(prior){draft.value=prior.draft;details.open=prior.open}
  box.onchange=()=>{const next=box.checked;box.checked=row.task.done;save(row,next,null)};
  form.onsubmit=e=>{e.preventDefault();if(draft.value.trim())save(row,null,draft.value.trim())};
 }

 const when=value=>date(value+'T12:00:00',{dateStyle:'long'});
 function render({meeting,tasks,meeting_id='d26',meetings=[{id:meeting_id,...meeting}]}){
  const data=new Map(tasks.map(t=>[t.id,t]));
  if(!meeting?.items||meeting.items.some(i=>!Array.isArray(data.get(i.id)?.comments)))throw Error();
  if(id!==meeting_id){
   remember();resetRecord();id=meeting_id;
   const prior=views.get(id);
   q('header h2').textContent=meeting.title;q('header h2').translate=false;
   q('header small').textContent=when(meeting.date)+' · NvSP';
   meeting.notes.forEach(([title,body],i)=>{
    const part=node('details',null,{translate:false,open:prior?.topics[i]??i===0});
    part.append(node('summary',title),node('p',body));notes.append(part);
   });
   if(!meeting.notes.length)notes.append(node('p',tr('No notes recorded')));
   filter.add(new Option(tr('All owners'),''));
   const owners=new Set(meeting.items.flatMap(t=>t.owner.split(' & ')));
   for(const owner of [...owners].sort())filter.add(new Option(owner,owner));
   if(prior){filter.value=prior.owner;state.value=prior.state}
   meeting.items.forEach(add);
  }
  const titles=meetings.map(m=>[m.id,when(m.date)+' · '+m.title+(m.total?' · '+(m.total-m.done)+' '+tr('open'):'')]);
  if(titles.length!==history.options.length||titles.some(([key,label],i)=>history.options[i].value!==key||history.options[i].text!==label)){
   history.replaceChildren(...titles.map(([key,label])=>new Option(label,key)));
  }
  history.value=id;
  showRecord(editor.hidden);
  let done=0;
  for(const [id,row] of rows){
   const t=data.get(id);
   if(t.done)done++;
   if(row.task?.version===t.version)continue;
   row.task=t;row.box.checked=t.done;row.card.dataset.done=String(t.done);
   row.summary.textContent=tr('Comments')+' ('+t.comments.length+')';
   row.log.replaceChildren(...t.comments.map(c=>{
    const li=node('li');
    li.append(node('strong',c.author),node('time',date(c.created_at,{dateStyle:'medium',timeStyle:'short'}),{dateTime:c.created_at}),node('p',c.body));return li;
   }));
  }

  applyFilter();
  q('header p').textContent=(rows.size-done)+' '+tr('open')+' · '+tasks.reduce((n,t)=>n+t.comments.length,0)+' '+tr('comments');
  q('.meeting-progress').hidden=!rows.size;
  q('header strong').textContent=done+' / '+rows.size+' '+tr('finished');
  Object.assign(q('progress'),{max:rows.size||1,value:done});
  retry=false;refresh.textContent=tr('Refresh');updated=tr('Updated')+' '+date(Date.now(),{timeStyle:'short'});
  status.textContent=updated;
 }
 function lock(busy){
  refresh.disabled=busy||reading||!editor.hidden;history.disabled=busy||!editor.hidden;create.disabled=busy||!editor.hidden;
  for(const el of form.elements)el.disabled=busy;
  for(const r of rows.values())r.submit.disabled=r.box.disabled=busy;
 }
 function valid(key){
  if(stopped||key!==epoch)return false;
  if(!currentSession()){clear();return false}
  return true;
 }
 const denied=e=>[401,403].includes(e.status)||/unauthorized|forbidden|denied|sign in/i.test(e.message);
 function schedule(){
  clearTimeout(timer);
  if(!document.hidden&&!root.hidden&&id&&editor.hidden)timer=setTimeout(()=>read(true),60000);
 }

 async function read(quiet=false,message='',target=id){
  if(stopped||saving||!editor.hidden||!valid(epoch))return;
  if(reading&&pending===target)return;
  clearTimeout(timer);const key=++epoch;reading=true;pending=target;lock(false);
  if(target!==id)showRecord(false);else if(id)showRecord(true);
  if(!quiet)status.textContent=tr('Loading…');
  try{
   const result=await rpc('leadership_meeting_read',target?{p_meeting:target}:{});
   if(!valid(key))return;
   if(target&&result.meeting_id&&target!==result.meeting_id)throw Error();
   render(result);if(message)status.textContent=tr(message);
  }catch(e){
   if(!valid(key))return;
   if(denied(e))return clear();
   history.value=id;showRecord(!!id);
   status.textContent=[message,updated,tr('Could not refresh. Try again.')].filter(Boolean).join(' ');
   retry=true;refresh.textContent=tr('Retry');
  }finally{if(valid(key)){reading=false;lock(false);schedule()}}
 }
 history.onchange=()=>read(false,'',history.value);
 async function save(row,done,comment){
  if(stopped||saving||!valid(epoch))return;
  clearTimeout(timer);const key=++epoch;reading=false;saving=true;lock(true);status.textContent=tr('Saving…');
  try{
   const result=await rpc('leadership_meeting_write',{p_meeting:id,p_id:row.item.id,p_version:row.task.version,p_done:done,p_comment:comment,p_request:crypto.randomUUID()});
   if(!valid(key))return;
   if(result.meeting_id&&result.meeting_id!==id)throw Error();
   render(result);if(row.card.hidden)state.focus();
   if(comment&&row.draft.value.trim()===comment)row.draft.value='';
   status.textContent=tr('Saved for everyone')+' · '+updated;
  }catch(e){
   if(!valid(key))return;
   if(denied(e))return clear();
   saving=false;lock(false);
   return read(false,'Save not confirmed. Check the latest changes before trying again.');
  }finally{if(valid(key)){saving=false;lock(false);schedule()}}
 }

 function fields(task,focus=true){
  const group=q(task?'.meeting-items':'.meeting-topics');
  if(group.querySelectorAll('.meeting-fields').length>=(task?80:32))return;
  const line=node('div',null,{className:'meeting-fields'});
  const labels=task?['Task','Owner','Due']:['Topic','Notes'];
  labels.forEach((name,i)=>{
   const input=node(name==='Notes'?'textarea':'input',null,{placeholder:tr(name),maxLength:(task?[500,120,120]:[160,8000])[i]});
   input.setAttribute('aria-label',tr(name));line.append(input);
  });
  const remove=node('button',tr('Remove'),{type:'button'});
  remove.onclick=()=>{line.remove();q(task?'.add-task':'.add-topic').focus()};
  line.append(remove);group.append(line);if(focus)line.firstChild.focus();
 }
 q('.add-task').onclick=()=>fields(true);
 q('.add-topic').onclick=()=>fields(false);
 create.onclick=()=>{
  if(!valid(epoch)||saving)return;
  epoch++;reading=false;clearTimeout(timer);showRecord(false);history.value=id;
  editor.hidden=false;lock(false);
  if(!initialized){
   initialized=true;
   const now=new Date();form.elements.date.value=new Date(now-now.getTimezoneOffset()*60000).toISOString().slice(0,10);
   fields(false,false);fields(true,false);
  }
  form.elements.title.focus();
 };
 q('.cancel').onclick=()=>{
  editor.hidden=true;showRecord(!!id);lock(false);create.focus();read(!!id);
 };
 form.onsubmit=async e=>{
  e.preventDefault();
  if(saving||!valid(epoch))return;
  const values=selector=>[...form.querySelectorAll(selector+' .meeting-fields')].map(line=>[...line.querySelectorAll('input,textarea')].map(el=>el.value.trim())).filter(row=>row.some(Boolean));
  const topics=values('.meeting-topics'),tasks=values('.meeting-items'),alert=q('.meeting-editor [role=alert]');
  const title=form.elements.title.value.trim();
  if(!title||(!topics.length&&!tasks.length)||topics.some(t=>!t[1])||tasks.some(t=>!t[0])){
   alert.textContent=tr('Enter a meeting title and at least one note or task. Complete or remove partial rows.');return;
  }
  const draft={title,date:form.elements.date.value,notes:topics.map(([topic,body])=>[topic||tr('Notes'),body]),
   items:tasks.map(([title,owner,due])=>({title,owner:owner||tr('Unassigned'),due:due||tr('No deadline')}))};
  const encoded=JSON.stringify(draft);
  if(new Blob([encoded]).size>480000){alert.textContent=tr('Shorten the notes before saving.');return}
  if(creation?.encoded!==encoded)creation={encoded,uuid:crypto.randomUUID()};
  clearTimeout(timer);const key=++epoch;saving=true;lock(true);alert.textContent=tr('Saving…');
  try{
   const result=await rpc('leadership_meeting_write',{p_create:draft,p_request:creation.uuid});
   if(!valid(key))return;
   if(!result.meeting_id||!result.meeting)throw Error();
   render(result);editor.hidden=true;showRecord(true);creation=null;initialized=false;form.reset();
   editor.querySelectorAll('.meeting-fields').forEach(e=>e.remove());alert.textContent='';
   status.textContent=tr('Saved for everyone')+' · '+updated;
   head.tabIndex=-1;head.focus();
  }catch(e){
   if(!valid(key))return;
   if(denied(e))return clear();
   alert.textContent=tr('Save not confirmed. Your draft is still here. Retry without changing it to avoid a duplicate.');
  }finally{if(valid(key)){saving=false;lock(false);schedule()}}
 };
 refresh.onclick=()=>read(false,'',retry?pending:id);
 function checkSession(){if(!currentSession())clear()}
 function resume(){
  clearTimeout(timer);
  if(!currentSession())return clear();
  if(!document.hidden&&!root.hidden)read(!!id,'',reading?pending:id);
 }
 const observer=new MutationObserver(resume);observer.observe(root,{attributes:true,attributeFilter:['hidden']});
 document.addEventListener('visibilitychange',resume);window.addEventListener('storage',checkSession);
 window.addEventListener('pagehide',clear);window.addEventListener('pageshow',resume);
 resume();
 return ()=>{stopped=true;observer.disconnect();clearTimeout(timer);document.removeEventListener('visibilitychange',resume);window.removeEventListener('storage',checkSession);window.removeEventListener('pagehide',clear);window.removeEventListener('pageshow',resume);root.replaceChildren()};
}


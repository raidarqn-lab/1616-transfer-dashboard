const tr=s=>window.NovaHubI18n?.t(s)||s;
const date=(value,opts)=>new Date(value).toLocaleString(document.documentElement.lang||undefined,opts);
function node(tag,text,props={}){
 const el=Object.assign(document.createElement(tag),props);
 if(text!=null)el.textContent=text;
 return el;
}

export function mountMeetings(root,{rpc,currentSession=()=>true}){
 root.innerHTML=`<div class="meeting-board">
 <header class="meeting-head"><div><small>Meeting notes</small><h2></h2><p></p></div><button type="button">Refresh</button></header>
 <p class="meeting-status" role="status"></p>
 <details class="meeting-notes" hidden><summary>Meeting notes</summary><div></div></details>
 <div class="meeting-tools" hidden><h3></h3><progress aria-label="Completed assignments"></progress><select aria-label="Filter by owner"></select></div>
 <div class="meeting-list"></div></div>`;
 const q=s=>root.querySelector(s), list=q('.meeting-list'), filter=q('select'),status=q('.meeting-status'),refresh=q('button'),notes=q('.meeting-notes'),tools=q('.meeting-tools');
 const rows=new Map();
 let stopped=false,epoch=0,reading=false,saving=false,updated='',timer;
 function clear(){
  epoch++;reading=false;saving=false;clearTimeout(timer);rows.clear();q("progress").value=0;list.replaceChildren();filter.replaceChildren();
  notes.open=false;notes.hidden=tools.hidden=true;q('.meeting-notes div').replaceChildren();
  q('h2').textContent=q('header p').textContent=q('h3').textContent=updated='';
  status.textContent=tr('Access unavailable. Sign in again.');refresh.disabled=false;
 }
 function applyFilter(){
  for(const row of rows.values())row.card.hidden=!!filter.value&&!row.item.owner.split(' & ').includes(filter.value);
 }
 filter.onchange=applyFilter;
 function add(item){
  const card=node('article',null,{className:'meeting-task'}),label=node('label'),box=node('input',null,{type:'checkbox'});
  label.append(box,node('span',item.title));
  const details=node('details'),summary=node('summary'),log=node('ol'),form=node('form');
  const draft=node('textarea',null,{rows:2,maxLength:1000,required:true,placeholder:tr('Leave a comment')});
  draft.setAttribute('aria-label',tr('Leave a comment')+' · '+item.title);
  const submit=node('button',tr('Add comment'),{type:'submit'});
  form.append(draft,submit);details.append(summary,log,form);
  card.append(label,node('small',item.owner+' · '+item.due),details);list.append(card);
  const row={item,card,box,summary,log,draft,submit};
  rows.set(item.id,row);
  box.onchange=()=>{const next=box.checked;box.checked=row.task.done;save(row,next,null)};
  form.onsubmit=e=>{e.preventDefault();if(draft.value.trim())save(row,null,draft.value.trim())};
 }
 function render({meeting,tasks}){
  const data=new Map(tasks.map(t=>[t.id,t]));
  if(!meeting?.items?.length||meeting.items.some(i=>!Array.isArray(data.get(i.id)?.comments)))throw Error();
  if(!rows.size){
   q('h2').textContent=meeting.title;
   q('header p').textContent=date(meeting.date+'T12:00:00',{dateStyle:'long'})+' · NvSP';
   for(const [title,body] of meeting.notes)q('.meeting-notes div').append(node('h3',title),node('p',body));
   filter.add(new Option(tr('All owners'),''));
   const owners=new Set(meeting.items.flatMap(t=>t.owner.split(' & ')));
   for(const owner of [...owners].sort())filter.add(new Option(owner,owner));
   meeting.items.forEach(add);tools.hidden=notes.hidden=false;
  }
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
  q('h3').textContent=tr('Finished')+' '+done+' / '+rows.size;
  Object.assign(q('progress'),{max:rows.size,value:done});
  refresh.textContent=tr('Refresh');updated=tr('Updated')+' '+date(Date.now(),{timeStyle:'short'});
  status.textContent=updated;
 }
 function lock(busy){
  refresh.disabled=busy||reading;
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
  if(!document.hidden&&!root.hidden&&rows.size)timer=setTimeout(()=>read(true),60000);
 }
 async function read(quiet=false,message=''){
  if(stopped||saving||reading||!valid(epoch))return;
  const key=++epoch;reading=true;lock(false);
  if(!quiet)status.textContent=tr('Loading…');
  try{
   const result=await rpc('leadership_meeting_read',{});
   if(!valid(key))return;
   render(result);if(message)status.textContent=tr(message);
  }catch(e){
   if(!valid(key))return;
   if(denied(e))return clear();
   status.textContent=[message,updated,tr('Could not refresh. Try again.')].filter(Boolean).join(' ');
   refresh.textContent=tr('Retry');
  }finally{if(valid(key)){reading=false;lock(false);schedule()}}
 }
 async function save(row,done,comment){
  if(stopped||saving||!valid(epoch))return;
  const key=++epoch;reading=false;saving=true;lock(true);status.textContent=tr('Saving…');
  try{
   const result=await rpc('leadership_meeting_write',{p_id:row.item.id,p_version:row.task.version,p_done:done,p_comment:comment,p_request:crypto.randomUUID()});
   if(!valid(key))return;
   render(result);
   if(comment&&row.draft.value.trim()===comment)row.draft.value='';
   status.textContent=tr('Saved for everyone')+' · '+updated;
  }catch(e){
   if(!valid(key))return;
   if(denied(e))return clear();
   saving=false;lock(false);
   return read(false,'Save not confirmed. Check the latest changes before trying again.');
  }finally{if(valid(key)){saving=false;lock(false);schedule()}}
 }
 refresh.onclick=()=>read();
 function resume(){
  clearTimeout(timer);
  if(!currentSession())return clear();
  if(!document.hidden&&!root.hidden)read(!!rows.size);
 }
 const observer=new MutationObserver(resume);observer.observe(root,{attributes:true,attributeFilter:['hidden']});
 document.addEventListener('visibilitychange',resume);window.addEventListener('storage',resume);
 window.addEventListener('pagehide',clear);window.addEventListener('pageshow',resume);
 resume();
 return ()=>{stopped=true;observer.disconnect();clearTimeout(timer);document.removeEventListener('visibilitychange',resume);window.removeEventListener('storage',resume);window.removeEventListener('pagehide',clear);window.removeEventListener('pageshow',resume);root.replaceChildren()};
}

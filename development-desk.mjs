const areas={transfer:'Transfer Application',passport:'Player Passport',hub:'Alliance Hub',frontier:'Frontier Desk',art:'Season 5 Artwork',other:'Other'};
const states={review:'Under review',planned:'Planned',progress:'In progress',resolved:'Resolved'};
const node=(tag,text,cls)=>{
 const el=document.createElement(tag);
 if(cls)el.className=cls;
 if(text!=null)el.textContent=text;
 return el;
};
function literal(tag,text){
 const el=node(tag,text);el.translate=false;el.dir='auto';return el;
}
function button(text,run,cls){
 const b=node('button',text,cls);b.type='button';b.onclick=run;return b;
}
function field(name,control){
 const wrap=node('label');wrap.append(node('span',name),control);return wrap;
}
function select(choices,value){
 const s=node('select');
 for(const [id,name] of Object.entries(choices))s.add(new Option(name,id));
 s.value=value;return s;
}
function area(value,limit){
 const input=node('textarea');input.maxLength=limit;input.rows=3;input.value=value;input.dir='auto';input.translate=false;return input;
}
export function createDesk(root,call){
 let generation=0,page=0,selected=null,data,dirty=false,writing=false;
 root.classList.add('feedback-desk');
 const controls=node('fieldset'),msg=node('p',null,'fd-message'),body=node('div'),access=node('details');
 const top=node('div',null,'fd-row'),title=node('h1','Development Desk');
 const filter=select({'':'All areas',...areas},''),state=select({'':'All statuses',...states},'');
 const filters=node('div',null,'fd-row'),detail=node('div',null,'fd-detail'),queue=node('div',null,'fd-queue');
 const workspace=node('div',null,'fd-workspace');
 const next=button('Next',()=>move(1)),prev=button('Previous',()=>move(-1)),count=literal('span','');
 const pages=node('div',null,'fd-row');
 pages.append(prev,count,next);
 msg.setAttribute('role','status');
 top.append(title,button('Refresh',()=>{if(canLeave())load()}));
 filters.append(field('Area',filter),field('Status',state));
 workspace.append(queue,detail);
 body.append(filters,workspace,pages);
 controls.append(top,msg,access,body);
 root.append(controls);
 const request=(operation,args={},write=false)=>call({action:write?'hub-content-save':'hub-content-list',kind:'development-desk',operation,...args});
 const canLeave=()=>!dirty||confirm('Discard unsaved changes?');
 const say=text=>{msg.textContent=text};
 let priorArea='',priorStatus='';
 filter.onchange=state.onchange=()=>{
  if(!canLeave()){filter.value=priorArea;state.value=priorStatus;return}
  priorArea=filter.value;priorStatus=state.value;page=0;selected=null;load();
 };
 function move(n){if(canLeave()){page+=n;selected=null;load()}}
 function clear(){
  data=null;dirty=false;writing=false;detail.replaceChildren();queue.replaceChildren();access.replaceChildren();
  access.hidden=true;body.hidden=true;controls.disabled=false;
 }
 function close(){generation++;clear();say('')}
 window.addEventListener('pagehide',close);
 window.addEventListener('pageshow',event=>{if(event.persisted&&!root.hidden)load()});
 async function load(notice=''){
  const ticket=++generation;
  clear();controls.disabled=true;say('Loading…');
  try{
   const result=await request('list',{area:filter.value,status:state.value,page});
   if(ticket!==generation)return;
   if(result?.allowed!==true&&result?.manager!==true){say('Access denied');return}
   data=result;
   if(data.manager===true)manage();
   if(!data.allowed){say('Reviewer access required');return}
   if(!Array.isArray(data.reports)||!Array.isArray(data.reviewers))throw Error();
   if(!data.reports.length&&page>0){page=0;return load(notice)}
   body.hidden=false;
   selected=data.reports.find(r=>r.id===selected)?.id??data.reports[0]?.id;
   pages.hidden=data.total<=25;prev.disabled=page===0;next.disabled=25*(page+1)>=data.total;
   count.textContent=(page+1)+' / '+Math.ceil(data.total/25);
   showQueue();say(notice);
  }catch{if(ticket===generation){clear();say('Could not load reports. Try again.')}}
  finally{if(ticket===generation)controls.disabled=false}
 }
 async function write(operation,args){
  if(writing)return;
  const ticket=generation;
  writing=true;controls.disabled=true;say('Saving…');
  try{
   const result=await request(operation,args,true);
   if(ticket!==generation)return;
   if(result?.allowed===false){clear();say('Access denied');return}
   if(result?.conflict){say('This record changed. Refresh before saving.');return}
   if(result?.invalid){say('Check the fields and reviewer account.');return}
   if(result?.saved!==true)throw Error();
   await load('Saved');
  }catch{if(ticket===generation)say('Save unconfirmed. Refresh to check.')}
  finally{
   if(ticket===generation){controls.disabled=false;writing=false}
   if(msg.textContent)msg.scrollIntoView({block:'nearest'});
  }
 }
 function manage(){
  access.hidden=false;access.append(node('summary','Reviewer access'));
  for(const user of data.grants){
   const line=node('div',null,'fd-row');line.append(literal('strong',user.name+' · '+user.id.slice(0,8)));
   if(!user.active)line.append(node('span','Inactive'));
   line.append(button('Revoke',()=>{
    if(canLeave()&&confirm('Revoke reviewer access? · '+user.name+' · '+user.id.slice(0,8)))write('revoke',{account:user.id});
   }));access.append(line);
  }
  const row=node('div',null,'fd-row'),input=select({'':'—'},'');
  input.required=true;
  for(const u of data.candidates){
   const option=new Option(u.name+' · '+u.role+' · '+u.id.slice(0,8),u.id);
   option.translate=false;input.add(option);
  }
  row.append(field('Hub username',input),button('Grant access',()=>{
   if(input.reportValidity()&&canLeave()&&confirm('Grant reviewer access? · '+input.selectedOptions[0].text))write('grant',{account:input.value});
  }));access.append(row);
 }
 function showQueue(){
  queue.replaceChildren();detail.replaceChildren();dirty=false;
  if(!data.reports.length){queue.append(node('p','No reports found'));return}
  for(const report of data.reports){
   const entry=button('',()=>{
    if(selected!==report.id&&canLeave()){selected=report.id;showQueue();say('')}
    if(selected===report.id&&matchMedia('(max-width:760px)').matches)detail.scrollIntoView({block:'start'});
   },'fd-entry');
   entry.setAttribute('aria-pressed',String(report.id===selected));
   const meta=node('div',null,'fd-row');
   meta.append(literal('b',report.reference),node('span',states[report.status]));
   entry.append(meta,literal('strong',report.title),node('small',areas[report.area]));
   queue.append(entry);
   if(report.id===selected)edit(report);
  }
 }
 function edit(report){
  const id=report.id,revision=report.revision;
  const info=node('article'),line=node('div',null,'fd-row');
  line.append(literal('b',report.reference),node('span',areas[report.area]),literal('time',new Date(report.created).toLocaleString()));
  info.append(line,literal('h2',report.title),literal('p',report.details));
  for(const [key,label] of [['context','Additional context'],['device','Device and browser'],['author','Discord ID']]){
   if(report[key])info.append(node('small',label),literal('p',report[key]));
  }
  const settings=node('article'),row=node('div',null,'fd-row'),status=select(states,report.status);
  const assignee=select({'':'Unassigned'},'');
  for(const user of data.reviewers){const option=new Option(user.name,user.id);option.translate=false;assignee.add(option)}
  assignee.value=report.assignee||'';
  if(assignee.selectedIndex<0)assignee.value='';
  row.append(field('Status',status),field('Assigned to',assignee));
  const notes=area(report.notes,3000),summary=area(report.published?.summary||'',400);
  const changed=()=>status.value!==report.status||assignee.value!==(report.assignee||'')||notes.value!==report.notes;
  const changedSummary=()=>summary.value!==(report.published?.summary||'');
  const save=button('Save privately',()=>{
   if(changedSummary()&&!confirm('Discard unsaved public summary?'))return;
   write('save',{id,revision,status:status.value,assignee:assignee.value,notes:notes.value});
  },'fd-primary');
  settings.append(node('h3','Private review'),row,field('Private notes',notes),save);
  const pub=node('article');
  pub.append(node('h3','Public tracker'));
  if(report.published)pub.append(node('small','Published'),node('span',states[report.published.status]),literal('p',report.published.summary));
  const preview=node('div',null,'fd-preview'),previewText=literal('p','');
  preview.append(node('small','Preview'),literal('b',report.reference),node('span',areas[report.area]),node('span',states[report.status]),previewText);
  const publish=button(report.published?'Update public summary':'Publish summary',()=>{
   if(!summary.value.trim()||changed())return;
   if(confirm('Publish this summary and saved status to everyone?'))write('publish',{id,revision,status:report.status,summary:summary.value.trim()});
  },'fd-primary');
  const hint=node('small','Save private changes before publishing.');
  function sync(){
   dirty=changed()||changedSummary();save.disabled=!changed();hint.hidden=!changed();
   summary.disabled=changed();previewText.textContent=summary.value.trim();
   publish.disabled=changed()||!summary.value.trim()||(summary.value.trim()===report.published?.summary&&report.published?.status===report.status);
  }
  for(const input of [notes,summary,status,assignee])input.oninput=input.onchange=sync;
  pub.append(hint,field('Public summary',summary),preview,publish);
  if(report.published)pub.append(button('Withdraw from tracker',()=>{
   if(canLeave()&&confirm('Remove this public summary?'))write('withdraw',{id,revision});
  }));
  sync();detail.append(info,settings,pub);
 }
 return {open:()=>load(),close};
}

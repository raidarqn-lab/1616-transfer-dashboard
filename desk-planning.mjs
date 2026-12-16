import {rosterPhotoUrl,playerImage} from './roster-photo.mjs?v=2';

export const priorities={urgent:'Urgent',high:'High',normal:'Normal',low:'Low'};
const rank=Object.keys(priorities);
const sortIssues=(a,b)=>rank.indexOf(a.priority)-rank.indexOf(b.priority)||
 (a.target||'9999').localeCompare(b.target||'9999')||b.id-a.id;
function el(tag,cls,text){
 const item=document.createElement(tag);
 if(cls)item.className=cls;
 if(text!=null)item.textContent=text;
 return item;
}
function literal(tag,cls,text){
 const item=el(tag,cls,text);item.translate=false;item.dir='auto';return item;
}
function action(cls,text,run){
 const button=el('button',cls,text);
 button.type='button';button.onclick=run;return button;
}
function symbol(name){
 const paths={
  Board:'M3 4h5v16H3z M10 4h5v10h-5z M17 4h4v13h-4z',
  Queue:'M3 5h2m4 0h12M3 12h2m4 0h12M3 19h2m4 0h12',
  Timeline:'M5 3v18M9 6h9M9 12h12M9 18h6',
  comment:'M3 4h18v13H9l-6 4z',
  file:'M20 10l-9 9a5 5 0 0 1-7-7l9-9a3.5 3.5 0 0 1 5 5l-9 9a2 2 0 1 1-3-3l8-8',
  date:'M3 5h18v16H3zM3 10h18M8 3v4m8-4v4'
 };
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
 const p=document.createElementNS(svg.namespaceURI,'path');p.setAttribute('d',paths[name]);svg.append(p);
 return svg;
}
function avatar(person){
 const photo=literal('span','fd-face',Array.from(person.name.trim())[0]?.toUpperCase()||'?');
 photo.setAttribute('aria-hidden','true');
 const url=rosterPhotoUrl(person.avatarUrl);
 if(url){
  const img=playerImage(url,document,false);
  img.onerror=()=>img.remove();
  photo.append(img);
 }
 return photo;
}
function personLabel(person){
 const chip=el('span','fd-person');
 chip.append(avatar(person),literal('span','',person.name));
 return chip;
}
export function tabs(onView){
 const group=el('div','fd-tabs');
 const choices=['Board','Queue','Timeline'].map(name=>{
  const tab=action('',name,()=>onView(name));tab.prepend(symbol(name));group.append(tab);return tab;
 });
 function select(name){choices.forEach((t,i)=>t.setAttribute('aria-pressed',String(['Board','Queue','Timeline'][i]===name)))}
 return {group,select};
}
export function assignments(reviewers,report,onChange){
 const wrap=el('div','fd-assignments'),lead=el('div','fd-people'),support=el('div','fd-people');
 const selected=new Set(report.support||[]);
 let primary=report.assignee||'';
 const controls=[];
 function paint(){
  for(const {id,l,s} of controls){
   l.setAttribute('aria-pressed',String(id===primary));
   if(s){s.disabled=id===primary;s.setAttribute('aria-pressed',String(selected.has(id)))}
  }
 }
 const none=action('fd-choice','Unassigned',()=>{primary='';paint();onChange()});
 lead.append(none);controls.push({l:none,id:''});
 for(const user of reviewers){
  const id=user.id;
  const l=action('fd-choice','',()=>{primary=id;selected.delete(id);paint();onChange()});
  const s=action('fd-choice','',()=>{if(primary===id)return;selected.has(id)?selected.delete(id):selected.add(id);paint();onChange()});
  l.append(personLabel(user));s.append(personLabel(user));
  lead.append(l);support.append(s);controls.push({l,s,id});
 }
 for(const [title,items] of [['Lead',lead],['Support',support]]){
  const row=el('div','fd-role');items.setAttribute('role','group');items.setAttribute('aria-label',title);
  row.append(el('small','',title),items);wrap.append(row);
 }
 paint();
 return {wrap,values:()=>({assignee:primary,support:[...selected]}),
  changed:()=>primary!==(report.assignee||'')||selected.size!==(report.support||[]).length||(report.support||[]).some(id=>!selected.has(id))};
}
function dateText(day){
 return new Intl.DateTimeFormat(document.documentElement.lang||'en',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(day+'T00:00:00Z'));
}
export function issueCard(report,people,areas,open){
 const card=action('fd-entry','',()=>open(report));
 const heading=el('span','fd-card-head'),priority=el('span','fd-priority',priorities[report.priority||'normal']);
 priority.dataset.priority=report.priority||'normal';
 card.dataset.rank=priority.dataset.priority;card.dataset.report=report.id;
 heading.append(literal('b','',report.reference),priority);
 card.append(heading,literal('strong','',report.title),el('small','fd-area',areas[report.area]));
 const lead=people.get(report.assignee),others=(report.support||[]).map(id=>people.get(id)).filter(Boolean);
 const team=el('span','fd-team');
 if(lead){
  const primary=personLabel(lead);primary.title='Lead · '+lead.name;team.append(primary);
 }else team.append(el('small','','Unassigned'));
 if(others.length){
  const stack=el('span','fd-stack');
  for(const dev of others){const face=avatar(dev);face.title=dev.name;stack.append(face)}
  const names=others.map(d=>d.name).join(', ');
  stack.title='Support · '+names;stack.setAttribute('aria-label',stack.title);stack.setAttribute('role','img');team.append(stack);
 }
 card.append(team);
 const foot=el('span','fd-card-foot');
 if(report.target){
  const time=literal('time','',dateText(report.target));time.dateTime=report.target;
  if(report.status!=='resolved'&&report.target<new Date().toISOString().slice(0,10)){time.className='fd-late';time.append(el('span','','Overdue'))}
  time.prepend(symbol('date'));foot.append(time);
 }
 for(const [key,value] of [['file',report.imageCount],['comment',report.commentCount]])if(value){
  const count=el('span','',value);count.prepend(symbol(key));foot.append(count);
 }
 if(foot.childElementCount)card.append(foot);
 return card;
}
export function drawPlan(root,view,data,states,areas,open,move){
 const people=new Map(data.reviewers.map(p=>[p.id,p]));
 const items=data.reports.slice().sort(sortIssues);
 root.className=view==='Board'?'fd-board':'fd-timeline';root.replaceChildren();
 if(view==='Timeline'){
  const dates=[...new Set(items.map(r=>r.target).filter(Boolean))].sort();
  if(items.some(r=>!r.target))dates.push('');
  if(!items.length)root.append(el('p','','No reports found'));
  for(const day of dates){
   const group=el('section','fd-milestone'),list=el('div','fd-milestone-list');
   group.append(el('h3','',day?dateText(day):'Unscheduled'),list);
   for(const r of items.filter(row=>(row.target||'')===day)){
    const card=issueCard(r,people,areas,open);
    card.append(el('small','fd-state',states[r.status]));list.append(card);
   }
   root.append(group);
  }
  return;
 }
 let drag=null;
 for(const [status,name] of Object.entries(states)){
  const lane=el('section','fd-lane'),heading=el('h3','',name);
  const rows=items.filter(r=>r.status===status);
  lane.dataset.stage=status;
  heading.append(el('span','',rows.length));lane.append(heading);
  if(!rows.length)lane.append(el('p','fd-empty','No reports'));
  for(const report of rows){
   const card=issueCard(report,people,areas,open);
   if(report.imageCount){
    const cover=el('span','fd-cover');cover.dataset.cover=report.id;
    card.insertBefore(cover,card.children[1]);
   }
   card.draggable=true;
   card.ondragstart=e=>{drag=report;card.classList.add('fd-drag');e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',report.reference)};
   card.ondragend=()=>{drag=null;card.classList.remove('fd-drag');root.querySelectorAll('.fd-over').forEach(n=>n.classList.remove('fd-over'))};
   lane.append(card);
  }
  lane.ondragover=e=>{if(drag&&drag.status!==status){e.preventDefault();lane.classList.add('fd-over')}};
  lane.ondragleave=e=>{if(!lane.contains(e.relatedTarget))lane.classList.remove('fd-over')};
  lane.ondrop=e=>{e.preventDefault();lane.classList.remove('fd-over');if(drag&&drag.status!==status)move(drag,status);drag=null};
  root.append(lane);
 }
}
export function discussion(report,request,onDeny,onCount){
 const root=el('article','fd-discussion'),thread=el('div','fd-thread'),message=el('p'),input=el('textarea');
 const label=el('label');label.append(el('span','','Add a private comment'),input);
 input.rows=3;input.maxLength=2000;input.translate=false;input.dir='auto';
 const send=action('fd-primary','Post comment',post),refresh=action('','Refresh',read);
 let pin=null,comments=[],onOpen=()=>{},onRefresh=()=>{};
 const selected=el('div','fd-row'),reset=()=>{pin=null;selected.replaceChildren();selected.hidden=true};
 reset();
 const heading=el('div','fd-row');heading.append(el('h3','','Private discussion'),refresh);
 root.append(heading,thread,selected,label,message,send);message.setAttribute('role','status');
 let serial=0,pending=false,key=crypto.randomUUID();
 function sync(){send.disabled=pending||!input.value.trim();input.disabled=refresh.disabled=pending}
 input.oninput=()=>{key=crypto.randomUUID();sync()};
 async function read(){
  const ticket=++serial;
  try{
   const result=await request('comments',{id:report.id});
   if(ticket!==serial||!root.isConnected)return;
   if(result.allowed===false)return onDeny();
   if(!Array.isArray(result.comments))throw Error();
   thread.replaceChildren();message.textContent='';
   comments=result.comments;onRefresh();
   for(const [i,c] of comments.entries()){
    const line=el('div','fd-comment'),top=el('div','fd-row');
    top.append(literal('strong','',c.name),literal('time','',new Date(c.created).toLocaleString()));
    if(c.pin)top.append(action('fd-pin-link','#'+(i+1)+' · '+(window.NovaHubI18n?.t('Screenshot')||'Screenshot')+' '+c.pin.slot,()=>onOpen(c.pin.slot,i)));
    line.append(top,literal('p','',c.body));thread.append(line);
   }
   if(!result.comments.length)thread.append(el('small','','No comments yet'));
   onCount(result.comments.length);
  }catch{if(ticket===serial)message.textContent='Could not load comments.'}
 }
 async function post(){
  if(pending||!input.value.trim())return;
  pending=true;sync();
  try{
   const result=await request('comment',{id:report.id,body:input.value.trim(),clientKey:key,pin},true);
   if(!root.isConnected)return;
   if(result.allowed===false)return onDeny();
   if(!result.saved)throw Error();
   input.value='';reset();key=crypto.randomUUID();await read();
  }catch{message.textContent='Save unconfirmed. Refresh to check.'}
  finally{pending=false;sync()}
 }
 sync();read();
 return {root,dirty:()=>pending||!!input.value.trim()||!!pin,entries:()=>comments,
  onPin(open,refresh){onOpen=open;onRefresh=refresh},
  attach(value){
   pin=value;key=crypto.randomUUID();selected.hidden=false;
   selected.replaceChildren(el('b','','Pin attached'),action('','Remove pin',reset));
   input.scrollIntoView({block:'center'});input.focus({preventScroll:true});
  }};

}

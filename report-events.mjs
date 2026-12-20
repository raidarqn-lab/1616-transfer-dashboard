import {node,literal,action,icon} from './hub-reports.mjs?v=1';

// Both endpoints return the list of available events but one result set per
// request. Bound parallel reads and never commit a partial comparison.
export async function loadEvents(ids,read,active){
 const data=new Map(),queue=[...ids];
 async function worker(){
  while(queue.length&&active()){
   const id=queue.shift();
   data.set(id,await read(id));
  }
 }
 await Promise.all(Array.from({length:Math.min(3,ids.length)},worker));
 return ids.map(id=>data.get(id));
}

export function eventPicker({control,choices,selected,describe,label,load}){
  const picker=control.querySelector('.report-dates');
  const details=node('details',null,'report-dates'),summary=node('summary'),menu=node('div',null,'report-menu');
  const list=node('div',null,'report-options'),presets=node('div'),foot=node('div');
  const apply=action('Apply',()=>{const ids=checked();close();load(ids);},'primary');
  const boxes=[];
  const checked=()=>boxes.filter(box=>box.checked).map(box=>box.value);
  summary.title=label;
  const update=()=>{apply.disabled=!checked().length;};
  function choose(ids){boxes.forEach(box=>box.checked=ids.includes(box.value));update();}
  function close(){details.open=false;summary.focus({preventScroll:true});}
  const display=selected.length===1?describe(choices.find(e=>e.id===selected[0])):node('span','Events');
  summary.append(icon('calendar'),display);
  if(selected.length>1)summary.append(literal('b',selected.length));
  summary.append(icon('down'));
  presets.append(action('Latest',()=>choose([choices[0].id])),action('All events',()=>choose(choices.map(e=>e.id))),action('Clear',()=>choose([])));
  for(const item of choices){
   const row=node('label'),box=node('input');box.type='checkbox';box.value=item.id;box.onchange=update;
   row.append(box,describe(item));list.append(row);boxes.push(box);
  }
  foot.append(action('Cancel',close),apply);
  const title=node('strong',label);
  menu.append(title,presets,list,foot);details.append(summary,menu);
  const outside=e=>{if(!details.contains(e.target))details.open=false;};
  details.ontoggle=()=>{
   if(details.open){choose(selected);document.addEventListener('pointerdown',outside);}
   else document.removeEventListener('pointerdown',outside);
  };
  details.onkeydown=e=>{if(e.key==='Escape'&&details.open){close();e.stopPropagation();}};
  details.onfocusout=e=>{if(e.relatedTarget&&!details.contains(e.relatedTarget))details.open=false;};
  const restore=picker?.contains(document.activeElement);
  if(picker)picker.open=false;
  control.replaceChildren(details);
  if(restore)summary.focus({preventScroll:true});
 }

export function eventHistory({control,body,label,read,options,describe,render}){
 let ticket=0,choices=[],selected=[],loaded=new Map();
 const status=text=>{
  const message=node('div',null,'report-message');
  message.setAttribute('role','status');message.append(node('span',text));body.replaceChildren(message);
  return message;
 };
 function paint(){
  eventPicker({control,choices,selected,describe,label,load});
  render(choices.filter(e=>selected.includes(e.id)).map(e=>({...e,rows:loaded.get(e.id).results})),load);
 }
 async function load(ids){
  const current=++ticket,active=()=>current===ticket;
  status('Loading…');body.setAttribute('aria-busy','true');
  try{
   const first=ids?null:await read();
   if(!ids&&!first)throw Error();
   if(!active())return;
   if(first){
    if(!first.allowed){control.replaceChildren();status('Leadership only');return;}
    choices=options(first);
    if(!choices.length){control.replaceChildren();status('No confirmed activity yet');return;}
    loaded.set(choices[0].id,first);
    selected=selected.filter(id=>choices.some(item=>item.id===id));
    if(!selected.length)selected=[choices[0].id];
    ids=selected;
   }
   const data=await loadEvents(ids,id=>loaded.get(id)??read(id),active);
   if(!active())return;
   if(data.some(d=>!d?.allowed)){
    loaded.clear();control.replaceChildren();status('Leadership only');return;
   }
   if(data.some(d=>!Array.isArray(d.results)))throw Error();
   loaded=new Map(ids.map((id,i)=>[id,data[i]]));
   selected=ids;paint();
  }catch{
   if(active()){
    ++ticket;
    body.removeAttribute('aria-busy');
    const message=status('Unable to load. Try again.');
    message.append(action('Try Again',()=>load(ids)));
   }
  }finally{if(active())body.removeAttribute('aria-busy');}
 }
 window.addEventListener('nova-language-change',()=>{
  if(selected.length&&selected.every(id=>loaded.has(id))&&!body.querySelector('.report-message')&&!body.hasAttribute('aria-busy'))paint();
 });
 return ()=>{
  const previous=control.querySelector('details');
  if(previous)previous.open=false;
  loaded.clear();control.replaceChildren();return load();
 };
}

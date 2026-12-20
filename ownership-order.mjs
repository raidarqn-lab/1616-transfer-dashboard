import {icon} from './hub-reports.mjs?v=1';
import {el,tr,raw,btn,number,dates,sources,decisionLabel} from './ownership-evidence.mjs?v=2';

function sourceStamp(record,full=false){
 const meta=el('span','rc-stamp');
 meta.append(el('span','rc-source',sources[record?.source]||record?.source||'Not recorded'));
 if(full){
  if(record?.observed)meta.append(raw(dates(record.observed),'','time'));
  else if(record?.source)meta.append(el('small','','Date not recorded'));
 }
 return meta;
}
function recordingLines(record){
 const box=el('span','rc-recording');
 box.append(sourceStamp(record,true));
 for(const other of record?.also||[])box.append(sourceStamp(other,true));
 return box;
}

// The two ends of the current comparison may occur again in the same
// sequence. Highlight by position, never by comparing display names.
export function nameChain(names,step,compact=false,recordings){
 const line=el('span',compact?'rc-names rc-trail':'rc-chain');
 line.dir='ltr';
 names.forEach((name,i)=>{
  const part=el('span','rc-occurrence');
  if(i)part.append(icon('next'));
  const text=raw(name,i===step?'rc-step':i===step-1?'rc-step-from':'');
  const latest=i===names.length-1?el('small','rc-latest','Latest'):null;
  if(recordings?.[i]?.name===name){
   const cell=el('span','rc-chain-cell'),label=el('span','rc-chain-label');
   label.append(text);if(latest)label.append(latest);
   cell.append(label,sourceStamp(recordings[i]));part.append(cell);
  }else{
   part.append(text);if(latest)part.append(latest);
  }
  line.append(part);
 });
 return line;
}

export function orderPanel(d,edit,review){
 const current=d.steps?.findIndex(s=>s.current)??-1;
 if(current<0||d.origin==='duplicate'||d.conflict)return null;
 const names=[d.steps[0].before,...d.steps.map(s=>s.after)];
 if(names.length===2&&!d.canReorder&&!d.recordings)return null;
 const panel=el('section','rc-order'),bar=el('div','rc-order-heading');
 const caption=el('strong','rc-order-title','Name change');
 caption.append(raw(number(current+1)+' / '+number(d.steps.length)));
 bar.append(caption);
 if(review&&d.recordings?.length===names.length)bar.append(btn('Review History',review,'rc-review'));
 if(d.canReorder){
  const locked=current?current+1:0;
  bar.append(btn('Reorder',()=>edit(names,locked),'rc-reorder'));
 }
 panel.append(bar,nameChain(names,current+1,false,d.recordings));
 return panel;
}

// Every occurrence is reviewable without entering the editor or making
// a decision. A manual ordering timestamp is separate from capture times.
export function reviewHistory(d,back){
 const panel=el('section','rc-editor rc-history'),bar=el('div','rc-order-heading'),list=el('ol','rc-record-list');
 bar.append(el('h3','rc-order-title','Review History'),btn('Back',back,'rc-review','previous'));
 panel.append(bar,el('p','','Server time'));
 if(d.orderedAt)panel.append(sourceStamp({source:'manual-order',observed:d.orderedAt},true));
 for(const [i,record] of d.recordings.entries()){
  const row=el('li','rc-record-entry'),title=el('span','rc-chain-label');
  title.append(raw(number(i+1),'rc-position'),raw(record.name,'','strong'));
  if(i===d.recordings.length-1)title.append(el('small','rc-latest','Latest'));
  row.append(title,recordingLines(record));
  const step=d.steps[i];
  if(step){
   const decision=el('div','rc-decision');
   const label=step.decision?decisionLabel({previous:step.before,following:step.after},step.decision):
    step.current&&d.bucket==='later'?'Review later':'Pending';
   decision.append(icon('next'),raw(step.after),el('span','',label));
   if(step.current)row.classList.add('rc-highlight');
   row.append(decision);
  }
  list.append(row);
 }
 panel.append(list);return panel;
}

// The draft only contains occurrence positions. No drag, keypress, or drop
// can submit a review or introduce an arbitrary name.
export function orderEditor(names,locked,cancel,save,recordings){
 const panel=el('section','rc-editor'),list=el('ol','rc-sortable'),status=el('div','rc-order-status');
 const order=names.map((_,i)=>i);
 const bar=el('div','rc-buttons'),back=btn('Cancel',cancel,'rc-quiet');
 const submit=btn('Save order',()=>save(order.map(i=>i+1)),'rc-confirm','check');
 bar.append(back,submit);
 status.setAttribute('role','status');
 panel.append(el('h3','','Reorder names'),el('p','','Drag names from oldest to newest. The last name is the latest.'));
 if(recordings?.length)panel.append(el('small','rc-clock','Server time'));
 panel.append(list,status,bar);
 panel.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();cancel();}};
 function move(from,to){
  if(from===to||from<locked||to<locked||to>=order.length)return;
  const [occurrence]=order.splice(from,1);
  order.splice(to,0,occurrence);
  draw();
  const row=list.children[to];
  const focusDown=to===locked||to>from&&to<order.length-1;
  row.querySelector(focusDown?'.rc-down':'.rc-up').focus({preventScroll:true});
  row.scrollIntoView({block:'nearest'});
 }
 function draggable(row,handle,index){
  handle.onpointerdown=e=>{
   if(e.button!==0||!e.isPrimary||list.querySelector('.rc-dragging'))return;
   const start=e.clientY,rect=row.getBoundingClientRect(),pointer=e.pointerId;
   const scrollStart=list.scrollTop,bounds=list.getBoundingClientRect();
   let target=index,y=start,frame;
   handle.setPointerCapture(pointer);
   const clear=()=>{
    cancelAnimationFrame(frame);
    row.classList.remove('rc-dragging');row.style.removeProperty('transform');
    list.querySelector('.rc-drop')?.classList.remove('rc-drop','rc-after');
    handle.onpointermove=handle.onpointerup=handle.onlostpointercapture=null;
   };
   function preview(){
    const scroll=y<bounds.top+30?-8:y>bounds.bottom-30?8:0;
    if(scroll){
     const before=list.scrollTop;list.scrollTop+=scroll;
     if(list.scrollTop!==before)frame=requestAnimationFrame(preview);
    }
    const shift=Math.max(bounds.top-rect.top,Math.min(bounds.bottom-rect.bottom,y-start));
    row.style.transform='translateY('+(shift+list.scrollTop-scrollStart)+'px)';
    list.querySelector('.rc-drop')?.classList.remove('rc-drop','rc-after');
    target=index;
    for(let i=locked;i<order.length;i++){
     if(i===index)continue;
     const slot=list.children[i].getBoundingClientRect();
     if(i<index&&y<=slot.bottom){target=i;break;}
     if(i>index&&y>=slot.top)target=i;
    }
    if(target!==index){
     const to=list.children[target];to.classList.add('rc-drop');to.classList.toggle('rc-after',target>index);
    }
   }
   handle.onpointermove=ev=>{
    if(ev.pointerId!==pointer||Math.abs(ev.clientY-start)<4&&!row.classList.contains('rc-dragging'))return;
    row.classList.add('rc-dragging');y=ev.clientY;
    cancelAnimationFrame(frame);preview();
   };
   handle.onlostpointercapture=clear;
   handle.onpointerup=ev=>{
    if(ev.pointerId!==pointer)return;
    clear();
    if(ev.clientX>=bounds.left&&ev.clientX<=bounds.right)move(index,target);
   };
  };
 }
 function draw(){
  const scroll=list.scrollTop;list.replaceChildren();
  const invalid=order.some((id,i)=>i>0&&i>=locked&&names[id]===names[order[i-1]]);
  submit.disabled=invalid||order.every((id,i)=>names[id]===names[i]);
  status.replaceChildren();
  if(invalid)status.append(el('span','rc-error','Identical names cannot be next to each other.'));
  else if(!submit.disabled)status.append(nameChain(order.map(id=>names[id]),-1,true));
  order.forEach((id,i)=>{
   const row=el('li','rc-sort-row'),handle=el('div','rc-handle'),name=raw(names[id]);
   const position=raw(number(i+1),'rc-position');
   name.id='rc-name-'+id;
   const label=el('span','rc-handle-label');
   label.append(name);
   if(recordings?.[id]?.name===names[id])label.append(recordingLines(recordings[id]));
   handle.append(position,label);
   if(i===order.length-1)handle.append(el('small','rc-latest','Latest'));
   row.append(handle);
   if(i<locked){
    row.classList.add('rc-locked');row.append(el('small','','Locked'));
   }else{
    const grip=el('i','rc-grip');grip.setAttribute('aria-hidden','true');handle.prepend(grip);
    draggable(row,handle,i);
    for(const [delta,label,cls] of [[-1,'Move up','rc-up'],[1,'Move down','rc-down']]){
     const button=btn('',()=>move(i,i+delta),cls,'down');
     button.title=tr(label);button.setAttribute('aria-label',tr(label));button.setAttribute('aria-describedby',name.id);
     button.disabled=i+delta<locked||i+delta>=order.length;
     row.append(button);
    }
   }
   list.append(row);
  });
  list.scrollTop=scroll;
 }
 draw();return panel;
}

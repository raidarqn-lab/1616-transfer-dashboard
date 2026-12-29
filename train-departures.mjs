// The row's original day and slot always drive award rules and queue credit.
export const departureIndex=row=>row.departureIndex??(row.day*2+(row.slot??1)-1);
export const departureDay=row=>Math.floor(departureIndex(row)/2);
export const departureSlot=row=>row.departureIndex==null?Number(row.slot??1):row.departureIndex%2+1;
export const defaultTime=index=>index%2?'06:00':'00:00';
export const departureTime=row=>/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(row.departureTime)?row.departureTime:defaultTime(departureSlot(row)-1);
export const customTimes=rows=>rows.some(r=>departureTime(r)!==defaultTime(departureSlot(r)-1));
export const byDeparture=(a,b)=>departureIndex(a)-departureIndex(b);
export const mixedTimes=rows=>rows.some(r=>departureSlot(r)!==r.slot);
// A train labelled Monday starts at Tuesday 02:00 UTC. Keep VS dates unchanged.
const trainOffset=26*3600000;
export const trainToday=(now=Date.now())=>new Date(now-trainOffset).toISOString().slice(0,10);
export function localDeparture(week,index,zone,lang='en',time=defaultTime(index)){
 if(!zone)return '—';
 const [hours,minutes]=time.split(':').map(Number);
 const at=Date.parse(week+'T00:00Z')+trainOffset+(Math.floor(index/2)*24+hours)*3600000+minutes*60000;
 try{return new Intl.DateTimeFormat(lang,{timeZone:zone,weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(at);}
 catch{return '—';}
}

// Pointer capture keeps the drag stable when a finger crosses the day labels.
// Only the activated name takes over scrolling. A cancelled drag never edits.
function enableDrag(dialog,buttons,pick,choose,e){
 let drag,ignoreClick=false;
 const end=()=>{
  if(!drag)return;
  drag.target?.classList.remove('td-target');
  drag.ghost?.remove();
  pick.classList.remove('td-dragging');
  drag=null;
 };
 pick.addEventListener('pointerdown',event=>{
  if(!event.isPrimary||event.button!==0)return;
  ignoreClick=false;
  if(pick.getAttribute('aria-pressed')!=='true')return;
  pick.setPointerCapture(event.pointerId);
  drag={id:event.pointerId,x:event.clientX,y:event.clientY};
 });
 pick.addEventListener('pointermove',event=>{
  if(!drag||drag.id!==event.pointerId)return;
  const {clientX:x,clientY:y}=event;
  if(!drag.ghost){
   if(Math.hypot(x-drag.x,y-drag.y)<5)return;
   ignoreClick=true;
   drag.ghost=e('div',pick.querySelector('bdi').textContent,'td-ghost');
   drag.ghost.translate=false;drag.ghost.setAttribute('aria-hidden','true');
   dialog.append(drag.ghost);pick.classList.add('td-dragging');
  }
  const rect=dialog.getBoundingClientRect();
  const width=drag.ghost.offsetWidth;
  drag.ghost.style.left=Math.max(4,Math.min(x-rect.left-width/2,rect.width-width-6))+'px';
  drag.ghost.style.top=(y-rect.top+dialog.scrollTop-54)+'px';
  const hit=document.elementFromPoint(x,y)?.closest('button');
  const target=buttons.includes(hit)&&hit!==pick&&!hit.disabled?hit:null;
  if(target!==drag.target){
   drag.target?.classList.remove('td-target');
   drag.target=target;target?.classList.add('td-target');
  }
 });
 pick.addEventListener('pointerup',event=>{
  if(!drag||event.pointerId!==drag.id)return;
  const target=drag.ghost&&document.elementFromPoint(event.clientX,event.clientY)?.closest('button');
  end();
  if(target&&target!==pick&&!target.disabled&&buttons.includes(target))choose(buttons.indexOf(target));
 });
 pick.addEventListener('lostpointercapture',end);
 pick.addEventListener('pointercancel',end);
 pick.addEventListener('click',event=>{
  if(ignoreClick&&event.detail){event.stopImmediatePropagation();event.preventDefault();}
  ignoreClick=false;
 },true);
}

function icon(path){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 const line=document.createElementNS(svg.namespaceURI,'path');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
 line.setAttribute('d',path);svg.append(line);return svg;
}

export function editDepartures({rows,week,today,players,editing,save,e,button,trainLabel,practice,canRetime=false}){
 const dialog=e('dialog',null,'td-board'),lang=document.documentElement.lang||'en';
 const nameOf=r=>players.find(p=>p.key===(r.giftPlayerKey||r.playerKey))?.name||r.giftName||r.name||'To be announced';
 const zoneOf=r=>players.find(p=>p.key===(r.giftPlayerKey||r.playerKey))?.trainTimezone;
 const date=i=>new Date(Date.parse(week+'T00:00Z')+86400000*i);
 const fmt=options=>new Intl.DateTimeFormat(lang,{...options,timeZone:'UTC'});
 const dateTitle=fmt({month:'short',day:'numeric'}).formatRange(date(0),date(6));
 const header=e('header'),title=e('div');
 title.append(e('strong',practice?'Practice swap':'Edit departure times'),e('small','NvSP · '+dateTitle));
 const status=e('p',null,'td-hint'),grid=e('div',null,'td-grid'),footer=e('footer');
 const cancel=button('×',()=>dialog.close()),undo=button('Undo',()=>{({positions,times}=history.pop());selected=null;draw();});
 cancel.setAttribute('aria-label','Close');
 header.append(icon('M5 15V6Q5 3 8 3H16Q19 3 19 6V15Q19 18 16 18H8Q5 18 5 15ZM5 11H19M12 3V11M8 14H9M15 14H16M8 18L5 21M16 18L19 21M7 20H17'),title,cancel);
 status.setAttribute('role','status');
 dialog.setAttribute('aria-label',practice?'Practice swap':'Edit departure times');
 let selected=null,pending=false;
 const original=rows.map(departureIndex),history=[];
 const initialTimes=Array.from({length:14},(_,i)=>departureTime(rows[original.indexOf(i)]));
 let positions=original,times=initialTimes;
 function remember(){history.push({positions,times});}
 function editTime(i){
  if(pending||selected!==null)return;
  const r=rows[positions.indexOf(i)],d=date(Math.floor(i/2));
  const clock=e('dialog',null,'td-board td-clock'),top=e('header'),foot=e('footer');
  const close=button('×',()=>clock.close());
  close.setAttribute('aria-label','Close');
  const heading=fmt({weekday:'long',month:'short',day:'numeric'}).format(d);
  clock.setAttribute('aria-label',heading+' · '+trainLabel(r));
  top.append(e('strong',heading),close);
  const name=e('bdi',nameOf(r)),label=e('label','Server time'),input=e('input'),preview=e('small');
  name.translate=!r.playerKey;
  input.type='time';input.required=true;input.step=60;input.value=times[i];input.dir='ltr';
  preview.setAttribute('aria-live','polite');
  const zone=zoneOf(r);
  function commit(value){
   if(value!==times[i]){
    remember();times=times.slice();times[i]=value;draw();
   }
   clock.close();
  }
  const reset=button('Reset to default',()=>commit(defaultTime(i)));
  reset.append(e('small',defaultTime(i)));
  reset.disabled=times[i]===defaultTime(i);
  const apply=button('Apply time',()=>{if(input.reportValidity())commit(input.value);});
  input.oninput=()=>{
   apply.disabled=!input.validity.valid;
   preview.textContent=zone&&input.validity.valid?localDeparture(week,i,zone,lang,input.value)+' · '+zone:'';
  };
  input.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();apply.click();}};
  input.oninput();label.append(input);foot.append(reset,apply);
  clock.append(top,e('span',trainLabel(r)),name,label,preview,foot);
  clock.onclose=()=>{clock.remove();clocks[i].focus({preventScroll:true});};
  document.body.append(clock);clock.showModal();input.focus();
 }
 const submit=button(practice?'Continue':editing?'Apply to draft':'Publish changes',async()=>{
  if(pending||submit.disabled)return;
  if(practice){dialog.close();practice();return;}
  pending=true;draw();
  try{await save(positions,canRetime?times:undefined);dialog.close();}
  catch(error){pending=false;draw();status.textContent=error.message;status.classList.add('td-error');}
 });
 const legend=e('div',null,'td-legend');
 legend.append(e('span',trainLabel({slot:1}),'td-gold'),e('span',trainLabel({slot:2}),'td-teal'));
 const clocks=[];
 const night=e('strong'),sun=e('strong');
 night.append(icon('M21 13A9 9 0 0 1 11 3A9 9 0 1 0 21 13Z'),defaultTime(0));
 sun.append(icon('M2 17H22M5 21H19M6 17A6 6 0 0 1 18 17M12 3V7M3 7L6 10M21 7L18 10'),defaultTime(1));
 if(!canRetime)grid.append(e('small','Server time'),night,sun);
 else dialog.classList.add('td-timetable');
 const buttons=[];
 for(let i=0;i<14;i++){
  const d=date(Math.floor(i/2));
  if(i%2===0){
   const label=e('div',null,'td-day');
   label.append(e('strong',fmt({weekday:'short'}).format(d)),e('small',fmt({day:'numeric'}).format(d)));
   grid.append(label);
  }
  const pick=button('',()=>choose(i));
  enableDrag(dialog,buttons,pick,choose,e);
  buttons.push(pick);
  if(canRetime){
   const cell=e('div',null,'td-stop'),clock=button('',()=>editTime(i),'td-time');
   clock.setAttribute('aria-haspopup','dialog');
   clocks.push(clock);cell.append(clock,pick);grid.append(cell);
  }else grid.append(pick);
 }
 function choose(i){
   const at=positions.indexOf(i);
   if(selected===null){if(rows[at].playerKey)selected=at;}
   else if(selected===at)selected=null;
   else{
    remember();
    positions=positions.slice();
    [positions[at],positions[selected]]=[positions[selected],positions[at]];
    selected=null;
   }
   draw();
 }
 function draw(){
  status.classList.remove('td-error');
  const active=selected===null?null:rows[selected];
  status.replaceChildren(icon('M4 8H20L16 4M20 16H4L8 20'));
  const conflict=times.findIndex((time,i)=>i%2===0&&time===times[i+1]);
  if(conflict>=0&&!active){
   status.classList.add('td-error');
   status.append(fmt({weekday:'long'}).format(date(conflict/2))+' · ',e('span','Choose two different times.'));
  }else if(active){
   const focus=e('bdi',nameOf(active)+' · '+(zoneOf(active)||'—'));
   focus.translate=false;status.append(focus);
  }else status.append(e('span',pending?'Saving…':canRetime?'Tap a server time to edit it or a name to swap.':'Tap a name, then drag it to a new time.'));
  buttons.forEach((pick,i)=>{
   const at=positions.indexOf(i),r=rows[at],d=date(Math.floor(i/2)),zone=zoneOf(active||r);
   const locked=pending||r.status!=='scheduled'||d.toISOString().slice(0,10)<today;
   if(canRetime){
    const clock=clocks[i];
    clock.disabled=locked||!!active;
    clock.classList.toggle('td-custom',times[i]!==defaultTime(i));
    clock.setAttribute('aria-label',[fmt({weekday:'long'}).format(d),trainLabel(r),times[i],nameOf(r)].join(' · '));
    clock.replaceChildren(e('bdi',times[i]),icon('M4 16L16 4L20 8L8 20H4ZM14 6L18 10'));
   }
   const local=localDeparture(week,i,zone,lang,times[i]),name=e('bdi',nameOf(r));
   name.translate=!r.playerKey;
   pick.className=(r.slot===1?'td-gold':'td-teal')+(positions[at]!==original[at]?' td-changed':'');
   pick.classList.toggle('td-empty',!r.playerKey);
   pick.disabled=locked||(!active&&!r.playerKey);
   pick.setAttribute('aria-pressed',String(at===selected));
   pick.setAttribute('aria-label',[fmt({weekday:'long'}).format(d),times[i],nameOf(r),trainLabel(r),r.award,local].join(' · '));
   pick.title=[trainLabel(r),r.award,r.reason,zone].filter(Boolean).join(' · ');
   pick.replaceChildren(name,e('small',local));
  });
  if(practice){
   // The first tap arms the same drag interaction used in the live board.
   const done=history.length>0;
   const hint=done?'Swapped! Try Undo or continue.':active?
    'Drag Sage to Ivy or tap Ivy. Times below names now follow Sage’s time zone.':
    'Tap Sage to start. The column headings use server time.';
   status.replaceChildren(e('span',hint));
   buttons.forEach((pick,i)=>{
    pick.disabled=done||(i!==0&&!(active&&i===3));
    pick.classList.toggle('tg-glow',!done&&i===(active?3:0));
   });
   submit.classList.toggle('tg-glow',done);
  }
  cancel.disabled=pending;
  undo.disabled=pending||!history.length;
  submit.disabled=pending||!!active||conflict>=0||positions.every((value,i)=>value===original[i]&&times[i]===initialTimes[i]);
 }
 undo.prepend(icon('M9 5L3 11L9 17M3 11H14A6 6 0 0 1 20 17V19'));
 footer.append(undo,submit);
 dialog.append(header,status,grid,legend,e('small','Local times follow the selected conductor. Train type, reason and VIP stay with each person.'),footer);
 dialog.oncancel=event=>{if(pending)event.preventDefault();};
 dialog.onclose=()=>dialog.remove();
 document.body.append(dialog);draw();dialog.showModal();
}

// The row's original day and slot always drive award rules and queue credit.
export const departureIndex=row=>row.departureIndex??(row.day*2+(row.slot??1)-1);
export const departureDay=row=>Math.floor(departureIndex(row)/2);
export const departureSlot=row=>row.departureIndex==null?Number(row.slot??1):row.departureIndex%2+1;
export const byDeparture=(a,b)=>departureIndex(a)-departureIndex(b);
export const mixedTimes=rows=>rows.some(r=>departureSlot(r)!==r.slot);
export function localDeparture(week,index,zone,lang='en'){
 if(!zone)return '—';
 // Match the member portal's fixed UTC−2 server clock, including local DST.
 const at=Date.parse(week+'T02:00Z')+(Math.floor(index/2)*24+index%2*6)*3600000;
 try{return new Intl.DateTimeFormat(lang,{timeZone:zone,weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(at);}
 catch{return '—';}
}

export function editDepartures({rows,week,today,players,editing,save,e,button,trainLabel}){
 const dialog=e('dialog',null,'td-board'),lang=document.documentElement.lang||'en';
 const nameOf=r=>players.find(p=>p.key===r.playerKey)?.name||r.name||'To be announced';
 const zoneOf=r=>players.find(p=>p.key===r.playerKey)?.trainTimezone;
 const date=i=>new Date(Date.parse(week+'T00:00Z')+86400000*i);
 const fmt=options=>new Intl.DateTimeFormat(lang,{...options,timeZone:'UTC'});
 const dateTitle=fmt({month:'short',day:'numeric'}).formatRange(date(0),date(6));
 const header=e('header'),title=e('div');
 title.append(e('strong','Edit departure times'),e('small',dateTitle+' · 00:00 / 06:00'));
 const status=e('p',null,'td-hint'),grid=e('div',null,'td-grid'),footer=e('footer');
 const cancel=button('×',()=>dialog.close()),undo=button('Undo',()=>{positions=history.pop();selected=null;draw();});
 cancel.setAttribute('aria-label','Close');
 header.append(title,cancel);
 status.setAttribute('role','status');
 dialog.setAttribute('aria-label','Edit departure times');
 let selected=null,pending=false;
 const original=rows.map(departureIndex),history=[];
 let positions=original;
 const submit=button(editing?'Apply to draft':'Publish changes',async()=>{
  if(pending||submit.disabled)return;
  pending=true;draw();
  try{await save(positions);dialog.close();}
  catch(error){pending=false;draw();status.textContent=error.message;status.classList.add('td-error');}
 });
 const legend=e('div',null,'td-legend');
 legend.append(e('span',trainLabel({slot:1}),'td-gold'),e('span',trainLabel({slot:2}),'td-teal'));
 const times=['00:00','06:00'];
 grid.append(e('small','Server time'),...times.map(t=>e('strong',t)));
 const buttons=[];
 for(let i=0;i<14;i++){
  const d=date(Math.floor(i/2));
  if(i%2===0){
   const label=e('div',null,'td-day');
   label.append(e('strong',fmt({weekday:'short'}).format(d)),e('small',fmt({day:'numeric'}).format(d)));
   grid.append(label);
  }
  const pick=button('',()=>{
   const at=positions.indexOf(i);
   if(selected===null){if(rows[at].playerKey)selected=at;}
   else if(selected===at)selected=null;
   else{
    history.push(positions);
    positions=positions.slice();
    [positions[at],positions[selected]]=[positions[selected],positions[at]];
    selected=null;
   }
   draw();
  });
  buttons.push(pick);grid.append(pick);
 }
 function draw(){
  status.classList.remove('td-error');
  const active=selected===null?null:rows[selected];
  status.textContent=pending?'Saving…':active?nameOf(active)+' · '+(zoneOf(active)||'—'):'Tap two names to swap departures.';
  buttons.forEach((pick,i)=>{
   const at=positions.indexOf(i),r=rows[at],d=date(Math.floor(i/2)),zone=zoneOf(active||r);
   const local=localDeparture(week,i,zone,lang),name=e('bdi',nameOf(r));
   name.translate=!r.playerKey;
   pick.className=(r.slot===1?'td-gold':'td-teal')+(positions[at]!==original[at]?' td-changed':'');
   pick.disabled=pending||r.status!=='scheduled'||d.toISOString().slice(0,10)<today||(!active&&!r.playerKey);
   pick.setAttribute('aria-pressed',String(at===selected));
   pick.setAttribute('aria-label',[fmt({weekday:'long'}).format(d),times[i%2],nameOf(r),trainLabel(r),r.award,local].join(' · '));
   pick.title=[trainLabel(r),r.award,r.reason,zone].filter(Boolean).join(' · ');
   pick.replaceChildren(name,e('small',local));
  });
  cancel.disabled=pending;
  undo.disabled=pending||!history.length;
  submit.disabled=pending||!!active||positions.every((value,i)=>value===original[i]);
 }
 footer.append(undo,submit);
 dialog.append(header,status,grid,legend,e('small','Local times follow the selected conductor. Train type, reason and VIP stay with each person.'),footer);
 dialog.oncancel=event=>{if(pending)event.preventDefault();};
 dialog.onclose=()=>dialog.remove();
 document.body.append(dialog);draw();dialog.showModal();
}

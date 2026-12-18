import {absenceStatus,serverDay,absenceRange} from './member-absences-core.mjs?v=server-utc2-1';

const el=(tag,text,cls)=>{
 const item=document.createElement(tag);
 if(text!=null)item.textContent=text;
 if(cls)item.className=cls;
 return item;
};
const button=(cls,click)=>{
 const b=el('button',null,cls);b.type='button';b.onclick=click;return b;
};
function icon(palm=false){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
 const path=document.createElementNS(svg.namespaceURI,'path');
 path.setAttribute('d',palm?
  'M3 21h18M8 21c4-4 6-9 5-14m0 0C8 4 4 6 2 10l6-1m5-2c-5 0-7 4-7 8l5-5m2-3c5 0 7 4 7 8l-4-4m-3-4c3-5 7-4 9 0h-5m-4 0C13 3 10 2 6 3l3 2':
  'M4 3.8h16c1.5 0 2.3 1.4 1.5 2.8l-8 14a1.75 1.75 0 0 1-3 0l-8-14C1.7 5.2 2.5 3.8 4 3.8Z M12 8v4.1m0 3h.01');
 svg.append(path);return svg;
}

export function bannerAbsences(records,today=serverDay()){
 const last=new Date(Date.parse(today)+14*86400000).toISOString().slice(0,10);
 return records.filter(r=>r.start<=last&&['upcoming','away'].includes(absenceStatus(r,today)))
  .sort((a,b)=>a.start.localeCompare(b.start));
}
export const alertRef=row=>row.automatic?'auto:'+row.day+':'+row.category:String(row.id);

export function revealAlert(row){
 if(!row)return;
 row.classList.add('alert-destination');row.tabIndex=-1;
 row.focus({preventScroll:true});
 row.scrollIntoView({block:row.offsetHeight>row.closest('.player-body').clientHeight?'start':'center',inline:'nearest'});
}

// Read/write the reference only. The existing note or penalty is the reason.
export function flagControl({entry,source,playerKey,call,changed,busy}){
 const wrap=el('span',null,'alert-control'),feedback=el('small');
 feedback.setAttribute('role','status');
 const action=button('alert-toggle',save);
 function paint(){
  action.setAttribute('aria-pressed',String(!!entry.flagToken));
  action.replaceChildren(icon(),el('span',entry.flagToken?'Remove flag':'Flag on profile'));
  action.title=entry.flagToken?'Remove flag':'Show this entry in the profile banner';
 }
 async function save(){
  if(action.disabled)return;
  const flagged=!entry.flagToken;
  action.disabled=true;wrap.dataset.recordSaving='true';feedback.textContent='Saving…';busy?.(true);
  try{
   const result=await call({action:'profile',profileOperation:'banner-flag',playerKey,
    flagSource:source,flagRef:alertRef(entry),flagged,previousToken:entry.flagToken||null});
   if(result?.error||!Object.hasOwn(result||{},'flagToken')||
      (flagged?!result.flagToken:result.flagToken!==null))throw Error();
   entry.flagToken=result.flagToken;
   paint();feedback.textContent='Saved';changed?.();
  }catch{
   feedback.textContent='Flag not confirmed. Reopen the profile to check.';
  }finally{
   action.disabled=false;delete wrap.dataset.recordSaving;busy?.(false);
  }
 }
 paint();wrap.refreshFlag=paint;wrap.append(action,feedback);return wrap;
}

function choose(dialog,label,items,go){
 if(items.length===1){go(items[0]);return;}
 const picker=el('dialog',null,'record-prompt alert-picker'),list=el('div',null,'record-prompt-content');
 picker.setAttribute('aria-label',label);
 for(const item of items){
  const option=button('alert-choice',()=>{picker.close();go(item);});
  const reason=el('strong',item.reason);
  if(item.key==='hr')reason.translate=false;
  option.append(el('small',item.label+' · '+item.date),reason);list.append(option);
 }
 const close=button('',()=>picker.close());close.textContent='Close';
 picker.onclose=()=>picker.remove();
 const footer=el('div',null,'record-prompt-actions');footer.append(close);
 picker.append(el('h2',label),list,footer);dialog.append(picker);picker.showModal();
}

export function profileAlerts({dialog,badges,profile,full,store,open,incidentName,refreshAbsences}){
 const host=el('div',null,'record-alerts');badges.append(host);
 let entries=[],timer,unsubscribe;
 function jump({key,id}){open(key,{alertId:id});}
 function marker(items,palm,label){
  const alert=button('record-alert '+(palm?'alert-away':'alert-yield'),()=>choose(dialog,palm?'Absences':'Flagged entries',items,jump));
  alert.append(icon(palm),el('span',label));
  if(items.length>1){alert.append(el('b',items.length));alert.setAttribute('aria-haspopup','dialog');}
  alert.title=palm?items[0].date:'Flagged entries';
  alert.setAttribute('aria-label',(palm?'Absences':'Flagged entries')+' · '+(items.length>1?items.length:items[0].label+' · '+items[0].date));
  host.append(alert);
 }
 function paint(){
  if(!host.isConnected)return;
  host.replaceChildren();
  if(store?.ready&&!store.error){
   const away=bannerAbsences(store.history(profile.key)).map(r=>({
    key:'absences',id:r.id,label:absenceStatus(r)==='away'?'Away Now':'Upcoming',date:absenceRange(r),reason:r.reason
   }));
   if(away.length)marker(away,true,away[0].label);
  }
  const alerts=[
   ...(full.hr||[]).filter(r=>r.flagToken).map(r=>({key:'hr',id:alertRef(r),date:r.event_date,label:'Notes & Follow-Ups',reason:r.title})),
   ...entries.filter(r=>r.flagToken&&!r.reversed).map(r=>({key:'penalties',id:alertRef(r),date:r.day,label:'Penalties',reason:incidentName(r.category)}))
  ].sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  if(alerts.length)marker(alerts,false,'Flagged');
 }
 function refresh(){paint();refreshAbsences();}
 function schedule(){
  // Game days roll over at 02:00 UTC, independent of browser timezone/DST.
  const next=Date.parse(serverDay()+'T02:00:00Z')+86400000;
  timer=setTimeout(()=>{refresh();schedule();},Math.max(1000,next-Date.now()+100));
 }
 function dispose(){
  clearTimeout(timer);unsubscribe?.();dialog.removeEventListener('close',onClose);
 }
 function onClose(event){if(event.target===dialog&&!dialog.open)dispose();}
 dialog.addEventListener('close',onClose);
 if(store){unsubscribe=store.subscribe(refresh);store.load();schedule();}
 paint();
 return {paint,dispose,penalties(data){entries=data?.allowed&&Array.isArray(data.entries)?data.entries:[];paint();}};
}

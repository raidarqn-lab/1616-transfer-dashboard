import {dayIndex,dayLimits,vsBand,limitLabel} from './vs-daily-limits.mjs?v=1';
import {vsPopover} from './vs-popover.mjs?v=compact-1';
import {TRAIN_PENALTY_START,holdOverCandidate,holdOverDates} from './train-rotation.mjs?v=protection-1';

function node(tag,text,cls){
 const el=document.createElement(tag);
 if(text)el.textContent=text;
 if(cls)el.className=cls;
 return el;
}
function icon(active){
 const symbol=document.createElementNS('http://www.w3.org/2000/svg','svg');
 symbol.setAttribute('viewBox','0 0 24 24');
 symbol.setAttribute('width','22');
 symbol.setAttribute('height','22');
 symbol.setAttribute('class',active?'vs-rescue-icon is-protected':'vs-rescue-icon');
 symbol.setAttribute('aria-hidden','true');
 const path=document.createElementNS(symbol.namespaceURI,'path');
 path.setAttribute('d',active?'M5 12l5 5 9-10':'M9 4h6v5h5v6h-5v5H9v-5H4V9h5Z');
 path.setAttribute('fill',active?'none':'currentColor');
 path.setAttribute('stroke','currentColor');
 path.setAttribute('stroke-width',active?'3':'1');
 path.setAttribute('stroke-linejoin','round');
 path.setAttribute('stroke-linecap','round');
 symbol.append(path);
 return symbol;
}
export {TRAIN_PENALTY_START,icon as protectionIcon};

export const protectionRule='Two unprotected days above their limits in one Save or Win (conserve) week delay the regular rotation by one turn. Under scores never trigger this delay.';
const rescue='Rescue this day',undo='Undo rescue';
const rescueHint='Exclude this day from the 06:00 train penalty.';
const undoHint='Count this day again if it qualifies.';
const lowHint='Scores below the daily minimum carry no train penalty.';

// Use the same symbols and wording in the roster legend and player profile.
export function appendProtectionGuide(root){
 function action(active,message){
  const row=node('p',null,'vs-rescue-step'),text=node('span');
  text.append(node('strong',active?undo:rescue),node('br'),node('span',message));
  row.append(icon(active),text);
  root.append(row);
 }
 action(false,'Select + (Health) beside a VS score to protect one player for that day. If fewer than two days still count, the 06:00 train penalty clears.');
 action(true,'Select the checkmark (Protected) to remove protection. The penalty returns if two days qualify again.');
 root.append(node('p',protectionRule),node('p','Scores, rank reviews, award eligibility and bookings stay unchanged. The player’s Trains tab records each change.'));
}

// Each instance belongs to one VS header. Keep exceptions separate from the
// shared score cache used by rank review, the podium and the Awards train.
export function mountTrainProtection(root,header,call){
 const wrap=node('section',null,'vs-rescue'),legend=node('div',null,'vs-legend'),summary=node('button');
 summary.title='Health · Train rescue';summary.append(icon(false),node('span','Legend · Train protection'));
 vsPopover(summary,legend,{end:true,hover:true});
 legend.append(node('h3','Legend · Train protection'));
 appendProtectionGuide(legend);
 const ranges=node('p');
 header.updateLimitKey=()=>{
  ranges.replaceChildren();
  if(!header.holdMode||header.holdMode==='unset')return;
  for(let i=0;i<6;i++){
   const date=new Date(header.week+'T00:00Z');date.setUTCDate(date.getUTCDate()+i);
   const mark=node('span',date.toLocaleDateString(document.documentElement.lang||'en',{weekday:'short',timeZone:'UTC'})+' '+limitLabel(dayLimits(header.holdMode,header.limits,i)));
   ranges.append(mark);
  }
  ranges.className='vs-daily-key';
 };
 legend.append(ranges,node('p',null,'vs-score-key'));
 const status=node('div');status.setAttribute('role','status');
 status.className='vs-protection-status';wrap.append(summary,legend);root.append(wrap,status);
 const bind=bindWeekProtection(status,header,call);
 void header.loadProtection();
 return bind;
}

// The roster and the player record share eligibility, revisions and undo.
export function bindWeekProtection(status,header,call){
 const {week,donations}=header;
 const days=new Map();
 let today,ready=false,saving=false,readId=0;
 const request=extra=>call({action:'hub-content-list',kind:'vs-train-protection',week,...(donations?{metric:'donations'}:{}),...extra});
 function accept(response){
  if(!Array.isArray(response?.days)||!response.today)throw Error('Invalid protection response');
  days.clear();
  for(const row of response.days){
   if(!days.has(row.playerKey))days.set(row.playerKey,new Map());
   days.get(row.playerKey).set(row.date,row);
  }
  today=response.today;ready=true;
 }
 function fail(){
  ready=false;
  const retry=node('button','Retry');retry.type='button';retry.onclick=load;
  status.replaceChildren(node('span','Excuses unavailable. Reload before changing a day.'),retry);
 }
 async function load(){
  if(!donations&&week<TRAIN_PENALTY_START)return;
  status.replaceChildren();
  const id=++readId;
  try{
   const response=await request();
   if(id!==readId)return;
   accept(response);
  }catch{if(id===readId)fail();}
  header.updateProtection?.();
 }
 async function toggle(profile,date,score,live,trigger,reason,expected){
  const playerKey=profile.key;
  if((!donations&&week<TRAIN_PENALTY_START)||!ready||saving){
   if(reason)throw Error('Unavailable');
   return;
  }
  const old=days.get(playerKey)?.get(date);
  const protect=!old?.protected;
  if(reason&&((live&&Number(trigger.dataset.popupValue)!==score)||!protect||(old?.revision||0)!==expected))throw Error('Changed');
  if(protect&&!reason)return askReason(trigger,profile.name+' · '+(donations?'Donations · Week of ':'VS · ')+date,
   value=>toggle(profile,date,score,live,trigger,value,old?.revision||0));
  saving=true;status.replaceChildren(node('span','Saving…'));header.updateProtection?.();
  try{
   const response=await request({action:'hub-content-save',date,playerKey,score,protected:protect,...(reason?{reason}:{}),...(live?{live:true}:{}),revision:old?.revision||0});
   accept(response);
   if(days.get(playerKey)?.get(date)?.protected!==protect)throw Error('Protection not saved');
   status.replaceChildren();
   header.onProtectionSaved?.(response);
   if(!donations)window.dispatchEvent(new CustomEvent('nova-vs-protection',{detail:{playerKey,week,hold:response.hold}}));
  }catch{
   fail();
   if(reason)throw Error('Unconfirmed');
   if(status.isConnected)status.scrollIntoView({block:'center'});
  }
  finally{saving=false;header.updateProtection?.();}
 }
 header.loadProtection=load;
 header.receiveProtection=response=>{
  if(saving)return;
  readId++;
  accept(response);status.replaceChildren();header.updateProtection?.();
 };
 return function bind(cell,edit,profile,date,score,{live=false}={}){
  if(donations){
   const action=node('button',null,'dn-excuse');
   action.type='button';action.onclick=()=>toggle(profile,date,score,false,action);
   cell.append(action);
   return ()=>{
    const active=days.get(profile.key)?.get(date)?.protected===true;
    action.disabled=!ready||saving;
    action.textContent=active?'Excused · Undo':'Excuse';
    action.setAttribute('aria-label',action.textContent+' · '+profile.name+' · '+date);
    action.setAttribute('aria-pressed',String(active));
   };
  }
  let button;
  const badge=node('span','OVER','vs-over-badge');badge.translate=false;
  let editLabel=edit.getAttribute('aria-label'),source='';
  // A provisional value belongs only to this cell. Never add it to daily.vs
  // or let it supply the second day of a train penalty.
  function update(next){
   if(live&&next){
    score=next.score;source=next.title;editLabel=next.label;
   }
   const records=days.get(profile.key),active=records?.get(date)?.protected===true;
   const rule=dayLimits(header.holdMode,header.limits,dayIndex(date));
   const status=vsBand(score,rule),low=status==='low';
   const muted=live&&active;
   cell.classList.toggle('score-low',!muted&&low);
   cell.classList.toggle('vs-above-limit',!muted&&status==='over');
   cell.dataset.band=muted?'protected':status;
   cell.title=(source?source+' · ':'')+limitLabel(rule);
   if(header.playerView){
    const td=cell.closest('td');
    if(td)td.dataset.state=low?'below':status==='over'?'over':'met';
    const mark=edit.querySelector('.pvs-mark');
    if(mark)mark.textContent=low?'↓':status==='over'?'↑':'✓';
   }
   const high=live?status==='over'&&['hold','conserve'].includes(header.holdMode):
    holdOverCandidate(header.holdMode,week,profile,date,today,header.limits);
   const over=!live&&today!=null&&high&&holdOverDates(header.holdMode,week,profile,today,records,header.limits).includes(date);
   cell.classList.toggle('vs-over-cell',over);
   cell.classList.toggle('score-good',!muted&&status==='good');
   if(over){if(!edit.contains(badge))edit.append(badge);edit.setAttribute('aria-label','OVER · '+editLabel);}
   else{badge.remove();edit.setAttribute('aria-label',editLabel);}
   edit.setAttribute('aria-label',(status==='over'?'OVER · ':low?'UNDER · ':'')+(header.playerView?edit.title:editLabel)+' · '+limitLabel(rule));
   if(week<TRAIN_PENALTY_START||(!active&&!((live||date<=today)&&(low||high)))){
    button?.remove();button=null;return;
   }
   if(!button){
    button=node('button',null,'vs-rescue-button');button.type='button';
    button.onclick=()=>toggle(profile,date,Number(score),live,button);
    cell.append(button);
   }
   if(live)button.dataset.popupValue=String(score);
   if(button.getAttribute('aria-pressed')!==String(active)||live){
    button.replaceChildren(icon(active));
    if(header.playerView)button.append(node('span',active?'Protected':'Health'));
    button.setAttribute('aria-pressed',String(active));
    const label=(active?'Protected · ':'Health · ')+(active?undo:rescue);
    const hint=low?lowHint:active?undoHint:rescueHint;
    button.title=label+' · '+hint;
    button.setAttribute('aria-label',label+' · '+profile.name+' · '+date);
    button.setAttribute('aria-description',hint);
   }
   button.disabled=!ready;
   button.setAttribute('aria-disabled',String(!ready||saving));
  }
  if(live)update.clear=()=>{
   button?.remove();button=null;
   cell.classList.remove('score-low','score-good','vs-above-limit');
   delete cell.dataset.band;
  };
  return update;
 };
}

function askReason(trigger,context,save){
 const dialog=node('dialog',null,'score-excuse'),form=node('form');
 dialog.setAttribute('aria-label','Excuse score');
 const label=node('label','Reason'),input=node('input'),actions=node('div');
 input.name='reason';input.required=true;input.maxLength=200;input.autofocus=true;
 label.append(input);
 const cancel=node('button','Cancel'),submit=node('button','Save excuse'),error=node('p');
 cancel.type='button';submit.type='submit';submit.disabled=true;
 error.setAttribute('role','alert');
 input.oninput=()=>{submit.disabled=!input.value.trim();};
 cancel.onclick=()=>dialog.close();
 dialog.oncancel=e=>{if(input.disabled)e.preventDefault();};
 dialog.onclose=()=>{dialog.remove();if(trigger.isConnected)trigger.focus({preventScroll:true});};
 actions.append(cancel,submit);
 form.append(node('h3','Excuse score'),node('p',context),label,node('small','Saved to leadership notes only.'),error,actions);
 form.onsubmit=async e=>{
  e.preventDefault();
  if(submit.hidden||input.disabled||!input.value.trim())return;
  if(!trigger.isConnected){submit.hidden=true;error.textContent='Score changed. Close and reopen to check the latest value.';return;}
  input.disabled=cancel.disabled=submit.disabled=true;
  submit.textContent='Saving…';
  try{await save(input.value.trim());dialog.close();}
  catch{
   input.disabled=cancel.disabled=false;cancel.textContent='Close';
   submit.hidden=true;error.textContent='Save unconfirmed. Copy your reason and reload before trying again.';
   input.focus();
  }
 };
 dialog.append(form);document.body.append(dialog);dialog.showModal();input.focus();
}

export function mountDonationExcuses(root,week,rows,call,onSaved){
 if(!rows.length)return;
 const feedback=node('div'),header={week,donations:true,onProtectionSaved:onSaved};
 root.append(feedback);
 const bind=bindWeekProtection(feedback,header,call);
 const updates=rows.map(({status,player,total})=>bind(status,null,player,week,total));
 header.updateProtection=()=>updates.forEach(update=>update());
 header.loadProtection();
}

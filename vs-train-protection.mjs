import {vsPopover} from './vs-popover.mjs?v=compact-1';
import {vsScoreStatus} from './vs-performance.mjs?v=service-1';
import {holdOverCandidate,holdOverDates} from './train-rotation.mjs?v=protection-1';

function node(tag,text,cls){
 const el=document.createElement(tag);
 if(text)el.textContent=text;
 if(cls)el.className=cls;
 return el;
}
function icon(active){
 const symbol=document.createElementNS('http://www.w3.org/2000/svg','svg');
 symbol.setAttribute('viewBox','0 0 24 24');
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

export const protectionRule='A penalty requires two days over 14M between Monday and Thursday of the same Hold week. Scores below 7.2M can be protected but carry no rotation penalty under current rules.';

// Each instance belongs to one VS header. Keep exceptions separate from the
// shared score cache used by rank review, the podium and the Awards train.
export function mountTrainProtection(root,header,call){
 const wrap=node('section',null,'vs-rescue'),legend=node('div',null,'vs-legend'),summary=node('button');
 summary.title='Legend · Train protection';summary.append(icon(false),node('span','Legend · Train protection'));
 vsPopover(summary,legend,{end:true});
 const rule=node('p',protectionRule);
 const add=node('p'),undo=node('p');
 add.append(icon(false),node('span','Tap + to protect one player for one day. If fewer than two days still count, the train rotation penalty is reversed.'));
 undo.append(icon(true),node('span','Tap the check to undo. Scores, rank reviews, award eligibility and bookings stay unchanged.'));
 legend.append(node('strong','Legend · Train protection'),add,undo,rule,node('p',null,'vs-score-key'));
 const status=node('div');status.setAttribute('role','status');
 status.className='vs-protection-status';wrap.append(summary,legend);root.append(wrap,status);
 const bind=bindWeekProtection(status,header,call);
 void header.loadProtection();
 return bind;
}

// The roster and the player record share eligibility, revisions and undo.
export function bindWeekProtection(status,header,call){
 const {week}=header;
 const days=new Map();
 let today,ready=false,saving=false,readId=0;
 const request=extra=>call({action:'hub-content-list',kind:'vs-train-protection',week,...extra});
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
  status.replaceChildren(node('span','Train protection unavailable. Reload before changing a day.'),retry);
 }
 async function load(){
  status.replaceChildren();
  const id=++readId;
  try{
   const response=await request();
   if(id!==readId)return;
   accept(response);
  }catch{if(id===readId)fail();}
  header.updateProtection?.();
 }
 async function toggle(playerKey,date,score){
  if(!ready||saving)return;
  const old=days.get(playerKey)?.get(date);
  const protect=!old?.protected;
  saving=true;status.replaceChildren(node('span','Saving…'));header.updateProtection?.();
  try{
   const response=await request({action:'hub-content-save',date,playerKey,score,protected:protect,revision:old?.revision||0});
   accept(response);
   if(days.get(playerKey)?.get(date)?.protected!==protect)throw Error('Protection not saved');
   status.replaceChildren();
   header.onProtectionSaved?.(response);
   window.dispatchEvent(new CustomEvent('nova-vs-protection',{detail:{playerKey,week,hold:response.hold}}));
  }catch{
   fail();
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
 return function bind(cell,edit,profile,date,score){
  let button;
  const badge=node('span','OVER','vs-over-badge');badge.translate=false;
  const editLabel=edit.getAttribute('aria-label');
  return ()=>{
   const records=days.get(profile.key),active=records?.get(date)?.protected===true;
   const low=vsScoreStatus(score)==='low';
   const high=holdOverCandidate(header.holdMode,week,profile,date,today);
   const over=today!=null&&high&&holdOverDates(header.holdMode,week,profile,today,records).includes(date);
   cell.classList.toggle('vs-over-cell',over);
   cell.classList.toggle('score-good',!over&&vsScoreStatus(score)==='good');
   if(over){if(!edit.contains(badge))edit.append(badge);edit.setAttribute('aria-label','OVER · '+editLabel);}
   else{badge.remove();edit.setAttribute('aria-label',editLabel);}
   if(!active&&!(date<=today&&(low||high))){
    button?.remove();button=null;return;
   }
   if(!button){
    button=node('button',null,'vs-rescue-button');button.type='button';
    button.onclick=()=>toggle(profile.key,date,Number(score));
    cell.append(button);
   }
   if(button.getAttribute('aria-pressed')!==String(active)){
    button.replaceChildren(icon(active));
    if(header.playerView)button.append(node('span',active?'Protected':'Health'));
    button.setAttribute('aria-pressed',String(active));
    const label=active?'Remove train protection':'Protect from rotation penalties';
    button.title=label;
    button.setAttribute('aria-label',(header.playerView?(active?'Protected · ':'Health · '):'')+label+' · '+profile.name+' · '+date);
   }
   button.disabled=!ready;
   button.setAttribute('aria-disabled',String(!ready||saving));
  };
 };
}

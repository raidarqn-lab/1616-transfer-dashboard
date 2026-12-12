import {renderScreenshotLaneEvidence} from './screenshot-lanes.js?v=lanes-20261004';

const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
const format=value=>value==null?'—':Number(value).toLocaleString();
export function parseManualScore(input){
 const value=String(input??'').trim();
 if(!/^(?:\d{1,12}|\d{1,3}(?:,\d{3}){1,3})$/.test(value))throw Error('Enter a whole score from 0 to 999,999,999,999.');
 const number=Number(value.replaceAll(',',''));
 if(!Number.isSafeInteger(number)||number>999999999999)throw Error('Enter a whole score from 0 to 999,999,999,999.');
 return number;
}
async function request(call,action,args){const result=await call({action,kind:'vs-score-editor',...args});if(result.error)throw Error(result.error);return result;}
function createEditor(title,subtitle){
 const previous=document.activeElement,dialog=el('dialog');dialog.className='vs-score-editor';
 const head=el('header'),heading=el('div'),h=el('h2',title),close=el('button','×');
 h.id='vs-editor-title';dialog.setAttribute('aria-labelledby',h.id);heading.append(el('small',subtitle),h);
 close.type='button';close.className='vs-editor-close';close.setAttribute('aria-label','Close score editor');close.onclick=()=>dialog.close();head.append(heading,close);
 const body=el('div');body.className='vs-editor-body';body.textContent='Loading score…';dialog.append(head,body);document.body.append(dialog);
 dialog.addEventListener('close',()=>{dialog.remove();if(previous?.isConnected)previous.focus();});dialog.showModal();return{dialog,body,close};
}
function scoreForm({dialog,body,close,score,label,onSave,onReset,description}){
 const form=el('form');form.className='vs-editor-form';
 const scoreLabel=el('label',label),input=el('input');input.id='vs-edit-score';input.type='text';input.inputMode='numeric';input.autocomplete='off';input.required=true;input.value=score==null?'':format(score);scoreLabel.htmlFor=input.id;scoreLabel.append(input);
 const noteLabel=el('label','Correction note'),optional=el('small','Optional'),note=el('textarea');noteLabel.append(optional);noteLabel.htmlFor='vs-edit-note';note.id='vs-edit-note';note.rows=2;note.maxLength=500;note.placeholder='Reason for this update';
 const status=el('p');status.className='vs-editor-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const foot=el('footer'),cancel=el('button','Cancel'),save=el('button','Save Score');cancel.type='button';cancel.onclick=()=>dialog.close();save.type='submit';save.className='primary';foot.append(cancel,save);
 form.append(scoreLabel);if(description)form.append(el('p',description));form.append(noteLabel,note,status,foot);body.append(form);
 let busy=false;
 const blockClose=event=>{if(busy)event.preventDefault();};dialog.addEventListener('cancel',blockClose);
 async function submit(reset){
  if(busy)return;let value;try{value=reset?null:parseManualScore(input.value);}catch(error){status.textContent=error.message;input.focus();return;}
  busy=true;for(const control of form.elements)control.disabled=true;close.disabled=true;status.textContent='Saving…';
  try{await (reset?onReset:onSave)(value,note.value.trim());dialog.close();}catch(error){status.textContent=error.message;}
  finally{busy=false;for(const control of form.elements)control.disabled=false;close.disabled=false;}
 }
 form.onsubmit=event=>{event.preventDefault();submit(false);};
 if(onReset){const reset=el('button','Use Calculated Total');reset.type='button';reset.className='vs-editor-reset';reset.onclick=()=>submit(true);foot.before(reset);save.textContent='Save Final Total';}
 return{input,save};
}
function showError(body,error,retry){body.replaceChildren(el('p',error.message));const button=el('button','Retry');button.type='button';button.onclick=retry;body.append(button);}
async function screenshotSource(holder,source,playerKey){
 const row=source.rows?.find(r=>r.playerKey===playerKey&&!r.excluded&&String(r.page)===String(source.row.page))||source.row;
 const deck=el('div');deck.className='vs-editor-evidence';const title=el('div');title.className='vs-editor-source-heading';title.append(el('strong','Screenshot Evidence'),el('small','Screenshot '+row.page));
 const crop=el('div');crop.className='vs-editor-crop';crop.textContent='Loading original screenshot…';
 const full=el('details');full.className='vs-editor-full';full.append(el('summary','Full Screenshot'));holder.append(deck);deck.append(title,crop,full);
 const load=async()=>{
  crop.textContent='Loading original screenshot…';
  try{const {url}=await source.loadUrl();const image=await new Promise((resolve,reject)=>{const img=new Image();img.crossOrigin='anonymous';img.onload=()=>resolve(img);img.onerror=()=>reject(Error('Screenshot could not be loaded.'));img.src=url;});
   if(!holder.isConnected)return;const fullImage=image.cloneNode();fullImage.alt='Original uploaded screenshot '+row.page;full.replaceChildren(el('summary','Full Screenshot'),fullImage);
   renderScreenshotLaneEvidence({container:crop,row,rows:source.rows||[row],image,onOpen:()=>{full.open=!full.open;if(full.open)full.scrollIntoView({block:'nearest',behavior:'smooth'});}});
  }catch(error){if(!holder.isConnected)return;crop.replaceChildren(el('p',error.message));const retry=el('button','Retry Screenshot');retry.type='button';retry.onclick=load;crop.append(retry);}
 };await load();
}
export function openPlayerScoreEditor({call,player,date,alliance,server,onSaved,metric='vs',period='day'}){
 const view=createEditor(player.name||'Player Score',alliance+' · '+date),{dialog,body}=view;
 const args={date,period,alliance,server:String(server),playerKey:player.key,kind:metric==='donations'?'donation-weekly-editor':'vs-score-editor'};
 const load=async()=>{
  try{const value=await request(call,'hub-content-list',{operation:'player',...args});if(!dialog.open)return;body.replaceChildren();
   const evidence=el('section');body.append(evidence);
   if(value.source)screenshotSource(evidence,{...value.source,loadUrl:()=>call({action:'evidence',batchId:value.source.batchId,sequence:Number(value.source.row.page)})},player.key);
   else{const empty=el('p',value.score==null?(period==='week'?'No weekly total or screenshot is recorded. You can enter a total manually.':'No score or screenshot is recorded for this day. You can enter a score manually.'):'This score was entered manually; no screenshot is linked.');empty.className='vs-editor-no-source';evidence.append(empty);}
   scoreForm({...view,score:value.score,label:metric==='donations'?'Weekly Donation Points':'Daily Player Score',description:metric==='donations'?'Weekly minimum: 38,500 points (5,500 × 7 days).':undefined,onSave:async(score,reason)=>{await request(call,'hub-content-save',{operation:'save-player',...args,score,reason,version:value.version});await onSaved?.();}});
   if(value.changes?.length){const log=el('details');log.className='vs-editor-history';log.append(el('summary','Correction History · '+value.changes.length));for(const change of value.changes){const item=el('div');item.append(el('strong',format(change.from)+' → '+format(change.to)),el('small',change.by+' · '+new Date(change.at).toLocaleString()));if(change.note)item.append(el('p',change.note));log.append(item);}body.append(log);}
  }catch(error){if(dialog.open)showError(body,error,load);}
 };load();return dialog;
}
export function openDailyTotalEditor({call,date,alliance,server,calculated,onSaved}){
 const view=createEditor('Final Daily Total',alliance+' · '+date),{dialog,body}=view;
 const load=async()=>{
  try{const data=await request(call,'hub-content-list',{operation:'week',date});if(!dialog.open)return;
   const current=data.finals?.find(f=>f.date===date&&String(f.server)===String(server)&&f.alliance.toLowerCase()===alliance.toLowerCase());body.replaceChildren();
   const overview=el('div');overview.className='vs-editor-calculated';overview.append(el('span','Calculated From Player Scores'),el('strong',format(calculated)));body.append(overview);
   const save=async(score,reason)=>{await request(call,'hub-content-save',{operation:'save-total',date,alliance,server:String(server),score,reason,revision:current?.revision||0});await onSaved?.();};
   scoreForm({...view,score:current?.score??calculated,label:'Final Alliance Score',description:'Use the final total shown in-game. It updates the comparison and leaves individual player scores unchanged.',onSave:save,onReset:save});
   if(current?.updatedAt)body.append(el('small','Last updated '+new Date(current.updatedAt).toLocaleString()+' · '+current.updatedBy));
  }catch(error){if(dialog.open)showError(body,error,load);}
 };load();return dialog;
}


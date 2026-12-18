import {ABSENCE_REASONS,MAX_ABSENCE_NOTES,serverDay,absenceStatus,absencesForDay,validateAbsence,absenceRange} from './member-absences-core.mjs?v=server-utc2-1';
export {serverDay,absenceStatus,absencesForDay,absenceRange} from './member-absences-core.mjs?v=server-utc2-1';

const el=(tag,text)=>{const node=document.createElement(tag);if(text!=null)node.textContent=text;return node;};
const statusLabels={away:'Away Now',upcoming:'Upcoming',past:'Past',cancelled:'Cancelled',unknown:'Dates Unavailable'};
let sharedStore=null;

export function createAbsenceStore(call){
 if(sharedStore){sharedStore.setCall(call);return sharedStore;}
 let invoke=call,records=[],recorders=[],canEdit=false,ready=false,error='',pending=null,request=0;
 const listeners=new Set();
 const notify=()=>{for(const listener of [...listeners]){try{listener(store);}catch(err){console.warn('Absence view could not refresh',err);}}};
 const store={
  setCall(next){if(typeof next==='function')invoke=next;},
  clear(){request++;pending=null;records=[];recorders=[];canEdit=false;ready=false;error='';notify();},
  get records(){return records;},get recorders(){return recorders;},get canEdit(){return canEdit;},get ready(){return ready;},get loading(){return !!pending;},get error(){return error;},
  subscribe(listener){listeners.add(listener);return ()=>listeners.delete(listener);},
  forPlayer(key,date=serverDay()){return absencesForDay(records,key,date);},
  history(key){return records.filter(record=>String(record.playerKey)===String(key)).sort((a,b)=>b.start.localeCompare(a.start)||String(b.id).localeCompare(String(a.id)));},
  async load(options={}){
   const force=options===true||options.force===true;
   if(pending)return pending;if(ready&&!force)return store;
   const id=++request;error='';
   pending=Promise.resolve().then(async()=>{try{
    if(typeof invoke!=='function')throw Error('Sign in to load member availability.');
    const result=await invoke({action:'hub-content-list',kind:'member-absences'});
    if(result?.error)throw Error(result.error);
    if(!Array.isArray(result?.records)||!Array.isArray(result?.recorders))throw Error('Availability could not be verified.');
    if(id!==request)return store;
    records=result.records;recorders=result.recorders;canEdit=result.canEdit===true;ready=true;
   }catch(err){if(id===request)error=err.message||'Availability is unavailable.';}finally{if(id===request){pending=null;notify();}}return store;});
   notify();return pending;
  },
  refresh(){return store.load({force:true});},
  async save(input){
   if(!ready||error)throw Error('Reload availability before saving.');
   if(!canEdit)throw Error('You do not have access to edit member absences.');
   const draft=validateAbsence(input,{records,recorders});
   const result=await invoke({action:'hub-content-save',kind:'member-absences',operation:'save',...draft});
   return accept(result,draft.playerKey);
  },
  async cancel(record){
   if(!ready||error)throw Error('Reload availability before cancelling.');
   if(!canEdit)throw Error('You do not have access to edit member absences.');
   const result=await invoke({action:'hub-content-save',kind:'member-absences',operation:'cancel',id:record.id,revision:record.revision,playerKey:record.playerKey});
   return accept(result,record.playerKey);
  }
 };
 function accept(result,key){
  if(result?.error)throw Error(result.error);
  const record=result?.record;
  if(result?.ok!==true||!record?.id||String(record.playerKey)!==String(key)||!Number.isSafeInteger(Number(record.revision))||Number(record.revision)<1)throw Error('The saved absence could not be verified. Reload before retrying.');
  // A list requested before this mutation must not replace the newly saved record.
  request++;pending=null;records=records.filter(item=>item.id!==record.id).concat(record);error='';notify();
  window.dispatchEvent(new CustomEvent('nova-member-absences-updated',{detail:{playerKey:record.playerKey,id:record.id}}));
  return record;
 }
 sharedStore=store;return store;
}
export const configureAbsences=createAbsenceStore;
export const getAbsenceStore=()=>sharedStore;

function calendarIcon(){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.7');svg.setAttribute('aria-hidden','true');
 for(const [tag,attrs] of [['rect',{x:3,y:5,width:18,height:16,rx:3}],['path',{d:'M7 3v4M17 3v4M3 11h18M8 15h2M14 15h2'}]]){const shape=document.createElementNS(ns,tag);for(const [name,value] of Object.entries(attrs))shape.setAttribute(name,value);svg.append(shape);}return svg;
}
function describeAvailability(member,store){
 if(store.error)return {label:'Unavailable',state:'error',title:'Availability could not be refreshed. Open to retry.'};
 if(!store.ready)return {label:'',state:'loading',title:'Loading member availability…'};
 const history=store.history(member.key),active=history.find(record=>absenceStatus(record)==='away'),next=history.filter(record=>absenceStatus(record)==='upcoming').sort((a,b)=>a.start.localeCompare(b.start))[0],record=active||next;
 return record?{label:active?'Away':'Upcoming',state:active?'away':'upcoming',title:absenceRange(record)}:{label:'',state:'available',title:'Set availability dates'};
}
export function createAbsenceControl({member,store=getAbsenceStore(),onChanged,renderLabel}={}){
 const control=el('button');control.type='button';control.className='member-absence-control';
 if(!store){control.disabled=true;control.title='Availability is not connected';control.append(calendarIcon());return control;}
 const paint=node=>{const view=describeAvailability(member,store);node.dataset.state=view.state;node.replaceChildren(calendarIcon());node.title=view.title;if(renderLabel)return renderLabel(node,view,store.canEdit);if(view.label)node.append(el('span',view.label));node.setAttribute('aria-label',view.label==='Away'?`${member.name} is away: ${view.title}. Manage availability`:`Manage availability for ${member.name}. ${view.title}`);};
 paint(control);control.onclick=()=>openAbsenceEditor({member,store,onSaved:onChanged});
 const reference=new WeakRef(control);let wasConnected=false;
 const unsubscribe=store.subscribe(()=>{const node=reference.deref();if(!node||(wasConnected&&!node.isConnected)){unsubscribe();return;}wasConnected ||= node.isConnected;paint(node);});
 queueMicrotask(()=>{wasConnected=control.isConnected;});store.load();
 return control;
}
export const absenceBadge=(member,store,onChanged)=>createAbsenceControl({member,store,onChanged});

export async function openAbsenceEditor({member,store=getAbsenceStore(),onSaved}={}){
 if(!member?.key||!store)return;
 const dialog=el('dialog');dialog.className='member-absence-dialog';dialog.setAttribute('aria-label',`Availability for ${member.name}`);
 const heading=el('header'),identity=el('div'),avatar=el('span',String(member.name||'?').slice(0,2).toUpperCase()),titles=el('div'),eyebrow=el('small','NVSP · MEMBER AVAILABILITY'),name=el('h2',member.name),close=el('button','×');
 avatar.className='ma-avatar';titles.append(eyebrow,name);identity.className='ma-identity';identity.append(avatar,titles);close.type='button';close.className='ma-close';close.setAttribute('aria-label','Close availability');heading.append(identity,close);
 const body=el('div');body.className='ma-body';const feedback=el('p');feedback.className='ma-feedback';feedback.setAttribute('role','status');
 const foot=el('footer');foot.className='ma-foot';foot.append(el('span','Leadership Only'),el('span','Attendance Decisions Stay Manual'));
 dialog.append(heading,body,feedback,foot);document.body.append(dialog);
 let busy=false,selected=null;
 async function notifySaved(record){try{await onSaved?.(record);}catch(err){console.warn('The absence was saved, but a surrounding view could not refresh',err);}}
 const dismiss=()=>{if(!busy)dialog.close();};close.onclick=dismiss;dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});dialog.addEventListener('close',()=>dialog.remove());
 function setBusy(value){busy=value;close.disabled=value;body.querySelectorAll('input,select,textarea,button').forEach(node=>node.disabled=value||node.dataset.readonly==='true');}
 function pickInitial(){const history=store.history(member.key);selected=history.find(record=>absenceStatus(record)==='away')||history.filter(record=>absenceStatus(record)==='upcoming').sort((a,b)=>a.start.localeCompare(b.start))[0]||null;}
 async function reload(){body.replaceChildren(el('p','Loading availability…'));await store.refresh();if(!dialog.isConnected)return;pickInitial();draw();}
 function draw(){
  body.replaceChildren();
  if(store.error||!store.ready){const empty=el('div');empty.className='ma-empty';empty.append(el('h3','Availability Unavailable'),el('p',store.error||'Member availability has not loaded.'));const retry=el('button','Try Again');retry.type='button';retry.onclick=reload;empty.append(retry);body.append(empty);return;}
  const title=el('div');title.className='ma-section-heading';const label=el('h3',selected?'Edit Absence':'Add Absence'),pill=el('span',selected?statusLabels[absenceStatus(selected)]:'New');pill.className='ma-state';pill.dataset.state=selected?absenceStatus(selected):'new';title.append(label,pill);body.append(title);
  if(selected){const fresh=el('button','＋ Add Another Absence');fresh.type='button';fresh.className='ma-add';fresh.disabled=!store.canEdit;fresh.onclick=()=>{selected=null;feedback.textContent='';draw();};body.append(fresh);}
  const form=el('form');form.className='ma-form';const dates=el('div');dates.className='ma-date-pair';
  const field=(text,node)=>{const label=el('label',text);label.append(node);return label;};
  const start=el('input'),end=el('input');start.type=end.type='date';start.value=selected?.start||serverDay();end.value=selected?.end||start.value;start.required=end.required=true;start.setAttribute('aria-label','Away from date');end.setAttribute('aria-label','Away through date');dates.append(field('From',start),field('Through',end));
  const dateHint=el('small','Server dates · Includes the first and last day');dateHint.className='ma-field-hint';
  const reason=el('select');reason.setAttribute('aria-label','Absence reason');for(const text of ABSENCE_REASONS){const option=el('option',text);option.value=text;reason.append(option);}reason.value=selected?.reason||'Vacation';
  const notes=el('textarea');notes.rows=4;notes.maxLength=MAX_ABSENCE_NOTES;notes.value=selected?.notes||'';notes.placeholder=selected?.memberReported?'Shared comments visible to this member…':'Optional context for leadership…';notes.setAttribute('aria-label','Private absence notes');
  const notesHint=el('small');notesHint.className='ma-notes-hint';const count=()=>notesHint.textContent=`${selected?.memberReported?'Shared with this member':'Leadership only'} · ${notes.value.length.toLocaleString()} / 2,000`;notes.oninput=count;count();
  const recorder=el('select');recorder.required=true;recorder.setAttribute('aria-label','Recorded By');const blank=el('option','Choose a leadership member');blank.value='';recorder.append(blank);
  for(const person of store.recorders){const option=el('option',`${person.name} · ${person.rank==='R3'&&person.r3Plus?'R3+':person.rank||'Leadership'}`);option.value=person.key;recorder.append(option);}
  if(selected?.recorderKey&&!store.recorders.some(person=>String(person.key)===String(selected.recorderKey))){const old=el('option',`${selected.recorderName||'Previous recorder'} · ${selected.memberReported?'Member self-report':'No longer eligible'}`);old.value=selected.recorderKey;old.disabled=true;recorder.append(old);}
  recorder.value=selected?.recorderKey||'';
  const info=el('div');info.className='ma-manual-note';info.append(calendarIcon(),el('span','Shows an Away flag across attendance views. Attendance and penalty decisions stay manual.'));
  const actions=el('div');actions.className='ma-form-actions';const save=el('button',selected?'Save Changes':'Save Absence');save.type='submit';save.className='ma-primary';const reset=el('button','Reload Records');reset.type='button';reset.className='ma-text-action';reset.onclick=reload;actions.append(reset,save);
  form.append(dates,dateHint,field('Reason',reason),field('Notes',notes),notesHint,field('Recorded By',recorder),info,actions);body.append(form);
  if(!store.canEdit){form.querySelectorAll('input,select,textarea,button').forEach(node=>{node.disabled=true;node.dataset.readonly='true';});body.append(el('p','Your leadership access allows viewing only.'));}
  if(!store.recorders.length){save.disabled=true;save.dataset.readonly='true';feedback.textContent='No eligible R4, R5 or R3+ recorders are available. Reload after updating the leadership roster.';}
  form.onsubmit=async event=>{event.preventDefault();if(busy)return;const draft={id:selected?.id||null,revision:selected?.revision??0,playerKey:member.key,start:start.value,end:end.value,reason:reason.value,notes:notes.value,recorderKey:recorder.value};
   try{validateAbsence(draft,{records:store.records,recorders:store.recorders});}catch(err){feedback.textContent=err.message;return;}
   setBusy(true);feedback.textContent='Saving absence…';
   try{selected=await store.save(draft);feedback.textContent='Saved. The Away flag is synced; attendance remains unchanged.';draw();await notifySaved(selected);}catch(err){feedback.textContent='Not saved. '+err.message;}finally{setBusy(false);}
  };
  drawHistory();
 }
 function drawHistory(){
  const history=store.history(member.key),section=el('details');section.className='ma-history';section.open=history.length>0;section.append(el('summary',`Saved Absences (${history.length})`));
  if(!history.length)section.append(el('p','No absences recorded for this member.'));
  for(const record of history){const card=el('article');card.className='ma-history-entry';const line=el('div');line.className='ma-history-heading';line.append(el('strong',absenceRange(record)));const tag=el('span',statusLabels[absenceStatus(record)]);tag.className='ma-state';tag.dataset.state=absenceStatus(record);line.append(tag);card.append(line,el('span',record.reason));
   if(record.notes){const notes=el('p',record.notes);notes.className='ma-saved-notes';card.append(notes);}
   card.append(el('small','Recorded By '+(record.recorderName||store.recorders.find(p=>String(p.key)===String(record.recorderKey))?.name||'Leadership')));
   if(store.canEdit&&!record.cancelled){const actions=el('div');actions.className='ma-history-actions';const edit=el('button','Edit'),cancel=el('button','Cancel Absence');edit.type=cancel.type='button';edit.className=cancel.className='ma-text-action';edit.onclick=()=>{selected=record;feedback.textContent='';draw();body.scrollTop=0;};let confirming=false;
    cancel.onclick=async()=>{if(!confirming){confirming=true;cancel.textContent='Confirm Cancellation';return;}setBusy(true);feedback.textContent='Cancelling absence…';try{const cancelled=await store.cancel(record);if(selected?.id===record.id)selected=null;draw();feedback.textContent='Absence cancelled. Attendance records were not changed.';await notifySaved(cancelled);}catch(err){feedback.textContent='Not cancelled. '+err.message;confirming=false;cancel.textContent='Cancel Absence';}finally{setBusy(false);}};actions.append(edit,cancel);card.append(actions);
   }section.append(card);
  }body.append(section);
 }
 body.append(el('p','Loading availability…'));dialog.showModal();await store.load();if(!dialog.isConnected)return;pickInitial();draw();
}

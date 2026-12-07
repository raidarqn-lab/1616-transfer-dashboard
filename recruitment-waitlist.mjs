import {requestOrder,selectWaitlist,movePriority,mutationSignature,entryDraft,entryValues,snapshotIsValid,formatRequestDate,playerSummary} from './recruitment-waitlist-core.mjs?v=folio-20261207';

const node = (tag,text,className) => {const element=document.createElement(tag);if(text!=null)element.textContent=text;if(className)element.className=className;return element;};
const button = (text,handler,className='rw-button') => {const element=node('button',text,className);element.type='button';element.onclick=handler;return element;};
const field = (label,input) => {const wrapper=node('label',null,'rw-field');wrapper.append(node('span',label),input);return wrapper;};
const statusLabel = {waiting:'Waiting',joined:'Joined NvSP',withdrawn:'Withdrawn'};
const shortDate = value => new Date(value).toLocaleString(undefined,{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});

export function setupRecruitmentWaitlist({call}) {
  const root=document.getElementById('recruitment-waitlist');
  if(!root || root.dataset.initialized)return;
  root.dataset.initialized='true';root.classList.add('recruitment-waitlist');
  let entries=[],priorityOrder=[],orderRevision=0,canEdit=false,loaded=false,loading=false,busy=false,mode='request',archived=false,query='',selected=null,adding=null,dragged=null,focusAfterDraw=null;
  const drafts=new Map(),noteDrafts=new Map(),tickets=new Map(),allNotes=new Set();
  const toolbar=node('div',null,'rw-toolbar'),switches=node('div',null,'rw-switch');switches.setAttribute('role','group');switches.setAttribute('aria-label','Waitlist order');
  const requestButton=button('Request Order',()=>setMode('request')),priorityButton=button('Priority Order',()=>setMode('priority'));
  switches.append(requestButton,priorityButton);
  const utilities=node('div',null,'rw-utilities'),search=node('input');search.type='search';search.placeholder='Find a player';search.setAttribute('aria-label','Search recruitment waitlist');search.className='rw-search';
  const archiveButton=button('Archived',()=>{archived=!archived;selected=null;draw();}),refresh=button('Refresh',load),add=button('Add Request',()=>{if(adding){newSlot.querySelector('input')?.focus();return;}adding={...entryDraft(),id:crypto.randomUUID()};drawNew();},'rw-button rw-primary');
  utilities.append(search,archiveButton,refresh,add);toolbar.append(switches,utilities);
  const summary=node('p',null,'rw-summary'),feedback=node('p',null,'rw-feedback'),newSlot=node('div',null,'rw-new-slot'),list=node('div',null,'rw-list');
  feedback.setAttribute('role','status');feedback.setAttribute('aria-live','polite');
  root.replaceChildren(toolbar,summary,feedback,newSlot,list);
  search.oninput=()=>{query=search.value;draw();};
  const report=(text,error=false)=>{feedback.textContent=text;feedback.classList.toggle('rw-error',error);};
  const editable=()=>loaded&&canEdit&&!busy&&!loading;
  function rememberFocus(){const focused=document.activeElement;if(list.contains(focused)){const card=focused.closest('.rw-card');if(card)focusAfterDraw={id:card.dataset.id,label:focused.getAttribute('aria-label'),name:focused.name,text:focused.textContent};}}
  function updateControls(){
    root.setAttribute('aria-busy',String(busy||loading));
    root.querySelectorAll('button,input,select,textarea').forEach(control=>{control.disabled=(busy||loading)||control.dataset.unavailable==='true'||(control.dataset.edit==='true'&&!canEdit);});
    add.disabled=!editable();
    if(!busy&&!loading&&focusAfterDraw){const remembered=focusAfterDraw;focusAfterDraw=null;const card=[...list.querySelectorAll('.rw-card')].find(item=>item.dataset.id===remembered.id);const control=card&&[...card.querySelectorAll('button,input,select,textarea')].find(item=>!item.disabled&&(!item.closest('.rw-expansion')||card.classList.contains('is-open'))&&(remembered.label?item.getAttribute('aria-label')===remembered.label:remembered.name?item.name===remembered.name:item.textContent===remembered.text));(control||card?.querySelector('.rw-player-toggle'))?.focus({preventScroll:true});}
  }
  async function invoke(body){const result=await call(body);if(result?.error){const error=Error(result.error);error.confirmed=true;throw error;}return result;}
  function accept(result){
    if(!snapshotIsValid(result))throw Error('The saved waitlist could not be verified. Retry the same action.');
    entries=result.entries;priorityOrder=result.priorityOrder;orderRevision=Number(result.orderRevision);canEdit=result.canEdit===true;loaded=true;
    for(const [id,draft] of drafts){const entry=entries.find(item=>item.id===id);if(!draft.dirty){drafts.delete(id);continue;}draft.stale=!!entry&&Number(entry.revision)!==Number(draft.revision);}
  }
  function setMode(next){mode=next;archived=false;draw();}
  function draftFor(entry){if(!drafts.has(entry.id))drafts.set(entry.id,{...entryDraft(entry),dirty:false});return drafts.get(entry.id);}
  function nextTicket(key,payload){
    // The same visible intent keeps its original revision and mutation ID after an uncertain response.
    const signature=mutationSignature(payload),old=tickets.get(key);
    if(old?.signature===signature)return old.body;
    const body={action:'hub-content-save',kind:'recruitment-waitlist',alliance:'NvSP',...payload,mutationId:crypto.randomUUID()};tickets.set(key,{signature,body});return body;
  }
  async function mutate(key,payload,onSaved,message){
    if(!editable())return;
    rememberFocus();busy=true;updateControls();report('Saving…');
    try{const result=await invoke(nextTicket(key,payload));accept(result);tickets.delete(key);onSaved?.();draw();report(message);}
    catch(error){if(error.confirmed)tickets.delete(key);if(payload.operation==='reorder')draw();report(`Not saved. ${error.message} Your draft is still here.`,true);}
    finally{busy=false;updateControls();}
  }
  async function load(){
    if(busy||loading)return;loading=true;updateControls();report('Loading the NvSP waitlist…');
    try{accept(await invoke({action:'hub-content-list',kind:'recruitment-waitlist',alliance:'NvSP'}));draw();report('');}
    catch(error){report(`${error.message} Select Refresh to try again.`,true);}
    finally{loading=false;updateControls();}
  }
  function reorder(id,index){
    if(!editable()||archived)return;
    const next=movePriority(priorityOrder,id,index);if(next.join()===priorityOrder.join())return;
    mutate('reorder',{operation:'reorder',orderRevision,priorityOrder:next},null,'Priority order saved. Request dates are unchanged.');
  }
  function resetDraft(id){drafts.delete(id);tickets.delete(`save:${id}`);draw();}
  function formFields(draft,{entry=null}={}){
    const grid=node('div',null,'rw-fields');
    const specs=[['name','Player Name','text',120],['currentAlliance','Current Alliance','text',80],['server','Server','number'],['hq','HQ','number'],['power','Power (Millions)','number'],['requestDate','Request Made','date']];
    for(const [key,label,type,maxLength] of specs){
      const input=node('input');input.name=key;input.type=type;input.value=draft[key]??'';input.dataset.edit='true';input.required=['name','requestDate'].includes(key);if(maxLength)input.maxLength=maxLength;
      if(type==='number'){input.min=key==='power'?'0.000001':'1';input.step=key==='power'?'any':'1';input.max=key==='server'?'99999':key==='hq'?'100':'1000000';input.placeholder='Optional';}
      if(key==='currentAlliance')input.placeholder='Optional';
      input.addEventListener('input',()=>{draft[key]=input.value;draft.dirty=true;});
      if(entry)input.setAttribute('aria-label',`${label} for ${entry.name}`);
      grid.append(field(label,input));
    }
    return grid;
  }
  function drawNew(){
    newSlot.replaceChildren();if(!adding)return;
    const form=node('form',null,'rw-new'),head=node('div',null,'rw-new-heading'),title=node('h2','Add To Recruitment Waitlist'),cancel=button('Cancel',()=>{tickets.delete(`save:${adding.id}`);adding=null;drawNew();});
    head.append(title,cancel);const fields=formFields(adding),hint=node('p','Only a player name and request date are required.','rw-hint'),actions=node('div',null,'rw-actions'),save=button('Add Request',null,'rw-button rw-primary');save.type='submit';save.dataset.edit='true';actions.append(save);form.append(head,fields,hint,actions);
    form.onsubmit=event=>{event.preventDefault();let values;try{values=entryValues(adding);}catch(error){report(error.message,true);return;}mutate(`save:${adding.id}`,{operation:'save',...values},()=>{selected=values.id;adding=null;drawNew();},`${values.name} added to the waitlist.`);};
    newSlot.append(form);updateControls();
  }
  function moveControls(entry){
    const wrap=node('div',null,'rw-movers'),index=priorityOrder.indexOf(entry.id);
    const up=button('↑',()=>reorder(entry.id,index-1)),down=button('↓',()=>reorder(entry.id,index+1));
    up.setAttribute('aria-label',`Move ${entry.name} up`);down.setAttribute('aria-label',`Move ${entry.name} down`);up.title='Move up';down.title='Move down';
    up.dataset.edit=down.dataset.edit='true';up.dataset.unavailable=String(index<=0);down.dataset.unavailable=String(index<0||index===priorityOrder.length-1);wrap.append(up,down);return wrap;
  }
  function toggle(entry,card,toggle,content){
    const opening=selected!==entry.id;selected=opening?entry.id:null;
    for(const candidate of list.querySelectorAll('.rw-card')){
      const active=candidate.dataset.id===selected;candidate.classList.toggle('is-open',active);candidate.querySelector('.rw-player-toggle').setAttribute('aria-expanded',String(active));const detail=candidate.querySelector('.rw-expansion');detail.inert=!active;detail.setAttribute('aria-hidden',String(!active));
    }
  }
  function details(entry){
    const container=node('div',null,'rw-detail'),identity=node('div',null,'rw-identity-detail'),draft=draftFor(entry),form=node('form',null,'rw-edit-form'),heading=node('div',null,'rw-detail-heading');
    heading.append(node('h3','Request Details'));
    if(entry.status==='waiting')heading.append(node('span',`Priority #${priorityOrder.indexOf(entry.id)+1}`,'rw-priority'));
    else heading.append(node('span',statusLabel[entry.status],'rw-priority'));
    form.append(heading);
    if(draft.stale){
      const conflict=node('div',null,'rw-conflict');conflict.append(node('p','This request changed while you were editing. Compare the latest saved details before choosing what to keep.'));
      const comparison=node('details'),summary=node('summary','Compare Saved Details'),saved=entryDraft(entry),rows=node('dl');comparison.append(summary,rows);
      for(const [key,label] of [['name','Player Name'],['currentAlliance','Alliance'],['server','Server'],['hq','HQ'],['power','Power (Millions)'],['requestDate','Request Made']]){if(String(saved[key])===String(draft[key]))continue;rows.append(node('dt',label),node('dd',`Saved: ${saved[key]||'—'} · Your edit: ${draft[key]||'—'}`));}
      if(!rows.children.length)rows.append(node('dd','The player details match. Another part of the request, such as its notes or status, was updated.'));
      const keep=button('Keep My Edits',()=>{draft.revision=entry.revision;draft.stale=false;tickets.delete(`save:${entry.id}`);draw();report('Your edits are ready to save against the latest request.');});keep.dataset.edit='true';conflict.append(comparison,keep);form.append(conflict);
    }
    form.append(formFields(draft,{entry}));
    const actions=node('div',null,'rw-actions'),cancel=button(draft.stale?'Use Latest Details':'Reset Changes',()=>resetDraft(entry.id)),save=button('Save Details',null,'rw-button rw-primary');save.type='submit';save.dataset.edit='true';save.dataset.unavailable=String(!!draft.stale);cancel.dataset.edit='true';actions.append(cancel,save);form.append(actions);
    form.onsubmit=event=>{event.preventDefault();if(draft.stale){report('Review the latest details before saving your edits.',true);return;}let values;try{values=entryValues(draft);}catch(error){report(error.message,true);return;}mutate(`save:${entry.id}`,{operation:'save',...values},()=>drafts.delete(entry.id),'Request details saved.');};
    identity.append(form);
    const management=node('div',null,'rw-management');
    if(entry.status==='waiting'){
      const position=node('select');position.dataset.edit='true';position.setAttribute('aria-label',`Priority position for ${entry.name}`);
      priorityOrder.forEach((id,index)=>{const option=node('option',String(index+1));option.value=String(index);option.selected=id===entry.id;position.append(option);});
      position.onchange=()=>reorder(entry.id,Number(position.value));management.append(field('Priority Position',position));
      const resolve=node('div',null,'rw-complete');resolve.append(node('span','Finish Request','rw-field-label'));
      const joined=button('Joined NvSP',()=>archive(entry,'joined')),withdrawn=button('Withdrawn',()=>archive(entry,'withdrawn'));joined.dataset.edit=withdrawn.dataset.edit='true';resolve.append(joined,withdrawn);management.append(resolve);
    }else{const restore=button('Return To Waitlist',()=>{if(hasUnsaved(entry))return;mutate(`restore:${entry.id}`,{operation:'restore',id:entry.id,revision:entry.revision},()=>{archived=false;drafts.delete(entry.id);},`${entry.name} returned to the waitlist.`);});restore.dataset.edit='true';management.append(restore,node('p','Restored requests keep their original request date and return at the end of Priority Order.','rw-hint'));}
    identity.append(management,node('p',`Added ${shortDate(entry.createdAt)}${entry.updatedAt!==entry.createdAt ? ` · Updated ${shortDate(entry.updatedAt)}` : ''}`,'rw-audit'));
    const notes=node('div',null,'rw-notes'),notesHeader=node('div',null,'rw-detail-heading');notesHeader.append(node('h3','Leadership Notes'),node('span',String(entry.notes.length),'rw-note-count'));notes.append(notesHeader);
    const history=node('div',null,'rw-note-history');const visibleNotes=allNotes.has(entry.id)?entry.notes:entry.notes.slice(-3);
    if(!visibleNotes.length)history.append(node('p','No notes yet.','rw-hint'));
    for(const note of visibleNotes){const item=node('article',null,'rw-note');const meta=node('div',null,'rw-note-meta'),time=node('time',shortDate(note.createdAt));time.dateTime=note.createdAt;meta.append(node('strong',note.author||'Leadership'),time);item.append(meta,node('p',note.body));history.append(item);}
    notes.append(history);
    if(entry.notes.length>3){const more=button(allNotes.has(entry.id)?'Show Recent Notes':`View All ${entry.notes.length} Notes`,()=>{allNotes.has(entry.id)?allNotes.delete(entry.id):allNotes.add(entry.id);draw();},'rw-text-button');notes.append(more);}
    const compose=node('form',null,'rw-compose'),textarea=node('textarea');textarea.name='note';textarea.rows=3;textarea.maxLength=2000;textarea.required=true;textarea.placeholder='Add context, follow-up, or a conversation note…';textarea.setAttribute('aria-label',`New note for ${entry.name}`);textarea.dataset.edit='true';textarea.value=noteDrafts.get(entry.id)||'';textarea.oninput=()=>noteDrafts.set(entry.id,textarea.value);
    const addNote=button('Add Note',null,'rw-button');addNote.type='submit';addNote.dataset.edit='true';compose.append(textarea,addNote);
    compose.onsubmit=event=>{event.preventDefault();const body=textarea.value.trim();if(!body)return;mutate(`note:${entry.id}`,{operation:'note',id:entry.id,revision:entry.revision,body},()=>{noteDrafts.delete(entry.id);const saved=entries.find(item=>item.id===entry.id);const old=drafts.get(entry.id);if(old&&!old.dirty)drafts.delete(entry.id);else if(old&&saved&&Number(old.revision)===Number(entry.revision)){old.revision=saved.revision;old.stale=false;}},'Leadership note saved.');};
    notes.append(compose);container.append(identity,notes);return container;
  }
  function hasUnsaved(entry){if(drafts.get(entry.id)?.dirty||noteDrafts.get(entry.id)?.trim()){report('Save or reset the player’s detail edits and finish their note before changing the request status.',true);return true;}return false;}
  function archive(entry,status){if(hasUnsaved(entry))return;mutate(`archive:${entry.id}`,{operation:'archive',id:entry.id,revision:entry.revision,status},()=>{drafts.delete(entry.id);selected=null;},`${entry.name} marked ${statusLabel[status].toLowerCase()}. The request and notes remain in Archived.`);}
  function card(entry,asked){
    const article=node('article',null,'rw-card');article.dataset.id=entry.id;article.classList.toggle('is-open',selected===entry.id);
    const row=node('div',null,'rw-row'),toggleButton=button(null,null,'rw-player-toggle'),position=node('span',String(mode==='priority'&&!archived?priorityOrder.indexOf(entry.id)+1:asked.get(entry.id)||'—'),'rw-position');
    position.setAttribute('aria-label',`${mode==='priority'&&!archived?'Priority':'Request'} position ${position.textContent}`);
    const initials=Array.from(entry.name.trim()).slice(0,2).join('').toLocaleUpperCase(),avatar=node('span',initials,'rw-avatar');avatar.setAttribute('aria-hidden','true');
    const who=node('span',null,'rw-who');who.append(node('strong',entry.name,'rw-name'),node('span',playerSummary(entry),'rw-player-meta'));
    const end=node('span',null,'rw-date-rail');end.append(node('time',formatRequestDate(entry.requestDate)),node('span',`${entry.notes.length} ${entry.notes.length===1?'Note':'Notes'}${archived ? ` · ${statusLabel[entry.status]}`:''}`));end.querySelector('time').dateTime=entry.requestDate;
    const chevron=node('span',null,'rw-chevron');chevron.setAttribute('aria-hidden','true');toggleButton.append(position,avatar,who,end,chevron);toggleButton.setAttribute('aria-expanded',String(selected===entry.id));toggleButton.setAttribute('aria-controls',`rw-details-${entry.id}`);row.append(toggleButton);
    if(mode==='priority'&&!archived){row.append(moveControls(entry));row.draggable=canEdit;row.addEventListener('dragstart',event=>{if(!editable()||event.target.closest('input,select,textarea')){event.preventDefault();return;}dragged=entry.id;event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',entry.id);article.classList.add('is-dragging');});row.addEventListener('dragend',()=>{dragged=null;list.querySelectorAll('.is-drop-target,.is-dragging').forEach(item=>item.classList.remove('is-drop-target','is-dragging'));});article.addEventListener('dragover',event=>{if(!dragged||dragged===entry.id||!editable())return;event.preventDefault();event.dataTransfer.dropEffect='move';article.classList.add('is-drop-target');});article.addEventListener('dragleave',event=>{if(!article.contains(event.relatedTarget))article.classList.remove('is-drop-target');});article.addEventListener('drop',event=>{event.preventDefault();const id=dragged;dragged=null;article.classList.remove('is-drop-target');if(id&&priorityOrder.includes(id))reorder(id,priorityOrder.indexOf(entry.id));});}
    const expansion=node('div',null,'rw-expansion');expansion.id=`rw-details-${entry.id}`;expansion.inert=selected!==entry.id;expansion.setAttribute('aria-hidden',String(selected!==entry.id));const clip=node('div',null,'rw-expansion-inner');clip.append(details(entry));expansion.append(clip);toggleButton.onclick=()=>toggle(entry,article,toggleButton,expansion);article.append(row,expansion);return article;
  }
  function draw(){
    rememberFocus();
    const oldPositions=new Map([...list.querySelectorAll('.rw-card')].map(item=>[item.dataset.id,item.getBoundingClientRect().top]));
    requestButton.setAttribute('aria-pressed',String(mode==='request'&&!archived));priorityButton.setAttribute('aria-pressed',String(mode==='priority'&&!archived));archiveButton.setAttribute('aria-pressed',String(archived));
    const waiting=entries.filter(entry=>entry.status==='waiting'),visible=selectWaitlist(entries,priorityOrder,{mode,archived,query});
    summary.textContent=archived?`${entries.length-waiting.length} archived · Requests and notes kept for reference`:`${waiting.length} waiting · ${mode==='request'?'Oldest request first':'Custom priority · Drag cards or use the move controls'}`;
    list.replaceChildren();if(!loaded){summary.textContent='';return;}
    if(!visible.length){const empty=node('div',null,'rw-empty');empty.append(node('h2',query?'No Matching Players':archived?'No Archived Requests':'The Waitlist Is Ready'),node('p',query?'Try another player, alliance, or server.':archived?'Joined and withdrawn requests will stay here for reference.':'Add the first request to join NvSP. Cards will expand for details and leadership notes.'));list.append(empty);}
    else{const asked=new Map(requestOrder(waiting).map((entry,index)=>[entry.id,index+1]));for(const entry of visible)list.append(card(entry,asked));}
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches){list.querySelectorAll('.rw-card').forEach(item=>{const old=oldPositions.get(item.dataset.id),delta=old==null?0:old-item.getBoundingClientRect().top;if(Math.abs(delta)>1&&Math.abs(delta)<800)item.animate([{transform:`translateY(${delta}px)`},{transform:'translateY(0)'}],{duration:220,easing:'cubic-bezier(.2,.8,.2,1)'});});}
    updateControls();
  }
  window.addEventListener('nova-recruitment-open',()=>{if(!loaded)load();});
  window.addEventListener('beforeunload',event=>{if(busy||adding||[...drafts.values()].some(draft=>draft.dirty)||[...noteDrafts.values()].some(Boolean)){event.preventDefault();event.returnValue='';}});
  draw();updateControls();
  return {load};
}

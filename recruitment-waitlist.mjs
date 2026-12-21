import {banner,monogram} from './admin-directory.mjs?v=1';
import {showPlayerPortrait} from './roster-photo.mjs?v=2';
import {requestOrder,selectWaitlist,movePriority,mutationSignature,entryDraft,entryValues,snapshotIsValid,formatRequestDate,playerSummary,contactMatchDetails,duplicateWaitingEntry,contactsResultIsValid} from './recruitment-waitlist-core.mjs?v=manual-20261207';

const node = (tag,text,className) => {const element=document.createElement(tag);if(text!=null)element.textContent=text;if(className)element.className=className;return element;};
const button = (text,handler,className='rw-button') => {const element=node('button',text,className);element.type='button';element.onclick=handler;return element;};
const field = (label,input) => {const wrapper=node('label',null,'rw-field');wrapper.append(node('span',label),input);return wrapper;};
const statusLabel = {waiting:'Waiting',joined:'Joined NvSP',withdrawn:'Withdrawn'};
const shortDate = value => !Number.isFinite(Date.parse(value))?'—':new Date(value).toLocaleString(document.documentElement.lang||'en',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});

export function setupRecruitmentWaitlist({call,firstRead,openProfile}) {
  const root=document.getElementById('recruitment-waitlist');
  if(!root || root.dataset.initialized)return;
  root.removeAttribute('role');root.dataset.initialized='true';root.classList.add('recruitment-waitlist');
  let entries=[],priorityOrder=[],orderRevision=0,canEdit=false,canManagePrivacy=false,loaded=false,loading=false,busy=false,mode='request',archived=false,query='',selected=null,adding=null,dragged=null,focusAfterDraw=null;
  const drafts=new Map(),noteDrafts=new Map(),tickets=new Map(),allNotes=new Set();
  const toolbar=node('div',null,'rw-toolbar'),switches=node('div',null,'rw-switch');switches.setAttribute('role','group');switches.setAttribute('aria-label','Waitlist order');
  const requestButton=button('Request Order',()=>setMode('request')),priorityButton=button('Priority Order',()=>setMode('priority'));
  switches.append(requestButton,priorityButton);
  const utilities=node('div',null,'rw-utilities'),search=node('input');search.type='search';search.placeholder='Find a player';search.setAttribute('aria-label','Search recruitment waitlist');search.className='rw-search';
  const archiveButton=button('Archived',()=>{archived=!!stage||!archived;stage='';selected=null;draw();}),refresh=button('Refresh',load),add=button('Add Request',()=>{if(adding){newSlot.querySelector('input')?.focus();return;}adding={...entryDraft(),id:crypto.randomUUID()};drawNew();newSlot.querySelector('input')?.focus();},'rw-button rw-primary');
  utilities.append(search,archiveButton,refresh);toolbar.append(switches,utilities);
  const summary=node('p',null,'rw-summary'),feedback=node('p',null,'rw-feedback'),newSlot=node('div',null,'rw-new-slot'),list=node('div',null,'rw-list');
  feedback.setAttribute('role','status');feedback.setAttribute('aria-live','polite');
  root.classList.add('ad-ui');
  root.innerHTML=banner('Recruitment Waitlist','');
  add.classList.add('primary');root.querySelector('.ad-actions').append(add);
  let stage='';
  const counts=node('div',null,'rw-counts');
  for(const [key,text] of Object.entries(statusLabel)){
    const item=button(null,()=>{
      stage=key==='waiting'?'':key;
      archived=key!=='waiting';
      selected=null;
      draw();
    },'rw-stage');
    item.append(node('span',text));
    const value=node('strong','—');
    value.dataset.stage=key;
    item.prepend(value);
    counts.append(item);
  }
  root.append(counts,toolbar,summary,feedback,newSlot,list);
  search.oninput=()=>{query=search.value;draw();};
  const report=(text,error=false)=>{feedback.textContent=text;feedback.classList.toggle('rw-error',error);};
  const editable=()=>loaded&&canEdit&&!busy&&!loading;
  function rememberFocus(){const focused=document.activeElement;if(list.contains(focused)){const card=focused.closest('.rw-card');if(card)focusAfterDraw={id:card.dataset.id,label:window.NovaHubI18n?.attributeSource(focused,'aria-label')||focused.getAttribute('aria-label'),name:focused.name,text:window.NovaHubI18n?.source(focused)||focused.textContent};}}
  function updateControls(){
    root.setAttribute('aria-busy',String(busy||loading));
    root.querySelectorAll('button,input,select,textarea').forEach(control=>{control.disabled=(busy||loading)||control.dataset.unavailable==='true'||(control.dataset.edit==='true'&&!canEdit);});
    add.disabled=!editable();
    if(!busy&&!loading&&focusAfterDraw){const remembered=focusAfterDraw;focusAfterDraw=null;const card=[...list.querySelectorAll('.rw-card')].find(item=>item.dataset.id===remembered.id);const control=card&&[...card.querySelectorAll('button,input,select,textarea')].find(item=>!item.disabled&&(!item.closest('.rw-expansion')||card.classList.contains('is-open'))&&(remembered.label?item.getAttribute('aria-label')===remembered.label:remembered.name?item.name===remembered.name:item.textContent===remembered.text));(control||card?.querySelector('.rw-player-toggle'))?.focus({preventScroll:true});}
  }
  function checked(result){if(result?.error){const error=Error(result.error);error.confirmed=true;throw error;}return result;}
  async function invoke(body){return checked(await call(body));}
  let updated=0,readVersion=0,checking=false;
  const hasNewMask=result=>result.entries.some(e=>e.masked&&!entries.some(old=>old.id===e.id&&old.masked));
  function accept(result){
    if(!snapshotIsValid(result))throw Error('The saved waitlist could not be verified. Retry the same action.');
    updated=Date.now();readVersion++;
    canManagePrivacy=result.canManagePrivacy===true;
    if(hasNewMask(result)){
      report('');query='';search.value='';focusAfterDraw=null;
      // Clear contact picker state too, including in-flight selections.
      for(const draft of [...drafts.values(),adding]){
        if(!draft||draft.entryMode!=='contact')continue;
        delete draft.contactQuery;
        if(draft.contact){delete draft.contact;draft.playerKey='';}
      }
      if(adding)drawNew();
    }
    for(const entry of result.entries){
      if(!entry.masked)continue;
      drafts.delete(entry.id);noteDrafts.delete(entry.id);allNotes.delete(entry.id);
      for(const operation of ['save','note','restore','archive'])tickets.delete(operation+':'+entry.id);
    }
    entries=result.entries;priorityOrder=result.priorityOrder;orderRevision=Number(result.orderRevision);canEdit=result.canEdit===true;loaded=true;
    for(const [id,draft] of drafts){const entry=entries.find(item=>item.id===id);if(!draft.dirty){drafts.delete(id);continue;}draft.stale=!!entry&&Number(entry.revision)!==Number(draft.revision);}
  }
  function setMode(next){mode=next;archived=false;stage='';draw();}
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
    const initial=firstRead;firstRead=null;
    try{
      accept(initial?checked(await initial()):await invoke({action:'hub-content-list',kind:'recruitment-waitlist',alliance:'NvSP'}));
      draw();report('');
    }
    catch(error){report(`${error.message} Select Refresh to try again.`,true);}
    finally{
      loading=false;updateControls();
      root.closest('[data-section]')?.removeAttribute('data-list-pending');
    }
  }
  function reorder(id,index){
    if(!editable()||archived)return;
    const next=movePriority(priorityOrder,id,index);if(next.join()===priorityOrder.join())return;
    mutate('reorder',{operation:'reorder',orderRevision,priorityOrder:next},null,'Priority order saved. Request dates are unchanged.');
  }
  function resetDraft(id){drafts.delete(id);tickets.delete(`save:${id}`);draw();}
  function avatarFor(contact){
    const avatar=node('span',null,'rw-avatar');
    showPlayerPortrait(avatar,{key:contact.playerKey,avatarUrl:contact.playerKey&&contact.avatarUrl});
    if(!contact.masked)monogram(avatar,contact.name);
    return avatar;
  }
  function contactIdentity(contact,{match='',selected=false}={}){
    const wrap=node('span',null,selected?'rw-contact-identity rw-selected-contact':'rw-contact-identity'),who=node('span',null,'rw-who');
    who.append(node('strong',contact.name,'rw-name'),node('span',playerSummary(contact),'rw-player-meta'));
    if(match)who.append(node('span',match,'rw-contact-match'));
    wrap.append(avatarFor(contact),who);return wrap;
  }
  function contactPicker(draft,{entry=null,onChange=()=>{}}={}){
    const wrapper=node('div',null,'rw-contact-picker');let version=0,results=[],page=0,hasMore=false,searching=false,term=draft.contactQuery||'';
    const linked=!!entry?.playerKey;
    function currentContact(){return linked?entry:draft.contact;}
    function render(){
      version++;wrapper.replaceChildren();
      const contact=currentContact();
      if((linked||draft.playerKey)&&contact){
        wrapper.append(contactIdentity(contact,{selected:true}));
        const unavailable=linked&&entry.contactAvailable===false;
        const hint=unavailable?'This linked contact is currently unavailable. Saved details are shown; notes and request status remain available.':linked?'Linked to Contacts · Player details update automatically.':'Selected from Contacts · Player details are filled in automatically.';
        wrapper.append(node('p',hint,'rw-hint'));
        if(!linked){const change=button('Choose A Different Contact',()=>{if(!editable())return;draft.playerKey='';delete draft.contact;draft.dirty=true;onChange();render();wrapper.querySelector('input')?.focus();},'rw-text-button');change.dataset.edit='true';wrapper.append(change);}
        return;
      }
      if(entry)wrapper.append(contactIdentity(entry,{selected:true}),node('p','This existing request is kept as recorded. Choose its contact to link the player and update their details.','rw-hint'));
      const line=node('div',null,'rw-contact-search'),input=node('input'),find=button('Find Contact',()=>runSearch(0));input.type='search';input.name='contactSearch';input.autocomplete='off';input.placeholder='Search name, alias, or previous name';input.value=term;input.dataset.edit='true';input.setAttribute('aria-label',entry?`Find contact for ${entry.name}`:'Find a player in Contacts');find.dataset.edit='true';
      const resultList=node('div',null,'rw-contact-results'),message=node('p','Search Contacts and select the correct player.','rw-hint rw-contact-status');message.setAttribute('role','status');message.setAttribute('aria-live','polite');
      resultList.setAttribute('aria-label','Matching contacts');line.append(input,find);wrapper.append(node('span','Player From Contacts','rw-field-label rw-contact-label'),line,message,resultList);
      input.oninput=()=>{term=input.value;draft.contactQuery=term;version++;searching=false;results=[];hasMore=false;resultList.replaceChildren();resultList.removeAttribute('aria-busy');message.textContent='Select Find Contact to search.';find.dataset.unavailable='false';updateControls();};
      input.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();runSearch(0);}};
      function drawResults(){
        resultList.replaceChildren();
        for(const contact of results){
          const alreadyWaiting=(!entry||entry.status==='waiting')&&(duplicateWaitingEntry(entries,contact.playerKey,entry?.id)||contact.waitingEntryId&&contact.waitingEntryId!==entry?.id);
          const choose=button(null,()=>{
            if(!editable())return;
            if((!entry||entry.status==='waiting')&&(duplicateWaitingEntry(entries,contact.playerKey,entry?.id)||contact.waitingEntryId&&contact.waitingEntryId!==entry?.id)){report('This player already has a waiting request. Open their existing request instead.',true);return;}
            version++;draft.entryMode='contact';draft.playerKey=contact.playerKey;draft.contact=contact;draft.dirty=true;onChange();render();wrapper.closest('form')?.querySelector('input[name="requestDate"]')?.focus();
          },'rw-contact-result');choose.dataset.edit='true';choose.dataset.unavailable=String(!!alreadyWaiting);choose.setAttribute('aria-label',`${alreadyWaiting?'Already waiting:':'Select'} ${contact.name}`);
          choose.append(contactIdentity(contact,{match:contactMatchDetails(contact,term)}),node('span',alreadyWaiting?'Already Waiting':'Select','rw-contact-action'));resultList.append(choose);
        }
        if(hasMore){const more=button('More Contacts',()=>runSearch(page+1),'rw-text-button');more.dataset.edit='true';more.dataset.unavailable=String(searching);resultList.append(more);}
        updateControls();
      }
      async function runSearch(nextPage){
        if(!editable()||searching||draft.entryMode!=='contact')return;
        term=input.value.trim();if(term.length>120){message.textContent='Use a shorter name to search.';return;}
        const requestedTerm=term,request=++version;searching=true;find.dataset.unavailable='true';message.textContent='Searching Contacts…';resultList.setAttribute('aria-busy','true');updateControls();
        try{
          const response=await invoke({action:'hub-content-list',kind:'recruitment-waitlist',alliance:'NvSP',operation:'contacts',query:requestedTerm,page:nextPage});
          if(request!==version||!wrapper.isConnected||draft.entryMode!=='contact'||draft.playerKey)return;
          if(!contactsResultIsValid(response)||response.page!==nextPage)throw Error('The contact results could not be verified. Please search again.');
          const combined=nextPage?[...results,...response.contacts]:response.contacts;results=[...new Map(combined.map(contact=>[contact.playerKey,contact])).values()];page=nextPage;hasMore=response.hasMore;
          message.textContent=results.length?`${results.length} ${results.length===1?'contact':'contacts'} found${hasMore?' · More available':''}.`:'No matching contacts. Try a current name, alias, or previous name.';drawResults();
        }catch(error){if(request!==version||!wrapper.isConnected)return;message.textContent=`${error.message} Select Find Contact to retry.`;}
        finally{if(request===version&&wrapper.isConnected){searching=false;find.dataset.unavailable='false';resultList.removeAttribute('aria-busy');drawResults();}}
      }
    }
    render();return wrapper;
  }
  function entryModeChoice(draft,onChange){
    const choice=node('div',null,'rw-switch rw-entry-choice');choice.setAttribute('role','group');choice.setAttribute('aria-label','Request entry method');
    for(const [value,label] of [['contact','From Contacts'],['manual','Manual Entry']]){
      const option=button(label,()=>{if(!editable()||draft.entryMode===value)return;draft.entryMode=value;draft.dirty=true;onChange();});option.dataset.edit='true';option.setAttribute('aria-pressed',String(draft.entryMode===value));choice.append(option);
    }
    return choice;
  }
  function manualFields(draft,{entry=null,onChange=()=>{}}={}){
    const wrapper=node('div',null,'rw-manual-fields');
    const createField=(key,label,type,maxLength)=>{
      const input=node('input');input.name=key;input.type=type;input.value=draft[key]??'';input.dataset.edit='true';input.autocomplete='off';input.setAttribute('aria-label',entry?`${label} for ${entry.name}`:label);
      if(maxLength)input.maxLength=maxLength;
      if(key==='name'){input.required=true;input.placeholder='Enter a name or label';}
      else {input.placeholder='Optional';if(type==='number'){input.min=key==='power'?'0.000001':'1';input.step=key==='power'?'any':'1';input.max=key==='power'?'1000000':'100';}}
      input.oninput=()=>{draft[key]=input.value;draft.dirty=true;onChange();};return field(label,input);
    };
    wrapper.append(createField('name','Name or Confidential Label','text',120),node('p','Use a name or label; no contact record is linked.','rw-hint'));
    const optional=node('details',null,'rw-optional-details');optional.open=draft.manualDetailsOpen??!!(draft.currentAlliance||draft.hq||draft.power);optional.ontoggle=()=>{draft.manualDetailsOpen=optional.open;};
    const content=node('div',null,'rw-manual-grid');content.append(createField('currentAlliance','Current Alliance','text',80),createField('hq','HQ','number'),createField('power','Total Power (Millions)','number'));optional.append(node('summary','Optional Player Details'),content);wrapper.append(optional);return wrapper;
  }
  function draftHasIdentity(draft){return draft.entryMode==='manual'?!!String(draft.name||'').trim():!!draft.playerKey;}
  function identityFields(draft,{entry=null,onChange=()=>{},showChoice=true}={}){
    const wrapper=node('div',null,'rw-identity-fields');
    const render=()=>{
      wrapper.replaceChildren();
      if(showChoice&&!entry?.playerKey)wrapper.append(entryModeChoice(draft,()=>{render();onChange();wrapper.querySelector('input')?.focus();}));
      wrapper.append(draft.entryMode==='manual'&&!entry?.playerKey?manualFields(draft,{entry,onChange}):contactPicker(draft,{entry,onChange}));
      updateControls();
    };
    render();return wrapper;
  }
  function requestDateField(draft,{entry=null}={}){
    const input=node('input');input.name='requestDate';input.type='date';input.value=draft.requestDate;input.required=true;input.dataset.edit='true';input.dataset.unavailable=String(!!entry?.playerKey&&entry.contactAvailable===false);input.setAttribute('aria-label',entry?`Request Made for ${entry.name}`:'Request Made');
    input.oninput=()=>{draft.requestDate=input.value;draft.dirty=true;};return field('Request Made',input);
  }
  function validateDraft(draft,entry=null){
    const values=entryValues(draft);
    if(entry?.playerKey&&(values.entryMode!=='contact'||values.playerKey!==entry.playerKey))throw Error('This request is linked to a different contact. Refresh and use the latest details.');
    if(duplicateWaitingEntry(entries,values.playerKey,entry?.id)&&(!entry||entry.status==='waiting'))throw Error('This player already has a waiting request. Open their existing request instead.');
    return values;
  }
  function privacyControl(draft,entry=null){
    const label=node('label',null,'rw-privacy'),box=node('input'),copy=node('span');
    box.type='checkbox';box.name='privateName';box.dataset.edit='true';
    box.checked=!!(entry?.privateName||entry?.protectedByLink||draft.privateName);
    box.dataset.unavailable=String(!!entry?.protectedByLink);
    copy.append(node('strong','Keep name private'),node('small',entry?.protectedByLink?
      'Private through another request for this contact.':
      'Only you see the identity and notes. Other leaders see a placeholder on the waitlist.'));
    if(entry)copy.append(node('bdi',entry.placeholder,'rw-alias'));
    label.append(box,copy);
    box.onchange=()=>{
      if(!entry){draft.privateName=box.checked;return;}
      const privateName=box.checked;
      // Render the last confirmed state until the server returns a fresh snapshot.
      box.checked=entry.privateName;
      if(!privateName&&!confirm('Show this player’s identity and notes to NvSP leadership?'))return;
      mutate('privacy:'+entry.id,{operation:'privacy',id:entry.id,revision:entry.revision,privateName},()=>{
        if(draft.dirty&&draft.revision===entry.revision){
          draft.revision=entries.find(item=>item.id===entry.id).revision;draft.stale=false;
        }
      },'Privacy updated.');
    };
    return label;
  }
  function drawNew(){
    newSlot.replaceChildren();if(!adding)return;
    const form=node('form',null,'rw-new'),head=node('div',null,'rw-new-heading'),title=node('h2','Add To Recruitment Waitlist'),cancel=button('Cancel',()=>{tickets.delete(`save:${adding.id}`);adding=null;drawNew();add.focus();});
    const actions=node('div',null,'rw-actions'),save=button('Add Request',null,'rw-button rw-primary');save.type='submit';save.dataset.edit='true';
    const syncSave=()=>{save.dataset.unavailable=String(!adding||!draftHasIdentity(adding));updateControls();};
    head.append(title,cancel);const fields=node('div',null,'rw-request-fields');fields.append(identityFields(adding,{onChange:syncSave,showChoice:false}),requestDateField(adding));actions.append(save);form.append(head,entryModeChoice(adding,()=>{drawNew();newSlot.querySelector('input')?.focus();}),fields,actions);
    if(canManagePrivacy)form.insertBefore(privacyControl(adding),actions);
    form.onsubmit=event=>{event.preventDefault();let values;try{values=validateDraft(adding);if(adding.privateName)values.privateName=true;}catch(error){report(error.message,true);return;}const name=values.entryMode==='manual'?values.name:adding.contact?.name||'Player';mutate(`save:${adding.id}`,{operation:'save',...values},()=>{selected=values.id;focusAfterDraw={id:values.id,name:'requestDate'};archived=false;query='';search.value='';adding=null;drawNew();},`${name} added to the waitlist.`);};
    newSlot.append(form);syncSave();updateControls();
  }
  function moveControls(entry){
    const wrap=node('div',null,'rw-movers'),index=priorityOrder.indexOf(entry.id);
    const up=button('↑',()=>reorder(entry.id,index-1)),down=button('↓',()=>reorder(entry.id,index+1));
    up.setAttribute('aria-label',`Move ${entry.name} up`);down.setAttribute('aria-label',`Move ${entry.name} down`);up.title='Move up';down.title='Move down';
    up.dataset.edit=down.dataset.edit='true';up.dataset.unavailable=String(index<=0);down.dataset.unavailable=String(index<0||index===priorityOrder.length-1);wrap.append(up,down);return wrap;
  }
  function toggle(entry,article,trigger,expansion,clip){
    const opening=selected!==entry.id;
    const previous=list.querySelector('.rw-card.is-open');
    if(previous){
      previous.classList.remove('is-open');
      previous.querySelector('.rw-player-toggle').setAttribute('aria-expanded','false');
      const panel=previous.querySelector('.rw-expansion');
      panel.inert=true;panel.setAttribute('aria-hidden','true');
    }
    selected=opening?entry.id:null;
    if(!opening)return;
    // Keep opened editors intact so collapsing a request never discards edits.
    if(!clip.firstChild){clip.append(details(entry));updateControls();}
    article.classList.add('is-open');
    trigger.setAttribute('aria-expanded','true');
    expansion.inert=false;expansion.setAttribute('aria-hidden','false');
  }
  function details(entry){
    if(entry.masked)return node('p','Only the owner can view or edit this request.','rw-masked');
    const container=node('div',null,'rw-detail'),identity=node('div',null,'rw-identity-detail'),draft=draftFor(entry),form=node('form',null,'rw-edit-form'),heading=node('div',null,'rw-detail-heading');
    heading.append(node('h3','Request Details'));
    if(openProfile&&entry.playerKey&&entry.contactAvailable!==false){
      heading.append(button('Open profile',()=>openProfile({key:entry.playerKey,name:entry.name})));
    }
    if(entry.status==='waiting')heading.append(node('span',`Priority #${priorityOrder.indexOf(entry.id)+1}`,'rw-priority'));
    else heading.append(node('span',statusLabel[entry.status],'rw-priority'));
    form.append(heading);
    if(canManagePrivacy)form.append(privacyControl(draft,entry));
    if(draft.stale){
      const conflict=node('div',null,'rw-conflict');conflict.append(node('p','This request changed while you were editing. Compare the latest saved details before choosing what to keep.'));
      const comparison=node('details'),summary=node('summary','Compare Saved Details'),saved=entryDraft(entry),rows=node('dl');comparison.append(summary,rows);
      for(const [key,label] of [['requestDate','Request Made'],...(!entry.playerKey&&draft.entryMode==='manual'?[['name','Name or Confidential Label'],['currentAlliance','Current Alliance'],['hq','HQ'],['power','Total Power (Millions)']]:[])]){if(String(saved[key])===String(draft[key]))continue;rows.append(node('dt',label),node('dd',`Saved: ${saved[key]||'—'} · Your edit: ${draft[key]||'—'}`));}
      if(entry.playerKey&&(saved.playerKey!==draft.playerKey||draft.entryMode!=='contact'))rows.append(node('dt','Linked Contact'),node('dd',`Saved: ${entry.name} · Your selection: ${draft.entryMode==='manual'?draft.name||'Manual Entry':draft.contact?.name||'Not linked'}. The latest saved contact will be kept.`));
      else if(!entry.playerKey&&draft.entryMode==='contact')rows.append(node('dt','Entry Method'),node('dd',`Saved: Manual Entry (${entry.name}) · Your selection: ${draft.contact?.name||'No contact selected'}. Saving will link this request to the selected contact.`));
      if(!rows.children.length)rows.append(node('dd','The visible request details match. Another part of the request, such as its notes or status, was updated.'));
      const keep=button('Keep My Edits',()=>{draft.revision=entry.revision;if(entry.playerKey){draft.entryMode='contact';draft.playerKey=entry.playerKey;delete draft.contact;}draft.stale=false;tickets.delete(`save:${entry.id}`);draw();report('Your edits are ready to save against the latest request.');});keep.dataset.edit='true';conflict.append(comparison,keep);form.append(conflict);
    }
    const actions=node('div',null,'rw-actions'),cancel=button(draft.stale?'Use Latest Details':'Reset Changes',()=>resetDraft(entry.id)),save=button('Save Details',null,'rw-button rw-primary');save.type='submit';save.dataset.edit='true';const syncSave=()=>{save.dataset.unavailable=String(!!draft.stale||!draftHasIdentity(draft)||!!entry.playerKey&&entry.contactAvailable===false);updateControls();};cancel.dataset.edit='true';actions.append(cancel,save);const fields=node('div',null,'rw-request-fields');fields.append(identityFields(draft,{entry,onChange:syncSave}),requestDateField(draft,{entry}));form.append(fields,actions);syncSave();
    form.onsubmit=event=>{event.preventDefault();if(draft.stale){report('Review the latest details before saving your edits.',true);return;}let values;try{values=validateDraft(draft,entry);}catch(error){report(error.message,true);return;}mutate(`save:${entry.id}`,{operation:'save',...values},()=>drafts.delete(entry.id),'Request details saved.');};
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
  function card(entry,requested,rank){
    const article=node('article',null,'rw-card');article.dataset.id=entry.id;article.classList.toggle('is-open',selected===entry.id);
    const row=node('div',null,'rw-row'),toggleButton=button(null,null,'rw-player-toggle'),position=node('span',String(mode==='priority'&&!archived?rank:requested||'—'),'rw-position');
    position.setAttribute('aria-label',`${mode==='priority'&&!archived?'Priority':'Request'} position ${position.textContent}`);
    const avatar=entry.masked?node('span','•','rw-avatar'):avatarFor(entry);
    const who=node('span',null,'rw-who'),nameLine=node('span',null,'rw-name-line');nameLine.append(node('strong',entry.name,'rw-name'));if(entry.masked||entry.privateName||entry.protectedByLink)nameLine.append(node('span','Private','rw-private-label'));
    else if(!entry.playerKey)nameLine.append(node('span','Manual Entry','rw-manual-label'));
    who.append(nameLine);
    if(!entry.masked)who.append(node('span',playerSummary(entry),'rw-player-meta'));
    if(entry.privateName||entry.protectedByLink)who.append(node('bdi',entry.placeholder,'rw-alias'));
    const end=node('span',null,'rw-date-rail');end.append(node('time',formatRequestDate(entry.requestDate)),node('span',entry.masked?statusLabel[entry.status]:`${entry.notes.length} ${entry.notes.length===1?'Note':'Notes'}${archived ? ` · ${statusLabel[entry.status]}`:''}`));end.querySelector('time').dateTime=entry.requestDate;
    const chevron=node('span',null,'rw-chevron');chevron.setAttribute('aria-hidden','true');toggleButton.append(position,avatar,who,end,chevron);toggleButton.setAttribute('aria-expanded',String(selected===entry.id));toggleButton.setAttribute('aria-controls',`rw-details-${entry.id}`);row.append(toggleButton);
    if(!archived&&rank&&requested){
      const priority=node('span',null,'rw-priority-index');
      priority.append(node('span',mode==='priority'?'Request Order':'Priority Position'),node('bdi','#'+(mode==='priority'?requested:rank)));
      toggleButton.insertBefore(priority,end);
    }
    if(!entry.masked&&entry.playerKey&&entry.contactAvailable!==false&&openProfile){
      const profile=button('Open profile',()=>openProfile({key:entry.playerKey,name:entry.name}),'rw-direct');
      row.append(profile);
    }
    if(mode==='priority'&&!archived){row.append(moveControls(entry));row.draggable=canEdit;row.addEventListener('dragstart',event=>{if(!editable()||event.target.closest('input,select,textarea')){event.preventDefault();return;}dragged=entry.id;event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',entry.id);article.classList.add('is-dragging');});row.addEventListener('dragend',()=>{dragged=null;list.querySelectorAll('.is-drop-target,.is-dragging').forEach(item=>item.classList.remove('is-drop-target','is-dragging'));});article.addEventListener('dragover',event=>{if(!dragged||dragged===entry.id||!editable())return;event.preventDefault();event.dataTransfer.dropEffect='move';article.classList.add('is-drop-target');});article.addEventListener('dragleave',event=>{if(!article.contains(event.relatedTarget))article.classList.remove('is-drop-target');});article.addEventListener('drop',event=>{event.preventDefault();const id=dragged;dragged=null;article.classList.remove('is-drop-target');if(id&&priorityOrder.includes(id))reorder(id,priorityOrder.indexOf(entry.id));});}
    const expansion=node('div',null,'rw-expansion');expansion.id=`rw-details-${entry.id}`;expansion.inert=selected!==entry.id;expansion.setAttribute('aria-hidden',String(selected!==entry.id));const clip=node('div',null,'rw-expansion-inner');if(selected===entry.id)clip.append(details(entry));expansion.append(clip);toggleButton.onclick=()=>toggle(entry,article,toggleButton,expansion,clip);article.append(row,expansion);return article;
  }
  function draw(){
    rememberFocus();
    const animate=!matchMedia('(prefers-reduced-motion: reduce)').matches&&list.childElementCount>0;
    const oldPositions=animate?new Map([...list.querySelectorAll('.rw-card')].map(item=>[item.dataset.id,item.getBoundingClientRect().top])):null;
    requestButton.setAttribute('aria-pressed',String(mode==='request'&&!archived));priorityButton.setAttribute('aria-pressed',String(mode==='priority'&&!archived));archiveButton.setAttribute('aria-pressed',String(archived&&!stage));
    const waiting=entries.filter(entry=>entry.status==='waiting'),visible=selectWaitlist(entries,priorityOrder,{mode,archived,query}).filter(entry=>!archived||!stage||entry.status===stage);
    for(const value of counts.querySelectorAll('[data-stage]')){
      value.parentElement.setAttribute('aria-pressed',String(value.dataset.stage===(archived?stage:'waiting')));
      value.textContent=loaded?entries.filter(entry=>entry.status===value.dataset.stage).length:'—';
    }
    summary.textContent=archived?'Archived':mode==='request'?'Oldest request first':'Custom priority · Drag cards or use the move controls';
    list.replaceChildren();if(!loaded){summary.textContent='';return;}
    if(!visible.length){const empty=node('div',null,'rw-empty');empty.append(node('h2',query?'No Matching Players':archived?'No Archived Requests':'The Waitlist Is Ready'),node('p',query?'Try a player name, alias, previous name, or alliance.':archived?'Joined and withdrawn requests will stay here for reference.':'Add the first request to join NvSP. Cards will expand for details and leadership notes.'));list.append(empty);}
    else{
      const asked=new Map(requestOrder(waiting).map((entry,index)=>[entry.id,index+1]));
      const ranks=new Map(priorityOrder.map((id,index)=>[id,index+1]));
      list.append(...visible.map(entry=>card(entry,asked.get(entry.id),ranks.get(entry.id))));
    }
    if(oldPositions?.size){list.querySelectorAll('.rw-card').forEach(item=>{const old=oldPositions.get(item.dataset.id),delta=old==null?0:old-item.getBoundingClientRect().top;if(Math.abs(delta)>1&&Math.abs(delta)<800)item.animate([{transform:`translateY(${delta}px)`},{transform:'translateY(0)'}],{duration:220,easing:'cubic-bezier(.2,.8,.2,1)'});});}
    updateControls();
  }
  // Refresh shared views even when another leader has a card open. A newly
  // concealed entry must replace any previous editor, search results and toast.
  const visible=()=>!document.hidden&&root.getClientRects().length>0;
  function refreshShared(){
    if(loaded&&!canManagePrivacy&&visible())void revalidate();
  }
  document.addEventListener('visibilitychange',refreshShared);
  window.setInterval(refreshShared,30000);
  // Never replace a draft or a newer action while this read is in flight.
  const idle=()=>!busy&&!loading&&!adding&&!selected&&!dragged&&!tickets.size&&!noteDrafts.size&&
    ![...drafts.values()].some(d=>d.dirty)&&!list.contains(document.activeElement);
  async function revalidate(){
    if(checking||busy||loading||Date.now()-updated<20000||(canManagePrivacy&&!idle()))return;
    checking=true;
    const version=readVersion;
    try{
      const next=await invoke({action:'hub-content-list',kind:'recruitment-waitlist',alliance:'NvSP'});
      if(version!==readVersion||busy||loading||!snapshotIsValid(next))return;
      if(!hasNewMask(next)&&!idle())return;
      const unchanged=JSON.stringify([entries,priorityOrder,orderRevision,canEdit,canManagePrivacy])===
        JSON.stringify([next.entries,next.priorityOrder,Number(next.orderRevision),next.canEdit===true,next.canManagePrivacy===true]);
      accept(next);
      if(!unchanged)draw();
    }catch(error){if(version===readVersion&&idle())report(error.message,true);}
    finally{checking=false;}
  }
  window.addEventListener('nova-recruitment-open',()=>{if(!loaded)load();else void revalidate();});
  window.addEventListener('beforeunload',event=>{if(busy||adding||[...drafts.values()].some(draft=>draft.dirty)||[...noteDrafts.values()].some(Boolean)){event.preventDefault();event.returnValue='';}});
  draw();updateControls();
  return {load};
}

// Only send an allow-listed reason and dates to Passport. Private text is
// rendered literally, never interpreted as HTML or passed through translation.
const categories={warning:'Train warning',canyon:'Canyon Storm',desert:'Desert Storm',rotation:'Alliance Rotation Train',awards:'Awards Train'};
const artwork={warning:'notice-art/train.webp',canyon:'event-art/canyon-storm-small.webp',desert:'event-art/desert-storm-small.webp',rotation:'notice-art/train.webp',awards:'notice-art/train.webp'};
const derivedReasons={'vs-over':'VS above the limit','vs-under':'VS below the minimum','donations-under':'Donations below the minimum',performance:'VS and donations'};
const reasons={...derivedReasons,'repeated-withdrawal':'Repeated withdrawal','no-show':'No-show','late-withdrawal':'Late withdrawal','missed-signup':'Missed signup','vs-strategy':'VS strategy','attendance':'Attendance','leadership':'Leadership decision'};
export const penaltyReason=code=>Object.hasOwn(reasons,code)?reasons[code]:'Unavailable';
const awards={'top-vs':'Top VS',all:'All awards'};
const states={pending:'Pending',upheld:'Penalty upheld',revoked:'Penalty lifted'};
function el(tag,cls,...children){
 const n=document.createElement(tag);n.className=cls;
 if(children.length===1&&typeof children[0]==='string')n.textContent=children[0];
 else for(const item of children)if(item!=null)n.append(item);
 return n;
}
const box=(...items)=>el('div','eq-line',...items);
const text=s=>el('span','',s);
const raw=value=>{const n=el('bdi','',String(value??'—'));n.translate=false;return n;};
const info=(key,value)=>box(el('small','',key),raw(value));
const status=message=>{const n=el('p','eq-status',message);n.setAttribute('role','status');return n;};
function button(label,fn,cls=''){
 const b=el('button','eq-button '+cls,label);b.type='button';b.onclick=fn;return b;
}
function title(e){
 const image=el('img','eq-art');image.alt='';image.src='./'+artwork[e.category];
 return box(image,el('strong','',categories[e.category]),e.award?el('span','eq-tag',awards[e.award]):null);
}
function stamp(value){
 return new Date(value).toLocaleString(document.documentElement.lang||'en',{timeZone:'Etc/GMT+2',dateStyle:'medium',timeStyle:'short'})+' UTC−2';
}
function timing(e){
 const result=box();
 if(e.active===false)result.append(text('No active penalty'));
 if(e.startsOn)result.append(info('Start date',e.startsOn));
 if(e.eligibleOn)result.append(info(e.category==='warning'?'Warning expires':'First eligible date',e.eligibleOn));
 if(e.reviewRequired===true)result.append(text('Leadership review required'));

 if(e.position)result.append(info('Position',e.position));
 else if(e.category==='rotation'&&e.active!==false)result.append(text('Position pending'));
 return result;
}
const isStorm=e=>['canyon','desert'].includes(e.category);
const source=e=>isStorm(e)?'Storm planner':'Train rotation';
function record(e){
 const rows=el('div','eq-record',title(e),box(text(reasons[e.reason]),e.incidentOn?raw(e.incidentOn):null),timing(e));
 if(e.category==='warning')rows.append(text('No suspension or queue move for this warning.'));
 else if(e.automatic)rows.append(text(source(e)),el('small','',!isStorm(e)?'Check the train schedule after lifting a penalty.':'Lifting this penalty updates Passport only. Check the lineup in the Storm planner.'));
 else if(e.recordedBy)rows.append(box(raw(e.recordedBy),el('small','',raw(stamp(e.recordedAt)))));
 if(e.note)rows.append(info('Leadership only',e.note));
 if(e.requestedAt)rows.append(box(text(states[e.reviewStatus]),raw(stamp(e.requestedAt))));
 if(e.reviewMessage)rows.append(el('blockquote','',raw(e.reviewMessage)));
 if(e.resolvedBy)rows.append(box(raw(e.resolvedBy),raw(stamp(e.resolvedAt))));
 if(e.revokedAt)rows.append(info('Penalty lifted',stamp(e.revokedAt)));
 return rows;
}
const reference=({id,version,playerKey})=>({id,version,playerKey});
export function validList(data,playerKey){
 return data?.allowed===true&&!data.error&&Array.isArray(data.entries)&&data.entries.every(e=>
  /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(e?.id)&&Number.isSafeInteger(e.version)&&e.version>0&&e.playerKey&&Object.hasOwn(categories,e.category)&&Object.hasOwn(reasons,e.reason)&&
  (playerKey?e.playerKey===playerKey:e.reviewStatus==='pending'));
}
function failure(where,retry,conflict=false){
 const b=button('Try Again',retry);
 where.replaceChildren(status(conflict?'The record changed. Reload before continuing.':'Unable to verify penalty history.'),b);
 if(where.closest?.('dialog[open]'))b.focus({preventScroll:true});
}
export function reviewQueue({body,foot,read,resolve,openPlayer,count,current,deny}){
 body.classList.add('eq');
 let run=0;
 const active=()=>body.isConnected&&current();
 async function load(change){
  const token=++run;
  const valid=()=>token===run&&active();
  const hadFocus=body.contains(document.activeElement)||foot.contains(document.activeElement);
  const loading=status('Loading…');loading.tabIndex=-1;
  body.replaceChildren(loading);foot.replaceChildren();
  if(hadFocus)loading.focus({preventScroll:true});
  try{
   const data=await (change?resolve(change):read());
   if(!valid())return;
   if(data?.allowed===false)return deny();
   if(!validList(data)){
    count(null);failure(body,()=>load(),data?.conflict);return;
   }
   count(data.entries.length,data.entries.map(e=>e.name));
   body.replaceChildren();body.scrollTop=0;
   if(!data.entries.length)body.append(status('All caught up'));
   const refresh=button('Refresh',()=>load());
   foot.append(refresh);
   for(const e of data.entries){
    const details=el('details','eq-case');
    const summary=el('summary','',raw(e.name),text(categories[e.category]),el('small','',raw(stamp(e.requestedAt))));
    const controls=box();
    function confirm(outcome){
     const label=outcome==='uphold'?'Keep penalty':'Lift penalty';
     const yes=button('Confirm',()=>load({...reference(e),outcome}),'primary');
     controls.replaceChildren(text(label),button('Cancel',choices),yes);yes.focus();
    }
    function choices(){
     const profile=button('Player profile',()=>openPlayer({key:e.playerKey,name:e.name}));
     const reset=controls.isConnected;
     controls.replaceChildren(profile,button('Keep penalty',()=>confirm('uphold')),button('Lift penalty',()=>confirm('revoke')));
     if(reset)profile.focus();
    }
    choices();
    details.append(summary,record(e),controls);body.append(details);
    details.open=data.entries.length===1;
   }
   if(hadFocus)(body.querySelector('summary')||refresh).focus({preventScroll:true});
  }catch(error){
   if(!valid())return;
   if(error.status===403||error.status===401)return deny();
   count(null);failure(body,()=>load());
  }
 }
 void load();
}

function editor(root,entry,today,save,remove){
 const dialog=el('dialog','eq eq-editor');
 const heading=el('h2','',remove?'Lift penalty':entry.id?'Edit penalty':'Add penalty');
 heading.id='eq-title';dialog.setAttribute('aria-labelledby',heading.id);
 const fields=el('div','eq-fields');
 const form=el('form','',heading,remove?null:title({category:entry.category}),fields);
 const field=(label,input,value)=>{
  input.value=value??'';
  fields.append(el('label','',text(label),input));return input;
 };
 const select=(label,options,value)=>{
  const node=el('select','');
  for(const [code,name] of Object.entries(options)){
   const opt=el('option','',name);opt.value=code;node.append(opt);
  }
  return field(label,node,value||Object.keys(options)[0]);
 };
 const input=type=>{const node=el('input','');node.type=type;return node;};
 const cancel=button('Cancel',()=>dialog.close());
 const submit=el('button','eq-button primary',remove?'Lift penalty':'Save to Passport');
 submit.type='submit';
 let values;
 if(remove)fields.append(record(entry));
 else{
  if(entry.id==null&&entry.category==='awards')entry.award||='top-vs';
  const group=['canyon','desert'].includes(entry.category);
  const choices=Object.fromEntries(Object.entries(reasons).filter(([k])=>!Object.hasOwn(derivedReasons,k)&&k!=='repeated-withdrawal'&&(['attendance','leadership'].includes(k)||(group?k!=='vs-strategy':k==='vs-strategy')||k===entry.reason)));
  const award=entry.category==='awards'?select('Category',awards,entry.award):null;
  if(award)award.disabled=!!entry.id;
  const reason=select('Reason',choices,entry.reason);
  const incident=field('Incident date',input('date'),entry.incidentOn);
  incident.max=today;
  const eligible=field('First eligible date',input('date'),entry.eligibleOn);
  eligible.required=true;eligible.min=new Date(Date.parse(today)+86400000).toISOString().slice(0,10);
  const position=entry.category==='rotation'?field('Position',input('number'),entry.position):null;
  if(position){position.min='1';position.max='999';}
  const note=field('Leadership only',el('textarea',''),entry.note);
  note.maxLength=500;note.rows=3;
  values=()=>({category:entry.category,reason:reason.value,award:award?.value||null,position:position?.value?Number(position.value):null,
   incidentOn:incident.value||null,eligibleOn:eligible.value,note:note.value.trim()});
 }
 form.append(box(cancel,submit));
 form.onsubmit=event=>{
  event.preventDefault();
  if(submit.disabled)return;
  submit.disabled=true;dialog.close();
  save(remove?'eligibility-revoke':'eligibility-save',{...(entry.id?reference(entry):{}),...values?.()});
 };
 dialog.append(form);root.append(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal();
}

export function mountEligibility(root,call,playerKey,proposals=[]){
 let token=0;
 async function load(operation='eligibility-list',fields={}){
  const generation=++token;
  const active=()=>root.isConnected&&generation===token;
  const writing=operation!=='eligibility-list';
  const retry=()=>load();
  root.setAttribute('aria-busy','true');root.replaceChildren(status('Loading…'));
  try{
   const data=await call({action:writing?'save-review':'player-search',operation,...fields,playerKey});
   if(writing&&data?.allowed===true)window.dispatchEvent(new Event('nova-eligibility-updated'));
   if(!active())return;
   if(data?.allowed===false){root.replaceChildren(status('Access denied'));return;}
   if(!validList(data,playerKey)||!data.today){failure(root,retry,data?.conflict);return;}
   const heading=el('h3','','Passport eligibility');heading.tabIndex=-1;
   root.replaceChildren(box(heading,button('Refresh',retry)));
   if(writing)root.append(status('Saved'));
   const history=el('details','eq-case',el('summary','','History'));
   const edit=(e,lift=false)=>editor(root,{...e},data.today,load,lift);
   for(const category of Object.keys(categories)){
    const entries=data.entries.filter(e=>e.category===category&&e.active);
    if(category==='warning'&&!entries.length)continue;
    const line=el('div','eq-row',title({category}));
    if(!entries.length){
     const suggested=proposals.find(e=>e.category===category);
     line.append(el('small','',suggested?'Review suggestion':'No active penalty'),
      button(suggested?'Review':'Add penalty',()=>edit(suggested||{category})));
    }else{
     const detail=el('div','eq-stack');
     for(const e of entries){
      const controls=box();
      if(e.reviewStatus==='pending')controls.append(text('Pending'));
      else if(e.automatic)controls.append(text(source(e)));
      else controls.append(button('Edit',()=>edit(e)));
      controls.append(button('Lift penalty',()=>edit(e,true)));
      const summary=el('summary','',text(reasons[e.reason]),timing(e));
      if(e.award)summary.prepend(text(awards[e.award]));
      detail.append(el('details','eq-case',summary,record(e),controls));
     }
     line.append(detail);
    }
    root.append(line);
   }
   const past=data.entries.filter(e=>!e.active);
   if(past.length){
    for(const e of past)history.append(record(e));
    root.append(history);
   }
   if(writing)heading.focus({preventScroll:true});
  }catch{if(active())failure(root,retry);}
  finally{if(active())root.setAttribute('aria-busy','false');}
 }
 void load();
}

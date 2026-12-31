// Shared by Player Profile and the private leadership report. Never persist
// notes or report data in browser storage, URLs, download files or diagnostics.
const defaults={friends:'Moved to friends',performance:'Poor performance',conduct:'Conduct concerns',personal:'Personal reasons',activity:'Inactivity',strategy:'Strategic transfer',merge:'Alliance merge',exchange:'Power exchange',visit:'Visit',other:'Other',unknown:'Unknown'};
const kinds={left:'Left voluntarily',removed:'Removed from alliance',unknown:'Unknown'};
const translate=value=>window.NovaHubI18n?.t(value)||value;
const label=(map,key)=>map[key]||'Unreviewed';
const customCode=code=>code?.startsWith('custom-');
const reasonText=(map,key)=>customCode(key)?map[key]:translate(label(map,key));
function option(title,code){
 const node=new Option(title,code);
 if(customCode(code))node.translate=false;
 return node;
}
const day=86400000;
const serverDate=ms=>new Date(ms-7200000).toISOString().slice(0,10);
const serverStart=date=>Date.parse(date+'T02:00:00Z');
const dateTime=iso=>new Date(Date.parse(iso)-7200000).toLocaleString(document.documentElement.lang||'en',{
 timeZone:'UTC',month:'short',day:'numeric',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function el(tag,text,cls){
 const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;
}
function literal(text){
 const n=el('bdi',text);n.translate=false;return n;
}
function action(text,fn,cls){
 const b=el('button',text,cls);b.type='button';b.onclick=fn;return b;
}
function select(name,choices,all){
 const s=el('select');s.name=name;
 if(all)s.add(new Option('All',''));
 for(const [k,v] of Object.entries(choices))s.add(option(v,k));
 return s;
}
function field(host,title,control){
 const l=el('label');l.append(el('span',title),control);host.append(l);return control;
}
function flaps(value){
 const strip=el('bdi',null,'mr-flaps');strip.translate=false;
 const text=el('span',value,'mr-spoken');strip.append(text);
 const tiles=el('span');tiles.setAttribute('aria-hidden','true');
 // Preserve joining scripts and graphemes in a single panel.
 const chars=/^[A-Za-z0-9 :.-]{1,16}$/.test(value)?[...value]:[value];
 for(const c of chars)tiles.append(el('span',c,c===':'?'mr-colon':'mr-tile'));
 strip.append(tiles);return strip;
}
function stampBoard(time){
 const observed=new Date(Date.parse(time.dateTime)-7200000);
 time.title=dateTime(time.dateTime)+' UTC−2';
 const date=el('small',observed.toLocaleDateString(document.documentElement.lang||'en',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'}));
 date.translate=false;
 time.replaceChildren(literal(observed.toISOString().slice(11,16)),date);
}
function station(mast,period,signal){
 const sign=el('div',null,'mr-sign'),clock=el('time',null,'mr-clock');
 const train=el('span',null,'mr-train');
 train.setAttribute('aria-hidden','true');
 train.innerHTML='<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"><rect x="10" y="5" width="28" height="30" rx="7"/><path d="M10 23h28M24 12v11M10 12h28M17 35l-8 9m22-9 8 9M13 40h22"/><path d="M18 29h-2m16 0h-2" stroke-linecap="round"/></svg>';
 const title=el('h2');
 const localize=()=>{
  title.replaceChildren(flaps(translate('Departures').toLocaleUpperCase()));
  for(const time of mast.parentElement.querySelectorAll('.mr-when time'))stampBoard(time);
 };
 localize();
 window.addEventListener('nova-language-change',localize,{signal});
 sign.append(train,title);
 const face=el('div',null,'mr-face');face.append(el('small','Server time'),clock);
 const meta=el('div',null,'mr-meta');meta.append(el('span','Movement report'),period);
 mast.replaceChildren(sign,face,meta);
 return ()=>{
  const value=new Date(Date.now()-7200000).toISOString().slice(11,16);
  if(clock.dateTime!==value){clock.dateTime=value;clock.replaceChildren(flaps(value));}
 };
}
function boardRoute(row){
 const route=el('span',null,'mr-board-route');route.dir='ltr';
 route.append(flaps(row.before),el('span','→'),row.after?flaps(row.after):el('span','Departed'));
 return route;
}
function direction(row){
 const s=el('span',null,'mr-route');s.dir='ltr';
 s.append(literal(row.before),' → ',row.after?literal(row.after):el('span','Departed'));return s;
}
const codesOf=row=>row.reasons??(row.reason?[row.reason]:[]);
const reasonList=(map,row)=>codesOf(row).map(k=>reasonText(map,k)).join(' · ')||translate('Unreviewed');
function valid(row,reasons){
 if(row?.reasons!==undefined&&(!Array.isArray(row.reasons)||row.reasons.some(k=>!Object.hasOwn(reasons,k))||
  (row.reasons[0]??null)!==(row.reason??null)||new Set(row.reasons).size!==row.reasons.length))return false;
 return typeof row?.key==='string'&&row.key&&typeof row.name==='string'&&row.before&&
  /^(?:move-\d+|exit-[0-9a-f]{32})$/.test(row.moveId)&&Number.isFinite(Date.parse(row.observed))&&
  Number.isInteger(row.revision)&&row.revision>=0&&typeof row.note==='string'&&
  (row.reason==null||Object.hasOwn(reasons,row.reason))&&(row.kind==null||Object.hasOwn(kinds,row.kind));
}
function csv(rows,reasons){
 const safe=value=>{
  const s=String(value??'');return '"'+(/^\s*[=+@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"';
 };
 const lines=[['Player name','From alliance','To alliance','Server time','Departure type','Reason'].map(translate),
  ...rows.map(r=>[r.name,r.before,r.after||translate('Departed'),new Date(Date.parse(r.observed)-7200000).toISOString().slice(0,19).replace('T',' '),
   translate(label(kinds,r.kind)),reasonList(reasons,r)])];
 const blob=new Blob(['\ufeff'+lines.map(line=>line.map(safe).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
 const a=el('a');a.href=URL.createObjectURL(blob);a.download='1616-moves-'+serverDate(Date.now())+'.csv';a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
// Only mounted report instances receive corrections from a profile. The event
// itself contains no player details and cannot be observed outside this module.
const observers=new Set();
export function createReport(root,call,openPlayer,playerKey){
 let reasons={...defaults};
 function include(options){
  for(const [code,title] of Object.entries(options||{})){
   if(!/^custom-[0-9a-f-]{36}$/.test(code)||typeof title!=='string'||!title||title.length>120)continue;
   if(Object.hasOwn(reasons,code))continue;
   reasons[code]=title;
   if(filter?.reason.isConnected)filter.reason.add(option(title,code));
  }
 }
 let mode='pending',switcher;
 function transition(node,delta=6){
  if(!node||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  node.getAnimations().filter(a=>a.id==='move-change').forEach(a=>a.cancel());
  node.animate([{opacity:.42,transform:'translateY('+delta+'px)'},{opacity:1,transform:'none'}],
   {id:'move-change',duration:205,easing:'cubic-bezier(.2,.75,.3,1)'});
 }
 function changeView(next){
  if(next===mode||editor)return;
  mode=next;
  for(const field of [filter.reason,filter.kind]){
   if(next==='pending'||(next==='reviewed'&&field.value==='pending'))field.value='';
  }
  say('');render();transition(breakdown);
 }
 let stationEvents,clockTimer,advanced,range,period,toggle,breakdown,expanded,filtersOpen=false,viewState;
 let generation=0,rows=[],shell,list,summary,notice,controls,exportButton,editor,filter,sort,query,deep,request;
 const live=t=>generation===t&&shell?.isConnected&&(!playerKey||!!root.closest('dialog[open]'));
 function close(){
  clearTimeout(clockTimer);stationEvents?.abort();
  if(filter&&request?.since)viewState={values:Object.fromEntries(Object.entries(filter).map(([k,c])=>[k,c.value])),
   term:query.value,order:sort.value,request};
  generation++;observers.delete(update);rows=[];reasons={...defaults};root.replaceChildren();
  switcher=shell=list=summary=notice=controls=exportButton=editor=filter=sort=query=advanced=range=period=toggle=breakdown=null;
 }
 function deny(){for(const notify of [...observers])notify(null);}
 function update(saved,options){
  if(!saved){close();mode='pending';viewState=null;root.append(el('p','Access denied'));return;}
  include(options);
  const row=rows.find(r=>r.moveId===saved.moveId&&r.key===saved.key);
  if(row&&live(generation)&&saved.revision>row.revision&&!editor){
   if(row.before!==saved.before||row.after!==saved.after||row.observed!==saved.observed){load();return;}
   Object.assign(row,saved);render();transition(list);
  }
 }
 function say(message){notice.textContent=message;}
 function clearEditor(){
  editor?.remove();editor=null;
  shell.querySelector('.mr-range')?.removeAttribute('inert');controls?.removeAttribute('inert');list?.removeAttribute('inert');summary?.removeAttribute('inert');
 }
 function edit(row,opener){
  if(editor)return;
  const ticket=generation;
  editor=el('form',null,'move-editor');editor.dataset.recordDirty='false';
  const title=el('h3');title.append(literal(row.name),direction(row));
  const stamp=el('small','Server time');stamp.append(' · ',literal(dateTime(row.observed)));
  editor.append(title,stamp);
  const fields=el('div',null,'mr-fields');editor.append(fields);
  const kind=field(fields,'Departure type',select('kind',kinds));
  kind.value=row.kind||'unknown';
  const group=el('div',null,'mr-choices'),items=[];
  fields.append(group);
  const add=action('Add another reason',()=>appendChoice(''), 'mr-add');
  group.append(add);
  function synchronize(){
   for(const [i,item] of items.entries()){
    item.box.setAttribute('aria-label',translate('Reason')+' '+(i+1));
    item.select.name=i?'reason-'+i:'reason';
    item.input.name=i?'newReason-'+i:'newReason';
    item.remove.hidden=items.length===1;
    for(const option of item.select.options){
     option.disabled=option.value!=='new'&&option.value!==item.select.value&&
      ((option.value==='unknown'&&items.length>1)||items.some(x=>x.select.value===option.value));
    }
   }
   add.disabled=items.length>=32||items.some(x=>!x.select.value);
  }
  function appendChoice(code){
   const box=el('div',null,'mr-choice');
   box.setAttribute('role','group');
   const picker=field(box,'Reason',select('reason',{'':'—',...reasons,new:'Add reason…'}));
   picker.required=true;picker.value=code;
   const remove=action('Remove',()=>{
    const index=items.indexOf(item);items.splice(index,1);box.remove();synchronize();
    items[Math.min(index,items.length-1)].select.focus();
   });
   box.append(remove);
   const input=field(box,'New shared reason',el('input'));
   input.maxLength=60;input.autocomplete='off';input.parentElement.hidden=true;
   const item={box,select:picker,input,remove};items.push(item);group.insertBefore(box,add);
   picker.onchange=()=>{
    input.parentElement.hidden=picker.value!=='new';input.required=picker.value==='new';
    if(input.required)input.focus();
    synchronize();
   };
   if(!code&&items[0].select.value==='unknown')items[0].select.value='';
   synchronize();
   if(!code){transition(box);(items.find(x=>!x.select.value)||item).select.focus();}
  }
  for(const code of codesOf(row).length?codesOf(row):['unknown'])appendChoice(code);
  const note=field(editor,'Private note',el('textarea'));
  note.name='note';note.rows=3;note.maxLength=1000;note.value=row.note;
  const msg=el('p');msg.setAttribute('role','status');
  const save=el('button','Save','mr-primary');save.type='submit';
  const cancel=action('Cancel',()=>{clearEditor();opener?.focus();});
  const actions=el('div',null,'mr-actions');actions.append(msg,cancel,save);editor.append(actions);
  (summary?breakdown:list).before(editor);
  for(const area of [controls,list,summary,shell.querySelector('.mr-range')])area?.setAttribute('inert','');
  kind.focus({preventScroll:true});editor.scrollIntoView({block:'start'});
  editor.onkeydown=e=>{
   if(e.key!=='Escape')return;
   e.stopPropagation();
   if(CSS.supports('selector(select:open)')&&editor.querySelector('select:open'))return;
   e.preventDefault();if(!cancel.disabled)cancel.click();
  };
  editor.onsubmit=async e=>{
   e.preventDefault();if(save.disabled||!live(ticket))return;
   const selections=items.map(({select,input})=>{
    if(select.value!=='new')return {reason:select.value};
    const title=input.value.trim().replace(/\s+/g,' ');
    const match=Object.entries(reasons).find(([code,v])=>[v,reasonText(reasons,code)].some(t=>t.toLowerCase()===title.toLowerCase()));
    return match?{reason:match[0]}:{reason:'new',newReason:title};
   });
   const values={kind:kind.value,note:note.value.trim()};
   const lock=flag=>{
    for(const n of editor.elements)n.disabled=flag;
    if(!flag)synchronize();
   };
   lock(true);editor.dataset.recordSaving='true';msg.textContent='Saving…';
   try{
    const data=await call({action:'save-review',operation:'movement-reason',moveId:row.moveId,playerKey:row.key,
     before:row.before,after:row.after,observed:row.observed,revision:row.revision,...selections[0],selections,...values});
    if(!live(ticket))return;
    if(data?.allowed===false)return deny();
    delete editor.dataset.recordSaving;
    if(data?.invalid){lock(false);msg.textContent=translate('Choose a different reason');items.at(-1).select.focus();return;}
    if(data?.conflict){
     lock(false);save.disabled=true;
     msg.replaceChildren(el('span','This move changed. Reload before editing.'),action('Reload',()=>{clearEditor();load();}));
     return;
    }
    if(!data?.allowed||!data.ok||data.revision!==row.revision+1)throw Error();
    include(data.options);
    if(!Array.isArray(data.reasons)||!data.reasons.length||data.reasons.some(code=>!Object.hasOwn(reasons,code)))throw Error();
    values.reasons=data.reasons;values.reason=data.reasons[0];
    const index=[...list.querySelectorAll('.mr-edit')].indexOf(opener);
    Object.assign(row,values,{revision:data.revision});clearEditor();render();say('Saved');
    if(summary&&mode==='pending'){
     notice.prepend(literal(row.name),' · ');
     if(!list.querySelector('.mr-empty'))notice.append(action('Reviewed',()=>{changeView('reviewed');switcher.querySelector('[aria-pressed=true]').focus();}));
    }
    transition(notice);transition(list,9);
    for(const notify of observers)if(notify!==update)notify(row,data.options);
    (list.querySelector('[data-move-id="'+row.moveId+'"] .mr-edit')||list.querySelectorAll('.mr-edit')[Math.max(index,0)]||notice).focus();
   }catch(error){
    if(!live(ticket))return;
    if([401,403].includes(error.status))return deny();
    delete editor.dataset.recordSaving;lock(false);msg.textContent='Could not confirm the save. Check the record before retrying.';
   }
  };
 }
 function render(){
  breakdown?.classList.remove("mr-first");
  const matches=rows.filter(r=>playerKey||deep||(
   (!filter.fromTag.value||r.before===filter.fromTag.value)&&(!filter.toTag.value||(r.after||'-')===filter.toTag.value)&&
   r.name.toLocaleLowerCase().includes(query.value.trim().toLocaleLowerCase())));
  let scoped=matches;
  const queue=summary&&mode==='pending';
  if(summary){
   const accepts=(r,view,withReason=true)=>{
    if(view==='pending')return !r.reason;
    if(view==='reviewed'&&!r.reason)return false;
    const matchesField=(key,value)=>!value||(view==='reviewed'&&value==='pending')||(r[key]||'pending')===value;
    return matchesField('kind',filter.kind.value)&&(!withReason||matchesField('reason',filter.reason.value)||codesOf(r).includes(filter.reason.value));
   };
   const totals={pending:0,reviewed:0,all:0};
   for(const r of matches)for(const key of Object.keys(totals))if(accepts(r,key))totals[key]++;
   for(const btn of switcher.children){
    btn.setAttribute('aria-pressed',String(btn.dataset.mode===mode));
    btn.lastChild.textContent=totals[btn.dataset.mode];
   }
   shell.dataset.mode=mode;
   for(const c of [filter.reason,filter.kind]){
    c.parentElement.hidden=queue;
    c.querySelector('option[value=pending]').hidden=mode!=='all';
   }
   scoped=matches.filter(r=>accepts(r,mode,false));
  }
  const visible=filter?.reason.value?scoped.filter(r=>filter.reason.value==='pending'?!r.reason:codesOf(r).includes(filter.reason.value)):scoped;
  if(sort?.value==='reason')visible.sort((a,b)=>reasonList(reasons,a).localeCompare(reasonList(reasons,b)));
  if(sort?.value==='name')visible.sort((a,b)=>a.name.localeCompare(b.name));
  if(sort?.value==='oldest')visible.reverse();
  if(summary){
   summary.hidden=queue||!scoped.length;
   const counts=new Map();
   for(const r of scoped)for(const code of r.reason?codesOf(r):[null])counts.set(code,(counts.get(code)||0)+1);
   const offset=summary.querySelector(".mr-bars")?.scrollTop||0;
   summary.replaceChildren();
   const total=el('strong','Alliance moves');total.append(literal(filter.reason.value?visible.length+' / '+scoped.length:visible.length));
   expanded??=shell.clientWidth>1000;
   const head=action(null,()=>{expanded=!expanded;head.setAttribute('aria-expanded',String(expanded));},'mr-break');
   head.setAttribute('aria-expanded',String(expanded));head.append(total,el('span','Reason'));
   const panel=el('div',null,'mr-bars');
   summary.append(head,panel);
   const caption=el('strong','Reason');panel.append(caption);
   const choose=code=>{
    filter.reason.value=filter.reason.value===code?'':code;render();
    summary.querySelector('[data-reason="'+code+'"]')?.focus({preventScroll:true});
   };
   for(const [k,n] of [...counts].sort((a,b)=>b[1]-a[1])){
    const code=k||'pending',bar=action(null,()=>choose(code),'mr-bar');
    bar.dataset.reason=code;bar.setAttribute('aria-pressed',String(code===filter.reason.value));
    const text=el('span',label(reasons,k));if(customCode(k))text.translate=false;
    const track=el('i');track.style.setProperty('--portion',100*n/scoped.length+'%');
    bar.append(text,literal(n),track);panel.append(bar);
   }
   if(!counts.size)panel.append(el('span','No results'));
   const criteria=shell.querySelector('.mr-criteria');criteria.replaceChildren();
   for(const control of [filter.toTag,filter.kind,filter.reason,sort]){
    if(!control.value||control.value==='latest')continue;
    const chip=action(null,()=>{control.value=control===sort?'latest':'';render();toggle.focus();});
    chip.append(el('span',control.closest('label').firstChild.textContent),' · ',control.selectedOptions[0].textContent,' ×');
    criteria.append(chip);
   }
   panel.scrollTop=offset;
   exportButton.disabled=!visible.length;exportButton.onclick=()=>csv(visible,reasons);
  }
  if(!visible.length){
   const done=queue&&matches.length>0;
   const empty=el('div',null,'mr-empty');
   empty.append(el('strong',done?'All caught up':'No results'));
   if(done)empty.append(action('Reviewed',()=>{changeView('reviewed');switcher.querySelector('[aria-pressed=true]').focus();}));
   list.replaceChildren(empty);return;
  }
  const table=el('table'),header=table.createTHead().insertRow(),body=table.createTBody();
  for(const text of [...(playerKey?[]:['Player name']),...(summary?['Observed']:[]),'Alliance moves',...(queue?[]:['Reason']),'']){
   const th=el('th',text);th.scope='col';header.append(th);
  }
  for(const r of visible){
   const tr=body.insertRow();tr.dataset.moveId=r.moveId;
   if(!playerKey){
    const name=action(null,()=>openPlayer({key:r.key,name:r.name}),'mr-name');
    name.append(literal(r.name));tr.insertCell().append(name);
   }
   if(summary){
    const cell=tr.insertCell();cell.className='mr-when';
    const time=el('time');time.dateTime=r.observed;stampBoard(time);
    cell.append(time);tr.insertCell().append(boardRoute(r));
   }else{
   const path=tr.insertCell();path.append(direction(r));
   const stamp=el('small');stamp.append(literal(dateTime(r.observed)));stamp.title=translate('Server time')+' UTC−2';path.append(stamp);
   }
   if(!queue){
   const reason=tr.insertCell();
   for(const code of r.reason?codesOf(r):[null]){
    const title=el('strong',label(reasons,code));
    if(customCode(code))title.translate=false;
    reason.append(title);
   }
   if(r.kind)reason.append(el('small',label(kinds,r.kind)));
   if(!r.reason)tr.className='mr-pending';
   if(r.note){const note=el('p',r.note);note.translate=false;note.dir='auto';reason.append(note);}
   }
   const change=action(queue?'Review':'Edit reason',()=>edit(r,change),'mr-edit');tr.insertCell().append(change);
   if(!playerKey)tr.onclick=e=>{if(!e.target.closest('button')&&!window.getSelection()?.toString())tr.querySelector('.mr-name').click();};
  }
  list.replaceChildren(table);
 }
 function configure(){
  const prior=filter?Object.fromEntries(Object.entries(filter).map(([k,f])=>[k,f.value])):viewState?.values||{fromTag:'NvSP'};
  const term=query?.value??viewState?.term??'',order=sort?.value??viewState?.order??'latest';
  const form=el('form',null,'mr-fields');form.onsubmit=e=>e.preventDefault();filter={};
  const tags=(key,previous)=>{
   const s=select(key,{},true);
   const values=new Set(rows.map(r=>r[key==='fromTag'?'before':'after']).filter(Boolean));
   if(key==='fromTag')values.add('NvSP');
   for(const val of [...values].sort()){const o=new Option(val,val);o.translate=false;s.add(o);}
   if(key==='toTag')s.add(new Option('Departed','-'));
   if(previous&&![...s.options].some(o=>o.value===previous))s.add(new Option(previous,previous));
   s.value=previous||'';return s;
  };
  filter.fromTag=field(form,'From alliance',tags('fromTag',prior.fromTag));
  filter.toTag=field(form,'To alliance',tags('toTag',prior.toTag));
  filter.kind=field(form,'Departure type',select('kind',{...kinds,pending:'Unreviewed'},true));
  filter.reason=field(form,'Reason',select('reason',{...reasons,pending:'Unreviewed'},true));
  query=field(form,'Search players',el('input'));query.type='search';
  sort=field(form,'Sort by',select('sort',{latest:'Newest first',oldest:'Oldest first',reason:'Reason',name:'Player name'}));sort.name='sort';
  filter.kind.value=prior.kind||'';filter.reason.value=prior.reason||'';query.value=term;sort.value=order;
  form.oninput=form.onchange=()=>{say('');render();};
  exportButton=action('Export CSV');
  form.append(action('Reset',()=>{for(const f of Object.values(filter))f.value='';query.value='';sort.value='latest';render();}),exportButton);
  advanced=el('div',null,'mr-advanced');
  toggle=action('Filters',()=>{
   filtersOpen=!filtersOpen;advanced.hidden=range.hidden=!filtersOpen;
   toggle.setAttribute('aria-expanded',String(filtersOpen));
   if(filtersOpen){transition(advanced);transition(range);}
  },'mr-toggle');
  toggle.setAttribute('aria-expanded',String(filtersOpen));
  const reset=exportButton.previousElementSibling;
  advanced.append(...[filter.toTag,filter.kind,filter.reason,sort].map(c=>c.parentElement),reset);
  range.hidden=advanced.hidden=!filtersOpen;
  const top=el('div',null,'mr-top');
  top.append(filter.fromTag.parentElement,query.parentElement,toggle,exportButton);
  switcher=el('div',null,'mr-modes');switcher.setAttribute('role','group');switcher.setAttribute('aria-label',translate('Review status'));
  for(const [key,label] of Object.entries({pending:'Unreviewed',reviewed:'Reviewed',all:'All'})){
   const btn=action(null,()=>changeView(key));
   btn.dataset.mode=key;btn.append(el('span',label),literal('0'));switcher.append(btn);
  }
  form.append(switcher,top,el('div',null,'mr-criteria'),advanced);
  controls.replaceChildren(form);
 }
 async function load(){
  const initial=!filter;
  const ticket=++generation;rows=[];clearEditor();list.replaceChildren();summary?.replaceChildren();
  if(controls)controls.inert=true;
  shell.setAttribute('aria-busy','true');say('Loading…');
  let cursor={};
  try{
   do{
    const data=await call({action:'player-search',operation:'movement-report',...request,...cursor});
    if(!live(ticket))return;
    if(data?.allowed===false)return deny();
    include(data?.options);
    if(!data?.allowed||!Array.isArray(data.rows)||!data.rows.every(r=>valid(r,reasons)&&(!playerKey||r.key===playerKey)&&(!deep||r.moveId===deep)))throw Error();
    rows.push(...data.rows);
    if(!data.more)break;
    if(!data.rows.length||rows.length>=5000)throw Error();
    const last=rows.at(-1);cursor={cursorAt:last.observed,cursorId:last.moveId};
   }while(live(ticket));
   if(new Set(rows.map(r=>r.moveId)).size!==rows.length)throw Error();
   if(controls){
    configure();controls.inert=false;controls.hidden=false;
    period.replaceChildren(literal(serverDate(Date.parse(request.since))+' – '+serverDate(Date.parse(request.until))));
   }
   shell.removeAttribute('aria-busy');say('');render();
   if(initial){breakdown?.classList.add('mr-first');transition(breakdown);}
   if(deep&&rows.length)edit(rows[0],list.querySelector('.mr-edit'));
  }catch(error){
   if(!live(ticket))return;
   if([401,403].includes(error.status))return deny();
   if(controls)controls.hidden=true;
   shell.removeAttribute('aria-busy');notice.replaceChildren(el('span','Unavailable'),action('Try Again',load));
  }
 }
 function open(id){
  close();deep=id;observers.add(update);
  shell=el('div',null,'move-report');list=el('div',null,'mr-list');notice=el('div',null,'mr-status');
  notice.setAttribute('role','status');notice.tabIndex=-1;
  const mast=el('div',null,'mr-mast');mast.append(el('h2','Movement report'));
  if(!playerKey)shell.append(mast);
  controls=summary=sort=filter=query=null;
  request=playerKey?{playerKey}:id?{moveId:id}:{};
  if(!playerKey&&!id){
   range=el('form',null,'mr-range');range.hidden=true;
   period=el('small');mast.firstChild.append(period);
   const from=field(range,'Start date',el('input')),to=field(range,'End date',el('input'));
   from.type=to.type='date';from.required=to.required=true;
   from.value=serverDate(Date.now()-89*day);to.value=to.max=serverDate(Date.now());
   if(viewState){
    from.value=serverDate(Date.parse(viewState.request.since));to.value=serverDate(Date.parse(viewState.request.until));
   }
   stationEvents=new AbortController();
   const drawClock=station(mast,period,stationEvents.signal);
   const tick=()=>{
    clearTimeout(clockTimer);
    if(document.hidden)return;
    drawClock();
    clockTimer=setTimeout(tick,60010-Date.now()%60000);
   };
   document.addEventListener("visibilitychange",tick,{signal:stationEvents.signal});
   tick();
   const apply=el('button','Apply');apply.type='submit';range.append(apply);
   const dates=()=>{
    const lo=serverStart(from.value),hi=serverStart(to.value)+day-1;
    if(!Number.isFinite(lo)||!Number.isFinite(hi)||hi<lo||hi-lo>=367*day){say('Choose up to 366 days.');return false;}
    request={since:new Date(lo).toISOString(),until:new Date(hi).toISOString()};return true;
   };
   range.onsubmit=e=>{e.preventDefault();if(!editor&&dates())load();};
   controls=el('div',null,'mr-controls');summary=el('div',null,'mr-summary');
   shell.append(controls,range);dates();
  }else if(id) mast.append(action('Movement report',()=>location.hash='movement-report'));
  shell.append(notice);
  if(summary){
   breakdown=el('div',null,'mr-results');breakdown.append(summary,list);shell.append(breakdown);
  }else shell.append(list);
  root.replaceChildren(shell);return load();
 }
 return {open,close};
}

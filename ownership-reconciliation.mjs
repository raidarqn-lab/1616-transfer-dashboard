import {icon} from './hub-reports.mjs?v=1';
import {loadPhotos} from './player-photos.mjs?v=1';
import {syncStatus} from './player-status.mjs?v=1';

import {el,tr,raw,btn,dates,number,sources,labels,decisionLabel,identity,names,comparison} from './ownership-evidence.mjs?v=2';
import {nameChain,orderPanel,orderEditor,reviewHistory} from './ownership-order.mjs?v=1';

function menu(label,choices,update){
 const box=el('label','rc-menu'),select=el('select');
 select.setAttribute('aria-label',tr(label));
 for(const [key,text] of choices){
  const option=el('option','',text);option.value=key;select.append(option);
 }
 select.onchange=update;box.append(el('span','',label),select);return {box,select};
}
function evidence(d){
 const more=el('details','rc-more');
 const captures=d.steps?.some(s=>s.capture)?d.steps.map(s=>s.capture||s):null;
 more.append(el('summary','', 'Capture history'));
 for(const [label,rows] of [['Records',d.archive],['Name change',d.steps],['Original evidence',captures],['Alliance history',d.moves]]){
  if(!rows?.length)continue;
  more.append(el('h4','',label));
  for(const row of rows){
   const line=el('div','rc-proof'+(row.current?' rc-highlight':''));
   line.append(row.name?raw(row.name):names(row.before||row.after,row.before&&row.after));
   const source=row.name?(row.archived?'Archive':'Player profile'):row.origin||row.source;
   const meta=el('span','rc-meta');
   if(source)meta.append(el('span','',sources[source]||source));
   if(row.alliance||row.server)meta.append(raw([row.alliance,row.server?'#'+row.server:''].filter(Boolean).join(' · ')));
   if(row.origin!=='manual-order')meta.append(raw(dates(row.observed||row.seen)));
   if(row.decision)meta.append(el('strong','',labels[row.decision]));
   line.append(meta);more.append(line);
  }
 }
 return more;
}
export function mountReconciliation(host,{user,call,signal,openProfile}){
 const root=el('div','reconcile'),title=el('header','rc-top'),intro=el('div'),controls=el('div','rc-tabs'),
  shell=el('div','rc-shell'),rail=el('section','rc-rail'),rows=el('div','rc-rows'),pager=el('div','rc-pager'),
  detail=el('section','rc-detail'),notice=el('div','rc-notice'),search=el('input'),shared=el('input');
 let page=0,filter='pending',listRev=0,caseRev=0,selected='',saving=false,timer,photoRequest;
 const request=(args,save=false)=>call({action:save?'hub-content-save':'hub-content-list',kind:'account-ownership',operation:'reconcile',...args});
 const tabs={},filters={pending:'Pending',later:'Review later',reviewed:'Reviewed'};
 notice.setAttribute('role','status');notice.setAttribute('aria-live','polite');
 intro.append(el('h2','','Ownership Reconciliation'),el('p','','Review each name change in order, from oldest to newest.'));
 const pin=el('i','ad-pin');pin.setAttribute('aria-hidden','true');title.append(pin,intro);
 const refresh=btn('Refresh',()=>load(selected),'rc-quiet rc-refresh','reset');
 for(const [key,label] of Object.entries(filters)){
  const tab=tabs[key]=btn(label,()=>{filter=key;page=0;load();},'rc-tab');
  tab.append(raw('—','rc-count'));controls.append(tab);
 }
 const resetFilters=()=>{clearTimeout(timer);page=0;load();};
 const sort=menu('Sort by',[['priority','Priority'],['recent','Newest first'],['oldest','Oldest first'],['name','Player name'],['server','Server']],resetFilters);
 const scope=menu('Filter',[['all','All'],['changed','Name changes'],['same','Same name'],['multi','Multiple changes'],['undated','Missing date'],['conflict','Conflicting records']],resetFilters);
 const reset=btn('Clear filters',()=>{search.value='';shared.checked=false;scope.select.value='all';sort.select.value='priority';resetFilters();search.focus();},'rc-clear');
 const find=el('div','rc-find'),searchBox=el('label','rc-search'),check=el('label','rc-check');
 search.type='search';search.placeholder=tr('Name, player ID, alliance or server');search.setAttribute('aria-label',search.placeholder);
 searchBox.append(icon('search'),search);
 shared.type='checkbox';check.append(shared,el('span','','Multiple records only'));
 search.oninput=()=>{clearTimeout(timer);timer=setTimeout(()=>{page=0;load();},280);};
 search.onkeydown=e=>{if(e.key==='Enter'){clearTimeout(timer);page=0;load();}};
 shared.onchange=resetFilters;
 const menus=el('div','rc-menus'),checks=el('div','rc-checks');menus.append(sort.box,scope.box);
 checks.append(check,reset);find.append(searchBox,menus,checks);
 rail.append(find,rows,pager);shell.append(rail,detail);
 controls.append(refresh);
 rows.setAttribute('aria-label',tr('Records'));rows.setAttribute('role','group');
 detail.setAttribute('aria-label',tr('Compare'));
 const compact=()=>shell.clientWidth<760;
 const resize=new ResizeObserver(()=>{
  if(!compact()&&rows.querySelector('.rc-row')&&!detail.firstChild)rows.querySelector('.rc-row').click();
 });
 resize.observe(root);
 root.append(title,controls,notice,shell);host.replaceChildren(root);
 signal.addEventListener('abort',()=>{resize.disconnect();clearTimeout(timer);photoRequest?.abort();},{once:true});
 function present(show){
  root.classList.toggle('rc-reading',show);
  if(compact()&&show)controls.scrollIntoView({block:'start'});
 }
 function failure(panel,fn){
  panel.removeAttribute('aria-busy');
  panel.replaceChildren(el('p','rc-error','Unable to load. Try again.'),btn('Try again',fn,'rc-quiet','reset'));
 }
 async function load(prefer='',message=''){
  if(saving||signal.aborted)return;
  clearTimeout(timer);
  const rev=++listRev;caseRev++;photoRequest?.abort();
  reset.hidden=!search.value&&!shared.checked&&scope.select.value==='all'&&sort.select.value==='priority';
  rows.setAttribute('aria-busy','true');
  notice.textContent=message?tr(message):'';rows.replaceChildren(el('p','rc-empty','Loading…'));detail.replaceChildren();pager.replaceChildren();
  if(!prefer)present(false);
  for(const [key,tab] of Object.entries(tabs))tab.setAttribute('aria-pressed',String(filter===key));
  try{
   const focusCase=prefer.startsWith('name-')?prefer:undefined;
   const data=await request({query:search.value.trim(),filter,page,shared:shared.checked,sort:sort.select.value,scope:scope.select.value,focusCase});
   if(signal.aborted||rev!==listRev)return;
   if(!Array.isArray(data?.items))throw Error('Review list');
   const total=data[filter],last=Math.max(0,Math.ceil(total/20)-1);
   if(focusCase&&Number.isInteger(data.focusPage)&&data.focusPage!==page&&data.focusPage>=0&&data.focusPage<=last){
    page=data.focusPage;return load(prefer,message);
   }
   if(page>last){page=last;return load('',message);}
   for(const [key,tab] of Object.entries(tabs))tab.lastChild.textContent=number(data[key]);
   rows.removeAttribute('aria-busy');rows.replaceChildren();
   if(!data.items.length){
    rows.append(el('p','rc-empty','No results'));present(false);
    detail.append(el('p','rc-empty',filter==='pending'&&!search.value&&!shared.checked?'No pending changes':'No results'));return;
   }
   for(const item of data.items){
    const row=btn('',()=>select(item,true),'rc-row');
    row.dataset.id=item.id;
    const line=el('span','rc-row-text'),meta=el('span','rc-meta');
    meta.append(raw([item.alliance,item.server?'#'+item.server:'',item.uid].filter(Boolean).join(' · ')));
    if(item.shared)meta.append(el('span','rc-source','Shared player ID'));
    const rowDate=filter==='pending'?item.seen:item.reviewed_at;
    const preview=el('span','rc-row-time');
    if(filter==='pending'&&item.origin==='manual-order')preview.append(el('span','rc-source','Manual order'));
    else preview.append(icon('calendar'),raw(dates(rowDate,true),'','time'));
    if(item.conflict)preview.append(el('span','rc-conflict','Conflicting records'));
    else if(item.remaining>1&&filter!=='reviewed')preview.append(el('span','rc-source','Multiple changes'));
    const full=item.names?.length>2;
    line.append(full?nameChain(item.names,item.step,true):names(item.previous,item.following),meta,preview);
    if(filter==='reviewed')line.append(el('span','rc-result',decisionLabel(item,item.decision)));
    row.replaceChildren(identity(full?item.latest:item.following),line,icon('next'));rows.append(row);
   }
   const prev=btn('Previous',()=>{page--;load();},'rc-quiet','previous'),next=btn('Next',()=>{page++;load();},'rc-quiet','next');
   prev.disabled=page===0;next.disabled=page>=last;
   pager.append(prev,raw((page*20+1)+'–'+(page*20+data.items.length)+' / '+number(total)),next);
   const pick=data.items.find(i=>i.id===prefer)||data.items.find(i=>i.uid===prefer)||data.items[0];
   if(!compact()||prefer){
    select(pick,!!prefer);
    const selectedRow=[...rows.children].find(row=>row.dataset.id===pick.id);
    if(selectedRow&&selectedRow.offsetTop>rows.offsetTop+rows.clientHeight)rows.scrollTop=selectedRow.offsetTop-rows.offsetTop-12;
   }
  }catch{if(!signal.aborted&&rev===listRev){present(false);failure(rows,()=>load(prefer));}}
 }
 async function select(item,show){
  if(saving||signal.aborted)return;
  selected=item.id;
  const rev=++caseRev;photoRequest?.abort();photoRequest=new AbortController();
  for(const row of rows.children)row.setAttribute('aria-current',String(row.dataset.id===selected));
  detail.replaceChildren(el('p','rc-empty','Loading…'));if(show)present(true);
  try{
   const d=await request({caseId:item.id});
   if(signal.aborted||rev!==caseRev)return;
   if(!d?.version||d.id!==item.id||d.bucket!==filter){detail.replaceChildren(btn('Refresh',()=>load(),'rc-quiet'));return;}
   const photos=d.conflict?Promise.resolve([]):loadPhotos(user,d.key,photoRequest.signal).catch(()=>[]);
   render(d,photos);
  }catch{if(!signal.aborted&&rev===caseRev)failure(detail,()=>select(item,true));}
 }
 async function save(d,fields,panel){
  if(saving||signal.aborted)return;
  saving=true;clearTimeout(timer);root.inert=true;root.setAttribute('aria-busy','true');
  let result;
  try{result=await request({caseId:d.id,version:d.version,...fields},true);}
  catch{/* Retry requires a fresh read, including after an interrupted response. */}
  finally{saving=false;root.inert=false;root.removeAttribute('aria-busy');}
  if(signal.aborted)return;
  if(!result?.saved){
   panel.replaceChildren(el('p','rc-error','Unable to save. Reload the review if another reviewer changed it.'),btn('Refresh',()=>load(d.uid),'rc-quiet','reset'));return;
  }
  if(result.profileDecision)syncStatus({...result,decision:result.profileDecision});
  await load(fields.nameOrder?d.id:d.uid,'Saved');
 }
 function render(d,photos){
  const head=el('div','rc-case-head'),id=el('div','rc-id'),actions=el('div','rc-actions');
  const uid=el('span','rc-uid');uid.append(el('small','','Player ID'),raw(d.uid));
  id.append(names(d.previous,d.following),uid);
  head.append(btn('Back',()=>{present(false);rows.querySelector('[aria-current=true]')?.focus();},'rc-back rc-quiet','previous'),id);
  if(!d.conflict)head.append(btn('Open profile',()=>openProfile({key:d.key,name:d.archive?.find(a=>!a.archived)?.name||d.latest}),'rc-quiet','player'));

  const order=orderPanel(d,(names,locked)=>{
   const cancel=()=>{render(d,photos);detail.querySelector('.rc-reorder')?.focus();};
   const editor=orderEditor(names,locked,cancel,nameOrder=>save(d,{decision:'reorder',nameOrder},editor),d.recordings);
   detail.replaceChildren(head,editor,evidence(d));
   editor.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
  },()=>{
   const back=()=>{render(d,photos);detail.querySelector('.rc-review')?.focus();};
   const review=reviewHistory(d,back);
   review.onkeydown=e=>{if(e.key==='Escape')back();};
   detail.replaceChildren(head,review,evidence(d));
   review.querySelector('button').focus({preventScroll:true});
  });
  detail.replaceChildren(head);
  if(order)detail.append(order);
  if(d.origin!=='manual-order'&&(!d.seen||(d.origin==='duplicate'&&!d.previousFacts?.observed)||(d.previousFacts?.observed&&d.nextFacts?.observed&&Date.parse(d.previousFacts.observed)>=Date.parse(d.nextFacts.observed))))
   detail.append(el('p','rc-warning','Capture order is uncertain. Check the records before deciding.'));
  if(d.conflict)detail.append(el('p','rc-warning','This records your finding only. Both profiles stay separate.'));
  detail.append(comparison(d,photos),actions,evidence(d));
  if(d.bucket==='reviewed'){
   actions.append(el('strong','rc-saved',decisionLabel(d,d.decision)),raw(dates(d.reviewed)));return;
  }
  const choices=['same',d.status==='sold'?'sold_passed':'passed',...(d.status==='sold'?[]:['sold_passed'])];
  if(d.origin==='duplicate')choices.push('separate');
  if(d.bucket!=='later')choices.push('later');
  const choose=()=>{
   const options=el('div','rc-choices');
   for(const k of choices){
    const choice=btn(decisionLabel(d,k),()=>confirm(k),'rc-option',({same:'player',passed:'players',sold_passed:'alliance',later:'calendar',separate:'columns'})[k]);
    choice.dataset.choice=k;options.append(choice);
   }
   actions.replaceChildren(el('h3','','What happened?'),options);
  };
  const confirm=k=>{
   const impact=k==='later'?'Review later':d.conflict||k==='separate'?'This records your finding only. Both profiles stay separate.':k==='same'?'Both records stay with one owner.':'This saves a separate former owner profile. Awards stay with the game account.';
   const ok=btn('Confirm',()=>save(d,{decision:k},actions),'rc-confirm','check');
   const back=btn('Cancel',()=>{choose();actions.querySelector('[data-choice="'+k+'"]')?.focus();},'rc-quiet');
   actions.replaceChildren(el('h3','',decisionLabel(d,k)),names(d.previous,d.following));
   if(k!=='later')actions.append(el('p','',impact));
   const bar=el('div','rc-buttons');bar.append(back,ok);actions.append(bar);back.focus();
  };
  choose();
 }
 load();
}

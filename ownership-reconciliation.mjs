import {icon} from './hub-reports.mjs?v=1';
import {loadPhotos,matchingCopy,displayCopy} from './player-photos.mjs?v=1';
import {syncStatus} from './player-status.mjs?v=1';

const tr=s=>window.NovaHubI18n?.t(s)||s;
function el(tag,cls,text){
 const n=document.createElement(tag);
 if(cls)n.className=cls;
 if(text)n.textContent=tr(text);
 return n;
}
function raw(value,cls,tag='bdi'){
 const n=el(tag,cls);n.translate=false;n.textContent=value??'—';return n;
}
function btn(label,fn,cls,symbol){
 const n=el('button',cls);n.type='button';n.onclick=fn;
 if(symbol)n.append(icon(symbol));
 n.append(el('span','',label));return n;
}
const dates=v=>v&&Number.isFinite(Date.parse(v))?new Date(Date.parse(v)-7200000).toLocaleString(document.documentElement.lang||'en',
 {dateStyle:'medium',timeStyle:'short',timeZone:'UTC'}):tr('Not recorded');
const number=n=>Number(n||0).toLocaleString(document.documentElement.lang||'en');
const labels={same:'Same user with new name',passed:'New user with different name',sold_passed:'Sold to a new owner',later:'Review later',separate:'Keep records separate'};
const sources={history:'Previous in-game names',directory:'Player profile',scout:'Nova Scout',Scout:'Nova Scout',archive:'Archive',duplicate:'Shared player ID','confirmed-pair':'Shared player ID'};
const decisionLabel=(d,choice)=>d.previous===d.following&&choice==='same'?'Same player':d.previous===d.following&&choice==='passed'?'New owner':labels[choice];
function identity(name,cls){
 const face=raw(Array.from(name||'?')[0].toUpperCase(),'rc-face'+(cls?' '+cls:''),'span');
 face.setAttribute('aria-hidden','true');return face;
}
function names(a,b){
 const line=el('span','rc-names');line.append(raw(a));
 if(b&&a!==b)line.append(icon('next'),raw(b));
 return line;
}
function factsCard(d,previous,photos){
 const name=previous?d.previous:d.following;
 const info=(previous?d.previousFacts:d.nextFacts)||{};
 const card=el('section','rc-evidence'+(previous?'':' rc-newer'));
 const head=el('div','rc-face-line'),face=identity(name);
 head.append(face,raw(name,'','strong'));
 const stage=previous?'Earlier':d.latest===name&&!d.conflict?'Latest':'Next';
 card.append(el('span','rc-stage',stage),head);
 const loc=[info.alliance,info.server?'#'+info.server:''].filter(Boolean).join(' · ');
 card.append(loc?raw(loc,'rc-place'):el('span','rc-place','Not recorded'));
 const metrics=el('dl','rc-facts');
 for(const [label,k] of [['HQ','hq'],['Power','power'],['Kills','kills']]){
  const cell=el('div'),value=info[k];
  cell.append(el('dt','',label),raw(value==null?'—':/^\d+$/.test(value)?number(value):value,'','dd'));metrics.append(cell);
 }
 card.append(metrics);
 const meta=el('div','rc-meta');
 if(info.source)meta.append(el('span','rc-source',sources[info.source]||info.source));
 meta.append(raw(dates(info.observed),'','time'));card.append(meta);
 // A newer portrait must never be presented as an earlier owner.
 if(d.previous!==d.following&&(!previous||d.seen))photos.then(rows=>{
  if(face.isConnected)displayCopy(face,matchingCopy(rows,name,previous?d.seen:null));
 });
 return card;
}
function evidence(d){
 const more=el('details','rc-more');
 more.append(el('summary','', 'Capture history'));
 for(const [label,rows] of [['Records',d.archive],['Name change',d.steps],['Alliance history',d.moves]]){
  if(!rows?.length)continue;
  more.append(el('h4','',label));
  for(const row of rows){
   const line=el('div','rc-proof'+(row.current?' rc-highlight':''));
   line.append(row.name?raw(row.name):names(row.before||row.after,row.before&&row.after));
   const source=row.name?(row.archived?'Archive':'Player profile'):row.origin||row.source;
   const meta=el('span','rc-meta');
   if(source)meta.append(el('span','',sources[source]||source));
   if(row.alliance||row.server)meta.append(raw([row.alliance,row.server?'#'+row.server:''].filter(Boolean).join(' · ')));
   meta.append(raw(dates(row.observed||row.seen)));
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
 intro.append(el('h2','','Ownership Reconciliation'),el('p','','Compare names on the same player ID. The latest capture comes last.'));
 title.append(intro,btn('Refresh',()=>load(selected),'rc-quiet','reset'));
 for(const [key,label] of Object.entries(filters)){
  const tab=tabs[key]=btn(label,()=>{filter=key;page=0;load();},'rc-tab');
  tab.append(raw('—','rc-count'));controls.append(tab);
 }
 const find=el('div','rc-find'),searchBox=el('label','rc-search'),check=el('label','rc-check');
 search.type='search';search.placeholder=tr('Name, player ID, alliance or server');search.setAttribute('aria-label',search.placeholder);
 searchBox.append(icon('search'),search);
 shared.type='checkbox';check.append(shared,el('span','','Multiple records only'));
 search.oninput=()=>{clearTimeout(timer);timer=setTimeout(()=>{page=0;load();},280);};
 search.onkeydown=e=>{if(e.key==='Enter'){clearTimeout(timer);page=0;load();}};
 shared.onchange=()=>{page=0;load();};
 find.append(searchBox,check);rail.append(find,rows,pager);shell.append(rail,detail);
 root.append(title,controls,notice,shell);host.replaceChildren(root);
 signal.addEventListener('abort',()=>{clearTimeout(timer);photoRequest?.abort();},{once:true});
 function present(show){
  root.classList.toggle('rc-reading',show);
  if(window.matchMedia('(max-width: 840px)').matches&&show)controls.scrollIntoView({block:'start'});
 }
 function failure(panel,fn){
  panel.replaceChildren(el('p','rc-error','Unable to load. Try again.'),btn('Try again',fn,'rc-quiet','reset'));
 }
 async function load(prefer='',message=''){
  if(saving||signal.aborted)return;
  clearTimeout(timer);
  const rev=++listRev;caseRev++;photoRequest?.abort();
  notice.textContent=tr(message);rows.replaceChildren(el('p','rc-empty','Loading…'));detail.replaceChildren();pager.replaceChildren();
  if(!prefer)present(false);
  for(const [key,tab] of Object.entries(tabs))tab.setAttribute('aria-pressed',String(filter===key));
  try{
   const data=await request({query:search.value.trim(),filter,page,shared:shared.checked});
   if(signal.aborted||rev!==listRev)return;
   if(!Array.isArray(data?.items))throw Error('Review list');
   const total=data[filter],last=Math.max(0,Math.ceil(total/20)-1);
   if(page>last){page=last;return load('',message);}
   for(const [key,tab] of Object.entries(tabs))tab.lastChild.textContent=number(data[key]);
   rows.replaceChildren();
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
    line.append(names(item.previous,item.following),meta);
    if(filter==='reviewed')line.append(el('span','rc-result',decisionLabel(item,item.decision)));
    row.replaceChildren(identity(item.following),line,icon('next'));rows.append(row);
   }
   const prev=btn('Previous',()=>{page--;load();},'rc-quiet','previous'),next=btn('Next',()=>{page++;load();},'rc-quiet','next');
   prev.disabled=page===0;next.disabled=page>=last;
   pager.append(prev,raw((page*20+1)+'–'+(page*20+data.items.length)+' / '+number(total)),next);
   const pick=data.items.find(i=>i.id===prefer)||data.items.find(i=>i.uid===prefer)||data.items[0];
   if(!window.matchMedia('(max-width: 840px)').matches||prefer){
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
 function render(d,photos){
  const head=el('div','rc-case-head'),id=el('div','rc-id'),cards=el('div','rc-compare'),actions=el('div','rc-actions');
  id.append(el('small','','Player ID'),raw(d.uid,'','strong'));
  head.append(btn('Back',()=>present(false),'rc-back rc-quiet','previous'),id);
  if(!d.conflict)head.append(btn('Open profile',()=>openProfile({key:d.key,name:d.archive?.find(a=>!a.archived)?.name||d.latest}),'rc-quiet','player'));
  cards.append(factsCard(d,true,photos),factsCard(d,false,photos));
  const steps=el('div','rc-chain');
  if(d.steps?.length>1){
   steps.append(raw(d.steps[0].before));
   for(const s of d.steps){steps.append(icon('next'),raw(s.after,s.current?'rc-step':''));}
  }
  const meta=el('div','rc-meta rc-context');
  meta.append(el('span','rc-source',sources[d.origin]||d.origin),raw(dates(d.seen)),el('span','','Server time'));
  detail.replaceChildren(head,steps,cards,meta);
  if(!d.seen||d.origin==='duplicate'&&!d.previousFacts?.observed||d.previousFacts?.observed&&d.nextFacts?.observed&&Date.parse(d.previousFacts.observed)>=Date.parse(d.nextFacts.observed))
   detail.append(el('p','rc-warning','Capture order is uncertain. Check the records before deciding.'));
  if(d.conflict)detail.append(el('p','rc-warning','This records your finding only. Both profiles stay separate.'));
  detail.append(evidence(d),actions);
  if(d.bucket==='reviewed'){
   actions.append(el('strong','rc-saved',decisionLabel(d,d.decision)),raw(dates(d.reviewed)));return;
  }
  const choices=['same',d.status==='sold'?'sold_passed':'passed',...(d.status==='sold'?[]:['sold_passed'])];
  if(d.origin==='duplicate')choices.push('separate');
  if(d.bucket!=='later')choices.push('later');
  const choose=()=>{
   const options=el('div','rc-choices');
   for(const k of choices)options.append(btn(decisionLabel(d,k),()=>confirm(k),'rc-option',({same:'player',passed:'players',sold_passed:'alliance',later:'calendar',separate:'columns'})[k]));
   actions.replaceChildren(el('h3','','What happened?'),options);
  };
  const confirm=k=>{
   const impact=k==='later'?'Review later':d.conflict||k==='separate'?'This records your finding only. Both profiles stay separate.':k==='same'?'Both records stay with one owner.':'This saves a separate former owner profile. Awards stay with the game account.';
   const ok=btn('Confirm',async()=>{
    if(saving||signal.aborted)return;
    saving=true;clearTimeout(timer);root.inert=true;root.setAttribute('aria-busy','true');
    let result;
    try{result=await request({caseId:d.id,version:d.version,decision:k},true);}
    catch{/* Retry requires a fresh read, including after an interrupted response. */}
    finally{saving=false;root.inert=false;root.removeAttribute('aria-busy');}
    if(signal.aborted)return;
    if(!result?.saved){
     actions.replaceChildren(el('p','rc-error','Unable to save. Reload the review if another reviewer changed it.'),btn('Refresh',()=>load(d.uid),'rc-quiet','reset'));return;
    }
    if(result.profileDecision)syncStatus({...result,decision:result.profileDecision});
    await load(d.uid,'Saved');
   },'rc-confirm','check');
   const back=btn('Cancel',()=>{choose();actions.querySelector('button')?.focus();},'rc-quiet');
   actions.replaceChildren(el('h3','',decisionLabel(d,k)),names(d.previous,d.following));
   if(k!=='later')actions.append(el('p','',impact));
   const bar=el('div','rc-buttons');bar.append(back,ok);actions.append(bar);back.focus();
  };
  choose();
 }
 load();
}

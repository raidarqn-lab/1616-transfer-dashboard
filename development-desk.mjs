import {sectionNames,sectionChoices} from './desk-categories.mjs?v=1';
import {relationships,translationBox} from './desk-reports.mjs?v=1';
import {priorities,tabs,drawPlan,drawList,issueCard,assignments,discussion} from './desk-planning.mjs?v=3';
import {user} from './live-session-state.js?v=remember-1';
import {bountyConnection as config} from './nova-bounty-config.js';
const areas={transfer:'Transfer Application',passport:'Player Passport',hub:'Alliance Hub',frontier:'Frontier Desk',art:'Season 5 Artwork',other:'Other'};
const reportSites={
 transfer:{name:'1616 Application Form',url:'https://join1616.com/'},
 hub:{name:'Alliance Hub database (leadership only)',url:'https://portal.join1616.com/alliance-hub.html'},
 frontier:{name:'Frontier Desk database (transfer leads only)',url:'https://portal.join1616.com/live.html'},
 passport:{name:'Member Portal/Player Passport',url:'https://nova.join1616.com/'},
 art:{name:'Season Graphics',url:'https://join1616.com/S5bg/'},
};
const states={review:'Under review',planned:'Planned',progress:'In progress',resolved:'Resolved'};
const node=(tag,text,cls)=>{
 const el=document.createElement(tag);
 if(cls)el.className=cls;
 if(text!=null)el.textContent=text;
 return el;
};
function literal(tag,text){
 const el=node(tag,text);el.translate=false;el.dir='auto';return el;
}
function button(text,run,cls){
 const b=node('button',text,cls);b.type='button';b.onclick=run;return b;
}
function field(name,control){
 const wrap=node('label');wrap.append(node('span',name),control);return wrap;
}
function select(choices,value){
 const s=node('select');
 for(const [id,name] of Object.entries(choices))s.add(new Option(name,id));
 s.value=value;return s;
}
function area(value,limit){
 const input=node('textarea');input.maxLength=limit;input.rows=3;input.value=value;input.dir='auto';input.translate=false;return input;
}
function fillSections(control,area,filter=false){
 const keys=sectionChoices(area,document.documentElement.lang||'en',window.NovaHubI18n?.t||String);
 for(const option of [...control.options])option.remove();
 if(filter)control.add(new Option('Any',''));
 for(const key of keys)control.add(new Option(sectionNames[key],key));
 control.value=filter?'':'general';
}
export function createDesk(root,call){
 let releaseImages=()=>{},commentDirty=()=>false;
 let generation=0,page=0,selected=null,data,dirty=false,writing=false,view='List',focus=null;
 root.classList.add('feedback-desk');
 const controls=node('fieldset'),msg=node('p',null,'fd-message'),body=node('div');
 const top=node('div',null,'fd-row'),title=node('h1','Development Desk');
 const filter=select({'':'All areas',...areas},''),state=select({'':'All statuses',...states},'');
 const priorityFilter=select({'':'All priorities',...priorities},''),assigned=select({'':'All reviewers'},'');
 const filters=node('div',null,'fd-filters'),detail=node('div',null,'fd-detail'),queue=node('div',null,'fd-queue');
 const workspace=node('div',null,'fd-workspace'),plan=node('div');
 const next=button('Next',()=>move(1)),prev=button('Previous',()=>move(-1)),count=literal('span','');
 const pages=node('div',null,'fd-row'),bar=node('div',null,'fd-row fd-toolbar');
 const listPrefs={key:'priority',dir:1,groupBy:'status',closed:new Set()};
 const modes=tabs(name=>{
  if(!canLeave())return;
  view=name;page=0;focus=selected=null;load();
 });
 let scope='all',term='';
 const quick=node('div',null,'fd-quick'),search=node('input');
 search.type='search';search.maxLength=100;search.placeholder='Search reports';search.setAttribute('aria-label','Search reports');
 const scopeButtons=Object.entries({all:'All reports',mine:'My work',none:'Unassigned',grouped:'Grouped reports',overdue:'Overdue'}).map(([key,title])=>{
  const b=button('',()=>{
   if(canLeave()){scope=key;page=0;selected=null;load()}
  });
  const total=node('b');b.append(node('span',title),total);quick.append(b);return {b,key,total};
 });
 const runSearch=()=>{
  if(term===search.value.trim())return;
  if(!canLeave()){search.value=term;return}
  term=search.value.trim();page=0;selected=null;load();
 };
 search.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();runSearch()}};
 search.onsearch=runSearch;
 search.oninput=()=>{if(!search.value&&term)runSearch()};
 const searchWrap=node('div',null,'fd-search');searchWrap.append(search,button('Search',runSearch));
 const back=button('Back',()=>{if(canLeave()){focus=null;load()}});
 pages.append(prev,count,next);
 msg.setAttribute('role','status');
 const add=button('New report',createReport,'fd-primary fd-new');
 const actions=node('div',null,'fd-row'),refresh=button('Refresh',()=>{if(canLeave())load()},'fd-refresh');
 const composer=node('article',null,'fd-create');
 composer.hidden=add.hidden=true;
 actions.append(refresh,add);top.append(title,searchWrap,actions);
 const sub=select({},''),more=node('div',null,'fd-filters fd-more');
 const facets={
  subcategory:sub,reportType:select({'':'Any',bug:'Bug',idea:'Idea'},''),
  source:select({'':'Any',hub:'Alliance Hub',discord:'Discord'},''),
  due:select({'':'Any',week:'Next 7 days',scheduled:'Scheduled',none:'Unscheduled',overdue:'Overdue'},''),
  images:select({'':'Any',yes:'Yes',no:'No'},'')
 };
 fillSections(sub,'',true);
 const selectedFilters=()=>Object.fromEntries(Object.entries(facets).map(([key,c])=>[key,c.value]));
 more.append(field('Subcategory',sub),field('Type',facets.reportType),field('Source',facets.source),
  field('Release date',facets.due),field('Screenshots',facets.images));
 const tools=node('div',null,'fd-row fd-filter-tools'),badge=literal('b','');
 let expanded=false;
 const toggle=button('',()=>{
  expanded=!expanded;more.hidden=!expanded;toggle.setAttribute('aria-expanded',String(expanded));
 },'fd-filter-toggle');
 toggle.append(node('span','More filters'),badge);
 const reset=button('Clear filters',()=>{
  if(!canLeave())return;
  for(const c of selectors){c.value='';previous.set(c,'')}
  fillSections(sub,'',true);scope='all';search.value=term='';selected=null;page=0;load();
 },'fd-reset');
 tools.append(toggle,reset);bar.append(modes.group,tools,back);
 filters.append(field('Area',filter),field('Status',state),field('Priority',priorityFilter),field('Assigned to',assigned));
 workspace.append(queue,detail);
 body.append(bar,quick,filters,more,plan,workspace,pages);
 controls.append(top,msg,composer,body);
 root.append(controls);
 const request=(operation,args={},write=false)=>call({action:write?'hub-content-save':'hub-content-list',kind:'development-desk',operation,...args});
 const canLeave=()=>!(dirty||commentDirty())||confirm('Discard unsaved changes?');
 const say=text=>{msg.textContent=text};
 const selectors=[filter,state,priorityFilter,assigned,...Object.values(facets)],previous=new Map();
 for(const control of selectors){
  control.onchange=()=>{
   if(!canLeave()){control.value=previous.get(control)||'';return}
   if(control===filter){
    const prior=sub.value;
    fillSections(sub,filter.value,true);
    if([...sub.options].some(o=>o.value===prior))sub.value=prior;
    previous.set(sub,sub.value);
   }
   previous.set(control,control.value);page=0;selected=focus=null;load();
  };
 }
 function sortSites(){
  const picker=composer.querySelector('.fd-site-picker');
  if(!picker)return;
  const selected=picker.value,translate=window.NovaHubI18n?.t||String;
  const byName=new Intl.Collator(document.documentElement.lang||'en',{numeric:true});
  const sites=Object.entries(reportSites).sort(([,a],[,b])=>byName.compare(translate(a.name),translate(b.name)));
  for(const option of [...picker.options])option.remove();
  for(const [key,site] of sites){
   const option=new Option(site.name,key);
   option.dataset.address=site.url;
   picker.add(option);
  }
  picker.add(new Option(areas.other,'other'));
  picker.value=selected;
 }
 function resetComposer(){
  window.removeEventListener('nova-language-change',sortSites);
  composer.hidden=true;composer.replaceChildren();refresh.hidden=false;add.hidden=!data;searchWrap.hidden=!!focus||!data;
 }
 function createReport(){
  if(!data||writing||!canLeave())return;
  const type=select({idea:'Idea',bug:'Bug'},'idea'),product=select(areas,filter.value||'hub');
  product.className='fd-site-picker';
  const site=node('div',null,'fd-site'),address=literal('a','');
  address.dir='ltr';address.target='_blank';address.rel='noopener noreferrer';
  site.append(field('Area',product),address);
  const section=select({},'');section.className='fd-subcategory';
  product.onchange=()=>{
   fillSections(section,product.value);
   const url=reportSites[product.value]?.url;
   address.hidden=!url;
   if(url)address.href=url;else address.removeAttribute('href');
   address.textContent=url||'';
  };
  const priority=select(priorities,'normal'),headline=node('input'),details=area('',1800);
  headline.maxLength=100;headline.dir='auto';headline.translate=false;details.rows=6;
  headline.required=details.required=true;
  const choices=node('div',null,'fd-row'),buttons=node('div',null,'fd-row');
  const clientKey=crypto.randomUUID();
  const submit=button('Create report',()=>{
   if(submit.disabled||writing)return;
   write('create',{clientKey,reportType:type.value,area:product.value,subcategory:section.value,priority:priority.value,
    title:headline.value.trim(),details:details.value.trim()});
  },'fd-primary');
  const sync=()=>{submit.disabled=!headline.value.trim()||!details.value.trim()};
  headline.oninput=details.oninput=sync;sync();
  const cancel=button('Cancel',()=>{
   if((headline.value||details.value)&&!confirm('Discard unsaved changes?'))return;
   resetComposer();body.hidden=false;say('');add.focus();
  });
  choices.append(field('Type',type),field('Priority',priority));
  buttons.append(cancel,submit);
  composer.append(node('h2','New report'),node('small','Only reviewers can see this report.'),choices,site,field('Subcategory',section),
   field('Title',headline),field('Details',details),buttons);
  sortSites();product.onchange();
  window.addEventListener('nova-language-change',sortSites);
  if(sub.value&&[...section.options].some(o=>o.value===sub.value))section.value=sub.value;
  body.hidden=searchWrap.hidden=refresh.hidden=add.hidden=true;composer.hidden=false;say('');headline.focus();
 }
 function move(n){if(canLeave()){page+=n;selected=null;load()}}
 function clear(){
  releaseImages();releaseImages=()=>{};commentDirty=()=>false;
  data=null;resetComposer();dirty=false;writing=false;detail.replaceChildren();queue.replaceChildren();plan.replaceChildren();
  body.hidden=true;body.style.minHeight='';controls.disabled=false;
 }
 function close(){generation++;clear();scope='all';term=search.value='';assigned.replaceChildren();for(const c of selectors)c.value='';previous.clear();fillSections(sub,'',true);expanded=false;focus=selected=null;page=0;say('')}
 function denied(){close();say('Access denied')}
 window.addEventListener('pagehide',close);
 window.addEventListener('pageshow',event=>{if(event.persisted&&!root.hidden)load()});
 async function load(notice=''){
  const ticket=++generation;
  resetComposer();add.hidden=true;
  const who=assigned.value;
  if(!body.hidden)body.style.minHeight=body.offsetHeight+'px';
  releaseImages();releaseImages=()=>{};commentDirty=()=>false;dirty=false;writing=false;data=null;
  controls.disabled=true;say('Loading…');
  try{
   const planning=view!=='Queue'&&!focus;
   const criteria={...selectedFilters(),scope,search:term,area:filter.value,status:state.value,priority:priorityFilter.value,assigned:who};
   const result=await request(planning?'plan':'list',focus?{id:focus}:{...criteria,page:planning?0:page});
   if(ticket!==generation)return;
   if(result?.allowed!==true)return denied();
   if(!Array.isArray(result.reports)||!Array.isArray(result.reviewers))throw Error();
   if(planning){
    for(let n=1;result.reports.length<result.total;n++){
     const more=await request('plan',{...criteria,page:n});
     if(ticket!==generation)return;
     if(more?.allowed!==true)return denied();
     if(!more.reports.length)break;
     result.reports.push(...more.reports);
    }
    result.reports=[...new Map(result.reports.map(r=>[r.id,r])).values()];
   }
   data=result;
   assigned.replaceChildren(new Option('All reviewers',''),new Option('Unassigned','none'));
   for(const p of data.reviewers){const o=new Option(p.name,p.id);o.translate=false;assigned.add(o)}
   assigned.value=who;
   if(assigned.selectedIndex<0){assigned.value='';page=0;return load()}
   if(!planning&&!focus&&!data.reports.length&&page>0){page=0;return load(notice)}
   modes.select(view);add.hidden=false;
   back.hidden=!focus;filters.hidden=!!focus;
   quick.hidden=tools.hidden=searchWrap.hidden=!!focus;
   const active=Object.values(facets).filter(c=>c.value).length;
   badge.hidden=!active;badge.textContent=active;
   toggle.setAttribute('aria-expanded',String(expanded));
   more.hidden=!!focus||!expanded;
   reset.hidden=!term&&scope==='all'&&!selectors.some(c=>c.value);
   for(const {b,key,total} of scopeButtons){
    b.setAttribute('aria-pressed',String(scope===key));total.textContent=data.counts?.[key]??(key==='all'?data.total:0);
   }
   body.style.minHeight='';detail.replaceChildren();queue.replaceChildren();plan.replaceChildren();
   body.hidden=false;workspace.hidden=planning;plan.hidden=!planning;
   pages.hidden=planning||!!focus||data.total<=25;
   if(planning){
    const open=report=>{focus=selected=report.id;load()};
    if(view==='List'){
     drawList(plan,data,states,areas,listPrefs,open,saveRow,value=>{dirty=value});
    }else drawPlan(plan,view,data,states,areas,open,(report,status)=>{
     if(!writing)write('move',{id:report.id,revision:report.revision,status});
    });
    showCovers();
   }else{
    queue.hidden=!!focus;workspace.classList.toggle('fd-focused',!!focus);
    selected=data.reports.find(r=>r.id===selected)?.id??data.reports[0]?.id;
    prev.disabled=page===0;next.disabled=25*(page+1)>=data.total;
    count.textContent=(page+1)+' / '+Math.ceil(data.total/25);
    showQueue();
   }
   say(notice);
  }catch{if(ticket===generation){clear();say('Could not load reports. Try again.')}}
  finally{if(ticket===generation)controls.disabled=false}
 }
 async function saveRow(report,fields){
  if(writing)return;
  const ticket=generation;
  writing=true;controls.disabled=true;say('Saving…');
  try{
   // The plan intentionally omits private notes. Read this row before saving
   // and reject any intervening edit, including one made during the save.
   const result=await request('list',{id:report.id});
   if(ticket!==generation)return;
   if(result?.allowed!==true)return denied();
   const current=result.reports.find(r=>r.id===report.id);
   if(!current||current.revision!==report.revision){
    say('This record changed. Refresh before saving.');
    msg.scrollIntoView({block:'nearest'});return;
   }
   const {id,revision,notes,assignee,support}=current;
   if(typeof notes!=='string'||!Array.isArray(support)||assignee===undefined)throw Error();
   writing=false;
   await write('save',{id,revision,notes,assignee,support,...fields});
  }catch{
   if(ticket===generation){say('Could not load reports. Try again.');msg.scrollIntoView({block:'nearest'})}
  }finally{
   if(ticket===generation){writing=false;controls.disabled=false}
  }
 }
 async function write(operation,args){
  if(writing)return;
  if(operation!=='create'&&commentDirty()&&!confirm('Discard unsaved changes?'))return;
  const ticket=generation;
  const listScroll=operation!=='create'&&plan.querySelector('.fd-grid-scroll');
  const scrollPosition=listScroll&&{left:listScroll.scrollLeft,top:listScroll.scrollTop};
  writing=true;controls.disabled=true;say('Saving…');
  try{
   const result=await request(operation,args,true);
   if(ticket!==generation)return;
   if(result?.allowed===false){clear();say('Access denied');return}
   if(result?.conflict){say('This record changed. Refresh before saving.');return}
   if(result?.published){say('Withdraw the public summary before grouping this report.');return}
   if(result?.nested){say('Choose a main report without a parent. Unlink any child reports first.');return}
   if(result?.invalid&&operation==='link'){say('Choose a different report.');return}
   if(result?.invalid){say('Check the fields and reviewer account.');return}
   if(result?.saved!==true)throw Error();
   if(operation==='create'){
    if(!Number.isSafeInteger(result.id)||result.id<1)throw Error();
    focus=selected=result.id;
   }
   if(operation==='delete'){
    focus=selected=null;
    cleanupImages();
   }
   if(listScroll&&Object.hasOwn(args,listPrefs.groupBy))listPrefs.closed.delete(args[listPrefs.groupBy]);
   await load('Saved');
   if(listScroll&&ticket+1===generation){
    const grid=plan.querySelector('.fd-grid-scroll');
    grid?.scrollTo(scrollPosition);
    const row=grid?.querySelector('[data-report="'+args.id+'"]');
    if(row){
     row.classList.add('fd-arrived');
     row.querySelector('.fd-open').focus({preventScroll:true});
     if(row.getBoundingClientRect().bottom>grid.getBoundingClientRect().bottom||
        row.getBoundingClientRect().top<grid.getBoundingClientRect().top+48)row.scrollIntoView({block:'center',inline:'nearest'});
    }
   }
   if(operation==='move'&&ticket+1===generation){
    const card=plan.querySelector('[data-report="'+args.id+'"]');
    if(card){card.classList.add('fd-arrived');card.focus({preventScroll:true});card.scrollIntoView({block:'nearest'})}
   }
  }catch{if(ticket===generation)say('Save unconfirmed. Refresh to check.')}
  finally{
   if(ticket===generation){controls.disabled=false;writing=false}
   if(msg.textContent&&(!(listScroll||operation==='move')||msg.textContent!=='Saved'))msg.scrollIntoView({block:'nearest'});
  }
 }
 async function cleanupImages(){
  try{
   await fetch(config.endpoint.replace('/nova-bounty','/feedback-discord/cleanup'),{
    method:'POST',headers:{apikey:config.anonKey,'X-Portal-Token':await user.getIdToken()},
    redirect:'error',cache:'no-store',keepalive:true,signal:AbortSignal.timeout(25000)
   });
  }catch{/* The removal queue is retried by the next signed intake. */}
 }
 function showQueue(){
  releaseImages();releaseImages=()=>{};
  queue.replaceChildren();detail.replaceChildren();dirty=false;
  if(!data.reports.length){detail.append(node('p','No reports found'));return}
  for(const report of data.reports){
   const entry=issueCard(report,new Map(data.reviewers.map(p=>[p.id,p])),areas,()=>{
    if(selected!==report.id&&canLeave()){selected=report.id;showQueue();say('')}
    if(selected===report.id&&matchMedia('(max-width:760px)').matches)detail.scrollIntoView({block:'start'});
   });
   entry.setAttribute('aria-pressed',String(report.id===selected));
   entry.append(node('small',states[report.status]));
   queue.append(entry);
   if(report.id===selected)edit(report);
  }
 }
 async function fetchImage(id,slot,signal){
  const image=await fetch(config.endpoint.replace('/nova-bounty','/feedback-discord/image'),{
   method:'POST',headers:{'Content-Type':'application/json',apikey:config.anonKey,'X-Portal-Token':await user.getIdToken()},
   body:JSON.stringify({id,slot}),cache:'no-store',redirect:'error',
   signal:AbortSignal.any([signal,AbortSignal.timeout(20000)])
  });
  if(!image.ok||!/^image\/(png|jpeg|webp)$/.test(image.headers.get('Content-Type')))throw Error();
  const blob=await image.blob();
  if(signal.aborted)throw Error();
  return URL.createObjectURL(blob);
 }
 function showCovers(){
  const targets=plan.querySelectorAll('[data-cover]');
  if(!targets.length)return;
  const scope=new AbortController(),loaded=new Map(),pending=[];
  let active=0;
  function pump(){
   while(active<3&&pending.length&&!scope.signal.aborted){
    const cover=pending.shift();
    if(!cover.isConnected)continue;
    active++;
    fetchImage(Number(cover.dataset.cover),1,scope.signal).then(src=>{
     if(scope.signal.aborted||!cover.isConnected){URL.revokeObjectURL(src);return}
     loaded.set(cover,src);
     const img=node('img');img.alt='';img.draggable=false;img.src=src;
     img.onerror=()=>cover.remove();cover.replaceChildren(img);
    }).catch(()=>cover.remove()).finally(()=>{active--;pump()});
   }
  }
  const observer=new IntersectionObserver(entries=>{
   for(const entry of entries)if(entry.isIntersecting){
    observer.unobserve(entry.target);pending.push(entry.target);
   }
   pump();
  });
  targets.forEach(t=>observer.observe(t));
  releaseImages=()=>{scope.abort();observer.disconnect();for(const url of loaded.values())URL.revokeObjectURL(url)};
 }
 function showImages(info,report,comments){
  if(![1,2].includes(report.imageCount))return;
  const files=node('div',null,'fd-images'),scope=new AbortController(),urls=[];
  const dialog=node('dialog',null,'fd-viewer'),full=node('img'),stage=node('div',null,'fd-stage');
  const pins=node('div',null,'fd-pins'),caption=node('p',null,'fd-caption'),toolbar=node('div',null,'fd-row');
  let current=0,placing=false;
  const place=button('Add pin',()=>toggle(!placing),'fd-primary');
  function toggle(value){
   placing=value;for(const pin of pins.children)pin.classList.remove('fd-selected');place.setAttribute('aria-pressed',String(value));
   stage.classList.toggle('fd-placing',value);
   caption.textContent=value?'Choose a spot on the screenshot.':'';
  }
  toolbar.append(place,button('Close',()=>dialog.close()));
  stage.append(full,pins);
  dialog.setAttribute('aria-label','Full Screenshot');
  dialog.append(toolbar,stage,caption);
  dialog.onclose=()=>{full.removeAttribute('src');pins.replaceChildren();current=0};
  dialog.onclick=e=>{if(e.target===dialog)dialog.close()};
  full.onclick=e=>{
   if(!placing)return;
   const rect=full.getBoundingClientRect();
   const fraction=n=>Number(Math.max(0,Math.min(1,n)).toFixed(5));
   const pin={slot:current,x:fraction((e.clientX-rect.left)/rect.width),y:fraction((e.clientY-rect.top)/rect.height)};
   dialog.close();comments.attach(pin);
  };
  function drawPins(){
   pins.replaceChildren();
   for(const [index,comment] of comments.entries().entries()){
    const pin=comment.pin;
    if(pin?.slot!==current)continue;
    const marker=button(String(index+1),()=>{
     toggle(false);for(const pin of pins.children)pin.classList.toggle('fd-selected',pin===marker);caption.replaceChildren(literal('b',comment.name),literal('span',comment.body));
    },'fd-pin');
    marker.style.left=(pin.x*100)+'%';marker.style.top=(pin.y*100)+'%';marker.title=comment.name+' · '+comment.body;
    pins.append(marker);
   }
  }
  function expand(slot,index){
   if(!urls[slot]){files.children[slot-1]?.focus();return}
   current=slot;full.src=urls[slot];full.alt='Screenshot '+slot;
   toggle(false);drawPins();dialog.showModal();
   if(index!=null)[...pins.children].find(b=>b.textContent===String(index+1))?.click();
  }
  comments.onPin(expand,()=>{if(dialog.open)drawPins()});
  info.append(node('small','Screenshot evidence'),files,dialog);
  releaseImages=()=>{
   scope.abort();
   if(dialog.open)dialog.close();
   for(const url of urls)if(url)URL.revokeObjectURL(url);
  };
  for(let slot=1;slot<=report.imageCount;slot++){
   const tile=button('Loading…',loadImage,'fd-image');
   files.append(tile);
   async function loadImage(){
    tile.disabled=true;
    tile.textContent='Loading…';
    try{
     const src=await fetchImage(report.id,slot,scope.signal);
     if(scope.signal.aborted){URL.revokeObjectURL(src);return}
     if(urls[slot])URL.revokeObjectURL(urls[slot]);
     urls[slot]=src;
     const thumbnail=node('img');
     thumbnail.alt='Screenshot '+slot;
     thumbnail.src=src;
     await thumbnail.decode();
     if(scope.signal.aborted)return;
     tile.replaceChildren(thumbnail,node('span','View Screenshot'));
     tile.onclick=()=>expand(slot);
    }catch{
     if(!scope.signal.aborted)tile.replaceChildren(node('span','Screenshot could not be loaded.'),node('span','Retry Screenshot'));
    }finally{tile.disabled=false}
   }
   loadImage();
  }
 }
 function edit(report){
  const id=report.id,revision=report.revision;
  const info=node('article'),line=node('div',null,'fd-row');
  line.append(literal('b',report.reference),node('span',areas[report.area]),literal('time',new Date(report.created).toLocaleString()));
  if(report.subcategory&&report.subcategory!=='general')line.append(node('span',sectionNames[report.subcategory]));
  info.append(line,literal('h2',report.title),literal('p',report.details));
  for(const [key,label] of [['context','Additional context'],['device','Device and browser'],['author','Discord ID']]){
   if(report[key])info.append(node('small',label),literal('p',report[key]));
  }
  info.append(translationBox(()=>[report.title,report.details,report.context,report.device].filter(Boolean).join('\n\n')));
  if(report.source==='hub'){
   info.append(node('small','Created by'),literal('p',report.hubAuthor),node('small','Alliance Hub'));
  }else if(report.username||report.displayName){
   const handle=report.username?'@'+report.username:'';
   info.append(node('small','Discord username'),literal('p',[report.displayName,handle].filter(Boolean).join(' · ')));
  }

  const settings=node('article'),row=node('div',null,'fd-row'),status=select(states,report.status);
  const priority=select(priorities,report.priority||'normal'),target=node('input');
  target.type='date';target.value=report.target||'';
  const team=assignments(data.reviewers,report,()=>sync());
  row.classList.add('fd-settings');
  const topic=select({},'');fillSections(topic,report.area);
  topic.value=report.subcategory||'general';
  row.append(field('Status',status),field('Priority',priority),field('Anticipated release date',target),field('Subcategory',topic));
  const comments=discussion(report,request,denied,n=>{report.commentCount=n});
  commentDirty=comments.dirty;
  showImages(info,report,comments);
  const notes=area(report.notes,3000),summary=area(report.published?.summary||'',400);
  const changed=()=>topic.value!==(report.subcategory||'general')||status.value!==report.status||team.changed()||priority.value!==(report.priority||'normal')||target.value!==(report.target||'')||notes.value!==report.notes;
  const changedSummary=()=>summary.value!==(report.published?.summary||'');
  const save=button('Save privately',()=>{
   if(changedSummary()&&!confirm('Discard unsaved public summary?'))return;
   write('save',{id,revision,status:status.value,subcategory:topic.value,...team.values(),priority:priority.value,target:target.value,notes:notes.value});
  },'fd-primary');
  settings.append(node('h3','Private review'),row,team.wrap,field('Private notes',notes),save);
  const pub=node('article',null,'fd-public');
  const heading=node('h3','Public tracker'),help=node('div',null,'fd-tracker-help');
  const tracker=node('a','View public tracker');
  tracker.href='https://join1616.com/feedback/';tracker.target='_blank';tracker.rel='noopener noreferrer';
  help.append(node('p','Anyone can follow bugs and ideas without signing in. Publishing shows your summary, the saved status, report ID, area and update date.'),
   node('p','The original report, names, screenshots, notes and comments stay private. Leave personal details out of your summary.'));
  if(report.published)help.append(node('p','After a status change, update the public summary to show the new status. Withdrawing it keeps the report in the Desk.'));
  help.append(tracker);
  pub.append(heading,help);
  if(report.published)pub.append(node('small','Published'),node('span',states[report.published.status]),literal('p',report.published.summary));
  const preview=node('div',null,'fd-preview'),previewText=literal('p','');
  preview.append(node('small','Preview'),literal('b',report.reference),node('span',areas[report.area]),node('span',states[report.status]),previewText);
  const publish=button(report.published?'Update public summary':'Publish summary',()=>{
   if(!summary.value.trim()||changed())return;
   if(confirm('Publish this summary and saved status to everyone?'))write('publish',{id,revision,status:report.status,summary:summary.value.trim()});
  },'fd-primary');
  const hint=node('small','Save private changes before publishing.');
  function sync(){
   dirty=changed()||changedSummary();save.disabled=!changed();hint.hidden=!changed();
   summary.disabled=changed();previewText.textContent=summary.value.trim();
   publish.disabled=changed()||!summary.value.trim()||(summary.value.trim()===report.published?.summary&&report.published?.status===report.status);
  }
  for(const input of [notes,summary,status,priority,target,topic])input.oninput=input.onchange=sync;
  pub.append(hint,field('Public summary',summary),preview,publish);
  if(report.published)pub.append(button('Withdraw from tracker',()=>{
   if(canLeave()&&confirm('Remove this public summary?'))write('withdraw',{id,revision});
  }));
  const links=relationships({report,manager:data.manager===true,request,canLeave,denied,write,
   open:next=>{focus=selected=next;load()}});
  settings.append(translationBox(()=>notes.value));
  if(report.published)pub.append(translationBox(()=>report.published.summary));
  if(report.links?.some(l=>!l.incoming&&l.relation!=='related')){
   pub.replaceChildren(heading,node('p','Publish updates on the main report.'),help);
  }
  sync();detail.append(info,settings,comments.root,links,pub);
 }
 return {open:()=>load(),close};
}

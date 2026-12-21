// This view reads only the private, alliance-wide Scout projection.
const paths={
 search:'M17 17l5 5M19 10.5a8.5 8.5 0 1 1-17 0 8.5 8.5 0 1 1 17 0',
 pin:'M6 3h12l-2 3v5l3 4H5l3-4V6zM12 15v7',
 lock:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3M12 14v3',
 label:'M3 3h9l10 10-9 9L3 12zm5 5h.1',
 select:'M3 3h18v18H3zM7 12l3 3 7-7',
 trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
 copy:'M9 8h11v13H9zM15 5V3H4v13h2',
 check:'M4 12l5 5L20 6',
 photo:'M3 4h18v16H3zM3 17l6-6 5 5 3-3 4 4M15 9a1 1 0 1 0 2 0 1 1 0 1 0-2 0',
 refresh:'M20 11a8 8 0 1 0-2 6M20 4v7h-7',
 down:'M5 9l7 7 7-7'
};
function el(tag,cls,text){
 const node=document.createElement(tag);
 if(cls)node.className=cls;
 if(text!=null)node.textContent=text;
 return node;
}
function icon(type){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 const path=document.createElementNS(svg.namespaceURI,'path');
 path.setAttribute('d',paths[type]);svg.setAttribute('aria-hidden','true');svg.setAttribute('viewBox','0 0 24 24');
 svg.append(path);return svg;
}
function button(cls,text,action,symbol){
 const b=el('button',cls);b.type='button';b.onclick=action;
 if(symbol)b.append(icon(symbol));
 b.append(el('span','',text));return b;
}
function literal(tag,cls,text){
 const node=el(tag,cls,text);node.translate=false;node.dir='auto';return node;
}
const serverDate=new Intl.DateTimeFormat('en-US',{timeZone:'Etc/GMT+2',month:'short',day:'numeric',year:'numeric'});
const serverTime=new Intl.DateTimeFormat('en-GB',{timeZone:'Etc/GMT+2',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});

export function createAnnouncementHistory(root,{call,portrait,live=true}){
 let generation=0,delay,controller,pinned=false,lastDate='',cursor='';
 let canDelete=false,menu,dialog,watchTimer,loading=false,checking=false;
 const pictures=new Map(),shown=new Map();
 let knownPins=new Set();
 const list=params=>call({action:'hub-content-list',kind:'nvsp-announcements',...params});
 const header=el('div','aa-top'),title=el('div','aa-title');
 title.append(el('h1','','Alliance announcements'),el('p','','NvSP · In-game history · Server time (UTC−2)'));
 const reload=button('aa-refresh','Refresh',()=>read(),'refresh');
 header.append(title,reload);
 const panel=el('div','aa-panel'),tools=el('div','aa-tools');
 const query=el('input');query.type='search';query.maxLength=120;
 query.placeholder='Search messages or authors';query.setAttribute('aria-label',query.placeholder);
 const search=el('label','aa-find');search.append(icon('search'),query);
 const all=button('','All messages',()=>setFilter(false)),pins=button('','Pinned',()=>setFilter(true),'pin');
 const count=el('span','aa-count');count.hidden=true;count.setAttribute('aria-hidden','true');pins.append(count);
 pins.setAttribute('aria-describedby','aa-pin-count');count.id='aa-pin-count';
 const tabs=el('div','aa-tabs');tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Filter announcements');
 tabs.append(all,pins);tools.append(search,tabs);
 const feed=el('div','aa-feed'),messages=el('div','aa-messages');
 const status=el('p','aa-state');status.setAttribute('role','status');
 const more=button('aa-more','Older messages',()=>read(true),'down');
 more.hidden=true;feed.append(messages,status,more);panel.append(tools,feed);root.replaceChildren(header,panel);
 function setFilter(value){
  pinned=value;
  all.setAttribute('aria-pressed',String(!value));pins.setAttribute('aria-pressed',String(value));
  return read();
 }
 function closeMenu(focus=false){
  if(!menu)return;
  const trigger=menu.previousElementSibling;
  menu.remove();menu=null;
  trigger.setAttribute('aria-expanded','false');
  if(focus)trigger.focus({preventScroll:true});
 }
 function dismissOutside(event){if(menu&&!menu.parentElement.contains(event.target))closeMenu();}
 function escape(event){if(event.key==='Escape'&&menu){event.preventDefault();closeMenu(true);}}
 const manage=el('div','aa-manage'),filters=el('div','aa-filters');
 const privateOnly=button('','Private',()=>{
  privateOnly.setAttribute('aria-pressed',String(!onlyPrivate()));read();
 },'lock');
 const onlyPrivate=()=>privateOnly.getAttribute('aria-pressed')==='true';
 privateOnly.setAttribute('aria-pressed','false');
 const filter=el('select','aa-label-filter');filter.setAttribute('aria-label','Labels');filter.onchange=()=>read();
 const select=button('','Select messages',()=>selectMode(true),'select');
 filters.append(filter,privateOnly,select);
 const selected=new Set(),bulk=el('div','aa-bulk'),number=el('strong');
 const targets=()=>[...selected].map(ref=>shown.get(ref).post);
 const hide=button('','Make private',()=>confirmAction(targets(),'private'),'lock');
 const publish=button('','Show to members',()=>confirmAction(targets(),'publish'));
 const label=button('','Labels',()=>confirmAction(targets(),'labels'),'label');
 const drop=button('aa-delete','Delete',()=>confirmAction(targets(),'delete'),'trash');
 const done=button('','Cancel',()=>selectMode(false));
 bulk.append(number,hide,publish,label,drop,done);
 const note=el('p','','Make private hides a message from members and keeps it here for leadership. Show to members restores it.');
 manage.append(filters,note,bulk);manage.hidden=bulk.hidden=true;
 let selecting=false,canManage=false,labels=[];
 function selectMode(on,first){
  selecting=on;selected.clear();if(first)selected.add(first.ref);
  filters.hidden=on;bulk.hidden=!on;
  for(const {article,choose,post} of shown.values()){
   article.classList.toggle('aa-selecting',on);
   choose.hidden=!on;choose.checked=selected.has(post.ref);
  }
  selection();
 }
 function selection(){
  const rows=targets();
  number.textContent=rows.length+' / 100';
  hide.disabled=!rows.some(r=>!r.private);
  publish.disabled=!rows.some(r=>r.private);
  drop.hidden=!canDelete;drop.disabled=label.disabled=!rows.length;
  for(const row of shown.values()){
   row.choose.disabled=!row.choose.checked&&rows.length>=100;
   row.article.classList.toggle('aa-selected',row.choose.checked);
  }
 }
 function showFilters(result){
  canManage=result.canManage===true;
  manage.hidden=!canManage;
  if(!canManage)return;
  labels=[...new Set(['Daily reset reminders','CS/DS',...result.labels])];
  const prior=filter.value;
  if(prior&&!labels.includes(prior))labels.push(prior);
  const allLabels=el('option','','All labels');allLabels.value='';
  filter.replaceChildren(allLabels,...labels.map(value=>literal('option','',value)));filter.value=prior;
 }
 function confirmAction(posts,op){
  closeMenu(true);
  if(!canManage||dialog||!posts.length||op==='delete'&&!canDelete)return;
  const many=posts.length>1,isLabels=op==='labels',isDelete=op==='delete';
  const box=el('dialog','aa-dialog'),title=el('h2','',isDelete?(many?'Delete messages?':'Delete message?'):
   op==='private'?'Make private':op==='publish'?'Show to members':'Labels');
  dialog=box;title.id='aa-question';box.setAttribute('aria-labelledby',title.id);
  const preview=el('div','aa-quote');
  for(const post of posts){
   const item=el('div');
   item.append(literal('strong','',post.name),post.text?literal('p','',post.text):el('p','','Photo'));
   preview.append(item);
  }
  if(many)title.append(el('span','',' · '+posts.length));
  box.append(title,preview);
  const error=el('p','aa-error');error.setAttribute('role','alert');
  const actions=el('div','aa-confirm'),cancel=button('','Cancel',()=>box.close());
  const accept=button(isDelete?'aa-delete':'aa-apply',
   isDelete?'Delete for everyone':op==='private'?'Make private':op==='publish'?'Show to members':'Add label',
   ()=>submit(op,accept));
  if(isLabels){
   const input=el('input','aa-new-label');input.placeholder='New label';input.maxLength=40;
   input.setAttribute('aria-label','New label');
   const choices=el('div','aa-choices');
   const sync=()=>{
    const value=input.value.trim();
    for(const b of choices.children)b.setAttribute('aria-pressed',String(value===b.textContent));
    accept.disabled=!value;
    discard.hidden=!posts.some(post=>post.labels.includes(value));
   };
   for(const value of labels){
    const choice=button('',value,()=>{input.value=value;sync();});choice.translate=false;choices.append(choice);
   }
   const discard=button('','Remove label',()=>submit('remove-label',discard,input.value.trim()));
   accept.onclick=()=>submit('add-label',accept,input.value.trim());
   input.oninput=sync;box.append(el('p','aa-label-help','Members can see labels on shared messages.'),choices,input);actions.append(discard);sync();
  }else{
   const detail=el('p','',isDelete?(many?'This permanently removes the selected messages from the Hub for everyone. In-game posts stay unchanged.':
    'This permanently removes the message from the Hub for everyone. The in-game post stays unchanged.'):
    op==='private'?note.textContent:'Signed-in NvSP members will see these messages on their home page.');
   detail.id='aa-impact';box.setAttribute('aria-describedby',detail.id);box.append(detail);
  }
  async function submit(operation,source,value){
   if(source.disabled||!canManage)return;
   for(const b of box.querySelectorAll('button,input'))b.disabled=true;
   try{
    const result=await call({action:'hub-content-save',kind:'nvsp-announcements',operation,
     targets:posts.map(({ref,version})=>({ref,version})),...(value?{label:value}:{})});
    if(dialog!==box||!box.open)return;
    if(result?.allowed!==true||result.saved!==true||result.changed!==posts.length)throw Error();
    box.close();
    if(isDelete){
     selectMode(false);
     for(const post of posts){remove(post.ref);knownPins.delete(post.ref);}
     updateCount();emptyState();
    }else await read();
   }catch{
    if(dialog!==box)return;
    cancel.disabled=false;
    error.textContent='Changes unconfirmed. Refresh and check your selection.';
    cancel.focus();
   }
  }
  cancel.autofocus=true;actions.append(cancel,accept);box.append(error,actions);
  box.oncancel=event=>{if(cancel.disabled)event.preventDefault();};
  box.onclose=()=>{box.remove();if(dialog===box)dialog=null;};
  root.append(box);box.showModal();
 }
 panel.insertBefore(manage,feed);
 function messageOptions(row){
  const {post,heading,article,copy}=row;
  if(!canManage){
   heading.querySelector('.aa-actions')?.remove();article.oncontextmenu=null;return;
  }
  if(heading.querySelector('.aa-actions'))return;
  const actions=el('div','aa-actions');
  const trigger=button('aa-toggle','Message options',()=>{
   if(menu?.parentElement===actions){closeMenu(true);return;}
   closeMenu();
   menu=el('div','aa-menu');
   if(copy)menu.append(button('','Copy',()=>{closeMenu(true);copy.click();},'copy'));
   menu.append(button('','Select messages',()=>{closeMenu();selectMode(true,post);},'select'),
    button('','Labels',()=>confirmAction([post],'labels'),'label'),
    button('',post.private?'Show to members':'Make private',()=>confirmAction([post],post.private?'publish':'private'),'lock'));
   if(canDelete)menu.append(button('aa-delete','Delete message',()=>confirmAction([post],'delete'),'trash'));
   trigger.setAttribute('aria-expanded','true');actions.append(menu);
   const bounds=menu.getBoundingClientRect();
   if(bounds.bottom>innerHeight-12&&trigger.getBoundingClientRect().top>bounds.height+12)menu.classList.add('aa-up');
   menu.querySelector('button').focus({preventScroll:true});
  },'down');
  trigger.setAttribute('aria-expanded','false');
  actions.append(trigger);heading.append(actions);
  article.oncontextmenu=event=>{
   if(selecting)return;
   if(event.target.closest('button')||!window.getSelection().isCollapsed)return;
   event.preventDefault();trigger.click();
  };
 }
 function avatar(post){
  const name=post.name||'Alliance member';
  const initials=name.trim().split(/\s+/).slice(0,2).map(s=>Array.from(s)[0]).join('').toUpperCase();
  const face=literal('span','aa-avatar',initials);face.setAttribute('aria-hidden','true');
  face.style.setProperty('--hue',String(Array.from(name).reduce((a,x)=>(a*31+x.codePointAt(0))%360,0)));
  if(portrait && post.playerKey){
   const signal=controller.signal;
   if(!pictures.has(post.playerKey))pictures.set(post.playerKey,portrait(post,signal).catch(()=>null));
   pictures.get(post.playerKey).then(show=>{if(show&&!signal.aborted&&face.isConnected)show(face);});
  }
  return face;
 }
 function decorate({post,chips}){
  chips.replaceChildren();
  if(post.private){const badge=el('span','aa-private','Private');badge.prepend(icon('lock'));chips.append(badge);}
  for(const value of post.labels||[])chips.append(literal('span','',value));
 }
 function message(post){
  const article=el('article','aa-post'),bubble=el('div','aa-bubble'),heading=el('div','aa-heading');
  const name=post.name&&(post.playerKey||post.name!=='Alliance member')
   ?literal('strong','aa-name',post.name):el('strong','aa-name','Alliance member');
  const time=el('time','',serverTime.format(post.sent));time.dateTime=new Date(post.sent).toISOString();
  heading.append(name);
  const pin=el('span','aa-pin','Pinned');pin.prepend(icon('pin'));pin.hidden=!post.pinned;heading.append(pin);
  if(post.edited)heading.append(el('span','aa-edited','Edited'));
  heading.append(time);
  const body=literal('div','aa-body',post.text);
  const chips=el('div','aa-chips'),choose=el('input','aa-choose');choose.type='checkbox';
  choose.setAttribute('aria-label','Select message');choose.hidden=!selecting;
  choose.onchange=()=>{if(choose.checked)selected.add(post.ref);else selected.delete(post.ref);selection();};
  article.classList.toggle('aa-selecting',selecting);
  article.onclick=e=>{if(selecting&&!e.target.closest('input,button')&&window.getSelection().isCollapsed)choose.click();};
  article.append(choose);bubble.append(heading,chips,body);
  const footer=el('div','aa-foot');
  if(post.photos>0){
   const label=post.photos===1?'1 photo':post.photos+' photos';
   const pending=el('span','aa-photo',label+' not captured');
   pending.prepend(icon('photo'));footer.append(pending);
  }
  if(post.text){
   const copy=button('aa-copy','Copy',async()=>{
    try{
     await navigator.clipboard.writeText(post.text);
     copy.replaceChildren(icon('check'),el('span','','Copied'));
    }catch{
     const selected=window.getSelection(),range=document.createRange();
     range.selectNodeContents(body);selected.removeAllRanges();selected.addRange(range);
     copy.replaceChildren(el('span','','Text selected · Copy manually'));
    }
    clearTimeout(copy.reset);
    copy.reset=setTimeout(()=>copy.replaceChildren(icon('copy'),el('span','','Copy')),2400);
   },'copy');
   copy.setAttribute('aria-live','polite');copy.title='Copy message';footer.append(copy);
  }
  const row={article,post,heading,pin,chips,choose,copy:footer.querySelector('.aa-copy')};decorate(row);
  shown.set(post.ref,row);messageOptions(row);
  bubble.append(footer);article.append(avatar(post),bubble);return article;
 }
 function remove(ref){
  const row=shown.get(ref);
  if(!row)return;
  const {article}=row,previous=article.previousElementSibling;
  if(article.contains(menu))closeMenu();
  if(previous?.matches('.aa-date')&&!article.nextElementSibling?.matches('.aa-post'))previous.remove();
  article.remove();shown.delete(ref);selected.delete(ref);
  lastDate=messages.lastElementChild?serverDate.format([...shown.values()].at(-1).post.sent):'';
 }
 function emptyState(){
  status.textContent=shown.size||!more.hidden?'':query.value.trim()?'No matching announcements.':pinned?'No pinned announcements.':
   'No announcements saved yet. Open Alliance Announcements in the game while Scout is capturing.';
 }
 function updateCount(){count.textContent=String(knownPins.size);count.hidden=false;}
 function applyStatus(result){
  if(!Array.isArray(result.pins))throw Error();
  const added=result.pins.some(ref=>!knownPins.has(ref));
  knownPins=new Set(result.pins);updateCount();
  const changed=canDelete!==(result.canDelete===true)||canManage!==(result.canManage===true);showFilters(result);
  canDelete=result.canDelete===true;
  if(changed)closeMenu();
  for(const [ref,row] of shown){
   if(changed){row.heading.querySelector('.aa-actions')?.remove();messageOptions(row);}
   const update=result.updates?.[ref];
   if(update&&update.version!==row.post.version){
    if(menu&&row.article.contains(menu))closeMenu();
    row.post.private=update.private;row.post.labels=update.labels;decorate(row);
    if((onlyPrivate()&&!update.private)||(filter.value&&!update.labels.includes(filter.value))){remove(ref);continue;}
   }
   row.pin.hidden=!knownPins.has(ref);
   if(pinned&&row.pin.hidden)remove(ref);
  }
  return added;
 }
 function clear(){
  manage.hidden=true;controller?.abort();pictures.clear();closeMenu();dialog?.close();dialog=null;
  selectMode(false);shown.clear();messages.replaceChildren();canDelete=false;count.hidden=true;knownPins.clear();
  cursor='';lastDate='';more.hidden=true;status.textContent='';
 }
 function denied(){clear();status.textContent='NvSP leadership access is required.';}
 // Only the visible history checks the Hub. A failed check or an omitted list entry
 // never removes a message from All messages.
 async function check(){
  if(!watchTimer||document.hidden||loading||checking||dialog||selecting||!controller||controller.signal.aborted)return;
  const version=generation,refs=[...shown.keys()];
  checking=true;
  try{
   for(let i=0;i<Math.max(1,refs.length);i+=200){
    const result=await list({check:refs.slice(i,i+200)});
    if(version!==generation||dialog||selecting)return;
    if(result?.allowed===false){denied();return;}
    if(result?.allowed!==true||!Array.isArray(result.deleted))return;
    for(const ref of result.deleted)remove(ref);
    const added=applyStatus(result);
    if(pinned&&added){await read();return;}
   }
   emptyState();
  }catch(error){
   if(version===generation&&error?.confirmed)denied();
  }finally{checking=false;}
 }
 async function read(older=false){
  clearTimeout(delay);
  const version=++generation;
  loading=true;
  if(!older){clear();controller=new AbortController();}
  const term=query.value.trim();
  status.textContent='Loading announcements…';more.disabled=true;
  try{
   const result=await list({query:term,pinned,label:filter.value,private:onlyPrivate(),...(older?{before:cursor}:{})});
   if(version!==generation)return;
   if(result?.allowed===false){denied();return;}
   if(result?.allowed!==true||!Array.isArray(result.posts))throw Error();
   const added=applyStatus(result);
   if(older&&pinned&&added)return read();
   const fragment=document.createDocumentFragment();
   for(const post of result.posts){
    if(!post?.ref||!Number.isSafeInteger(post.sent)||typeof post.text!=='string'||shown.has(post.ref))continue;
    const day=serverDate.format(post.sent);
    if(day!==lastDate){fragment.append(el('h2','aa-date',day));lastDate=day;}
    fragment.append(message(post));
   }
   messages.append(fragment);cursor=result.posts.at(-1)?.ref;
   more.hidden=!result.more||!cursor;selection();emptyState();
  }catch(error){
   if(version!==generation)return;
   if(error?.confirmed)clear();
   status.textContent='Couldn’t load announcements. Try Refresh.';
  }finally{if(version===generation){more.disabled=false;loading=false;}}
 }
 query.addEventListener('input',()=>{
  clearTimeout(delay);generation++;more.hidden=true;loading=true;
  delay=setTimeout(()=>read(),220);
 });
 query.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();read();}});
 return {
  open(){
   document.addEventListener('pointerdown',dismissOutside);
   document.addEventListener('focusin',dismissOutside);
   document.addEventListener('keydown',escape);
   if(live&&!watchTimer){
    watchTimer=setInterval(check,30000);
    document.addEventListener('visibilitychange',check);
   }
   query.value='';privateOnly.setAttribute('aria-pressed','false');filter.value='';return setFilter(false);
  },
  close(){
   document.removeEventListener('pointerdown',dismissOutside);
   document.removeEventListener('focusin',dismissOutside);
   document.removeEventListener('keydown',escape);
   document.removeEventListener('visibilitychange',check);
   clearInterval(watchTimer);watchTimer=null;
   generation++;clearTimeout(delay);clear();query.value='';
  }
 };
}

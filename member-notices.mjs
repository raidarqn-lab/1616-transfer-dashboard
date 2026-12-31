import {setupImage,imageRule} from './notice-image.mjs?v=1';

// Member Announcements have their own publication workflow, separate from R4 posts.
const categoryPaths={
 general:'M3 9h5l11-5v16L8 15H3zM8 9v6l2 6H6l-2-6M22 10v4',
 events:'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4M8 14h2m3 0h3m-8 3h2',
 trains:'M8 3h8q3 0 3 3v10q0 2-2 2H7q-2 0-2-2V6q0-3 3-3zM5 11h14M12 3v8M8 15h1m6 0h1M8 18l-3 3m11-3 3 3',
 rewards:'M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8C2 9 4-2 10 4l2 4c10 1 8-10 2-4z',
 reminders:'M4 17h16l-2-3V9a6 6 0 0 0-12 0v5zM10 20q2 3 4 0M12 2v1'
};
const categories={general:'General',events:'Events',trains:'Trains',rewards:'Rewards',reminders:'Reminders'};
export const noticeCategory=value=>Object.hasOwn(categories,value)?value:'general';
const priorityNames={normal:'Normal',important:'Important',urgent:'Urgent'};
const states={published:'Published',draft:'Draft',expired:'Expired',archived:'Archived',trash:'Trash'};
// The game clock is UTC−2 year round. Store an absolute instant so local
// daylight saving changes never shift an announcement's deadline.
const expiryOf=item=>item?.endsAt||item?.payload?.announcementExpiresAt||'';
export function serverFields(instant){
 if(!Number.isFinite(Date.parse(instant)))return {date:'',time:'00:00'};
 const iso=new Date(Date.parse(instant)-7200000).toISOString();
 return {date:iso.slice(0,10),time:iso.slice(11,16)};
}
export function expiryInstant(day,time,now=Date.now()){
 if(!day)return '';
 const ms=Date.parse(day+'T'+time+':00-02:00');
 if(!Number.isFinite(ms)||ms<=now)throw Error('Choose a future date and time.');
 const iso=new Date(ms).toISOString();
 const saved=serverFields(iso);
 if(saved.date!==day||saved.time!==time)throw Error('Choose a future date and time.');
 return iso;
}
function viewOf(item,now=Date.now()){
 if(item.payload?.announcementDeletedAt)return 'trash';
 if(item.status==='published'&&Date.parse(expiryOf(item))<=now)return 'expired';
 return item.status;
}
// Both legacy audience values reach the same NvSP members. Preserve each
// stored scope on edit, and use the original default for new announcements.
const audienceOf=item=>item?.payload?.audience??'all';
const forMembers=item=>audienceOf(item)==='all'||(audienceOf(item)==='alliance'&&
 (!item.alliance||item.alliance.toLowerCase()==='nvsp'));
const audienceLabel=item=>forMembers(item)?'NvSP Members':audienceOf(item)==='r4'?'R4 leadership':'Private';
const priorityOf=item=>Object.hasOwn(priorityNames,item.payload?.priority)?item.payload.priority:'normal';
const dateOf=item=>Date.parse(item.payload?.announcementDisplayDate??(item.updatedAt||item.publishedAt||item.createdAt||item.startsAt))||0;

// A saved sequence overrides urgency. Unranked posts follow in priority/date order.
const rankOf=item=>Number.isSafeInteger(item.payload?.announcementOrder)&&item.payload.announcementOrder>0
 ?item.payload.announcementOrder:Number.MAX_SAFE_INTEGER;
const priorityWeight={normal:0,important:1,urgent:2};
function comparePublished(a,b){
 return rankOf(a)-rankOf(b)||priorityWeight[priorityOf(b)]-priorityWeight[priorityOf(a)]||
  dateOf(b)-dateOf(a)||String(a.id).localeCompare(String(b.id),'en');
}
export function publishedOrder(items,now=Date.now()){
 return items.filter(item=>item.kind==='announcement'&&viewOf(item,now)==='published'
  && (!item.startsAt||Date.parse(item.startsAt)<=now)
  && forMembers(item))
  .sort(comparePublished);
}
export function orderChanges(rows){
 return rows.flatMap((item,i)=>{
  if(rankOf(item)===i+1)return [];
  // The content service updates updatedAt on every save. Keep the displayed
  // timestamp stable on reorders and drop the override on the next real edit.
  const payload={...item.payload,announcementOrder:i+1,
   announcementDisplayDate:item.payload?.announcementDisplayDate??item.updatedAt??item.publishedAt??item.createdAt??item.startsAt??''};
  if(payload.imagePath)payload.imageUrl='';
  return [{action:'hub-content-save',kind:'announcement',id:item.id,revision:item.revision,
   alliance:item.alliance||'NvSP',status:'published',title:item.title,body:item.body||'',
   startsAt:item.startsAt||'',endsAt:item.endsAt||'',payload}];
 });
}

export function noticeList(items,view,query='',now=Date.now()){
 const match=query.trim().toLowerCase();
 return items.filter(item=>item.kind==='announcement' && (view==='active'?['published','draft'].includes(viewOf(item,now)):viewOf(item,now)===view)
  && (!match || [item.title,item.body].some(s=>s?.toLowerCase().includes(match))))
  .sort((a,b)=>{
   if(view==='active'&&a.status!==b.status)return a.status==='published'?-1:1;
   return view==='published'||view==='active'&&a.status==='published'?comparePublished(a,b):dateOf(b)-dateOf(a);
  });
}

export function noticeRequest(item,values,status){
 const endsAt=values.endsAt??expiryOf(item);
 const payload={...item?.payload,announcementCategory:noticeCategory(values.category??item?.payload?.announcementCategory),priority:values.priority,audience:audienceOf(item),
  imagePath:values.imagePath||'',imageUrl:values.imagePath?'':values.imageUrl.trim(),imageAlt:values.imageAlt.trim()};
 delete payload.announcementDisplayDate;
 if(status!=='published'||item?.status!=='published')delete payload.announcementOrder;
 if(endsAt)payload.announcementExpiresAt=endsAt;
 else delete payload.announcementExpiresAt;
 return {action:'hub-content-save',kind:'announcement',id:item?.id||'',revision:Number(item?.revision||0),
  alliance:item?.alliance||'NvSP',startsAt:item?.startsAt||'',endsAt,
  status,title:values.title.trim(),body:values.body.trim(),payload};
}
export function moveRequest(item,action){
 const payload={...item.payload};
 delete payload.announcementOrder;delete payload.announcementDisplayDate;
 if(action==='delete')payload.announcementDeletedAt=new Date().toISOString();
 else delete payload.announcementDeletedAt;
 if(payload.imagePath)payload.imageUrl='';
 if(action==='restore'&&Date.parse(expiryOf(item))<=Date.now())delete payload.announcementExpiresAt;
 return {action:'hub-content-save',kind:'announcement',id:item.id,revision:item.revision,
  alliance:item.alliance||'NvSP',startsAt:item.startsAt||'',endsAt:action==='restore'&&Date.parse(expiryOf(item))<=Date.now()?'':expiryOf(item),
  status:action==='restore'?'draft':'archived',title:item.title,body:item.body||'',payload};
}
function el(tag,cls,text){
 const n=document.createElement(tag);n.className=cls;
 if(text!=null)n.textContent=text;
 return n;
}
function button(label,fn){
 const b=el('button','',label);b.type='button';b.onclick=fn;return b;
}
function authored(tag,text){
 const n=el(tag,'',text);n.translate=false;n.dir='auto';return n;
}
function badge(cls,text){return el('span','notice-chip '+cls,text);}

const icons={
 order:'M4 6h9M4 12h6M4 18h9M15 9l3-3 3 3m0 6-3 3-3-3M18 6v12',
 grip:'M9 5h.1M9 12h.1M9 19h.1M15 5h.1M15 12h.1M15 19h.1',
 up:'M5 12l7-7 7 7m-7-7v14',down:'M5 12l7 7 7-7m-7 7V5',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0zm-2 5 6 6',
 view:'M2 12Q12-4 22 12 12 28 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 send:'M21 3 10 14M21 3l-7 18-4-7-7-4 18-7Z',
 edit:'M14 5l5 5M4 20l5-1L21 7l-5-5L4 14z',
 archive:'M3 4h18v5H3zM5 9v11h14V9M10 13h4',
 delete:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
 restore:'M3 11a9 9 0 1 1 2 7M3 4v7h7',
 clock:'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0',
 picture:'M3 5h18v14H3zM3 16l6-6 6 6 3-3 3 3M16 9h.01',
 ...categoryPaths
};
function icon(key){
 const node=el('span','notice-icon');
 node.innerHTML='<svg width="18" height="18" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[key]+'"/></svg>';
 return node;
}
function categoryBadge(key){
 const node=badge('notice-category',categories[key]);
 node.prepend(icon(key));
 return node;
}
function deadline(value){
 const line=el('div','notice-deadline');
 const time=el('time','',new Intl.DateTimeFormat(document.documentElement.lang||'en',{timeZone:'Etc/GMT+2',year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(Date.parse(value)));
 time.dateTime=value;
 line.append(icon('clock'),el('span','',Date.parse(value)<=Date.now()?'Expired':'Expires'),time,el('span','','·'),el('span','','Server time'));
 return line;
}
export function setupMemberNotices({call,upload,invalidate}){
 const root=document.getElementById('member-notices');
 const list=root.querySelector('#announcement-list'),feedback=root.querySelector('[data-feedback]');
 const tabs=root.querySelector('[data-views]'),search=root.querySelector('input[type=search]');
 const add=root.querySelector('#announcement-new'),reload=root.querySelector('[data-refresh]');
 let items=[],view='active',loading=false,busy=false,expiryTimer;
 const report=(text,error=false)=>{feedback.textContent=text;feedback.classList.toggle('error',error);};
 const categoryFilter=el('select','notice-filter');
 categoryFilter.setAttribute('aria-label','Category');
 categoryFilter.append(new Option('All categories',''));
 for(const [id,name] of Object.entries(categories))categoryFilter.add(new Option(name,id));
 search.parentElement.prepend(icon('search'));
 reload.append(icon('restore'));
 const sort=button('Reorder',arrange);
 sort.className='notice-reorder';sort.prepend(icon('order'));sort.disabled=true;
 reload.before(categoryFilter,sort);categoryFilter.onchange=paint;
 for(const [key,label] of Object.entries({active:'Active',published:'Published',draft:'Drafts',expired:'Expired',archived:'Archived',trash:'Trash'})){
  const control=button(label,()=>{view=key;paint();});
  control.dataset.view=key;control.append(el('span','notice-number'));tabs.append(control);
 }
 function paint(){
  clearTimeout(expiryTimer);
  const now=Date.now();
  sort.disabled=publishedOrder(items,now).length<2;
  const next=items.reduce((min,item)=>{
   const at=Date.parse(expiryOf(item));
   return item.status==='published'&&at>now?Math.min(min,at):min;
  },Infinity);
  if(Number.isFinite(next))expiryTimer=setTimeout(paint,Math.min(next-now+25,2147483647));

  const filtered=categoryFilter.value?items.filter(item=>noticeCategory(item.payload?.announcementCategory)===categoryFilter.value):items;
  for(const b of tabs.children){
   b.setAttribute('aria-pressed',String(b.dataset.view===view));
   b.querySelector('span').textContent=noticeList(filtered,b.dataset.view,'',now).length;
  }
  const rows=noticeList(filtered,view,search.value,now);
  list.replaceChildren();
  if(!rows.length){
   const empty=el('div','notice-empty'),filtered=search.value||categoryFilter.value;
   empty.append(icon(filtered?'search':'general'),el('strong','',filtered?'No matching announcements':'No announcements in this view.'));
   if(filtered)empty.append(button('Clear filters',()=>{search.value='';categoryFilter.value='';paint();search.focus();}));
   list.append(empty);
  }
  for(const item of rows){
   const card=el('article','notice-item'),copy=el('div','notice-info'),meta=el('div','notice-meta');
   const state=viewOf(item,now),priority=priorityOf(item);
   const category=noticeCategory(item.payload?.announcementCategory);
   card.dataset.topic=category;
   meta.append(categoryBadge(category),badge(state,states[state]));
   if(priority!=='normal')meta.append(badge(priority,priorityNames[priority]));
   const byline=el('div','notice-byline');
   byline.append(el('span','',audienceLabel(item)));
   if(dateOf(item)){
    const date=el('time','',new Intl.DateTimeFormat(document.documentElement.lang||'en',{year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'UTC'}).format(dateOf(item))+' UTC');
    date.dateTime=new Date(dateOf(item)).toISOString();byline.append(date);
   }
   copy.append(meta,authored('h2',item.title),authored('p',item.body),byline);
   if(Number.isFinite(Date.parse(expiryOf(item))))copy.append(deadline(expiryOf(item)));
   const art=el('div','bulletin-art');
   if(/^https:\/\//i.test(item.payload?.imageUrl)){
    const image=el('img','');
    image.loading='lazy';image.alt='';image.referrerPolicy='no-referrer';
    image.onerror=()=>image.remove();
    image.src=item.payload.imageUrl;art.append(image);
   }
   const actions=el('div','notice-actions');
   function action(key,label,handler){
    const b=button(label,handler);b.prepend(icon(key));b.dataset.action=key;
    if(key==='delete'||key==='archive'){
     b.title=label;b.setAttribute('aria-label',label);b.replaceChildren(icon(key));
    }
    actions.append(b);
   }
   if(['draft','published','expired'].includes(state)){
    action('edit','Edit',()=>compose(item));
    action('archive','Archive',()=>move(item,'archive'));
   }else action('restore','Restore as draft',()=>move(item,'restore'));
   if(state!=='trash')action('delete','Delete',()=>move(item,'delete'));
   card.append(art,copy,actions);list.append(card);
  }
 }
 async function refresh(message=''){
  if(loading)return;
  loading=true;add.disabled=reload.disabled=true;report('Loading…');
  try{
   const rows=await call({action:'hub-content-list'});
   if(!Array.isArray(rows))throw Error();
   items=rows.filter(item=>item.kind==='announcement');
   paint();report(message);
  }catch{report('Announcements could not load. Try Refresh.',true);}
  finally{loading=false;add.disabled=reload.disabled=false;}
 }
 async function save(request){
  const result=await call(request);
  if(result?.error)throw Error(result.error);
  invalidate();
 }
 async function move(item,action){
  if(busy||loading)return;
  const [prompt,done]={
   archive:['This removes it from the member site and keeps it in Archived for future use.','Announcement moved to Archived.'],
   delete:['This removes it from the member site and moves it to Trash. It can be restored later.','Announcement moved to Trash.'],
   restore:['This returns it to your active list as a draft. It will not publish automatically.','Announcement restored as a draft.']
  }[action];
  if(!confirm(prompt))return;
  busy=true;list.inert=true;report('Saving…');
  try{
   await save(moveRequest(item,action));
   if(action==='restore'){view='draft';search.value='';}
   await refresh(done);
  }catch(error){report(error.message,true);}
  finally{busy=false;list.inert=false;}
 }
 function arrange(){
  if(busy||loading)return;
  const rows=publishedOrder(items);
  if(rows.length<2){paint();return;}
  const original=rows.slice();
  const panel=el('dialog','notice-sort');
  panel.setAttribute('aria-labelledby','sort-title');
  const title=el('h2','','Reorder announcements');title.id='sort-title';
  const help=el('p','','The first post is featured on Passport. Drag or use the arrows to change the order.');
  const stack=el('ol','sort-items'),bar=el('div','notice-actions');
  const status=el('div','sort-status');status.setAttribute('role','status');
  const cancel=button('Cancel',()=>panel.close()),apply=button('Save order',commit);
  apply.className='primary';apply.disabled=true;bar.append(cancel,apply);
  let dragged=null;
  function move(from,to,focus){
   if(busy||from===to||to<0||to>=rows.length)return;
   const [item]=rows.splice(from,1);rows.splice(to,0,item);
   draw();
   const row=stack.children[to];
   if(focus){
    const next=row.querySelector('[data-step="'+focus+'"]');
    (next.disabled?row.querySelector('button:enabled'):next).focus({preventScroll:true});
   }
   row.scrollIntoView({block:'nearest'});
   status.textContent=(to+1)+' / '+rows.length+' · '+item.title;
   status.translate=false;
  }
  function draw(){
   stack.replaceChildren();
   apply.disabled=original.every((item,i)=>rows[i]===item);
   rows.forEach((item,i)=>{
    const row=el('li','sort-item');
    row.draggable=true;
    row.dataset.topic=noticeCategory(item.payload?.announcementCategory);
    const text=el('div','');
    text.append(categoryBadge(row.dataset.topic),authored('strong',item.title));
    row.append(icon('grip'),el('span','sort-index',String(i+1)),text);
    for(const step of [-1,1]){
     const label=step===-1?'Move up':'Move down';
     const b=button('',()=>move(i,i+step,step));
     b.dataset.step=step;b.title=label;b.setAttribute('aria-label',label);
     b.append(icon(step===-1?'up':'down'));b.disabled=!rows[i+step];
     row.append(b);
    }
    row.ondragstart=e=>{
     dragged=i;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',String(i));
    };
    row.ondragover=e=>{
     if(dragged===null||dragged===i)return;
     e.preventDefault();row.dataset.drop=dragged<i?'after':'before';
    };
    row.ondragleave=e=>{if(!row.contains(e.relatedTarget))delete row.dataset.drop;};
    row.ondrop=e=>{
     e.preventDefault();
     if(dragged!==null)move(dragged,i);
     dragged=null;
    };
    row.ondragend=()=>{dragged=null;for(const node of stack.children)delete node.dataset.drop;};
    stack.append(row);
   });
  }
  async function commit(){
   if(busy||loading)return;
   busy=true;stack.inert=true;cancel.disabled=apply.disabled=true;
   status.translate=true;status.textContent='Saving…';
   const sameSequence=(a,b)=>a.length===b.length&&a.every((n,i)=>n.id===b[i].id&&n.revision===b[i].revision);
   try{
    // The hub supports revision-checked writes per post. Check the list first,
    // then re-read it even after an interrupted save so partial writes are visible.
    const current=await call({action:'hub-content-list'});
    if(!sameSequence(original,publishedOrder(current)))throw Error();
    for(const request of orderChanges(rows))await save(request);
    view='published';search.value='';categoryFilter.value='';
    await refresh();
    const after=publishedOrder(items);
    if(rows.length!==after.length||rows.some((row,i)=>row.id!==after[i].id||rankOf(after[i])!==i+1))throw Error();
    report('Announcement order saved.');
   }catch{
    await refresh();
    report('Order could not be confirmed. Review the published list before trying again.',true);
   }finally{busy=false;panel.close();}
  }
  panel.oncancel=e=>{if(busy)e.preventDefault();};
  panel.onclose=()=>panel.remove();
  panel.append(title,help,stack,status,bar);root.append(panel);draw();panel.showModal();
 }
 function compose(item,seed){
  if(busy||loading)return;
  const dialog=el('dialog','notice-composer');
  dialog.setAttribute('aria-labelledby','notice-heading');
  dialog.innerHTML=`<form id="announcement-editor">
    <div class="compose-heading"><span class="notice-mark"></span><h2 id="notice-heading"></h2><button type="button" data-close aria-label="Close">×</button></div>
    <div class="compose-work">
     <fieldset>
      <div class="notice-category-field">
       <span id="notice-category-label">Category</span>
       <div class="notice-topics" role="radiogroup" aria-labelledby="notice-category-label"></div>
      </div>
      <label><span>Title</span><input required name="title" maxlength="120" autofocus dir="auto"></label>
      <label><span class="message-label"><span>Message</span><small dir="ltr" data-length></small></span><textarea name="body" required maxlength="4000" rows="5" dir="auto"></textarea></label>
      <div class="notice-options">
       <label><span>Priority</span><select name="priority"><option value="normal">Normal</option><option value="important">Important</option><option value="urgent">Urgent</option></select></label>
       <label><span>Expires</span><select name="expiryMode"><option value="never">No expiry</option><option value="custom">Set expiry</option></select></label>
       <div data-expiry hidden>
        <span><span>Server time</span> <bdi>UTC−2</bdi></span>
        <div class="expiry-fields"><input name="expiryDay" type="date" aria-label="Expiry date" dir="ltr">
         <input name="expiryTime" type="text" aria-label="Server time" dir="ltr" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" placeholder="HH:MM" maxlength="5"></div>
       </div>
      </div>
      <div class="notice-picture">
       <label class="notice-drop">
        <input type="file" id="announcement-image-file" accept="image/jpeg,image/png,image/webp" aria-describedby="notice-size">
        <span class="notice-file-icon"></span>
        <span><strong>Choose image</strong> · <span>Optional</span>
         <small id="notice-size"></small><small>JPG · PNG · WebP</small>
        </span>
       </label>
       <div class="image-tools">
        <details><summary>Or use a hero image URL</summary><input name="imageUrl" type="url" aria-label="Or use a hero image URL" pattern="https://.*" placeholder="https://" dir="ltr"></details>
        <button type="button" data-remove hidden>Remove picture</button>
       </div>
       <small data-image-info role="status" tabindex="-1"></small>
       <label data-alt hidden><span>Image description</span><input name="imageAlt" maxlength="240" dir="auto"></label>
      </div>
     </fieldset>
     <div class="notice-preview"><strong>Member preview</strong>
      <article><div class="bulletin-art"><img alt="" hidden referrerpolicy="no-referrer"></div><div class="notice-preview-copy"><div class="notice-meta"></div><h3 translate="no" dir="auto"></h3><p translate="no" dir="auto"></p><div data-preview-time></div></div></article>
     </div>
    </div>
    <div class="compose-bar"><div role="status" data-result></div><div class="notice-actions">
     <button type="button" data-cancel>Cancel</button>
     <button type="submit" value="draft">Save draft</button>
     <button type="submit" class="primary" value="published"></button>
    </div></div>
   </form>`;
  root.append(dialog);
  const find=s=>dialog.querySelector(s);
  const form=find('form'),fields=form.elements,img=find('img');
  const result=find('[data-result]'),meta=find('.notice-meta');
  const published=item?.status==='published';
  const payload=item?.payload||{};
  let dirty=false,saving=false;
  for(const [id,name] of Object.entries(categories)){
   const choice=el('label',''),radio=el('input','');
   radio.type='radio';radio.name='category';radio.value=id;choice.dataset.topic=id;
   choice.append(radio,icon(id),el('span','',name));find('.notice-topics').append(choice);
  }
  find('.notice-preview strong').prepend(icon('view'));
  fields.category.value=noticeCategory(seed?.category??payload.announcementCategory);
  find('.notice-file-icon').append(icon('picture'));
  find('#notice-size').textContent=imageRule;
  const image=setupImage(form,payload,()=>{dirty=true;});
  const original=expiryOf(item);
  const parts=serverFields(original);
  fields.expiryMode.value=original?'custom':'never';
  fields.expiryDay.value=parts.date;
  fields.expiryTime.value=parts.time;
  function readExpiry(){
   if(fields.expiryMode.value!=='custom')return '';
   const day=fields.expiryDay.value,time=fields.expiryTime.value;
   if(!day||!time)throw Error('Choose a future date and time.');
   const instant=expiryInstant(day,time);
   if(Date.parse(instant)<=Date.parse(item?.startsAt))throw Error('End must be after start.');
   return day===parts.date&&time===parts.time?original:instant;
  }
  find('h2').textContent=item?'Edit announcement':'New announcement';
  find('[value=published]').textContent=published?'Publish changes':'Publish announcement';
  find('[value=published]').prepend(icon('send'));
  if(published)find('[value=draft]').textContent='Return to draft';
  fields.title.value=item?.title||seed?.title||'';fields.body.value=item?.body||seed?.body||'';
  fields.priority.value=priorityOf(item||{});
  find('[value=published]').hidden=!forMembers(item);
  function preview(){
   find('h3').textContent=fields.title.value.trim()||'Title';
   find('.notice-preview p').textContent=fields.body.value||'Message';
   find('[data-length]').textContent=fields.body.value.length+' / 4000';
   const p=fields.priority.value;
   const category=fields.category.value;
   const card=find('.notice-preview article');
   card.classList.toggle('empty-title',!fields.title.value.trim());
   card.classList.toggle('empty-body',!fields.body.value.trim());
   if(dialog.dataset.topic!==category){
    dialog.dataset.topic=category;find('.notice-mark').replaceChildren(icon(category));
   }
   meta.replaceChildren(categoryBadge(category));
   if(p!=='normal')meta.append(badge(p,priorityNames[p]));
   meta.append(el('span','',audienceLabel(item)));
   img.alt=fields.imageAlt.value;
   const enabled=fields.expiryMode.value==='custom';
   find('[data-expiry]').hidden=!enabled;
   for(const input of [fields.expiryDay,fields.expiryTime]){
    input.disabled=!enabled;input.required=enabled;
   }
   fields.expiryDay.min=serverFields(new Date().toISOString()).date;
   const time=find('[data-preview-time]');
   time.replaceChildren();
   if(enabled&&fields.expiryDay.value){
    try{time.append(deadline(readExpiry()));}catch(error){time.textContent=error.message;}
   }
  }
  form.oninput=()=>{dirty=true;preview();};
  form.onchange=preview;
  const leave=()=>{if(!saving&&(!dirty||confirm('Discard this unsaved announcement?')))dialog.close();};
  find('[data-close]').onclick=find('[data-cancel]').onclick=leave;
  dialog.oncancel=e=>{e.preventDefault();leave();};
  const warn=e=>{if(dirty){e.preventDefault();e.returnValue=true;}};
  window.addEventListener('beforeunload',warn);
  dialog.onclose=()=>{window.removeEventListener('beforeunload',warn);image.dispose();dialog.remove();};
  form.addEventListener('invalid',event=>{if(find('details').contains(event.target))find('details').open=true;},true);
  form.onsubmit=async event=>{
   event.preventDefault();
   if(saving||busy)return;
   const status=event.submitter?.value||'draft';
   const values=Object.fromEntries(new FormData(form));
   if(!values.title.trim()||!values.body.trim()){result.textContent='Enter a title and message.';return;}
   if(!image.ready())return;
   try{values.endsAt=readExpiry();}catch(error){result.textContent=error.message;return;}
   if(status==='published'&&(!forMembers(item)||!confirm('Publish this announcement to signed-in members?')))return;
   if(status==='draft'&&published&&!confirm('Return to draft and hide this announcement from members?'))return;
   saving=busy=true;
   find('fieldset').disabled=true;
   for(const b of form.querySelectorAll('button'))b.disabled=true;
   try{
    if(image.needsUpload)result.textContent='Uploading announcement image…';
    const attachment=await image.save(upload);
    result.textContent='Saving…';
    await save(noticeRequest(item,{...values,...attachment,endsAt:readExpiry()},status));
    dirty=false;dialog.close();view=status;search.value='';categoryFilter.value='';
    await refresh(status==='draft'?'Draft saved.':'Announcement published.');
   }catch(error){result.textContent=error.message;}
   finally{
    saving=busy=false;find('fieldset').disabled=false;
    for(const b of form.querySelectorAll('button'))b.disabled=false;
   }
  };
  preview();dialog.showModal();
 }
 add.disabled=false;add.onclick=()=>compose();search.oninput=paint;
 reload.onclick=()=>{if(!busy)refresh();};
 return async seed=>{
  await refresh();
  if(seed&&!root.hidden)compose(null,seed);
 };
}

export async function uploadAnnouncementImage(file,user,config){if(!user)throw Error('Sign in to the Portal before uploading an image.');const form=new FormData();form.set('action','hub-announcement-image');form.set('file',file);const response=await fetch(config.endpoint,{method:'POST',headers:{apikey:config.anonKey,'X-Portal-Token':await user.getIdToken()},body:form,signal:AbortSignal.timeout(60000)});const result=await response.json();if(!response.ok)throw Error(result.error||'Image upload failed. Your announcement has not been saved.');return result;}

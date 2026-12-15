// Member Announcements have their own publication workflow, separate from R4 posts.
const priorityNames={normal:'Normal',important:'Important',urgent:'Urgent'};
const states={published:'Published',draft:'Draft',archived:'Archived',trash:'Trash'};
const viewOf=item=>item.payload?.announcementDeletedAt?'trash':item.status;
const audienceOf=item=>item.payload?.audience||'all';
const priorityOf=item=>Object.hasOwn(priorityNames,item.payload?.priority)?item.payload.priority:'normal';
const dateOf=item=>Date.parse(item.updatedAt||item.publishedAt||item.createdAt)||0;

export function noticeList(items,view,query=''){
 const match=query.trim().toLowerCase();
 return items.filter(item=>item.kind==='announcement' && (view==='active'?['published','draft'].includes(viewOf(item)):viewOf(item)===view)
  && (!match || [item.title,item.body].some(s=>s?.toLowerCase().includes(match))))
  .sort((a,b)=>dateOf(b)-dateOf(a));
}

export function noticeRequest(item,values,status){
 const payload={...item?.payload,priority:values.priority,audience:values.audience,
  imagePath:values.imagePath||'',imageUrl:values.imagePath?'':values.imageUrl.trim(),imageAlt:values.imageAlt.trim()};
 return {action:'hub-content-save',kind:'announcement',id:item?.id||'',revision:Number(item?.revision||0),
  alliance:item?.alliance||'NvSP',startsAt:item?.startsAt||'',endsAt:item?.endsAt||'',
  status,title:values.title.trim(),body:values.body.trim(),payload};
}
export function moveRequest(item,action){
 const payload={...item.payload};
 if(action==='delete')payload.announcementDeletedAt=new Date().toISOString();
 else delete payload.announcementDeletedAt;
 if(payload.imagePath)payload.imageUrl='';
 return {action:'hub-content-save',kind:'announcement',id:item.id,revision:item.revision,
  alliance:item.alliance||'NvSP',startsAt:item.startsAt||'',endsAt:item.endsAt||'',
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

export function setupMemberNotices({call,upload,invalidate}){
 const root=document.getElementById('member-notices');
 const list=root.querySelector('#announcement-list'),feedback=root.querySelector('[data-feedback]');
 const tabs=root.querySelector('[data-views]'),search=root.querySelector('input[type=search]');
 const add=root.querySelector('#announcement-new'),reload=root.querySelector('[data-refresh]');
 let items=[],view='active',loading=false,busy=false;
 const report=(text,error=false)=>{feedback.textContent=text;feedback.classList.toggle('error',error);};
 for(const [key,label] of Object.entries({active:'Active',published:'Published',draft:'Drafts',archived:'Archived',trash:'Trash'})){
  const control=button(label,()=>{view=key;paint();});
  control.dataset.view=key;control.append(el('span','notice-number'));tabs.append(control);
 }
 function paint(){
  for(const b of tabs.children){
   b.setAttribute('aria-pressed',String(b.dataset.view===view));
   b.querySelector('span').textContent=noticeList(items,b.dataset.view).length;
  }
  const rows=noticeList(items,view,search.value);
  list.replaceChildren();
  if(!rows.length)list.append(el('p','notice-empty',search.value?'No matching announcements':'No announcements in this view.'));
  for(const item of rows){
   const card=el('article','notice-item'),copy=el('div','notice-info'),meta=el('div','notice-meta');
   const state=viewOf(item),priority=priorityOf(item);
   meta.append(badge(state,states[state]));
   if(priority!=='normal')meta.append(badge(priority,priorityNames[priority]));
   meta.append(el('span','',audienceOf(item)==='r4'?'R4 leadership':audienceOf(item)==='alliance'?'NvSP':'All Sapphire members'));
   if(dateOf(item)){
    const date=el('time','',new Intl.DateTimeFormat(document.documentElement.lang||'en',{year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'UTC'}).format(dateOf(item))+' UTC');
    date.dateTime=new Date(dateOf(item)).toISOString();meta.append(date);
   }
   copy.append(meta,authored('h2',item.title),authored('p',item.body));
   const actions=el('div','notice-actions');
   if(['draft','published'].includes(state)){
    actions.append(button('Edit',()=>compose(item)),button('Archive',()=>move(item,'archive')));
   }else actions.append(button('Restore as draft',()=>move(item,'restore')));
   if(state!=='trash')actions.append(button('Move to Trash',()=>move(item,'delete')));
   card.append(copy,actions);list.append(card);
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
 function compose(item){
  if(busy||loading)return;
  const dialog=el('dialog','notice-composer');
  dialog.setAttribute('aria-labelledby','notice-heading');
  dialog.innerHTML=`<form id="announcement-editor">
    <div class="compose-heading"><h2 id="notice-heading"></h2><button type="button" data-close aria-label="Close">×</button></div>
    <div class="compose-work">
     <fieldset>
      <label><span>Title</span><input required name="title" maxlength="120" autofocus dir="auto"></label>
      <div class="notice-options">
       <label><span>Priority</span><select name="priority"><option value="normal">Normal</option><option value="important">Important</option><option value="urgent">Urgent</option></select></label>
       <label><span>Audience</span><select name="audience"><option value="all">All Sapphire members</option><option value="alliance">NvSP</option></select></label>
      </div>
      <label><span class="message-label"><span>Message</span><small dir="ltr" data-length></small></span><textarea name="body" required maxlength="4000" rows="7" dir="auto"></textarea></label>
      <details class="notice-picture"><summary><span>Upload hero image</span> · <span>Optional</span></summary>
       <label class="notice-drop"><input type="file" id="announcement-image-file" accept="image/jpeg,image/png,image/webp">
        <span>JPG · PNG · WebP · 5 MB · 1600 × 900</span></label>
       <label><span>Or use a hero image URL</span><input name="imageUrl" type="url" pattern="https://.*" placeholder="https://" dir="ltr"></label>
       <label><span>Image description</span><input name="imageAlt" maxlength="240" dir="auto"></label>
       <button type="button" data-remove>Remove picture</button>
      </details>
     </fieldset>
     <div class="notice-preview"><strong>Member preview</strong>
      <article><div class="notice-meta"></div><h3 translate="no" dir="auto"></h3><p translate="no" dir="auto"></p><img alt="" hidden referrerpolicy="no-referrer"></article>
      <small data-image-info role="status"></small>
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
  const form=find('form'),fields=form.elements,file=find('[type=file]'),img=find('img'),info=find('[data-image-info]');
  const result=find('[data-result]'),meta=find('.notice-meta'),remove=find('[data-remove]');
  const published=item?.status==='published';
  const payload=item?.payload||{};
  let dirty=false,saving=false,objectUrl='',imagePath=payload.imagePath||'',savedUrl=imagePath?payload.imageUrl:'';
  find('h2').textContent=item?'Edit announcement':'New announcement';
  find('[value=published]').textContent=published?'Publish changes':'Publish announcement';
  if(published)find('[value=draft]').textContent='Return to draft';
  fields.title.value=item?.title||'';fields.body.value=item?.body||'';
  fields.priority.value=priorityOf(item||{});
  if(payload.audience==='r4'){
   fields.audience.add(new Option('R4 leadership','r4'));
   fields.audience.disabled=true;
   find('[value=published]').hidden=true;
  }
  fields.audience.value=payload.audience||'all';
  fields.imageUrl.value=imagePath?'':payload.imageUrl||'';
  fields.imageAlt.value=payload.imageAlt||'';
  find('details').open=!!(imagePath||fields.imageUrl.value);

  function preview(){
   find('h3').textContent=fields.title.value.trim()||'…';
   find('.notice-preview p').textContent=fields.body.value||'…';
   find('[data-length]').textContent=fields.body.value.length+' / 4000';
   const p=fields.priority.value;
   meta.replaceChildren(badge(p,priorityNames[p]),el('span','',fields.audience.value==='r4'?'R4 leadership':'NvSP'));
   img.alt=fields.imageAlt.value;
  }
  function revoke(){if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl='';}
  function previewImage(){
   const url=objectUrl||savedUrl||fields.imageUrl.value.trim();
   remove.hidden=!(url||imagePath);
   info.textContent='';img.hidden=true;
   if(!url){img.removeAttribute('src');return;}
   if(!objectUrl&&(!url.startsWith('https://')||!fields.imageUrl.validity.valid))return;
   info.textContent='Loading preview…';
   img.onload=()=>{img.hidden=false;info.textContent=img.naturalWidth+' × '+img.naturalHeight+' px';};
   img.onerror=()=>{info.textContent='Image could not load. Use a direct, accessible HTTPS image link.';};
   img.src=url;
  }
  function clearImage(){
   revoke();file.value='';savedUrl='';imagePath='';dirty=true;
  }
  remove.onclick=()=>{clearImage();fields.imageUrl.value=fields.imageAlt.value='';previewImage();};
  fields.imageUrl.oninput=()=>{clearImage();previewImage();};
  file.onchange=()=>{
   const chosen=file.files[0];
   if(!chosen){revoke();previewImage();return;}
   if(!['image/jpeg','image/png','image/webp'].includes(chosen.type)||chosen.size>5*1024*1024){
    file.value='';revoke();previewImage();info.textContent='Choose a JPG, PNG or WebP image under 5 MB.';return;
   }
   revoke();objectUrl=URL.createObjectURL(chosen);
   fields.imageUrl.value='';dirty=true;previewImage();
  };
  form.oninput=()=>{dirty=true;preview();};
  form.onchange=preview;
  const leave=()=>{if(!saving&&(!dirty||confirm('Discard this unsaved announcement?')))dialog.close();};
  find('[data-close]').onclick=find('[data-cancel]').onclick=leave;
  dialog.oncancel=e=>{e.preventDefault();leave();};
  const warn=e=>{if(dirty){e.preventDefault();e.returnValue=true;}};
  window.addEventListener('beforeunload',warn);
  dialog.onclose=()=>{window.removeEventListener('beforeunload',warn);revoke();dialog.remove();};
  form.addEventListener('invalid',event=>{if(find('details').contains(event.target))find('details').open=true;},true);
  form.onsubmit=async event=>{
   event.preventDefault();
   if(saving||busy)return;
   const status=event.submitter?.value||'draft';
   const values=Object.fromEntries(new FormData(form));
   values.audience=fields.audience.value;
   if(!values.title.trim()||!values.body.trim()){result.textContent='Enter a title and message.';return;}
   if(status==='published'&&(!['all','alliance'].includes(values.audience)||!confirm('Publish this announcement to signed-in members?')))return;
   if(status==='draft'&&published&&!confirm('Return to draft and hide this announcement from members?'))return;
   saving=busy=true;
   find('fieldset').disabled=true;
   for(const b of form.querySelectorAll('button'))b.disabled=true;
   try{
    if(file.files[0]){
     result.textContent='Uploading announcement image…';
     const uploaded=await upload(file.files[0]);
     if(!uploaded?.imagePath)throw Error('Image upload failed. Your announcement has not been saved.');
     imagePath=uploaded.imagePath;savedUrl=uploaded.imageUrl;file.value='';
    }
    result.textContent='Saving…';
    await save(noticeRequest(item,{...values,imagePath},status));
    dirty=false;dialog.close();view=status;search.value='';
    await refresh(status==='draft'?'Draft saved.':'Announcement published.');
   }catch(error){result.textContent=error.message;}
   finally{
    saving=busy=false;find('fieldset').disabled=false;
    for(const b of form.querySelectorAll('button'))b.disabled=false;
   }
  };
  preview();previewImage();dialog.showModal();
 }
 add.disabled=false;add.onclick=()=>compose();search.oninput=paint;
 reload.onclick=()=>{if(!busy)refresh();};
 return ()=>refresh();
}

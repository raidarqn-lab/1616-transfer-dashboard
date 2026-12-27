import {mergeCalendar,briefGroups,dealIcon,selectOffers} from './shop-brief.mjs';
import {SHOP_TYPES,shopIcon,esc,shopDate,shopToUtc,shopValue,parseShopText,shopTimeline,ensureShopStyles} from './shop-calendar-core.js?v=brief-3';
export function setupShopCalendar({call}){
 const css=document.createElement('link');css.rel='stylesheet';css.href='./shop-brief.css?v=desk-1';document.head.append(css);
 ensureShopStyles();const root=document.createElement('section');root.className='hub-section';root.dataset.section='shop';root.hidden=true;root.innerHTML=`<div class="deal-desk">
 <header class="deal-mast">
  <div><small>Planning &nbsp; / &nbsp; Hot Deals</small><h1>Shop Calendar</h1></div>
  <div class="shop-actions"><button type="button" id="shop-reload">Refresh</button>
   <button type="button" class="shop-primary" id="shop-new">+ Add shop event</button></div>
 </header>
 <div class="deal-board">
  <div class="deal-context">
   <div><strong id="shop-day-label"></strong><small>Server time · UTC−2</small></div>
   <div class="shop-steps">
    <button type="button" id="shop-prev" aria-label="Previous week">←</button>
    <input type="date" aria-label="Server date" id="shop-week">
    <button type="button" id="shop-next" aria-label="Next week">→</button>
    <button type="button" id="shop-now">Today</button>
   </div>
  </div>
  <div id="shop-timeline"></div>
  <div class="deal-tools">
   <label>Search<input id="shop-search" type="search" placeholder="Event or reward"></label>
   <label>Show<select id="shop-filter"><option value="active">On date &amp; later</option><option value="draft">Drafts</option><option value="past">Past events</option><option value="archived">Archive</option><option value="all">All events</option></select></label>
   <label>Sort by<select id="shop-sort"><option value="endsAt">Ending first</option><option value="startsAt">Start date</option><option value="title">Event name</option></select></label>
   <button type="button" id="shop-reset">Reset</button>
   <button type="button" aria-expanded="false" aria-controls="shop-timeline" id="shop-bars">Show timeline</button>
  </div>
 </div>
 <div id="shop-list" aria-live="polite"></div><p id="shop-status" role="status"></p>
 </div>`;document.querySelector('main').append(root);
 const nav=document.querySelector('[data-hub-view="shop"]');
 const dialog=document.createElement('dialog');dialog.className='shop-editor';dialog.setAttribute('aria-label','Shop event editor');dialog.innerHTML=`<header><h2>Shop event</h2><button type="button" id="shop-close" aria-label="Close shop event editor">×</button></header><form><label class="shop-wide">Screenshot · PNG, JPG or WebP, up to 12 MB<input name="screenshot" type="file" accept="image/png,image/jpeg,image/webp"></label><div class="shop-wide"><img id="shop-source-preview" hidden alt="Uploaded shop event screenshot"><p>Upload the event-detail popup with its full date range. OCR creates suggestions; review them before publishing.</p><button type="button" id="shop-read">Read screenshot</button><p class="shop-feedback" id="shop-ocr-status" role="status"></p></div><label>Event type<select name="type">${SHOP_TYPES.map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select></label><label>Calendar icon<select name="icon">${SHOP_TYPES.map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select></label><label class="shop-wide">Event name<input name="title" required maxlength="120"></label><div id="shop-icon-preview" class="shop-wide shop-preview"></div><label>Starts · Server time<input type="datetime-local" name="start" step="1" required></label><label>Ends · Server time (inclusive)<input type="datetime-local" name="end" step="1" required></label><p class="shop-wide" id="shop-local-times"></p><label class="shop-wide">Member information<textarea name="body" maxlength="4000" placeholder="Useful details, rewards or preparation notes"></textarea></label><label class="shop-wide">Source link (optional)<input type="url" name="source" placeholder="https://drive.google.com/…"></label><label>Visibility<select name="status"><option value="draft">Draft · leadership only</option><option value="published">Published · member site</option><option value="archived">Archived · hidden from members</option></select></label><label>Review confirmation<span><input type="checkbox" name="reviewed" required> I checked the event name and server times</span></label><p id="shop-save-status" class="shop-wide shop-feedback" role="status"></p><footer class="shop-wide"><button type="button" id="shop-archive">Archive</button><button class="shop-primary" type="submit">Review & save</button></footer></form>`;document.body.append(dialog);
 const $=id=>document.getElementById(id),form=dialog.querySelector('form'),f=form.elements;let items=[],editing=null,sourceMeta={},previewUrl='',busy=false;
 $('shop-week').value=shopDate().toISOString().slice(0,10);
 function moveWeek(step){
  const input=$('shop-week'),anchor=step&&input.value?new Date(input.value+'T00:00:00Z'):shopDate();
  anchor.setUTCDate(anchor.getUTCDate()+step*7);input.value=anchor.toISOString().slice(0,10);
  paint();
 }
 $('shop-prev').onclick=()=>moveWeek(-1);$('shop-next').onclick=()=>moveWeek(1);$('shop-now').onclick=()=>moveWeek(0);
 let request=0;
 function dateLabel(value,full=false){
  return new Intl.DateTimeFormat(document.documentElement.lang||'en',{timeZone:'UTC',month:full?'long':'short',day:'numeric',
   ...(full?{weekday:'long',year:'numeric'}:{})}).format(new Date(value+'T12:00Z'));
 }
 const safeTime=value=>Number.isFinite(Date.parse(value))?shopValue(value):'';
 function offer(x,group){
  const times=[x.startsAt,x.endsAt];
  const [start,end]=times.map(safeTime);
  const local=times.map(t=>safeTime(t)?new Date(t).toLocaleString():'—').join(' → ');
  const status=x.fromCalendar?'Game calendar':x.status;
  const span=!start||!end?'Schedule incomplete':group===0?'Ends at '+end.slice(11,16):dateLabel(start.slice(0,10))+' – '+dateLabel(end.slice(0,10));
  return `<details data-key="${esc(x.id)}"><summary>${dealIcon(x)||shopIcon(x.payload?.shopIcon||x.payload?.shopType)}
   <span>${esc(x.title)}<small>${esc(span)}${x.fromCalendar?'':' · '+esc(status)}</small></span></summary>
   <div class="deal-details">${x.body?'<p>'+esc(x.body)+'</p>':''}
   <dl><dt>Server time</dt><dd>${esc(start.replace('T',' ')+' → '+end.replace('T',' '))}</dd>
   <dt>Your time</dt><dd>${esc(local)}</dd><dt>Source</dt><dd>${x.fromCalendar?'Game calendar':esc(x.createdBy||'Leadership')}</dd></dl>
   ${x.fromCalendar?'':'<button type="button" data-shop-edit="'+esc(x.id)+'">Edit event</button>'}</div></details>`;
 }
 $('shop-bars').onclick=()=>{
  const expanded=root.classList.toggle('show-week');
  $('shop-bars').setAttribute('aria-expanded',String(expanded));
  $('shop-bars').textContent=expanded?'Hide timeline':'Show timeline';
 };
 $('shop-sort').onchange=paint;
 $('shop-reset').onclick=()=>{
  $('shop-search').value='';$('shop-filter').value='active';$('shop-sort').value='endsAt';moveWeek(0);
 };
 function paint(){
  const date=$('shop-week').value||shopDate().toISOString().slice(0,10);
  $('shop-week').value=date;
  $('shop-day-label').textContent=dateLabel(date,true);
  const sort=$('shop-sort').value;
  const rows=selectOffers(items,date,$('shop-filter').value,$('shop-search').value);
  const sorted=g=>g.sort((a,b)=>sort==='title'?a.title.localeCompare(b.title):Date.parse(a[sort])-Date.parse(b[sort]));
  const timeline=$('shop-timeline');
  const weekRows=$('shop-filter').value==='active'
   ?selectOffers(items,date,'all',$('shop-search').value).filter(x=>x.status==='published'):rows;
  timeline.innerHTML=shopTimeline(sorted(weekRows),date);
  timeline.querySelectorAll('.shop-days time').forEach(t=>{
   const btn=document.createElement('button');btn.type='button';
   btn.setAttribute('aria-pressed',String(t.dateTime===date));
   btn.setAttribute('aria-label',t.getAttribute('aria-label'));
   t.replaceWith(btn);btn.append(t);
   btn.onclick=()=>{$('shop-week').value=t.dateTime;paint();timeline.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});};
  });
  const labels=['Ending '+dateLabel(date),'Active events','Coming up','Ended before '+dateLabel(date),'Schedule incomplete'];
  const groups=briefGroups(rows,date);
  groups.push(groups[3].filter(x=>!safeTime(x.startsAt)||!safeTime(x.endsAt)));
  groups[3]=groups[3].filter(x=>safeTime(x.startsAt)&&safeTime(x.endsAt));
  const list=$('shop-list');
  const opened=new Set(Array.from(list.querySelectorAll('details[open]'),el=>el.dataset.key));
  list.innerHTML=groups.map((g,i)=>g.length?
   '<section class="deal-group group-'+i+'"><h2>'+esc(labels[i])+' <span>'+g.length+'</span></h2><div class="shop-cluster">'+sorted(g).map(x=>offer(x,i)).join('')+'</div></section>':'').join('')||
   '<p>No events match these filters. Try another date or reset the filters.</p>';
  list.querySelectorAll('details').forEach(el=>{el.open=opened.has(el.dataset.key);});
  list.querySelectorAll('[data-shop-edit]').forEach(b=>b.onclick=()=>open(items.find(x=>!x.fromCalendar&&x.id===b.dataset.shopEdit)));
 }
 async function load(){
  const ticket=++request;
  $('shop-day-label').textContent=dateLabel($('shop-week').value||shopDate().toISOString().slice(0,10),true);
  $('shop-status').textContent='Loading shop calendar…';
  try{
   const saved=(await call({action:'hub-content-list'})).filter(x=>x.kind==='event'&&x.payload?.shopEvent);
   if(ticket!==request)return;
   let schedule=[];
   try{
    const response=await fetch('https://nova.join1616.com/hot-deals.json?v=a922f49',{credentials:'omit',signal:AbortSignal.timeout(6000)});
    if(response.ok){const data=await response.json();if(Array.isArray(data))schedule=data;}
   }catch{}
   if(ticket!==request)return;
   items=mergeCalendar(saved,schedule);paint();
   $('shop-status').textContent=schedule.length?'Game calendar · Dec 26 snapshot. Leadership events can be edited here.':'Game calendar unavailable. Showing saved events only. Select Refresh to retry.';
  }catch(e){
   if(ticket!==request)return;
   items=[];$('shop-timeline').replaceChildren();$('shop-list').replaceChildren();$('shop-status').textContent=e.message;
  }
 }
 function iconPreview(){$('shop-icon-preview').innerHTML=shopIcon(f.icon.value)+`<strong>${esc(f.title.value||'Shop event')}</strong>`;}
 function localTimes(){try{$('shop-local-times').textContent=f.start.value&&f.end.value?'Your time · '+new Date(shopToUtc(f.start.value)).toLocaleString()+' → '+new Date(shopToUtc(f.end.value)).toLocaleString():'';}catch{$('shop-local-times').textContent='Check the date and time.';}}
 function open(item){editing=item||null;delete form.dataset.confirm;sourceMeta={...(item?.payload?.source||{})};form.reset();if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl='';$('shop-source-preview').hidden=true;$('shop-ocr-status').textContent='';$('shop-save-status').textContent='';f.type.value=item?.payload?.shopType||'custom';f.icon.value=item?.payload?.shopIcon||f.type.value;f.title.value=item?.title||'';f.start.value=safeTime(item?.startsAt);f.end.value=safeTime(item?.endsAt);f.body.value=item?.body||'';f.source.value=sourceMeta.url||'';f.status.value=item?.status||'draft';$('shop-archive').hidden=!item||item.status==='archived';iconPreview();localTimes();dialog.showModal();}
 f.type.onchange=()=>{f.icon.value=f.type.value;if(!f.title.value)f.title.value=SHOP_TYPES.find(x=>x[0]===f.type.value)[1];iconPreview();};f.icon.onchange=f.title.oninput=iconPreview;f.start.onchange=f.end.onchange=localTimes;
 f.screenshot.onchange=()=>{const file=f.screenshot.files[0];if(!file)return;if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>12*1024*1024){$('shop-ocr-status').textContent='Choose a PNG, JPG or WebP screenshot under 12 MB.';f.screenshot.value='';return;}if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=URL.createObjectURL(file);$('shop-source-preview').src=previewUrl;$('shop-source-preview').hidden=false;f.reviewed.checked=false;};
 $('shop-read').onclick=async()=>{const file=f.screenshot.files[0];if(!file){$('shop-ocr-status').textContent='Choose a screenshot first.';return;}if(busy)return;busy=true;$('shop-read').disabled=true;let worker;try{const mod=await import('https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.esm.min.js');worker=await (mod.default??mod).createWorker('eng',1,{logger:e=>$('shop-ocr-status').textContent=e.status+' '+Math.round((e.progress||0)*100)+'%'});const bitmap=await createImageBitmap(file),canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(bitmap,0,0);bitmap.close();const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;let run=0,best=0,top=0;for(let y=Math.floor(canvas.height*.2);y<canvas.height*.85;y++){let white=0;for(let x=Math.floor(canvas.width*.1);x<canvas.width*.9;x++){const i=(y*canvas.width+x)*4;if(pixels[i]>235&&pixels[i+1]>235&&pixels[i+2]>235)white++;}if(white>canvas.width*.42){run++;if(run>best){best=run;top=y-run+1;}}else run=0;}let input=canvas;if(best>canvas.height*.08){input=document.createElement('canvas');input.width=canvas.width;input.height=best;input.getContext('2d').drawImage(canvas,0,top,canvas.width,best,0,0,canvas.width,best);}const result=await worker.recognize(input);const draft=parseShopText(result.data.text);f.type.value=f.icon.value=draft.type;if(draft.title)f.title.value=draft.title;f.start.value=draft.start;f.end.value=draft.end;f.reviewed.checked=false;sourceMeta={filename:file.name,sha256:[...new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()))].map(x=>x.toString(16).padStart(2,'0')).join(''),ocrText:result.data.text.slice(0,12000),readAt:new Date().toISOString()};$('shop-ocr-status').textContent=draft.warning;iconPreview();localTimes();}catch(e){$('shop-ocr-status').textContent='Screenshot could not be read. You can enter the event details manually. '+e.message;}finally{await worker?.terminate();busy=false;$('shop-read').disabled=false;}};
 $('shop-close').onclick=()=>{if(!busy)dialog.close();};dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});$('shop-new').onclick=()=>open();$('shop-reload').onclick=load;$('shop-search').oninput=$('shop-filter').onchange=$('shop-week').onchange=paint;
 async function save(archive=false){if(busy)return;if(!archive&&!form.reportValidity())return;try{const startsAt=shopToUtc(f.start.value),endsAt=shopToUtc(f.end.value);if(endsAt<=startsAt)throw Error('The end must be after the start.');const status=archive?'archived':f.status.value;if(items.some(x=>!x.fromCalendar&&x.id!==editing?.id&&x.status!=='archived'&&x.title.toLowerCase()===f.title.value.trim().toLowerCase()&&x.startsAt===startsAt))throw Error('This event already exists for that start time. Edit the existing entry.');const signature=JSON.stringify([editing?.id,status,f.title.value,f.body.value,f.type.value,f.icon.value,f.source.value,startsAt,endsAt]);if(form.dataset.confirm!==signature){form.dataset.confirm=signature;$('shop-save-status').textContent=`${status==='published'?'Ready to publish to members':status==='archived'?'Ready to archive':'Ready to save draft'}: ${f.title.value} · ${f.start.value.replace('T',' ')} → ${f.end.value.replace('T',' ')} server time. Select the same save or archive button again to confirm.`;return;}delete form.dataset.confirm;busy=true;form.querySelector('[type=submit]').disabled=true;$('shop-save-status').textContent='Saving…';await call({action:'hub-content-save',id:editing?.id||'',revision:editing?.revision||0,kind:'event',alliance:'NvSP',status,title:f.title.value.trim(),body:f.body.value,startsAt,endsAt,payload:{...(editing?.payload||{}),category:'Shop',shopEvent:true,shopType:f.type.value,shopIcon:f.icon.value,source:{...sourceMeta,url:f.source.value},timeBasis:'server-utc-minus-two',reviewedAt:new Date().toISOString()}});dialog.close();await load();}catch(e){$('shop-save-status').textContent='Not saved. '+e.message;}finally{busy=false;form.querySelector('[type=submit]').disabled=false;}}
 form.onsubmit=e=>{e.preventDefault();save();};$('shop-archive').onclick=()=>save(true);window.addEventListener('nova-shop-open',load);return {root,nav};
}

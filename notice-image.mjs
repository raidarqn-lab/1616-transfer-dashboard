// Read the actual pixels before sending a file to the existing private uploader.
// URL imports follow the same checks and become stable private attachments.
export const maxImageBytes=5*1024*1024;
export const imageRule='Exactly 1600 × 900 pixels required. Maximum 5 MB.';
const types=['image/jpeg','image/png','image/webp'];
const unreadable='Choose a readable JPG, PNG or WebP image.';
export async function checkImage(file){
 if(!types.includes(file.type)||!file.size)throw Error(unreadable);
 if(file.size>maxImageBytes)throw Error(imageRule);
 const bytes=new Uint8Array(await file.slice(0,12).arrayBuffer());
 const signature=String.fromCharCode(...bytes);
 if(!signature.startsWith('\xff\xd8\xff')&&!signature.startsWith('\x89PNG\r\n\x1a\n')&&
    !(signature.startsWith('RIFF')&&signature.slice(8)==='WEBP'))throw Error(unreadable);
 const bitmap=await createImageBitmap(file).catch(()=>{throw Error(unreadable);});
 const {width,height}=bitmap;
 bitmap.close();
 if(width!==1600||height!==900)throw Object.assign(Error(imageRule),{width,height});
}

async function importImage(value,signal){
 const invalid='Image could not load. Use a direct, accessible HTTPS image link.';
 try{
  const source=new URL(value);
  if(source.protocol!=='https:')throw Error();
  const response=await fetch(source,{signal,credentials:'omit',referrerPolicy:'no-referrer'});
  if(!response.ok||!response.body)throw Error();
  const reader=response.body.getReader();
  const chunks=[];
  let size=0;
  while(true){
   const {value,done}=await reader.read();
   if(done)break;
   size+=value.byteLength;
   if(size>maxImageBytes){await reader.cancel();throw Error(imageRule);}
   chunks.push(value);
  }
  return new File(chunks,'announcement',{type:response.headers.get('Content-Type')?.split(';')[0]||''});
 }catch(error){throw Error(error.message===imageRule?imageRule:invalid);}
}

export function setupImage(form,payload,markDirty){
 const find=s=>form.querySelector(s);
 const file=find('[type=file]'),url=find('[name=imageUrl]'),alt=find('[name=imageAlt]');
 const img=find('.notice-preview img'),info=find('[data-image-info]'),drop=find('.notice-drop');
 let imagePath=payload.imagePath||'',existing=payload.imageUrl||'';
 let candidate=null,objectUrl='',pending=false,failed=false,request;
 alt.value=payload.imageAlt||'';
 function show(src){
  img.hidden=!src;
  img.onerror=()=>{img.hidden=true;};
  if(src)img.src=src;else img.removeAttribute('src');
  const remove=find('[data-remove]');
  remove.hidden=!(src||imagePath||failed||pending);
  remove.textContent=failed||(pending&&!candidate)?'Cancel':'Remove picture';
  find('[data-alt]').hidden=!(src||imagePath);
 }
 function reset(){
  request?.abort();
  if(objectUrl)URL.revokeObjectURL(objectUrl);
  objectUrl='';candidate=null;pending=false;failed=false;
  info.replaceChildren();info.classList.remove('error');
 }
 async function choose(input){
  markDirty();reset();
  if(!input){show(existing);return;}
  request=new AbortController();
  const {signal}=request;
  pending=true;
  info.textContent='Loading preview…';show('');
  try{
   const chosen=typeof input==='string'?await importImage(input,AbortSignal.any([signal,AbortSignal.timeout(18000)])):input;
   await checkImage(chosen);
   if(signal.aborted)return;
   candidate=chosen;objectUrl=URL.createObjectURL(chosen);
   show(objectUrl);
   info.textContent='✓ 1600 × 900 px · '+Math.ceil(chosen.size/1024)+' KB';
  }catch(error){
   if(signal.aborted)return;
   failed=true;
   info.classList.add('error');
   info.textContent='';
   if(error.width){
    const actual=document.createElement('bdi');
    actual.textContent=error.width+' × '+error.height+' px · ';
    info.append(actual);
   }
   const reason=document.createElement('span');
   reason.textContent=error.message;info.append(reason);
   show(existing);
  }finally{if(!signal.aborted)pending=false;}
 }
 function pick(selected){
  if(!selected)return;
  url.value='';file.value='';choose(selected);
 }
 file.onchange=()=>pick(file.files[0]);
 for(const action of ['dragover','dragleave','drop'])drop.addEventListener(action,event=>{
  event.preventDefault();
  drop.classList.toggle('over',action==='dragover');
  if(action==='drop'&&!file.matches(':disabled'))pick(event.dataTransfer.files[0]);
 });
 url.oninput=()=>{reset();show(existing);};
 url.onchange=()=>choose(url.value.trim());
 find('[data-remove]').onclick=()=>{
  const keepOriginal=failed||pending;
  markDirty();reset();url.value='';
  if(!keepOriginal)alt.value=existing=imagePath='';
  show(existing);
 };
 show(existing);
 return {
  ready(){
   if(pending||failed||(url.value.trim()&&!candidate)){
    info.focus();info.scrollIntoView({block:'nearest'});return false;
   }
   return true;
  },
  async save(upload){
   if(candidate){
    const uploaded=await upload(candidate);
    if(!uploaded?.imagePath)throw Error('Image upload failed. Your announcement has not been saved.');
    imagePath=uploaded.imagePath;existing=uploaded.imageUrl||'';candidate=null;url.value='';
   }
   return {imagePath,imageUrl:imagePath?'':existing};
  },
  get needsUpload(){return !!candidate;},
  dispose:reset
 };
}

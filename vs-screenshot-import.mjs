import {vsReference,validateScreenshots} from './vs-import-core.mjs?v=donations-daily-1';
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
export function openVsUpload({week,metric="vs",call,upload,onReady}){
 const donations=metric==='donations',subject=donations?'Alliance Donations':'Alliance Duel / VS';
 const dialog=el('dialog');dialog.className='vs-upload-dialog';dialog.setAttribute('aria-label',subject);
 const head=el('header'),title=el('div'),close=el('button','Close');close.type='button';title.append(el('small',subject),el('h2','Scan leaderboard'));head.append(title,close);
 const form=el('form'),fields=el('div');fields.className='vs-upload-fields';
 const kindLabel=el('label','Scores'),kind=el('select');kind.setAttribute('aria-label','Score period');for(const [v,t] of (donations?[['weekly','Weekly Total']]:[['daily','Daily Scores'],['weekly','Weekly Total']])){const o=el('option',t);o.value=v;kind.append(o);}kindLabel.append(kind);
 const dateLabel=el('label','Game Date'),date=el('input');date.type='date';date.required=true;date.value=week;date.setAttribute('aria-label',donations?'Donation week beginning':'VS game date');dateLabel.append(date);fields.append(kindLabel,dateLabel);
 const hint=el('p','Choose the game day shown by the leaderboard—not the date you took the screenshot.');
 kind.onchange=()=>{dateLabel.firstChild.textContent=kind.value==='weekly'?'Week Beginning (Monday)':'Game Date';hint.textContent=donations?'Upload the weekly donation leaderboard and choose its Monday. Weekly minimum: 35,000 points (5,000 × 7 days).':kind.value==='weekly'?'Choose the Monday for this weekly total. Daily and weekly scores are kept separate.':'Choose the game day shown by the leaderboard—not the date you took the screenshot.';};
 kind.onchange();
 const drop=el('label');drop.className='vs-dropzone';const input=el('input');input.type='file';input.multiple=true;input.accept='image/png,image/jpeg,video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm';
 input.setAttribute('aria-label','Screenshots or recording');
 drop.append(el('strong','Screenshots or recording'),el('span','JPG · PNG · MP4 · MOV · WebM'),
  el('span','Scroll slowly through one leaderboard. Up to 3 minutes or 30 images.'),input);
 const source=el('section');source.className='vs-video-source';source.hidden=true;
 const range=el('div');range.className='vs-upload-fields';
 function seconds(label){
  const field=el('label',label),box=el('input');box.type='number';box.min='0';box.step='any';field.append(box);range.append(field);return box;
 }
 const from=seconds('Start (seconds)'),until=seconds('End (seconds)');
 const scan=el('button','Scan video'),clear=el('button','Remove'),cancel=el('button','Cancel');
 for(const b of [scan,clear,cancel])b.type='button';
 const actions=el('div');actions.className='vs-video-actions';actions.append(scan,clear,cancel);
 const meter=el('progress');meter.setAttribute('aria-label','Scan video');meter.max=1;meter.hidden=cancel.hidden=true;
 const privacy=el('p','Video stays on this device. Only the images you approve below will upload. Check for private notifications.');
 source.append(privacy,range,actions,meter);
 const warning=el('p');warning.hidden=true;warning.setAttribute('role','alert');
 const previews=el('div');previews.className='vs-upload-previews';const feedback=el('p');feedback.setAttribute('role','status');const save=el('button','Upload & Match Players');save.type='submit';save.className='primary';save.disabled=true;
 const foot=el('footer');foot.append(el('p',(metric==='donations'?'NvSP members only.':'Match against NvSP and this week’s imported opponent roster.')+' Clear matches save automatically; only uncertain names or readings need your review. Approved screenshots are filed in your private Google Drive archive.'),save);
 form.append(fields,hint,drop,source,warning,previews,feedback,foot);dialog.append(head,form);let files=[],urls=[],busy=false,reservation=null,done=new Set(),requestId=crypto.randomUUID();
 let clip=null,controller=null;
 function paint(){
  urls.forEach(URL.revokeObjectURL);urls=[];previews.replaceChildren();
  files.forEach((f,i)=>{
   const card=el('figure'),img=el('img'),url=URL.createObjectURL(f),remove=el('button','Remove'),zoom=el('button');
   urls.push(url);img.src=url;img.alt='Screenshot '+(i+1);img.loading='lazy';
   zoom.type=remove.type='button';zoom.className='vs-zoom';zoom.append(img);
   zoom.onclick=()=>{
    const viewer=el('dialog'),full=el('img'),back=el('button','Close');
    viewer.className='vs-frame-preview';full.src=url;full.alt=img.alt;back.type='button';back.onclick=()=>viewer.close();
    viewer.onclose=()=>viewer.remove();viewer.append(back,full);document.body.append(viewer);viewer.showModal();
   };
   remove.setAttribute('aria-label','Remove screenshot '+(i+1));remove.disabled=!!reservation;
   remove.onclick=()=>{if(busy||reservation)return;files.splice(i,1);paint();};
   const caption=el('figcaption',(i+1)+'. '+f.name);caption.translate=false;
   card.append(zoom,caption,remove);previews.append(card);
  });
  save.disabled=!files.length;feedback.textContent=files.length?files.length+' / 30 screenshots ready':'';
  drop.hidden=!!clip;
 }
 function resetFrames(){files=[];warning.hidden=true;paint();}
 function scanning(value){
  busy=value;meter.hidden=cancel.hidden=!value;scan.hidden=clear.hidden=value;
  from.disabled=until.disabled=input.disabled=value;save.disabled=value||!files.length;
 }
 from.oninput=until.oninput=resetFrames;
 clear.onclick=()=>{clip=null;source.hidden=true;from.value=until.value='';resetFrames();};
 cancel.onclick=()=>controller?.abort();
 scan.onclick=async()=>{
  if(busy||!clip||reservation)return;
  resetFrames();controller=new AbortController();scanning(true);meter.value=0;
  feedback.textContent='Scanning on this device…';
  try{
   const {scanVideo}=await import('./score-video.mjs?v=frames-2');
   const result=await scanVideo(clip,{limit:30,start:from.valueAsNumber||0,end:until.value===''?Infinity:until.valueAsNumber,signal:controller.signal,onProgress:p=>meter.value=p});
   validateScreenshots(result.files);files=result.files;
   warning.textContent=result.limited?'The 30-image limit may leave gaps. Check the screenshots or scan a shorter section.':
    result.recovered?'Some screenshots were selected by screen changes. Check for missing rows and remove unrelated images before uploading.':
    'Possible gap in the recording. Check the images or scan a shorter section.';
   warning.hidden=!result.disconnected&&!result.recovered;paint();
  }catch(error){feedback.textContent=controller.signal.aborted?'':error.message;}
  finally{controller=null;scanning(false);}
 };
 function choose(chosen){if(busy||clip||reservation||!chosen.length)return;try{
  if(chosen.some(f=>f.type.startsWith('video/')||/\.(mp4|mov|webm)$/i.test(f.name))){
   if(chosen.length!==1||files.length)throw Error('Choose one recording or a set of screenshots.');
   clip=chosen[0];source.hidden=false;from.value='0';scan.click();return;
  }
  const next=[...files];for(const f of chosen)if(!next.some(old=>old.name===f.name&&old.size===f.size&&old.lastModified===f.lastModified))next.push(f);
  validateScreenshots(next);files=next;paint();
 }catch(e){feedback.textContent=e.message;}finally{input.value='';}}
 input.onchange=()=>choose([...input.files]);drop.ondragover=e=>{e.preventDefault();drop.classList.add('is-dragging');};drop.ondragleave=()=>drop.classList.remove('is-dragging');drop.ondrop=e=>{e.preventDefault();drop.classList.remove('is-dragging');choose([...e.dataTransfer.files]);};
 close.onclick=()=>{if(!busy||controller)dialog.close();};dialog.oncancel=e=>{if(busy&&!controller)e.preventDefault();};dialog.onclose=()=>{controller?.abort();urls.forEach(URL.revokeObjectURL);dialog.remove();};
 form.onsubmit=async e=>{e.preventDefault();if(busy)return;try{validateScreenshots(files);const bounty=vsReference(kind.value,date.value,metric);busy=true;[save,close,kind,date,input,from,until,scan,clear,...previews.querySelectorAll("button")].forEach(n=>n.disabled=true);
 feedback.textContent='Preparing private upload…';reservation??=await call({action:'vs-reserve',requestId,bounty,gameDate:date.value,files:files.map((f,i)=>({name:f.name,bytes:f.size,mime:f.type,sequence:i+1}))});
 for(let i=0;i<files.length;i++){if(done.has(i))continue;feedback.textContent=`Uploading screenshot ${i+1} of ${files.length}…`;await upload(reservation.id,i+1,files[i]);done.add(i);}
 feedback.textContent='Saving screenshot set…';const batch=await call({action:'vs-commit',batchId:reservation.id});
 await onReady({...batch,id:reservation.id,bounty,gameDate:date.value,fileCount:files.length});dialog.close();
 }catch(error){feedback.textContent=error.message+(reservation?' Your completed uploads are kept; retry to continue.':'');save.textContent=reservation?'Retry Upload & Continue':'Upload & Match Players';}finally{busy=false;save.disabled=close.disabled=false;for(const item of [kind,date,input,from,until,scan,clear])item.disabled=!!reservation;previews.querySelectorAll('button').forEach(b=>b.disabled=!!reservation);}};
 document.body.append(dialog);dialog.showModal();return dialog;
}


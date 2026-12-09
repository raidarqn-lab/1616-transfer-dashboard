import {vsReference,validateScreenshots} from './vs-import-core.mjs?v=donations-daily-1';
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
export function openVsUpload({week,metric="vs",call,upload,onReady}){
 const donations=metric==='donations',subject=donations?'Alliance Donations':'Alliance Duel / VS';
 const dialog=el('dialog');dialog.className='vs-upload-dialog';dialog.setAttribute('aria-label','Upload '+subject+' Screenshots');
 const head=el('header'),title=el('div'),close=el('button','Close');close.type='button';title.append(el('small',subject),el('h2','Upload Screenshots'));head.append(title,close);
 const form=el('form'),fields=el('div');fields.className='vs-upload-fields';
 const kindLabel=el('label','Scores'),kind=el('select');kind.setAttribute('aria-label','Score period');for(const [v,t] of (donations?[['daily','Daily Donations'],['weekly','Weekly Total']]:[['daily','Daily Scores'],['weekly','Weekly Total']])){const o=el('option',t);o.value=v;kind.append(o);}kindLabel.append(kind);
 const dateLabel=el('label','Game Date'),date=el('input');date.type='date';date.required=true;date.value=week;date.setAttribute('aria-label',donations?'Donation game date':'VS game date');dateLabel.append(date);fields.append(kindLabel,dateLabel);
 const hint=el('p','Choose the game day shown by the leaderboard—not the date you took the screenshot.');
 kind.onchange=()=>{dateLabel.firstChild.textContent=kind.value==='weekly'?'Week Beginning (Monday)':'Game Date';hint.textContent=donations?(kind.value==='weekly'?'Choose the Monday for the weekly total. Weekly totals do not identify low daily donations.':'Choose the actual game day. Upload the daily donation leaderboard, not the running weekly total. Minimum: 5,000 every day, including Sunday.'):kind.value==='weekly'?'Choose the Monday for this weekly total. Daily and weekly scores are kept separate.':'Choose the game day shown by the leaderboard—not the date you took the screenshot.';};
 kind.onchange();
 const drop=el('label');drop.className='vs-dropzone';const input=el('input');input.type='file';input.multiple=true;input.accept='image/png,image/jpeg';input.setAttribute('aria-label',subject+' screenshots');drop.append(el('strong','Choose Screenshots'),el('span','Select multiple photos at once, or add more below · JPG / PNG · up to 10 MB each'),input);
 const previews=el('div');previews.className='vs-upload-previews';const feedback=el('p');feedback.setAttribute('role','status');const save=el('button','Upload & Match Players');save.type='submit';save.className='primary';save.disabled=true;
 const foot=el('footer');foot.append(el('p',(metric==='donations'?'NvSP members only.':'Match against NvSP and this week’s imported opponent roster.')+' Clear matches save automatically; only uncertain names or readings need your review. Approved screenshots are filed in your private Google Drive archive.'),save);
 form.append(fields,hint,drop,previews,feedback,foot);dialog.append(head,form);let files=[],urls=[],busy=false,reservation=null,done=new Set(),requestId=crypto.randomUUID();
 function paint(){
  urls.forEach(URL.revokeObjectURL);urls=[];previews.replaceChildren();
  files.forEach((f,i)=>{const card=el('figure'),img=el('img'),url=URL.createObjectURL(f),remove=el('button','Remove');urls.push(url);img.src=url;img.alt='Screenshot '+(i+1);remove.type='button';remove.setAttribute('aria-label','Remove screenshot '+(i+1));remove.disabled=busy||!!reservation;remove.onclick=()=>{if(busy||reservation)return;files.splice(i,1);paint();};card.append(img,el('figcaption',(i+1)+'. '+f.name),remove);previews.append(card);});
  save.disabled=!files.length;feedback.textContent=files.length?files.length+' screenshots ready. You can add more or remove a page before uploading.':'Choose screenshots to begin.';
  drop.querySelector('strong').textContent=files.length?'Add More Screenshots':'Choose Screenshots';
 }
 function choose(chosen){if(busy||reservation||!chosen.length)return;try{
  const next=[...files];for(const f of chosen)if(!next.some(old=>old.name===f.name&&old.size===f.size&&old.lastModified===f.lastModified))next.push(f);
  validateScreenshots(next);files=next;paint();
 }catch(e){feedback.textContent=e.message;}finally{input.value='';}}
 input.onchange=()=>choose([...input.files]);drop.ondragover=e=>{e.preventDefault();drop.classList.add('is-dragging');};drop.ondragleave=()=>drop.classList.remove('is-dragging');drop.ondrop=e=>{e.preventDefault();drop.classList.remove('is-dragging');choose([...e.dataTransfer.files]);};
 close.onclick=()=>{if(!busy)dialog.close();};dialog.oncancel=e=>{if(busy)e.preventDefault();};dialog.onclose=()=>{urls.forEach(URL.revokeObjectURL);dialog.remove();};
 form.onsubmit=async e=>{e.preventDefault();if(busy)return;try{validateScreenshots(files);const bounty=vsReference(kind.value,date.value,metric);busy=true;[save,close,kind,date,input,...previews.querySelectorAll("button")].forEach(n=>n.disabled=true);
 feedback.textContent='Preparing private upload…';reservation??=await call({action:'vs-reserve',requestId,bounty,gameDate:date.value,files:files.map((f,i)=>({name:f.name,bytes:f.size,mime:f.type,sequence:i+1}))});
 for(let i=0;i<files.length;i++){if(done.has(i))continue;feedback.textContent=`Uploading screenshot ${i+1} of ${files.length}…`;await upload(reservation.id,i+1,files[i]);done.add(i);}
 feedback.textContent='Saving screenshot set…';const batch=await call({action:'vs-commit',batchId:reservation.id});
 await onReady({...batch,id:reservation.id,bounty,gameDate:date.value,fileCount:files.length});dialog.close();
 }catch(error){feedback.textContent=error.message+(reservation?' Your completed uploads are kept; retry to continue.':'');save.textContent=reservation?'Retry Upload & Continue':'Upload & Match Players';}finally{busy=false;save.disabled=close.disabled=false;kind.disabled=date.disabled=input.disabled=!!reservation;previews.querySelectorAll('button').forEach(b=>b.disabled=!!reservation);}};
 document.body.append(dialog);dialog.showModal();return dialog;
}


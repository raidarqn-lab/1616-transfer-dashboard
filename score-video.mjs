import {detectLeaderboardBands,completeSlots} from './nova-bounty-ocr.js?v=native-names-1';

// Track overlapping rows by their pixels, never by a guessed rank or player ID.
// Sample the portrait, name and points, excluding the animated edge of the card.
function signature({data,width},band){
 const values=[];
 for(let y=0;y<12;y++){
  const line=Math.round((band.top+band.bottom)/2+(y-5.5)*width*.009);
  for(let x=0;x<72;x++){
   const col=Math.floor(width*(.17+.011*x));
   const i=(line*width+col)*4;
   values.push(Math.max(0,175-(data[i]+2*data[i+1]+data[i+2])/4));
  }
 }
 return Uint8Array.from(values);
}
function similarity(a,b){
 let dot=0,aa=0,bb=0;
 for(let i=0;i<a.length;i++){dot+=a[i]*b[i];aa+=a[i]*a[i];bb+=b[i]*b[i];}
 return dot/Math.sqrt(aa*bb||1);
}
export function shiftRows(prev,next){
 let best=null,weight=0;
 for(let shift=1-next.length;shift<prev.length;shift++){
  const scores=[];
  for(let n=0;n<next.length;n++)if(prev[n+shift])scores.push(similarity(prev[n+shift],next[n]));
  const quality=scores.reduce((a,b)=>a+b,0)/scores.length;
  const value=quality+Math.min(4,scores.length)*.025;
  if(quality>(scores.length===1 ? .89 : .69)&&value>weight){weight=value;best=shift;}
 }
 return best;
}
export function observeFrame(frame,time){
 const bands=detectLeaderboardBands(frame);
 const slots=completeSlots(bands,frame.width);
 if(slots.length<4||slots.length>10)return null;
 const rows=slots.sort((a,b)=>bands[a].top-bands[b].top).map(i=>signature(frame,bands[i]));
 if(rows.some(r=>!r.some(n=>n>45)))return null;
 return {time,rows,count:rows.length};
}

// Cover every observed position using whole source frames. Never discard a
// disconnected run (fast scrolling, a jump back up or a missed capture).
export function pickFrames(samples,limit=30){
 const runs=[];let prev,start=0;
 for(const sample of samples){
  const delta=prev?shiftRows(prev.rows,sample.rows):null;
  if(delta===null){runs.push([]);start=0;}else start+=delta;
  runs.at(-1).push({time:sample.time,start,end:start+sample.count});
  prev=sample;
 }
 function cover(overlap){
  const frames=[];
  for(const run of runs){
   const sorted=[...run].sort((a,b)=>a.start-b.start||b.end-a.end);
   let cursor=sorted[0].start,first=true;
   const end=Math.max(...run.map(f=>f.end));
   while(cursor<end){
    const options=sorted.filter(f=>f.start<=cursor&&f.end>cursor);
    const preferred=first?[]:options.filter(f=>f.start<=cursor-overlap);
    const best=(preferred.length?preferred:options).sort((a,b)=>b.end-a.end||a.start-b.start)[0];
    frames.push(best);
    cursor=best.end;first=false;
   }
  }
  return frames.sort((a,b)=>a.time-b.time);
 }
 let frames=cover(1);
 if(frames.length>limit)frames=cover(0);
 return {frames,runs:runs.length};
}

// Compare the moving part of the list independently of its card colours.
// Keep small greyscale samples, never full-resolution frames, during scanning.
export function screenSample({width,height,data},time){
 const pixels=new Uint8Array(80*96);
 let sharpness=0,k=0;
 for(let y=0;y<96;y++){
  const line=Math.floor(height*(.21+y*.00625));
  for(let x=0;x<80;x++){
   const col=Math.floor(width*(.06+x*.011));
   const i=4*(line*width+col);
   pixels[k++]=(data[i]+2*data[i+1]+data[i+2])>>2;
   sharpness+=Math.abs(data[i+1]-data[i+5]);
  }
 }
 return {pixels,time,sharpness};
}
function sameScreen(a,b){
 let changed=0;
 for(let i=0;i<a.pixels.length;i++){
  if(Math.abs(a.pixels[i]-b.pixels[i])>32&&++changed>a.pixels.length*.018)return false;
 }
 return true;
}

// Supplement missed screens without displacing frames with known row coverage.
// Favour pauses and sharp text. If necessary sample across the entire range,
// including its end, and always warn when coverage is uncertain.
export function recoverScreens(screens,frames,limit=30){
 const groups=[];
 // Allow a clipped edge row, but recover larger dips in row detection.
 const counts=screens.filter(s=>s.rowCount).map(s=>s.rowCount).sort((a,b)=>a-b);
 const typical=counts[Math.floor(counts.length/2)]||0;
 for(const s of screens){
  const covered=s.detected&&(s.rowCount??typical)>=typical-1;
  const prev=groups.at(-1);
  if(!prev||!sameScreen(prev.first,s))groups.push({first:s,best:s,count:1,seen:covered});
  else{
   prev.count++;prev.seen||=covered;
   if(s.sharpness>prev.best.sharpness)prev.best=s;
  }
 }
 const overflow=frames.length>limit;
 const keep=overflow?[]:frames;
 const room=limit-keep.length;
 const chosen=new Set(keep.map(f=>f.time));
 const references=screens.filter(s=>chosen.has(s.time));
 const extra=[];
 let skipped=false;
 for(const g of groups){
  const s=g.best;
  if(references.some(ref=>sameScreen(ref,s)))continue;
  // A moving screen with a valid row observation is already covered by
  // pickFrames. A pause can reveal a missed row even if other rows matched.
  if(keep.length&&g.seen&&g.count<2)continue;
  if(s.sharpness===0)continue;
  if(extra.length<limit*2&&extra.some(e=>sameScreen(e.best,s)))continue;
  extra.push(g);
 }
 if(!extra.length)return {frames,recovered:false};
 const pauses=extra.filter(g=>g.count>=2);
 let candidates=extra;
 if(extra.length>room){
  // Preserve the ends and pauses. Spread remaining slots over moving spans.
  const priority=new Set([extra[0],extra.at(-1),...pauses]);
  if(priority.size>=room)candidates=extra.filter(g=>priority.has(g));
  else{
   const moving=extra.filter(g=>!priority.has(g));
   const count=room-priority.size;
   for(let i=0;i<count;i++)priority.add(moving[Math.floor((i+.5)*moving.length/count)]);
   candidates=extra.filter(g=>priority.has(g));
  }
  skipped=true;
 }
 const added=[];
 const count=Math.min(room,candidates.length);
 for(let i=0;i<count;i++){
  const index=count===1?0:Math.round(i*(candidates.length-1)/(count-1));
  added.push({time:candidates[index].best.time});
 }
 return {frames:[...keep,...added].sort((a,b)=>a.time-b.time),recovered:true,limited:overflow||skipped};
}

const decodeError='This video could not be read. Try an MP4 or use screenshots.';
function waitFor(video,event,signal,action){
 return new Promise((resolve,reject)=>{
  signal.throwIfAborted();
  function finish(error){
   clearTimeout(timer);
   signal.removeEventListener('abort',cancel);
   video.removeEventListener(event,ready);
   video.removeEventListener('error',fail);
   if(error)reject(error);else resolve();
  }
  const ready=()=>finish(),fail=()=>finish(Error(decodeError)),cancel=()=>finish(signal.reason);
  const timer=setTimeout(fail,15000);
  signal.addEventListener('abort',cancel,{once:true});
  video.addEventListener(event,ready,{once:true});
  video.addEventListener('error',fail,{once:true});
  try{action();}catch{fail();}
 });
}
export async function scanVideo(file,{signal,onProgress,limit=30,start=0,end=Infinity}){
 const video=document.createElement('video'),url=URL.createObjectURL(file);
 video.muted=true;video.playsInline=true;video.preload='auto';
 const canvas=document.createElement('canvas');
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 try{
  await waitFor(video,'loadeddata',signal,()=>{video.src=url;video.load();});
  const {duration,videoWidth:w,videoHeight:h}=video;
  if(!ctx||!Number.isFinite(duration)||!w||!h||h<w||h>3*w)throw Error(decodeError);
  end=Math.min(end,duration);
  if(!(start>=0&&end-start>=.2&&end-start<=180))throw Error('Select up to 180 seconds of portrait video.');
  async function draw(time){
   signal.throwIfAborted();
   if(time!==video.currentTime)await waitFor(video,'seeked',signal,()=>{video.currentTime=time;});
   ctx.drawImage(video,0,0,canvas.width,canvas.height);
  }
  canvas.width=360;canvas.height=Math.round(360*h/w);
  const screens=[],samples=[],steps=Math.ceil((end-start)*4);
  for(let i=0;i<=steps;i++){
   const time=start+(end-start-.04)*i/steps;
   await draw(time);
   const image=ctx.getImageData(0,0,canvas.width,canvas.height);
   const frame=observeFrame(image,time);
   screens.push({...screenSample(image,time),detected:!!frame,rowCount:frame?.count});
   if(frame)samples.push(frame);
   onProgress(i/steps*.6);
  }
  let {frames,runs}=pickFrames(samples,limit);
  // An extra sample between positions often captures seven full rows instead
  // of six. Include all original samples in the denser pass.
  if(frames.length>limit){
   for(let i=0;i<steps;i++){
    const time=start+(end-start-.04)*(i+.5)/steps;
    await draw(time);
    const image=ctx.getImageData(0,0,canvas.width,canvas.height);
    const frame=observeFrame(image,time);
    if(frame){samples.push(frame);screens.push({...screenSample(image,time),detected:true,rowCount:frame.count});}
    onProgress(.6+.2*(i+1)/steps);
   }
   ({frames,runs}=pickFrames(samples.sort((a,b)=>a.time-b.time),limit));
  }
  const recovery=recoverScreens(screens.sort((a,b)=>a.time-b.time),frames,limit);
  frames=recovery.frames;
  if(!frames.length)throw Error('No leaderboard found. Try a full-screen recording or screenshots.');
  if(frames.length>limit)throw Error('More than 30 images. Shorten the time range or upload in parts.');
  canvas.width=Math.min(w,1440);canvas.height=Math.round(canvas.width*h/w);
  const files=[];
  for(const [i,{time}] of frames.entries()){
   await draw(time);
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.97));
   if(!blob)throw Error(decodeError);
   signal.throwIfAborted();
   files.push(new File([blob],'frame-'+String(i+1).padStart(2,'0')+'-'+time.toFixed(2)+'s.jpg',{type:blob.type}));
   onProgress(.8+.2*(i+1)/frames.length);
  }
  return {files,disconnected:runs>1,recovered:recovery.recovered,limited:!!recovery.limited};
 }finally{
  video.removeAttribute('src');video.load();URL.revokeObjectURL(url);canvas.width=canvas.height=0;
 }
}

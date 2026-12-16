import {playerImage,rosterPhotoUrl} from './roster-photo.mjs?v=profile-flags-1';
import {conductorKey} from './train-gifts.mjs?v=1';

// Keep photos outside draft data. A roster failure must never block the schedule.
export function createCrewPortraits(loadRoster,doc=document){
 let sources=new Map(),pending;
 function reset(players){
  sources=new Map();
  pending=null;
  for(const member of players){
   const url=rosterPhotoUrl(member.avatarUrl);
   if(url)sources.set(String(member.key),url);
  }
 }
 function fill(face,url){
  if(!url)return;
  const image=playerImage(url,doc);
  image.className='tl-photo';
  image.onerror=()=>image.remove();
  face.append(image);
 }
 function portrait(row,name,vip=false){
  const key=vip?row.vipPlayerKey:conductorKey(row);
  const face=doc.createElement('span');
  face.className='tl-face '+(vip?'tl-crown':'tl-cap');
  face.setAttribute('aria-hidden','true');
  face.translate=false;
  face.textContent=key?Array.from(name.trim())[0]?.toLocaleUpperCase()||'?':'+';
  if(key){
   face.dataset.member=key;
   fill(face,sources.get(String(key)));
  }
  return face;
 }
 function hydrate(ledger){
  const missing=[...ledger.querySelectorAll('.tl-face[data-member]')].filter(face=>!sources.has(face.dataset.member));
  if(!missing.length||!loadRoster)return;
  // The Hub loader coalesces in-flight reads with the directory and caches the result.
  const current=sources;
  pending??=Promise.resolve().then(loadRoster).then(members=>{
   for(const member of members){
    const key=String(member.key);
    if(!current.has(key))current.set(key,rosterPhotoUrl(member.avatarUrl));
   }
  }).catch(()=>{}); // Keep the initials and allow the next schedule load to retry.
  pending.then(()=>{
   if(current!==sources||!ledger.isConnected)return;
   for(const face of missing)fill(face,sources.get(face.dataset.member));
  });
 }
 return {portrait,hydrate,reset};
}

// Roster identity images: only game CDN photos or locally uploaded image data.
export function rosterPhotoUrl(value){
 if(typeof value!=='string')return '';
 if(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value))return value;
 try{const u=new URL(value);if(u.protocol==='https:'&&u.hostname==='lastwar-cdn.akamaized.net'&&!u.username&&!u.password&&!u.port)return u.href;}catch{}
 return '';
}
// Keep detached image clones only. A callback on a live row would retain the whole table.
const photos=new Map();
let generation=0;
export function clearPhotos(){generation++;photos.clear();}
globalThis.addEventListener?.('nova-roster-imported',event=>{if(event.detail?.photosChanged!==false)clearPhotos();});
export function playerImage(source,doc=document,lazy=true){
 const cached=photos.get(source),version=generation;
 const image=cached?cached.cloneNode():doc.createElement('img');
 image.alt='';image.loading=lazy&&!cached?'lazy':'eager';image.decoding='async';image.referrerPolicy='no-referrer';
 image.onload=()=>{
  if(version!==generation||source.startsWith('data:')||!image.cloneNode)return;
  photos.delete(source);
  if(photos.size>=120)photos.delete(photos.keys().next().value);
  photos.set(source,image.cloneNode());
 };
 if(!cached)image.src=source;
 return image;
}
export function rosterIdentity(player,{onOpen,weeklyRank,flagBadge=null,protectName=false,document:doc=document}={}){
 const root=doc.createElement(onOpen?'button':'span');root.className='roster-identity';
 if(onOpen){root.type='button';root.setAttribute('aria-label',`Open ${player.name||'player'} profile`);root.onclick=onOpen;}
 const photo=doc.createElement('span');photo.className='roster-identity-photo';photo.setAttribute('aria-hidden','true');
 photo.textContent=Array.from((player.name||'?').trim())[0]||'?';
 const source=rosterPhotoUrl(player.avatarUrl);
 if(source){const image=playerImage(source,doc);image.width=image.height=44;
  image.addEventListener?.('load',()=>photo.replaceChildren(image),{once:true});
  image.onerror=()=>{image.remove();photo.title='Profile photo unavailable';};photo.append(image);}
 const name=doc.createElement('span');name.className='roster-identity-name';name.textContent=player.name||'Unnamed player';if(protectName)name.setAttribute('translate','no');root.append(photo,name);
 if(flagBadge){root.append(flagBadge);if(onOpen)root.setAttribute('aria-description',flagBadge.getAttribute('aria-label'));}
 if([1,2,3].includes(weeklyRank)){
  const badge=doc.createElement('span');badge.className='vs-weekly-rank vs-weekly-rank-'+weeklyRank;badge.textContent=String(weeklyRank);
  const label=['','1st','2nd','3rd'][weeklyRank]+' in this alliance · Weekly total so far';badge.title=label;badge.setAttribute('aria-label',label);
  if(onOpen)root.setAttribute('aria-description',[flagBadge?.getAttribute('aria-label'),label].filter(Boolean).join('. '));root.append(badge);
 }
 return root;
}

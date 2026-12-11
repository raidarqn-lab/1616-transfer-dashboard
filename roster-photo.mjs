// Roster identity images: only game CDN photos or locally uploaded image data.
export function rosterPhotoUrl(value){
 if(typeof value!=='string')return '';
 if(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value))return value;
 try{const u=new URL(value);if(u.protocol==='https:'&&u.hostname==='lastwar-cdn.akamaized.net'&&!u.username&&!u.password&&!u.port)return u.href;}catch{}
 return '';
}
export function rosterIdentity(player,{onOpen,weeklyRank,document:doc=document}={}){
 const root=doc.createElement(onOpen?'button':'span');root.className='roster-identity';
 if(onOpen){root.type='button';root.setAttribute('aria-label',`Open ${player.name||'player'} profile`);root.onclick=onOpen;}
 const photo=doc.createElement('span');photo.className='roster-identity-photo';photo.setAttribute('aria-hidden','true');
 photo.textContent=Array.from((player.name||'?').trim())[0]||'?';
 const source=rosterPhotoUrl(player.avatarUrl);
 if(source){const image=doc.createElement('img');image.alt='';image.loading='lazy';image.decoding='async';image.referrerPolicy='no-referrer';image.width=image.height=44;image.onload=()=>photo.replaceChildren(image);image.onerror=()=>{image.remove();photo.title='Profile photo unavailable';};image.src=source;photo.append(image);}
 const name=doc.createElement('span');name.className='roster-identity-name';name.textContent=player.name||'Unnamed player';root.append(photo,name);
 if([1,2,3].includes(weeklyRank)){
  const badge=doc.createElement('span');badge.className='vs-weekly-rank vs-weekly-rank-'+weeklyRank;badge.textContent=String(weeklyRank);
  const label=['','1st','2nd','3rd'][weeklyRank]+' in this alliance · Weekly total so far';badge.title=label;badge.setAttribute('aria-label',label);
  if(onOpen)root.setAttribute('aria-description',label);root.append(badge);
 }
 return root;
}

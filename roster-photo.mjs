import {profileGenderMarker} from './profile-gender.mjs?v=1';
import {createReadCache} from './hub-read-cache.mjs?v=1';

// A game URL is metadata for matching and import only, never a portrait source.
export function rosterPhotoUrl(value){
 if(typeof value!=='string')return '';
 if(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value))return value;
 try{const u=new URL(value);if(u.protocol==='https:'&&u.hostname==='lastwar-cdn.akamaized.net'&&!u.username&&!u.password&&!u.port)return u.href;}catch{}
 return '';
}
// Keep detached image clones only. A callback on a live row would retain the whole table.
const photos=new Map();
let generation=0;
const archives=createReadCache({ttl:300000,limit:256});
export function clearPhotos(){generation++;photos.clear();archives.clear();}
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
// No name lookups. The profile service authorizes the exact player key and
// returns short-lived links to private copies. Only fetch rows in view.
const jobs=new WeakMap(),waiting=new Set();
let observer,reading=0;
export function portraitPlaceholder(node){
 node.innerHTML='<svg aria-hidden="true" width="66%" height="66%" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0Z"/></svg>';
}
function paint(node,job,url){
 if(!url||jobs.get(node)!==job)return;
 const image=job.doc.createElement('img');
 image.alt='';image.decoding='async';image.referrerPolicy='no-referrer';
 if(job.imageClass)image.className=job.imageClass;
 image.onload=()=>{
  if(jobs.get(node)===job&&job.version===generation)node.replaceChildren(image);
 };
 image.onerror=()=>{if(jobs.get(node)===job&&!url.startsWith('data:'))archives.clear();};
 image.src=url;
}
async function readPortrait(node,job){
 const [{user},gallery]=await Promise.all([import('./live-session-state.js?v=remember-1'),import('./player-photos.mjs?v=1')]);
 if(!user||!node.isConnected||jobs.get(node)!==job)return;
 const rows=await archives.load(JSON.stringify([user.uid,job.key]),()=>
  gallery.loadPhotos(user,job.key,new AbortController().signal));
 if(!node.isConnected||job.version!==generation)return;
 // Retired names and award history must never inherit a newer owner's face.
 const url=job.historicalName?gallery.matchingCopy(rows,job.historicalName):
  rows.find(row=>row.current===true&&row.slot===1)?.copy;
 paint(node,job,url);
}
function drain(){
 for(const node of waiting){
  if(reading>=4)break;
  waiting.delete(node);
  if(!node.isConnected)continue;
  observer?.unobserve(node);
  reading++;
  readPortrait(node,jobs.get(node)).catch(()=>{}).finally(()=>{reading--;drain();});
 }
}
export function showPlayerPortrait(node,player,{historicalName=player.retiredName,imageClass='',doc=node.ownerDocument}={}){
 const key=String(player.key??'');
 const job={key,historicalName,imageClass,doc,version:generation};
 jobs.set(node,job);
 waiting.delete(node);
 observer?.unobserve(node);
 node.setAttribute('aria-hidden','true');
 portraitPlaceholder(node);
 const source=rosterPhotoUrl(player.avatarUrl);
 if(source.startsWith('data:')&&!player.retiredName){paint(node,job,source);return;}
 if(!key||player.linked===false)return;
 if(typeof IntersectionObserver==='undefined'){
  queueMicrotask(()=>{if(node.isConnected){waiting.add(node);drain();}});
  return;
 }
 observer??=new IntersectionObserver(entries=>{
  for(const {target,isIntersecting} of entries){
   if(!target.isConnected)observer.unobserve(target);
   if(isIntersecting&&target.isConnected)waiting.add(target);
   else waiting.delete(target);
  }
  drain();
 });
 observer.observe(node);
}
export function rosterIdentity(player,{onOpen,weeklyRank,flagBadge=null,protectName=false,document:doc=document}={}){
 const root=doc.createElement(onOpen?'button':'span');root.className='roster-identity';
 if(onOpen){root.type='button';root.setAttribute('aria-label',`Open ${player.name||'player'} profile`);root.onclick=onOpen;}
 const photo=doc.createElement('span');photo.className='roster-identity-photo';
 showPlayerPortrait(photo,player,{doc});
 const name=doc.createElement('span');name.className='roster-identity-name';name.textContent=player.name||'Unnamed player';if(protectName)name.setAttribute('translate','no');root.append(photo,name);
 const gender=profileGenderMarker(player,doc);
 if(gender)root.append(gender);
 if(flagBadge)root.append(flagBadge);
 const descriptions=[gender,flagBadge].map(n=>n?.getAttribute('aria-label')).filter(Boolean);
 if([1,2,3].includes(weeklyRank)){
  const badge=doc.createElement('span');badge.className='vs-weekly-rank vs-weekly-rank-'+weeklyRank;badge.textContent=String(weeklyRank);
  const label=['','1st','2nd','3rd'][weeklyRank]+' in this alliance · Weekly total so far';badge.title=label;badge.setAttribute('aria-label',label);
  descriptions.push(label);root.append(badge);
 }
 if(onOpen&&descriptions.length)root.setAttribute('aria-description',descriptions.join('. '));
 return root;
}

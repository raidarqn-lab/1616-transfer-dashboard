import {bountyConnection as config} from './nova-bounty-config.js';
import {rosterPhotoUrl} from './roster-photo.mjs?v=profile-flags-1';

const origin=new URL(config.endpoint).origin;
const galleryPath='/storage/v1/object/sign/nova-player-photos/game/';
const active=new WeakMap();
const el=(tag,cls,content)=>{
 const node=document.createElement(tag);
 if(cls)node.className=cls;
 if(content!=null)node.textContent=content;
 return node;
};
const button=(cls,label,click)=>{
 const b=el('button',cls);b.type='button';b.setAttribute('aria-label',label);b.title=label;b.onclick=click;
 return b;
};
function icon(name){
 const d={
  photos:'M4 16V5h15v12H4zm3 4h15V8M4 15l5-5 4 4 2-2 4 4M14 8h.1',
  compare:'M12 3v18M9 5H3v14h6m6 0h6V5h-6',close:'M6 6l12 12M6 18 18 6',
  left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',
  missing:'M3 3l18 18M3 7v13h13M8 4h13v12M3 17l5-5 5 5'
 }[name];
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),path=document.createElementNS(svg.namespaceURI,'path');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');path.setAttribute('d',d);svg.append(path);return svg;
}
export function cleanPhotos(rows){
 if(!Array.isArray(rows))return [];
 return rows.flatMap(row=>{
  const url=rosterPhotoUrl(row?.url);
  if(!url.startsWith('https://lastwar-cdn.akamaized.net/'))return [];
  const copy=typeof row.copy==='string'&&row.copy.startsWith(origin+galleryPath)&&
   /^[a-f0-9-]{36}\?token=/.test(row.copy.slice((origin+galleryPath).length))?row.copy:'';
  return [{...row,url,copy}];
 });
}
export async function loadPhotos(user,key,signal){
 const response=await fetch(origin+'/functions/v1/player-photos',{
  method:'POST',credentials:'omit',redirect:'error',cache:'no-store',
  headers:{apikey:config.anonKey,'Content-Type':'application/json','X-Portal-Token':await user.getIdToken()},
  body:JSON.stringify({playerKey:String(key)}),signal:AbortSignal.any([signal,AbortSignal.timeout(20000)])
 });
 if(response.status===403)return [];
 if(!response.ok)throw Error('photos');
 return cleanPhotos((await response.json()).photos);
}
// Only private, short-lived Storage copies may supply an image. Labels are
// compared exactly and a former owner cannot inherit a later profile photo.
export function matchingCopy(rows,name,until=null){
 const limit=until?Date.parse(until):Infinity;
 const match=rows.find(r=>r.copy&&r.name===name&&(!until||(r.recorded&&Date.parse(r.recorded)<=limit)));
 return match?.copy||'';
}
export function displayCopy(node,url){
 if(!url||!url.startsWith(origin+galleryPath)||!(/^[a-f0-9-]{36}\?token=/.test(url.slice((origin+galleryPath).length))))return;
 const img=el('img');img.alt='';img.referrerPolicy='no-referrer';img.decoding='async';
 img.onload=()=>{if(node.isConnected){node.replaceChildren(img);node.title='';}};
 img.src=url;
}
function picture(row,large=false){
 const frame=el('span','ph-picture'),img=el('img');
 img.alt='';img.referrerPolicy='no-referrer';img.decoding='async';
 if(!large)img.loading='lazy';
 img.onerror=()=>{
  frame.classList.add('ph-missing');frame.title='Photo unavailable';
  if(!large){frame.setAttribute('role','img');frame.setAttribute('aria-label','Photo unavailable');}
  frame.replaceChildren(icon('missing'));
  if(large)frame.append(el('span',null,'Photo unavailable'));
  frame.closest('dialog')?.localizePhoto?.(frame);
 };
 frame.append(img);if(row.copy)img.src=row.copy;else img.onerror();return frame;
}
function date(value,short=false){
 if(!value||!Number.isFinite(Date.parse(value)))return '';
 return new Intl.DateTimeFormat(document.documentElement.lang||document.querySelector('#transfer-mock')?.lang||'en',
  {day:'numeric',month:'short',year:short?undefined:'numeric',timeZone:'UTC'}).format(new Date(value));
}
function thumb(row,index,select){
 const label=row.current?'Current':date(row.replaced||row.recorded,true)||'Earlier';
 const b=button('ph-thumb','Photo history',()=>select(index));
 b.removeAttribute('aria-label');b.title=date(row.replaced||row.recorded)||label;
 const text=el('span','ph-date',label);
 if(row.replaced||row.recorded)b.setAttribute('aria-description',date(row.replaced||row.recorded));
 b.append(picture(row),text);if(row.current)b.classList.add('ph-current');
 return b;
}
function figure(row,pinned){
 const fig=el('figure'),caption=el('figcaption');
 const status=el('div','ph-status');
 status.append(el('strong',null,row.current?'Current':'Earlier'));
 if(pinned)status.append(el('span','ph-pin','Pinned'));
 const id=el('div','ph-id');
 id.translate=false;
 if(row.name)id.append(el('bdi',null,row.name));
 const details=[row.alliance&&'['+row.alliance+']',row.server&&'#'+row.server].filter(Boolean);
 if(details.length)id.append(el('bdi',null,details.join(' · ')));
 caption.append(status,id);
 for(const [label,at] of [['Recorded',row.recorded],['Replaced',row.replaced]]){
  if(!date(at))continue;
  const line=el('span','ph-stamp'),time=el('time',null,date(at));
  time.dateTime=at;line.append(el('span',null,label),time);caption.append(line);
 }
 fig.append(picture(row,true),caption);return fig;
}

export function showPhotos(rows,index,name,localize){
 const dialog=el('dialog','ph-viewer'),head=el('div','ph-head'),titles=el('div','ph-title');
 dialog.setAttribute('aria-label','Photo history');dialog.localizePhoto=localize;
 const who=el('bdi',null,name);who.translate=false;
 titles.append(el('h2',null,'Photo history'),who);
 const close=button('ph-close','Close',()=>dialog.close());close.autofocus=true;close.append(icon('close'));
 const compare=button('ph-compare','Compare photos',toggle);
 compare.append(icon('compare'),el('span',null,'Compare photos'));
 head.append(titles);if(new Set(rows.map(r=>r.url)).size>1)head.append(compare);
 head.append(close);
 const stage=el('div','ph-stage'),rail=el('div','ph-rail'),strip=el('div','ph-roll'),hint=el('p','ph-hint','Choose another photo to compare with the pinned one.');
 stage.setAttribute('aria-live','polite');stage.setAttribute('aria-atomic','true');
 let pin=-1;
 const rtl=getComputedStyle(document.documentElement).direction==='rtl';
 function move(step){
  for(let n=1;n<rows.length;n++){
   const next=(index+n*step+rows.length)%rows.length;
   if(rows[next].url!==rows[pin]?.url){choose(next);break;}
  }
 }
 function choose(next){
  if(rows[next].url===rows[pin]?.url)return;
  index=next;paint();
 }
 function toggle(){
  if(pin<0){
   pin=index;index=rows.findIndex(row=>row.url!==rows[pin].url);
  }else pin=-1;
  paint();
 }
 const prev=button('ph-arrow','Newer photo',()=>move(-1)),next=button('ph-arrow','Older photo',()=>move(1));
 prev.append(icon(rtl?'right':'left'));next.append(icon(rtl?'left':'right'));
 const thumbs=rows.map((r,i)=>thumb(r,i,choose));
 strip.append(...thumbs);rail.append(prev,strip,next);
 function paint(){
  const comparing=pin>=0;
  dialog.classList.toggle('ph-pair',comparing);
  const label=comparing?'Done':'Compare photos';
  compare.lastElementChild.textContent=label;compare.title=label;compare.setAttribute('aria-label',label);
  compare.setAttribute('aria-pressed',String(comparing));
  hint.hidden=!comparing||rows.length<3;
  stage.replaceChildren(...(comparing?[figure(rows[pin],true)]:[]),figure(rows[index],false));
  thumbs.forEach((b,i)=>{
   b.setAttribute('aria-pressed',String(i===index));
   b.classList.toggle('ph-pinned',i===pin);b.disabled=comparing&&rows[i].url===rows[pin].url;
  });
  prev.disabled=next.disabled=thumbs.filter(t=>!t.disabled).length<2;
  localize?.(dialog);
  thumbs[index].scrollIntoView({block:'nearest',inline:'nearest'});
 }
 dialog.onkeydown=e=>{
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();move((e.key==='ArrowRight')!==rtl?1:-1);}
 };
 dialog.addEventListener('click',e=>{
  if(e.target!==dialog)return;
  const r=dialog.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
 });
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 dialog.append(head,stage,hint);
 if(rows.length>1)dialog.append(rail);
 dialog.append(el('p','ph-note','Dates reflect portal records (UTC).'));
 document.body.append(dialog);dialog.showModal();paint();
 return dialog;
}

// The transfer desk reuses its avatar node across players. Dispose the previous
// binding before awaiting a new request, including when changing preview roles.
export function attachPhotos({avatar,key,name,user,enabled=true,localize}){
 active.get(avatar)?.dispose();
 const ctrl=new AbortController(),signal=ctrl.signal;
 let rows=[],host,viewer,loaded=0;
 function dispose(){
  ctrl.abort();viewer?.close();host?.querySelector('.ph-inline')?.remove();
  avatar.removeAttribute('data-photo-view');avatar.removeAttribute('role');
  avatar.removeAttribute('tabindex');avatar.removeAttribute('aria-label');avatar.removeAttribute('aria-haspopup');
  active.delete(avatar);
 }
 const api={dispose,mount(node){host=node;render();}};
 active.set(avatar,api);
 if(!enabled||!user||!key)return api;
 async function open(i=0){
  if(!rows[i]||signal.aborted||viewer?.open||!avatar.isConnected)return;
  const old=rows[i];
  if(Date.now()-loaded>12*60*1000){
   await load();
   if(signal.aborted||!rows.length||viewer?.open||!avatar.isConnected)return;
   i=Math.max(0,rows.findIndex(r=>r.url===old.url&&r.replaced===old.replaced));
  }
  viewer=showPhotos(rows,i,name,localize);
 }
 function render(){
  if(!host||signal.aborted)return;
  host.querySelector('.ph-inline')?.remove();
  if(rows.length<2&&(!rows.length||rows[0].current))return;
  const group=el('div','ph-inline');
  const title=button('ph-link','Photo history',()=>open());
  title.append(icon('photos'),el('span',null,'Photo history'),el('span','ph-count',rows.length),icon('right'));
  const list=el('div','ph-preview');
  rows.slice(0,4).forEach((r,i)=>list.append(thumb(r,i,open)));
  group.append(title,list);host.append(group);
 }
 async function load(){
  try{
   const data=await loadPhotos(user,key,signal);
   if(signal.aborted||!avatar.isConnected)return;
   rows=data;loaded=Date.now();
   if(!rows.length){dispose();return;}
   if(!avatar.hasAttribute('data-photo-view')){
    avatar.dataset.photoView='';avatar.setAttribute('role','button');avatar.tabIndex=0;
    avatar.setAttribute('aria-haspopup','dialog');avatar.setAttribute('aria-label','Photo history');
    avatar.addEventListener('click',()=>open(),{signal});
    avatar.addEventListener('keydown',e=>{
     if(['Enter',' '].includes(e.key)){e.preventDefault();open();}
    },{signal});
   }
   render();
  }catch{if(!signal.aborted)dispose();}
 }
 api.available=load().then(()=>signal.aborted?[]:rows.filter(r=>r.copy));
 return api;
}

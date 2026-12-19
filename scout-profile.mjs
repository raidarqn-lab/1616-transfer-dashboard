import {watchShields} from './hub-shields.mjs?v=1';
// Render only the server-authorized projection for this exact profile.
function node(tag,text,cls){
 const n=document.createElement(tag);
 if(text!=null)n.textContent=text;
 if(cls)n.className=cls;
 return n;
}
function action(label){
 const button=node('button',label);
 button.type='button';
 return button;
}
function valid(row){
 return typeof row?.id==='string'&&/^[1-9][0-9]{0,17}$/.test(row.id)&&
  Number.isSafeInteger(row.at)&&row.at>0&&Number.isInteger(row.server)&&row.server>0&&row.server<1e6&&
  [row.x,row.y].every(v=>Number.isInteger(v)&&v>=0&&v<=999);
}
export function checkedPage(full,key,uid){
 const page=full?.scout;
 if(full?.key!==key||full.error||!page||typeof uid!=='string'||!/^\d{1,32}$/.test(uid)||page.uid!==uid||
    (full.details?.sourceUid!=null&&full.details.sourceUid!==uid)||!Array.isArray(page.rows)||page.rows.length>25||
    typeof page.more!=='boolean'||(page.more&&page.rows.length!==25)||
    !page.rows.every((r,i)=>valid(r)&&(!i||page.rows[i-1].at>=r.at)))return null;
 return page;
}
export function addLocationHistory(body,profile,full,call){
 if(!full?.scout||full.key!==profile.key)return;
 const box=node('section',null,'scout-profile'),top=node('div',null,'scout-top');
 const name=node('div'),label=node('strong','Last seen at'),latest=node('div',null,'scout-latest');
 name.append(label,latest);top.append(name);box.append(top);
 const anchor=body.querySelector('.record-metrics');
 if(!anchor)return;
 anchor.after(box);
 const key=profile.key,uid=profile.sourceUid??full.details?.sourceUid??full.scout.uid;
 if(full.scout.unlinked){latest.textContent='No unique player UID';return}
 let page=checkedPage(full,key,uid);
 if(!page){box.remove();return}
 const alert=node('section',null,'sh-watch');
 box.prepend(alert);
 watchShields(alert,call,{profile:{key,uid}});
 const formatter=new Intl.DateTimeFormat(undefined,{year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit',timeZone:'UTC'});
 function location(r){
  const group=node('div',null,'scout-place'),date=new Date(Math.floor(r.at/1000));
  const place=node('bdi','S'+r.server+'  ·  X '+r.x+'  Y '+r.y);
  const time=node('time',formatter.format(date)+' UTC');
  time.dateTime=date.toISOString();
  group.append(place,time);
  return group;
 }
 const toggle=action('View location history'),panel=node('div',null,'scout-archive'),more=action('Show older sightings');
 const list=node('ol'),status=node('div',null,'scout-message');
 status.setAttribute('role','status');panel.id='scout-location-history';panel.hidden=true;
 toggle.setAttribute('aria-controls',panel.id);
 toggle.setAttribute('aria-expanded','false');
 let cursor='',lastAt=Infinity;
 function append(next){
  for(const r of next.rows){
   const li=node('li');
   if(!cursor){li.className='scout-current';li.append(node('strong','Last seen'))}
   li.append(location(r));list.append(li);cursor=r.id;lastAt=r.at;
  }
  more.hidden=!next.more;
 }
 const refresh=action('Refresh');
 async function load(older){
  const previous=cursor;
  refresh.disabled=more.disabled=true;
  status.textContent='Loading…';
  try{
   const response=await call({action:'profile',playerKey:key,...(older?{scoutBefore:cursor}:{})});
   if(!box.isConnected)return;
   const fresh=checkedPage(response,key,uid);
   if(!fresh){box.replaceChildren(node('span','Reopen this profile to check location access.'));return}
   if(older){
    if(!fresh.rows.length||fresh.rows[0].at>lastAt||fresh.rows.some(r=>r.id===previous))throw Error('cursor');
    append(fresh);
   }else {page=fresh;paint()}
   status.textContent='';
  }catch{status.textContent='Could not refresh locations. Try again.'}
  finally{refresh.disabled=more.disabled=false}
 }
 function paint(){
  latest.replaceChildren(page.rows.length?location(page.rows[0]):node('span','Not seen'));
  list.replaceChildren();cursor='';lastAt=Infinity;
  toggle.hidden=!page.rows.length;
  if(toggle.hidden){panel.hidden=true;toggle.textContent='View location history';toggle.setAttribute('aria-expanded','false')}
  append(page);
 }
 toggle.onclick=()=>{
  panel.hidden=!panel.hidden;
  toggle.textContent=panel.hidden?'View location history':'Hide location history';
  toggle.setAttribute('aria-expanded',String(!panel.hidden));
 };
 more.onclick=()=>load(true);
 refresh.onclick=()=>load(false);
 top.append(toggle,refresh);
 panel.append(node('small','In-game locations · UID '+uid+' · Newest first'),list,more);
 box.append(panel,status);
 paint();
}

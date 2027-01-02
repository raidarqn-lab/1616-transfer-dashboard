// Server observations stay scoped to the active leadership view.
const t=text=>window.NovaHubI18n?.t(text)||text;
const text=value=>typeof value==='string'&&!!value.trim();
const instant=value=>text(value)&&Number.isFinite(Date.parse(value));
function node(tag,cls,...children){
 const element=document.createElement(tag);
 if(cls)element.className=cls;
 element.append(...children);
 return element;
}
const span=(...children)=>node('span','',...children);
function raw(value){
 const el=node('bdi','',String(value));el.translate=false;return el;
}
function button(cls,title,fn){
 const b=node('button',cls,title);b.type='button';b.onclick=fn;return b;
}
function stamp(iso){
 const time=node('time');time.dateTime=iso;time.translate=false;
 time.textContent=new Date(Date.parse(iso)-7200000).toLocaleString(document.documentElement.lang||'en',{
  timeZone:'UTC',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 return time;
}
function validate(data,ids,cursor){
 if(data?.allowed!==true||data.server!==1616||data.board!=='server_names'||!instant(data.asOf)||
    !Array.isArray(data.results)||data.results.length>50||
    (data.next!==null&&(!text(data.next)||data.next===cursor||!data.results.length)))throw Error('Unavailable');
 const seen=new Set();
 for(const {id,key,before,after,observed,source,location,tag} of data.results){
  if(![id,key,before,after].every(text)||before.trim()===after.trim()||ids.has(id)||seen.has(id)||
     (tag!==null&&!text(tag))||!['history','scout'].includes(source)||
     (observed===null?source!=='history':!instant(observed)||Date.parse(observed)>Date.parse(data.asOf))||
     (location!==null&&(![location.x,location.y].every(v=>Number.isSafeInteger(v)&&v>=0&&v<=999)||
       !instant(location.observed)||Date.parse(location.observed)>Date.parse(data.asOf))))throw Error('Unavailable');
  seen.add(id);
 }
}
function download(rows){
 const cell=value=>{
  const s=String(value??'');
  return '"'+(/^\s*[=+@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"';
 };
 const lines=[['From','To','Current alliance','Source','Observed','X','Y','Last map sighting'].map(t),
  ...rows.map(r=>[r.before,r.after,r.tag,r.source==='history'?t('History'):'Scout',r.observed?stamp(r.observed).textContent:t('Date unverified'),
   r.location?.x,r.location?.y,r.location?stamp(r.location.observed).textContent:''])];
 const a=node('a');
 a.href=URL.createObjectURL(new Blob(['\ufeff'+lines.map(line=>line.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
 a.download='1616-name-history-UTC-2.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}

export function createNameHistory({root,call,openPlayer,authorized}){
 let saved,session=0,dispose;
 function close(clear=false){
  session++;dispose?.();dispose=null;
  if(clear)saved=null;
  root.replaceChildren();
 }
 function open(){
  close();
  const token=session,live=()=>session===token;
  function deny(){close(true);root.append(node('p','','Access denied'));}
  function permit(){
   if(!live())return false;
   if(authorized())return true;
   deny();return false;
  }
  if(!permit())return;
  let generation=0,timer,rows=[],next=null,loaded;
  const ids=new Set(),fields={};
  const page=node('div','nh-page');
  const mast=node('div','nh-mast',node('h2','','Name history'),node('div','nh-meta',span('Server 1616'),span('Server time · UTC−2')));
  const form=node('form','nh-controls');form.autocomplete='off';
  function field(name,label,type,max){
   const input=node(type==='select'?'select':'input');
   if(type==='select')input.append(new Option('Newest first','newest'),new Option('Oldest first','oldest'));
   else input.type=type;
   if(max)input.maxLength=max;
   input.name=name;
   if(saved)input.value=saved[name];
   form.append(node('label','nh-'+name,span(label),input));
   fields[name]=input;
  }
  field('query','Search names','search',100);field('tag','Current alliance','search',24);
  field('from','From','date');field('to','To','date');field('sort','Sort by','select');
  const search=button('nh-primary','Search',null);search.type='submit';
  const reset=button('nh-reset','Reset',()=>{
   for(const [name,control] of Object.entries(fields))control.value=name==='sort'?'newest':'';
   load();fields.query.focus();
  });
  form.append(search,reset);
  const notice=node('div','nh-notice'),counts=node('div','nh-meta');
  notice.setAttribute('role','status');
  const csv=button('nh-export','Export visible rows',()=>{if(permit()&&rows.length)download(rows);});
  const refresh=button('nh-refresh','Refresh',()=>load());
  const bar=node('div','nh-bar',counts,notice,csv,refresh);
  const list=node('div','nh-list'),labels=node('div','nh-head',span('Name changes'),span('Current alliance'),span('Observed'),span('Last map sighting'));
  labels.setAttribute('aria-hidden','true');
  const more=button('nh-more','Show more',()=>load(true));
  page.append(mast,form,bar,node('div','nh-book',labels,list),more);
  root.replaceChildren(page);
  const criteria=()=>Object.fromEntries(Object.entries(fields).map(([key,control])=>[key,control.value.trim()]));
  dispose=()=>{clearTimeout(timer);saved=criteria();};
  function entry(row){
   const route=node('span','nh-route',raw(row.before),span('→'),raw(row.after));route.dir='ltr';
   const profile=button('nh-player',route,()=>{if(permit())openPlayer(row.key);});
   profile.title=t('Open profile');
   const alliance=node('span','nh-alliance',span('Current alliance'),row.tag?raw(row.tag):span('—'));
   const observed=node('span','nh-observed',span('Observed'),row.observed?stamp(row.observed):span('Date unverified'));
   if(row.source==='history')observed.prepend(node('small','nh-source','History'));
   const map=node('div','nh-map',span('Last map sighting'));
   if(row.location){
    const {x,y,observed:at}=row.location,position='X:'+x+' Y:'+y;
    const feedback=node('span','nh-feedback');feedback.setAttribute('role','status');
    const copy=button('nh-copy',raw(position),async()=>{
     if(!permit())return;
     let success=false;
     try{await navigator.clipboard.writeText(position);success=true;}catch{}
     if(permit()&&copy.isConnected){
      const message=span(success?'Copied':'Copy failed');feedback.replaceChildren(message);
      setTimeout(()=>message.remove(),2000);
     }
    });
    copy.title=t('Copy coordinates');copy.setAttribute('aria-label',copy.title+' '+position);
    map.append(copy,stamp(at),feedback);
   }else map.append(span('—'));
   const line=node('article','nh-entry',profile,alliance,observed,map);
   line.onclick=e=>{if(!e.target.closest('button')&&!window.getSelection()?.toString())profile.click();};
   return line;
  }
  function busy(append=false){
   more.hidden=!append;more.disabled=true;csv.disabled=true;
   list.inert=true;list.setAttribute('aria-busy','true');
   notice.replaceChildren(span('Loading…'));
  }
  async function load(append=false){
   clearTimeout(timer);
   if(!permit())return;
   const version=++generation,args=criteria(),cursor=append?next:null;
   const initial=rows.length;
   busy(append);
   const scope=JSON.stringify(args);
   const clearStale=()=>{
    if(scope===loaded){list.inert=false;csv.disabled=false;return;}
    ids.clear();rows=[];next=null;loaded=null;counts.replaceChildren();list.replaceChildren();
   };
   if(args.from&&args.to&&args.from>args.to){
    clearStale();
    list.removeAttribute('aria-busy');
    notice.replaceChildren(span('End date must be on or after the start date.'));return;
   }
   try{
    const data=await call({action:'player-search',operation:'server-standings',server:1616,board:'server_names',...args,cursor});
    if(version!==generation||!permit())return;
    if(data?.allowed===false)return deny();
    validate(data,append?ids:new Set(),cursor);
    const items=data.results.map(entry);
    if(!append){ids.clear();rows=[];list.replaceChildren();}
    for(const row of data.results){ids.add(row.id);rows.push(row);}
    next=data.next;loaded=scope;
    list.append(...items);
    list.inert=false;more.disabled=false;more.hidden=!next;csv.disabled=!rows.length;
    counts.replaceChildren(span('Results'),raw(rows.length+(next?'+':'')),span('Last updated'),stamp(data.asOf));
    notice.replaceChildren();
    if(!rows.length)list.append(node('p','nh-empty','No matches'));
    if(append&&rows.length>initial)items[0].querySelector('button').focus();
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&!append)list.animate([{opacity:.55},{opacity:1}],{duration:165});
   }catch(error){
    if(version!==generation||!permit())return;
    if([401,403].includes(error?.status))return deny();
    clearStale();
    more.hidden=true;
    const retry=button('nh-retry','Retry',()=>load(append));
    notice.replaceChildren(span('Could not load the report.'),retry);
    if(append)retry.focus();
   }finally{
    if(version===generation&&live())list.removeAttribute('aria-busy');
   }
  }
  form.onsubmit=e=>{e.preventDefault();load();};
  for(const input of [fields.query,fields.tag])input.oninput=e=>{
   generation++;clearTimeout(timer);busy();
   if(!e.isComposing)timer=setTimeout(()=>load(),300);
  };
  for(const input of [fields.from,fields.to,fields.sort])input.onchange=()=>load();
  load();
 }
 return {open,close};
}

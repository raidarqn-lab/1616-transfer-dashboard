// No local cache or bearer tokens. Both surfaces use the same authorized Hub read.
const title='Upcoming shield expiries',profileTitle='Upcoming shield expiry';
const note='Scout estimates can change when a shield is renewed or removed.';
const empty='No observed shields expire in the next 10 minutes.';
const error='Shield updates unavailable. Retrying…';
const tr=s=>window.NovaHubI18n?.t(s)??s;
function element(tag,cls,text){
 const n=document.createElement(tag);n.className=cls;
 if(text!=null)n.textContent=text;
 return n;
}
function data(tag,cls,text){
 const n=element(tag,cls,text);n.translate=false;n.dir='auto';return n;
}
function valid(r){
 return typeof r?.uid==='string'&&/^[0-9]{1,32}$/.test(r.uid)&&
  (r.key===null||typeof r.key==='string'&&r.key.length>0)&&typeof r.nvsp==='boolean'&&
  Number.isInteger(r.server)&&r.server>0&&r.server<1e6&&typeof r.name==='string'&&
  Number.isSafeInteger(r.seen)&&r.seen>0&&Number.isSafeInteger(r.until)&&r.until<4102444800&&r.until*1e6>r.seen;
}
export function visibleShields(rows,now,profile){
 if(!Number.isFinite(now))return [];
 return rows.filter(r=>{
  if(!valid(r))return false;
  const ms=r.until*1000-now;
  return ms>0&&(profile?r.nvsp&&r.key===profile.key&&r.uid===profile.uid&&ms<=1800000:ms<600000);
 }).sort((a,b)=>a.server-b.server||a.until-b.until||a.uid.localeCompare(b.uid));
}
export function remaining(until,now){
 const s=Math.max(0,Math.ceil((until*1000-now)/1000));
 return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');
}
let pending;
function read(call){
 if(!pending)pending=Promise.resolve().then(()=>call({action:'profile',profileOperation:'scout-shields'}))
  .finally(()=>{pending=null;});
 return pending;
}
function clock(r){
 const time=data('time','sh-clock');time.dir='ltr';
 time.dateTime=new Date(r.until*1000).toISOString();
 time.title=new Date(r.until*1000).toLocaleString()+' · S'+r.server;
 return time;
}
function show(panel,rows,profile,openRecord,failed){
 const times=[];
 panel.hidden=!!profile&&!rows.length;
 panel.replaceChildren();
 if(panel.hidden)return times;
 const header=element('div','sh-header');
 header.append(element(profile?'strong':'h2','',tr(profile?profileTitle:title)));
 panel.append(header);
 if(!rows.length){
  header.append(element('small','',tr(failed?error:empty)));
  return times;
 }
 if(profile){
  const row=rows[0],timer=clock(row);
  header.append(data('bdi','sh-server','S'+row.server),timer);
  times.push(timer);
 }else{
  header.append(element('small','',tr('Under 10 minutes')));
  const groups=element('div','sh-groups');panel.append(groups);
  let server,list;
  for(const row of rows){
   if(row.server!==server){
    server=row.server;
    const section=element('section','sh-group');list=element('ul','');
    section.append(data('h3','sh-server','S'+server),list);groups.append(section);
   }
   const item=element('li',''),timer=clock(row),name=data('bdi','',row.name);
   if(row.key){
    const button=element('button','sh-link');
    button.type='button';button.append(name);button.title='UID '+row.uid;
    button.onclick=()=>openRecord({key:row.key,name:row.name});
    item.append(button);
   }else item.append(name);
   item.append(timer);list.append(item);times.push(timer);
  }
 }
 panel.append(element('small','sh-note',tr(note)));
 return times;
}
export function watchShields(panel,call,{profile,openRecord}={}){
 panel.hidden=true;
 let snapshot=null,at=0,updated=0,version=0,loading=false,stopped=false,drawn=null,timers=[];
 function clear(){
  snapshot=null;drawn=null;timers=[];panel.hidden=true;panel.replaceChildren();
 }
 function stop(){
  stopped=true;version++;clearInterval(tick);clear();
  document.removeEventListener('visibilitychange',resume);
  window.removeEventListener('pagehide',pause);window.removeEventListener('pageshow',resume);
 }
 function visible(){
  const dialog=panel.closest('dialog');
  return !document.hidden&&(!dialog||dialog.open)&&!panel.closest('[hidden]:not(.sh-watch)');
 }
 function draw(){
  if(!snapshot)return;
  const now=snapshot.nowMs+performance.now()-at;
  const rows=visibleShields(snapshot.rows,now,profile);
  const signature=JSON.stringify([snapshot.failed,rows,document.documentElement.lang]);
  if(signature!==drawn){timers=show(panel,rows,profile,openRecord,snapshot.failed);drawn=signature;}
  timers.forEach((time,i)=>{
   time.textContent=remaining(rows[i].until,now);
   time.classList.toggle('sh-urgent',rows[i].until*1000-now<=120000);
  });
 }
 async function refresh(){
  if(loading||stopped)return;
  loading=true;
  const seq=++version,start=performance.now();
  try{
   const answer=await read(call);
   if(seq!==version||!visible())return;
   if(answer?.allowed===false){stop();return;}
   if(answer?.allowed!==true||!Number.isSafeInteger(answer.nowMs)||!Array.isArray(answer.rows)
      ||!answer.rows.every(valid))throw Error('Invalid observations');
   at=performance.now();
   snapshot={nowMs:answer.nowMs+(at-start)/2,rows:answer.rows};
  }catch{
   if(seq===version){at=performance.now();snapshot={failed:true,rows:[],nowMs:0};}
  }finally{
   if(seq===version){updated=performance.now();loading=false;draw();}
  }
 }
 function pause(){version++;loading=false;clear();}
 function resume(){
  if(stopped)return;
  if(!panel.isConnected||panel.closest('dialog:not([open])')){stop();return;}
  if(!visible()){pause();return;}
  draw();
  if(!snapshot||performance.now()-updated>=15000)refresh();
 }
 const tick=setInterval(resume,1000);
 document.addEventListener('visibilitychange',resume);
 window.addEventListener('pagehide',pause);window.addEventListener('pageshow',resume);
 queueMicrotask(resume);
 return stop;
}

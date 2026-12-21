import {allianceTag} from './alliance-names.mjs?v=1';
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
const groupIndex=row=>row.nvsp?0:row.server===1616?1:2;
function alliance(row){
 if(row.nvsp)return 'NvSP';
 const tag=typeof row.alliance==='string'?allianceTag(row.alliance.trim()):'';
 return !tag||/^unknown$/i.test(tag)?'Unknown':tag;
}
export function visibleShields(rows,now,profile){
 if(!Number.isFinite(now))return [];
 return rows.filter(r=>{
  if(!valid(r))return false;
  const ms=r.until*1000-now;
  return ms>0&&(profile?r.nvsp&&r.key===profile.key&&r.uid===profile.uid&&ms<=1800000:ms<600000);
 }).sort((a,b)=>groupIndex(a)-groupIndex(b)||a.until-b.until||a.server-b.server||a.uid.localeCompare(b.uid));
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
 const time=data('time','sh-clock');time.dataset.until=r.until;time.dir='ltr';
 time.dateTime=new Date(r.until*1000).toISOString();
 time.title=new Date(r.until*1000).toLocaleString()+' · S'+r.server;
 return time;
}
function playerItem(row,openRecord,timers){
 const item=element('li',''),timer=clock(row),name=data('bdi','',row.name);
 const player=element('div','sh-player');
 if(row.key){
  const button=element('button','sh-link');
  button.type='button';button.append(name);button.title='UID '+row.uid;
  button.onclick=()=>openRecord({key:row.key,name:row.name});
  player.append(button);
 }else player.append(name);
 const tag=alliance(row);
 if(!row.nvsp)player.append(data('small','sh-tag',tag==='Unknown'?tr(tag):tag));
 if(row.server!==1616)player.append(data('small','sh-server','S'+row.server));
 item.append(player,timer);timers.push(timer);
 return item;
}

// Keep the actual controls mounted during countdown ticks, typing and polling.
function overview(panel,openRecord,filters,redraw){
 const header=element('div','sh-header'),hint=element('small','');
 const search=element('input','sh-search');
 search.type='search';search.autocomplete='off';search.value=filters.search;
 search.placeholder=tr('Name, UID, alliance or server');
 search.setAttribute('aria-label',search.placeholder);
 search.oninput=()=>{filters.search=search.value;redraw();};
 header.append(element('h2','',tr(title)),hint,search);
 const groups=element('div','sh-groups'),footer=element('small','sh-note',tr(note));
 panel.replaceChildren(header,groups,footer);
 const sections=['NvSP','S1616',tr('Other servers')].map((label,i)=>{
  const section=element('section','sh-group'),top=element('div','sh-top');
  const count=data('span','sh-count'),list=element('ul',''),message=element('small','sh-empty');
  top.append(data('h3','',label),count);
  const select=i?element('select','sh-alliance'):null;
  if(select){
   select.setAttribute('aria-label',tr('Alliance')+' · '+label);
   select.onchange=()=>{filters[i]=select.selectedOptions[0].dataset.tag||'';redraw();};
   top.append(select);
  }
  section.append(top,list,message);groups.append(section);
  return {select,count,list,message};
 });
 return (rows,failed)=>{
  const timers=[],terms=filters.search.trim().toLowerCase().split(/\s+/);
  hint.textContent=tr(failed?error:rows.length?'Under 10 minutes':empty);
  groups.hidden=footer.hidden=!rows.length;
  search.hidden=!rows.length&&!filters.search&&document.activeElement!==search;
  if(!rows.length){
   for(const {list} of sections)list.replaceChildren();
   return timers;
  }
  for(const [i,{select,count,list,message}] of sections.entries()){
   const all=rows.filter(r=>groupIndex(r)===i),selected=filters[i]||'';
   if(select){
    const tags=new Map();
    for(const r of all){const tag=alliance(r);tags.set(tag.toLowerCase(),tag);}
    if(selected&&!tags.has(selected.toLowerCase()))tags.set(selected.toLowerCase(),selected);
    const choices=[...tags.values()].sort((a,b)=>a.localeCompare(b,undefined,{sensitivity:'base'}));
    if(select.dataset.choices!==JSON.stringify(choices)){
     select.dataset.choices=JSON.stringify(choices);
     select.replaceChildren(...['',...choices].map(tag=>{
      const opt=data('option','',tag==='Unknown'?tr(tag):tag||tr('All alliances'));
      opt.dataset.tag=tag;opt.value=tag.toLowerCase();return opt;
     }));
    }
    select.value=selected.toLowerCase();
    select.disabled=!choices.length;
   }
   const shown=all.filter(r=>{
    const tag=alliance(r).toLowerCase();
    if(selected&&tag!==selected.toLowerCase())return false;
    const text=[r.name,r.uid,tag,'S'+r.server].join(' ').toLowerCase();
    return terms.every(term=>text.includes(term));
   });
   count.textContent=String(shown.length);
   message.hidden=!!shown.length;
   message.textContent=tr(all.length?'No matches':'None');
   list.replaceChildren(...shown.map(r=>playerItem(r,openRecord,timers)));
  }
  return timers;
 };
}
function showProfile(panel,row){
 panel.hidden=!row;
 panel.replaceChildren();
 if(!row)return [];
 const header=element('div','sh-header'),timer=clock(row);
 header.append(element('strong','',tr(profileTitle)),data('bdi','sh-server','S'+row.server),timer);
 panel.append(header,element('small','sh-note',tr(note)));
 return [timer];
}
export function watchShields(panel,call,{profile,openRecord,filters={search:''}}={}){
 panel.hidden=true;
 let snapshot=null,at=0,updated=0,version=0,loading=false,stopped=false,drawn=null,timers=[];
 let update;
 function clear(){
  update=null;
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
  if(signature!==drawn){
   if(profile)timers=showProfile(panel,rows[0]);
   else{
    panel.hidden=false;
    update??=overview(panel,openRecord,filters,()=>{drawn=null;draw();});
    timers=update(rows,snapshot.failed);
   }
   drawn=signature;
  }
  for(const time of timers){
   const until=Number(time.dataset.until);
   time.textContent=remaining(until,now);
   time.classList.toggle('sh-urgent',until*1000-now<=120000);
  }
 }
 async function refresh(){
  if(loading||stopped)return;
  // Reserve the overview row until permissions and live observations arrive.
  // Profile warnings remain hidden unless a matching expiry is confirmed.
  if(!profile&&!snapshot){
   panel.hidden=false;
   panel.replaceChildren(element('div','sh-header'));
   panel.firstChild.append(element('h2','',tr(title)),element('small','',tr('Loading…')));
  }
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

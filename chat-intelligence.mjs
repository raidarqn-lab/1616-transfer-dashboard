import {renderChatIntelligence,unmountChatIntelligence} from './chat-intelligence-view.mjs?v=1';
import {recoverRead} from './hub-read-queue.mjs?v=1';

import {instant} from './chat-deadline.mjs?v=1';

const defaults={server:'',alliance:'',query:'',status:'active'};
const statuses=['active','expired','unknown','clear'];
export function valid(data,{offset,status,server,alliance}){
 const now=instant(data.asOf);
 if(!Number.isFinite(now)||data.offset!==offset||data.limit!==40||
    !Array.isArray(data.rows)||![...statuses,'history'].every(k=>Number.isSafeInteger(data.counts?.[k])&&data.counts[k]>=0))return false;
 const total=status==='all'?statuses.reduce((sum,k)=>sum+data.counts[k],0):data.counts[status];
 if(data.total!==total||data.rows.length!==Math.max(0,Math.min(40,total-offset)))return false;
 const seen=new Set();
 return data.rows.every(r=>{
  if(!r?.key||seen.has(r.key)||!r.name||!Array.isArray(r.history)||r.history.length>30||
    (server&&String(r.server)!==server)||(alliance&&r.alliance?.toLowerCase()!==alliance.toLowerCase()))return false;
  seen.add(r.key);
  if(status!=='all'&&status!==r.status&&!(status==='history'&&r.history.length))return false;
  const observed=instant(r.observedAt),end=instant(r.endsAt);
  const expected=r.observedAt==null?'unknown':r.endsAt==null?'clear':end>now?'active':'expired';
  if(r.status!==expected||(r.observedAt!=null&&!(observed<=now))||
    (r.endsAt!=null&&(!Number.isFinite(end)||r.observedAt==null)))return false;
  return r.history.every(h=>h&&instant(h.firstSeenAt)<=instant(h.lastSeenAt)&&instant(h.lastSeenAt)<=now&&
   Number.isFinite(instant(h.endsAt))&&[h.clearedAt,h.revisedAt].every(t=>t==null||instant(t)<=now));
 });
}

export function createReport(root,{call,schedule,currentSession,profile}){
 let active=false,timer,request,loaded,expiry,scroll=0,expanded=new Set();
 const state={filters:{...defaults},page:1,data:null};
 const actions={
  t:key=>window.NovaHubI18n?.t(key)||key,
  filter(field,value){
   if(!Object.hasOwn(defaults,field)||state.filters[field]===value)return;
   state.filters={...state.filters,[field]:value};
   state.page=1;
   refresh(field==='status'?0:350);
  },
  reset(){state.filters={...defaults};state.page=1;refresh();},
  retry(){refresh();},
  page(page){state.page=page;refresh();},
  profile(key){
   if(!active||!currentSession())return deny();
   const row=state.data?.rows.find(item=>item.key===key);
   if(row)profile({key,name:row.name,server:row.server,alliance:row.alliance});
  }
 };
 function draw(){
  if(!active)return;
  state.locale=window.NovaHubI18n?.language||document.documentElement.lang||'en';
  renderChatIntelligence(root,state,actions);
 }
 function cancel(){
  clearTimeout(timer);clearTimeout(expiry);request?.abort();
 }
 function deny(){
  cancel();expanded.clear();loaded=null;scroll=0;
  Object.assign(state,{data:null,filters:{...defaults},page:1,denied:true,loading:false,error:false});
  draw();
 }
 function refresh(delay=0){
  clearTimeout(timer);request?.abort();
  if(!active||!currentSession())return deny();
  const {server,alliance,status,query}=state.filters;
  const params={action:'profile',profileOperation:'chat-intelligence',server:server.trim().replace(/^#/,''),
   alliance:alliance.trim(),search:query.trim(),status,offset:(state.page-1)*40};
  const scope=JSON.stringify(params);
  request=new AbortController();
  const {signal}=request;
  Object.assign(state,{loading:true,error:false,denied:false});
  if(loaded!==scope){clearTimeout(expiry);expanded.clear();state.data=null;}
  draw();
  async function load(){
   if(signal.aborted||document.hidden)return;
   if(!currentSession())return deny();
   try{
    const data=await recoverRead(()=>schedule(()=>call(params),{signal}),{signal});
    if(signal.aborted)return;
    if(!currentSession()||data?.allowed===false)return deny();
    if(data?.allowed!==true||!valid(data,params))throw Error('Invalid report');
    if(params.offset&&params.offset>=data.total){state.page=1;return refresh();}
    clearTimeout(expiry);loaded=scope;state.data=data;
    // Use server time for expiry even when the viewer's clock differs.
    const next=Math.min(...data.rows.filter(r=>r.status==='active').map(r=>Date.parse(r.endsAt)-Date.parse(data.asOf)).filter(ms=>ms>0));
    if(next<2147483000)expiry=setTimeout(()=>{
     state.data=null;loaded=null;
     refresh();
    },next+250);
   }catch(error){
    if(signal.aborted)return;
    if(!currentSession()||[401,403].includes(error.status))return deny();
    state.error=true;
   }
   state.loading=false;draw();
   if(state.data&&expanded.size){
    for(const item of root.querySelectorAll('[data-ci-history]'))item.open=expanded.has(item.dataset.ciHistory);
    expanded.clear();
   }
   if(scroll){window.scrollTo(0,scroll);scroll=0;}
  }
  if(delay)timer=setTimeout(load,delay);else void load();
 }
 function resume(){
  if(!currentSession())return deny();
  if(!document.hidden&&!state.denied)refresh();
 }
 function sessionCheck(){if(!currentSession())deny();}
 window.addEventListener('nova-language-change',draw);
 window.addEventListener('storage',sessionCheck);
 window.addEventListener('pagehide',()=>{cancel();state.data=null;unmountChatIntelligence(root);});
 window.addEventListener('pageshow',event=>{if(event.persisted&&active)resume();});
 document.addEventListener('visibilitychange',()=>{if(active)resume();});
 return {
  open(){active=true;refresh();},
  close(){
   expanded=new Set([...root.querySelectorAll('details[open]')].map(item=>item.dataset.ciHistory));
   scroll=window.scrollY;active=false;cancel();state.data=null;unmountChatIntelligence(root);}
 };
}

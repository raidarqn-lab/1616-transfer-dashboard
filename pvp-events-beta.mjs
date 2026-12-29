// Only the portal can make authenticated calls. Pass the embedded client a single-purpose port.
export const plannerPath='./vendor/nvsp/index.html?v=1.2.34';
export function plannerRoute(hash){
 const id=/^#pvp\/view\/([a-zA-Z0-9_-]{1,100})$/.exec(hash)?.[1];
 return id?'#/view/'+id:'#/board';
}
export function profileRoute({player,event,tab}={}){
 if(['board','members','stats'].includes(tab))return '#/'+tab;
 const id=player||event;
 return typeof id==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(id)?(player?'#/player/':'#/board/')+id:null;
}
export function plannerIdentity(access,language){
 const editor=access.events===true;
 return {display_name:access.displayName||'NvSP',id:'portal',
  role:editor?(access.role==='master'?'admin':'editor'):'viewer',language:language==='pt'?'pt-BR':language};
}
// Upload inbox (tools send results to nova_evidence_private.data_inbox; the planner reviews them).
// Only known operations and fields pass; the backend checks rights again (pvp_inbox).
// Public upload address for tools (the planner itself never talks to a database). The key is the portal's publishable key.
export const UPLOAD_ENDPOINT={url:'https://dycbjythqwumyzseskfh.supabase.co/rest/v1/rpc/data_inbox_upload',apikey:'sb_publishable_DPRrMoxgV0zEFoH9SKNZFQ_jde16Nzk'};
const INBOX_READ=['inbox','keys'],INBOX_WRITE=['inbox-mark','key-create','key-revoke'];
export function inboxRequest(request,identity){
 const op=request.operation,args=request.args&&typeof request.args==='object'?request.args:{};
 const write=INBOX_WRITE.includes(op);
 if(!write&&!INBOX_READ.includes(op))throw Error('Unknown operation');
 if(write&&identity.role==='viewer')throw Error('Access denied');
 const out={action:write?'hub-content-save':'hub-content-list',kind:'nvsp-inbox',operation:op};
 if(typeof args.id==='string')out.id=args.id;
 if(op==='inbox-mark'){out.state=args.state;if(args.target&&typeof args.target==='object')out.target={eventId:String(args.target.eventId??''),team:String(args.target.team??'')};}
 if(op==='key-create'){out.label=String(args.label??'').slice(0,60);out.days=Number(args.days)||90;}
 return out;
}
export function plannerRequest(request,identity){
 const {type,revision,patch}=request;
 if(type==='inbox')return inboxRequest(request,identity);
 if(type==='load')return {action:'hub-content-list',kind:'nvsp-draft',revision,rosterRevision:request.rosterRevision};
 if(type!=='save'||identity.role==='viewer'||!Number.isSafeInteger(revision)||!patch)throw Error('Access denied');
 return {action:'hub-content-save',kind:'nvsp-draft',revision,patch};
}
// Player photos for the planner. It has no network access of its own, so the hub reads the private copy
// (same service and access check as the member lists) and hands over the image bytes only, never a link.
const photoTypes=['image/png','image/jpeg','image/webp'],photoBytes=2*1024*1024;
async function savedPhotos(key){
 const [{user},gallery]=await Promise.all([import('./live-session-state.js?v=remember-1'),import('./player-photos.mjs?v=1')]);
 return user?gallery.loadPhotos(user,key,new AbortController().signal):[];
}
export async function plannerPhoto(uid,{call,photos=savedPhotos,fetcher=fetch}){
 if(typeof uid!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(uid))throw Error('Unknown player');
 const member=await call({action:'hub-content-list',kind:'nvsp-draft',operation:'member',uid});
 if(!member?.key)return null;
 const copy=(await photos(member.key)).find(row=>row.current===true&&row.slot===1)?.copy;
 if(!copy)return null;
 const response=await fetcher(copy,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(20000)});
 if(!response.ok)throw Error('Photo unavailable');
 const image=await response.blob();
 return photoTypes.includes(image.type)&&image.size<=photoBytes?image:null;
}
export function setupPvpEvents({call,access,openArea,openPlayer,preparePlayer,onTabChange,onStormChange}){
 const section=document.createElement('section');
 section.className='hub-section pvp-workspace';section.dataset.section='pvp';section.hidden=true;
 const frame=document.createElement('iframe');
 frame.title='PvP Events';frame.allow='clipboard-read; clipboard-write; fullscreen';
 frame.referrerPolicy='no-referrer';
 const language=()=>document.documentElement.lang||'en';
 const profile=()=>plannerIdentity(access,language());
 let port,pending;
 function navigate(){
  if(!port||!pending)return;
  frame.contentWindow.location.hash=pending;pending=null;
 }
 window.addEventListener('nova-pvp-target',({detail})=>{pending=profileRoute(detail);navigate();});
 // Match the open lineup using only the id and mode already loaded for the planner.
 const stormModes=new Map();
 let lastStorm;
 function syncStorm(){
  const id=/^#\/(?:board|view|map)\/([^/?]+)/.exec(frame.contentWindow.location.hash)?.[1];
  const mode=stormModes.get(id);
  const current=mode&&id+':'+mode;
  if(current!==lastStorm)onStormChange?.(mode,id);
  lastStorm=current;
 }
 function syncTab(){
  syncStorm();
  const page=frame.contentWindow.location.hash.split('/')[1];
  onTabChange?.(page==='player'?'members':['view','map'].includes(page)?'board':page);
 }
 function sendVisibility(){port?.postMessage({type:'visible',value:!section.hidden&&!document.hidden});}
 let opening=0;
 window.addEventListener('nova-roster-imported',()=>port?.postMessage({type:'refresh'}));
 window.addEventListener('message',async event=>{
  if(event.origin!==location.origin||event.source!==frame.contentWindow)return;
  if(!section.hidden&&event.data==='nvsp:roster'){openArea('roster');return;}
  if(!section.hidden&&event.data?.type==='nvsp:member'){
   const uid=event.data.uid,route=profileRoute({player:uid});
   if(!route)return;
   const seq=++opening;
   try{
    preparePlayer?.();
    const member=await call({action:'hub-content-list',kind:'nvsp-draft',operation:'member',uid});
    if(section.hidden||seq!==opening)return;
    if(member?.key){await openPlayer(member);return;}
   }catch{if(section.hidden||seq!==opening)return;}
   pending=route;navigate();return;
  }
  if(event.data!=='nvsp:ready')return;
  port?.close();
  const {port1,port2}=new MessageChannel();port=port1;
  port1.onmessage=async({data})=>{
   try{
    if(data.type==='photo'){port1.postMessage({id:data.id,result:{photo:await plannerPhoto(data.uid,{call})}});return;}
    const result=await call(plannerRequest(data,profile()));
    if(!result||result.error||(data.type!=='inbox'&&!Number.isSafeInteger(result.revision)))throw Error('Planner unavailable');
    if(data.type==='inbox'&&data.operation==='key-create'&&result.key)result.endpoint=UPLOAD_ENDPOINT;
    if(data.type!=='inbox'&&result.events){
     stormModes.clear();
     for(const [id,event] of Object.entries(result.events)){
      if(['canyon','desert'].includes(event?.mode))stormModes.set(id,event.mode);
     }
     syncStorm();
    }
    port1.postMessage({id:data.id,result});
    if(data.type==='save'&&data.patch.nicknameBase&&!result.conflict)
     window.dispatchEvent(new Event('nova-roster-imported'));
   }catch{port1.postMessage({id:data.id,error:true});}
  };
  frame.contentWindow.postMessage({type:'nvsp:portal',profile:profile()},location.origin,[port2]);
  frame.contentWindow.addEventListener('hashchange',syncTab);
  sendVisibility();navigate();syncTab();
 });
 new MutationObserver(sendVisibility).observe(section,{attributes:true,attributeFilter:['hidden']});
 document.addEventListener('visibilitychange',sendVisibility);
 window.addEventListener('nova-language-change',()=>port?.postMessage({type:'language',value:profile().language}));
 frame.src=plannerPath+plannerRoute(location.hash);
 section.append(frame);document.querySelector('main>footer').before(section);
}

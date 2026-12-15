// Only the portal can make authenticated calls. Pass the embedded client a single-purpose port.
export const plannerPath='./vendor/nvsp/index.html?v=1.2.22-24h';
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
export function plannerRequest(request,identity){
 const {type,revision,patch}=request;
 if(type==='load')return {action:'hub-content-list',kind:'nvsp-draft',revision,rosterRevision:request.rosterRevision};
 if(type!=='save'||identity.role==='viewer'||!Number.isSafeInteger(revision)||!patch)throw Error('Access denied');
 return {action:'hub-content-save',kind:'nvsp-draft',revision,patch};
}
export function setupPvpEvents({call,access,openArea,openPlayer,preparePlayer,onTabChange}){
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
 function syncTab(){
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
    const result=await call(plannerRequest(data,profile()));
    if(!Number.isSafeInteger(result?.revision)||result.error)throw Error('Planner unavailable');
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

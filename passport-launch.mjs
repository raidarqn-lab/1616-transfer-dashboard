// The opener owns the staff session. The child receives only member projections.
const origin='https://nova.join1616.com';
const reads=new Set(['open','check','member-intake-get','member-win-win-get','member-eligibility-list',
 'member-content','member-trains','member-leaderboards','member-absence-list']);
export function launchPassport({playerKey,call,active,manage,onSaved}){
 if(!active()||!playerKey)return null;
 const nonce=crypto.randomUUID();
 const child=window.open(origin+'/intake.html?master='+nonce,'_blank');
 if(!child)return null;
 const expiry=Date.now()+900000;
 let ended=false,opened=false,saving=false;
 const valid=()=>!ended&&!child.closed&&active()&&Date.now()<expiry;
 function stop(){
  if(ended)return;
  ended=true;
  clearInterval(timer);
  window.removeEventListener('message',receive);
  if(!child.closed)child.postMessage({type:'nova-master-ended',nonce},origin);
 }
 const timer=setInterval(()=>{if(!valid())stop()},1000);
 async function receive(event){
  const msg=event.data;
  if(event.source!==child||event.origin!==origin||msg?.type!=='nova-master-request'||msg.nonce!==nonce)return;
  if(!valid())return stop();
  const {action,id,body}=msg;
  function reply(status,data={}){
   if(!valid())return stop();
   child.postMessage({type:'nova-master-response',nonce,id,status,data},origin);
  }
  if(action==='exit'){reply(200);stop();window.focus();return}
  if(!opened&&action!=='open')return reply(403);
  const write=action==='member-intake-save';
  const management=action==='manage-eligibility';
  if(!reads.has(action)&&!write&&!management)return reply(403);
  if(write&&saving)return reply(409);
  if(write)saving=true;
  try{
   const request=management?'check':action;
   const params=action==='member-leaderboards'?{view:body?.view}:
    action==='member-trains'?{portraitWeek:body?.portraitWeek}:
    action==='member-content'&&body?.kind==='nvsp-announcements'?
     {kind:body.kind,pinned:body.pinned===true,label:body.label,before:body.before}:{};
   const result=await call(write?
    {action:'save-review',operation:'member-preview-save',playerKey,revision:body?.revision,data:body?.data}:
    {action:'player-search',operation:'master-passport-read',playerKey,request,params});
   if(!valid())return stop();
   if(!result||result.allowed===false||result.error==='access_denied'){reply(403);stop();return}
   if(result.error)return reply(result.error==='record_changed'?409:400,{error:result.error});
   if(request==='open'||request==='check'){
    if(result.allowed!==true||!result.playerRef){reply(403);stop();return}
    opened=true;
    if(management){manage();window.focus();return reply(200,{ok:true})}
    return reply(200,{playerName:result.playerName,playerRef:result.playerRef,expiresAt:new Date(expiry).toISOString()});
   }
   if(write){
    if(result.ok!==true||result.playerKey!==playerKey||!result.current)return reply(409);
    reply(200,{current:result.current,ok:true});
    onSaved(result.current);
    return;
   }
   reply(200,result);
  }catch(error){
   if([401,403].includes(error.status)){reply(403);stop()}
   else reply(503);
  }finally{if(write)saving=false}
 }
 window.addEventListener('message',receive);
 return stop;
}

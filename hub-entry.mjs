import {user} from './live-session-state.js?v=remember-1';
import {getManualSession} from './manual-session.js?v=remember-1';
import {bountyConnection as config} from './nova-bounty-config.js';
import {recoverRead} from './hub-read-queue.mjs?v=1';

const session=getManualSession();
export function currentSession(){
 if(!session)return !!user;
 const active=getManualSession();
 return !!active&&(session.deviceId?active.deviceId===session.deviceId&&active.user.id===session.user.id:active.token===session.token);
}

export async function hubCall(body){
 if(!user)throw Error('Sign in to the Portal first.');
 const endpoint=(body.action?.startsWith('hub-login-')||body.action==='hub-squad-history'||body.action?.startsWith('hub-win-win-'))?config.endpoint.replace('/nova-bounty','/nova-auth'):config.endpoint;
 const token=await user.getIdToken();
 const payload=JSON.stringify(body);
 let response,data;
 try{
  response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json',apikey:config.anonKey,'X-Portal-Token':token},body:payload,signal:AbortSignal.timeout(30000)});
  data=await response.json();
 }catch(error){
  // Gateways sometimes return a text or HTML failure instead of JSON.
  if(!response||response.ok){
   if(error.name==='TimeoutError'||error.name==='TypeError')error.transient=true;
   throw error;
  }
 }
 if(!response.ok){
  const error=Error(data?.error||'Unable to complete the Alliance Hub request.');
  error.status=response.status;
  error.transient=[408,500,502,503,504].includes(response.status);
  error.confirmed=response.status>=400&&response.status<500&&typeof data?.error==='string';
  throw error;
 }
 return data;
}

// Start one fresh check while the interface downloads. Only retry an
// interrupted read. Denials and malformed successes are final.
export const initialAccess=recoverRead(()=>hubCall({action:'hub-access'})).then(data=>{
 if(!currentSession()||!data?.role||data.allowed===false||data.error)throw Error('Access denied');
 return data;
});
initialAccess.catch(()=>{});

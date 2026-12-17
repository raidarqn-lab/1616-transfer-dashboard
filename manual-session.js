import {bountyConnection as config} from './nova-bounty-config.js';
const storageKey='nova-portal-password-session-v1';
const deviceMarker='nova-portal-device-v1';
const deviceId=()=>{try{return localStorage.getItem(deviceMarker)}catch{return null}};
const valid=s=>/^[a-f0-9]{64}$/.test(s?.token||'')&&Date.parse(s.expiresAt)>Date.now()&&
 (s.user?.leaderEmail||['applicant_messenger','leadership_report'].includes(s.user?.role));
function readSession(){try{return JSON.parse(sessionStorage.getItem(storageKey)||'null')}catch{return null}}
export function getManualSession(){
 const s=readSession();
 if(!valid(s)||s.deviceId&&s.deviceId!==deviceId())return null;
 return s;
}
export function clearManualSession(){try{sessionStorage.removeItem(storageKey);}catch{}}
const deviceTools=()=>import('./portal-device.mjs?v=1');
async function forget(id){
 if(!id)return;
 try{if(deviceId()===id)localStorage.removeItem(deviceMarker)}catch{}
 await deviceTools().then(m=>m.keyStore('delete',id)).catch(()=>{});
}
let pending;
async function resume(id){
 try{
  const tools=await deviceTools();
  const s=await tools.resume(id,manualAuth,forget);
  if(!valid(s)||s.deviceId!==id||!s.user?.leaderEmail||deviceId()!==id)return null;
  sessionStorage.setItem(storageKey,JSON.stringify(s));
  return s;
 }catch(error){
  if(error.status===401)await forget(id);
  return null;
 }
}
export async function restoreManualSession(){
 const current=getManualSession();
 if(current){
  if(current.deviceId){
   try{
    const {user}=await manualAuth('session',{},current.token);
    if(user?.leaderEmail&&user.id===current.user.id&&current.deviceId===deviceId())return {...current,user};
   }catch(error){if(error.status!==401)return current}
   clearManualSession();
  }else return current;
 }
 const id=deviceId();
 if(!id)return null;
 if(!pending)pending=resume(id).finally(()=>{pending=null});
 return pending;
}
if(typeof window!=='undefined'){
 const check=()=>{
  const session=readSession();
  if(session?.deviceId&&session.deviceId!==deviceId()){clearManualSession();location.reload()}
 };
 window.addEventListener('storage',e=>{if(e.key===deviceMarker||!e.key)check()});
 window.addEventListener('pageshow',e=>{if(e.persisted)check()});
}
export async function manualAuth(action,body={},token=''){
 const response=await fetch(config.endpoint.replace('/nova-bounty','/nova-auth'),{method:'POST',headers:{'Content-Type':'application/json',apikey:config.anonKey,...(token?{'X-Nova-Session':'Bearer '+token}:{})},body:JSON.stringify({action,...body}),signal:AbortSignal.timeout(25000)});
 const result=await response.json();if(!response.ok)throw Object.assign(Error(result.error||'Sign-in could not be completed.'),{status:response.status});return result;
}
export async function loginManual(username,password,remember=false){
 let keys,deviceKey;
 if(remember){
  try{
   keys=await (await deviceTools()).generate();
   deviceKey=keys.publicKey;
  }catch{/* A browser without WebCrypto can still sign in to this tab. */}
 }
 const result=await manualAuth('login',{username,password,deviceKey});
 if(!result.user?.leaderEmail&&!['applicant_messenger','leadership_report'].includes(result.user?.role)){
  await manualAuth('logout',{},result.token).catch(()=>{});throw Error('This is a member login. Sign in at nova.join1616.com/login.html.');
 }
 if(!valid(result))throw Error('Sign-in could not be verified.');
 await forget(deviceId());
 if(keys&&result.deviceId){
  try{
   await (await deviceTools()).keyStore('put',result.deviceId,{privateKey:keys.privateKey,publicKey:deviceKey,expiresAt:result.deviceExpiresAt});
   localStorage.setItem(deviceMarker,result.deviceId);
  }catch{
   await forget(result.deviceId);
   delete result.deviceId;delete result.deviceExpiresAt;
  }
 }
 sessionStorage.setItem(storageKey,JSON.stringify(result));
 return result;
}
export async function logoutManual(){
 const s=readSession();clearManualSession();
 await forget(s?.deviceId||deviceId());
 if(s?.token)await manualAuth('logout',{},s.token).catch(()=>{});
}
export function manualUser(session){
 return {uid:session.user.uid||'manual:'+session.user.id,email:session.user.leaderEmail,displayName:session.user.playerName,
  getIdToken:async()=>{
   const current=getManualSession()||(session.deviceId&&session.deviceId===deviceId()?await restoreManualSession():null);
   if(!current||(session.deviceId?current.deviceId!==session.deviceId||current.user.id!==session.user.id:current.token!==session.token))throw Error('Please sign in again.');
   return 'np_'+current.token;
  }};
}

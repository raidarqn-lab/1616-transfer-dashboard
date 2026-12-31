import {createPassportReader} from './coupon-data.mjs?v=1';
const renderPassport=async(...args)=>(await import('./player-passport.mjs?v=zh-1')).renderPassport(...args);
import {user} from './live-session.js?v=shared-1';
import {bountyConnection as config} from './nova-bounty-config.js';
export async function passportCall(body){
 const r=await fetch(config.endpoint.replace('/nova-bounty','/nova-auth'),{method:'POST',headers:{'Content-Type':'application/json',apikey:config.anonKey,'X-Portal-Token':await user.getIdToken()},body:JSON.stringify(body),signal:AbortSignal.timeout(25000)});
 const data=await r.json();if(!r.ok||data.error){const error=Error(data.error||'Unable to load Passport.');error.status=r.status;error.code=data.code;error.confirmed=r.status>=400&&r.status<500&&!!data.code;throw error;}return data;
}
export const fetchPlayerPassport=playerKey=>passportCall({action:'hub-squad-history',playerKey:String(playerKey)});
export const savePlayerPassport=(playerKey,data,revision)=>passportCall({action:'hub-passport-save',playerKey:String(playerKey),data,revision});
export async function loadPlayerSquads(root,playerKey,{read=()=>fetchPlayerPassport(playerKey),updated=()=>{},addAlt=false,gameLanguage=false}={}){
 root.textContent='Loading Passport…';
 try{
  let record=await read();
  const draw=()=>renderPassport(root,record,{edit:async()=>{
   try{const {renderPassportEditor}=await import('./passport-editor.mjs?v=shared-stats-1');if(!root.isConnected)return;
    if(!document.querySelector('link[data-passport-editor]')){const style=document.createElement('link');style.rel='stylesheet';style.href=new URL('./passport-editor.css?v=portal-theme-1',import.meta.url).href;style.dataset.passportEditor='';document.head.append(style);}
    const adding=addAlt;addAlt=false;
    renderPassportEditor(root,record,{accountsOnly:adding,gameLanguage,save:(changes,revision)=>savePlayerPassport(playerKey,changes,revision),cancel:draw,
     reload:()=>loadPlayerSquads(root,playerKey,{read:async()=>{const latest=await fetchPlayerPassport(playerKey);updated(latest);return latest;},updated,gameLanguage}),
     onSaved:async result=>{
      record={...record,current:result.current,preferredLanguage:result.current.preferredLanguage,history:result.unchanged?record.history:[...(record.history||[]),{revision:result.current.revision,savedAt:result.current.updatedAt,data:result.current}]};
      let refreshWarning='';try{record=await fetchPlayerPassport(playerKey);}catch{record={...record,serverHours:[],altMatches:[]};refreshWarning=' Reopen the Passport to refresh availability and account matches.';}
      updated(refreshWarning?null:record);window.dispatchEvent(new CustomEvent('nova-passport-saved',{detail:{playerKey:String(playerKey),record}}));
      if(root.isConnected){await draw();if(adding)root.querySelector('#passport-view-planning')?.click();const status=document.createElement('p');status.setAttribute('role','status');status.textContent='Passport saved.'+refreshWarning;root.prepend(status);}
     }});
   }catch(error){const message=document.createElement('p');message.setAttribute('role','status');message.textContent='Unable to open Passport editor. '+error.message;root.prepend(message);}
  }});
  if(root.isConnected){
   await draw();
   if(addAlt&&root.isConnected)root.querySelector('.passport-edit-button')?.click();
  }
 }catch(e){if(root.isConnected){root.textContent=e.message;const retry=document.createElement('button');retry.type='button';retry.textContent='Retry Passport';retry.onclick=()=>loadPlayerSquads(root,playerKey,{read,updated,addAlt,gameLanguage});root.append(retry);}}
}


let rosterPassportOwner=null,rosterPassportReader=null;
if(typeof window!=='undefined')window.addEventListener('nova-passport-saved',()=>{rosterPassportOwner=null;rosterPassportReader=null;});
export function fetchRosterPassport(playerKey,options){
 const owner=user?.uid||user?.email;if(!owner)return Promise.reject(Error('Sign in to the Alliance Hub.'));
 if(rosterPassportOwner!==owner){rosterPassportOwner=owner;rosterPassportReader=createPassportReader(async key=>{if((user?.uid||user?.email)!==owner)throw Error('Sign-in changed. Refresh the Hub.');const record=await fetchPlayerPassport(key);return {current:record.current||null,prefill:record.prefill||null};});}
 return rosterPassportReader.read(playerKey,options);
}



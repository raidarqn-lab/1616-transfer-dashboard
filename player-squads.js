import {createPassportReader} from './coupon-data.mjs?v=1';
const renderSquadHistory=async(...args)=>(await import('./squad-history.js?v=blocks-1')).renderSquadHistory(...args);
import {user} from './live-session.js?v=shared-1';
import {bountyConnection as config} from './nova-bounty-config.js';
export async function fetchPlayerPassport(playerKey){const r=await fetch(config.endpoint.replace('/nova-bounty','/nova-auth'),{method:'POST',headers:{'Content-Type':'application/json',apikey:config.anonKey,'X-Portal-Token':await user.getIdToken()},body:JSON.stringify({action:'hub-squad-history',playerKey:String(playerKey)}),signal:AbortSignal.timeout(25000)});const data=await r.json();if(!r.ok||data.error)throw Error(data.error||'Unable to load Passport.');return data;}
export async function loadPlayerSquads(root,playerKey){root.textContent='Loading Passport…';try{const data=await fetchPlayerPassport(playerKey);if(root.isConnected)await renderSquadHistory(root,data);}catch(e){if(root.isConnected)root.textContent=e.message;}}


let rosterPassportOwner=null,rosterPassportReader=null;
export function fetchRosterPassport(playerKey,options){
 const owner=user?.uid||user?.email;if(!owner)return Promise.reject(Error('Sign in to the Alliance Hub.'));
 if(rosterPassportOwner!==owner){rosterPassportOwner=owner;rosterPassportReader=createPassportReader(async key=>{if((user?.uid||user?.email)!==owner)throw Error('Sign-in changed. Refresh the Hub.');const record=await fetchPlayerPassport(key);return {current:record.current||null,prefill:record.prefill||null};});}
 return rosterPassportReader.read(playerKey,options);
}


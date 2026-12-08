import {renderSquadHistory} from './squad-history.js?v=preferred-language-1';
import {user} from './live-session.js';
import {bountyConnection as config} from './nova-bounty-config.js';
export async function fetchPlayerPassport(playerKey){const r=await fetch(config.endpoint.replace('/nova-bounty','/nova-auth'),{method:'POST',headers:{'Content-Type':'application/json',apikey:config.anonKey,'X-Portal-Token':await user.getIdToken()},body:JSON.stringify({action:'hub-squad-history',playerKey:String(playerKey)}),signal:AbortSignal.timeout(25000)});const data=await r.json();if(!r.ok||data.error)throw Error(data.error||'Unable to load Passport.');return data;}
export async function loadPlayerSquads(root,playerKey){root.textContent='Loading Passport…';try{const data=await fetchPlayerPassport(playerKey);if(root.isConnected)renderSquadHistory(root,data);}catch(e){if(root.isConnected)root.textContent=e.message;}}

import {user} from './live-session-state.js?v=remember-1';
import {bountyConnection as config} from './nova-bounty-config.js';

export async function hubCall(body){
 if(!user)throw Error('Sign in to the Portal first.');
 const response=await fetch((body.action?.startsWith('hub-login-')||body.action==='hub-squad-history'||body.action?.startsWith('hub-win-win-'))?config.endpoint.replace('/nova-bounty','/nova-auth'):config.endpoint,{method:'POST',headers:{'Content-Type':'application/json',apikey:config.anonKey,'X-Portal-Token':await user.getIdToken()},body:JSON.stringify(body),signal:AbortSignal.timeout(30000)});
 const data=await response.json();if(!response.ok){const error=Error(data.error||'Unable to complete the Alliance Hub request.');error.confirmed=response.status>=400&&response.status<500&&typeof data.error==='string';throw error;}return data;
}

// One fresh check per document. A fast rejection must be handled even if
// the main module is still downloading. Later permission checks use hubCall.
export const initialAccess=hubCall({action:'hub-access'});
initialAccess.catch(()=>{});

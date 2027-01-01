import {generateTemporaryPassword} from './temporary-password.js';
// Project only the incident fields approved by the private eligibility RPC.
function memberIncidentFields(category,evidence,storm,today){
 const validDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().startsWith(v);
 if(['desert','canyon'].includes(category)&&['desert','canyon'].includes(storm?.mode)){
  const assigned=['A','B'].includes(storm.team)&&['start','sub'].includes(storm.role);
  return {storm:{mode:storm.mode,team:assigned?storm.team:null,role:assigned?storm.role:null}};
 }
 if(!['awards','rotation','warning'].includes(category)||!Array.isArray(evidence)||!validDate(today)||
    evidence.length<1||evidence.length>(category==='warning'?1:28))return {};
 const rows=[],seen=new Set();
 for(const item of evidence){
  const {date,week,reason,strategy,score,limit}=item||{};
  if(!validDate(date)||!validDate(week)||date>=today||seen.has(date)||new Date(week).getUTCDay()!==1||
     !Number.isSafeInteger(score)||score<0||!Number.isSafeInteger(limit)||limit<=0)return {};
  const day=(Date.parse(date)-Date.parse(week))/86400000;
  if(day<0||day>6||(rows.length&&(date<=rows.at(-1).date||Date.parse(week)-Date.parse(rows[0].week)>21*86400000)))return {};
  if(reason==='donations-under'){
   if(day!==6||strategy!==null||score>=limit)return {};
  }else if(!['hold','conserve','win'].includes(strategy)||day>5||
    !(reason==='vs-under'&&score<limit||reason==='vs-over'&&score>limit&&day<4&&strategy!=='win'))return {};
  rows.push({date,week,reason,strategy,score,limit});seen.add(date);
 }
 return {evidence:rows};
}
export const AUTH_ORIGINS=['https://portal.join1616.com','https://nova.join1616.com','https://raidarqn-lab.github.io'];
const portalOrigin='https://portal.join1616.com';
const deviceKeyPattern=/^04[0-9a-f]{128}$/;
const hexBytes=hex=>Uint8Array.from(hex.match(/../g),part=>parseInt(part,16));
async function verifyBrowser({deviceId,deviceKey,nonce,signature}){
 if(!deviceKeyPattern.test(deviceKey)||!/^[a-f0-9]{64}$/.test(nonce)||!/^[a-f0-9]{128}$/.test(signature))return false;
 try{
  const key=await crypto.subtle.importKey('raw',hexBytes(deviceKey),{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
  const message=new TextEncoder().encode('nova-portal-device-v1|'+deviceId+'|'+nonce);
  return await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,hexBytes(signature),message);
 }catch{return false}
}
export async function passwordKey(password,salt){
 const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:Uint8Array.from(salt.match(/../g),x=>parseInt(x,16)),iterations:600000},material,256);
 return [...new Uint8Array(bits)].map(x=>x.toString(16).padStart(2,'0')).join('');
}
export function equalKey(a,b){if(typeof a!=='string'||typeof b!=='string'||a.length!==64||b.length!==64)return false;let difference=0;for(let i=0;i<64;i++)difference|=a.charCodeAt(i)^b.charCodeAt(i);return difference===0;}
export function createManualAuthHandler({rpc,verifyGoogle,derive=passwordKey}){
 return async req=>{
  const origin=req.headers.get('origin');const headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin'};
  const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers});
  if(!AUTH_ORIGINS.includes(origin))return reply(403,{error:'This website is not enabled for sign-in.'});
  Object.assign(headers,{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'content-type,apikey,authorization,x-nova-session,x-portal-token','Access-Control-Allow-Methods':'POST,OPTIONS'});
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST'||!req.headers.get('content-type')?.startsWith('application/json'))return reply(400,{error:'Invalid request.'});
  try{
   const reader=req.body?.getReader();if(!reader)return reply(400,{error:'Invalid request.'});let size=0,chunks=[];const imageRequest=new URL(req.url).searchParams.get('upload')==='seat-image';const bodyLimit=imageRequest?1204096:16384;
   while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>bodyLimit){await reader.cancel();return reply(413,{error:'Request too large.'});}chunks.push(value);}
   const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
   const input=JSON.parse(new TextDecoder().decode(bytes));if(!input||typeof input!=='object'||Array.isArray(input))return reply(400,{error:'Invalid request.'});
   const {action}=input;if(imageRequest&&action!=='seat-image-save')return reply(400,{error:'Invalid upload action.'});
   const seatErrors={already_claimed:[409,'Someone else owns this outreach. Refresh the list.'],claim_required:[409,'Claim this applicant before copying the message.'],outreach_changed:[409,'This outreach changed. Refresh the list.'],already_confirmed:[409,'This seat is already confirmed.'],invalid_outreach:[400,'Choose a valid outreach action.'],invalid_image:[400,'Choose a valid screenshot.'],image_missing:[404,'No screenshot is attached.'],image_changed:[409,'Another helper changed this screenshot. Refresh before replacing it.'],access_denied:[403,'Applicant Messenger or Transfer Hub lead access is required.'],invalid_name:[400,'Enter a display name of 1–100 characters.'],invalid_confirmer:[409,'This confirmer is no longer available. Refresh the list.'],invalid_confirmation:[400,'Choose a seat colour and confirmer before saving.'],applicant_unavailable:[409,'This application is no longer available for seat confirmation.'],record_changed:[409,'This applicant changed. Refresh the list before saving.'],capacity_unavailable:[409,'Ask the administrator to set seat capacities in Transfer Hub.'],capacity_full:[409,'No seats of this colour remain. Contact the transfer team.'],unavailable:[503,'Seat confirmations are temporarily unavailable.']};
   const seatReply=result=>{if(!result.error)return reply(200,result);const [status,message]=seatErrors[result.error]||[503,'The save could not be confirmed. Refresh before retrying.'];return reply(status,{error:message,code:result.error});};
   if(['leadership-report-list','seat-confirmations-list','seat-confirmations-save','seat-image-get','seat-image-save','seat-outreach'].includes(action)){
    const args={};const manual=(req.headers.get('x-nova-session')||'').replace(/^Bearer /,'');
    if(manual){if(!/^[a-f0-9]{64}$/.test(manual))return reply(401,{error:'Please sign in again.',code:'access_denied'});args.token=manual;}
    else{const token=req.headers.get('x-portal-token');if(!token)return reply(401,{error:'Please sign in again.',code:'access_denied'});
     if(/^np_[a-f0-9]{64}$/.test(token)){args.staffEmail=(await rpc('session',{token:token.slice(3)})).user?.leaderEmail;}
     else args.staffEmail=(await verifyGoogle(token)).email;
     if(!args.staffEmail)return seatReply({error:'access_denied'});
    }
    if(action==='seat-confirmations-save')Object.assign(args,{playerId:input.playerId,seat:input.seat,confirmerId:input.confirmerId,revision:input.revision,transactionId:input.transactionId});
    if(action==='seat-outreach')Object.assign(args,{playerId:input.playerId,command:input.command,version:input.version,ownerId:input.ownerId});
    if(action==='seat-image-get')args.playerId=input.playerId;
    if(action==='seat-image-save')Object.assign(args,{playerId:input.playerId,image:input.image,imageVersion:input.imageVersion,uploadId:input.uploadId});
    return seatReply(await rpc(action,args));
   }
   const intakeErrors={support_invalid:'Choose an access status or add a contact. Enter player names only.',support_conflict:'This record changed. Reopen the profile before editing.',passport_missing:'This player has not submitted a Passport yet.',access_denied:'Leadership access is required.',invalid_session:'Please sign in again.',not_member:'Member access is available only to current NvSP players on 1616.',invalid_details:'Complete squads 1–3, an optional squad 4, and a whole-number coupon balance.',record_changed:'Your details changed in another window. Reload before saving.',account_changed:'This account changed. Refresh the roster before trying again.',password_unavailable:'Use your leadership account settings or ask the owner to reset your password.',invalid_pair:'Choose a current Engineer with Win Win unlocked and a current War Leader.',invalid_username:'Use 3–32 letters, numbers or underscores.',username_taken:'That username is already in use.',invalid_action:'This action is unavailable.'};
   const intakeReply=result=>result.error?reply(['invalid_session'].includes(result.error)?401:['access_denied','not_member'].includes(result.error)?403:['record_changed','account_changed','support_conflict'].includes(result.error)?409:400,{error:intakeErrors[result.error]||'Unable to complete this request.',code:result.error}):reply(200,result);
   if(['member-intake-get','member-intake-save','member-password-change','member-username-change','member-win-win-get','member-win-win-save','member-support-get','member-support-save','member-eligibility-list','member-eligibility-review','member-absence-list','member-absence-save','member-absence-cancel'].includes(action)){
    const token=(req.headers.get('x-nova-session')||'').replace(/^Bearer /,'');
    if(!/^(lm_)?[a-f0-9]{64}$/.test(token))return reply(401,{error:'Please sign in again.'});
    if(action.startsWith('member-eligibility-')){
     const args={token};
     if(action==='member-eligibility-review'){
      if(typeof input.id!=='string'||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(input.id)
       ||!Number.isSafeInteger(input.version)||input.version<1
       ||(input.message!=null&&(typeof input.message!=='string'||[...input.message].length>500)))
       return reply(400,{error:'Invalid review request.'});
      Object.assign(args,{id:input.id,version:input.version,message:input.message?.trim()||null});
     }
     const result=await rpc(action,args);
     if(result?.error)return intakeReply({error:result.error});
     if(result?.conflict===true)return reply(409,{code:'record_changed',error:intakeErrors.record_changed});
     if(result?.allowed!==true)return reply(403,{error:'Member access unavailable.'});
     if(!Array.isArray(result.entries))return reply(503,{error:'Eligibility unavailable.'});
     // Only the private member projection may cross this boundary.
     const entries=result.entries.map(({id,version,category,reason,award,eligibleOn,position,startsOn,reviewStatus,incidentOn,evidence,storm,reviewRequired})=>
      ({id,version,category,reason:['vs-under','vs-over'].includes(reason)?'vs-strategy':reason,award,eligibleOn,position,startsOn,reviewStatus,
       ...memberIncidentFields(category,evidence,storm,result.today),
       ...(category==='awards'&&reviewRequired===true?{reviewRequired:true}:{}),
       incidentOn:category==='desert'||category==='canyon'?incidentOn:null}));
     return reply(200,{allowed:true,today:result.today,entries});
    }
    if(action==='member-username-change'){
     const username=String(input.username||'').trim().toLowerCase();
     if(!/^[a-z0-9_]{3,32}$/.test(username)||typeof input.currentPassword!=='string'||input.currentPassword.length>128)return intakeReply({error:'invalid_username'});
     const challenge=await rpc('member-password-begin',{token,ip:(req.headers.get('x-forwarded-for')||'unknown').split(',')[0].trim().slice(0,128)});
     if(challenge.error==='try_later')return reply(429,{error:'Too many attempts. Try again in ten minutes.'});
     if(challenge.error)return intakeReply(challenge);
     if(!equalKey(await derive(input.currentPassword,challenge.salt||'0'.repeat(64)),challenge.hash))return reply(401,{error:'The current password is incorrect.'});
     return intakeReply(await rpc(action,{token,accountId:challenge.accountId,version:challenge.version,username}));
    }
    if(action==='member-password-change'){
     if(typeof input.currentPassword!=='string'||input.currentPassword.length>128||typeof input.newPassword!=='string'||input.newPassword.length<10||input.newPassword.length>128)return reply(400,{error:'Use a new password of 10–128 characters and enter your current password.'});
     if(input.currentPassword===input.newPassword)return reply(400,{error:'Choose a different new password.'});
     const challenge=await rpc('member-password-begin',{token,ip:(req.headers.get('x-forwarded-for')||'unknown').split(',')[0].trim().slice(0,128)});
     if(challenge.error==='try_later')return reply(429,{error:'Too many attempts. Try again in ten minutes.'});
     if(challenge.error)return intakeReply(challenge);
     if(!equalKey(await derive(input.currentPassword,challenge.salt||'0'.repeat(64)),challenge.hash))return reply(401,{error:'The current password is incorrect.'});
     const salt=[...crypto.getRandomValues(new Uint8Array(32))].map(x=>x.toString(16).padStart(2,'0')).join('');
     return intakeReply(await rpc(action,{token,accountId:challenge.accountId,version:challenge.version,salt,hash:await derive(input.newPassword,salt)}));
    }
    if(action==='member-win-win-save')return intakeReply(await rpc(action,{token,partnerKey:input.partnerKey,revision:input.revision}));
    if(action.startsWith('member-support-'))return intakeReply(await rpc(action,{token,revision:input.revision,access:input.access,players:input.players,contacts:input.contacts}));
    if(action.startsWith('member-absence-'))return intakeReply(await rpc(action,{token,id:input.id,revision:input.revision,start:input.start,end:input.end,reason:input.reason,notes:input.notes}));
    return intakeReply(await rpc(action,{token,...(action==='member-intake-save'?{data:input.data,revision:input.revision}:{})}));
   }
   if(['hub-support-get','hub-support-save','hub-login-roster','hub-login-invite','hub-login-linked-reset','hub-squad-history','hub-passport-save','hub-win-win-list','hub-win-win-save'].includes(action)){
    const token=req.headers.get('x-portal-token');if(!token)return reply(401,{error:'Sign in to the Alliance Hub.'});
    const staffEmail=/^np_[a-f0-9]{64}$/.test(token)?(await rpc('session',{token:token.slice(3)})).user?.leaderEmail:(await verifyGoogle(token)).email;
    if(!staffEmail)return reply(403,{error:'Leadership access is required.'});
    if(action.startsWith('hub-support-'))return intakeReply(await rpc(action,{staffEmail,playerKey:input.playerKey,revision:input.revision,access:input.access,players:input.players,contacts:input.contacts}));
    if(action==='hub-passport-save')return intakeReply(await rpc(action,{staffEmail,playerKey:input.playerKey,revision:input.revision,data:input.data}));
    const linkedReset=action==='hub-login-linked-reset';
    if(linkedReset&&(!input.accountId||!input.playerKey||!input.username||input.reset!==true||input.version==null))return intakeReply({error:'account_changed'});
    if(action!=='hub-login-invite'&&!linkedReset)return intakeReply(await rpc(action,{staffEmail,playerKey:input.playerKey,engineerKey:input.engineerKey,warLeaderKey:input.warLeaderKey,revision:input.revision}));
    const check=linkedReset?await rpc('hub-login-search',{staffEmail,query:'__permission_check__'}):await rpc('hub-login-roster',{staffEmail});if(check.error)return intakeReply(check);
    const passwordMode=input.passwordMode??'generate';
    if(!['generate','manual'].includes(passwordMode))return reply(400,{error:'Choose generated or manual password.'});
    if(passwordMode==='manual'&&(typeof input.password!=='string'||input.password.length<10||input.password.length>128))return reply(400,{error:'Use a password of 10–128 characters.'});
    if(passwordMode==='generate'&&input.password!==undefined)return reply(400,{error:'Choose manual password to enter your own password.'});
    const username=input.username===undefined?undefined:String(input.username).trim().toLowerCase();
    if(username!==undefined&&!/^[a-z0-9_]{3,32}$/.test(username))return intakeReply({error:'invalid_username'});
    const temporaryPassword=passwordMode==='manual'?input.password:generateTemporaryPassword();
    const salt=[...crypto.getRandomValues(new Uint8Array(32))].map(x=>x.toString(16).padStart(2,'0')).join('');
    const result=await rpc(action,{staffEmail,...(linkedReset?{accountId:input.accountId}:{}),playerKey:input.playerKey,version:input.version??null,reset:input.reset===true,...(username!==undefined?{username}:{}),salt,hash:await derive(temporaryPassword,salt)});
    return result.error?intakeReply(result):reply(200,{...result,temporaryPassword});
   }
   if(action==='device-start'||action==='device-resume'){
    const {deviceId,deviceKey,nonce}=input;
    const denied=()=>reply(401,{error:'Please sign in again.'});
    if(origin!==portalOrigin||typeof deviceId!=='string'||!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(deviceId))return denied();
    if(action==='device-resume'&&!(await verifyBrowser(input)))return denied();
    const result=await rpc(action,action==='device-start'?{deviceId}:{deviceId,deviceKey,nonce});
    if(result.error==='try_later')return reply(429,{error:'Please try again later.'});
    if(result.error||!(action==='device-start'?result.nonce:result.token))return denied();
    return reply(200,result);
   }
   if(action==='login'){
    const username=String(input.username||'').trim().toLowerCase(),password=input.password;
    if(!/^[a-z0-9_]{3,32}$/.test(username)||typeof password!=='string'||password.length<10||password.length>128)return reply(401,{error:'Check your username and password, or ask the owner to reset it.'});
    const ip=(req.headers.get('x-forwarded-for')||'unknown').split(',')[0].trim().slice(0,128);
    const challenge=await rpc('login-begin',{username,ip});
    if(challenge.error==='try_later')return reply(429,{error:'Too many sign-in attempts. Try again in ten minutes.'});
    const hash=await derive(password,challenge.salt||'0'.repeat(64));
    if(!equalKey(hash,challenge.hash))return reply(401,{error:'Check your username and password, or ask the owner to reset it.'});
    const login={accountId:challenge.accountId,version:challenge.version};
    if(origin===portalOrigin&&typeof input.deviceKey==='string'&&deviceKeyPattern.test(input.deviceKey))login.deviceKey=input.deviceKey;
    const result=await rpc('login-finish',login);
    if(result.error||!result.token)return reply(401,{error:'Sign-in could not be completed. Try again.'});
    return reply(200,result);
   }
   if(['session','logout','applicant-messenger-list'].includes(action)){
    const token=(req.headers.get('x-nova-session')||'').replace(/^Bearer /,'');
    if(!/^[a-f0-9]{64}$/.test(token))return reply(401,{error:'Please sign in again.'});
    const result=await rpc(action,{token});return result.error?reply(result.error==='access_denied'?403:401,{error:result.error==='access_denied'?'Applicant Messenger access is required.':'Please sign in again.'}):reply(200,result);
   }
   if(!['hub-login-search','hub-login-save','hub-login-disable','hub-login-rename','hub-messenger-list','hub-report-list','hub-report-save'].includes(action))return reply(400,{error:'Use the username and password assigned by the owner. Ask the owner for a reset.'});
   const token=req.headers.get('x-portal-token');if(!token)return reply(401,{error:'Sign in to manage logins.'});
   let staffEmail;
   if(/^np_[a-f0-9]{64}$/.test(token)){const session=await rpc('session',{token:token.slice(3)});staffEmail=session.user?.leaderEmail;}
   else staffEmail=(await verifyGoogle(token)).email;
   if(!staffEmail)return reply(403,{error:'Account administration requires owner access.'});
   const args={staffEmail};
   if(action==='hub-login-rename')return seatReply(await rpc(action,{staffEmail,accountId:input.accountId,displayName:input.displayName}));
   if(action==='hub-login-search')args.query=String(input.query||'').slice(0,100);
   if(action==='hub-login-disable')args.accountId=input.accountId;
   if(action==='hub-login-save'||action==='hub-report-save'){
    if(typeof input.password!=='string'||input.password.length<10||input.password.length>128)return reply(400,{error:'Use a password of 10–128 characters.'});
    // Check owner authorization before spending CPU hashing or accepting a mutation.
    await rpc('hub-login-search',{staffEmail,query:'__permission_check__'});
    const salt=[...crypto.getRandomValues(new Uint8Array(32))].map(x=>x.toString(16).padStart(2,'0')).join('');
    Object.assign(args,{accountType:input.accountType||null,displayName:input.displayName||null,accountId:input.accountId||null,playerKey:input.playerKey||null,targetEmail:input.targetEmail||null,username:input.username,reason:input.reason,salt,hash:await derive(input.password,salt)});
   }
   return reply(200,await rpc(action,args));
  }catch(error){
   if(error?.safeMessage)return reply(error.status||400,{error:error.safeMessage});
   return reply(503,{error:'The account request could not be confirmed. Search for the account before retrying.'});
  }
 };
}

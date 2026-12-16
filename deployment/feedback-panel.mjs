import {panel} from '../supabase/functions/feedback-discord/interactions.mjs';

const {FEEDBACK_APP_ID:app,FEEDBACK_GUILD_ID:guild,FEEDBACK_CHANNEL_ID:channel,FEEDBACK_BOT_TOKEN:token,FEEDBACK_MESSAGE_ID:message}=process.env;
if(!token||![app,guild,channel,...(message?[message]:[])].every(v=>/^\d{16,20}$/.test(v)))throw Error('Missing or invalid panel configuration');
async function discord(path,method='GET',body){
 const response=await fetch('https://discord.com/api/v10'+path,{method,headers:{Authorization:'Bot '+token,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(12000)});
 if(!response.ok)throw Error('Discord returned '+response.status);
 return response.json();
}
const base='/channels/'+channel;
const info=await discord(base);
if(info.guild_id!==guild||info.name!=='hub-bugs-feedback'||info.type!==0)throw Error('Check server ID and #hub-bugs-feedback');
if((await discord('/users/@me')).id!==app)throw Error('Bot does not match application');
if(message&&(await discord(base+'/messages/'+message)).author.id!==app)throw Error('Panel author mismatch');
const content=panel();
if(!process.argv.includes('--publish')){
 console.log('Verified #hub-bugs-feedback. Dry run only.',content);
}else{
 const saved=await discord(base+'/messages'+(message?'/'+message:''),message?'PATCH':'POST',
   message?content:{...content,nonce:'desk-'+channel,enforce_nonce:true});
 console.log('Save FEEDBACK_MESSAGE_ID='+saved.id+' for in-place updates.');
}

import {createHandler} from './interactions.mjs';
declare const EdgeRuntime: {waitUntil(task:Promise<void>):void};

function env(name:string){
 const value=Deno.env.get(name);
 if(!value)throw Error('Missing '+name);
 return value;
}
// Until the app is paired, reject all requests without processing any data.
const appId=Deno.env.get('FEEDBACK_APP_ID');
const base=env('SUPABASE_URL'),service=env('SUPABASE_SERVICE_ROLE_KEY');
const configured=appId && ['FEEDBACK_PUBLIC_KEY','FEEDBACK_GUILD_ID','FEEDBACK_CHANNEL_ID'].every(name=>Deno.env.get(name));
Deno.serve(!configured ? ()=>new Response(null,{status:503}) : createHandler({
 publicKey:env('FEEDBACK_PUBLIC_KEY'),appId,guildId:env('FEEDBACK_GUILD_ID'),channelId:env('FEEDBACK_CHANNEL_ID'),
 waitUntil:(task:Promise<void>)=>EdgeRuntime.waitUntil(task),
 async save(payload:unknown){
  const response=await fetch(base+'/rest/v1/rpc/feedback_intake',{
   method:'POST',headers:{'Content-Type':'application/json',apikey:service,Authorization:'Bearer '+service},
   body:JSON.stringify({payload}),signal:AbortSignal.timeout(10000)
  });
  if(!response.ok)throw Error('Intake failed');
  return response.json();
 },
 async reply(token:string,content:string){
  // A fast write can finish before Discord has processed the deferred response.
  for(const delay of [250,700,1800]){
   await new Promise(resolve=>setTimeout(resolve,delay));
   const res=await fetch('https://discord.com/api/v10/webhooks/'+appId+'/'+encodeURIComponent(token)+'/messages/@original',{
    method:'PATCH',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({content,allowed_mentions:{parse:[]}}),signal:AbortSignal.timeout(6000)
   });
   if(res.ok)return;
   if(res.status!==404&&res.status<500&&res.status!==429)break;
  }
  throw Error('Receipt failed');
 }
}));

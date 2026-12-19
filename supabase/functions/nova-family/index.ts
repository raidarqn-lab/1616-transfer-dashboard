import {signed,snowflake,guild} from './intake.mjs';
import {gameReply} from './game-info.mjs';
import {scan,cleanup} from './sync.mjs';

const env=(key:string)=>Deno.env.get(key)||'';
const app=env('FAMILY_APP_ID'),channel=env('FAMILY_WELCOME_CHANNEL_ID'),key=env('FAMILY_PUBLIC_KEY');
const service=env('SUPABASE_SERVICE_ROLE_KEY'),token=env('FAMILY_BOT_TOKEN');
async function rpc(op:string,args:unknown){
 const r=await fetch(env('SUPABASE_URL')+'/rest/v1/rpc/nova_family_service',{
  method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},
  body:JSON.stringify({op,args}),signal:AbortSignal.timeout(op==='submit'?1800:5000)});
 if(!r.ok)throw Error('Hub unavailable');
 return r.json();
}
async function api(path:string,method='GET',body?:unknown){
 const r=await fetch('https://discord.com/api/v10'+path,{method,headers:{Authorization:'Bot '+token,
  'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(5000)});
 if(!r.ok)throw Object.assign(Error('Discord unavailable'),{status:r.status});
 return r.status===204?null:r.json();
}
Deno.serve(async req=>{
 const stop=(status:number)=>new Response(null,{status});
 if(new URL(req.url).pathname.endsWith('/game-info'))return gameReply(req,rpc);
 if(req.method!=='POST')return stop(405);
 if(!snowflake(app)||!/^[0-9a-f]{64}$/i.test(key))return stop(503);
 if(Number(req.headers.get('content-length'))>65536)return stop(413);
 try{
  if(req.headers.has('x-signature-ed25519'))return await signed(req,{app,channel,key,save:(input:unknown)=>rpc('submit',input)});
  const input=await req.json(),ticket=input.cleanup??input.ticket;
  if(!token||!snowflake(channel)||typeof ticket!=='string'||!/^[-a-f0-9]{36}$/.test(ticket))return stop(403);
  const job=input.cleanup?await rpc('take',{cleanup:ticket}):await rpc('start',{ticket});
  if(!job.ok)return stop(403);
  const mode=env('FAMILY_WRITES');
  const deps={api,rpc,app,channel,ids:{...JSON.parse(env('FAMILY_ROLE_IDS')||'{}'),WaE2:'1569913349570035722'},writable:mode==='enabled',
   approvedCapable:mode===''||mode==='enabled'};
  if(input.cleanup){
   await cleanup(deps,job,env('FAMILY_WRITES')!=='disabled');
   return stop(204);
  }
  const room=await api('/channels/'+channel);
  if(room.guild_id!==guild)return stop(403);
  const inspect=job.inspectWelcome?{room,key,endpoint:env('SUPABASE_URL')+'/functions/v1/nova-family'}:undefined;
  await scan({...deps,inspect});
  return stop(204);
 }catch{return stop(503)}
});

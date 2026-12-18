import {guild,snowflake} from './intake.mjs';
import {suggestions} from '../../../discord-policy.mjs';

const origin='https://portal.join1616.com';
const validToken=value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value);
const answer=(v,max)=>typeof v==='string'&&v.trim()&&v.length<=max&&!/[\x00-\x1f\x7f]/.test(v);

// The link is a write-only, expiring capability. Never forward client-supplied
// operations, account identifiers or an arbitrary body to the privileged RPC.
export async function gameReply(req,rpc){
 const headers={'Cache-Control':'no-store','Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS',
  'Access-Control-Allow-Headers':'content-type','Content-Type':'application/json'};
 const end=status=>new Response(status===204?null:JSON.stringify({ok:status===200}),{status,headers});
 if(req.headers.get('origin')!==origin)return end(403);
 if(req.method==='OPTIONS')return end(204);
 if(req.method!=='POST')return end(405);
 if(!/^application\/json(?:;|$)/i.test(req.headers.get('content-type')||''))return end(415);
 if(!req.body||Number(req.headers.get('content-length'))>2048)return end(413);
 let payload;
 try{
  const reader=req.body.getReader(),bytes=new Uint8Array(2048);
  let n=0;
  for(;;){
   const {done,value}=await reader.read();
   if(done)break;
   if(n+value.length>bytes.length){await reader.cancel();return end(413)}
   bytes.set(value,n);n+=value.length;
  }
  payload=JSON.parse(new TextDecoder().decode(bytes.subarray(0,n)));
 }catch{return end(400)}
 const {token,playing,ign,alliance}=payload||{};
 if(!validToken(token)||typeof playing!=='boolean'||playing&&(!answer(ign,48)||!answer(alliance,32)))return end(400);
 try{
  const reply=await rpc('info_reply',playing?{token,playing,ign,alliance:alliance.trim()}:{token,playing});
  return end(reply.ok?200:410);
 }catch{return end(503)}
}

// At most one explicit, consented DM per scheduled scan. A network error
// after posting may mean Discord received it. Never automatically retry it.
export async function deliverGameInfo({api,rpc},snapshot,people){
 const job=await rpc('info_next',{});
 if(!job.ok)return;
 const {id,token,message}=job;
 const finish=result=>rpc('info_finish',{id,token,result});
 let posting=false;
 try{
  const a=snapshot.accounts.find(a=>a.id===id),live=people.get(id);
  if(!snowflake(id)||!live||!a||!validToken(token)||!message||a.state!=='unmatched'||a.quit_game||a.player_key||
     job.passport!==false||job.revision!==a.revision||Date.parse(a.joined_at)!==Date.parse(live.joined_at)||
     suggestions(a,snapshot.players.filter(p=>!p.contactOnly&&!p.departed)).length)return finish('closed');
  const m=await api('/guilds/'+guild+'/members/'+id);
  if(m.user?.id!==id||m.user.bot||m.user.username!==live.username||(m.nick||null)!==live.nickname||
    (m.user.global_name||null)!==live.global_name||Date.parse(m.joined_at)!==Date.parse(live.joined_at)||
    JSON.stringify([...m.roles].sort())!==JSON.stringify(live.role_ids))return finish('closed');
  const room=await api('/users/@me/channels','POST',{recipient_id:id});
  if(room.type!==1||!snowflake(room.id)||room.recipients?.length!==1||room.recipients[0].id!==id)return finish('failed');
  if(!(await rpc('info_check',{id,token})).ok)return finish('closed');
  posting=true;
  const response=await api('/channels/'+room.id+'/messages','POST',{content:message,flags:4,
   allowed_mentions:{parse:[]},nonce:token.slice(0,24),enforce_nonce:true});
  return finish(response?.channel_id===room.id&&snowflake(response.id)?'sent':'unknown');
 }catch(error){
  return finish(posting&&!(error?.status>=400&&error?.status<500)?'unknown':'failed');
 }
}

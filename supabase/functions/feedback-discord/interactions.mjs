const areas={transfer:'Transfer Application',passport:'Player Passport',hub:'Alliance Hub',frontier:'Frontier Desk',art:'Season 5 Artwork',other:'Other'};
const discordId=value=>typeof value==='string'&&/^\d{16,20}$/.test(value);
const choices=Object.entries(areas).map(([value,label])=>({label,value}));
const prompt=(label,component)=>({type:18,label,component});
const text=(id,label,max_length,required=true,style=2)=>prompt(label,{type:4,custom_id:id,style,required,max_length});

export function panel(){
 return {
  content:'**1616 website feedback**\nFound a bug or have an idea? Choose a button to send a private report to the Development Desk. Only an edited summary may appear on the tracker.\n\nLeave out passwords, recovery codes, transfer codes and other players’ personal details. For help with your application, use transfer support.',
  allowed_mentions:{parse:[]},
  components:[{type:1,components:[
   {type:2,style:1,label:'Report a bug',custom_id:'feedback:bug'},
   {type:2,style:2,label:'Suggest an idea',custom_id:'feedback:idea'},
   {type:2,style:5,label:'View tracker',url:'https://join1616.com/feedback/'}
  ]}]
 };
}
export function modal(kind){
 const bug=kind==='bug';
 const components=[
  prompt('Which area?',{type:3,custom_id:'area',options:choices,min_values:1,max_values:1,required:true}),
  text('title',bug?'What went wrong?':'What would you change?',100,true,1),
  text('details',bug?'What did you do and what happened?':'Who would this help and how?',1800),
  text('context',bug?'What did you expect?':'Example',800,bug)
 ];
 if(bug)components.push(text('device','Device and browser',120,false,1));
 return {type:9,data:{custom_id:'report:'+kind,title:bug?'Report a bug':'Suggest an idea',components}};
}
function parseReport(event,kind){
 const payload={kind,author:event.member.user.id,interaction:event.id};
 const fields=new Map(modal(kind).data.components.map(({component:c})=>[c.custom_id,c]));
 if(!Array.isArray(event.data.components))return;
 for(const item of event.data.components){
  const c=item?.component,key=c?.custom_id,field=fields.get(key);
  if(item?.type!==18||!field||c.type!==field.type)return;
  fields.delete(key);
  if(key==='area'){
   if(!Array.isArray(c.values)||c.values.length!==1||typeof c.values[0]!=='string'||!Object.hasOwn(areas,c.values[0]))return;
   payload.area=c.values[0];
  }else{
   const value=c.value??'';
   if(typeof value!=='string'||value.length>field.max_length||(field.required&&!value.trim())||value.includes('\0'))return;
   payload[key]=value.trim();
  }
 }
 if([...fields.values()].some(f=>f.required))return;
 return payload;
}

const encode=new TextEncoder();
const bytes=hex=>Uint8Array.from(hex.match(/../g),x=>parseInt(x,16));
const privateReply=content=>Response.json({type:4,data:{flags:64,content,allowed_mentions:{parse:[]}}});
export function createHandler({publicKey,appId,guildId,channelId,save,reply,waitUntil}){
 if(![appId,guildId,channelId].every(discordId)||!/^[a-f0-9]{64}$/i.test(publicKey))throw Error('Missing Discord configuration');
 const key=crypto.subtle.importKey('raw',bytes(publicKey),'Ed25519',false,['verify']);
 return async request=>{
  if(request.method!=='POST')return new Response(null,{status:405});
  const timestamp=request.headers.get('x-signature-timestamp'),signature=request.headers.get('x-signature-ed25519');
  const denied=()=>new Response(null,{status:401});
  if(!/^\d{10}$/.test(timestamp)||Math.abs(Date.now()/1000-Number(timestamp))>300||!/^[a-f0-9]{128}$/i.test(signature))return denied();
  if(Number(request.headers.get('content-length'))>65536)return new Response(null,{status:413});
  const body=new Uint8Array(await request.arrayBuffer());
  if(body.length>65536)return new Response(null,{status:413});
  const stamp=encode.encode(timestamp),message=new Uint8Array(stamp.length+body.length);
  message.set(stamp);message.set(body,stamp.length);
  if(!await crypto.subtle.verify('Ed25519',await key,bytes(signature),message))return denied();
  let event;
  try{event=JSON.parse(new TextDecoder().decode(body))}catch{return new Response(null,{status:400})}
  if(event?.type===1&&(!event.application_id||event.application_id===appId))return Response.json({type:1});
  if(event?.application_id!==appId)return denied();
  if(event.guild_id!==guildId||event.channel_id!==channelId||!discordId(event.member?.user?.id)||!discordId(event.id))
   return privateReply('Please open the feedback panel in #hub-bugs-feedback.');
  const id=event.data?.custom_id;
  if(event.type===3&&event.data.component_type===2&&['feedback:bug','feedback:idea'].includes(id))
   return Response.json(modal(id.split(':')[1]));
  const payload=event.type===5&&['report:bug','report:idea'].includes(id)&&parseReport(event,id.split(':')[1]);
  if(!payload||typeof event.token!=='string'||!event.token)return privateReply('Check your answers and reopen the form to try again.');
  // Defer privately before any storage I/O. Never log the interaction or token.
  waitUntil((async()=>{
   let content='We couldn’t confirm your submission. Please contact a moderator before resubmitting.';
   try{
    const result=await save(payload);
    if(result?.limited)content='You have submitted five reports in ten minutes. Please try again later.';
    else if(/^(BUG|IDEA)-\d+$/.test(result?.reference))content='Received **'+result.reference+'** · '+areas[payload.area]+'. The team will review it privately.';
   }catch{console.error('Feedback storage unavailable')}
   try{await reply(event.token,content)}catch{console.error('Private feedback receipt unavailable')}
  })());
  return Response.json({type:5,data:{flags:64}});
 };
}

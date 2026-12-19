import {bountyConnection} from './nova-bounty-config.js';

// Supabase Realtime JSON protocol. Never send the portal token or accept
// request data over this connection. A signal only schedules a Hub read.
export function reviewSignals(wake){
 let socket,scope,heartbeat,connected=false;
 function close(){
  clearInterval(heartbeat);
  const old=socket;
  socket=null;connected=false;
  old?.close();
 }
 function listen(id){
  if(socket&&scope===id)return;
  close();
  if(!/^[a-f0-9-]{36}$/.test(id)||!globalThis.WebSocket)return;
  const url=new URL('/realtime/v1/websocket',bountyConnection.endpoint);
  url.protocol='wss:';
  url.searchParams.set('apikey',bountyConnection.anonKey);
  url.searchParams.set('vsn','1.0.0');
  let ws;
  try{ws=new WebSocket(url)}catch{return}
  socket=ws;scope=id;
  const topic='realtime:'+id;
  let ref=0,waiting;
  function send(topic,event,payload){
   if(ws.readyState!==WebSocket.OPEN)return;
   const key=String(++ref);
   ws.send(JSON.stringify({topic,event,payload,ref:key,join_ref:event==='phx_join'?key:null}));
   return key;
  }
  ws.onopen=()=>{
   if(socket!==ws)return;
   send(topic,'phx_join',{config:{broadcast:{ack:false,self:false},presence:{enabled:false},private:false}});
  };
  ws.onmessage=({data})=>{
   if(socket!==ws||typeof data!=='string')return;
   let msg;
   try{msg=JSON.parse(data)}catch{return}
   if(msg?.topic==='phoenix'&&msg.event==='phx_reply'&&msg.ref===waiting){waiting=null;return}
   if(msg?.topic!==topic)return;
   if(msg.event==='phx_error'||msg.event==='phx_close'||msg.payload?.status==='error'){lost();return}
   if(!connected&&msg.event==='phx_reply'&&msg.ref==='1'&&msg.payload?.status==='ok'){
    connected=true;
    wake(); // Cover arrivals between the first queue read and subscription.
   }else if(connected&&msg.event==='broadcast'&&msg.payload?.event==='check')wake();
  };
  function lost(){
   if(socket!==ws)return;
   const retry=connected;
   close();
   if(retry)wake();
  }
  ws.onclose=lost;
  heartbeat=setInterval(()=>{
   if(!connected||waiting){lost();return}
   waiting=send('phoenix','heartbeat',{});
  },20000);
 }
 return {listen,close,get connected(){return connected}};
}

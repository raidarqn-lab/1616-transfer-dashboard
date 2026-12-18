export function replyButton(hubCall,topic,member){
 const button=document.createElement('button');
 button.type='button';button.className='member-reply-open';button.textContent='Member reply';
 button.setAttribute('aria-haspopup','dialog');
 button.onclick=async()=>{
  button.disabled=true;
  try{
   const {openMemberReply}=await import('./member-reply.mjs?v=1');
   if(button.isConnected)openMemberReply(hubCall,topic,member?.key);
  }catch{button.textContent='Try Again';}
  finally{button.disabled=false;}
 };
 return button;
}

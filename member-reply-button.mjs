export function replyButton(hubCall,topic,member){
 const button=document.createElement('button');
 button.type='button';button.className='member-reply-open';button.textContent='Member reply';
 button.setAttribute('aria-haspopup','dialog');
 button.dataset.replyTopic=topic;
 button.onclick=async()=>{
  const selected=button.dataset.replyTopic,eventId=button.dataset.replyEvent;
  button.disabled=true;
  try{
   const {openMemberReply}=await import('./member-reply.mjs?v=1');
   if(button.isConnected)openMemberReply(hubCall,selected,member?.key,undefined,eventId);
  }catch{button.textContent='Try Again';}
  finally{button.disabled=false;}
 };
 return button;
}

export function replyTrainingButton(topic){
 const button=document.createElement('button');
 button.type='button';button.textContent='Member reply training';
 button.dataset.replyPractice=topic;
 button.setAttribute('aria-haspopup','dialog');
 return button;
}

// A link is generated only after the owner confirms one eligible player.
// Closing the dialog clears the one-time link from the page.
export function setupLeaderInvitations({call,host}){
 const dialog=host.closest('dialog');
 const section=document.createElement('section');
 section.className='la-invitations';
 section.innerHTML=`<p>Invite a current NvSP R4/R5 to the Alliance Hub. Choose a player, create their private link, then copy it to share with them.</p>
  <p class="la-link-note">One use within 48 hours. Google sign-in required. Admin and Transfer Portal access stay separate.</p>
  <div role="status"></div>`;
 host.append(section);
 const out=section.querySelector('[role=status]');
 const close=dialog.querySelector('.la-modal-title button');
 let generation=0;
 const button=(text,handler,cls='')=>{
  const node=document.createElement('button');
  node.type='button';node.className=cls;node.textContent=text;node.onclick=handler;
  return node;
 };
 dialog.addEventListener('cancel',event=>{if(close.disabled)event.preventDefault()});
 dialog.addEventListener('close',()=>{generation++;out.replaceChildren()});

 function row(player){
  const holder=document.createElement('div');
  holder.className='la-invite-row';
  const name=document.createElement('strong');
  name.textContent=player.name+' · '+player.rank;
  name.translate=false;
  name.dir='auto';
  holder.append(name);
  if(player.hasAccess){
   const active=document.createElement('span');
   active.className='la-success';
   active.textContent='Already has access';
   holder.append(active);
   return holder;
  }
  const result=document.createElement('div');
  result.className='la-result';
  const create=button('Create access link',()=>{
   const prompt=document.createElement('p');
   prompt.textContent=`Create a 48-hour Alliance Hub invitation for ${player.name}? This replaces any unused link for this player.`;
   const cancel=button('Cancel',()=>{result.replaceChildren();create.disabled=false;create.focus()});
   const confirm=button('Confirm & create link',async()=>{
    const controls=[...dialog.querySelectorAll('button:enabled')];
    for(const node of controls)node.disabled=true;
    try{
     const links=await call({action:'hub-leader-invite-create',playerKey:player.playerKey,confirmed:true});
     const matches=links.filter(r=>r.name===player.name&&r.token);
     if(matches.length!==1)throw Error('This player is no longer eligible or already has access. Refresh the leader list.');
     const input=document.createElement('input');
     input.readOnly=true;
     input.value=location.origin+'/leader-invite.html#invite='+matches[0].token;
     input.setAttribute('aria-label','Invitation for '+player.name);
     const copy=button('Copy link',async()=>{
      try{await navigator.clipboard.writeText(input.value);copy.textContent='Copied'}
      catch{input.select();copy.textContent='Select and copy the link'}
     },'primary');
     const hint=document.createElement('p');
     hint.textContent=`Share privately with ${player.name}. Copy it before leaving this page; saved links cannot be retrieved.`;
     result.replaceChildren(input,copy,hint);
     create.textContent='Replace access link';
     copy.focus();
    }catch(error){result.textContent=error.message}
    finally{
     for(const node of controls)node.disabled=false;
     create.disabled=false;
    }
   },'primary');
   create.disabled=true;
   result.replaceChildren(prompt,confirm,cancel);
   cancel.focus();
  });
  create.setAttribute('aria-label','Create access link for '+player.name);
  holder.append(create,result);
  return holder;
 }

 async function open(){
  const current=++generation;
  if(!dialog.open)dialog.showModal();
  out.textContent='Checking current leadership…';
  try{
   const players=await call({action:'hub-leader-invite-list'});
   if(current!==generation)return;
   out.replaceChildren(...players.map(row));
   if(!players.length)out.textContent='No current NvSP R4/R5 players found. Check their ranks in All Players.';
  }catch(error){
   if(current===generation)out.replaceChildren(error.message,button('Try again',open));
  }
 }
 return open;
}

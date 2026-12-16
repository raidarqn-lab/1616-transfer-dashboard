export function createAccess(root,call){
 let ticket=0,busy=false;
 root.classList.add('feedback-desk','fd-access');
 const node=(tag,text='',cls='')=>{const el=document.createElement(tag);el.textContent=text;el.className=cls;return el};
 const button=(text,fn)=>{const b=node('button',text);b.type='button';b.onclick=fn;return b};
 const main=node('fieldset'),message=node('p','','fd-message'),body=node('div'),header=node('div','','fd-row');
 header.append(node('h1','Reviewer access'),button('Refresh',()=>load()));
 message.setAttribute('role','status');main.append(header,message,body);root.append(main);
 const request=(operation,account)=>call({action:account?'hub-content-save':'hub-content-list',kind:'development-desk',operation,account});
 function close(){ticket++;busy=false;body.replaceChildren();main.disabled=false;message.textContent=''}
 async function change(operation,user,label){
  if(busy||!confirm((operation==='grant'?'Grant reviewer access?':'Revoke reviewer access?')+' · '+label))return;
  const current=ticket;
  busy=true;main.disabled=true;
  try{
   const r=await request(operation,user.id);
   if(ticket!==current)return;
   if(r?.allowed===false){close();message.textContent='Access denied';return}
   await load(r?.saved?'Saved':'This record changed. Refresh before saving.');
  }catch{if(current===ticket)message.textContent='Save unconfirmed. Refresh to check.'}
  finally{if(current===ticket){busy=false;main.disabled=false}}
 }
 const identity=u=>[u.name,u.role,u.id.slice(0,8)].filter(Boolean).join(' · ');
 async function load(notice=''){
  close();const current=ticket;
  main.disabled=true;message.textContent='Loading…';
  try{
   const r=await request('reviewer-access');
   if(ticket!==current)return;
   if(!r?.manager){message.textContent='Access denied';return}
   const picker=node('select'),label=node('label','Hub username'),add=node('article','','fd-row');
   picker.required=true;picker.add(new Option('—',''));
   for(const u of r.candidates){const o=new Option(identity(u),u.id);o.translate=false;picker.add(o)}
   label.append(picker);add.append(label,button('Grant access',()=>{
    const user=r.candidates.find(u=>u.id===picker.value);if(user&&picker.reportValidity())change('grant',user,identity(user));else picker.reportValidity();
   }));
   body.append(add);
   const groups=new Map();
   for(const user of r.grants){
    const person=user.person||user.id;
    if(!groups.has(person)){
     const group=node('article'),name=node('h3',user.name);name.translate=false;
     group.append(name);groups.set(person,group);body.append(group);
    }
    const line=node('div','','fd-row'),name=node('span',identity(user));name.translate=false;line.append(name);
    if(!user.active)line.append(node('small','Inactive'));
    line.append(button('Revoke',()=>change('revoke',user,identity(user))));groups.get(person).append(line);
   }
   message.textContent=notice;
  }catch{if(ticket===current)message.textContent='Could not load reports. Try again.'}
  finally{if(ticket===current)main.disabled=false}
 }
 window.addEventListener('pagehide',close);
 window.addEventListener('pageshow',event=>{if(event.persisted&&!root.hidden)load()});
 return {open:()=>load(),close};
}

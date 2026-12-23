const labels={unknown:'Unknown',solo:'Owner only',shared:'Shared, names unknown',named:'Shared with named players'};
function el(tag,text){
 const node=document.createElement(tag);
 if(text!=null)node.textContent=text;
 return node;
}
function value(text){
 const node=el('bdi',text);
 node.translate=false;
 return node;
}
function summary(record){
 const item=el('article');
 item.append(el('strong',record.source==='member'?'Member':'Leadership'),value(new Date(record.updatedAt).toLocaleString(document.documentElement.lang||undefined)));
 item.append(el('span',labels[record.access]));
 item.append(value(record.players||"—"));
 item.append(el('span','Emergency contacts'),record.contacts?value(record.contacts):el('span','Not recorded'));
 return item;
}

export function mountSupport(body,playerKey,call){
 const panel=el('details'),content=el('section'),state=el('p'),reload=el('button','Reload');
 panel.className='record-access profile-support';
 reload.type='button';
 state.setAttribute('role','status');
 const heading=el('summary','Game access & emergency contacts'),flag=el('strong');
 heading.append(flag);
 panel.append(heading,content,state,reload);
 body.querySelector('.player-info-grid').before(panel);
 panel.addEventListener('toggle',()=>{if(panel.open)load();},{once:true});
 reload.onclick=load;
 async function load(){
  state.textContent='Loading…';
  reload.hidden=true;
  flag.textContent="";
  content.replaceChildren();
  try{
   const data=await call({action:'hub-support-get',playerKey});
   if(!Array.isArray(data.history))throw Error();
   render(data);
   state.textContent='';
  }catch{
   state.textContent='Unavailable';
   reload.hidden=false;
  }
 }
 function render({member,record,history}){
  flag.textContent=[record,member].some(r=>['shared','named'].includes(r?.access))?'Shared':'';
  const form=el('fieldset'),access=el('select'),players=el('input'),contacts=el('input'),save=el('button','Save');
  form.append(el('legend','Leadership'));
  for(const [key,label] of Object.entries(labels))access.add(new Option(label,key));
  access.value=record?.access||'unknown';
  players.value=record?.players||'';
  contacts.value=record?.contacts||'';
  players.maxLength=contacts.maxLength=300;
  players.autocomplete=contacts.autocomplete='off';
  players.required=true;
  players.pattern='.*\\S.*';
  function field(label,node){
   const row=el('label',label);
   row.append(node);
   form.append(row);
   return row;
  }
  field('Game access',access);
  const names=field('Players with access',players);
  field('Emergency contacts',contacts);
  form.append(el('small','Enter player names only, separated by commas. List who can reach this member privately. Never enter contact details or passwords.'));
  save.type='button';
  form.append(save);
  function changes(){
   return {access:access.value,players:access.value==='named'?players.value.trim():'',contacts:contacts.value.trim()};
  }
  const original=JSON.stringify(changes());
  function check(){
   names.hidden=access.value!=='named';
   save.disabled=(access.value==='unknown'&&!contacts.value.trim())||JSON.stringify(changes())===original;
  }
  check();
  form.oninput=()=>{check();state.textContent='';};
  save.onclick=async()=>{
   if(!names.hidden&&!players.reportValidity())return;
   form.disabled=true;
   state.textContent='Saving…';
   const revision=record?.revision||0;
   try{
    const result=await call({action:'hub-support-save',playerKey,revision,...changes()});
    if(result.record?.revision!==revision+1||!Array.isArray(result.history))throw Error();
    render(result);
    state.textContent='Saved';
    content.querySelector('select').focus({preventScroll:true});
   }catch(error){
    if([401,403].includes(error.status)){content.replaceChildren();flag.textContent="";}
    else form.disabled=false;
    state.textContent='Unable to save. Refresh and try again.';
    reload.hidden=false;
   }
  };
  const past=el('details');
  past.append(el('summary','History'),...history.map(summary));
  content.replaceChildren(member?summary(member):el('strong','Member'),...(member?[]:[el('span','Not recorded')]),form,past);
  reload.hidden=true;
 }
}

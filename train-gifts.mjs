import {inLeadershipRotation,weekdayAward} from './train-awards-plan.mjs?v=rotation-vip-1';

// Keep playerKey on the original award or rotation turn. Only the conductor changes.
export const conductorKey=row=>row.giftPlayerKey||row.playerKey;
export const giftCandidates=(row,players)=>players.filter(p=>p.active!==false&&p.key!==row.playerKey
 &&p.key!==row.vipPlayerKey&&p.key!==row.backupKey&&(row.slot!==2||!inLeadershipRotation(p)));
export function setGift(row,player){
 if(!player){delete row.giftPlayerKey;delete row.giftName;return;}
 row.giftPlayerKey=player.key;row.giftName=player.name;
}
export function editGift({row,when,players,editing,cooldownDays,e,button,save,practice}){
 const dialog=e('dialog',null,'train-gift-dialog');
 const existing=row.giftPlayerKey||'',title=existing?'Edit gift':'Gift train';
 dialog.setAttribute('aria-label',title);
 const owner=players.find(p=>p.key===row.playerKey)?.name||row.name;
 const pool=giftCandidates(row,players);
 const named=name=>{const label=e('bdi',name);label.translate=false;return label;};
 const source=e('div',null,'tg-owner');
 source.append(e('span','Gift from'),named(owner));
 if(practice)dialog.append(e('strong','Practice only'));
 dialog.append(e('h2',title),e('p',when),source);
 const hint=e('p',weekdayAward(row)&&cooldownDays>0?
  'The original winner keeps the cooldown. The recipient’s cooldown stays unchanged.':
  'No new cooldown. The original member keeps the turn.');
 const filter=e('input');filter.type='search';filter.placeholder='Find a player';filter.setAttribute('aria-label','Find a player');
 const list=e('select');list.setAttribute('aria-label','Gifted conductor');list.dataset.player='';
 const status=e('p');status.setAttribute('role','status');
 const actions=e('footer'),cancel=button('Cancel',()=>dialog.close());
 let pending=false;
 const submit=button(practice?'Continue':editing?'Apply to draft':'Publish changes',async()=>{
  if(pending||submit.disabled)return;
  const key=list.value;
  if(practice){dialog.close();practice();return;}
  pending=true;status.textContent='Saving…';
  for(const c of [list,filter,cancel,submit])c.disabled=true;
  try{await save(key);dialog.close();}
  catch(error){pending=false;for(const c of [list,filter,cancel,submit])c.disabled=false;status.textContent=error.message;}
 },'train-primary');
 const update=()=>{
  submit.disabled=list.value===existing||(practice&&list.value!=='demo-14');
  status.replaceChildren();
  if(submit.disabled)return;
  const chosen=pool.find(p=>p.key===list.value);
  status.append(e('span','Conductor'),' · ',named(chosen?.name||owner));
 };
 const fill=()=>{
  const q=filter.value.toLocaleLowerCase().trim();
  const saved=list.value;
  list.replaceChildren(new Option(existing?'Remove gift':'Choose conductor',''));
  for(const p of pool){
   if(q&&!p.name.toLocaleLowerCase().includes(q))continue;
   const o=new Option(p.name,p.key);o.translate=false;list.add(o);
  }
  if(existing&&!pool.some(p=>p.key===existing))list.add(new Option(row.giftName,existing));
  const keep=[...list.options].some(o=>o.value===saved);
  list.value=q&&list.options.length===2?list.options[1].value:keep?saved:'';
  if(q&&!list.value){submit.disabled=true;status.textContent=list.options.length===1?'No matching entries.':'';}
  else update();
 };
 filter.oninput=fill;list.onchange=update;fill();list.value=existing;update();
 const label=e('label');label.append(e('span','Gifted conductor'),list);
 if(practice){list.classList.add('tg-glow');dialog.append(e('p','Choose Willow to conduct Sage’s train.'));}
 else if(!editing)dialog.append(e('small','Only this train changes on the published schedule.'));
 actions.append(cancel,submit);
 dialog.append(hint,filter,label,status,actions);
 dialog.oncancel=event=>{if(pending)event.preventDefault();};
 dialog.onclose=()=>dialog.remove();
 document.body.append(dialog);dialog.showModal();(practice?list:filter).focus();
}

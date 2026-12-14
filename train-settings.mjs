import {rankDefault} from './train-awards-plan.mjs?v=rotation-vip-1';
// Train settings share a revision. A cooldown edit must never send a VIP choice.
export const validDays=days=>Number.isInteger(days)&&days>=0&&days<=365;
export const settingsAvailable=data=>Number.isInteger(data.settingsRevision)&&validDays(data.cooldownDays);

export async function saveTrainSetting(call,data,field,value){
 if(!data.canConfigure)throw Error('Only the portal owner can change these settings.');
 if(!settingsAvailable(data))throw Error('Reload train settings and try again.');
 const settings={revision:data.settingsRevision,cooldownDays:data.cooldownDays};
 if(field==='cooldownDays'){
  if(!validDays(value))throw Error('Enter a whole number from 0 to 365 days.');
  settings.cooldownDays=value;
 }else if(field==='leadershipOverrides'&&data.leadershipOverrides&&value&&typeof value==='object'&&!Array.isArray(value)){
  settings.leadershipOverrides=value;
 }else if(field==='defaultVipPlayerKey'&&typeof value==='string'){
  settings.defaultVipPlayerKey=value;
 }else throw Error('Reload train settings and try again.');
 const result=await call({action:'train-save',settings});
 if(result?.settingsRevision!==settings.revision+1||result.cooldownDays!==settings.cooldownDays||
    (field==='defaultVipPlayerKey'&&(result.defaultVipPlayerKey??'')!==value)){
  throw Error('Reload train settings and try again.');
 }
 if(field==='leadershipOverrides'&&(!result.leadershipOverrides||
   Object.keys(result.leadershipOverrides).length!==Object.keys(value).length||
   Object.keys(value).some(k=>result.leadershipOverrides[k]!==value[k])))throw Error('Reload train settings and try again.');
 const saved={cooldownDays:result.cooldownDays,settingsRevision:result.settingsRevision};
 if(field==='leadershipOverrides')saved.leadershipOverrides=result.leadershipOverrides;
 if(field==='defaultVipPlayerKey')saved.defaultVipPlayerKey=result.defaultVipPlayerKey??null;
 return saved;
}

// Persist just the exceptions, so future promotions still follow the default.
export function leadershipRoster(players,overrides={},order=[],week){
 const roster=players.map(player=>({...player,leadershipRotation:overrides[player.key]??rankDefault(player)}));
 if(!order.length||!week||week<'2026-12-14')return roster;
 const keys=roster.filter(p=>p.leadershipRotation).map(p=>p.key);
 const cycle=[...order.filter(k=>keys.includes(k)),...keys.filter(k=>!order.includes(k))];
 // Sat Dec 19 is #12 in the approved cycle. A time change never shifts the cycle.
 const start=Math.max(0,cycle.indexOf(order[11]))+2*((Date.parse(week)-Date.parse('2026-12-14'))/604800000);
 for(const player of roster){
  const i=cycle.indexOf(player.key);
  if(i<0)continue;
  player.leaderNumber=i+1;
  player.weekendPriority=[0,1].map(offset=>(i+cycle.length-(start+offset)%cycle.length)%cycle.length);
 }
 return roster;
}

export function leadershipEditor(data,{e,button,save}){
 const form=e('form',null,'train-settings-form train-leaders');
 const head=e('div',null,'train-settings-head'),count=e('strong',null,'train-cooldown-value');
 const search=e('input'),list=e('div',null,'train-leader-grid'),feedback=e('p',null,'train-setting-status');
 const submit=e('button','Save rotation','train-primary'),reset=button('Reset to ranks',()=>{resetRequested=true;feedback.textContent='';selected.clear();for(const p of players)if(rankDefault(p))selected.add(p.key);draw();});
 const players=data.players.slice().sort((a,b)=>Number(b.leadershipRotation)-Number(a.leadershipRotation)||(a.leaderNumber||0)-(b.leaderNumber||0)||a.name.localeCompare(b.name));
 let resetRequested=false;
 const selected=new Set(players.filter(p=>p.leadershipRotation).map(p=>p.key));
 const footer=e('div',null,'train-leader-footer');
 head.append(e('h3','Leadership Rotation'),count);
 search.type='search';search.placeholder='Search players';search.setAttribute('aria-label','Search players');
 feedback.setAttribute('role','status');submit.type='submit';
 const help=e('p','Saturday & Sunday · Awards Train','train-help');
 const note=e('p','R4 and R3+ are included by default. Selected players skip the regular train queue. This never changes rank or access.','train-help');
 footer.append(submit,reset,feedback);
 form.append(head,help,note,search,list,footer);
 let locked=false;
 function sync(busy){
  locked=busy;count.textContent=String(selected.size);
  const disabled=busy||!data.canConfigure;
  for(const input of list.querySelectorAll('input'))input.disabled=disabled;
  const hasOverrides=Object.keys(data.leadershipOverrides).length>0;
  reset.disabled=disabled||((!hasOverrides||resetRequested)&&players.every(p=>selected.has(p.key)===rankDefault(p)));
  submit.disabled=disabled||(!(resetRequested&&hasOverrides)&&players.every(p=>selected.has(p.key)===p.leadershipRotation));
  if(!data.canConfigure)footer.hidden=true;
 }
 function draw(){
  const query=search.value.trim().toLocaleLowerCase();
  list.replaceChildren();list.scrollTop=0;
  for(const p of players){
   if(!p.name.toLocaleLowerCase().includes(query))continue;
   const label=e('label'),box=e('input'),name=e('span',(p.leaderNumber?p.leaderNumber+'. ':'')+p.name);
   name.translate=false;box.type='checkbox';box.checked=selected.has(p.key);
   box.onchange=()=>{if(box.checked)selected.add(p.key);else selected.delete(p.key);feedback.textContent='';sync(locked);};
   label.append(box,name,e('small',p.r3Plus&&p.rank==='R3'?'R3+':p.rank));list.append(label);
  }
  if(!list.childElementCount)list.append(e('p','No matching players'));
  sync(locked);
 }
 search.oninput=draw;search.onkeydown=event=>{if(event.key==='Enter')event.preventDefault();};
 form.onsubmit=async event=>{
  event.preventDefault();if(locked||submit.disabled||!data.canConfigure)return;
  const changes=Object.fromEntries(players.filter(p=>selected.has(p.key)!==rankDefault(p)).map(p=>[p.key,selected.has(p.key)]));
  feedback.textContent='Saving…';feedback.classList.remove('train-warning');
  try{
   await save(changes);resetRequested=false;
   players.forEach(p=>{p.leadershipRotation=selected.has(p.key);});
   players.sort((a,b)=>Number(b.leadershipRotation)-Number(a.leadershipRotation)||(a.leaderNumber||0)-(b.leaderNumber||0)||a.name.localeCompare(b.name));
   feedback.textContent='Saved';search.value='';draw();
  }catch(error){feedback.classList.add('train-warning');feedback.textContent=error.message;}
 };
 draw();
 return {form,sync};
}

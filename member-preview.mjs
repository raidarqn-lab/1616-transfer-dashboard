import {PASSPORT_LANGUAGES,SQUAD_TYPES,wholeNumber,powerFromMillions} from './passport-edit-core.mjs?v=hundredths-1';
import {renderEligibility} from './member-preview-eligibility.mjs';

export function canPreview(access,matched,sapphire){
 return access?.role==='master'&&access.allowed!==false&&matched===true&&sapphire===true;
}
function node(tag,text,cls){
 const n=document.createElement(tag);
 if(text!=null)n.textContent=text;
 if(cls)n.className=cls;
 return n;
}
function button(text,fn){
 const n=node('button',text);n.type='button';n.onclick=fn;return n;
}
function field(root,key,label,value,options){
 const wrap=node('label',label),input=node(options?'select':'input');
 input.name=key;
 if(options)for(const [id,text] of options){
  const item=node('option',text);item.value=id;input.append(item);
 }
 else input.inputMode='numeric';
 input.value=value??'';wrap.append(input);root.append(wrap);return input;
}
const pairs=items=>items.map(s=>[s,s]);
export async function mountMemberPreview(host,{call,playerKey,manage,active,onSaved=()=>{}}){
 const alive=()=>host.isConnected&&active();
 let seq=0;
 const message=text=>{const p=node('p',text,'mp-status');p.setAttribute('role','status');return p;};
 const deny=()=>host.replaceChildren(message('Access denied'));
 async function load(){
  if(!alive())return;
  const id=++seq;
  host.replaceChildren(message('Loading Passport…'));
  try{
   const data=await call({action:'player-search',operation:'eligibility-preview',playerKey});
   if(!alive()||id!==seq)return;
   if(data?.allowed!==true||data.playerKey!==playerKey)return deny();
   paint(data);
  }catch{
   if(alive()&&id===seq)host.replaceChildren(message('Passport unavailable.'),button('Retry',load));
  }
 }
 function paint(data){
  const view=node('section',null,'mp-view'),bar=node('div',null,'mp-controls'),panel=node('div');
  const current=data.current;
  const locale=data.preferredLanguage||current?.preferredLanguage;
  const lang=field(bar,'previewLanguage','Preview language',Object.hasOwn(PASSPORT_LANGUAGES,locale)?locale:'en',Object.entries(PASSPORT_LANGUAGES));
  const open=button('Manage eligibility',()=>{if(alive())manage();});bar.append(open);
  function translate(){
   panel.replaceChildren();panel.lang=lang.value;panel.dir=lang.value==='ar'?'rtl':'ltr';
   panel.setAttribute('translate','no');renderEligibility(panel,data,lang.value);
  }
  lang.onchange=translate;translate();
  view.append(bar,panel,node('h3','Passport · '+data.name),message('Master access · Changes are recorded under your name.'));
  if(!current)view.append(message('No Passport submitted yet.'));
  else if(data.canEdit!==true||!Number.isSafeInteger(current.revision))view.append(message('Editing unavailable.'));
  else view.append(editor(current,data.name,open));
  host.replaceChildren(view);
 }
 function editor(current,name,open){
  const form=node('form',null,'mp-fields'),numbers=[],inputs=[];
  const add=(...args)=>{const n=field(...args);inputs.push(n);return n;};
  for(const [key,label,max] of [['hqLevel','HQ level',100],['totalHeroPower','Total hero power',999999999999],['kills','Kills',1000000000000000],['professionLevel','Profession level',1000],['coupons','Coupons',999999999]]){
   const input=add(form,key,label,current[key]);numbers.push({input,key,label,max,was:input.value});
  }
  const profession=add(form,'profession','Profession',current.profession,pairs(['Engineer','War Leader']));
  const unlocked=add(form,'winWinUnlocked','Win Win unlocked',current.winWinUnlocked?'yes':'no',[['yes','Yes'],['no','No']]);
  const squads=[];
  if(Array.isArray(current.squads)&&current.squads.length===4)for(let i=0;i<4;i++){
   const s=current.squads[i],group=node('fieldset');group.append(node('legend','Squad '+(i+1)));form.append(group);
   const type=add(group,'type'+i,'Type',s?.type||'none',[...(i===3?[['none','Locked']]:[]),...pairs(SQUAD_TYPES)]);
   const power=add(group,'power'+i,'Power (M)',s?s.power/1e6:'');power.inputMode='decimal';
   squads.push({type,power,was:type.value+'/'+power.value});
  }
  const status=message(''),actions=node('div',null,'mp-actions');
  const save=node('button','Save Passport');save.type='submit';
  const reset=button('Cancel',()=>{if(!saving&&!blocked){const fresh=editor(current,name,open);form.replaceWith(fresh);fresh.querySelector('input')?.focus();}});
  actions.append(reset,save);form.append(status,actions);
  let saving=false,blocked=false;
  const initial=inputs.map(n=>n.value);
  function update(){
   const dirty=inputs.some((n,i)=>n.value!==initial[i]);
   if(dirty)form.dataset.recordDirty='true';else delete form.dataset.recordDirty;
   unlocked.disabled=saving||profession.value!=='Engineer';
   for(const s of squads)s.power.disabled=saving||s.type.value==='none';
   reset.disabled=blocked||saving||!dirty;save.disabled=blocked||saving||!dirty;open.disabled=saving;
  }
  form.oninput=form.onchange=update;update();
  form.onsubmit=async e=>{
   e.preventDefault();if(!alive()||saving||blocked||!form.isConnected)return;
   const data={};
   try{
    for(const {input,key,label,max,was} of numbers)if(input.value!==was){
     data[key]=!input.value&&key!=='coupons'&&key!=='totalHeroPower'?null:wholeNumber(input.value,label,{max,min:key==='totalHeroPower'?1:0});
    }
    if(profession.value!==current.profession&&current.profession)data.profession=profession.value;
    const win=profession.value==='Engineer'&&unlocked.value==='yes';
    if(win!==Boolean(current.winWinUnlocked))data.winWinUnlocked=win;
    if(squads.some(s=>s.type.value+'/'+s.power.value!==s.was))data.squads=squads.map(({type,power},i)=>type.value==='none'?null:{type:type.value,power:powerFromMillions(power.value,'Squad '+(i+1))});
   }catch(err){status.textContent=err.message;return;}
   if(!Object.keys(data).length)return;
   saving=true;form.dataset.recordSaving='true';inputs.forEach(n=>n.disabled=true);update();status.textContent='Saving…';
   try{
    const result=await call({action:'save-review',operation:'member-preview-save',playerKey,revision:current.revision,data});
    if(!alive()||!form.isConnected)return;
    if(result?.allowed===false||(result?.playerKey&&result.playerKey!==playerKey))return deny();
    if(result?.error==='invalid_details'){status.textContent='Check the Passport values and try again.';return;}
    if(result?.allowed!==true||result.ok!==true||result.playerKey!==playerKey||!result.current||!Number.isSafeInteger(result.current.revision)||result.current.revision<=current.revision)throw Error();
    delete form.dataset.recordDirty;
    const fresh=editor(result.current,name,open);
    form.replaceWith(fresh);fresh.querySelector('.mp-status').textContent='Passport saved for '+name+'.';
    onSaved(result.current);
   }catch{
    if(!alive()||!form.isConnected)return;
    blocked=true;status.textContent='Save unconfirmed. Copy your changes before reloading. ';
    status.append(button('Reload Passport',load));
   }finally{
    delete form.dataset.recordSaving;saving=false;inputs.forEach(n=>n.disabled=false);update();
   }
  };
  return form;
 }
 return load();
}

// One read model for the Alliance Hub and its existing player profile dialog.
// Keep view.alliance.log names intact. params carries target before origin.
const limit=25;
export function locationText(raw){
 const [server,point]=String(raw).split('|');
 if(!/^\d+\|\d+$/.test(raw)||point<1||point>1000000)return '—';
 return '#'+server+' ('+((point-1)%1000)+','+Math.floor((point-1)/1000)+')';
}
export function warRequest({playerKey,offset,sort,descending,query,attacker,defender,location,type}){
 const input={action:'hub-content-list',kind:'nvsp-war-logs',alliance:'NvSP',limit,offset,sort,descending};
 if(playerKey!==undefined){
  if(typeof playerKey!=='string'||!playerKey.trim())throw Error('Missing player key');
  input.playerKey=playerKey;
 }
 for(const [key,value] of Object.entries({query,attacker,defender,location,type})){
  if(value?.trim())input[key]=key==='type'?Number(value):value.trim();
 }
 return input;
}
export function targetLabel(log){
 if(log.params.length===7)return ({100281:'Iron Mine',100317:'Farmland',129027:'Gold Mine'})[log.params[4]];
 if(log.type===60&&log.code==='455064')return 'Base · Attacker won';
 if(log.type===61&&log.code==='455065')return 'Base · Attacker lost';
}
export function eventSides({params,attackerKey,defenderKey}){
 const [from,name,to,target]=params;
 return [[from,name,locationText(params.at(-1)),attackerKey],[to,target,locationText(params.at(-2)),defenderKey]];
}
const el=(tag,text,style)=>{
 const node=document.createElement(tag);
 if(text!==undefined)node.textContent=text;
 if(style)node.className=style;
 return node;
};
function button(label,run){
 const node=el('button',label);node.type='button';node.onclick=run;
 return node;
}
function literal(tag,text){
 const node=el(tag,text);node.translate=false;node.dir='auto';return node;
}
export function mountWarLogs(root,{call,openPlayer,playerKey}){
 let revision=0,offset=0,more=false;
 const pane=el('div',undefined,'war-ledger'),fields=el('div',undefined,'war-fields'),filters={};
 const notes=el('p','Only observed events. Profile links match a unique name and alliance tag.','war-notes');
 const status=el('span'),page=el('span'),list=el('div',undefined,'war-list'),bar=el('div',undefined,'war-bar');
 status.setAttribute('role','status');
 const defaults={query:'',attacker:'',defender:'',location:'',type:'',sort:'time',descending:true};
 let applied={...defaults};
 const search=button('Search',submit),reset=button('Reset',resetAll),retry=button('Try Again',()=>load(offset));
 const back=button('Previous',()=>load(Math.max(0,offset-limit))),next=button('Next',()=>load(offset+limit));
 const direction=button('↓',()=>{
  if(!valid())return;
  applied.descending=!applied.descending;setDirection();submit();
 });
 function setDirection(){
  direction.textContent=applied.descending?'↓':'↑';
  direction.title=applied.descending?'Ascending':'Descending';
  direction.setAttribute('aria-label',direction.title);
 }
 function field(name,label,control=el('input')){
  const wrap=el('label');wrap.append(el('span',label),control);fields.append(wrap);filters[name]=control;
  if(name!=='sort'){
   control.type='search';control.maxLength=80;control.autocomplete='off';
   control.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)submit();};
  }
 }
 field('query','Player or alliance');
 field('attacker','Attacker');field('defender','Defender');field('location','Location');
 filters.location.placeholder='1616 / 503,427';
 field('type','Type');filters.type.pattern='[0-9]{1,3}';filters.type.inputMode='numeric';filters.type.placeholder='60';
 const sort=el('select');
 for(const [value,label] of Object.entries({time:'Server time',attacker:'Attacker',defender:'Defender',atkTag:'Attacking alliance',defTag:'Defending alliance',origin:'Origin',target:'Target'})){
  const option=el('option',label);option.value=value;sort.append(option);
 }
 field('sort','Sort by',sort);sort.onchange=submit;setDirection();
 const actions=el('div',undefined,'war-actions');actions.append(direction,search,reset);fields.append(actions);
 search.className='war-primary';retry.hidden=true;next.disabled=back.disabled=true;
 bar.append(status,retry,page,back,next);pane.append(notes,fields,bar,list);root.replaceChildren();
 if(!playerKey)root.append(el('h1','War logs'));
 root.append(pane);
 function valid(){return filters.type.reportValidity();}
 function submit(){
  if(!valid())return;
  for(const [key,control] of Object.entries(filters))applied[key]=control.value;
  return load(0);
 }
 function resetAll(){
  applied={...defaults};
  for(const [key,control] of Object.entries(filters))control.value=defaults[key];
  setDirection();return load(0);
 }
 function entry(log){
  const row=el('div',undefined,'war-event');
  const stamp=new Date(Number(log.time)-7200000).toISOString();
  const when=el('div');when.append(el('small','Server time'),literal('time',stamp.slice(0,10)+' '+stamp.slice(11,19)));
  row.append(when);
  const sides=eventSides(log);
  for(const [i,[alliance,name,position,key]] of sides.entries()){
   const side=el('div'),identity=literal('bdi',(alliance?'['+alliance+'] ':'')+name);
   side.append(el('small',i?'Defender':'Attacker'));
   if(key&&key!==playerKey){
    const link=button('',()=>openPlayer({key,name,alliance}));
    link.className='war-player';link.append(identity);side.append(link);
   }else side.append(identity);
   const pos=literal('span',position);pos.dir='ltr';side.append(pos);row.append(side);
  }
  const event=el('div');event.append(el('small','Type'),literal('code',String(log.type)));
  const label=targetLabel(log);
  if(label)event.prepend(el('strong',label));
  if(log.code)event.append(literal('span','code '+log.code));
  if(log.params.length===7)event.append(literal('span','params[4] '+log.params[4]));
  const info=el('details');
  info.append(literal('summary', 'view.alliance.log'),literal('code',JSON.stringify({
   uuid:log.uuid,time:log.time,type:log.type,code:log.code,icon:log.icon,params:log.params,trans:log.trans
  })));
  row.append(event,info);
  return row;
 }
 async function load(start){
  const seq=++revision;
  next.disabled=back.disabled=true;retry.hidden=true;status.textContent='Loading…';list.setAttribute('aria-busy','true');
  const active=()=>seq===revision&&pane.isConnected&&(!playerKey||pane.closest('dialog')?.open);
  try{
   const data=await call(warRequest({...applied,playerKey,offset:start}));
   if(!active())return;
   if(data?.allowed===false)throw Error('Access denied');
   if(data?.allowed!==true||!Array.isArray(data?.logs)||typeof data.hasMore!=='boolean')throw Error();
   // Never display another profile's rows if an older endpoint ignores playerKey.
   if(playerKey&&data.logs.some(row=>![row.attackerKey,row.defenderKey].includes(playerKey)))throw Error('Profile mismatch');
   const rows=data.logs.map(entry);
   list.replaceChildren(...rows);more=data.hasMore;offset=start;
   page.textContent=rows.length?(offset+1)+'–'+(offset+rows.length):'';
   status.textContent=rows.length?'':'No results';
   back.disabled=!offset;next.disabled=!more;
  }catch(error){
   if(!active())return;
   list.replaceChildren();page.textContent='';offset=start;
   const denied=[401,403].includes(error?.status)||/forbidden|denied|unauthorized|permission/i.test(error?.message);
   status.textContent=denied?'NvSP leadership access is required.':'Could not load war logs.';
   retry.hidden=!!denied;
  }finally{if(active())list.removeAttribute('aria-busy');}
 }
 return {open:()=>load(offset),close(){revision++;list.replaceChildren();page.textContent='';status.textContent='';}};
}

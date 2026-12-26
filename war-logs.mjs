// One read model for the Alliance Hub and its existing player profile dialog.
// Keep view.alliance.log names intact. params carries target before origin.
const limit=25;
let eventSequence=0;
export function locationText(raw){
 const [server,point]=String(raw).split('|');
 if(!/^\d+\|\d+$/.test(raw)||point<1||point>1000000)return '—';
 return '#'+server+' ('+((point-1)%1000)+','+Math.floor((point-1)/1000)+')';
}
export function warRequest({playerKey,offset,sort,descending,query,attacker,defender,location,type,hitKind,direction}){
 const input={action:'hub-content-list',kind:'nvsp-war-logs',alliance:'NvSP',limit,offset,sort,descending};
 if(playerKey!==undefined){
  if(typeof playerKey!=='string'||!playerKey.trim())throw Error('Missing player key');
  input.playerKey=playerKey;
 }
 for(const [key,value] of Object.entries({query,attacker,defender,location,type,hitKind,direction})){
  if(value?.trim())input[key]=key==='type'?Number(value):value.trim();
 }
 return input;
}
// alliance_record_tips_{type}. Results are always from NvSP's perspective.
const hits={
 60:['base','Victory'],61:['base','Defeat'],68:['base','Heavy losses'],69:['base','Defense held'],
 72:['rally','Heavy losses'],73:['rally','Defense held'],76:['tile','Victory'],77:['tile','Defeat'],
 78:['tile','Heavy losses'],79:['tile','Defense held']
};
const tiles={100281:'Iron Mine',100317:'Farmland',129027:'Gold Mine'};
export function describeHit(log){
 const [kind,outcome]=hits[log.type]||['unknown','Unknown result'];
 const label=kind==='tile'?tiles[log.params[4]]||'Resource tile':
  kind==='rally'?'Base rally':kind==='base'?'Base attack':'Unknown hit';
 return {kind,label,outcome,incoming:log.params[2]==='NvSP',positive:outcome==='Victory'||outcome==='Defense held'};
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
function literal(tag,text,style){
 const node=el(tag,text,style);node.translate=false;node.dir='auto';return node;
}
export function mountWarLogs(root,{call,openPlayer,playerKey}){
 let revision=0,offset=0,more=false;
 const pane=el('div',undefined,'war-ledger'),fields=el('div',undefined,'war-fields'),filters={};
 const status=el('span'),page=el('span'),list=el('div',undefined,'war-list'),bar=el('div',undefined,'war-bar');
 status.setAttribute('role','status');
 const defaults={query:'',attacker:'',defender:'',location:'',hitKind:'',direction:'',sort:'time',descending:true};
 let applied={...defaults},timer;
 const search=button('Search',submit),reset=button('Reset',resetAll),retry=button('Try Again',()=>load(offset));
 const back=button('Previous',()=>load(Math.max(0,offset-limit))),next=button('Next',()=>load(offset+limit));
 const order=button('↓',()=>{applied.descending=!applied.descending;setOrder();submit();});
 function setOrder(){
  order.textContent=applied.descending?'↓':'↑';
  order.title=applied.descending?'Ascending':'Descending';
  order.setAttribute('aria-label',order.title);
 }
 const extra=el('div',undefined,'war-extra'),toggle=button('',()=>{
  extra.hidden=!extra.hidden;toggle.setAttribute('aria-expanded',String(!extra.hidden));
 });
 toggle.append(el('span','More filters'));toggle.setAttribute('aria-expanded','false');extra.hidden=true;
 const badge=literal('b','');toggle.append(badge);
 function field(host,name,label,choices){
  const control=el(choices?'select':'input'),wrap=el('label',undefined,'war-'+name);
  wrap.append(el('span',label),control);host.append(wrap);filters[name]=control;
  if(choices){
   for(const [value,title] of choices){
    const option=el('option',title);option.value=value;control.append(option);
   }
   control.value=defaults[name];control.onchange=submit;
  }else{
   control.type='search';control.maxLength=80;control.autocomplete='off';
   control.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)submit();};
   control.oninput=e=>{clearTimeout(timer);revision++;next.disabled=back.disabled=true;if(!e.isComposing)timer=setTimeout(submit,350);};
  }
 }
 field(fields,'query','Player or alliance');filters.query.placeholder='Search players or alliances';
 field(fields,'hitKind','Hit type',[['','All hits'],['base','Base attack'],['rally','Base rally'],['tile','All resource tiles'],...Object.entries(tiles)]);
 field(fields,'direction','Direction',[['','Both'],['incoming','Incoming'],['outgoing','Outgoing']]);
 const actions=el('div',undefined,'war-actions');actions.append(toggle,reset);fields.append(actions);
 field(extra,'attacker','Attacker');field(extra,'defender','Defender');field(extra,'location','Location');
 filters.location.placeholder='1616 / 503,427';
 field(extra,'sort','Sort by',Object.entries({time:'Server time',attacker:'Attacker',defender:'Defender',atkTag:'Attacking alliance',defTag:'Defending alliance',origin:'Origin',target:'Target'}));
 setOrder();extra.append(order,search);search.className='war-primary';
 retry.hidden=true;next.disabled=back.disabled=true;
 bar.append(status,retry,page,back,next);root.replaceChildren();
 if(!playerKey){
  const mast=el('header',undefined,'war-mast');
  mast.append(el('h1','War logs'),el('span','Only observed battles are shown.'));pane.append(mast);
 }
 pane.append(fields,extra,bar,list);root.append(pane);
 function submit(){
  clearTimeout(timer);
  for(const [key,control] of Object.entries(filters))applied[key]=control.value;
  badge.textContent=String(['attacker','defender','location','sort'].filter(k=>applied[k]!==defaults[k]).length||'');
  return load(0);
 }
 function resetAll(){
  applied={...defaults};
  for(const [key,control] of Object.entries(filters))control.value=defaults[key];
  setOrder();return submit();
 }
 function entry(log){
  const {kind,label,outcome,incoming,positive}=describeHit(log);
  const row=el('article',undefined,'war-event war-'+kind);
  const stamp=new Date(Number(log.time)-7200000).toISOString();
  const title=el('div',undefined,'war-hit'),copy=el('div');
  copy.append(el('strong',label),el('small',incoming?'Incoming':'Outgoing'));
  const mark=el('i',undefined,'war-mark');mark.setAttribute('aria-hidden','true');
  title.append(mark,copy);row.append(title);
  const details=el('div',undefined,'war-details');details.hidden=true;
  const sides=eventSides(log);
  for(const [i,[alliance,name,position,key]] of sides.entries()){
   const side=el('div',undefined,i?'war-to':'war-from'),identity=literal('bdi',(alliance?'['+alliance+'] ':'')+name);
   side.append(el('small',i?'Defender':'Attacker'));
   if(key&&key!==playerKey){
    const link=button('',()=>openPlayer({key,name,alliance}));
    link.className='war-player';link.append(identity);side.append(link);
   }else side.append(identity);
   const pos=literal('span',position);pos.dir='ltr';side.append(pos);row.append(side);
  }
  const result=el('div',undefined,'war-result');
  result.append(literal('small','NvSP'),el('span',outcome==='Defeat'?'Battle lost':outcome,positive?'war-win':kind==='unknown'?'':'war-loss'));
  const time=literal('time',stamp.slice(11,19));time.dir='ltr';
  const date=el('div',undefined,'war-time');date.append(el('small','Server time'),time);
  const expand=button('',()=>{
   details.hidden=!details.hidden;
   expand.setAttribute('aria-expanded',String(!details.hidden));
   if(!details.hidden&&!details.children.length){
    const packet=el('details');
    packet.append(el('summary','Packet details'),literal('pre',JSON.stringify({
     uuid:log.uuid,time:log.time,type:log.type,code:log.code,icon:log.icon,params:log.params,trans:log.trans
    },null,2)));
    details.append(literal('time',stamp.slice(0,23).replace('T',' ')),el('span','Profile links are inferred from a unique name and alliance tag.'),packet);
   }
  });
  expand.className='war-expand';expand.setAttribute('aria-label','Battle details');expand.setAttribute('aria-expanded','false');
  const id='war-event-'+(++eventSequence);
  details.id=id;row.id=id+'-row';time.id=id+'-time';copy.id=id+'-kind';
  expand.setAttribute('aria-controls',id);
  expand.setAttribute('aria-describedby',copy.id+' '+time.id);
  row.append(result,date,expand,details);return row;
 }
 async function load(start){
  const seq=++revision;
  next.disabled=back.disabled=true;retry.hidden=true;retry.onclick=()=>load(start);status.textContent='Loading…';list.setAttribute('aria-busy','true');
  const active=()=>seq===revision&&pane.isConnected&&(!playerKey||pane.closest('dialog')?.open);
  try{
   if(!active())return;
   const data=await call(warRequest({...applied,playerKey,offset:start}));
   if(!active())return;
   if(data?.allowed===false)throw Error('Access denied');
   if(data?.allowed!==true||!Array.isArray(data?.logs)||typeof data.hasMore!=='boolean')throw Error();
   // Never display another profile's rows if an older endpoint ignores playerKey.
   if(playerKey&&data.logs.some(row=>![row.attackerKey,row.defenderKey].includes(playerKey)))throw Error('Profile mismatch');
   const rows=[];
   let previous='';
   for(const log of data.logs){
    const day=new Date(Number(log.time)-7200000).toISOString().slice(0,10);
    if(previous!==day)rows.push(literal('div',day,'war-day'));
    previous=day;rows.push(entry(log));
   }
   list.replaceChildren(...rows);more=data.hasMore;offset=start;
   page.textContent=rows.length?(offset+1)+'–'+(offset+data.logs.length):'';
   status.textContent=rows.length?'':'No results';
   back.disabled=!offset;next.disabled=!more;
  }catch(error){
   if(!active())return;
   const prior=list.children.length>0;
   const denied=[401,403].includes(error?.status)||/forbidden|denied|unauthorized|permission/i.test(error?.message);
   if(denied||!prior||error?.message==='Profile mismatch'){
    list.replaceChildren();page.textContent='';offset=start;
   }else{
    status.textContent='Showing previous results.';retry.hidden=false;retry.onclick=()=>load(start);return;
   }
   status.textContent=denied?'NvSP leadership access is required.':'Could not load war logs.';
   retry.hidden=!!denied;
  }finally{if(active())list.removeAttribute('aria-busy');}
 }
 return {open:()=>load(offset),close(){clearTimeout(timer);revision++;list.replaceChildren();page.textContent='';status.textContent='';}};
}

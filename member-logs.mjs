// view.alliance.log page 2. Approval and removal put the member first,
// while rank changes put the officer first. Keep packet names as recorded.
import {customRange,el,literal,button} from './war-logs.mjs?v=7';
const kinds=new Map([[39,['joined','Joined alliance']],[40,['left','Left alliance']],
 [41,['removed','Removed from alliance']],[43,['promoted','Promoted']],[44,['demoted','Demoted']]]);
const limit=25,dayMs=86400000,serverOffset=7200000;
export function memberEvent({type,params,time}){
 const [kind,label]=kinds.get(type)??[];
 const ranks=type===43||type===44;
 if(!kind||!Array.isArray(params)||params.length!==(ranks?4:type===40?1:2))throw Error('Unexpected event');
 return {kind,label,member:params[ranks?1:0],actor:type===40?null:params[ranks?0:1],
  rank:ranks?'R'+params[2]+' → R'+params[3]:null,stamp:new Date(time-serverOffset).toISOString()};
}
function periodBounds(value,range){
 if(value==='custom')return range.read();
 if(!value)return {};
 const now=Date.now(),today=Math.floor((now-serverOffset)/dayMs)*dayMs+serverOffset;
 if(value==='yesterday')return {startMs:today-dayMs,endMs:today};
 return {startMs:value==='today'?today:now-Number(value)*dayMs,endMs:now+1};
}
export function mountMemberLogs(root,{call,openPlayer,playerKey}){
 if(playerKey!==undefined&&(typeof playerKey!=='string'||!playerKey.trim()))throw Error('Missing player key');
 const pane=el('div',undefined,'war-ledger member-ledger'),fields=el('div',undefined,'war-fields');
 const list=el('div',undefined,'war-list'),bar=el('div',undefined,'war-bar');
 const page=el('span'),status=el('span'),retry=button('Try Again',()=>load(offset));
 const prev=button('Previous',()=>load(Math.max(0,offset-limit))),next=button('Next',()=>load(offset+limit));
 let timer,revision=0,offset=0,applied=null,dirty=true;
 const active=()=>pane.isConnected&&(!playerKey||pane.closest('dialog')?.open);
 function markDirty(){
  clearTimeout(timer);revision++;dirty=true;prev.disabled=next.disabled=retry.hidden=true;
  list.removeAttribute('aria-busy');status.textContent=list.children.length?'Showing previous results.':'';
 }
 function field(name,options){
  const label=el('label'),control=el(options?'select':'input');
  if(name==="Period")label.className="war-period";
  if(name==="Sort by")label.className="war-sort";
  label.append(el('span',name),control);fields.append(label);
  if(options){
   for(const [key,text] of options){const option=el('option',text);option.value=String(key);control.append(option);}
   control.value='';control.onchange=submit;
  }else{
   control.type='search';control.maxLength=100;control.autocomplete='off';
   control.oninput=e=>{markDirty();if(!e.isComposing)timer=setTimeout(submit,350);};
   control.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();submit();}};
  }
  return control;
 }
 const query=field('Search members or officers');
 const role=field('Player',[['','Search either player'],['member','Member'],['actor','Officer']]);
 const type=field('Event type',[['','All events'],...Array.from(kinds,([id,[,label]])=>[id,label])]);
 const period=field('Period',[['','All dates'],['custom','Custom range'],['today','Today'],['yesterday','Yesterday'],['1','Last 24 hours'],['7','Last 7 days'],['30','Last 30 days']]);
 const range=customRange(period,markDirty,submit);
 const order=field('Sort by',[['','Newest first'],['asc','Oldest first']]);
 const actions=el('div',undefined,'war-actions'),search=button('Search',submit);
 search.className='war-primary';actions.append(search,button('Reset',()=>{clear();return submit();}));fields.append(actions);
 if(!playerKey){
  const mast=el('header',undefined,'war-mast');
  mast.append(el('h1','Member logs'),el('span','Only observed membership changes are shown.'));pane.append(mast);
 }
 status.setAttribute('role','status');bar.append(status,retry,page,prev,next);
 pane.append(fields,range.row,bar,list,el('small','Member links use unique roster name matches.'));root.replaceChildren(pane);
 function clear(){
  for(const input of [query,role,type,period,order])input.value='';
  range.reset();offset=0;applied=null;dirty=true;
 }
 function submit(){
  markDirty();
  const bounds=periodBounds(period.value,range);
  if(!bounds)return;
  applied={action:'hub-content-list',kind:'nvsp-member-logs',alliance:'NvSP',limit,descending:order.value!=='asc',...bounds};
  if(playerKey)applied.playerKey=playerKey;
  if(query.value.trim())applied[role.value||'query']=query.value.trim();
  if(type.value)applied.type=Number(type.value);
  dirty=false;offset=0;return load(0);
 }
 function render(log,event){
  const row=el('article',undefined,'member-event');
  row.setAttribute('data-kind',event.kind);
  function cell(style,caption,content){
   const block=el('div',undefined,'member-'+style);
   block.append(el('small',caption),content);row.append(block);
  }
  function person(name,key){
   const identity=literal('bdi',name||'—');
   if(!name||!key||key===playerKey)return identity;
   const link=button('',()=>openPlayer({key,name,alliance:'NvSP'}));
   link.className='war-player';link.append(identity);return link;
  }
  cell('kind','Event',el('span',event.label));
  cell('person','Member',person(event.member,log.memberKey));
  if(event.actor)cell('actor',log.type===39?'Approved by':'Changed by',person(event.actor,log.actorKey));
  if(event.rank){const ranks=literal('bdi',event.rank);ranks.dir='ltr';cell('rank','Member rank',ranks);}
  const clock=literal('time',event.stamp.slice(11,19));clock.dir='ltr';
  cell('time','Server time',clock);return row;
 }
 async function load(start){
  const seq=++revision,current=()=>seq===revision&&active();
  if(!current())return;
  prev.disabled=next.disabled=retry.hidden=true;retry.onclick=()=>load(start);
  status.textContent='Loading…';list.setAttribute('aria-busy','true');
  try{
   const data=await call({...applied,offset:start});
   if(!current())return;
   if(data?.allowed===false)throw Error('Access denied');
   if(data?.allowed!==true||!Array.isArray(data.logs)||!Number.isSafeInteger(data.total)||typeof data.hasMore!=='boolean')throw Error('Unavailable');
   if(playerKey&&data.logs.some(r=>r.memberKey!==playerKey&&r.actorKey!==playerKey))throw Error('Access denied');
   const rows=[];let previous='';
   for(const log of data.logs){
    const event=memberEvent(log),day=event.stamp.slice(0,10);
    if(day!==previous)rows.push(literal('div',day,'war-day'));
    previous=day;rows.push(render(log,event));
   }
   list.replaceChildren(...rows);offset=start;page.replaceChildren();
   if(rows.length)page.append(literal('bdi',(start+1)+'–'+(start+data.logs.length)+' '),el('span','of'),literal('bdi',' '+data.total.toLocaleString()));
   status.textContent=rows.length?'':'No matching events';
   prev.disabled=!start;next.disabled=!data.hasMore;
  }catch(error){
   if(!current())return;
   if([401,403].includes(error?.status)||/forbidden|denied|unauthorized|permission/i.test(error?.message)){
    clear();list.replaceChildren();page.replaceChildren();status.textContent='NvSP leadership access is required.';return;
   }
   status.textContent=list.children.length?'Showing previous results.':'Could not load member logs.';retry.hidden=false;
  }finally{if(current())list.removeAttribute('aria-busy');}
 }
 return {open:()=>dirty?submit():load(offset),close(){clearTimeout(timer);revision++;list.replaceChildren();page.replaceChildren();status.textContent='';}};
}

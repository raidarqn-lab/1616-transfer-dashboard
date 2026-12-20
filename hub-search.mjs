import {createDirectoryLookup} from './directory-lookup.mjs?v=1';
import {rosterIdentity} from './roster-photo.mjs?v=2';

// Navigation comes from the authorized sidebar, including its translated tab labels.
const normalize=value=>String(value??'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export function ranked(items,query){
 const q=normalize(query);
 if(!q)return items;
 return items.map(item=>{
  const name=normalize(item.name),all=normalize(name+' '+(item.keywords||''));
  const score=name===q?0:name.startsWith(q)?1:name.includes(q)?2:all.includes(q)?3:q.split(' ').every(word=>all.includes(word))?4:5;
  return {item,score};
 }).filter(hit=>hit.score<5).sort((a,b)=>a.score-b.score).map(hit=>hit.item);
}
// Use the same bounded lookup as All Players, independent of that page's
// filters. Keep numeric ID lookups on the identity matcher.
export async function searchDirectoryPlayers(call,query){
 const request={action:'player-search',query};
 if(/^\d+$/.test(query))return call(request);
 const result=await call({...request,browse:true,directoryView:true,page:0,pageSize:50,
  sort:'name',filter:{mode:'all',children:[]}});
 if(!Array.isArray(result?.players)||result.error)throw Error('Player search unavailable.');
 return result.players;
}
// Keep authorized alias and former-name matches even if the current name differs.
export function playerHits(players,query){
 const q=normalize(query);
 const score=({name,retiredName})=>{
  const current=normalize(retiredName||name);
  if(retiredName&&normalize(name)===q)return 0;
  if(!q)return 0;
  return current===q?0:current.startsWith(q)?1:current.includes(q)?2:3;
 };
 return players.filter(player=>player?.key&&player.name).sort((a,b)=>score(a)-score(b));
}
export function readPins(raw,tools){
 try{
  const ids=JSON.parse(raw);
  if(Array.isArray(ids)){
   const routes=ids.map(id=>id==='admin/lw-field-legend'?'lw-field-legend/':id);
   return [...new Set(routes)].filter(id=>tools.some(tool=>tool.id===id)).slice(0,4);
  }
 }catch{}
 return [];
}
export function guideItems(book,language){
 const items=[];
 for(const topic of ['train','pvp']){
  const text=book.translations[language][topic];
  for(const [index,part] of text.split(/^## /m).slice(1).entries()){
   const [name,...body]=part.split('\n');
   items.push({topic,index,name:name.trim(),keywords:body.join(' ').replaceAll('{cooldownDays}','')});
  }
 }
 return items;
}
const tr=text=>window.NovaHubI18n?.t(text)??text;
function node(tag,text){
 const element=document.createElement(tag);
 if(text!=null)element.textContent=text;
 if(tag==='button')element.type='button';
 return element;
}
export function setupHubSearch({uid,searchPlayers,prepareRecord,events}){
 const byId=id=>document.getElementById(id);
 const trigger=byId('hub-search'),dialog=byId('hub-finder'),input=byId('hub-query');
 const rail=byId('hub-sidebar'),favourites=byId('hub-favourites'),results=byId('hub-hits');
 const key='nova-hub-pins:'+uid;
 const availableTools=()=>[...rail.querySelectorAll('.hub-nav-group [data-hub-view],.hub-nav-group [data-hub-shortcut]')].filter(link=>!link.hidden&&!link.closest('.hub-nav-group').hidden).map(link=>{
  const {hubView,hubShortcut,hubTab}=link.dataset,view=hubView||hubShortcut;
  const group=link.closest('.hub-nav-group').querySelector('[data-hub-group]');
  const label=el=>window.NovaHubI18n?.attributeSource(el,'aria-label')||el.getAttribute('aria-label');
  return {id:view+'/'+(hubTab||''),link,group:label(group),title:label(link),view};
 });
 const lookup=createDirectoryLookup();
 let tools=availableTools();
 const rules=tools.find(tool=>tool.id==='trains/Rules');
 const people=byId('hub-find-players'),toolsButton=byId('hub-find-tools');
 let pins=[],timer,version=0,book,playerMode=true;
 try{pins=readPins(localStorage.getItem(key),tools);}catch{}
 window.addEventListener('nova-navigation-updated',()=>{
  tools=availableTools();
  try{pins=readPins(localStorage.getItem(key),tools);}catch{}
  paintPins();
  if(dialog.open&&!playerMode)search();
 });
 function navigate(tool,guide,eventId){
  if(dialog.open)dialog.close();
  if(guide)tool.link.dataset.guide=guide;
  if(eventId)tool.link.dataset.eventId=eventId;
  try{tool.link.click();}finally{delete tool.link.dataset.guide;delete tool.link.dataset.eventId;}
 }
 function paintPins(){
  favourites.hidden=!pins.length;
  favourites.replaceChildren(node('small','Favourites'));
  for(const id of pins){
   const tool=tools.find(row=>row.id===id),button=node('button');
   const icon=tool.link.querySelector('svg')?.cloneNode(true);
   if(icon)button.append(icon);
   button.append(node('span',tool.title));
   button.onclick=()=>navigate(tool);
   favourites.append(button);
  }
 }
 function toolsList(){
  const aliases={pvp:'DS CS PvP',guidelines:'alliance rules',vs:'scores',trains:'train',winwin:'winwin'};
  return tools.map(tool=>({...tool,name:tr(tool.title),keywords:[tool.group,tr(tool.group),tool.title,tool.view,aliases[tool.view]].join(' ')}));
 }
 function addHit(list,name,hint,action,tool){
  const row=node('div'),button=node('button');
  button.dataset.hit='';
  button.append(typeof name==='string'?node('span',name):name);
  if(hint)button.append(node('small',hint));
  button.onclick=action;
  row.append(button);
  if(tool){
   const pin=node('button');
   pin.className='hub-pin';
   const update=()=>{
    const active=pins.includes(tool.id);
    pin.textContent=active?'★':'☆';
    pin.title=tr(active?'Unpin':'Pin')+' · '+name;
    pin.setAttribute('aria-label',pin.title);
    pin.setAttribute('aria-pressed',String(active));
    pin.disabled=!active&&pins.length>=4;
   };
   pin.onclick=()=>{
    pins=pins.includes(tool.id)?pins.filter(id=>id!==tool.id):[...pins,tool.id];
    try{localStorage.setItem(key,JSON.stringify(pins));}catch{}
    paintPins();update();
    for(const other of list.querySelectorAll('.hub-pin'))other.disabled=pins.length>=4&&other.getAttribute('aria-pressed')==='false';
   };
   update();row.append(pin);
  }
  list.append(row);
 }
 function search(){
  clearTimeout(timer);
  const request=++version,q=input.value.trim();
  let opening=false;
  const current=()=>request===version&&dialog.open;
  results.replaceChildren();results.scrollTop=0;
  const status=byId('hub-hit-status');
  const list=node('section');
  results.append(list);
  if(playerMode){
   if(Array.from(q).length<2){status.textContent=tr('Enter at least two characters.');return;}
   status.textContent=tr('Loading…');
   timer=setTimeout(async()=>{
    try{
     const data=await lookup(q,current,()=>searchPlayers(q));
     if(!current())return;
     const hits=playerHits(data,q);
     status.textContent=hits.length?'':tr('No players found.');
     for(const person of hits){
      const hint=[person.retiredName&&person.name,person.alliance,person.server].filter(Boolean).join(' · ');
      // Keep edits and every profile lookup bound to the original directory record.
      const identity={name:person.retiredName||person.name,avatarUrl:person.avatarUrl?.startsWith?.('data:')?person.avatarUrl:null};
      addHit(list,rosterIdentity(identity,{protectName:true}),hint,async event=>{
       const button=event.currentTarget;
       if(!current()||button.disabled||opening)return;
       opening=true;button.disabled=true;status.textContent=tr('Loading…');
       try{
        const open=await prepareRecord(person);
        if(!current())return;
        if(!open){opening=false;button.disabled=false;status.textContent='';return;}
        dialog.close();
        open();
       }catch{if(current()){opening=false;button.disabled=false;status.textContent=tr('Try again');}}
      });
     }
    }catch{
     if(current()){status.textContent=tr('Player search unavailable.');addHit(list,tr('Try again'),'',search);}
    }
   },160);
   return;
  }
  const matches=ranked(toolsList(),q);
  if(!q)matches.sort((a,b)=>Number(pins.includes(b.id))-Number(pins.includes(a.id)));
  if(matches.length)list.append(node('h3',tr('Tools')));
  for(const tool of matches)addHit(list,tool.name,tr(tool.group),()=>navigate(tool),tool);
  let pending=0;
  const refresh=()=>{status.textContent=pending?tr('Loading…'):results.querySelector('[data-hit]')?'':tr('No results');};
  if(q.length<2){refresh();return;}
  function group(title,load){
   const section=node('section');
   results.append(section);
   pending++;
   return async()=>{
    const add=(...args)=>{
     if(!section.childElementCount)section.append(node('h3',tr(title)));
     addHit(section,...args);
    };
    try{const render=await load();if(current())render(add);}
    catch{if(current())add(tr('Try again'),tr(title),search);}
    finally{pending--;if(current())refresh();}
   };
  }
  const guides=group('Rules',async()=>{
   if(!book){
    const response=await fetch('./member-guides.json',{cache:'no-cache',signal:AbortSignal.timeout(10000)});
    if(!response.ok)throw Error();
    book=await response.json();
   }
   const language=window.NovaHubI18n?.language||'en';
   const rows=guideItems(book,language).map(row=>{
    const label=tr(row.topic==='train'?'Train rules':'DS / CS rules');
    return {...row,label,keywords:label+' '+row.keywords};
   });
   return add=>ranked(rows,q).slice(0,8).forEach(row=>add(row.name,row.label,()=>navigate(rules,row.topic+'/'+row.index)));
  });
  const schedule=group('Events',async()=>{
   const rows=(await events()).map(item=>({name:item.title,keywords:[item.body,item.payload?.category,item.startsAt].join(' '),item}));
   const tool=tools.find(item=>item.view==='events');
   return add=>ranked(rows,q).slice(0,8).forEach(({name,item})=>add(name,item.startsAt?item.startsAt.slice(0,16).replace('T',' ')+' UTC':'',()=>navigate(tool,null,String(item.id))));
  });
  refresh();
  timer=setTimeout(()=>{guides();schedule();},230);
 }
 if(!/Mac|iPhone|iPad/.test(navigator.platform))trigger.querySelector('kbd').textContent='Ctrl K';
 function chooseMode(players){
  playerMode=players;
  people.setAttribute('aria-pressed',String(players));
  toolsButton.setAttribute('aria-pressed',String(!players));
  input.placeholder=players?'Player name':'Tools, rules and events';
  input.setAttribute('aria-label',players?'Search players':'Tools, rules and events');
  input.value='';input.focus();search();
 }
 people.onclick=()=>playerMode?input.focus():chooseMode(true);
 toolsButton.onclick=()=>playerMode?chooseMode(false):input.focus();
 trigger.disabled=false;
 trigger.onclick=()=>{
  if(document.querySelector('dialog[open]'))return;
  if(!byId('hub-shade').hidden)byId('hub-dismiss').click();
  dialog.showModal();chooseMode(true);
 };
 dialog.onclose=()=>{version++;clearTimeout(timer);results.replaceChildren();input.value='';};
 byId('hub-search-close').onclick=()=>dialog.close();
 input.oninput=search;
 dialog.onkeydown=event=>{
  if(event.isComposing)return;
  const hits=[...results.querySelectorAll('[data-hit]:enabled')];
  if(event.key==='Enter'&&event.target===input){event.preventDefault();hits[0]?.click();}
  if(['ArrowUp','ArrowDown'].includes(event.key)){
   event.preventDefault();
   const index=hits.indexOf(event.target);
   (hits[index+(event.key==='ArrowDown'?1:-1)]||input).focus();
  }
 };
 document.addEventListener('keydown',event=>{
  if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='k'&&!event.altKey&&!event.repeat&&!event.isComposing){
   if(document.querySelector('dialog[open]')&&!dialog.open)return;
   event.preventDefault();if(dialog.open)input.focus();else trigger.click();
  }
 });
 window.addEventListener('nova-language-change',()=>{if(dialog.open)search();});
 paintPins();
}

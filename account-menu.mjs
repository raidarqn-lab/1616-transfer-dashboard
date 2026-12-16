// Personal menu behind the signed-in name in the top bar: profile picture, upload keys for the
// leader's own tools, sign out. Text nodes are translated by hub-i18n like the rest of the hub.
import {inboxRequest,UPLOAD_ENDPOINT} from './pvp-events-beta.mjs?v=24h-1';

const DAYS=[30,90,180,365];
const el=(tag,props={},...children)=>{const node=Object.assign(document.createElement(tag),props);node.append(...children.filter(child=>child!=null&&child!==false));return node;};
const date=value=>value?new Intl.DateTimeFormat(document.documentElement.lang||'en',{dateStyle:'medium'}).format(new Date(value)):'';
const plain=text=>el('span',{translate:false,textContent:text,dir:'auto'});

export function uploadGuide(key,endpoint=UPLOAD_ENDPOINT){
 return [
  `POST ${endpoint.url}`,
  `apikey: ${endpoint.apikey}`,
  'Content-Type: application/json',
  '',
  `{ "upload_key": "${key}", "items": [ { "tool": "<Name + Version>", "payload": { "mode": "canyon_storm_rank", "exported_at": "...", "context": { "team": "A", "battle_date": "YYYY-MM-DD" }, "records": [ { "uid": "...", "player_name": "...", "score": 0 } ] } } ] }`,
  '',
  'Answer: { "accepted": n, "duplicates": n, "rejected": [ { "index": i, "reason": "format" } ], "scores": [...] }',
  '1–20 items per call, max 1 MB per item, 1000 per 24 h. Same content twice = duplicate.'
 ].join('\n');
}

export function keyState(key,now=Date.now()){
 if(key.revokedAt)return 'Revoked';
 return new Date(key.expiresAt).getTime()<now?'Expired':'Active';
}

export function setupAccountMenu({account,access,call,signOut,clipboard=navigator.clipboard}){
 if(!account||account.dataset.menu)return;
 account.dataset.menu='ready';
 const identity={role:access.events===true?'editor':'viewer'};
 const trigger=el('button',{type:'button',id:'hub-account-trigger',className:'hub-account-trigger',title:'Personal settings'});
 trigger.setAttribute('aria-label','Personal settings');trigger.setAttribute('aria-haspopup','menu');
 trigger.setAttribute('aria-expanded','false');trigger.setAttribute('aria-controls','hub-account-menu');
 trigger.innerHTML='<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg>';
 const item=(action,label,icon)=>{
  const button=el('button',{type:'button',role:'menuitem'},el('span',{className:'hub-account-icon',innerHTML:`<svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg>`}),el('span',{textContent:label}));
  button.setAttribute('role','menuitem');button.dataset.account=action;button.tabIndex=-1;return button;
 };
 const items=[
  item('profile','Profile picture','<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
  access.events===true&&item('keys','Upload keys','<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9m-4 4 3 3m-6 0 2 2"/>'),
  item('sign-out','Sign out','<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4m7 14 5-5-5-5m5 5H9"/>')
 ].filter(Boolean);
 const menu=el('div',{id:'hub-account-menu',className:'hub-account-menu',hidden:true},
  el('div',{className:'hub-account-head'},el('strong',{translate:false,dir:'auto',textContent:access.displayName||'Leadership'}),
   el('span',{textContent:access.role==='master'?'Master administrator':'Alliance leader'})),...items);
 menu.setAttribute('role','menu');menu.setAttribute('aria-labelledby','hub-account-trigger');
 account.append(trigger,menu);

 let passThrough=false;
 const open=()=>!menu.hidden;
 function show(focusFirst){
  menu.hidden=false;trigger.setAttribute('aria-expanded','true');
  if(focusFirst)items[0].focus();
 }
 function hide(focusTrigger){
  if(!open())return;
  menu.hidden=true;trigger.setAttribute('aria-expanded','false');
  if(focusTrigger)trigger.focus();
 }
 // The avatar and the name open the menu; the picture editor is one of its entries.
 account.addEventListener('click',event=>{
  if(passThrough||menu.contains(event.target))return;
  event.stopPropagation();event.preventDefault();
  open()?hide(false):show(event.detail===0);
 },true);
 document.addEventListener('pointerdown',event=>{if(open()&&!account.contains(event.target))hide(false);});
 account.addEventListener('keydown',event=>{
  if(!open())return;
  const index=items.indexOf(document.activeElement);
  if(event.key==='Escape'){event.preventDefault();hide(true);}
  else if(event.key==='ArrowDown'||event.key==='ArrowUp'){
   event.preventDefault();
   const step=event.key==='ArrowDown'?1:-1;
   items[(index+step+items.length)%items.length].focus();
  }else if(event.key==='Home'||event.key==='End'){event.preventDefault();items[event.key==='Home'?0:items.length-1].focus();}
  else if(event.key==='Tab')hide(false);
 });
 menu.addEventListener('click',event=>{
  const action=event.target.closest('[data-account]')?.dataset.account;
  if(!action)return;
  hide(false);
  if(action==='profile'){
   const picture=account.querySelector('.website-profile-trigger');
   if(picture){passThrough=true;try{picture.click();}finally{passThrough=false;}}
  }else if(action==='keys')openUploadKeys({call,identity,clipboard});
  else if(action==='sign-out')signOut();
 });
 return {open:show,close:hide};
}

export function openUploadKeys({call,identity,clipboard=navigator.clipboard}){
 const status=el('p',{className:'hub-keys-status'});status.setAttribute('role','status');
 const list=el('ul',{className:'hub-keys-list'});
 const freshKey=el('code',{translate:false});
 const fresh=el('div',{className:'hub-keys-fresh',hidden:true},
  el('p',{textContent:'Copy this key now. It is shown only once.'}),freshKey,
  el('div',{className:'hub-keys-actions'},
   el('button',{type:'button',textContent:'Copy key',onclick:()=>copy(freshKey.textContent)}),
   el('button',{type:'button',textContent:'Copy setup guide',onclick:()=>copy(uploadGuide(freshKey.textContent))})));
 const days=el('select',{name:'days'},...DAYS.map(n=>el('option',{value:String(n),textContent:n+' days',selected:n===90})));
 const label=el('input',{name:'label',maxLength:60,placeholder:'NOVA Tracker',autocomplete:'off'});
 const create=el('button',{type:'submit',className:'primary',textContent:'Create key'});
 const form=el('form',{className:'hub-keys-new'},
  el('label',{},el('span',{textContent:'Tool name'}),label),
  el('label',{},el('span',{textContent:'Valid for'}),days),create);
 const close=el('button',{type:'button',className:'hub-keys-close',title:'Close',innerHTML:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>'});
 close.setAttribute('aria-label','Close');
 const dialog=el('dialog',{className:'hub-keys-dialog'},
  el('div',{className:'hub-keys-head'},el('h2',{id:'hub-keys-title',textContent:'Upload keys'}),close),
  el('p',{className:'hub-keys-intro',textContent:'Your own tools upload game data with a personal key. Keys expire, can be revoked at any time, and only a fingerprint is stored.'}),
  form,fresh,status,list);
 dialog.setAttribute('aria-labelledby','hub-keys-title');
 close.onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>dialog.remove());
 document.body.append(dialog);dialog.showModal();

 const say=(text,error=false)=>{status.textContent=text;status.classList.toggle('error',error);};
 async function copy(text){
  try{await clipboard.writeText(text);say('Copied.');}catch{say('Copying failed. Select the text and copy it yourself.',true);}
 }
 const request=(operation,args={})=>call(inboxRequest({operation,args},identity));
 function row(key){
  const state=keyState(key);
  const revoke=state==='Active'&&el('button',{type:'button',className:'reject-button',textContent:'Revoke'});
  if(revoke)revoke.onclick=async()=>{
   if(!confirm('Revoke this upload key? Tools that use it stop uploading immediately.'))return;
   revoke.disabled=true;
   try{await request('key-revoke',{id:key.id});await load();}catch{say('Unable to revoke the key. Try again.',true);revoke.disabled=false;}
  };
  const node=el('li',{className:'hub-key'},
   el('div',{className:'hub-key-name'},el('strong',{},plain(key.label||'Tool')),el('code',{translate:false,textContent:'…'+(key.hint||'')}),
    el('span',{className:'hub-key-state',textContent:state})),
   el('dl',{},
    !key.mine&&el('div',{},el('dt',{textContent:'Owner'}),el('dd',{},plain(key.owner||''))),
    el('div',{},el('dt',{textContent:'Expires'}),el('dd',{},plain(date(key.expiresAt)))),
    el('div',{},el('dt',{textContent:'Last used'}),el('dd',{},key.lastUsedAt?plain(date(key.lastUsedAt)):el('span',{textContent:'Never used'})))),
   revoke);
  node.dataset.state=state.toLowerCase();
  return node;
 }
 async function load(){
  try{
   const {keys=[]}=await request('keys');
   list.replaceChildren(...(keys.length?keys.map(row):[el('li',{className:'hub-keys-empty',textContent:'No upload keys yet.'})]));
  }catch{say('Unable to load upload keys.',true);}
 }
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  create.disabled=true;say('');
  try{
   const result=await request('key-create',{label:label.value.trim()||'Tool',days:Number(days.value)});
   freshKey.textContent=result.key;fresh.hidden=false;label.value='';
   await load();
  }catch(error){say(/At most 5/.test(error.message)?'You already have 5 active keys. Revoke one first.':'Unable to create the key. Try again.',true);}
  finally{create.disabled=false;}
 });
 list.append(el('li',{className:'hub-keys-empty',textContent:'Loading…'}));
 load();
 return dialog;
}

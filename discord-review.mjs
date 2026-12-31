import {reviewSignals} from './discord-review-live.mjs?v=1';
import {canSaveDiscordLanguage,languages,suggestions,plan,approvedPlan} from './discord-policy.mjs?v=wae2-1';
import {ui,div,raw,action,avatar,changes,icon} from './discord-ui.mjs';
const make=(tag,text)=>{const el=document.createElement(tag);el.textContent=text||'';return el};
function value(text){const el=make('strong',text);el.dir='auto';el.translate=false;el.className='fa-literal';return el}
function style(){
 if(document.querySelector('link[href*="discord-admin.css"]'))return;
 const link=make('link');link.href='./discord-admin.css?v=discord-profile-1';link.rel='stylesheet';document.head.append(link);
}
export function watchDiscord(call,interval=60000,openContacts){
 const request=(command,extra={})=>call({action:'player-search',operation:'avr-policy',report:'discord-review',command,...extra});
 const deferred=new Map();
 let checking=false,dialog,stopped=false,waiting=false,again=false,timer;
 const signals=reviewSignals(()=>{
  if(checking)again=true;
  else schedule(100);
 });
 const available=()=>!stopped&&!document.hidden&&!dialog&&!document.querySelector('dialog[open]')&&
  !document.activeElement?.matches('input,textarea,select,[contenteditable=true]');
 const onScreen=a=>{
  // An overview summary is not an open review. Only suppress requests
  // already loaded in the visible Discord management directory.
  const tabs=document.querySelector('#admin-category-discord [data-requests]');
  if(tabs?.getClientRects().length&&tabs.dataset.requests.split(' ').includes(a.id+':'+a.revision))return true;
  const pane=document.querySelector('#admin-category-discord [data-reviewing]');
  return pane?.getClientRects().length&&pane.dataset.reviewing===a.id&&pane.dataset.revision===String(a.revision);
 };
 function schedule(delay){
  if(stopped||document.hidden)return;
  clearTimeout(timer);
  timer=setTimeout(check,delay);
 }
 async function check(){
  if(stopped||document.hidden)return;
  if(checking){again=true;return}
  checking=true;waiting=false;
  try{
   if(!available()){waiting=true;return}
   const response=await request('check');
   if(stopped||document.hidden)return;
   if(response.allowed===false){stop();return}
   signals.listen(response.topic);
   const next=response.pending?.find(a=>!a.quit_game&&!onScreen(a)&&(deferred.get(a.id+':'+a.revision)||0)<Date.now());
   if(!next)return;
   if(!available()){waiting=true;return}
   const data=await request('review',{id:next.id});
   if(!data.allowed||!data.account||data.account.quit_game||onScreen(data.account))return;
   if(!available()){waiting=true;return}
   style();dialog=reviewDialog(data,request,openContacts);
   dialog.onclose=()=>{
    deferred.set(data.account.id+':'+data.account.revision,Date.now()+15*60000);dialog.remove();dialog=null;
    schedule(200);
   };
   document.body.append(dialog);dialog.showModal();
  }catch{/* A failed background check must never block Hub navigation. */}
  finally{
   checking=false;
   schedule(again?100:signals.connected?interval:Math.min(interval,10000));
   again=false;
  }
 }
 function visible(){
  if(document.hidden){clearTimeout(timer);signals.close()}
  else schedule(0);
 }
 function resume(){if(waiting)schedule(200)}
 function stop(){
  stopped=true;clearTimeout(timer);signals.close();
  document.removeEventListener('visibilitychange',visible);
  document.removeEventListener('focusout',resume);
  document.removeEventListener('close',resume,true);
  window.removeEventListener('online',visible);
  dialog?.close();
 }
 document.addEventListener('visibilitychange',visible);
 document.addEventListener('focusout',resume);
 document.addEventListener('close',resume,true);
 window.addEventListener('online',visible);
 schedule(500);
 return {check,stop};
}
export function reviewDialog(data,request,openContacts){
 const d=make('dialog'),a=data.account;
 d.className='family-admin fa-popup';d.setAttribute('aria-label','Verify Discord request');
 const title=make('h2','Verify Discord request'),later=make('button','Later'),approve=make('button','Verify & link');
 later.type=approve.type='button';later.onclick=()=>d.close();approve.className='primary';approve.disabled=true;
 const identity=div('fa-owner',avatar(a),div('',raw(a.display,'strong'),raw('@'+a.username,'small')));
 const picker=make('select');picker.setAttribute('aria-label','Choose a Hub player');
 picker.append(new Option('Choose a Hub player…',''));
 const matches=suggestions(a,data.players);
 for(const p of [...matches,...data.players.filter(p=>!matches.some(m=>m.key===p.key))]){
  const option=new Option([p.reason,p.name,p.alliance,p.rank,p.uid||p.key].filter(Boolean).join(' · '),p.key);
  option.disabled=!!p.discordBanned;option.translate=false;picker.append(option);
 }
 const preview=make('div'),confirm=ui('label','fa-check'),box=make('input');box.type='checkbox';confirm.append(box,'I verified this player in game.');
 const msg=make('p');msg.setAttribute('role','status');
 const bar=div('fa-actions',later,approve);
 const contacts=openContacts?div('fa-tools',
  action('Search all Hub contacts',()=>{d.close();openContacts(a.id)},'search','fa-text'),
  action('Quit game',()=>{d.close();openContacts(a.id,'quit_game')},'pause','fa-text')):null;
 d.append(div('fa-modal-top',title,action('Close',()=>d.close(),'close','fa-icon fa-quiet')),
  div('fa-modal-body',identity,div('fa-summary fa-review-data',make('small','Submitted in Discord'),value(a.ign),
    raw([a.alliance,a.server,languages[a.lang],a.game_id].filter(Boolean).join(' · '),'small')),
   div('',div('fa-section-title',icon('link'),make('h3','Current rosters')),picker,contacts),preview,confirm,msg),bar);
 const chosen=()=>data.players.find(p=>p.key===picker.value);
 picker.onchange=()=>{
  const p=chosen();preview.replaceChildren();box.checked=false;approve.disabled=true;
  if(!p)return;
  if(p.discordBanned){preview.append(make('strong','Banned from Discord'));return}
  const change=(data.approvedOnly?approvedPlan:plan)({...a,state:'approved',player_key:p.key,rename:true,overrides:{}},p,data.settings);
  preview.append(changes(change));
  if(a.lang&&canSaveDiscordLanguage(p))preview.append(make('p','Language · '+(languages[p.lang]||'Unset')+' → '+languages[a.lang]));
  if(!data.settings.sync)preview.append(make('small','Discord sync is paused. Approval saves the link in the Hub.'));
  if(a.game_id&&a.game_id!==p.uid)preview.append(make('strong','The submitted ID does not match this player. Check it first.'));
 };
 if(matches.length===1&&matches[0].score>=2&&(!a.game_id||matches[0].uid===a.game_id)){
  picker.value=matches[0].key;picker.onchange();
 }
 box.onchange=()=>{approve.disabled=!box.checked||!chosen()||!!chosen().discordBanned};
 approve.onclick=async()=>{
  const p=chosen();if(!p||p.discordBanned||!box.checked)return;
  approve.disabled=box.disabled=picker.disabled=later.disabled=true;
  if(contacts)contacts.remove();
  try{
   const result=await request('approve',{id:a.id,revision:a.revision,value:{config:data.revision,player:p.key,version:p.version,saveLanguage:!!a.lang&&canSaveDiscordLanguage(p),rename:true}});
   msg.textContent=result.ok?'Player linked.':result.duplicate?'Another account already links to this player. Ask the owner to review.':'The request changed or is no longer available. No decision was overwritten.';
   if(result.ok)window.dispatchEvent(new Event('nova-discord-linked'));
  }catch{msg.textContent='Could not confirm the decision. Check the queue before retrying.'}
  later.disabled=false;later.textContent='Close';approve.remove();
 };
 return d;
}

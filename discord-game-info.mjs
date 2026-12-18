import {ui,raw,action,div,modalBox,field,search,icon} from './discord-ui.mjs';
import {teams,leadership} from './discord-policy.mjs?v=wae2-1';

export const canAskGameInfo=(a,picks)=>a.state==='unmatched'&&!a.quit_game&&!a.player_key&&!picks(a).length;
export function gameTags(a){
 const tag=(a.alliance||'').trim().replace(/^\[|\]$/g,'');
 const result=Object.keys(teams).filter(t=>[teams[t],leadership[t]].some(r=>r&&a.roles?.includes(r))||t.toLowerCase()===tag.toLowerCase());
 if(!result.length&&tag&&!/^(none|n\/a|unknown|-)$/i.test(tag))result.push(tag);
 return result;
}

export function openGameInfo({accounts,picks,selected,call,review,profile}){
 const {d,body,foot}=modalBox('Ask for game info',true);
 d.classList.add('fa-game');
 const tabs=div('fa-tools fa-game-tabs'),notice=ui('small','fa-error');
 notice.setAttribute('role','status');notice.hidden=true;
 body.before(tabs,notice);
 const choices=accounts.filter(a=>canAskGameInfo(a,picks)).sort((a,b)=>a.display.localeCompare(b.display));
 const chosen=new Set(),consent=new Set();
 let items={},busy=false,canSend=false,active,view,filter='tag',term='',refreshTimer;
 const row=(...args)=>div('fa-row',...args),line=(...args)=>div('fa-tools',...args);
 const note=text=>ui('small','',text);
 const state={draft:'Draft',queued:'Queued',sending:'Sending…',sent:'Awaiting reply',answered:'Replied',failed:'DM failed',unknown:'Delivery unconfirmed',closed:'Closed',expired:'Expired'};
 const stamp=value=>raw(new Date(value).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}),'small');
 const member=a=>div('fa-game-id',raw(a.display,'strong'),raw('@'+a.username,'small'));
 const labels=a=>line(...gameTags(a).map(t=>ui('span','fa-chip',raw(t))));
 const available=a=>!items[a.id]||['draft','failed','expired','closed'].includes(items[a.id].stage);
 const selectedRows=()=>choices.filter(a=>chosen.has(a.id)&&available(a));
 const issue=text=>{notice.hidden=false;notice.textContent=text;d.scrollTop=0};
 function reset(page){
  view=page;clearTimeout(refreshTimer);notice.hidden=true;d.scrollTop=0;
  tabs.replaceChildren();body.replaceChildren();foot.replaceChildren();
  for(const [key,label,fn] of [['pick','Recipients',pick],['track','Response tracker',()=>load({op:'list'},track)]]){
   const b=action(label,fn);b.setAttribute('aria-pressed',String(key===view));
   if(key==='track')b.append(ui('span','fa-count',String(Object.values(items).filter(g=>g.stage==='answered').length)));
   tabs.append(b);
  }
 }
 async function load(value,next){
  if(busy)return;
  busy=true;d.setAttribute('aria-busy','true');tabs.inert=body.inert=foot.inert=true;
  try{
   const data=await call(value);
   if(!d.open)return;
   if(!data?.allowed||!data.items){
    issue(data?.conflict?'Member or access changed. Review the latest record.':'Could not update requests. Refresh before trying again.');
    return;
   }
   items=data.items;canSend=data.canSend===true;
   next();
  }catch{issue('Could not update requests. Refresh before trying again.')}
  finally{busy=false;d.removeAttribute('aria-busy');tabs.inert=body.inert=foot.inert=false}
 }
 const person=a=>({id:a.id,revision:a.revision,token:items[a.id]?.token});
 const one=(op,a,extra={},next=track)=>load({op,people:[person(a)],...extra},next);
 function check(checked,onChange){
  const input=ui('input');input.type='checkbox';input.checked=checked;
  input.onchange=()=>onChange(input.checked);
  return input;
 }
 function pick(){
  reset('pick');consent.clear();
  const pool=choices.filter(available);
  const tags=[...new Set(pool.flatMap(gameTags))].sort();
  const select=field('Alliance',[['tag','With alliance tag'],['all','All unmatched'],...tags.map(t=>['tag:'+t,t])],filter);
  const [bar,input]=search('Discord, in-game name or ID');input.value=term;
  const list=div('fa-game-list'),count=ui('span','fa-count');
  const all=check(false,checked=>{for(const a of visible())checked?chosen.add(a.id):chosen.delete(a.id);paint()});
  function visible(){
   return pool.filter(a=>(filter==='all'||(filter==='tag'?gameTags(a).length:gameTags(a).includes(filter.slice(4))))&&
    [a.id,a.username,a.display,a.ign,a.global_name,...gameTags(a)].join(' ').toLowerCase().includes(term.toLowerCase().trim()));
  }
  const preview=action('Preview messages',()=>{
   const selected=selectedRows(),fresh=selected.filter(a=>!items[a.id]?.message);
   if(!selected.length)return;
   active=selected[0];
   if(!fresh.length)return previewPage();
   load({op:'prepare',people:fresh.map(person)},previewPage);
  },'mail','primary');
  preview.append(count);
  function update(){
   const list=visible(),n=selectedRows().length;
   preview.disabled=!n;count.textContent=String(n);
   all.disabled=!list.length;all.checked=!!list.length&&list.every(a=>chosen.has(a.id));
   all.indeterminate=!all.checked&&list.some(a=>chosen.has(a.id));
  }
  function paint(){
   list.replaceChildren();
   for(const a of visible()){
    const box=check(chosen.has(a.id),yes=>{if(yes)chosen.add(a.id);else chosen.delete(a.id);update()});
    list.append(ui('label','fa-game-person',box,member(a),items[a.id]?.message?note(state[items[a.id].stage]):null,labels(a)));
   }
   if(!list.childElementCount)list.append(note('No matching accounts'));
   update();
  }
  select.onchange=()=>{filter=select.value;paint()};input.oninput=()=>{term=input.value;paint()};
  body.append(note('Choose unmatched members. Previewing does not send a message.'),div('fa-game-filters',bar,select),
   ui('label','fa-tools',all,'Select visible'),list);
  foot.append(action('Clear selection',()=>{chosen.clear();paint()},null,'fa-text'),preview);paint();
 }
 function previewPage(){
  reset('preview');
  const group=selectedRows().filter(a=>items[a.id]?.message);
  if(!group.length)return track();
  if(!group.includes(active))active=group[0];
  const g=items[active.id];
  const who=field('Recipients',group.map(a=>[a.id,a.display+' · @'+a.username]),active.id);
  who.translate=false;who.onchange=()=>{active=group.find(a=>a.id===who.value);previewPage()};
  const message=raw(g.message,'p');message.classList.add('fa-game-message');
  const copy=action('Copy message',async()=>{
   try{await navigator.clipboard.writeText(g.message);copy.replaceChildren(icon('check'),'Copied')}
   catch{const r=document.createRange();r.selectNodeContents(message);const s=getSelection();s.removeAllRanges();s.addRange(r)}
  },'copy');
  const mark=action('Mark as sent',()=>one('personal',active,{},()=>{consent.delete(active.id);previewPage()}),'check','fa-text');
  body.append(row(ui('h3','','Message preview'),line(note('Expires'),stamp(g.expires))),who,message,
   line(copy,profile(active),mark),note('Each link is private. Mark as sent after you DM this member yourself.'));
  const send=action('Review bot DMs',()=>confirmBatch(group.filter(a=>consent.has(a.id))),'mail','primary');
  const n=ui('span','fa-count');send.append(n);
  function update(){
   const total=group.filter(a=>consent.has(a.id)).length;
   n.textContent=String(total);send.disabled=!total||!canSend;
  }
  const drafts=group.filter(a=>items[a.id].stage==='draft');
  if(canSend&&drafts.length){
   const list=div('fa-game-list');
   body.append(ui('h3','','Send with Nova Family Access'),note('Only check members who explicitly agreed to receive this bot DM.'),list);
   for(const a of drafts){
    const box=check(consent.has(a.id),yes=>{if(yes)consent.add(a.id);else consent.delete(a.id);update()});
    list.append(ui('label','fa-game-person',box,member(a),labels(a)));
   }
  }else if(!canSend)body.append(note('Sync paused'));
  foot.append(action('Recipients',pick,'prev'));if(canSend&&drafts.length)foot.append(send);
  update();
 }
 function confirmBatch(group){
  reset('confirm');
  body.append(ui('h3','','Send one private DM to each of these members?'),note('Only check members who explicitly agreed to receive this bot DM.'));
  for(const a of group)body.append(row(member(a),labels(a)));
  const send=action('Send bot DMs',()=>load({op:'queue',confirmed:true,template:'1',people:group.map(a=>({...person(a),permission:true}))},track),'mail','primary');
  send.append(ui('span','fa-count',String(group.length)));
  foot.append(action('Back',previewPage,'prev'),send);
 }
 function record(a){
  reset('record');
  const playing=field('Still playing Last War?',[['yes','Still playing'],['no','Stopped playing']],'yes');
  const name=ui('input'),tag=ui('input');name.maxLength=48;tag.maxLength=32;
  name.autocomplete=tag.autocomplete='off';
  const details=div('fa-game-fields',ui('label','','Exact in-game name',name),ui('label','','Current alliance',tag));
  const save=action('Save reply',()=>one('record',a,{playing:playing.value==='yes',ign:name.value,alliance:tag.value}),'check','primary');
  function change(){details.hidden=playing.value==='no';save.disabled=!details.hidden&&(!name.value.trim()||!tag.value.trim())}
  playing.onchange=name.oninput=tag.oninput=change;change();
  body.append(member(a),playing,details);foot.append(action('Back',track,'prev'),save);
 }
 function track(focus){
  reset('track');consent.clear();chosen.clear();
  const refresh=action('Refresh',()=>load({op:'list'},track),'refresh');
  const rows=accounts.filter(a=>items[a.id]).sort((a,b)=>{
   const rank=a=>a===focus?3:items[a.id].stage==='answered'?2:items[a.id].token?1:0;
   return rank(b)-rank(a)||items[b.id].created.localeCompare(items[a.id].created);
  });
  body.append(row(ui('h3','','Response tracker'),refresh),note('Review replies before linking. Replies never change access.'));
  if(!rows.length)body.append(note('No requests yet.'));
  for(const a of rows){
   const g=items[a.id],buttons=line(),status=ui('span','fa-chip',state[g.stage]);
   if(g.stage==='answered')status.classList.add('green');
   if(['unknown','failed'].includes(g.stage))status.classList.add('amber');
   const info=line(status,stamp(g.answered||g.sent||g.created));
   const card=div('fa-game-result',row(member(a),info));
   if(g.channel)info.append(note(g.channel==='bot'?'Nova Family Access':'Personal DM'));
   if(g.stage==='answered'){
    card.append(line(g.playing?raw(g.ign,'strong'):ui('strong','','Stopped playing'),g.playing?raw(g.alliance):null,note(g.recorded?'Recorded manually':'Private form')));
    buttons.append(action('Review member',()=>{d.close();review(a,g)},'arrow','fa-text'));
   }else if(g.token&&canAskGameInfo(a,picks)){
    if(g.message)buttons.append(action('Message preview',()=>{chosen.clear();chosen.add(a.id);active=a;previewPage()},'mail'));
    if(['draft','sent','failed','unknown'].includes(g.stage))buttons.append(action('Record reply',()=>record(a),'edit','fa-text'));
    if(g.stage!=='sending')buttons.append(action('Revoke link',()=>{
     buttons.replaceChildren(action('Cancel',()=>track(a)),action('Revoke link',()=>one('cancel',a),'close','fa-text'));
    },null,'fa-text'));
   }
   if(buttons.childElementCount)card.append(buttons);
   body.append(card);
  }
  foot.append(action('Close',()=>d.close()),action('Recipients',pick,'users','primary'));
  if(rows.some(a=>['queued','sending'].includes(items[a.id].stage)))refreshTimer=setTimeout(()=>{
   if(!d.open||busy||view!=='track'||body.contains(document.activeElement))return;
   const top=d.scrollTop;
   load({op:'list'},()=>{track();d.scrollTop=top});
  },30000);
 }
 d.addEventListener('close',()=>clearTimeout(refreshTimer),{once:true});
 pick();d.showModal();
 load({op:'list'},()=>{
  if(!selected)return pick();
  if(items[selected.id]&&!available(selected))return track(selected);
  chosen.add(selected.id);filter='all';term=selected.username;pick();
 });
}

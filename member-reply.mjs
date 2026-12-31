import {DEFAULT_HOLD_MAX,pointLabel} from './vs-daily-limits.mjs?v=1';
import {PASSPORT_LANGUAGES,PLAYER_LANGUAGES} from './passport-edit-core.mjs?v=zh-1';
import {composeReply,readCases,defaultReplyIndex} from './member-reply-core.mjs';
import {letterPNG} from './member-reply-export.mjs';

const topics={canyon:'Canyon Storm',desert:'Desert Storm',trains:'Trains',vs:'VS'};
const reasons={limit:'Hold week limit',record:'History',absence:'No-show suspension',space:'No space',selection:'Selection rules',rotation:'Rotation queue',trainMiss:'No-show',awards:'Awards Train',hold:'VS rotation delay'};
function node(tag,text,cls){
 const n=document.createElement(tag);
 if(text!=null)n.textContent=text;
 if(cls)n.className=cls;
 return n;
}
function button(label,fn){
 const b=node('button',label);b.type='button';b.onclick=fn;return b;
}
function select(parent,label,options){
 const field=node('label'),input=node('select');
 field.append(node('span',label),input);parent.append(field);
 for(const [value,text] of Object.entries(options)){
  const opt=node('option',text);opt.value=value;input.append(opt);
 }
 return input;
}
function preserve(n){n.translate=false;return n;}
const normalize=text=>text.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().trim();

// Keep registration and the assigned position separate, including either-team signups.
function evidenceFor(selected,missed,unlinked){
 const strip=node('div',null,'mr-evidence');
 function tile(label,value,detail){
  const card=node('div',null,'mr-stat');
  card.append(node('small',label),preserve(node('strong',value)));
  if(detail)card.append(node('small',detail));
  strip.append(card);
  return card;
 }
 const {target,count,perEvent,scores,reason}=selected;
 if(unlinked)return node('p','No linked PvP player');
 if(scores){
  scores.forEach(([date,score],i)=>{
   tile('Score',score.toLocaleString('en-US'),date);
   tile('Daily maximum',selected.caps[i].toLocaleString('en-US'),date);
  });
  tile('Rotation train','06:00','VS rotation delay');
 }else if(reason==='rotation'||reason==='limit'){
  tile('Rotation train','06:00');
  tile('Default limits',pointLabel(DEFAULT_HOLD_MAX));
 }else if(reason==='awards'){
  return node('div');
 }else{
  const rows=selected.missed||missed;
  if(target?.signup)tile('Registered',target.signup,target.date);
  if(count){
   const duration=tile('No-show suspension',count);
   duration.append(node('small',perEvent?(count===1?'Event':'Events'):(count===1?'day':'days')));
  }
  const total=tile('No-show',rows.length);
  total.append(node('small','total'));
  if(rows.length){
   const history=node('div',null,'mr-history');
   for(const row of rows.slice(0,3)){
    const line=node('div',null,'mr-entry');
    line.append(preserve(node('time',row.date)));
    if(row.signup)line.append(node('span','Registered'),preserve(node('bdi',row.signup)));
    if(row.team){
     line.append(node('span','Team'),preserve(node('bdi',row.team,'mr-team')),node('span',row.lane==='start'?'Starter':'Substitute'));
    }
    history.append(line);
   }
   strip.append(history);
  }
 }
 return strip;
}

export function openMemberReply(call,initial,playerKey,practice,eventId){
 const dialog=node('dialog',null,'member-reply');
 const head=node('div',null,'mr-scene'),title=node('h2','Member reply'),body=node('div',null,'mr-body');
 const eventName=node('div',topics[initial],'mr-event'),close=button('Close',()=>dialog.close());
 title.id=practice?'mr-practice-heading':'mr-heading';dialog.setAttribute('aria-labelledby',title.id);
 head.append(title,eventName,close);
 dialog.dataset.topic=initial;
 const help=node('div',null,'mr-help');
 const tutorial=node('button','Tutorial');
 if(practice){
  help.setAttribute('role','status');
  help.append(node('strong','Practice only'),node('span',practice.hint(initial)));
 }else{
  tutorial.type='button';tutorial.setAttribute('aria-haspopup','dialog');
  tutorial.dataset.replyPractice=initial;
  head.append(tutorial);
 }
 dialog.append(head);
 if(practice)dialog.append(help);
 dialog.append(body);document.body.append(dialog);
 let version=0,players,today,topic=initial;
 let updateReasons;
 const localize=()=>updateReasons?.();
 window.addEventListener('nova-language-change',localize);
 dialog.onclose=()=>{version++;window.removeEventListener('nova-language-change',localize);dialog.remove();};
 dialog.showModal();
 function error(container,retry){
  container.replaceChildren(node('p','Could not load the report.'),button('Retry',retry));
 }
 async function start(){
  body.replaceChildren(node('p','Loading…'));
  try{
   const data=await call({action:'player-search',operation:'avr-history',leadership:true});
   if(!dialog.open)return;
   if(data?.allowed===false){body.replaceChildren(node('p','Access denied'));return;}
   if(!data?.allowed||!data.today||!Array.isArray(data.players))throw Error();
   players=data.players.map(({key,name})=>({key,name}));today=data.today;
   const player=players.find(p=>p.key===playerKey);
   if(player)show(player);else pick();
  }catch{error(body,start);}
 }
 function pick(){
  version++;updateReasons=null;
  if(practice)help.lastChild.textContent=practice.hint(topic);
  const input=node('input'),list=node('div',null,'mr-players');
  input.type='search';input.placeholder='Find an NvSP player';input.autocomplete='off';
  input.setAttribute('aria-label',input.placeholder);
  body.replaceChildren(input,list);
  input.oninput=()=>{
   const matches=players.filter(p=>normalize(p.name).includes(normalize(input.value)));
   list.replaceChildren(...matches.map(p=>preserve(button(p.name,()=>show(p)))));
   if(!matches.length)list.append(node('p','No players found.'));
  };
  input.oninput();input.focus();
 }
 function show(player){
  const identity=node('div',null,'mr-row'),fields=node('div',null,'mr-fields'),result=node('div');
  identity.append(preserve(node('bdi',player.name)),button('Change player',pick));
  const area=select(fields,'Topic',topics),language=preserve(select(fields,'Preferred language',PASSPORT_LANGUAGES));
  area.value=topic;language.disabled=true;
  body.replaceChildren(identity,fields,result);
  area.focus();
  let preference;
  async function readLanguage(){
   const record=await call({action:'hub-squad-history',playerKey:player.key}).catch(()=>null);
   const preferred=record?.current?.preferredLanguage||record?.preferredLanguage;
   if(preferred)return preferred;
   const {details}=await call({action:'profile',playerKey:player.key});
   return details?.preferredLanguage;
  }
  async function load(){
   const id=++version;
   topic=area.value;
   if(!practice)tutorial.dataset.replyPractice=topic;
   dialog.dataset.topic=topic;eventName.textContent=topics[topic];
   updateReasons=language.onchange=null;
   result.replaceChildren(node('p','Loading…'));
   try{
    preference??=readLanguage().catch(()=>null);
    const [{cases,missed,unlinked},preferred]=await Promise.all([readCases(call,player.key,topic,today),preference]);
    if(id!==version||!dialog.open)return;
    result.replaceChildren();
    const known=Object.hasOwn(PASSPORT_LANGUAGES,preferred);
    if(language.disabled){language.value=known?preferred:'en';language.disabled=false;}
    if(!known&&Object.hasOwn(PLAYER_LANGUAGES,preferred)){
     const note=node('small','No reply template in this language. English selected by default.');
     note.prepend(preserve(node('bdi',PLAYER_LANGUAGES[preferred])),' · ');
     result.append(note);
    }else if(!known)result.append(node('small','Language unconfirmed. Check before copying.'));
    const reason=select(result,'Reason',{});
    updateReasons=()=>{
     const previous=reason.value;
     reason.replaceChildren();
     for(const [i,item] of cases.entries()){
      const label=reasons[item.reason],translated=window.NovaHubI18n?.t(label)||label;
      const opt=preserve(node('option',[translated,item.target?.date,item.target?.signup,item.scores?.[0][0],!item.target&&item.missed?.[0]?.date].filter(Boolean).join(' · ')));
      opt.value=String(i);reason.append(opt);
     }
     if(previous)reason.value=previous;
    };
    updateReasons();
    const example=practice?.example&&cases.findIndex(item=>item.reason===practice.example);
    reason.selectedIndex=example>=0?example:defaultReplyIndex(cases,today,initial===topic?eventId:null);
    const evidence=node('div');
    result.append(evidence);
    const preview=node('div',null,'mr-preview'),actions=node('div',null,'mr-row'),status=node('small');
    status.setAttribute('role','status');result.append(node('small','Confirm the reason before sharing. Nothing is sent automatically.'),preview,actions);
    function paint(){
     const selected=cases[Number(reason.value)];
     if(practice)help.lastChild.textContent=practice.hint(topic,selected.reason);
     evidence.replaceChildren(evidenceFor(selected,missed,unlinked));
     const replies=[...new Set([language.value,'en'])].map(lang=>composeReply(selected,lang,player.name));
     preview.replaceChildren();status.textContent='';
     for(const reply of replies){
      const card=node('article'),bar=node('div',null,'mr-row'),message=preserve(node('p',reply.text));
      message.lang=reply.language;message.dir=reply.language==='ar'?'rtl':'ltr';
      const copy=button('Copy message',async()=>{
       try{await navigator.clipboard.writeText(reply.text);copy.textContent='Copied';}
       catch{
        if(!message.isConnected)return;
        const range=document.createRange();range.selectNodeContents(message);
        const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
        status.textContent='Copy the selected text manually.';
       }
      });
      bar.append(preserve(node('strong',PASSPORT_LANGUAGES[reply.language])),preserve(node('small',reply.text.length+' / 499')),copy);
      card.append(bar,message);preview.append(card);
     }
     const png=button('Download PNG',async()=>{
      png.disabled=true;
      try{
       const blob=await letterPNG(replies);
       if(!png.isConnected||!dialog.open)return;
       const a=node('a');a.href=URL.createObjectURL(blob);a.download='NvSP-'+selected.topic+'-'+today+'.png';a.click();
       setTimeout(()=>URL.revokeObjectURL(a.href),30000);
      }catch{status.textContent='Could not create the image.';}
      finally{png.disabled=false;}
     });
     const rules=node('a','Rules');rules.href=replies[0].link;rules.target='_blank';rules.rel='noopener noreferrer';
     png.className='mr-save';
     actions.replaceChildren(rules,status,png);
    }
    reason.onchange=language.onchange=paint;
    paint();
   }catch{if(id===version)error(result,load);}
  }
  area.onchange=load;void load();
 }
 void start();
}

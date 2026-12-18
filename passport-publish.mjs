import {replyButton,replyTrainingButton} from './member-reply-button.mjs?v=1';
import {setupPvpEvents as mountPlanner} from './pvp-events-beta.mjs?v=24h-1';

const kind='passport-lineup';
const modes={canyon:'Canyon Storm',desert:'Desert Storm'};

export function choices({drafts,published}){
 const options=[];
 for(const mode of Object.keys(modes)){
  const live=published[mode];
  if(live)options.push({mode,slots:live.slots,operation:'withdraw',version:live.version});
  for(const draft of drafts.filter(item=>item.mode===mode)){
   if(JSON.stringify(live?.slots)===JSON.stringify(draft.slots))continue;
   options.push({...draft,operation:'publish',version:live?.version});
  }
 }
 return options;
}
export function publicationRequest(week,{mode,id,digest,version,operation}){
 return {action:'hub-content-save',kind,week,mode,event:id,digest,version,operation};
}

function el(tag,text,cls){
 const node=document.createElement(tag);
 if(text)node.textContent=text;
 if(cls)node.className=cls;
 return node;
}
function button(text,click,cls){
 const b=el('button',text,cls);
 b.type='button';b.onclick=click;
 return b;
}
function teamPreview(slot){
 const team=el('section'),header=el('h3');
 header.append(el('span','Team'),el('bdi',slot.team),el('bdi',slot.time||'Time pending'));
 team.append(header);
 for(const [seat,label] of [['starter','Starters'],['sub','Substitutes']]){
  const rows=slot.signups.filter(p=>p.seat===seat);
  const heading=el('h4');heading.append(el('span',label),el('span',String(rows.length)));
  const list=el('ol');list.translate=false;
  for(const player of rows)list.append(el('li',player.name));
  team.append(heading,list);
 }
 return team;
}
export function setupPvpEvents(context){
 const picker=el('select',null,'mr-storm-topic');
 picker.setAttribute('aria-label','Topic');
 for(const [mode,name] of Object.entries(modes)){
  const option=el('option',name);option.value=mode;picker.append(option);
 }
 const reply=replyButton(context.call,'canyon'),training=replyTrainingButton('canyon');
 let board;
 function selectStorm(mode){
  if(mode===board?.mode)reply.dataset.replyEvent=board.id;
  else delete reply.dataset.replyEvent;
  if(!Object.hasOwn(modes,mode))return;
  picker.value=mode;
  reply.dataset.replyTopic=training.dataset.replyPractice=mode;
 }
 picker.onchange=()=>selectStorm(picker.value);
 mountPlanner({...context,onStormChange(mode,id){
  board=mode?{mode,id}:null;
  selectStorm(mode||picker.value);
 }});
 const section=document.querySelector('.pvp-workspace'),frame=section.querySelector('iframe');
 const bar=el('div',null,'lineup-bar'),actions=el('div',null,'mr-storm-actions');
 actions.append(picker,reply,training);
 bar.append(actions);
 if(context.access.events===true){
  bar.append(el('strong','Player Passport'),button('Publish lineup',open,'lineup-primary'));
 }
 section.prepend(bar);
 function open(){
  const dialog=el('dialog',null,'lineup-publish'),title=el('h2','This week’s lineups');
  title.id='lineup-title';dialog.setAttribute('aria-labelledby',title.id);
  const header=el('header'),body=el('div',null,'lineup-body'),actions=el('div',null,'lineup-actions');
  const close=button('Close',()=>dialog.close());
  header.append(title,close);
  const status=el('p');status.setAttribute('role','status');
  dialog.append(header,status,body,actions);
  document.body.append(dialog);
  dialog.onclose=()=>dialog.remove();
  dialog.oncancel=e=>{if(close.disabled)e.preventDefault();};
  dialog.showModal();
  function retry(message){
   body.replaceChildren();status.textContent=message;
   actions.replaceChildren(button('Retry',load));
  }
  async function load(){
   actions.replaceChildren();status.textContent='Loading…';
   try{
    const data=await context.call({action:'hub-content-list',kind});
    if(!dialog.open)return;
    if(!data?.week||!Array.isArray(data.drafts)||!data.published)throw Error();
    const options=choices(data);
    if(!options.length){status.textContent='No saved CS or DS lineup for this week.';return;}
    const tabs=el('div',null,'lineup-options'),preview=el('div',null,'lineup-preview');
    const date=new Intl.DateTimeFormat(document.documentElement.lang||'en',{timeZone:'UTC',weekday:'short',month:'short',day:'numeric'});
    const current=frame.contentWindow.location.hash.match(/^#\/board\/([^/?]+)/)?.[1];
    body.replaceChildren(tabs,preview);
    for(const item of options){
     const tab=button('',()=>select(item));
     tab.append(el('strong',modes[item.mode]),el('span',date.format(new Date(item.slots[0].date+'T00:00Z'))),
      el('small',item.operation==='withdraw'?'Published':'Draft'));
     tabs.append(tab);
    }
    function select(item){
     const live=item.operation==='withdraw';
     [...tabs.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(options[i]===item)));
     status.textContent=live?'Members see this lineup until the end of the server week.':'Preview the saved teams. Later edits stay private until you publish again.';
     preview.replaceChildren(...item.slots.map(teamPreview));
     const action=live?'Withdraw lineup':item.version?'Replace published lineup':'Publish to Passport';
     actions.replaceChildren(el('span','Server time'),button(action,()=>{
      if(live||item.version){
       actions.replaceChildren(el('span',live?'Remove this lineup from Passport?':'Replace the lineup members see?'),
        button('Cancel',()=>select(item)),button(action,()=>save(item),live?'':'lineup-primary'));
       actions.lastChild.focus();
      }else save(item);
     },live?'':'lineup-primary'));
    }
    async function save(item){
     close.disabled=true;body.inert=true;actions.replaceChildren();status.textContent='Loading…';
     try{
      const result=await context.call(publicationRequest(data.week,item));
      if(result?.conflict){retry('The lineup changed. Reload and review it again.');return;}
      if(!result?.saved)throw Error();
      body.replaceChildren();status.textContent=item.operation==='withdraw'?'Lineup withdrawn.':'Lineup published to Passport.';
      actions.replaceChildren(button('This week’s lineups',load));
     }catch{retry('Unable to verify the lineup. Reload to check its status.');}
     finally{close.disabled=false;body.inert=false;close.focus();}
    }
    select(options.find(o=>current&&o.id===current)||options[0]);
   }catch{retry('Unable to verify the lineup. Reload to check its status.');}
  }
  load();
 }
}

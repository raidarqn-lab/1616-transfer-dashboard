// Exercises use the same controls as the station, with an isolated example week.
function example(week){
 const players=['Sage','Rio','Cedar','Ivy','Juniper','Oak','Sky','Ash','Lake','Pine','Birch','Rose','Hazel','Reed','Willow'].map((name,i)=>({
  name,key:'demo-'+i,rank:i===10||i===12?'R4':'R3',active:true,
  trainTimezone:i%2?'Asia/Seoul':'America/Vancouver'
 }));
 const rows=players.slice(0,14).map(({name,key},i)=>({
  day:i>>1,slot:i%2+1,playerKey:i===5?'':key,name:i===5?'':name,status:'scheduled'
 }));
 return {week,players,trainToday:week,giftsSupported:true,departuresSupported:true,vipSupported:true,rotationStart:week,
  published:{mode:'win',rows},history:[{slot:2,date:week,playerKey:'demo-1',name:'Rio',status:'completed'}]};
}
const topics=['Swap times','Conductors','Gift train','Find tools'];
const steps=[
 {title:'Move a departure',target:'[data-tour=times]',swap:true,
  text:'Choose the week, then open Edit departure times. Try the glowing button to practise a swap with sample names.'},
 {title:'Check before publishing',target:'[data-tour=times]',
  text:'On a published schedule, Publish changes goes live immediately. In the planner, Apply to draft only updates your edits. Save the draft or review and publish it.'},
 {title:'Change who gets a train',topic:1,target:'[data-tour=conductors]',
  text:'Choose Edit train conductors to assign someone new. To keep the same winners and change only their times, use Edit departure times.'},
 {title:'Pick a seat',topic:1,edit:true,target:'[data-seat="2-2"] .tl-pick',
  text:'Select Choose conductor on Wednesday’s Rotation train. For a replacement, select the current name. The VIP line edits a different seat.'},
 {title:'Choose a member',topic:1,edit:true,seat:'2-2',target:'.train-person-fields label:first-child select',select:'demo-14',
  text:'Open Conductor and choose Willow. For an Awards train, open Conductor, search for a name and select the member. Check the award and reason.'},
 {title:'Save a private draft',topic:1,edit:true,seat:'2-2',target:'.train-schedule-actions button:nth-of-type(2)',
  text:'Save draft keeps your work private. You can return to it later. Members still see the last published schedule.'},
 {title:'Make it visible to members',topic:1,edit:true,seat:'2-2',target:'.train-schedule-actions .train-primary',
  text:'Select Review & publish, check names, VIPs, times and warnings, then confirm with Publish this week. This practice screen cannot publish.'},
 {title:'Gift train',topic:2,seat:'0-1',target:'[data-tour=gift]',gift:true,
  text:'Select a published train and choose Gift train. Pick Willow to conduct for Sage. In a draft, use Apply to draft.'},
 {title:'Gifted conductor',topic:2,seat:'0-1',gifted:true,target:'[data-tour=gift]',
  text:'Sage keeps the cooldown. Willow conducts. Use Edit gift to change or remove it, then Publish changes. Other trains stay the same.'},
 {title:'Find the train rules',topic:3,target:'[data-train-tab="Rules"]',
  text:'Open Rules for eligibility and attendance. Expand Scheduler controls & leadership notes for the detailed scheduling rules.'},
 {title:'Find train settings',topic:3,target:'[data-train-tab="Settings"]',
  text:'Settings shows the weekday Awards cooldown, default VIP and leadership rotation. Only the portal owner can change these settings.'},
 {title:'See who’s next',topic:3,target:'[data-train-tab="Rotation queue"]',
  text:'In Rotation queue, search by name to see a member’s place and last completed Rotation turn.'},
 {title:'Look up past trains',topic:3,target:'[data-train-tab="History"]',
  text:'Open History to check past assignments. You can search by member, dates and attendance.'},
 {title:'Show just the rotation',topic:3,page:'History',target:'.th-type-tabs [data-value="rotation"]',
  text:'Select Alliance Rotation Train above the search box. Expand an entry to see its details. Finish to return to your schedule.'}
];

export function createTrainTour({week,renderSample,practiceSwap,practiceGift}){
 const el=(tag,cls,text)=>{
  const node=document.createElement(tag);
  if(cls)node.className=cls;
  if(text)node.textContent=text;
  return node;
 };
 const button=(text,fn,cls)=>{
  const b=el('button',cls,text);
  b.type='button';
  b.onclick=fn;
  return b;
 };
 function start(){
  const sample=example(week());
  const dialog=el('dialog','train-guide'),stage=el('div','tg-stage'),station=el('section','tg-station');
  dialog.setAttribute('aria-label','Train tutorial');
  station.dataset.section='trains';
  const top=el('div','tg-bar'),close=button('×',()=>dialog.close(),'tg-close');
  close.setAttribute('aria-label','Close train tutorial');
  top.append(el('strong',null,'Train tutorial'),el('span',null,'Practice only'),close);
  const jumps=el('div','tg-jumps'),card=el('div','tg-card'),progress=el('progress');
  progress.max=steps.length;
  progress.setAttribute('aria-label','Tutorial progress');
  const info=el('div','tg-info'),title=el('h2'),text=el('p'),actions=el('div','tg-actions');
  info.setAttribute('aria-live','polite');
  info.append(title,text);
  const back=button('Back',()=>show(index-1)),next=button('Next',advance,'tg-next'),count=el('span');
  actions.append(back,count,next);
  card.append(progress,info,actions);
  topics.forEach((topic,n)=>jumps.append(button(topic,()=>show(steps.findIndex(step=>(step.topic||0)===n)))));
  stage.append(station);
  dialog.append(top,jumps,stage,card);
  dialog.onclose=()=>dialog.remove();
  document.body.append(dialog);
  const draw=renderSample(station,sample);
  let index=0,target;
  function advance(){
   if(index===steps.length-1)dialog.close();
   else show(index+1);
  }
  function center(){
   if(!target?.isConnected)return;
   target.scrollIntoView({block:'center',inline:'center',behavior:'instant'});
  }
  function show(i){
   index=i;
   const step=steps[i];
   title.textContent=step.title;
   text.textContent=step.text;
   progress.value=i+1;
   count.textContent=(i+1)+' / '+steps.length;
   back.disabled=i===0;
   next.textContent=i===steps.length-1?'Finish':step.swap?'Practise swap':step.gift?'Gift train':'Next';
   [...jumps.children].forEach((b,n)=>b.setAttribute('aria-pressed',String(n===(step.topic||0))));
   station.querySelectorAll('[inert]').forEach(node=>node.inert=false);
   station.querySelector('.tg-glow')?.classList.remove('tg-glow');
   next.onclick=advance;
   draw(step);
   target=station.querySelector(step.target);
   if(!target){next.focus({preventScroll:true});return;}
   // Only the exercise control can be reached by touch, mouse or keyboard.
   for(let child=target;child!==station;child=child.parentElement){
    for(const peer of child.parentElement.children)if(peer!==child)peer.inert=true;
   }
   target.classList.add('tg-glow');
   const proceed=step.gift?()=>practiceGift(sample,advance):step.swap?()=>practiceSwap({...sample,rows:sample.published.rows},advance):advance;
   next.onclick=proceed;
   if(step.select){
    const apply=target.onchange;
    target.onchange=event=>{
     if(target.value!==step.select){text.textContent='Try again. Choose Willow from the Conductor list.';return;}
     apply?.call(target,event);
     advance();
    };
   }else target.onclick=proceed;
   target.focus({preventScroll:true});
   center();
  }
  const observer=new ResizeObserver(center);
  observer.observe(stage);
  dialog.addEventListener('close',()=>observer.disconnect());
  dialog.showModal();
  show(0);
 }
 return {start};
}

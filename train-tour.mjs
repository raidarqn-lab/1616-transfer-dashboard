import {AWARDS_PLAN} from './train-awards-plan.mjs?v=rotation-vip-1';
import {dayIndex,dayLimits,limitLabel,weekLimits} from './vs-daily-limits.mjs?v=1';
import {holdOverCandidate,holdOverDates} from './train-rotation.mjs?v=protection-1';
import {protectionIcon,protectionRule} from './vs-train-protection.mjs?v=weeks-1';

// Exercises use the same controls as the station, with an isolated example week.
function example(week){
 const players=['Sage','Rio','Cedar','Ivy','Juniper','Oak','Sky','Ash','Lake','Pine','Birch','Rose','Hazel','Reed','Willow'].map((name,i)=>({
  name,key:'demo-'+i,rank:i===10||i===12?'R4':'R3',active:true,
  vs:100000000-i*1000000,donations:50000-i*500,trainTimezone:i%2?'Asia/Seoul':'America/Vancouver'
 }));
 const rows=players.slice(0,14).map(({name,key},i)=>({
  day:i>>1,slot:i%2+1,playerKey:i===5?'':key,name:i===5?'':name,status:'scheduled',reason:i===0?'Top VS Score':''
 }));
 const trips=[{
  id:'practice',date:week,time:'00:00',ownerUid:'sage',ownerName:'Sage',vipUid:'rio',vip:'Rio',
  riders:[{uid:'ivy',name:'Ivy',carriage:1},{uid:'oak',name:'Oak',carriage:1},{uid:'sky',name:'Sky',carriage:2}],
  cargo:{paid:false,robberies:1,vipCars:[1,3],raids:[{name:'Fox',loot:[[200364,1]]}],
   cars:Array.from({length:5},(_,i)=>[[520007,6,0,6],[510026,50,0,50],[560006,1,0,1],
    i===1?[200364,1,1,0]:[520005,6,0,6],[520006,6,0,6],[200221,20,0,20]])}
 }];
 return {week,players,trips,trainToday:week,giftsSupported:true,departuresSupported:true,vipSupported:true,rotationStart:week,
  quickCompletionSupported:true,settingsRevision:1,canConfigure:true,cooldownDays:14,defaultVipPlayerKey:'demo-5',leadershipOverrides:{},
  published:{mode:'win',rows},draft:{mode:'win',rows},history:[{slot:2,date:week,playerKey:'demo-1',name:'Rio',status:'completed'}]};
}
// The first step of each section supplies its jump label. Reordering a lesson
// never changes its destination or the position of another section.
const menu=label=>'[data-train-tab="'+label+'"]';
const seat=key=>'[data-seat="'+key+'"] .tl-pick';
const steps=[
 {section:'Swap times',title:'Move a departure',target:'[data-tour=times]',swap:true,
  text:'In Schedule, choose the week and Edit departure times. Tap Sage, then tap Ivy or drag Sage onto Ivy. Try Undo.'},
 {title:'Check before publishing',target:'[data-tour=times]',
  text:['Tap a server time, choose a new time and select Apply time. Reset to default restores 00:00 or 06:00.','On a published schedule, Publish changes goes live immediately. In the planner, Apply to draft only updates your edits. Save the draft or review and publish it.']},
 {section:'Conductors',title:'Change who gets a train',target:'[data-tour=conductors]',
  text:'Choose Edit train conductors to assign someone new. To keep the same winners and change only their times, use Edit departure times.'},
 {title:'Pick a seat',edit:true,target:'[data-seat="2-2"] .tl-pick',
  text:'Select Choose conductor on Wednesday’s Rotation train. For a replacement, select the current name. The VIP line edits a different seat.'},
 {title:'Choose a member',edit:true,seat:'2-2',target:'.train-person-fields label:first-child select',select:'demo-14',
  text:'Open Conductor and choose Willow. For an Awards train, select a suggested conductor or search the roster in the seat panel. Check the award and reason.'},
 {title:'Save a private draft',edit:true,seat:'2-2',target:'.train-schedule-actions button:nth-of-type(2)',
  text:'Save draft keeps your work private. You can return to it later. Members still see the last published schedule.'},
 {title:'Make it visible to members',edit:true,seat:'2-2',target:'.train-schedule-actions .train-primary',
  text:['Select Publish. Check times, conductors and VIPs. Confirm with Publish this week to update the member Passport.','An assigned conductor needs a reason before publication. Unfilled conductor slots remain “To be announced.”']},
 {section:'Gift train',title:'Gift train',seat:'0-1',target:'[data-tour=gift]',gift:true,
  text:'Select a published train and choose Gift train. Pick Willow to conduct for Sage. In a draft, use Apply to draft.'},
 {title:'Gifted conductor',seat:'0-1',gifted:true,target:'[data-tour=gift]',
  text:['Sage keeps the cooldown. Willow conducts. Use Edit gift to change or remove it, then Publish changes. Other trains stay the same.','A gifted Rotation turn still belongs to its original owner.']},
 {section:'Find tools',title:'Find the train rules',page:'Menu',target:menu('Rules'),
  text:'Choose Trains → Rules in the sidebar or Rules beside the title. Open Scheduler controls & leadership notes for eligibility and attendance.'},
 {title:'Find train settings',page:'Menu',target:menu('Settings'),
  text:'Settings shows the weekday Awards cooldown, default VIP and leadership rotation. Only the portal owner can change these settings.'},
 {title:'Weekday Awards cooldown in days',page:'Settings',target:'.train-settings-form input[type=number]',
  text:'Set 0–365 days and choose Save cooldown.'},
 {title:'Default VIP for both trains',page:'Settings',target:'.train-settings-form select',
  text:['The VIP default applies to new assignments. It never replaces a manually selected VIP.','Saved changes update the member rules. Published schedules stay unchanged.']},
 {title:'Leadership Rotation',page:'Settings',target:'.train-leaders input[type=search]',
  text:['R4 and R3+ are included by default. Selected players skip the regular train queue. This never changes rank or access.',
   'Search and tick names, or choose Reset to ranks. Use Save rotation to apply the list.']},
 {title:'Edit VIP',target:'[data-seat="1-1"] .tl-vip',
  text:'A VIP seat is separate from conducting. It never uses a Rotation turn or starts an Awards cooldown.'},
 {title:'VIP on both trains',seat:'1-1',edit:true,target:'[data-vip="1-1"]',
  text:'Choose a VIP under the conductor or during publication review. Publish the week to show the change to members.'},
 {title:'Train messages',page:'Messages',target:'.train-message-controls select',
  text:'Check the schedule before copying. Copying does not send or publish anything.'},
 {title:'Export week image',target:'.train-export-week',text:'Preview both published trains as a PNG.'},

 {section:'Awards Train',title:'Default weekly Awards plan',target:seat('0-1'),
  text:['Check the server time for each departure.','The conductor appears above the VIP. Read the award reason below the conductor. Check for swapped departures.']},
 {title:'Previous week’s VS strategy',edit:true,target:'.train-vs-summary',
  text:AWARDS_PLAN[0].description},
 {title:'Clear seat',edit:true,seat:'0-1',target:'[data-tour=clear-seat]',
  text:'Clear a draft conductor to choose someone else or run Autofill schedule. Clearing removes the gift and reason. The VIP stays assigned. Automatic recommendations refresh with the scores. Manual selections stay in place.'},
 {title:'Autofill schedule',edit:true,target:'[data-tour=autofill]',
  text:'One click fills eligible performance and weekend leadership awards plus Tuesday through Sunday Rotation seats. Review the open seats before saving. Existing bookings stay in place.'},
 {title:'Alliance Standout',edit:true,seat:'2-1',target:'.tl-preview textarea',
  text:'Choose Standouts on Wednesday and Friday. Record the dice winner on Thursday. Add a reason for each conductor. Members can read it.'},
 {title:'Saturday & Sunday · Awards Train',target:seat('5-1'),
  text:['Weekend turns follow the leadership rotation order.','Leadership Rotation members can conduct one Awards Train from Monday through Sunday, including weekend turns. Everyone else can still win one weekday award per week. The 06:00 Rotation Train and VIP seats are separate. If a weekday winner has a weekend turn, the planner suggests a swap with next week’s leader for the same day if both qualify. Leadership reviews conflicts. Published bookings stand.']},

 {section:'Rotation queue',title:'Golden Hammer Award',target:seat('0-2'),
  text:['Golden Hammer Award · chosen by leadership · no Awards cooldown',
   'Golden Hammer recipients keep their regular rotation turn. Monday never moves them to the back of the queue.']},
 {title:'Review Rotation seats',edit:true,target:seat('1-2'),
  text:'Only members outside Leadership Rotation can conduct this train. Pick Monday’s Golden Hammer manually. Autofill schedule keeps bookings and fills Tuesday through Sunday in queue order.'},
 {title:'See who’s next',page:'Menu',target:menu('Rotation queue'),
  text:['In Rotation queue, search by name to see a member’s place and last completed Rotation turn.','Departed members drop out. Newly eligible members join the queue. Name changes keep the same member’s turn history.']},
 {title:'Alliance Rotation queue',page:'Rotation queue',target:'.train-queue-toolbar input',
  text:'The queue continues across months. Scheduled, completed and recorded turns move the owner to the back. Excused absences, no-shows, Awards, VIP seats, purchases and passenger rides leave the queue unchanged.'},
 {title:'VS Hold · Rotation history',page:'Rotation queue',target:'.train-rotation-queue button',
  text:protectionRule},
 {title:'Full rotation starts at next turn',target:seat('1-2'),
  text:'Keep that week’s booking. At your next regular turn, move to the back for one full rotation.'},

 {section:'Health · Train rescue',title:'Rescue this day',rescue:'protect',target:'[data-demo-day=mon]',
  text:'Select + (Health) beside a VS score to protect one player for that day. If fewer than two days still count, the 06:00 train penalty clears.'},
 {title:'Undo rescue',rescue:'undo',target:'[data-demo-day=mon]',
  text:'Select the checkmark (Protected) to remove protection. The penalty returns if two days qualify again.'},
 {title:'Health excuse',rescue:'low',target:'[data-demo-day=thu]',
  text:'Scores below the daily minimum carry no train penalty.'},
 {title:'Protected',rescue:'review',target:'[data-demo-day=thu]',
  text:'Scores, rank reviews, award eligibility and bookings stay unchanged. The player’s Trains tab records each change.'},

 {section:'Attendance',title:'Mark completed',target:'[data-completion-key="0-1"]',
  text:'Use Mark completed on a published train to save attendance immediately. Undo completion reverses it. Future trains cannot be marked completed. Use Edit train conductors for other attendance options.'},
 {title:'Confirm Rotation completions',target:'[data-rotation-complete]',
  text:'Confirm all completed reviews and completes eligible published Alliance Rotation trains through today in the selected week. It skips future trains, Awards trains, unassigned slots and attendance exceptions.'},
 {title:'Award, reason & attendance',edit:true,seat:'0-2',target:'.train-assignment-details summary',
  text:'In Edit train conductors, select the train and open its attendance details. Change the award, reason or status. Review and publish the correction.'},
 {title:'Attendance source',edit:true,seat:'0-2',target:'.train-detail-fields select',
  text:'At week’s end, the schedule assumes unchanged assignments were completed. History distinguishes these from confirmed attendance. Manual changes and Undo are preserved.'},

 {section:'History',title:'Train stats',page:'Menu',target:menu('Stats'),
  text:'Use Stats to compare recorded rides, assignments and train rewards by period.'},
 {title:'Distribution',page:'Stats',target:'.ts-columns button',
  text:'Choose a period and a role. Select a bar to filter the players by count. Recorded rides come from manifests. Assignments use schedule history.'},
 {title:'Train rewards',page:'Stats',target:'.ts-head button:last-child',
  text:'Filter by player or role to compare original, robbed and retained cargo. Totals describe carriage contents. Individual payouts are separate.'},
 {title:'Look up past trains',page:'Menu',target:menu('History'),
  text:'Open Trains → History. Assignments & rides opens first. Choose Departures to compare trains or Carriages to inspect one train.'},
 {title:'Departures',review:'tabular',target:'.tr-switch [data-mode=records]',
  text:'Sort departures or compare reward totals. Choose Assignments & rides for attendance.'},
 {title:'Show just the rotation',page:'History',target:'.th-type-tabs [data-value="rotation"]',
  text:'Select Alliance Rotation Train above the search box. Expand an entry to see its details.'},
 {title:'View train',review:'tabular',target:'.tr-open',
  text:'Filter by player, date or outcome. Select View train on a departure to see its carriages.'},
 {title:'Pocket manifest',review:'pocket',target:'.tr-layouts [data-view=overhead]',
  text:'Pocket manifest lists riders beside each carriage. Under Visual options, choose Overhead for a horizontal train.'},
 {title:'Overhead',review:'overhead',target:'.tr-layouts [data-view=heist]',
  text:'Select a carriage to inspect its cargo. Switch to MD Heist to spot stolen items.'},
 {title:'MD Heist',review:'heist',target:'.tp-bay:nth-child(2) .tp-slot:nth-child(4)',inspect:true,
  text:'The robber marks stolen cargo. Select an item to check losses and the robber when known.'},
 {title:'Passenger Passport',review:'heist',target:'.tp-bay:nth-child(2) .tp-person button',passport:true,
  text:'Tap Ivy to see rides, travel buddies and carriage rewards. Close the passport to return to this train.'}
];

// Work from a self-contained Hold week with two excesses and one low day.
// Re-evaluate actual queue eligibility for each step. This demonstration has
// no save function and never emits a change to the signed-in member's schedule.
function renderRescue(root,step,el){
 const week='2026-12-21',limits=weekLimits();
 const values=[['mon','Monday',week,15500000],['wed','Wednesday','2026-12-23',16300000],['thu','Thursday','2026-12-24',6400000]];
 const profile={daily:{vs:{days:Object.fromEntries(values.map(([, ,date,score])=>[date,score]))}}};
 const protectedDays=new Map();
 if(step==='undo')protectedDays.set(week,{protected:true});
 if(step==='review')protectedDays.set('2026-12-24',{protected:true});
 const qualifies=holdOverDates('hold',week,profile,undefined,protectedDays,limits);
 const count=values.filter(([, ,date])=>!protectedDays.has(date)&&holdOverCandidate('hold',week,profile,date,undefined,limits)).length;
 const header=el('div','tg-player'),player=el('strong',null,'Sage');
 player.translate=false;
 header.append(player,el('span',null,'Alliance Duel / VS'),el('b',null,'Hold'));
 const result=el('div','tg-verdict');result.setAttribute('role','status');
 result.dataset.penalty=String(qualifies.length>0);
 const amount=el('b',null,count+' / 2');amount.dir='ltr';
 result.append(amount,el('span',null,qualifies.length?'Back of queue for one full rotation':'No rotation penalty'));
 root.replaceChildren(header,result);
 for(const [id,label,date,score] of values){
  const line=el('div','tg-score'),day=el('span',null,label),active=protectedDays.has(date),toggle=el('button');
  const range=el('small',null,limitLabel(dayLimits('hold',limits,dayIndex(date))));
  range.dir='ltr';range.translate=false;day.append(range);
  const points=el('strong',null,score.toLocaleString(document.documentElement.lang||'en'));
  if(qualifies.includes(date)){
   const badge=el('small',null,'OVER');
   badge.translate=false;points.append(badge);
  }
  if(!holdOverCandidate('hold',week,profile,date,undefined,limits))points.append(el('small',null,'Below target'));
  toggle.type='button';toggle.dataset.demoDay=id;
  toggle.setAttribute('aria-pressed',String(active));
  toggle.append(protectionIcon(active),el('span',null,active?'Protected':'Health'));
  line.append(day,points,toggle);
  root.append(line);
 }
}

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
  const sections=new Map();
  steps.forEach(({section},i)=>{
   if(!section)return;
   const jump=button(section,()=>show(i));
   sections.set(i,jump);jumps.append(jump);
  });
  const rescue=el('section','tg-rescue');
  rescue.hidden=true;
  stage.append(station,rescue);
  dialog.append(top,jumps,stage,card);
  dialog.onclose=()=>dialog.remove();
  document.body.append(dialog);
  const draw=renderSample(station,sample);
  let index=0,target,generation=0;
  function advance(){
   if(index===steps.length-1)dialog.close();
   else show(index+1);
  }
  function center(){
   if(!target?.isConnected)return;
   target.scrollIntoView({block:'center',inline:'center',behavior:'instant'});
  }
  async function show(i){
   const run=++generation;
   index=i;
   const step=steps[i];
   title.textContent=step.title;
   text.replaceChildren();
   for(const line of [step.text].flat()){
    if(text.childNodes.length)text.append(' ');
    text.append(el('span',null,line));
   }
   progress.value=i+1;
   count.textContent=(i+1)+' / '+steps.length;
   back.disabled=i===0;
   next.textContent=i===steps.length-1?'Finish':step.swap?'Practise swap':step.gift?'Gift train':'Next';
   const active=[...sections.keys()].findLast(n=>n<=i);
   for(const [n,b] of sections)b.setAttribute('aria-pressed',String(n===active));
   station.querySelectorAll('[inert]').forEach(node=>node.inert=false);
   station.querySelector('.tg-glow')?.classList.remove('tg-glow');
   next.onclick=advance;
   target=null;
   const scene=step.rescue?rescue:station;
   station.hidden=!!step.rescue;
   rescue.hidden=!step.rescue;
   if(!step.rescue)rescue.replaceChildren();
   const ready=step.rescue?renderRescue(rescue,step.rescue,el):draw(step);
   if(ready)await ready;
   if(run!==generation||!dialog.open)return;
   info.scrollTop=0;
   stage.scrollTop=0;
   target=scene.querySelector(step.target);
   if(!target){next.focus({preventScroll:true});return;}
   // Only the exercise control can be reached by touch, mouse or keyboard.
   if(step.rescue){
    // Keep the example scores and queue result available to screen readers.
    for(const item of scene.querySelectorAll('button'))item.disabled=item!==target;
    const verdict=scene.querySelector('.tg-verdict');
    verdict.id='tg-verdict';
    const line=target.closest('.tg-score');
    line.firstChild.id='tg-day';line.children[1].id='tg-points';
    target.setAttribute('aria-describedby','tg-day tg-points tg-verdict');
   }else for(let child=target;child!==scene;child=child.parentElement){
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
   }else if(!step.passport&&!step.inspect){
    // Native fields are safe to try. Keep focus on the field until Next.
    if(target.matches('select')){
     const change=target.onchange;
     target.onchange=event=>{change?.call(target,event);advance();};
    }else if(!target.matches('input,textarea'))target.onclick=event=>{event.preventDefault();proceed();};
   }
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

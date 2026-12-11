const steps=[
 {title:'Welcome to your train station',text:'Start here to see this week’s progress, who is next in the rotation and the default VIP. This tour shows you around without saving or publishing changes.',tab:'Schedule',target:'[data-tour="overview"]'},
 {title:'Choose the week',text:'Use the date or week arrows to look ahead or check an earlier schedule. “This week” brings you back. The published badge tells you what members can see.',tab:'Schedule',target:'[data-tour="week"]'},
 {title:'Two trains, side by side',text:'Each day has an Awards Train and an Alliance Rotation Train. The conductor is the large name; the VIP is a separate seat underneath. Open “Why this member?” to see the reason.',tab:'Schedule',target:'.train-schedule-card'},
 {title:'Confirm completed journeys',text:'Use “Mark completed” on an individual train. “Confirm all completed” reviews the Rotation trains through today in this week. Attendance saves immediately; each completed card has Undo.',tab:'Schedule',target:'.train-column-heading.rotation'},
 {title:'Plan privately, then publish',text:'“Edit schedule” opens the planner. Choose Win or Save Week, fill empty assignments, and edit conductors or VIPs. Save draft keeps changes private. Review & publish shows the exact week before making it visible to members.',tab:'Schedule',editing:true,target:'[data-tour="planning"]'},
 {title:'Know whose turn is next',text:'The queue continues across months. Current R4s are excluded, and eligible members return after leaving R4. Search for a member to find their place and last completed Rotation turn.',tab:'Rotation queue',target:'.train-queue-toolbar'},
 {title:'Look back with confidence',text:'Filter history by train type, member, dates or attendance. Expand an entry for more detail, including whether completion was recorded or assumed at week end.',tab:'History',target:'.th-type-tabs'},
 {title:'The rules are always here',text:'Check eligibility, the 14-day Awards cooldown, Win and Save Week scoring, and VIP rules whenever you need them. You can replay this tour from the welcome banner.',tab:'Rules',target:'[data-tour="rules"]>h2'}
];

export function createTrainTour({root,getView,setView,canStart,restore}){
 let panel=null,highlight=null,index=0,previousView=null,opener=null;
 const el=(tag,text,cls)=>{const node=document.createElement(tag);if(text)node.textContent=text;if(cls)node.className=cls;return node;};
 const stop=()=>{if(!panel)return;highlight?.classList.remove('train-tour-highlight');panel.remove();panel=null;document.removeEventListener('keydown',onKey);restore(previousView);opener?.focus({preventScroll:true});};
 const onKey=event=>{if(event.key==='Escape'){event.preventDefault();stop();}};
 const action=(label,fn,cls)=>{const button=el('button',label,cls);button.type='button';button.onclick=fn;return button;};
 function show(){
  highlight?.classList.remove('train-tour-highlight');const step=steps[index];setView({tab:step.tab,editing:Boolean(step.editing)});
  panel.replaceChildren();const top=el('div',null,'train-tour-top'),close=action('×',stop);close.setAttribute('aria-label','Close train tutorial');top.append(el('span','GUIDED TOUR · '+(index+1)+' OF '+steps.length),close);
  const title=el('h2',step.title);title.id='train-tour-title';const copy=el('p',step.text);copy.id='train-tour-copy';const progress=el('progress');progress.max=steps.length;progress.value=index+1;progress.setAttribute('aria-label','Tutorial progress');
  const footer=el('div',null,'train-tour-actions'),back=action('Back',()=>{index--;show();}),next=action(index===steps.length-1?'Finish tour':'Next →',()=>{if(index===steps.length-1)stop();else{index++;show();}},'train-primary');back.disabled=index===0;footer.append(back,next);panel.append(top,title,copy,progress,footer);
  highlight=root.querySelector(step.target)||root.querySelector('.train-workspace-body h2');highlight?.classList.add('train-tour-highlight');highlight?.scrollIntoView({block:'center',behavior:'auto'});next.focus({preventScroll:true});
 }
 return {start(){if(panel){show();return;}if(!canStart())return;opener=document.activeElement;previousView=getView();index=0;panel=el('aside',null,'train-tour-panel');panel.setAttribute('role','dialog');panel.setAttribute('aria-labelledby','train-tour-title');panel.setAttribute('aria-describedby','train-tour-copy');root.append(panel);document.addEventListener('keydown',onKey);show();},stop};
}

const el=(tag,text)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;return node;};
const dateOf=value=>new Date(String(value).slice(0,10)+'T00:00:00Z');
export function scoreWeekStart(value=new Date().toISOString().slice(0,10)){
 const date=dateOf(value);if(!Number.isFinite(date.getTime()))throw Error('Choose a valid week.');
 date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7);return date.toISOString().slice(0,10);
}
export function shiftScoreWeek(week,offset){const date=dateOf(scoreWeekStart(week));date.setUTCDate(date.getUTCDate()+7*offset);return date.toISOString().slice(0,10);}
export function scoreWeekLabel(week,locale='en'){
 const start=dateOf(week),end=dateOf(week);end.setUTCDate(end.getUTCDate()+6);
 const format=new Intl.DateTimeFormat(locale,{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
 return format.formatRange(start,end);
}
function chevron(direction){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',direction==='previous'?'m14 6-6 6 6 6':'m10 6 6 6-6 6');svg.append(path);return svg;}
export function createScoreWeekNavigation({week,onChange,onReports}){
 const root=el('div');root.className='score-week-toolbar';root.setAttribute('aria-label','Score week navigation');
 const group=el('div');group.className='score-week-switcher';const previous=el('button'),next=el('button'),choose=el('button'),current=el('button','This Week'),reports=el('button','Player Reports');
 for(const b of [previous,next,choose,current,reports])b.type='button';
 previous.setAttribute('aria-label','Previous week');next.setAttribute('aria-label','Next week');previous.title='Previous week';next.title='Next week';previous.append(chevron('previous'),el('span','Previous'));next.append(el('span','Next'),chevron('next'));
 choose.className='score-week-label';choose.setAttribute('aria-expanded','false');choose.setAttribute('aria-label','Choose week');
 const eyebrow=el('small','SCORE WEEK'),range=el('strong');choose.append(eyebrow,range);current.className='score-current-week';reports.className='score-player-reports';reports.onclick=()=>onReports?.();
 const picker=el('div');picker.className='score-week-picker';picker.hidden=true;const label=el('label','Jump to a week'),input=el('input'),close=el('button','Done');input.type='date';input.setAttribute('aria-label','Score week beginning');close.type='button';label.append(input);picker.append(label,close,el('small','Choose any date; the week starts on Monday.'));
 group.append(previous,choose,next,picker);root.append(group,current,reports);let selected;
 const dismiss=()=>{picker.hidden=true;choose.setAttribute('aria-expanded','false');};
 function update(value){selected=scoreWeekStart(value);range.textContent=scoreWeekLabel(selected);input.value=selected;current.disabled=selected===scoreWeekStart();choose.title='Choose week · '+range.textContent;dismiss();}
 function move(value){const normalized=scoreWeekStart(value);if(normalized===selected){dismiss();return;}update(normalized);onChange(normalized);}
 previous.onclick=()=>move(shiftScoreWeek(selected,-1));next.onclick=()=>move(shiftScoreWeek(selected,1));current.onclick=()=>move(scoreWeekStart());
 choose.onclick=()=>{picker.hidden=!picker.hidden;choose.setAttribute('aria-expanded',String(!picker.hidden));if(!picker.hidden)input.focus();};close.onclick=()=>{dismiss();choose.focus();};input.onchange=()=>{if(input.value)move(input.value);};
 root.onkeydown=event=>{if(event.key==='Escape'){dismiss();choose.focus();}if(event.target===input)return;if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();move(shiftScoreWeek(selected,event.key==='ArrowLeft'?-1:1));}};
 update(week);return{element:root,update};
}

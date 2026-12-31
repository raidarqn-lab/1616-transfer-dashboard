// One minute boundary for the rosters and profile. Detached rows drop out on the next tick.
const clocks=new Map(),formats=new Map();
let timer;
export function localTime(zone,now=new Date()){
 if(typeof zone!=='string'||!zone.trim())return '—';
 try{
  if(!formats.has(zone))formats.set(zone,new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}));
  return formats.get(zone).format(now);
 }
 catch{return '—';}
}
function tick(){
 clearTimeout(timer);timer=null;
 const now=new Date(),values=new Map();
 for(const [node,zone] of clocks){
  if(!node.isConnected){clocks.delete(node);continue;}
  if(!values.has(zone))values.set(zone,localTime(zone,now));
  node.textContent=values.get(zone);
 }
 schedule();
}
function schedule(){
 if(clocks.size&&!timer&&!document.hidden)timer=setTimeout(tick,60000-Date.now()%60000);
}
if(typeof document!=='undefined')document.addEventListener('visibilitychange',()=>{
 if(document.hidden){clearTimeout(timer);timer=null;}else tick();
});
export function playerClock(el,player){
 const zone=String(player.server)==='1616'?(player.rosterTimezone||player.rosterEstimatedTimezone):null;
 const clock=el('span',localTime(zone));
 clock.dir='ltr';clock.style.fontVariantNumeric='tabular-nums';
 if(clock.textContent!=='—'){
  clock.className='player-time-digits';
  clock.title=zone;
  clocks.set(clock,zone);schedule();
  if(!player.rosterTimezone){
   const group=el('span'),mark=el('span','≈');
   group.dir='ltr';group.className='estimated-clock';
   mark.title='Estimated from profile country';
   mark.setAttribute('role','img');
   mark.setAttribute('aria-label',mark.title);
   clock.title=mark.title;
   group.title=mark.title;
   group.append(mark,clock);
   return group;
  }
 }
 return clock;
}
export function rosterTimeCell(el,player){
 const cell=el('td');
 cell.append(playerClock(el,player));
 return cell;
}

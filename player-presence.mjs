// The game supplies presence only in some alliance roster observations.
// Age an online flag locally even if the roster stays open or is cached.
export const ONLINE_MS=120000;
const ACTIVITY_MS=30000;
function rosterReading(value,now){
 const {online,observedMs:sample,lastSeenMs:last}=value||{};
 if(typeof online!=='boolean'||!Number.isSafeInteger(sample)||!Number.isSafeInteger(last)||
    sample<1e12||sample>now||last<1e12||last>sample+999||last>now||
    (online&&last!==sample))return null;
 return {online:online&&now-sample<ONLINE_MS,at:last,observed:sample};
}

export function memberPresence(value,now=Date.now(),allowActivity=true){
 const roster=rosterReading(value,now);
 const activity=value?.activityMs;
 if(!allowActivity||roster?.online||!Number.isSafeInteger(activity)||activity<1e12||
    activity>now||now-activity>=ACTIVITY_MS)return roster;
 // Roster clocks have second precision. Never supersede the same second,
 // or reinterpret a damaged roster as a standalone activity observation.
 if(roster){
  if(Math.floor(activity/1000)<=Math.floor(roster.observed/1000))return roster;
 }else if(['online','observedMs','lastSeenMs'].some(k=>Object.hasOwn(value,k)))return null;
 return {...roster,likely:true,activity};
}

const readings=new WeakMap();
let timer,locale,format,relative;
const tr=label=>globalThis.NovaHubI18n?.t(label)||label;
function paint(node,now){
 const entry=readings.get(node);
 if(!entry)return Infinity;
 const lang=document.documentElement.lang||'en';
 if(lang!==locale){
  locale=lang;
  format=new Intl.DateTimeFormat(lang,{year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit',timeZoneName:'short'});
  relative=new Intl.RelativeTimeFormat(lang,{numeric:'always',style:'short'});
 }
 const v=memberPresence(entry.value,now,entry.allowActivity);
 let caption=tr('Status unknown'),detail=tr('No verified roster reading'),next=Infinity;
 if(v?.at){
  const elapsed=now-v.at;
  const [step,unit]=elapsed<3600000?[60000,'minute']:elapsed<86400000?[3600000,'hour']:[86400000,'day'];
  const age=elapsed<60000?tr('Just now'):relative.format(-Math.floor(elapsed/step),unit);
  caption=v.online?tr('Online'):tr('Last seen')+' '+age;
  detail=tr(v.online?'Observed online':'Last seen')+' · '+format.format(v.at);
  next=v.online?v.observed+ONLINE_MS:v.at+(Math.floor(elapsed/step)+1)*step;
 }
 if(v?.likely){
  caption=tr('Likely online');
  detail=tr('Estimated from recent activity')+' · '+format.format(v.activity)+(v.at?'\n'+detail:'');
  next=v.activity+ACTIVITY_MS;
 }
 if(node.textContent!==caption)node.textContent=caption;
 if(node.title!==detail)node.title=detail;
 const state=!v?'unknown':v.online?'online':v.likely?'likely':'seen';
 if(node.dataset.state!==state)node.dataset.state=state;
 if(entry.button){
  const flag=entry.button.querySelector('.profile-flag-badge')?.getAttribute('aria-label')||entry.flag;
  const description=[flag,caption,detail].filter(Boolean).join('. ');
  if(entry.button.getAttribute('aria-description')!==description)entry.button.setAttribute('aria-description',description);
 }
 return next;
}
let wakeAt=Infinity;
function arm(at){
 if(at>=wakeAt||document.hidden)return;
 clearTimeout(timer);wakeAt=at;
 timer=setTimeout(refresh,Math.max(20,at-Date.now()+10));
}
function refresh(){
 clearTimeout(timer);wakeAt=Infinity;
 if(document.hidden)return;
 const now=Date.now();
 let next=Infinity;
 for(const node of document.querySelectorAll('.player-presence')){
  if(!node.isConnected)continue;
  next=Math.min(next,paint(node,now));
 }
 arm(next);
}
export function presenceLabel(value,button=null,allowActivity=false){
 const node=document.createElement('span');
 node.className='player-presence';
 node.setAttribute('translate','no');
 readings.set(node,{value,button,allowActivity,flag:button?.getAttribute('aria-description')});
 arm(paint(node,Date.now()));
 return node;
}
if(typeof window!=='undefined'){
 window.addEventListener('nova-language-change',refresh);
 window.addEventListener('pageshow',refresh);
 document.addEventListener('visibilitychange',refresh);
 // The Hub keeps some tabs in the DOM. Recheck them after navigation.
 for(const event of ['hashchange','nova-records-open'])window.addEventListener(event,()=>requestAnimationFrame(refresh));
}

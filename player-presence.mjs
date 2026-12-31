import {matchesReading} from './player-reading-scope.mjs?v=1';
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
// A reported deadline is not evidence of current enforcement. Reuse the
// presence scheduler, including its visibility and language change handling.
function instant(value){
 if(typeof value!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|[+-]\d\d:\d\d)$/.test(value))return NaN;
 const day=value.slice(0,10),date=Date.parse(day);
 return Number.isFinite(date)&&new Date(date).toISOString().startsWith(day)?Date.parse(value):NaN;
}
export function chatRestriction(value,server,now=Date.now()){
 if(!matchesReading(value,server))return null;
 const end=instant(value.endsAt),observed=instant(value.observedAt);
 return observed>0&&observed<=now&&now<end?{end,observed}:null;
}
const minute=60000;
let units;
function duration(ms,lang){
 const long=ms>=24*60*minute,left=Math.ceil(ms/(long?60*minute:minute));
 if(units?.[0].resolvedOptions().locale!==lang)units=['day','hour','minute'].map(unit=>new Intl.NumberFormat(lang,{style:'unit',unit,unitDisplay:'narrow'}));
 const radix=long?24:60,major=Math.floor(left/radix),minor=left%radix;
 return [major?units[long?0:1].format(major):'',minor?units[long?1:2].format(minor):''].filter(Boolean).join(' ');
}
function paintRestriction(node,entry,now,lang){
 const {end,observed}=entry.restriction;
 if(now>=end||now<observed){node.remove();return Infinity;}
 const long=end-now>=24*60*minute;
 const step=long?60*minute:minute;
 const left=Math.ceil((end-now)/step);
 const next=long&&left===24?now+minute:end-(left-1)*step;
 if(entry.lang===lang&&entry.next===next)return next;
 const caption=tr('Reported chat restriction')+' · '+duration(end-now,lang);
 if(entry.lang!==lang){
  const info=tr('Reported end')+' · '+format.format(end)+'\n'+tr('Recorded')+' · '+format.format(observed);
  node.title=info;
  if(entry.detail){
   entry.detail.textContent=info;
   entry.date.textContent=info.split('\n')[0];
  }
 }
 entry.lang=lang;entry.next=next;
 const clock=entry.clock;
 clock.textContent=caption;
 clock.setAttribute('aria-label',caption+'. '+node.title);
 return next;
}
export function mountChatRestriction(host,player,profile=false){
 const restriction=chatRestriction(player.chatRestriction,player.server);
 if(!restriction||!player.key)return;
 const clock=document.createElement('time'),node=profile?document.createElement('details'):clock;
 node.className='reported-chat';node.translate=false;
 clock.dateTime=new Date(restriction.end).toISOString();
 let detail,date;
 if(profile){
  const summary=document.createElement('summary');detail=document.createElement('span');
  date=document.createElement('small');date.setAttribute('aria-hidden','true');summary.append(clock,date);node.append(summary,detail);
 }
 readings.set(node,{clock,detail,date,restriction,key:player.key,server:player.server});
 host.append(node);arm(paint(node,Date.now()));
}
// A fresh profile can revoke or correct the report already on screen.
export function reconcileChatRestriction(key,value){
 for(const node of document.querySelectorAll('#directory-results .reported-chat')){
  const entry=readings.get(node);
  if(!entry||entry.key!==key)continue;
  const host=node.parentElement;
  node.remove();
  if(value)mountChatRestriction(host,{key,server:entry.server,chatRestriction:value});
 }
}
function paint(node,now){
 const entry=readings.get(node);
 if(!entry)return Infinity;
 const lang=document.documentElement.lang||'en';
 if(lang!==locale){
  locale=lang;units=null;
  format=new Intl.DateTimeFormat(lang,{year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit',timeZoneName:'short'});
  relative=new Intl.RelativeTimeFormat(lang,{numeric:'always',style:'short'});
 }
 if(entry.restriction)return paintRestriction(node,entry,now,lang);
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
 for(const node of document.querySelectorAll('.player-presence,.reported-chat')){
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
 window.addEventListener('nova-language-change',()=>{
  refresh();
  for(const card of document.querySelectorAll('.chat-history'))readings.get(card)?.redraw?.();
 });
 window.addEventListener('pageshow',refresh);
 document.addEventListener('visibilitychange',refresh);
 // The Hub keeps some tabs in the DOM. Recheck them after navigation.
 for(const event of ['hashchange','nova-records-open'])window.addEventListener(event,()=>requestAnimationFrame(refresh));
}

// Deadline revisions chain through their observation times. A report may
// first arrive after its deadline, so no original sentence length is inferred.
export function chatHistory(rows,server,now=Date.now()){
 if(!Array.isArray(rows))return [];
 const groups=[],ends=new Set();
 for(const row of rows.slice(0,30)){
  if(!matchesReading(row,server))continue;
  const end=instant(row.endsAt),first=instant(row.firstSeenAt),last=instant(row.lastSeenAt);
  if(!(end>0&&first>0&&first<=last&&last<=now)||ends.has(end))continue;
  ends.add(end);
  const change=key=>{
   const at=instant(row[key]);
   return last<=at&&at<end&&at<=now?at:null;
  };
  const revised=change('revisedAt'),cleared=change('clearedAt');
  const previous=groups.at(-1)?.at(-1);
  if(!previous||!(previous.first===first||previous.first===revised))groups.push([]);
  groups.at(-1).push({first,end,revised,cleared});
 }
 return groups;
}
export function appendChatHistory(host,rows,server){
 const groups=chatHistory(rows,server);
 if(!groups.length)return;
 const card=document.createElement('section');
 card.className='owner-card chat-history';
 card.translate=false;
 const redraw=()=>drawChatHistory(card,groups);
 readings.set(card,{redraw});redraw();host.append(card);
}
function drawChatHistory(card,groups){
 const lang=document.documentElement.lang||'en';
 const date=new Intl.DateTimeFormat(lang,{year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit',timeZoneName:'short'});
 card.replaceChildren();
 const title=document.createElement('h3');
 title.textContent=tr('Chat restriction reports');card.append(title);
 for(const group of groups){
  const block=document.createElement('div');
  for(const {first,end,revised,cleared} of group){
   const line=document.createElement('dl');
   const add=(label,value)=>{
    const field=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');
    dt.textContent=label;dd.textContent=value;field.append(dt,dd);line.append(field);
   };
   add(tr('First seen'),date.format(first));
   add(tr('Reported end'),date.format(end));
   if(first<end)add(tr('Time left when first seen'),duration(end-first,lang));
   if(revised)add(tr('End time changed'),date.format(revised));
   if(cleared)add(tr('First seen cleared'),date.format(cleared));
   block.append(line);
  }
  card.append(block);
 }
}

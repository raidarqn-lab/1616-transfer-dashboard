import {saveWeekScore} from './train-awards-plan.mjs?v=rotation-vip-1';
import {stars} from './alliance-stars.mjs?v=1';

const shift=(date,n)=>new Date(Date.parse(date+'T00:00Z')+n*86400000).toISOString().slice(0,10);
const score=v=>v!==null&&v!==undefined&&String(v).trim()&&Number.isFinite(+v)&&+v>0?+v:null;
const awarded=r=>Number(r.slot??1)===1&&r.trainType!=='purchased';
const completed=r=>['completed','recorded'].includes(r.status);
const byName=(a,b)=>a.player.name.localeCompare(b.player.name,undefined,{sensitivity:'base'});
const byWait=(a,b)=>(a.last||'').localeCompare(b.last||'')||byName(a,b);

// Use only the ceremony explicitly associated with the preceding schedule week.
// An inferred week is labelled. Never assume the latest ceremony belongs here.
export async function previousStars(call,week){
 const read=event=>call({action:'hub-content-list',kind:'nvsp-stars',...(event!=null?{event}:{})});
 const first=await read();
 if(!first?.allowed)return null;
 const target=first.events.find(item=>item.week===shift(week,-7));
 if(!target)return null;
 const source=target.event===first.event?first:await read(target.event);
 if(!source.allowed||source.event!==target.event)return null;
 const wins=new Map();
 for(const r of source.results){
  if(r.event!==target.event||r.slot!==1||!r.key)continue;
  const category=stars.find(s=>s[0]===r.award);
  if(!category)continue;
  if(!wins.has(r.key))wins.set(r.key,[]);
  wins.get(r.key).push({title:category[1],unit:category[3],value:r.value});
 }
 return {wins,inferred:target.inferred};
}

export function candidates({players,row,week,rows,history=[],mode,cooldownDays=14,ceremony}){
 const date=shift(week,row.day),end=shift(week,6);
 const roster=new Map(players.map(player=>[player.key,{player,last:player.lastTrain<date?player.lastTrain:null,
  wins:ceremony?.wins.get(player.key)||[],vs:mode==='hold'?saveWeekScore(player,week):score(player.vs),donations:score(player.donations)}]));
 const track=r=>{
  const item=roster.get(r.playerKey);
  if(!item||!awarded(r)||!(completed(r)||r.status==='scheduled'))return;
  const delta=(Date.parse(date)-Date.parse(r.date))/86400000;
  if(delta>0&&completed(r)&&(!item.last||item.last<r.date))item.last=r.date;
  if(delta>0&&delta<cooldownDays&&(!item.until||item.until<shift(r.date,cooldownDays)))item.until=shift(r.date,cooldownDays);
  if(delta<0&&-delta<cooldownDays&&(!item.future||item.future>r.date))item.future=r.date;
 };
 for(const r of history)if(r.date<week||r.date>end)track(r);
 for(const r of rows){
  if(!awarded(r)||r.day===row.day||!roster.has(r.playerKey))continue;
  roster.get(r.playerKey).assigned=shift(week,r.day);
  track({...r,date:shift(week,r.day),status:r.status||'scheduled'});
 }
 const list=[...roster.values()];
 const free=list.filter(x=>!x.until&&!x.assigned&&!x.future&&x.player.active!==false);
 const standout=[2,4].includes(row.day);
 // For standouts prefer actual winners, then the best VS and donation results.
 // These are suggestions only. Dice rolls are never predicted.
 let n=0;
 function suggest(item,metric){
  if(!item||item.priority||n>=3)return;
  item.priority=++n;item.metric=metric;
 }
 if(standout){
  free.filter(x=>x.wins.length).sort((a,b)=>b.wins.length-a.wins.length||byWait(a,b)).forEach(x=>suggest(x,'stars'));
 }
 if(row.day<2||standout){
  const best=field=>free.filter(x=>x[field]!=null&&!x.priority).sort((a,b)=>
    (field==='vs'&&mode==='hold'?a[field]-b[field]:b[field]-a[field])||byWait(a,b));
  if(standout){suggest(best('vs')[0],'vs');suggest(best('donations')[0],'donations');}
  else {const field=row.day===0?'vs':'donations';best(field).forEach(x=>suggest(x,field));}
 }
 if(row.day>=5)suggest(free.sort(byWait)[0],'rotation');
 const group=x=>x.until?6:x.assigned||x.future?5:x.priority||4;
 return list.sort((a,b)=>group(a)-group(b)||byName(a,b));
}

const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const literal=(tag,text,cls)=>{const n=el(tag,text,cls);n.translate=false;return n;};
const dateText=d=>new Intl.DateTimeFormat(document.documentElement.lang||'en',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(d+'T00:00Z'));
const number=n=>Number(n).toLocaleString(document.documentElement.lang||'en');

export function awardsPicker(args){
 const {label,row,players,week,mode,select,loadStars}=args;
 const wrap=el('div',null,'train-awards-field'),trigger=el('button',null,'train-awards-trigger');
 trigger.type='button';trigger.setAttribute('aria-label',label);trigger.setAttribute('aria-haspopup','dialog');
 const current=players.find(p=>p.key===row.playerKey);
 trigger.append(current?literal('span',current.name):el('span','Choose conductor'),literal('span','▾'));
 wrap.append(el('span','Conductor'),trigger);
 trigger.onclick=()=>{
  const panel=el('dialog',null,'train-awards-menu');
  panel.setAttribute('aria-label',label);
  const head=el('div',null,'train-picker-head'),close=el('button','Close'),clear=el('button','Clear');
  close.type=clear.type='button';close.onclick=()=>panel.close();
  const choose=key=>{panel.close();if(key!==row.playerKey)select(key);};
  clear.onclick=()=>choose('');
  const search=el('input');search.type='search';search.placeholder='Search players';search.setAttribute('aria-label','Search players');
  head.append(search);if(row.playerKey)head.append(clear);head.append(close);
  const note=el('div',null,'train-picker-note'),list=el('div',null,'train-picker-list');
  note.append(el('span','Previous week'),literal('span',dateText(shift(week,-7))+' – '+dateText(shift(week,-1))));
  panel.append(head,note,list);wrap.append(panel);
  panel.onclose=()=>{panel.remove();trigger.setAttribute('aria-expanded','false');};
  panel.onclick=event=>{if(event.target===panel){const b=panel.getBoundingClientRect();if(event.clientX<b.left||event.clientX>b.right||event.clientY<b.top||event.clientY>b.bottom)panel.close();}};
  let ceremony,items;
  function draw(){
   list.replaceChildren();
   const q=search.value.trim().toLowerCase();
   for(const x of items){
    if(!x.player.name.toLowerCase().includes(q))continue;
    list.append(candidateButton(x,row,mode,choose));
   }
   if(!list.childNodes.length)list.append(el('p','No results'));
  }
  function refresh(){items=candidates({...args,ceremony});draw();}
  search.oninput=draw;
  panel.onkeydown=event=>{
   if(!['ArrowDown','ArrowUp'].includes(event.key))return;
   event.preventDefault();
   const options=[search,...list.querySelectorAll('button')],index=options.indexOf(document.activeElement);
   options[Math.max(0,Math.min(options.length-1,index+(event.key==='ArrowDown'?1:-1)))].focus();
  };
  refresh();panel.showModal();trigger.setAttribute('aria-expanded','true');search.focus();
  const rect=trigger.getBoundingClientRect(),width=panel.offsetWidth,height=panel.offsetHeight;
  panel.style.left=Math.max(8,Math.min(rect.left,innerWidth-width-8))+'px';
  panel.style.top=Math.max(8,Math.min(rect.bottom+4,innerHeight-height-8))+'px';
  if([2,4].includes(row.day)){
   const status=el('span','Loading…');status.setAttribute('role','status');note.append(status);
   loadStars().then(result=>{
    if(!panel.open)return;
    status.remove();
    if(!result){note.append(el('span','Stars unavailable'));return;}
    ceremony=result;
    if(result.inferred)note.append(el('span','Week estimated from Alliance Duel standings.'));
    const focus=list.contains(document.activeElement)?[...list.children].indexOf(document.activeElement):-1;
    const key=focus>=0?document.activeElement.dataset.key:null;
    refresh();
    if(key)[...list.children].find(n=>n.dataset.key===key)?.focus();
   }).catch(()=>{status.textContent='Could not load awards.';});
  }
 };
 return wrap;
}


function candidateButton(x,row,mode,choose){
 const b=el('button',null,'train-candidate');b.dataset.key=x.player.key;b.type='button';b.onclick=()=>choose(x.player.key);
 b.setAttribute('aria-pressed',String(x.player.key===row.playerKey));
 const title=el('div'),last=el('div',null,'train-picker-data');
 title.append(literal('strong',x.player.name));
 last.append(el('span','Last Awards train'),x.last?literal('span',dateText(x.last)):el('span','No record'));
 b.append(title,last);
 if(x.until||x.assigned||x.future){
  title.append(el('span',x.until?'On cooldown':'Already assigned','train-picker-pill blocked'));
  last.append(el('span',x.until?'Eligible from':'Scheduled'),literal('span',dateText(x.until||x.assigned||x.future)));
 }else if(x.priority)title.append(el('span','Suggested','train-picker-pill'));
 const info=el('div',null,'train-picker-data evidence');
 if(row.day<5&&row.day!==3){
  for(const win of x.wins){
   info.append(el('span',win.title),literal('span',(win.unit==='#'?'#':'')+number(win.value)));
   if(win.unit!=='#')info.append(el('span',win.unit));
  }
  if(row.day!==1&&x.vs!=null)info.append(el('span',mode==='hold'?'Save Week · 6/6':'VS'),literal('span',number(x.vs)));
  if(row.day!==0&&x.donations!=null)info.append(el('span','Alliance Donations'),literal('span',number(x.donations)));
 }
 if(x.metric==='rotation')info.append(el('span','R4 Rotation'),el('span','Longest wait'));
 if(info.childNodes.length)b.append(info);
 return b;
}

// Preview and full picker share the same ranking, cooldown checks and evidence.
export function suggestedAwards(args){
 const wrap=el('div',null,'tl-recommendations');
 const {row,mode,select,loadStars,week}=args;
 function show(ceremony){
  const top=candidates({...args,ceremony}).filter(x=>x.priority&&x.player.key!==row.playerKey);
  wrap.replaceChildren();
  if(!top.length)return;
  const caption=el('div',null,'tl-source');
  caption.append(el('strong','Suggested'));
  if(row.day<5){
   caption.append(el('span','Previous week'),literal('span',dateText(shift(week,-7))+' – '+dateText(shift(week,-1))));
   if(ceremony?.inferred)caption.append(el('small','Week estimated from Alliance Duel standings.'));
  }
  wrap.append(caption);
  for(const item of top){
   const b=candidateButton(item,row,mode,select);
   b.querySelector('.train-picker-pill')?.remove();
   wrap.append(b);
  }
 }
 if([2,4].includes(row.day)){
  wrap.append(el('small','Loading…'));
  loadStars().then(show,()=>show(null));
 }else show(null);
 return wrap;
}

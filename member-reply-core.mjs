import {day,conflictIds,seat} from './battle-core.mjs';
import {rotationQueue,qualifiedHold} from './train-rotation.mjs?v=protection-1';
import {conductorKey} from './train-gifts.mjs?v=1';
import {departureDay} from './train-departures.mjs?v=gifts-1';
import {mondayOf} from './hub-directory-data.mjs?v=1';
import {replyCopy} from './member-reply-copy.mjs';

const validDate=s=>/^20\d\d-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&day(s,0)===s;
const recent=(a,b)=>b.date.localeCompare(a.date);
const code=topic=>({canyon:'CS',desert:'DS',vs:'VS',trains:'Train'})[topic];
const policy=topic=>({topic,reason:['canyon','desert'].includes(topic)?'selection':topic==='vs'?'awards':'rotation'});

// Keep the server's linked identity and completed attendance. The planner adds
// registration preferences and configurable ban periods absent from the profile.
export function stormCases(topic,profile,draft,today){
 const {uid,events}=profile;
 if(uid===null)return {cases:[policy(topic)],missed:[],unlinked:true};
 if(!uid||!Array.isArray(events)||!draft.players?.[uid]||!draft.events)throw Error('Unlinked player');
 const all=Object.values(draft.events).filter(e=>!e.excluded&&validDate(e.date));
 const conflicts=conflictIds(all);
 const schedule=all.filter(e=>!conflicts.has(e.id));
 const byId=new Map(events.map(row=>[row.id,row]));
 const missed=[],targets=[];
 for(const e of schedule.filter(e=>e.mode===topic)){
  const row=byId.get(e.id),assigned=seat(e,uid);
  const registered=Object.hasOwn(e.registrations,uid);
  const preference=e.registrations[uid];
  const signup=registered?(['A','B'].includes(preference)?preference:(e.teamIds||['A','B']).join('/')):'';
  if(registered&&!row||row?.conflict||row&&(row.mode!==topic||row.date!==e.date||row.status!==e.status))continue;
  if(e.attended?.includes(uid)||e.absences?.[uid]?.kind==='withdrew'||row?.presence==='withdrew')continue;
  if(e.noShows?.includes(uid)||e.absences?.[uid]?.kind==='noShow'){
   if(e.date<=today&&row?.status==='done'&&row.presence==='noShow'&&!(row.score>0)){
    const lane=assigned?.lane===row.lane&&assigned?.team===row.team?row.lane:null;
    missed.push({date:e.date,signup,team:lane?row.team:'',lane});
   }
  }else if(!assigned&&!row?.presence&&!row?.team&&(registered||e.date>=today)){
   targets.push({date:e.date,signup,status:e.status});
  }
 }
 missed.sort(recent);
 const settings=draft.settings?.fairness||{};
 const perEvent=!!settings.banUnit;
 const count=perEvent?settings.banEvents??2:settings.banDays??14;
 const cases=[];
 // An unregistered member can be serving a ban. Never infer a capacity
 // exclusion from a blank slot. Only the officer can confirm that reason.
 for(const target of targets.sort(recent)){
  const prior=missed.filter(e=>e.date<target.date);
  const cause=prior[0];
  const since=cause&&schedule.filter(e=>e.date>cause.date&&e.date<target.date&&(!settings.banScope||e.mode===topic));
  const active=cause&&Number.isInteger(count)&&count>0&&count<=(perEvent?20:60)&&
    (perEvent?since.length<count:target.date<day(cause.date,count));
  if(active){
   cases.push({topic,reason:'absence',target,missed:prior,count,perEvent});
  }else if(target.signup&&target.status!=='planning'){
   cases.push({topic,reason:'space',target});
  }
 }
 if(missed.length)cases.push({topic,reason:'record',missed});
 return {cases:[policy(topic),...cases],missed};
}

export function trainCases(topic,key,data,history=[]){
 const {trainToday:today,players,holdOver}=data;
 if(!validDate(today)||!Array.isArray(players)||!Array.isArray(data.history)||!Array.isArray(holdOver)||!Array.isArray(history))throw Error('Incomplete schedule');
 const cases=[policy(topic)],missed=[];
 const queue=rotationQueue({players,order:data.rotationOrder,history:data.history,holdOver,
  startDate:data.rotationStart,asOf:today});
 const member=queue.find(p=>String(p.key)===String(key));
 // A protected booking later this week defers the move until the booking.
 // The queue replay will not show that pending penalty until then.
 const hold=member&&(member.holdOver||holdOver.find(h=>String(h.playerKey)===String(key)&&
  qualifiedHold(h)&&h.week===mondayOf(today)&&h.date<=today&&validDate(h.booked)&&h.booked>=today));

 if(hold&&[hold.firstDate,hold.date].every(validDate)&&[hold.firstScore,hold.score].every(v=>Number.isSafeInteger(Number(v)))){
  cases.push({topic,reason:'hold',scores:[[hold.firstDate,Number(hold.firstScore)],[hold.date,Number(hold.score)]]});
 }
 if(topic==='trains'){
  for(const row of history){
   if(row.status!=='no-show'||String(conductorKey(row))!==String(key))continue;
   const date=row.departureIndex!=null&&validDate(row.week)?day(row.week,departureDay(row)):row.date;
   if(validDate(date)&&date<=today)missed.push({date});
  }
  missed.sort(recent);
  if(missed.length)cases.push({topic,reason:'trainMiss',missed});
 }
 cases.push({topic,reason:'limit'});
 if(topic==='trains')cases.push({topic,reason:'awards'});
 return {cases,missed};
}

export async function readCases(call,key,topic,today){
 if(topic==='canyon'||topic==='desert'){
  const [profile,draft]=await Promise.all([
   call({action:'hub-content-list',kind:'nvsp-player',playerKey:key}),
   call({action:'hub-content-list',kind:'nvsp-draft'})
  ]);
  return stormCases(topic,profile,draft,today);
 }
 const [data,history]=await Promise.all([call({action:'train-load',week:mondayOf(today)}),
  topic==='trains'?call({action:'train-history',playerKey:key}):[]]);
 return trainCases(topic,key,data,history);
}

const sections={record:'pvp-6',absence:'pvp-6',space:'pvp-2',selection:'pvp-2',rotation:'train-5',trainMiss:'train-5',hold:'train-5',limit:'train-5',awards:'train-3'};
export function composeReply(item,language,name){
 const {topic,reason,target,missed=[],scores,count,perEvent}=item;
 const c=replyCopy[language];
 const link='https://nova.join1616.com/intake.html?lang='+language+'#rules-'+sections[reason];
 const title=[code(topic),target?.date,target?.signup&&c.signup+' '+target.signup].filter(Boolean).join(' · ');
 const unit=perEvent?c.events:c.days;
 const singular={en:['day','event'],es:['día','evento'],fr:['jour','événement'],pt:['dia','evento'],de:['Tag','Event'],ar:['يوم','فعالية']};
 const period=count===1&&singular[language]?singular[language][perEvent?1:0]:unit;
 const rule=['rotation','hold'].includes(reason)?c[reason]+' '+c.limit:c[reason].replace('{period}',count+' '+period);
 const formatScore=new Intl.NumberFormat(language);
 const results=scores?.map(([date,n])=>date+' · '+formatScore.format(n)).join('\n');
 const clean=String(name||'').replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu,'').trim();
 const greet=value=>c.hi.replace('{name}',()=>value).replace(/ +([!,！،])/g,'$1');
 const greeting=greet(clean.length<=40?clean:'');
 const detail=missed.slice(0,3).map(e=>[e.date,e.signup&&c.signup+' '+e.signup,e.team&&e.team+' '+c[e.lane]].filter(Boolean).join(' · '));
 // Prefer fewer complete rows to truncating the rule, invitation or URL.
 for(const rows of [detail.slice(0,3),detail.slice(0,2),detail.slice(0,1),missed.slice(0,1).map(e=>e.date)]){
  const record=missed.length?[c.missed+' · '+missed.length,...rows].join('\n'):results;
  const variants=[[greeting,c.end]];
  if(c.shortEnd&&['rotation','hold','limit'].includes(reason)){
   variants.push([greeting,c.shortEnd],[greet(''),c.shortEnd]);
  }
  for(const [hello,closing] of variants){
   const body=[hello,title,rule,record,closing].filter(Boolean);
   const text=[...body,link].join('\n');
   if(text.length<500)return {text,body,link,language};
  }
 }
 throw Error('Message exceeds limit');
}

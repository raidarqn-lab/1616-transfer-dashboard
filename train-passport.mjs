import {travelRecord,journey} from './train-journeys.mjs?v=1';
import {rewardTile,haulLocations} from './train-platform.mjs?v=options-1';
import {rosterPhotoUrl,playerImage} from './roster-photo.mjs?v=profile-flags-1';

const roles={conductor:'Conductor',vip:'VIP',passenger:'Passenger'};
export const badgeInfo={
 'Lucky Traveller':['🍀','Highest safe arrival rate among rides with known outcomes.',r=>r.safeRate+' ('+r.safe+' / '+r.known+')'],
 'Robber Magnet':['🧲','Most rides with a loss in your carriage or a confirmed VIP pick. Each ride counts once.',r=>r.hits],
 'Frequent Traveller':['🎟️','Most recorded rides across all roles.',r=>r.rides.length],
 'VIP Regular':['👑','Most recorded rides as VIP.',r=>r.vip]
};
const number=n=>n.toLocaleString();
export function powerLabel(record){
 const raw=Number(record?.heroPowerRaw);
 const power=Number(record?.power)>0?Number(record.power):raw/1e6;
 return power>0&&Number.isFinite(power)?power.toLocaleString(undefined,{maximumFractionDigits:2})+'M':'—';
}
export function openPassport({root,person,trip,trips,e,button,openPlayer,profile,today,visit,edition,rewardTable,carName,label}){
 const dialog=e('dialog',null,'train-passport');
 const div=cls=>e('div',null,'pass-'+cls);
 const txt=(name,cls)=>e('span',name,cls?'pass-'+cls:undefined);
 const verbatim=name=>{const t=e('bdi',name);t.translate=false;return t;};
 const heading=name=>e('h3',name);
 const action=(name,fn,cls)=>button(name,fn,'pass-'+cls);
 const identity=div('identity'),avatar=div('photo'),title=div('title'),meta=div('meta');
 const name=person.name||person.uid;
 const titleId='train-passport-heading';
 const headingName=e('h2',name);
 headingName.id=titleId;
 headingName.translate=false;
 dialog.setAttribute('aria-labelledby','train-passport-type '+titleId);
 const type=txt('Passenger Passport','type');
 type.id='train-passport-type';
 const close=action('×',()=>dialog.close(),'close');
 close.setAttribute('aria-label','Close');
 close.autofocus=true;
 avatar.textContent=Array.from(name.trim())[0]||'?';
 avatar.setAttribute('aria-hidden','true');
 const power=verbatim('—'),alliance=verbatim('—');
 meta.append(alliance,txt('THP'),power);
 title.append(type,headingName,meta);
 identity.append(avatar,title,close);
 const scroll=div('scroll'),footer=div('footer');
 dialog.append(identity,scroll,footer);
 const profileBtn=action('Full player profile',()=>{dialog.close();openPlayer(person,true);},'profile');
 if(!person.key){
  meta.replaceChildren(txt('No linked profile'));
  profileBtn.hidden=true;
 }else{
  Promise.resolve().then(()=>profile(person.key)).then(full=>{
   if(!dialog.open)return;
   const d=full.details||{};
   alliance.textContent=d.alliance||'—';
   power.textContent=powerLabel(d);
   const url=rosterPhotoUrl(full.avatarUrl||d.avatarUrl);
   if(url){
    const img=playerImage(url,document,false);
    img.addEventListener('load',()=>avatar.replaceChildren(img),{once:true});
    if(img.complete&&img.naturalWidth)avatar.replaceChildren(img);
   }
  }).catch(()=>{if(dialog.open)meta.replaceChildren(txt('Profile unavailable'));});
 }
 const current=journey(trip,person.uid);
 const todayISO=today||new Date(Date.now()-7200000).toISOString().slice(0,10);
 let days=0,showAll=false,previousPeriod=0;
 const historyBtn=action('Complete train history',()=>{
  showAll=!showAll;
  if(showAll){previousPeriod=days;days=0;}else days=previousPeriod;
  render();
  scroll.scrollTop=0;
 },'history');
 footer.append(profileBtn,historyBtn);
 function status(j){
  if(j.hit)return txt('Carriage robbed','loss');
  if(j.robbed===false)return txt('Safe arrival','safe');
  if(j.robbed)return txt(j.hit===false?'Another carriage robbed':'Train robbed','other');
  return txt('Unknown','muted');
 }
 function position(j){
  const line=div('position');
  line.append(txt(roles[j.role]));
  if(j.cars.length)line.append(' · ',txt(carName(j.cars[0])),j.cars.length>1?' & '+j.cars[1]:'');
  return line;
 }
 function journeyCard(){
  const box=div('ticket'),top=div('row'),date=div('row');
  top.append(position(current),status(current));
  date.append(txt(trip.date+' · '+trip.time,'date'),txt(trip.cargo.paid?'Paid':'Free','date'));
  box.append(top,date);
  if(!current.known)box.append(txt('VIP picks not recorded','muted'));
  for(const car of current.cars){
   if(!current.known)break;
   if(current.cars.length>1)box.append(txt(carName(car),'date'));
   const strip=div('strip');
   const thieves=new Set();
   for(const [id,count,lost,kept] of trip.cargo.cars[car]){
    const slot=action(null,()=>{
     const was=slot.getAttribute('aria-pressed')==='true';
     for(const el of box.querySelectorAll('.pass-slot'))el.setAttribute('aria-pressed','false');
     slot.setAttribute('aria-pressed',String(!was));
     detail.hidden=was;
     detail.replaceChildren(txt(label(id)+' · #'+id));
     const stats=div('numbers');
     for(const [key,n] of [['Original',count],['Robbed',lost],['Retained',kept]])stats.append(txt(key),' '+number(n));
     detail.append(stats);
    },'slot');
    slot.title=label(id)+' · '+number(kept)+' / '+number(count);
    slot.setAttribute('aria-label',carName(car)+' · '+slot.title);
    slot.setAttribute('aria-pressed','false');
    slot.append(rewardTile(e,id,count,lost,edition),txt(lost?'−'+number(lost):'✓ '+number(kept),lost?'loss':'safe'));
    strip.append(slot);
    if(lost){
     const where=haulLocations(trip.cargo,id,lost);
     thieves.add(where.car===car?where.robber:null);
    }
   }
   box.append(strip);
   for(const thief of thieves){
    const row=div('thief'),icon=e('img');
    icon.src='https://join1616.com/S5bg/assets/trains/train-robber--train.svg';
    icon.alt='';
    row.append(icon,txt('Robbed by'),thief?verbatim([thief.abbr?'['+thief.abbr+']':'',thief.name,thief.server?'#'+thief.server:''].filter(Boolean).join(' ')):txt('Unknown robber'));
    box.append(row);
   }
  }
  const detail=div('item');
  detail.hidden=true;
  detail.setAttribute('role','status');
  box.append(detail);
  if(current.known){
   const legend=txt(null,'legend');
   legend.append('✓ ',txt('Retained'),'   ·   − ',txt('Robbed'));
   box.append(legend);
  }
  return box;
 }
 function rideList(rides){
  const list=div('rides');
  for(const j of rides){
   const t=j.trip;
   const line=action(null,()=>{dialog.close();visit(t);},'ride');
   const left=div('ride-main'),right=div('ride-end');
   left.append(verbatim(t.date+' · '+t.time),position(j));
   right.append(status(j),txt(t.cargo?(t.cargo.paid?'Paid':'Free'):'—','date'));
   line.append(left,right,txt('›','arrow'));
   if(!t.cargo)line.disabled=true;
   if(t===trip)line.setAttribute('aria-current','true');
   list.append(line);
  }
  return list;
 }
 function render(){
  historyBtn.textContent=showAll?'Back to passport':'Complete train history';
  scroll.replaceChildren();
  if(!showAll)scroll.append(journeyCard());
  const title=div('row'),period=e('select');
  period.setAttribute('aria-label','Period');
  for(const [value,name] of [[0,'All records'],[7,'Last 7 days'],[30,'Last 30 days']])period.append(new Option(name,value));
  period.value=String(days);
  period.onchange=()=>{days=Number(period.value);refresh();};
  title.append(heading(showAll?'Train history':'Travel statistics'),period);
  const body=div('body');
  scroll.append(title,body);
  function refresh(){
   const r=travelRecord(trips,person.uid,days,todayISO);
   body.replaceChildren();
   if(!r.rides.length){body.append(txt('No matching train records','muted'));return;}
   if(showAll){
    body.append(txt('Recorded rides','date'),' · '+r.rides.length,rideList(r.rides));
    return;
   }
   const facts=div('facts');
   for(const [key,n] of [['Recorded rides',r.rides.length],['Safe arrival rate',r.safeRate],['Safe streak',r.streak],
    ['Conductor',r.conductors],['VIP',r.vip],['Passenger',r.passengers],
    ['Free / paid',r.free+' / '+r.paid],['Trains robbed',r.known-r.safe],['Carriage losses',r.losses]]){
    const cell=div('fact');
    cell.append(e('strong',n),txt(key));
    facts.append(cell);
   }
   body.append(facts);
   if(r.missing)body.append(txt('Incomplete cargo records','muted'),' · '+r.missing);
   if(r.leaders.length){
    const badges=div('badges');
    for(const badge of r.leaders){
     const [symbol,reason,score]=badgeInfo[badge],mark=txt(symbol);
     mark.setAttribute('aria-hidden','true');
     const tag=action(null,()=>toggle(!pinned),'badge'),hint=div('badge-help');
     let pinned=false;
     hint.id='pass-reason-'+badge.split(' ')[0].toLowerCase();
     hint.append(e('strong',String(score(r))),' · ',txt(reason),' ',txt('Based on the selected period. Ties share the badge.'));
     tag.append(mark,txt(badge));
     tag.setAttribute('aria-controls',hint.id);
     tag.setAttribute('aria-describedby',hint.id);
     function toggle(open,lock=open){
      hint.hidden=!open;
      pinned=lock;
      tag.setAttribute('aria-expanded',String(open));
     }
     toggle(false);
     tag.onpointerenter=event=>{if(event.pointerType==='mouse'&&!pinned)toggle(true,false);};
     tag.onpointerleave=()=>{if(!pinned&&!tag.matches(':focus-visible'))toggle(false);};
     tag.onfocus=()=>{if(tag.matches(':focus-visible'))toggle(true,false);};
     tag.onblur=()=>toggle(false);
     tag.onkeydown=event=>{
      if(event.key==='Escape'&&!hint.hidden){event.preventDefault();event.stopPropagation();toggle(false);}
     };
     badges.append(tag,hint);
    }
    body.append(badges);
   }
   if(r.buddies.length){
    const pals=div('buddies');
    for(const mate of r.buddies){
     const pair=div('pair');
     pair.append(verbatim(mate.name||mate.uid),e('strong','×'+mate.count));
     pals.append(pair);
    }
    body.append(heading('Travel buddies'),pals);
   }
   const rewards=e('details',null,'pass-rewards'),toggle=e('summary');
   toggle.append(txt('Train rewards'),' · '+r.rewards.length);
   rewards.append(toggle);
   if(r.rewards.length){
    rewards.append(e('p','Carriage totals across recorded trains. Individual payouts are separate.','th-ride-note'));
    rewards.append(rewardTable(r.rewards.sort((a,b)=>label(a[0]).localeCompare(label(b[0])))));
   }else rewards.append(txt('Not recorded'));
   body.append(rewards,heading('Recent journeys'),rideList(r.rides.slice(0,3)));
  }
  refresh();
 }
 render();
 root.append(dialog);
 const dismiss=()=>dialog.close();
 window.addEventListener('hashchange',dismiss);
 dialog.addEventListener('close',()=>{
  window.removeEventListener('hashchange',dismiss);
  dialog.remove();
 },{once:true});
 dialog.addEventListener('click',event=>{
  if(event.target!==dialog)return;
  const r=dialog.getBoundingClientRect();
  if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();
 });
 dialog.showModal();
}

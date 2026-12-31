import {measured,professions} from './standings-model.mjs?v=1';
import {icon} from './standings-art.mjs?v=1';

function node(tag,text,cls){
 const el=document.createElement(tag);
 if(text!=null)el.textContent=text;
 if(cls)el.className=cls;
 return el;
}
function literal(tag,text){
 const el=node(tag,text);
 el.translate=false;
 el.dir='auto';
 return el;
}

export function closeSnapshot(){
 const dialog=document.getElementById('s16-snapshot');
 dialog?.close();
 dialog?.remove();
}

// A captured roster row is only evidence for that capture. Never resolve a
// directory profile using the displayed name, member rank or list position.
export function openSnapshot(p,{alliance,observedAt,previousAt}){
 closeSnapshot();
 const locale=document.documentElement.lang||'en';
 const format=n=>measured(n)?n.toLocaleString(locale):'—';
 const captured=Date.parse(observedAt),prior=Date.parse(previousAt);
 const comparable=prior<captured&&measured(p.previousPower)&&measured(p.power);
 const dialog=node('dialog');
 dialog.id='s16-snapshot';
 dialog.setAttribute('aria-labelledby','s16-snapshot-title');
 dialog.setAttribute('aria-describedby','s16-snapshot-note');
 const mast=node('div',null,'s16-mast'),title=literal('h2',p.name||'—');
 title.id='s16-snapshot-title';
 const close=node('button','×');
 close.type='button';
 close.setAttribute('aria-label','Close');
 close.autofocus=true;
 close.onclick=closeSnapshot;
 const source=node('div');
 source.append(node('span','Server 1616'),document.createTextNode(' · '),node('span','Roster snapshot'));
 mast.append(source,title,literal('bdi',alliance||'—'),close);
 const facts=node('dl');
 function add(label,value,key,translate=false){
  const group=node('div'),term=node('dt',label),data=translate?node('dd',value):literal('dd',value);
  if(key)term.prepend(icon(key));
  group.append(term,data);
  facts.append(group);
  return group;
 }
 const power=add('Power',format(p.power),'power');
 add('Kills',format(p.kills),'kills');
 add('Member Rank',measured(p.role)&&p.role>=1&&p.role<=5?'R'+p.role:'—','crown');
 add('HQ',format(p.hq),'hq');
 add('Profession',professions.get(p.professionType)||'—','hero',true);
 add('Profession level',format(p.professionLevel),'medal');
 const foot=node('div',null,'s16-capture');
 function stamp(ms){
  if(!Number.isFinite(ms))return literal('span','—');
  const time=literal('time',new Date(ms-7200000).toLocaleString(locale,
   {timeZone:'UTC',year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}));
  time.dateTime=new Date(ms).toISOString();
  return time;
 }
 const date=node('div');
 date.append(icon('clock'),node('span','Server time'),stamp(captured));
 foot.append(date);
 if(comparable){
  const difference=p.power-p.previousPower;
  const line=node('div');
  const change=node('dd',null,'s16-change');
  change.append(node('span','Change'),document.createTextNode(' '),literal('bdi',(difference>0?'+':'')+format(difference)));
  power.append(change);
  line.append(icon('clock'),node('span','Previous'),stamp(prior));
  foot.append(line);
 }
 const note=node('p','No verified link to a directory profile.');
 note.id='s16-snapshot-note';
 foot.append(note);
 dialog.append(mast,facts,foot);
 dialog.onclose=()=>dialog.remove();
 document.body.append(dialog);
 dialog.showModal();
}

import {vsPopover} from './vs-popover.mjs?v=compact-1';
import {dayLimits,limitLabel,minimumTotal} from './vs-daily-limits.mjs?v=1';
import {planReadings,planCounts} from './vs-plan-editor.mjs?v=1';
import {serverDay} from './member-absences-core.mjs?v=server-utc2-1';

const node=(tag,label)=>{
 const el=document.createElement(tag);
 if(label!=null)el.textContent=label;
 return el;
};
const dates=week=>Array.from({length:6},(_,i)=>new Date(Date.parse(week+'T00:00Z')+i*86400000));
const tr=key=>window.NovaHubI18n?.t(key)||key;
const locale=()=>document.documentElement.lang||'en';

// Only share aggregate, recorded scores. Keep leadership notes, names and
// unsubmitted edits out of the printable report.
function reportData({week,players=[],holdMode,limits}){
 const today=serverDay(),lang=locale();
 const rows=dates(week).map((date,i)=>{
  const rule=dayLimits(holdMode,limits,i),values=planReadings(players,date.toISOString().slice(0,10),today);
  const name=date.toLocaleDateString(lang,{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'});
  return [name,rule.min,rule.max??tr('No maximum'),...(values.length?[values.length,...planCounts(values,rule)]:['—','—','—','—'])];
 });
 return {week,mode:holdMode,locale:lang,rtl:document.dir==='rtl',rows,
  brand:'NOVA SAPPHIRE   /   NvSP   ·   1616',title:tr('Weekly VS report'),
  subtitle:[week,tr(holdMode==='hold'?'Save week':holdMode==='conserve'?'Win (conserve)':'Win (push)'),tr('Minimum total')+' '+minimumTotal(holdMode,limits).toLocaleString(lang)].join('   ·   '),
  headings:['Day','Daily minimum','Daily maximum','Recorded scores','Under','Within limits','Over'].map(tr),
  foot:tr('Daily scores use each week’s targets. Missing scores are excluded. Recorded zeroes count.')};
}
function printWeek(spec){
 const report=node('article'),table=node('table'),head=node('tr');
 report.className='vs-week-print';
 report.append(node('strong',spec.brand),node('h1',spec.title),node('p',spec.subtitle));
 for(const label of spec.headings)head.append(node('th',label));
 table.append(head);
 for(const values of spec.rows){
  const row=node('tr');
  values.forEach((value,i)=>row.append(node(i===0?'th':'td',value.toLocaleString(spec.locale))));
  table.append(row);
 }
 report.append(table,node('p',spec.foot));
 document.querySelector('.vs-week-print')?.remove();
 document.body.append(report);
 window.addEventListener('afterprint',()=>report.remove(),{once:true});
 window.print();
}

export function renderPlanSummary(header,edit){
 const container=header.context;
 const strip=node('section'),change=node('button'),grid=node('div');
 strip.className='vs-week-limits';strip.setAttribute('aria-label','Daily limits by game day');
 change.type='button';change.className='vs-limits-edit';change.onclick=edit;
 change.append(node('span','Daily limits'),node('small',header.holdMode==='unset'?'Set strategy':'Change'));
 strip.append(change);
 if(header.holdMode!=='unset'){
  grid.className='vs-limit-days';
  for(const [i,date] of dates(header.week).entries()){
   const item=node('div'),day=node('span',['Mon','Tue','Wed','Thu','Fri','Sat'][i]);
   const rule=dayLimits(header.holdMode,header.limits,i),range=node('bdi',limitLabel(rule));
   range.dir='ltr';range.translate=false;
   item.title=date.toISOString().slice(0,10)+' · '+rule.min.toLocaleString(locale())+' – '+(rule.max==null?tr('No maximum'):rule.max.toLocaleString(locale()));
   item.append(day,range);grid.append(item);
  }
  const trigger=node('button'),menu=node('div'),error=node('span');
  trigger.className='vs-limits-export';trigger.title='Export summary';trigger.setAttribute('aria-label',trigger.title);
  trigger.innerHTML='<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/></svg>';
  menu.className='vs-week-exports';menu.append(node('strong','Weekly VS report'));
  error.setAttribute('role','alert');error.hidden=true;
  for(const [format,label] of [['xlsx','Export Excel'],['print','Print or save PDF'],['png','PNG Image'],['jpg','JPG Image']]){
   const option=node('button',label);option.type='button';option.dataset.format=format;
   option.onclick=async()=>{
    error.hidden=true;
    const spec=reportData(header);
    if(format==='print'){menu.hidePopover();printWeek(spec);return;}
    trigger.disabled=true;
    try{const {downloadWeek}=await import('./vs-week-report.mjs?v=1');await downloadWeek(spec,format);}
    catch{error.hidden=false;error.textContent='Export failed.';}
    finally{trigger.disabled=false;}
   };
   menu.append(option);
  }
  vsPopover(trigger,menu,{end:true});
  strip.append(grid,trigger,menu,error);
 }
 container.querySelector('.vs-week-limits')?.remove();
 container.append(strip);
}

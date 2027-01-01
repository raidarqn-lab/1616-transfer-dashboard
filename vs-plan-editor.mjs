import {weekLimits,minimumTotal,MAX_POINTS,vsBand,limitLabel} from './vs-daily-limits.mjs?v=1';
import {inScoreService} from './score-service.mjs?v=1';

const MILLION=1_000_000;
const strategies={hold:'Save week',conserve:'Win (conserve)',win:'Win (push)'};
const labels={min:'Minimum',max:'Maximum'};
const states=['Under','In range','Over'];
const numberError='Use 0 to 1,000,000 million, with up to six decimal places.';
const rangeError='The maximum must be at least the minimum.';
const formatDate=day=>new Date(day+'T00:00:00Z');

// Work in millionths of a million so a one-point boundary survives a round trip.
// Accept decimal commas and Arabic number keyboards. Never guess grouping.
export function parsePlanValue(text,optional=false){
 const normalized=text.trim().replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)&15)).replace(/[,٫]/,'.');
 if(!normalized&&optional)return null;
 if(!/^(?:\d{1,7}(?:\.\d{0,6})?|\.\d{1,6})$/.test(normalized))return NaN;
 const [whole,fraction='']=normalized.split('.');
 const points=Number(whole)*MILLION+Number(fraction.padEnd(6,'0'));
 return points<=MAX_POINTS?points:NaN;
}

export function planReadings(players,date,today){
 if(date>today)return [];
 const values=[];
 for(const player of players){
  const score=player.daily?.vs?.days?.[date];
  if(vsBand(score,{min:0,max:null})==='missing')continue;
  if(inScoreService(player,date,{score}))values.push(+score);
 }
 return values;
}
export function planCounts(values,{min,max}){
 const counts=[0,0,0];
 for(const n of values){
  const band=vsBand(n,{min,max});
  if(band!=='missing')counts[band==='low'?0:band==='over'?2:1]++;
 }
 return counts;
}

// Aggregate preview only. No staff notes or roster identities leave the page.
function download(week,mode,days,values,limits){
 const lines=[['week','mode','date','min_points','max_points','recorded','under','in_range','over']];
 days.forEach((date,i)=>{
  const limit=limits[i],scores=values[i];
  lines.push([week,mode,date,limit.min,limit.max,scores.length,...(scores.length?planCounts(scores,limit):['','',''])]);
 });
 const link=element('a');
 link.href=URL.createObjectURL(new Blob([lines.map(r=>r.join(',')).join('\r\n')+'\r\n'],{type:'text/csv;charset=utf-8'}));
 link.download='NvSP-VS-'+week+'-'+mode+'.csv';document.body.append(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}

const element=(tag,cls,text)=>{
 const node=document.createElement(tag);
 if(cls)node.className=cls;
 if(text!=null)node.textContent=text;
 return node;
};
const literal=(tag,cls,text)=>{const node=element(tag,cls,text);node.translate=false;return node;};
const button=(text,action,cls)=>{
 const b=element('button',cls,text);b.type='button';b.onclick=action;
 if(cls==='vpe-export'||cls==='vpe-reset')b.setAttribute('aria-label',text);
 return b;
};
const tr=value=>window.NovaHubI18n?.t(value)||value;
function choices(items,selected,onSelect,cls){
 const group=element('div','vpe-options '+cls);
 for(const [key,label] of Object.entries(items)){
  const b=button(label,()=>onSelect(key));
  b.setAttribute('aria-pressed',String(key===selected));
  b.dataset.value=key;group.append(b);
 }
 return group;
}

// Original header illustration. The two palettes use only the Hub's local tokens.
function ridge(){
 const art=element('div','vpe-ridge');
 art.setAttribute('aria-hidden','true');
 art.innerHTML=`<svg viewBox="0 0 390 104" preserveAspectRatio="xMaxYMax slice" fill="none">
  <circle cx="249" cy="58" r="55" fill="var(--vpe-sun)" opacity=".15"/>
  <circle cx="249" cy="58" r="37" fill="var(--vpe-sun)" opacity=".27"/>
  <circle cx="249" cy="58" r="29" fill="var(--vpe-sun)"/>
  <path d="M80 27h60m16 0h29M191 39h52m-10 4h32M267 22h58" stroke="var(--portal-surface)" stroke-width="2" stroke-linecap="round" opacity=".76"/>
  <path d="M72 12l1.6 5.4L79 19l-5.4 1.6L72 26l-1.6-5.4L65 19l5.4-1.6zM209 8l1 4 4 1-4 1-1 4-1-4-4-1 4-1zM302 30l1 4 4 1-4 1-1 4-1-4-4-1 4-1z" fill="var(--portal-stars)"/>
  <path d="M0 86l56-24 25 4 46-27 26 8 32 20 24-8 23 4 26-9 24 7 58-26 50 12v57H0z" fill="var(--vpe-far)"/>
  <path d="M0 88l56-19 14 7 59-33-19 23 20-5 27 14 39-2 30 10 57-13 65-34 42 14v54H0z" fill="var(--vpe-mid)"/>
  <path d="M0 90l76-8 42-16 34 17 60 5 51-20 33 1 44-12 50 6v41H0z" fill="var(--vpe-near)"/>
  <g fill="var(--vpe-ink)">
   <path d="M152 72l7-35h21l6 35zM156 34h27v5h-27zM161 24l9-4 9 4v10h-18zM151 64h7v9h-7zM181 60h8v13h-8z"/>
   <path d="M169 22V6" stroke="var(--vpe-ink)" stroke-width="2"/>
   <path d="M170 6q6-3 11 0t11 0l-5 5 5 4q-5 3-11 0t-11 0z" fill="var(--portal-desk-orange)"/>
   <path d="M0 96l58-16 55 5 40-15 27-3 37 23 29 4 46-16 32-9 11-18h10l2 14 19 4 24-12v47H0z"/>
   <path d="M321 44l19-14 19 14zm5 0h27v12h-27z"/>
  </g>
  <path d="M164 26h4v5h-4zm7 0h5v5h-5zm-9 17h4v6h-4zm11 0h4v6h-4zm157 3h5v6h-5zm8 0h5v6h-5zm8 0h4v6h-4z" fill="var(--portal-sun)"/>
  <path d="M128 104q46-16 70-14t51 5 46-6 49-8" stroke="var(--vpe-river)" stroke-width="3"/>
  <path d="M100 101l65-24 30 9m58 18 66-23 29-4" stroke="var(--vpe-river)" opacity=".55"/>
 </svg>`;
 return art;
}

export function openVsPlanEditor({strategy,week,onSave,players=[],today=new Date(Date.now()-7200000).toISOString().slice(0,10)}){
 const dialog=element('dialog','strategy-dialog');
 dialog.id='vs-plan-editor';dialog.setAttribute('aria-label','Set weekly Alliance Duel strategy');
 const locale=document.documentElement.lang||'en';
 const dates=Array.from({length:6},(_,day)=>new Date(+formatDate(week)+day*86400000).toISOString().slice(0,10));
 const values=dates.map(date=>planReadings(players,date,today));
 const dayName=new Intl.DateTimeFormat(locale,{timeZone:'UTC',weekday:'long'});
 const shortDate=new Intl.DateTimeFormat(locale,{timeZone:'UTC',month:'short',day:'numeric'});
 const dateRange=new Intl.DateTimeFormat(locale,{timeZone:'UTC',month:'short',day:'numeric',year:'numeric'});
 const number=new Intl.NumberFormat(locale,{maximumFractionDigits:6,useGrouping:false});
 const millions=value=>number.format(value/MILLION);
 const remembered={hold:[],conserve:[],win:[]};
 const limits=weekLimits(strategy.limits),original=weekLimits(strategy.limits);
 let mode=Object.hasOwn(strategies,strategy.mode)?strategy.mode:null;
 let note=strategy.note||'',view='chart',saving=false;
 const close=button('×',()=>dialog.close(),'vpe-close');
 close.setAttribute('aria-label','Close strategy editor');
 const head=element('div','vpe-head'),identity=element('div','vpe-title');
 const title=element('h2',null,'Weekly strategy');title.tabIndex=-1;
 identity.append(element('div','vpe-kicker','Alliance Duel'),title,
  literal('bdi','vpe-range',dateRange.formatRange(formatDate(week),formatDate(dates[5]))));
 head.append(ridge(),identity,close);
 const form=element('form'),body=element('div','vpe-body'),foot=element('div','vpe-actions');
 const alert=element('div','vpe-error');alert.setAttribute('role','alert');alert.hidden=true;
 form.noValidate=true;form.append(body,alert,foot);dialog.append(head,form);
 const report=message=>{alert.hidden=!message;alert.textContent=message||'';};
 dialog.oncancel=ev=>{if(saving)ev.preventDefault();};
 dialog.onclose=()=>dialog.remove();

 function render(review=false){
  body.replaceChildren();foot.replaceChildren();report('');
  title.textContent=review?'Review changes':'Weekly strategy';
  const rows=[];
  function validate(focus=false){
   if(!mode)return false;
   let error=null,field;
   for(const row of rows){
    if(!row.inputs)continue;
    const {min,max}=row.inputs;
    const parsed={min:parsePlanValue(min.value),max:max.disabled?null:parsePlanValue(max.value)};
    const reversed=parsed.max!==null&&parsed.min>parsed.max;
    for(const [type,input] of Object.entries(row.inputs)){
     const issue=Number.isNaN(parsed[type])?numberError:(type==='max'&&reversed?rangeError:'');
     input.setAttribute('aria-invalid',String(!!issue));
     if(issue&&!error){error=issue;field=input;}
    }
    if(!Number.isNaN(parsed.min)&&!Number.isNaN(parsed.max)&&!reversed)limits[mode][row.index]=parsed;
    refresh(row,parsed);
   }
   report(error);
   if(error&&focus)field.focus();
   total.textContent=error?'—':millions(minimumTotal(mode,limits))+'M';
   return !error;
  }
  function switchMode(next){
   if(next===mode||mode&&!validate(true))return;
   mode=next;render();
   body.querySelector('.vpe-mode [aria-pressed=true]').focus({preventScroll:true});
  }
  const toolbar=element('div','vpe-toolbar');
  if(review)toolbar.append(element('h3',null,strategies[mode]));
  else toolbar.append(choices(strategies,mode,switchMode,'vpe-mode'));
  const total=literal('bdi','vpe-total','');
  total.setAttribute('aria-live','polite');
  if(mode){
   const goal=element('div','vpe-goal');goal.append(element('div',null,'Weekly Minimum'),total);
   toolbar.append(goal);
  }
  body.append(toolbar);
  if(!mode)body.append(element('div','vpe-impact','Choose a strategy'));
  else{
   const group=element('div','vpe-grid');
   const tools=element('div','vpe-tools');
   const format=choices({chart:'Chart',table:'Table'},view,key=>{
    view=key;group.dataset.view=key;
    for(const b of format.children)b.setAttribute('aria-pressed',String(b.dataset.value===key));
   },'vpe-view');
   tools.append(element('h3',null,'Daily limits'));
   if(!review)tools.append(button('Reset to default',()=>{
    limits[mode]=weekLimits()[mode];remembered[mode]=[];render();
    body.querySelector('.vpe-reset').focus({preventScroll:true});
   },'vpe-reset'));
   const previews=element('div','vpe-preview');
   previews.append(element('div',null,'Recorded scores'),format);tools.append(previews);
   const instructions=element('div','vpe-hint','Enter points in millions. Turn off a maximum for no cap.');
   instructions.id='vpe-instructions';
   if(review)instructions.textContent='Only the selected strategy applies. All three sets of limits are saved for this week.';
   body.append(tools,instructions);
   group.dataset.view=view;
   const headings=element('div','vpe-row vpe-headings'),legend=element('div','vpe-counts');
   legend.setAttribute('aria-label','Recorded scores');
   for(const label of states)legend.append(element('div',null,label));
   headings.append(element('div',null,'Day'));
   for(const [type,name] of Object.entries(labels)){
    const th=element('div',null,name);th.id='vpe-'+type;
    th.append(literal('bdi','vpe-unit',' (M)'));headings.append(th);
   }
   headings.append(legend);group.append(headings);
   dates.forEach((date,index)=>{
    const row=element('div','vpe-row'),day=element('div','vpe-day'),when=formatDate(date);
    day.id='vpe-day-'+index;
    day.append(literal('bdi',null,dayName.format(when)),literal('time',null,shortDate.format(when)));row.append(day);
    const inputs=review?null:{};
    for(const type of Object.keys(labels)){
     const value=limits[mode][index][type];
     if(review){
      const cell=element('div','vpe-limit');
      const show=n=>n===null?element('span',null,'No cap'):literal('bdi',null,millions(n));
      const prior=original[mode][index][type];
      if(prior!==value){const old=element('del');old.append(show(prior));cell.append(old);}
      cell.append(show(value));row.append(cell);
     }else{
      const input=inputs[type]=element('input');
      input.type='text';input.inputMode='decimal';input.autocomplete='off';
      input.setAttribute('aria-labelledby',day.id+' vpe-'+type);
      input.setAttribute('aria-describedby','vpe-instructions');
      input.dir='ltr';input.value=value===null?'':millions(value);
      input.required=true;input.oninput=()=>validate();
      if(type==='min'){row.append(input);continue;}
      const cell=element('div','vpe-max');
      const toggle=button(null,()=>{
       if(input.disabled){
        const floor=parsePlanValue(inputs.min.value);
        input.value=remembered[mode][index]??millions(Number.isNaN(floor)?0:floor);
       }else{
        remembered[mode][index]=input.value;input.value='';
       }
       input.disabled=!input.disabled;
       toggle.setAttribute('aria-checked',String(!input.disabled));
       validate();
       if(!input.disabled){input.focus();input.select();}
      },'vpe-switch');
      toggle.setAttribute('role','switch');
      toggle.setAttribute('aria-labelledby',day.id+' vpe-max');
      toggle.setAttribute('aria-checked',String(value!==null));
      input.placeholder='No cap';input.disabled=value===null;
      cell.append(input,toggle);row.append(cell);
     }
    }
    const visual=element('div','vpe-visual');
    row.append(visual);group.append(row);
    const item={index,inputs,visual};
    rows.push(item);refresh(item,limits[mode][index]);
   });
   body.append(group);
   if(mode==='conserve')body.append(element('div','vpe-impact','Stay within the limits all six days. The best saver from the last recorded Save Week among qualifiers wins.'));
   if(mode==='win')body.append(element('div','vpe-impact','These limits flag scores. The highest eligible weekly total wins.'));
   if(week>='2026-12-28')body.append(element('div','vpe-impact','One isolated VS or donation violation brings a warning. Repeated violations move you to the back of the queue once that week and suspend all Awards Trains for 7, 14 or 21 days from Monday.'));
   if(review)for(const other of Object.keys(strategies)){
    if(other===mode)continue;
    const changes=element('div','vpe-other');
    limits[other].forEach((limit,i)=>{
     const prior=original[other][i];
     if(prior.min===limit.min&&prior.max===limit.max)return;
     const change=element('div','vpe-change');
     const before=literal('del',null,limitLabel(prior)),after=literal('bdi',null,limitLabel(limit));
     before.dir=after.dir='ltr';
     change.append(literal('bdi',null,dayName.format(formatDate(dates[i]))),before,after);
     changes.append(change);
    });
    if(changes.childElementCount){
     changes.prepend(element('h3',null,strategies[other]));
     body.append(changes);
    }
   }
   validate();
  }
  function refresh({index,visual},{min,max}){
   const scores=values[index];visual.replaceChildren();
   if(!scores.length||Number.isNaN(min)||Number.isNaN(max)||max!==null&&max<min){
    visual.append(literal('bdi','vpe-empty','—'));return;
   }
   const counts=planCounts(scores,{min,max});
   const plot=element('div','vpe-bar'),data=element('div','vpe-counts');
   plot.setAttribute('aria-hidden','true');
   counts.forEach((n,i)=>{
    const part=element('i');part.style.flexGrow=n;plot.append(part);
    const cell=element('div');
    cell.append(element('span','vpe-sr',states[i]+' '),literal('bdi',null,n));data.append(cell);
   });
   visual.append(plot,data);
  }
  if(!review){
   const notes=element('details','vpe-note'),summary=element('summary',null,'Leadership note');
   if(!note)summary.append(element('small',null,'Optional'));
   const area=element('textarea');area.id='strategy-leadership-note';area.rows=2;area.maxLength=1000;area.value=note;
   area.setAttribute('aria-label','Leadership note');area.oninput=()=>{note=area.value;};
   notes.append(summary,area);
   if(strategy.updatedAt){
    const audit=element('div','vpe-hint','Last updated');
    audit.append(literal('bdi',null,' '+new Date(strategy.updatedAt).toLocaleString(locale)+' · '+(strategy.updatedBy||'')));
    notes.append(audit);
   }
   body.append(notes);
  }else if(note.trim()){
   body.append(element('h3',null,'Leadership note'),literal('div','vpe-message',note.trim()));
  }
  if(mode)foot.append(button('Download CSV',()=>{if(validate(true))download(week,mode,dates,values,limits[mode]);},'vpe-export'));
  const back=button(review?'Back':'Cancel',()=>review?render():dialog.close());
  const next=element('button','primary',review?'Confirm & save':'Review changes');
  next.type='submit';next.disabled=!mode;foot.append(back,next);
  form.onsubmit=async ev=>{
   ev.preventDefault();
   if(saving||!validate(true))return;
   if(!review){render(true);return;}
   saving=true;close.disabled=next.disabled=back.disabled=true;
   try{
    await onSave({mode,limits,note:note.trim()});dialog.close();
   }catch(error){
    report([tr('Not saved.'),error.message,tr('Reload the week to check for changes before trying again.')].join(' '));
    saving=false;close.disabled=next.disabled=back.disabled=false;
   }
  };
  body.scrollTop=0;title.focus({preventScroll:true});
 }
 document.body.append(dialog);render();dialog.showModal();title.focus({preventScroll:true});
 return dialog;
}

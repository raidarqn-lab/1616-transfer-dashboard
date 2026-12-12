// Keep leadership ratings out of member records, shared search caches and exports.
export const ratingFields={overall:'AVR',recent:'AVR · Recent',lifetime:'AVR · Lifetime'};
export function weeklyChange({overall,previous}){
  if(!Number.isFinite(previous)||!Number.isFinite(overall))return null;
  return (Math.round(overall*10)-Math.round(previous*10))/10;
}
export function rankedRatings(records){
  const ratings=new Map(Object.entries(records).filter(([,r])=>
    r&&Object.keys(ratingFields).every(k=>Number.isFinite(r[k])&&r[k]>=0&&r[k]<=100)));
  for(const field of Object.keys(ratingFields)){
    const ordered=[...ratings.values()].sort((a,b)=>b[field]-a[field]);
    let place=1;
    ordered.forEach((r,index)=>{
      if(index&&r[field]!==ordered[index-1][field])place=index+1;
      (r.places??={})[field]=place;
    });
  }
  return ratings;
}

const guide=[
 ['65% + 35%','Alliance Value Rating measures contribution to NvSP on a 0–100 scale. Overall combines 65% recent performance and 35% lifetime performance.'],
 ['↑ ↓','Arrows show the change in overall points since Monday at 00:00 server time. A dash means unchanged. No arrow appears without a previous rating.'],
 ['*','Fewer than three recorded weeks. Missing categories are skipped and the rest share 97 points. Recorded zeros count. Excused dates are skipped. Equal ratings share a rank across the full roster.'],
 ['8','Recent VS and donations use up to eight recorded weeks each. Weights from newest to oldest are 25, 20, 16, 13, 10, 7, 5 and 4. VS also weights by recorded days. Lifetime includes all eligible records.'],
 ['VS · 40','Earn 40 times the share of recorded Monday–Saturday scores of at least 7.2M. Weekly totals alone cannot establish daily results.'],
 ['VS · 20','Only planned days count. Below 7.2M earns zero. Win earns full credit from 7.2M. Save earns full credit from 7.2M to 7.5M, then declines evenly to zero at 12M.'],
 ['+15','Weekly donations earn up to 13.5 points at 38,500 and another 1.5 at 57,750. Both increases are linear. Weeks overlapping an absence are excluded.'],
 ['CS / DS · 22','Each scored event earns 4 points plus 14 × the fraction beaten among the eight closest teammates by current hero power and 4 × the fraction beaten on the whole team. Ties count half.'],
 ['6 + 6','Recent uses the last six scored events of each type. Both averages include two neutral results of 13. Missing comparisons get half credit. Benching has no cost.'],
 ['+3','Loyalty grows daily for 26 weeks from the recorded join date or the earliest verified activity when that date is missing.'],
 ['+0.5 – 3','Meteorite uses the best NvSP rank per event. The bonus falls evenly from 3 for first to 0.5 for 100th. Recent weights the last three finishes 5, 3 and 2. Lifetime averages all finishes. Missing events have no effect.'],
 ['−2','Manual penalties start at 2 points each unless listed below. Repeats are counted separately for each category.'],
 ['−1 – 8','Poor hive positioning costs 1 point, a missed Buster shield 3, leaving a war position 5 and ignoring war orders 8.'],
 ['−10','Storm withdrawals cost 2 and no-shows cost 5. Each repeat of the same kind adds 25% up to 2.5×. The combined deduction is capped at 10.'],
 ['100% → 5%','Deductions decrease gradually to 60%, 30%, 15% and 5% after 30, 90, 180 and 365 days. The last 5% stays. The same rules apply to manual penalties.']
];
function trend(el,rating){
  const delta=weeklyChange(rating);
  if(delta===null)return null;
  const mark=el('span',delta===0?'—':(delta>0?'↑ ':'↓ ')+Math.abs(delta).toFixed(1));
  mark.setAttribute('role','img');mark.setAttribute('aria-label',delta===0?'Unchanged':(delta>0?'Increased by ':'Decreased by ')+Math.abs(delta).toFixed(1));
  mark.dir='ltr';mark.className='avr-change';mark.dataset.direction=delta>0?'up':delta<0?'down':'flat';
  return mark;
}
export function showRatingGuide(el,member,rating,actions){
  const dialog=el('dialog'),top=el('header'),title=el('h2','Alliance Value Rating'),close=el('button','×');
  dialog.className='avr-guide';dialog.setAttribute('aria-labelledby','avr-title');title.id='avr-title';
  close.type='button';close.setAttribute('aria-label','Close');close.onclick=()=>dialog.close();
  top.append(title,close);dialog.append(top);
  if(rating){
    const name=el('strong',member.name),stats=el('div');
    name.setAttribute('translate','no');stats.className='avr-stats';
    for(const [key,label] of Object.entries(ratingFields)){
      const block=el('div'),value=el('b',Number.isFinite(rating[key])?rating[key].toFixed(1):'—'),change=key==='overall'&&trend(el,rating);
      block.append(el('span',label),value);if(change)block.append(change);
      stats.append(block);
    }
    dialog.append(name,stats);
    if(actions)mountLedger(el,dialog,member,actions,rating);
  }
  const list=el('dl');
  for(const [weight,copy] of guide)list.append(el('dt',weight),el('dd',copy));
  dialog.append(list);dialog.onclose=()=>dialog.remove();document.body.append(dialog);dialog.showModal();
}
export function paintRating(el,cell,member,rating,field,actions){
  if(!rating){
    const open=el('button','—');open.type='button';open.title='Penalties';
    open.onclick=()=>showRatingGuide(el,member,{overall:NaN,recent:NaN,lifetime:NaN},actions);
    cell.replaceChildren(open);return;
  }
  const button=el('button'),place=el('span','#'+rating.places[field]),value=el('strong',rating[field].toFixed(1)+(rating.weeks<3?'*':''));
  button.type='button';button.className='avr-score';button.setAttribute('aria-haspopup','dialog');
  button.onclick=()=>showRatingGuide(el,member,rating,actions);
  button.append(place,value);
  const change=field==='overall'&&trend(el,rating);
  if(change)button.append(change);
  cell.replaceChildren(button);
}

const categories={
  event:'Dig or drone launch during MG, DS or another scheduled event',
  loss:'Avoidable alliance troop losses',
  nap:'Non-aggression pact (NAP) violation',
  announcement:'No response to an R4/R5 announcement',marker:'No response to an alliance marker',
  dm:'No response to an R4/R5 direct message',
  shield:'Unshielded on Buster Day',position:'Incorrect base placement in the hive',
  relocation:'Missed seasonal hive relocation',gap:'Gap left in the seasonal hive defenses',
  abandon:'Left war position',orders:'Ignored war orders'
};
const automatic={
  vs:'Below the daily VS minimum (7.2M)',donations:'Below the weekly donation minimum (38,500)',
  'desert-absent':'Desert Storm no-show','canyon-absent':'Canyon Storm no-show',
  'desert-withdrawn':'Late Desert Storm withdrawal','canyon-withdrawn':'Late Canyon Storm withdrawal'
};
function mountLedger(el,dialog,member,{call,refresh},rating){
  const summary=el('p'),details=el('details'),form=el('form'),category=el('select'),date=el('input');
  const submit=el('button','Add penalty'),status=el('p'),list=el('div');
  details.className='avr-ledger';details.append(el('summary','Penalties'));
  const updateStats=r=>{
    summary.replaceChildren(el('span','Meteorite'),el('b',' +'+(r?.meteorite??0)),el('span','Penalties'),el('b',' −'+(r?.deduction??0)));
    if(!r)return;
    for(const [index,key] of Object.keys(ratingFields).entries()){
      const block=dialog.querySelector('.avr-stats').children[index];
      block.querySelector('b').textContent=r[key].toFixed(1);
      block.querySelector('.avr-change')?.remove();
      const change=index===0&&trend(el,r);if(change)block.append(change);
    }
  };
  summary.className='avr-adjustments';updateStats(rating);
  category.setAttribute('aria-label','Penalties');
  for(const [key,label] of Object.entries(categories)){const o=el('option',label);o.value=key;category.append(o);}
  date.type='date';date.required=true;date.setAttribute('aria-label','Server date');
  status.setAttribute('role','status');submit.type='submit';form.append(category,date,submit);
  const hint=el('p','One entry per type and server date. Adding applies the penalty immediately. Storm penalties are managed in Canyon/Desert Storm.');
  const guidance=el('p');
  category.onchange=()=>{
    guidance.textContent=category.value==='loss'?'For example, starting a zombie boss or general you cannot defeat without warning the alliance first.':'';
    guidance.hidden=!guidance.textContent;
  };
  category.onchange();
  const autoHint=el('p','Automatic entries already affect the rating. Correct them at the source to avoid a second deduction.');
  details.append(hint,form,guidance,status,autoHint,list);dialog.append(summary,details);
  let busy=false,loaded=false;
  async function request(operation,fields={}){
    if(busy)return;
    const writing=operation!=='avr-history';
    busy=true;form.hidden=!loaded;status.textContent='Loading…';
    details.querySelectorAll('button,input,select').forEach(node=>node.disabled=true);
    try{
      const data=await call({action:writing?'save-review':'player-search',operation,playerKey:member.key,...fields});
      if(!data.allowed||!data.entries)throw Error();
      date.max=data.today;if(!date.value)date.value=data.today;
      list.replaceChildren();loaded=true;form.hidden=false;
      for(const entry of data.entries.sort((a,b)=>b.day.localeCompare(a.day))){
        const row=el('div'),undo=el('button','Undo');row.className='avr-entry';
        undo.type='button';undo.onclick=()=>request('avr-undo',{id:entry.id});
        row.append(el('time',entry.day),el('span',categories[entry.category]||automatic[entry.category]));
        if(entry.automatic){
          if(entry.value!=null)row.append(el('b',Number(entry.value).toLocaleString()));
          row.append(el('small','Automatic'));
        }else row.append(entry.reversed?el('small','Reversed'):undo);
        list.append(row);
      }
      status.textContent=writing?(data.changed?'Saved':'No changes'):'';
      if(writing){
        const values=await refresh();
        if(values)updateStats(values.get(String(member.key)));
        else status.textContent='AVR unavailable';
      }
    }catch{status.textContent='Check the server date and try again.';}
    finally{busy=false;details.querySelectorAll('button,input,select').forEach(node=>node.disabled=false);}
  }
  details.ontoggle=()=>{if(details.open&&!loaded)void request('avr-history');};
  form.onsubmit=event=>{event.preventDefault();void request('avr-add',{category:category.value,day:date.value});};
}

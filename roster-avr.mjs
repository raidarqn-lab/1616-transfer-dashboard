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
 ['2026-12-07','VS scores and weekly donations count toward both ratings and the penalty timeline starting Monday, December 7, 2026. Earlier records remain in the profile.'],
 ['VS · 40','Earn 40 times the share of recorded Monday–Saturday scores of at least 7.2M. Weekly totals alone cannot establish daily results.'],
 ['VS · 20','Only planned days count. Below 7.2M earns zero. Win earns full credit from 7.2M. Save earns full credit from 7.2M to 7.5M, then declines evenly to zero at 12M.'],
 ['+15','Weekly donations earn up to 13.5 points at 38,500 and another 1.5 at 57,750. Both increases are linear. Weeks overlapping an absence are excluded.'],
 ['CS / DS · 22','Each scored event earns 4 points plus 14 × the fraction beaten among the eight closest teammates by power and 4 × the fraction beaten on the whole team. Ties count half.'],
 ['75% / 25%','New drafts compare players by their relative power gaps when planning starts. Squad 1 counts for 75% and total hero power for 25%. Older events and comparisons missing Squad 1 use hero power.'],
 ['−1','Missing a CS or DS signup starts at one point per event. Trying either team counts, including benching. Only eligible members tracked from planning to completion are assessed. Excused absences are exempt.'],
 ['6 + 6','Recent uses the last six scored events of each type. Both averages include two neutral results of 13. Missing comparisons get half credit. Benching has no cost.'],
 ['+3','Loyalty starts December 12, 2026 for existing members and on the first roster day for later arrivals. Earn up to 3 points over 26 weeks. Time outside NvSP pauses the count.'],
 ['+2','Current R3+, R4 and R5 members earn 2 points for volunteering. This bonus ends when the role ends. The maximum rating stays at 100.'],
 ['+0.5 – 3','Meteorite uses the best NvSP rank per event. The bonus falls evenly from 3 for first to 0.5 for 100th. Recent weights the last three finishes 5, 3 and 2. Lifetime averages all finishes. Missing events have no effect.'],
 ['−2','Manual penalties start at 2 points each unless listed below. Repeats are counted separately for each category.'],
 ['−1 – 8','Poor hive positioning costs 1 point, a missing shield 3, leaving a war position 5 and ignoring war orders 8.'],
 ['−10','Storm withdrawals cost 2 and no-shows cost 5. Each repeat of the same kind adds 25% up to 2.5×. The combined deduction is capped at 10.'],
 ['100% → 2%','CS and DS deductions fall to 50% after 7 days, 25% after 14, 10% after 30, 5% after 90 and 2% after 180. The last 2% stays.'],
 ['100% → 5%','Manual deductions fall to 60%, 30%, 15% and 5% after 30, 90, 180 and 365 days. The last 5% stays.']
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
    if(actions?.openProfile){
      const summary=el('p'),open=el('button','Penalties');
      summary.className='avr-adjustments';open.type='button';
      open.onclick=()=>{dialog.close();actions.openProfile(member,'penalties');};
      summary.append(el('span','Meteorite'),el('b',' +'+(rating.meteorite??0)),open,el('b',' −'+(rating.deduction??0)));
      dialog.append(summary);
    }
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
  button.onclick=()=>actions?.openProfile?actions.openProfile(member,'ranking'):showRatingGuide(el,member,rating,actions);
  button.append(place,value);
  const change=field==='overall'&&trend(el,rating);
  if(change)button.append(change);
  cell.replaceChildren(button);
}

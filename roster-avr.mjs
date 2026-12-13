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

function trend(el,rating){
  const delta=weeklyChange(rating);
  if(delta===null)return null;
  const mark=el('span',delta===0?'—':(delta>0?'↑ ':'↓ ')+Math.abs(delta).toFixed(1));
  mark.setAttribute('role','img');mark.setAttribute('aria-label',delta===0?'Unchanged':(delta>0?'Increased by ':'Decreased by ')+Math.abs(delta).toFixed(1));
  mark.dir='ltr';mark.className='avr-change';mark.dataset.direction=delta>0?'up':delta<0?'down':'flat';
  return mark;
}
export function showRatingGuide(){
  window.dispatchEvent(new Event('nova-avr-guide-request'));
}
export function paintRating(el,cell,member,rating,field,actions){
  if(!rating){
    const open=el('button','—');open.type='button';open.title='Penalties';
    open.onclick=()=>actions?.openProfile?actions.openProfile(member,'penalties'):showRatingGuide();
    cell.replaceChildren(open);return;
  }
  const button=el('button'),place=el('span','#'+rating.places[field]),value=el('strong',rating[field].toFixed(1)+(rating.weeks<3?'*':''));
  button.type='button';button.className='avr-score';button.setAttribute('aria-haspopup','dialog');
  button.onclick=()=>actions?.openProfile?actions.openProfile(member,'ranking'):showRatingGuide();
  button.append(place,value);
  const change=field==='overall'&&trend(el,rating);
  if(change)button.append(change);
  cell.replaceChildren(button);
}

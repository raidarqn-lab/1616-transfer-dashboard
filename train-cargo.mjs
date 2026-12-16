import {platform,rewardTile} from './train-platform.mjs?v=items-1';
import {rewards} from './train-rewards.mjs?v=items-1';
import {seat,selectTrips,summarizeCargo,people} from './train-journeys.mjs?v=1';
import {openPassport} from './train-passport.mjs?v=1';
export {seat,selectTrips,summarizeCargo};
export const items=Object.fromEntries(Object.entries(rewards).map(([id,item])=>[id,item.name]));

const label = id => items[id] || '#'+id;
const num = n => n.toLocaleString();
const carName = i => i ? 'Carriage '+i : 'Engine';
const fareName = t => t.cargo.paid ? 'Paid' : 'Free';
const tripLabel = t => [t.date,t.time,fareName(t),t.ownerName || t.conductor].join(' · ');
export const visualModes=new Map([
  ['pocket','Pocket manifest'],
  ['overhead','Overhead'],
  ['heist','MD Heist']
]);

export function cargoReport(root,{trips,e,button,choice,field,openPlayer,assignments,history}) {
  const names = new Map();
  for (const t of trips) for (const p of people(t)) if (!names.has(p.uid)) names.set(p.uid,p.name);
  const sorted=[...names].sort((a,b)=>a[1].localeCompare(b[1]));
  const player=choice('Player',[['','All players'],...sorted]);
  const role=choice('Role',[['','All roles'],['conductor','Conductor'],['vip','VIP'],['passenger','Passenger']]);
  const fare=choice('Train',[['','All trains'],['free','Free'],['paid','Paid']]);
  const outcome=choice('Outcome',[['','All outcomes'],['safe','Safe arrivals'],['robbed','Robbed']]);
  const filters=e('div',null,'ts-controls tc-filters');
  const tabs=e('div',null,'th-type-tabs'), content=e('div',null,'tc-content');
  const picker=e('div',null,'tc-trip'), train=choice('Departure',[]);
  const clear=button('Clear Filters',()=>{
    player.value=role.value=fare.value=outcome.value='';
    if(history){start=end='';for(const d of dates)d.value='';}
    filter();
  },'th-reset');
  filters.append(field('Player',player),field('Role',role),field('Train',fare),field('Outcome',outcome),clear);
  const params=new URLSearchParams(location.search);
  if(history&&params.get('outcome')==='robbed')outcome.value='robbed';
  let mode=history?.mode || 'totals', car=0, selected=[], start='', end='';
  const dates=[];
  if(history){
    for(const title of ['From','Through']){
      const date=e('input',null,'th-filter');
      date.type='date';
      dates.push(date);
      filters.insertBefore(field(title,date),clear);
      date.onchange=()=>{[start,end]=dates.map(x=>x.value);filter();};
    }
    for (const [key,title] of visualModes) {
      const b=button(title,()=>{mode=key;history.change(key);draw();});
      b.dataset.view=key;
      tabs.append(b);
    }
  }
  const edition=choice('Artwork',[['game','In-game'],['train','Train · Full colour'],['classic','1616 Classic'],['original','Portal original']]);
  const artField=field('Artwork',edition);
  if(history&&['original','classic','train'].includes(params.get('art')))edition.value=params.get('art');
  edition.onchange=draw;
  filters.insertBefore(artField,clear);
  const newer=button('‹',()=>move(-1),'th-reset'), older=button('›',()=>move(1),'th-reset');
  newer.setAttribute('aria-label','Newer train');
  older.setAttribute('aria-label','Older train');
  picker.append(newer,train,older);
  root.append(filters,tabs,picker,content);
  function move(step) {
    train.selectedIndex+=step;
    pickCar();
    draw();
  }
  function pickCar() {
    const t=selected[train.selectedIndex];
    car=(t && player.value && seat(t,player.value)?.car) || 0;
  }
  train.onchange=()=>{pickCar();draw();};
  for (const c of [player,role,fare,outcome]) c.onchange=filter;
  function filter(id) {
    role.disabled=!player.value;
    if (!player.value) role.value='';
    selected=selectTrips(trips,{includeMissing:mode==='grid',from:start,through:end,player:player.value,role:role.value,fare:fare.value,outcome:outcome.value});
    const old=['string','number'].includes(typeof id)?String(id):train.value;
    train.replaceChildren(...selected.map(t=>{
      if(!t.cargo)return new Option(t.date+' · '+t.time,t.id);
      const opt=e('option',tripLabel(t)+(t.cargo.robberies?' · Robbed':''));
      opt.value=t.id;
      opt.translate=false;
      return opt;
    }));
    if (selected.some(t=>String(t.id)===old)) train.value=old;
    pickCar();
    draw();
  }
  function itemName(id) {
    const wrap=e('span',null,'tc-name');
    wrap.append(e('span',label(id)));
    if (rewards[id]) {
      const details=e('details');
      const summary=e('summary','#'+id);
      summary.title='Game catalog';
      const effect=e('small',rewards[id].detail);
      effect.translate=false;
      details.append(summary,effect);
      wrap.append(details);
    } else wrap.append(e('small','#'+id));
    return wrap;
  }
  function statGrid(entries) {
    const grid=e('dl',null,'tc-stats');
    for (const [name,n] of entries) {
      const cell=e('div');
      cell.append(e('dt',name),e('dd',num(n)));
      grid.append(cell);
    }
    return grid;
  }
  function link(p) {
    const n=p.key ? button(p.name,()=>openPlayer(p),'th-player-link') : e('bdi',p.name);
    n.translate=false;
    return n;
  }
  function totals() {
    const uid=player.value, s=summarizeCargo(selected,uid), n=selected.length;
    const safe=n-s.robbed;
    const rows=s.rows.sort((a,b)=>label(a[0]).localeCompare(label(b[0])));
    const stats=[['Trains',n],['Safe arrivals',safe],['Robbed',s.robbed],['Safe arrival rate',Math.round(100*safe/n)+'%'],
      ['Carriage losses',s.losses],['Days traveled',s.days],['Free / paid',(n-s.paid)+' / '+s.paid],
      ['Conductor',s.conductor],['VIP',s.vip],['Passenger',s.passenger]];
    if (uid) {
      const key=people(selected[0]).find(p=>p.uid===uid)?.key;
      if (key && !history) {
        const duties=assignments.filter(a=>(!start||a.date>=start)&&(!end||a.date<=end));
        stats.push(['Assigned conductor',duties.filter(a=>a.ownerKey===key).length],
          ['Assigned VIP',duties.filter(a=>a.vipKey===key).length]);
      }
    }
    content.append(statGrid(stats));
    if (stats.length>10) content.append(e('p','Assignments use only the date range.','th-ride-note'));
    content.append(e('h3','Train rewards'),statGrid([['Reward types',rows.length],
      ['Types retained',rows.filter(row=>row[3]).length],['Types robbed',rows.filter(row=>row[2]).length]]),
      e('p',uid?'Includes recorded VIP carriages. Totals describe carriage contents.':
        'Carriage totals across recorded trains. Individual payouts are separate.','th-ride-note'));
    if (!rows.length) return;
    content.append(rewardTable(rows));
  }
  function rewardTable(rows){
    const table=e('table',null,'tc-table'), head=table.createTHead().insertRow();
    for (const text of ['Reward','Original','Robbed','Retained']) head.append(e('th',text));
    const body=table.createTBody();
    for (const [id,n,lost,kept] of rows) {
      const tr=body.insertRow(), item=e('div',null,'tc-reward');
      item.append(rewardTile(e,id,null,0,edition.value),itemName(id));
      tr.insertCell().append(item);
      tr.insertCell().textContent=num(n);
      const stolen=tr.insertCell();
      stolen.textContent=num(lost);
      if (lost) stolen.className='tc-lost';
      const bar=e('span',null,'tc-bar');
      bar.style.width=(100*kept/n)+'%';
      tr.insertCell().append(num(kept),bar);
    }
    const wrap=e('div',null,'tc-scroll');
    wrap.append(table);
    return wrap;
  }
  let sortBy=0, direction=-1, gridScroll=0;
  function grid(){
    const headings=['Departure','Conductor','VIP','Train','Passengers','Robberies reported','Stacks robbed','Robbed by'];
    const wrap=e('div',null,'tc-scroll tr-scroll'),table=e('table',null,'tr-table');
    const header=table.createTHead().insertRow();
    table.setAttribute('aria-label','Train history');
    headings.forEach((title,i)=>{
      const cell=e('th');
      cell.scope='col';
      if(i===sortBy)cell.setAttribute('aria-sort',direction===1?'ascending':'descending');
      const sort=button(title,()=>{
        direction=sortBy===i?-direction:1;sortBy=i;gridScroll=0;draw();
        content.querySelector('th[aria-sort] button').focus({preventScroll:true});
      });
      cell.append(sort);
      header.append(cell);
    });
    header.append(e('th','Visual'));
    const body=table.createTBody();
    for(const {trip,cells}of history.sort(selected,sortBy,direction)){
      const row=body.insertRow();
      if(train.value===String(trip.id))row.className='tr-current';
      cells.forEach((value,j)=>{
        const td=row.insertCell();
        if(j===1||(j===2&&trip.vipUid))td.append(link(people(trip)[j-1]));
        else {
          td.textContent=value??'—';
          if(j===7&&trip.cargo?.raids?.length)td.translate=false;
        }
        if((j===5||j===6)&&value)td.className='tc-lost';
      });
      const cell=row.insertCell();
      if(trip.cargo)cell.append(button('View train',()=>{gridScroll=wrap.scrollTop;history.open(trip);},'tr-open'));
      else cell.append('—');
    }
    wrap.append(table);
    const count=e('p',null,'th-count');
    count.append(e('span','Trains'),' · '+selected.length);
    content.append(count,wrap);
    wrap.scrollTop=gridScroll;
    gridScroll=0;
  }
  function draw() {
    tabs.hidden=mode==='grid'||mode==='totals';
    artField.hidden=mode==='grid';
    for (const b of tabs.children) b.setAttribute('aria-pressed',String(mode===b.dataset.view));
    content.replaceChildren();
    picker.hidden=tabs.hidden||!selected.length;
    if (!selected.length) {
      content.append(e('p','No cargo reports match these filters.'));
      return;
    }
    if(mode==='grid')return grid();
    if (mode==='totals') return totals();
    const t=selected[train.selectedIndex];
    newer.disabled=train.selectedIndex===0;
    older.disabled=train.selectedIndex===selected.length-1;
    const passport=p=>{
      const name=button(p.name,()=>openPassport({
        root,trips,person:p,trip:t,e,button,openPlayer,profile:history.profile,today:history.today,
        edition:edition.value,rewardTable,carName,label,
        visit:target=>{
          if(!selected.includes(target)){
            role.value=fare.value=outcome.value=start=end='';
            for(const d of dates)d.value='';
          }
          player.value=p.uid;
          filter(target.id);
          const focused=content.querySelector('.tp-match button');
          focused?.focus({preventScroll:true});
          focused?.scrollIntoView({block:'center',inline:'nearest'});
        }
      }),'th-player-link');
      name.translate=false;
      name.setAttribute('aria-haspopup','dialog');
      return name;
    };
    const view=platform(t,{e,button,link:passport,label,carName,people,edition:edition.value,initial:car,select:i=>{car=i;},player:player.value});
    content.append(view.draw(mode));
  }
  if(history)return (next,id)=>{
    if(id!=null&&!selected.some(trip=>trip.id===id)){
      player.value=role.value=fare.value=outcome.value=start=end='';
      for(const d of dates)d.value='';
    }
    mode=next;
    filter(id);
  };
  return (from,through)=>{start=from;end=through;filter();};
}
